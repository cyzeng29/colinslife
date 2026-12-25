import { describe, expect, it } from 'vitest'
import { Midi } from '@tonejs/midi'
import { estimateKey, markMainNotes, midiToSong, parseKey, spotForNote } from '../midiToSong.js'

const PPQ = 480

// Builds real MIDI bytes and parses them back, as the build script does.
// Each track is { name, notes: [[midi, beat, beats]], percussion }.
function makeMidi(tracks, { bpm = 120, signature = [4, 4] } = {}) {
  const midi = new Midi()
  midi.header.setTempo(bpm)
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: signature })
  midi.header.update()
  for (const { name, notes, percussion } of tracks) {
    const track = midi.addTrack()
    track.name = name ?? ''
    if (percussion) track.channel = 9
    for (const [note, beat, beats, velocity = 0.8] of notes) {
      track.addNote({ midi: note, ticks: beat * PPQ, durationTicks: beats * PPQ, velocity })
    }
  }
  return new Midi(midi.toArray())
}

// A C major tune, one note a beat, for `bars` bars of 4
const C_MAJOR = [60, 62, 64, 65, 67, 69, 71, 72]
const tune = (bars, base = 0) => Array.from({ length: bars * 4 }, (_, i) => [C_MAJOR[i % 8] + base, i, 1])
const bassLine = (bars) => Array.from({ length: bars }, (_, i) => [36, i * 4, 4])
const convert = (midi, options = {}) => midiToSong(midi, { id: 'test-song', ...options })

describe('finding the melody', () => {
  it('leaves notes under melodyFloor to the backing', () => {
    const rests = tune(8, 12).filter(([, beat]) => beat !== 16 && beat !== 32)
    const midi = makeMidi([{ name: 'Piano', notes: [...rests, [40, 16, 1], [40, 32, 1]] }])
    const { song } = convert(midi, { melodyFloor: 60 })
    expect(song.melody.every((n) => n.midi >= 60)).toBe(true)
    expect(song.backing.some((n) => n.midi === 40)).toBe(true)
  })

  it('says so when melodyFloor leaves no melody', () => {
    expect(() => convert(makeMidi([{ notes: tune(2) }]), { melodyFloor: 120 })).toThrow(/melodyFloor/)
  })

  it('picks the track named melody over a higher one', () => {
    const midi = makeMidi([
      { name: 'Sparkle', notes: tune(4, 24) },
      { name: 'Lead Vocal', notes: tune(4) },
    ])
    expect(convert(midi).report.melodyTrackName).toBe('Lead Vocal')
  })

  it('prefers a single-note line over low chords when nothing is named', () => {
    const chords = Array.from({ length: 16 }, (_, i) => [[48, i, 1], [52, i, 1], [55, i, 1]]).flat()
    const midi = makeMidi([{ notes: chords }, { notes: tune(4) }])
    expect(convert(midi).report.melodyTrack).toBe(1)
  })

  it('never uses drums', () => {
    const midi = makeMidi([{ name: 'Lead drums', notes: tune(4, 12), percussion: true }, { notes: tune(4) }])
    expect(convert(midi).report.melodyTrack).toBe(1)
  })

  it('leaves drums out of the backing', () => {
    const midi = makeMidi([{ notes: tune(4) }, { notes: [[38, 0, 1]], percussion: true }])
    expect(convert(midi).song.backing).toHaveLength(0)
  })

  it('obeys a chosen track', () => {
    const midi = makeMidi([{ name: 'Lead', notes: tune(4) }, { notes: tune(4, -12) }])
    expect(convert(midi, { melodyTrack: 1 }).report.melodyTrack).toBe(1)
  })

  it('takes the top note from a piano part and keeps the rest as backing', () => {
    const notes = Array.from({ length: 16 }, (_, i) => [[C_MAJOR[i % 8] + 12, i, 1], [48, i, 1]]).flat()
    const { song } = convert(makeMidi([{ name: 'Piano', notes }]))
    expect(song.melody.every((n) => n.midi >= 72)).toBe(true)
    expect(song.backing.every((n) => n.midi === 48)).toBe(true)
    expect(song.backing).toHaveLength(16)
  })
})

