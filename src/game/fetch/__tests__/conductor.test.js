import { describe, expect, it } from 'vitest'
import { addInk, advance, createConductor, currentCatch, isReached, koraPlace, landingProgress, totalBeats, upcomingCatch } from '../conductor.js'

const spot = (degree) => ({ degree, ring: 0 })
const melodyNote = (beat, degree, extra = {}) => ({ beat, beats: 1, midi: 60 + degree, spot: spot(degree), catch: true, ...extra })

// 120 BPM: a bar is 2s, so the count-in is 2 bars (8 beats) and flight 2.4 beats
const SONG = {
  id: 'test',
  bpm: 120,
  beatsPerBar: 4,
  home: 60,
  beats: 12,
  melody: [melodyNote(0, 0), melodyNote(1, 7, { catch: false, midi: 99 }), melodyNote(4, 2), melodyNote(8, 4)],
  backing: [{ beat: 0, beats: 4, midi: 41, velocity: 0.5 }, { beat: 8, beats: 4, midi: 43, velocity: 0.5 }],
}
const LEAD = 8

// Plays through, painting straight to each spot when `paint` says so
function play(state, to, paint = () => true, step = 0.1) {
  const events = []
  let current = state
  let done = -1
  for (let beat = 0; beat <= to; beat += step) {
    if (currentCatch(current) && done !== current.next && paint(current)) {
      done = current.next
      current = addInk(current, [currentCatch(current).note.place])
    }
    const result = advance(current, beat)
    current = result.state
    events.push(...result.events)
  }
  return { state: current, events }
}
const ofType = (events, type) => events.filter((e) => e.type === type)
const parts = (events, part) => ofType(events, 'sound').filter((e) => e.part === part)
const near = (a, b) => expect(Math.abs(a - b)).toBeLessThan(0.11)

describe('a quicker frisbee', () => {
  it('is in the air for as long as the song says, landing on the same beat', () => {
    const usual = createConductor(SONG)
    const quick = createConductor({ ...SONG, flight: 0.5 })
    expect(currentCatch(quick).landBeat).toBe(currentCatch(usual).landBeat)
    expect(currentCatch(usual).landBeat - currentCatch(usual).fireBeat).toBeCloseTo(2.4)
    expect(currentCatch(quick).landBeat - currentCatch(quick).fireBeat).toBeCloseTo(1)
  })
})

describe('a throw with no count-in', () => {
  it('fires straight away, in silence, and lasts the flight and the ring', () => {
    const state = createConductor(SONG, { countIn: false })
    const { events } = advance(state, 0)
    expect(ofType(events, 'fire')).toHaveLength(1)
    expect(parts(events, 'backing').filter((e) => e.midi === SONG.home - 12)).toHaveLength(0)
    expect(currentCatch(state).landBeat).toBeCloseTo(2.4)
    expect(totalBeats(state)).toBeCloseTo(SONG.beats + 2.4 + 4)
    expect(totalBeats(createConductor(SONG))).toBe(SONG.beats + LEAD + 4)
  })

  it('says the line is ready by the same rule that makes the catch', () => {
    let state = createConductor(SONG, { countIn: false })
    expect(isReached(state)).toBe(false)
    state = addInk(state, [currentCatch(state).note.place])
    expect(isReached(state)).toBe(true)
    const { events } = advance(state, 2.5)
    expect(ofType(events, 'catch')).toHaveLength(1)
    expect(ofType(events, 'miss')).toHaveLength(0)
  })
})

describe('the song', () => {
  it('counts in, then plays whether or not anyone paints', () => {
    const { events } = play(createConductor(SONG), 21, () => false)
    expect(parts(events, 'backing').filter((e) => e.beat < LEAD)).toHaveLength(LEAD)
    expect(parts(events, 'backing').filter((e) => e.beat >= LEAD).map((e) => e.midi)).toEqual([41, 43])
  })

  it('never waits for the player', () => {
    const { state } = play(createConductor(SONG), 40, () => false)
    expect(state.finished).toBe(true)
  })

  it('plays notes that are not main notes by themselves', () => {
    const { events } = play(createConductor(SONG), 12, () => false)
    expect(parts(events, 'auto').map((e) => [e.beat, e.midi])).toEqual([[LEAD + 1, 99]])
  })

  it('only fires frisbees for main notes, ahead of when they land', () => {
    const { events } = play(createConductor(SONG), 21, () => false)
    const fires = ofType(events, 'fire')
    expect(fires.map((e) => e.note.beat)).toEqual([0, 4, 8])
    for (const fire of fires) near(fire.landBeat - fire.beat, 2.4)
  })
})

