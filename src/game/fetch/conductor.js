// Runs one performance of a song, in beats from the start of a short count-in.
// The music never waits: each main note's frisbee flies on schedule, and when it
// lands the line painted so far either reached its spot or it didn't.
import { KORA_HOME } from './field.js'
import { FIGURES, placeCatches } from './figures.js'
import { pathFrom, reachIndex, stepKora } from './run.js'
import { placeOnScene, sceneFor } from './scenes.js'

const FLIGHT_SECONDS = 1.2 // how long a frisbee is in the air, unless the song says (`flight`)
const COUNT_IN_SECONDS = 3 // at least this long, in whole bars, to get ready
const RING_BEATS = 4 // the last note rings on before the song is over

const restingKora = ({ x, y }) => ({ start: { x, y }, arc: 0, x, y, moving: false })

function countInBeats(song) {
  const beatSeconds = 60 / song.bpm
  return Math.ceil(COUNT_IN_SECONDS / beatSeconds / song.beatsPerBar) * song.beatsPerBar
}

// `recorded` plays back an earlier performance: its lines and what they caught.
// Without `countIn` the first frisbee is fired straight away, for practice.
export function createConductor(song, { recorded = null, figure = FIGURES[0], countIn = true } = {}) {
  const flight = (song.flight ?? FLIGHT_SECONDS) * (song.bpm / 60)
  const lead = countIn ? countInBeats(song) : flight
  const scene = sceneFor(song.id)
  const placed = scene ? placeOnScene(song, scene) : placeCatches(song, figure)
  const catches = placed.map((note) => ({ note, landBeat: note.beat + lead, fireBeat: note.beat + lead - flight }))

  const sounds = [
    ...Array.from({ length: countIn ? lead : 0 }, (_, beat) => ({ type: 'sound', beat, midi: song.home - 12, beats: 1, velocity: 0.5, part: 'backing' })),
    ...song.backing.map((n) => ({ type: 'sound', beat: n.beat + lead, midi: n.midi, beats: n.beats, velocity: n.velocity, part: 'backing' })),
    ...song.melody.filter((n) => !n.catch).map((n) => ({ type: 'sound', beat: n.beat + lead, midi: n.midi, beats: n.beats, part: 'auto' })),
  ]
  const fires = catches.map(({ note, fireBeat, landBeat }) => ({ type: 'fire', beat: fireBeat, landBeat, note }))

  return {
    song,
    figure,
    lead,
    catches,
    queue: [...sounds, ...fires].sort((a, b) => a.beat - b.beat),
    next: 0,
    beat: 0,
    ink: recorded?.[0]?.line ?? [],
    kora: restingKora(KORA_HOME),
    results: [],
    caught: 0,
    finished: false,
    recorded,
  }
}

// How long the whole performance is: the count-in, the song and its last note ringing
export const totalBeats = (state) => state.song.beats + state.lead + RING_BEATS

export const currentCatch = (state) => state.catches[state.next] ?? null
export const upcomingCatch = (state) => state.catches[state.next + 1] ?? null

// How far along the wait for the current frisbee is, from 0 just after the last
// one landed (or at the very start) to 1 as this one lands
export function landingProgress(state) {
  const target = currentCatch(state)
  if (!target) return 1
  const from = state.catches[state.next - 1]?.landBeat ?? 0
  return Math.max(0, Math.min(1, (state.beat - from) / (target.landBeat - from)))
}

// More of the line, unless this is a replay
export function addInk(state, points) {
  return state.recorded ? state : { ...state, ink: [...state.ink, ...points] }
}

// Whether the line so far gets Kora to the current spot
export function isReached(state) {
  const target = currentCatch(state)
  return Boolean(target) && reachIndex(pathFrom(state.kora.start, state.ink), target.note.place) !== null
}

// A frisbee lands. Any paint past the spot is already on its way to the next one.
function settle(state, events) {
  const target = state.catches[state.next]
  const path = pathFrom(state.kora.start, state.ink)
  const reach = reachIndex(path, target.note.place)
  const recorded = state.recorded?.[state.next]
  const hit = recorded ? recorded.hit : reach !== null
  const beat = target.landBeat
  events.push({ type: 'sound', beat, midi: target.note.midi, beats: target.note.beats, part: hit ? 'melody' : 'muffled' })
  events.push({ type: hit ? 'catch' : 'miss', beat, note: target.note })

  const carried = hit && reach !== null ? path.slice(reach + 1) : []
  const line = hit && reach !== null ? path.slice(1, reach + 1) : path.slice(1)
  const stoppedAt = hit && reach !== null ? path[reach] : state.kora
  const next = state.next + 1
  return {
    ...state,
    next,
    ink: state.recorded ? (state.recorded[next]?.line ?? []) : carried,
    kora: restingKora(stoppedAt),
    results: [...state.results, { line, hit }],
    caught: state.caught + (hit ? 1 : 0),
  }
}

// Moves on to `beat`. Sounds come back up to `soundAhead` beats early, so they
// can be scheduled exactly; everything else on its beat.
export function advance(state, beat, soundAhead = 0) {
  if (state.finished) return { state, events: [] }
  const events = []
  let next = state
  let from = state.beat
  // Settling at each landing on the way, so a long frame can't blur two together
  while (currentCatch(next) && beat >= currentCatch(next).landBeat) {
    const target = currentCatch(next)
    const moved = { ...next, kora: stepKora(next.kora, next.ink, target.note.place, target.landBeat - from, 0) }
    next = settle(moved, events)
    from = target.landBeat
  }
  const target = currentCatch(next)
  const kora = stepKora(next.kora, next.ink, target?.note.place, beat - from, target ? target.landBeat - from : 0)
  next = { ...next, beat, kora }

  const due = (e) => e.beat <= (e.type === 'sound' ? beat + soundAhead : beat)
  events.push(...next.queue.filter(due))
  next = { ...next, queue: next.queue.filter((e) => !due(e)) }

  if (!target && !next.queue.length && beat >= totalBeats(next)) {
    next = { ...next, finished: true }
    events.push({ type: 'done', beat })
  }
  return { state: next, events }
}

// Where Kora is. With `steps` she stays put until each catch, for reduced motion.
export function koraPlace(state, steps = false) {
  return steps ? { ...state.kora.start, moving: false } : state.kora
}