describe('keys', () => {
  it('recognises a major key', () => {
    const notes = tune(8, 7).map(([midi, beat, beats]) => ({ midi, beat, beats }))
    expect(estimateKey(notes).name).toBe('G major')
  })

  it('recognises a minor key', () => {
    const A_MINOR = [69, 71, 72, 74, 76, 77, 79, 81, 69, 72, 76, 69]
    expect(estimateKey(A_MINOR.map((midi) => ({ midi, beat: 0, beats: midi % 12 === 9 ? 3 : 1 }))).name).toBe('A minor')
  })

  it('reads a key from the config, flats and all', () => {
    expect(parseKey('Gb major')).toMatchObject({ tonic: 6, mode: 'major' })
    expect(parseKey('f# minor')).toMatchObject({ tonic: 6, mode: 'minor' })
    expect(() => parseKey('H major')).toThrow(/can't read key/)
  })
})

describe('notes become spots', () => {
  it('puts the scale clockwise, ending on high do', () => {
    expect(C_MAJOR.map((m) => spotForNote(m, 60, 'major').degree)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(C_MAJOR.every((m) => spotForNote(m, 60, 'major').ring === 0)).toBe(true)
  })

  it('sends lower notes to the inner ring and higher to the outer', () => {
    expect(spotForNote(55, 60, 'major')).toEqual({ degree: 4, ring: -1 })
    expect(spotForNote(74, 60, 'major')).toEqual({ degree: 1, ring: 1 })
    expect(spotForNote(84, 60, 'major')).toEqual({ degree: 7, ring: 1 })
  })

  it('keeps far away notes on the nearest ring', () => {
    expect(spotForNote(40, 60, 'major').ring).toBe(-1)
    expect(spotForNote(100, 60, 'major').ring).toBe(1)
  })

  it('snaps notes outside the key but keeps their real pitch', () => {
    expect(spotForNote(61, 60, 'major')).toEqual({ degree: 0, ring: 0 })
    const notes = [...tune(4).slice(0, 15), [61, 15, 1]]
    const { song } = convert(makeMidi([{ notes }]))
    expect(song.melody.at(-1).midi).toBe(61)
  })

  it('uses a minor scale in a minor key', () => {
    expect(spotForNote(63, 60, 'minor')).toEqual({ degree: 2, ring: 0 })
  })

  it('centres the main octave on the melody, whatever octave it was written in', () => {
    const { song } = convert(makeMidi([{ notes: tune(4, 24) }]), { key: 'C major' })
    expect(song.home).toBe(84)
    expect(song.melody.every((n) => n.spot.ring === 0)).toBe(true)
  })
})

describe('main notes', () => {
  const note = (beat, beats = 0.5, degree = 0) => ({ beat, beats, midi: 60, spot: { degree, ring: 0 } })
  const seconds = (list, beatSeconds) => list.filter((n) => n.catch).map((n) => n.beat * beatSeconds)

  it('marks a note about every 2 seconds, never too close, however quick the melody', () => {
    const quick = Array.from({ length: 240 }, (_, i) => [C_MAJOR[i % 8], i * 0.25, 0.25])
    const { song, report } = convert(makeMidi([{ notes: quick }], { bpm: 120 }))
    const times = seconds(song.melody, 0.5)
    const gaps = times.slice(1).map((t, i) => t - times[i])
    for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(1.5)
    expect(gaps.reduce((a, b) => a + b) / gaps.length).toBeGreaterThan(1.7)
    expect(gaps.reduce((a, b) => a + b) / gaps.length).toBeLessThan(2.3)
    expect(report.catches).toBe(times.length)
    expect(report.autoPlayed).toBe(song.melody.length - times.length)
  })

  it('keeps every other note, so the whole melody is still heard', () => {
    const quick = Array.from({ length: 32 }, (_, i) => [C_MAJOR[i % 8], i * 0.25, 0.25])
    expect(convert(makeMidi([{ notes: quick }])).song.melody).toHaveLength(32)
  })

  it('prefers downbeats', () => {
    const steady = Array.from({ length: 64 }, (_, i) => ({ ...note(i * 0.5), spot: { degree: i % 8, ring: 0 } }))
    const marked = markMainNotes(steady, 0.5, 4)
    const onBars = marked.filter((n) => n.catch && n.beat % 4 === 0).length
    expect(onBars / marked.filter((n) => n.catch).length).toBeGreaterThan(0.8)
  })

  it('prefers a long note over a short one nearby', () => {
    const marked = markMainNotes([note(0, 1), note(4.5, 0.5, 1), note(5, 3, 2), note(8, 0.5, 3)], 0.5, 4)
    expect(marked.find((n) => n.beat === 5).catch).toBe(true)
    expect(marked.find((n) => n.beat === 4.5).catch).toBe(false)
  })

  it('prefers moving to a new spot over staying on one', () => {
    const marked = markMainNotes([note(0, 1, 0), note(3, 1, 0), note(5, 1, 5)], 0.5, 4)
    const chosen = marked.filter((n) => n.catch)
    expect(chosen[1].spot.degree).toBe(5)
  })

  it('catches every note when the song is already slow enough', () => {
    const slow = [note(0, 2), note(4, 2, 1), note(8, 2, 2)]
    expect(markMainNotes(slow, 0.5, 4).every((n) => n.catch)).toBe(true)
  })

  it('picks up again after a long rest, and warns about it', () => {
    const { song, report } = convert(makeMidi([{ notes: [[60, 0, 1], [64, 40, 1], [67, 44, 1]] }], { bpm: 120 }), { bars: [1, 12] })
    expect(song.melody.every((n) => n.catch)).toBe(true)
    expect(report.warnings.join(' ')).toMatch(/nothing to catch/)
  })

  it('a slower tempo gives more of the notes to catch', () => {
    const quick = Array.from({ length: 64 }, (_, i) => [C_MAJOR[i % 8], i * 0.5, 0.5])
    const midi = makeMidi([{ notes: quick }], { bpm: 120 })
    expect(convert(midi, { tempo: 60 }).report.catches).toBeGreaterThan(convert(midi).report.catches)
  })
})

describe('choosing a section', () => {
  it('uses only the chosen bars, starting from beat 0', () => {
    const { song, report } = convert(makeMidi([{ notes: tune(16) }]), { bars: [5, 8] })
    expect(song.beats).toBe(16)
    expect(song.melody[0].beat).toBe(0)
    expect(song.melody.at(-1).beat).toBe(15)
    expect(report.seconds).toBe(8)
  })

  it('defaults to about a minute from the first melody note', () => {
    const notes = tune(100).map(([m, beat, b]) => [m, beat + 16, b])
    const { song, report } = convert(makeMidi([{ notes }], { bpm: 120 }))
    expect(song.melody[0].beat).toBe(0)
    expect(report.seconds).toBe(60)
  })

  it('stops at the end of a short song', () => {
    const { report } = convert(makeMidi([{ notes: tune(4) }], { bpm: 120 }))
    expect(report.seconds).toBe(8)
  })

  it('handles 3/4 bars', () => {
    const notes = Array.from({ length: 24 }, (_, i) => [C_MAJOR[i % 8], i, 1])
    const { song } = convert(makeMidi([{ notes }], { signature: [3, 4] }), { bars: [2, 3] })
    expect(song.beatsPerBar).toBe(3)
    expect(song.beats).toBe(6)
    expect(song.melody[0].midi).toBe(C_MAJOR[3])
  })

  it('cuts off notes held past the end', () => {
    const { song } = convert(makeMidi([{ notes: [[60, 0, 1], [64, 3, 8]] }]), { bars: [1, 1] })
    expect(song.melody.at(-1).beats).toBe(1)
  })
})

describe('the song it writes', () => {
  it('uses the file tempo, or the config one', () => {
    const midi = makeMidi([{ notes: tune(4) }], { bpm: 100 })
    expect(convert(midi).song.bpm).toBe(100)
    expect(convert(midi, { tempo: 70 }).song.bpm).toBe(70)
  })

  it('titles itself from the file name unless told otherwise', () => {
    const midi = makeMidi([{ notes: tune(4) }])
    expect(convert(midi).song.title).toBe('test song')
    expect(convert(midi, { title: 'mine' }).song.title).toBe('mine')
  })

  it('thins heavy backing so the synth can keep up', () => {
    const wall = Array.from({ length: 16 }, (_, beat) => Array.from({ length: 12 }, (_, i) => [40 + i, beat, 1])).flat()
    const { song } = convert(makeMidi([{ name: 'Lead', notes: tune(4) }, { name: 'Pad', notes: wall }]))
    const onBeatZero = song.backing.filter((n) => n.beat === 0)
    expect(onBeatZero.length).toBeLessThanOrEqual(4)
    expect(onBeatZero.map((n) => n.midi)).toContain(40)
  })
})

describe('bad input', () => {
  it('explains a file with no notes', () => {
    expect(() => convert(makeMidi([{ notes: [] }]))).toThrow(/no pitched notes/)
  })

  it('explains a file with only drums', () => {
    expect(() => convert(makeMidi([{ notes: [[38, 0, 1]], percussion: true }]))).toThrow(/no pitched notes/)
  })

  it('explains an empty section', () => {
    expect(() => convert(makeMidi([{ notes: tune(2) }]), { bars: [50, 60] })).toThrow(/no melody notes/)
  })

  it('explains bad settings', () => {
    const midi = makeMidi([{ notes: tune(2) }])
    expect(() => convert(midi, { bars: [8, 2] })).toThrow(/bars should look like/)
    expect(() => convert(midi, { melodyTrack: 9 })).toThrow(/melodyTrack 9/)
    expect(() => convert(midi, { tempo: -5 })).toThrow(/positive/)
  })
})