describe('one spot at a time', () => {
  it('shows the current spot and the one after, moving on as each lands', () => {
    let state = createConductor(SONG)
    expect(currentCatch(state).note.beat).toBe(0)
    expect(upcomingCatch(state).note.beat).toBe(4)
    state = play(state, LEAD + 0.5, () => false).state
    expect(currentCatch(state).note.beat).toBe(4)
    expect(upcomingCatch(state).note.beat).toBe(8)
  })

  it('counts down to each landing, starting over after each', () => {
    let state = createConductor(SONG)
    expect(landingProgress(state)).toBe(0)
    state = advance(state, LEAD / 2).state
    expect(landingProgress(state)).toBeCloseTo(0.5)
    state = advance(state, LEAD).state
    expect(landingProgress(state)).toBe(0)
    state = advance(state, LEAD + 2).state
    expect(landingProgress(state)).toBeCloseTo(0.5)
  })

  it('plays a note on its beat when the paint reached the spot', () => {
    const { events, state } = play(createConductor(SONG), 25)
    expect(parts(events, 'melody').map((e) => e.beat)).toEqual([LEAD, LEAD + 4, LEAD + 8])
    expect(ofType(events, 'catch')).toHaveLength(3)
    expect(state.caught).toBe(3)
  })

  it('muffles a note with no paint, and the song goes on', () => {
    const { events, state } = play(createConductor(SONG), 25, (s) => s.next !== 1)
    expect(parts(events, 'muffled').map((e) => e.beat)).toEqual([LEAD + 4])
    expect(ofType(events, 'miss').map((e) => e.note.beat)).toEqual([4])
    expect(state.caught).toBe(2)
  })

  it('muffles a note when the paint gets there too late', () => {
    const landed = advance(createConductor(SONG), LEAD + 0.1)
    expect(ofType(landed.events, 'miss').map((e) => e.note.beat)).toEqual([0])
    // Paint arriving now is too late for that note: it goes towards the next
    const late = addInk(landed.state, [landed.state.catches[0].note.place])
    expect(late.caught).toBe(0)
    expect(currentCatch(late).note.beat).toBe(4)
  })

  it('has Kora at the place just as the note plays', () => {
    const start = createConductor(SONG)
    const target = currentCatch(start).note.place
    let state = addInk(start, [target])
    for (let beat = 0; beat < LEAD; beat += 0.1) state = advance(state, beat).state
    state = advance(state, LEAD).state
    expect(Math.hypot(state.kora.x - target.x, state.kora.y - target.y)).toBeLessThanOrEqual(50)
    expect(state.next).toBe(1)
  })

  it('keeps any paint past the place for the next one', () => {
    const start = createConductor(SONG)
    const [first, second] = start.catches.map((c) => c.note.place)
    let state = addInk(start, [first, second])
    state = advance(state, LEAD).state
    expect(state.ink.length).toBeGreaterThan(0)
    expect(isReached(state)).toBe(true)
  })

  it("doesn't let one long frame blur two landings together", () => {
    const start = createConductor(SONG)
    const state = addInk(start, [start.catches[0].note.place])
    const { state: after, events } = advance(state, LEAD + 4.5)
    expect(ofType(events, 'catch').map((e) => e.note.beat)).toEqual([0])
    expect(ofType(events, 'miss').map((e) => e.note.beat)).toEqual([4])
    expect(after.next).toBe(2)
  })
})

describe('the end', () => {
  it('finishes after the last note rings, with the tally', () => {
    const { state, events } = play(createConductor(SONG), 30)
    expect(state.finished).toBe(true)
    expect(ofType(events, 'done')).toHaveLength(1)
    expect(state.results).toHaveLength(3)
  })

  it('does nothing more once finished', () => {
    const { state } = play(createConductor(SONG), 30)
    expect(advance(state, 40).events).toHaveLength(0)
  })

  it('replays the same result, ignoring any new paint', () => {
    const first = play(createConductor(SONG), 30, (s) => s.next !== 1)
    let replay = createConductor(SONG, { recorded: first.state.results })
    expect(addInk(replay, [{ x: 1, y: 1 }])).toBe(replay)
    const again = play(replay, 30, () => false)
    expect(again.state.caught).toBe(first.state.caught)
    expect(parts(again.events, 'muffled').map((e) => e.beat)).toEqual([LEAD + 4])
    replay = again.state
    expect(replay.finished).toBe(true)
  })

  it('moves Kora along the recorded line in a replay', () => {
    const first = play(createConductor(SONG), 30)
    let replay = createConductor(SONG, { recorded: first.state.results })
    const target = replay.catches[0].note.place
    for (let beat = 0; beat <= LEAD; beat += 0.1) replay = advance(replay, beat).state
    expect(Math.hypot(replay.kora.x - target.x, replay.kora.y - target.y)).toBeLessThanOrEqual(50)
  })
})

describe('details', () => {
  it('hands over sounds early so they can be scheduled exactly, and the rest on time', () => {
    const { events } = advance(createConductor(SONG), LEAD - 2.5, 3)
    expect(ofType(events, 'sound').map((e) => e.beat)).toContain(LEAD)
    expect(ofType(events, 'fire')).toHaveLength(0)
  })

  it('keeps Kora still between catches under reduced motion', () => {
    const start = createConductor(SONG)
    let state = addInk(start, [start.catches[0].note.place])
    state = advance(state, 4).state
    expect(koraPlace(state, true)).toMatchObject({ ...state.kora.start, moving: false })
    expect(koraPlace(state).moving).toBe(true)
  })
})
