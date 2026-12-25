// Turns a parsed MIDI file into a song the fetch game can play: a one-note-at-a-
// time melody placed on the field, with its main notes marked to catch, and the
// other notes as backing. Knows nothing about files, so the build script and
// (later) a browser upload can share it. Everything is in beats from the start.

export const MAIN_NOTE_SECONDS = 2 // about how often there's a note to catch
const MIN_GAP = 0.75 // never closer together than this share of the usual gap
const MAX_GAP = 1.5 // look this far ahead for the next main note
const LONG_GAP_SECONDS = 6 // warn when nothing happens for this long
const DEFAULT_SECONDS = 60
const CHORD_WINDOW = 0.03 // notes this close together in beats start "at once"
const BACKING_PER_ONSET = 4
const BACKING_PER_BEAT = 6 // what the browser synth can comfortably play

const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const PITCH_CLASS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11, 12], minor: [0, 2, 3, 5, 7, 8, 10, 12] }
// Krumhansl-Kessler: how much each note of a key tends to be heard
const KEY_PROFILES = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
}

const round = (n) => Math.round(n * 1000) / 1000

function tracksWithBeats(midi) {
  const ppq = midi.header.ppq
  return midi.tracks.map((track, index) => ({
    index,
    name: track.name || track.instrument?.name || '',
    family: track.instrument?.family || '',
    percussion: Boolean(track.instrument?.percussion) || track.channel === 9,
    notes: track.notes
      .map((n) => ({ midi: n.midi, beat: n.ticks / ppq, beats: n.durationTicks / ppq, velocity: n.velocity ?? 0.7 }))
      .sort((a, b) => a.beat - b.beat || b.midi - a.midi),
  }))
}

function overlapShare(notes) {
  if (notes.length < 2) return 0
  let overlaps = 0
  for (let i = 1; i < notes.length; i++) {
    if (notes[i].beat < notes[i - 1].beat + notes[i - 1].beats - CHORD_WINDOW) overlaps += 1
  }
  return overlaps / (notes.length - 1)
}

function melodyScore(track) {
  const label = `${track.name} ${track.family}`
  const mean = track.notes.reduce((sum, n) => sum + n.midi, 0) / track.notes.length
  let score = Math.max(-1, Math.min(1, (mean - 60) / 24))
  score += (1 - overlapShare(track.notes)) * 2
  if (/melody|lead|vocal|voice|sing|solo|main/i.test(label)) score += 3
  if (/bass|drum|pad|chord|accomp|rhythm|percuss/i.test(label)) score -= 3
  if (track.notes.length < 8) score -= 5
  return score
}

function pickMelodyTrack(tracks, wanted) {
  if (wanted !== undefined) {
    const track = tracks[wanted]
    if (!track?.notes.length) throw new Error(`melodyTrack ${wanted} has no notes`)
    return track
  }
  const usable = tracks.filter((t) => !t.percussion && t.notes.length)
  if (!usable.length) throw new Error('no pitched notes in this file')
  return usable.reduce((best, t) => (melodyScore(t) > melodyScore(best) ? t : best))
}

// One note at a time: the highest of any that start together, each cut off
// when the next begins. Returns what was kept and what was left over.
function skyline(notes) {
  const kept = []
  const left = []
  for (const note of notes) {
    const last = kept[kept.length - 1]
    if (last && note.beat - last.beat < CHORD_WINDOW) {
      if (note.midi > last.midi) {
        left.push(last)
        kept[kept.length - 1] = { ...note }
      } else left.push(note)
    } else {
      if (last) last.beats = Math.min(last.beats, note.beat - last.beat)
      kept.push({ ...note })
    }
  }
  return { kept, left }
}

export function parseKey(text) {
  const match = /^([A-Ga-g])([#b]?)\s+(major|minor)$/.exec(String(text).trim())
  if (!match) throw new Error(`can't read key "${text}": write it like "G major" or "F# minor"`)
  const accidental = { '#': 1, b: -1, '': 0 }[match[2]]
  return makeKey((PITCH_CLASS[match[1].toUpperCase()] + accidental + 12) % 12, match[3])
}

const makeKey = (tonic, mode) => ({ tonic, mode, name: `${NOTE_NAMES[tonic]} ${mode}` })

export function estimateKey(notes) {
  const weights = new Array(12).fill(0)
  for (const n of notes) weights[n.midi % 12] += n.beats
  const mean = (list) => list.reduce((a, b) => a + b, 0) / 12
  const correlate = (profile, tonic) => {
    const ma = mean(profile)
    const mb = mean(weights)
    let top = 0
    let da = 0
    let db = 0
    for (let i = 0; i < 12; i++) {
      const a = profile[i] - ma
      const b = weights[(i + tonic) % 12] - mb
      top += a * b
      da += a * a
      db += b * b
    }
    return da && db ? top / Math.sqrt(da * db) : -1
  }
  let best = makeKey(0, 'major')
  let bestScore = -Infinity
  for (const mode of ['major', 'minor']) {
    for (let tonic = 0; tonic < 12; tonic++) {
      const score = correlate(KEY_PROFILES[mode], tonic)
      if (score > bestScore) {
        bestScore = score
        best = makeKey(tonic, mode)
      }
    }
  }
  return best
}

// The low "do" that keeps the most melody notes within its octave
function pickHome(notes, key) {
  let best = 60 + key.tonic
  let bestCount = -1
  for (let home = key.tonic; home <= 120; home += 12) {
    const count = notes.filter((n) => n.midi >= home && n.midi <= home + 12).length
    if (count > bestCount) {
      bestCount = count
      best = home
    }
  }
  return best
}

// Nearest scale step, with ties going to the lower one
function nearestDegree(semitones, scale) {
  let best = 0
  scale.forEach((step, degree) => {
    if (Math.abs(step - semitones) < Math.abs(scale[best] - semitones)) best = degree
  })
  return best
}

// degree 0 to 7 runs clockwise from 12 o'clock. ring 0 is the main octave, -1
// the inner ring (lower), 1 the outer ring (higher). Notes further away than
// that stay on the nearest ring.
export function spotForNote(midi, home, mode) {
  const scale = SCALES[mode]
  const distance = midi - home
  if (distance >= 0 && distance <= 12) return { degree: nearestDegree(distance, scale), ring: 0 }
  if (distance > 12) {
    const within = ((distance - 13) % 12) + 1
    return { degree: nearestDegree(within, scale), ring: 1 }
  }
  return { degree: nearestDegree(((distance % 12) + 12) % 12, scale), ring: -1 }
}

const sameSpot = (a, b) => a.degree === b.degree && a.ring === b.ring

// How much a note feels like a main note: on a strong beat and held for a while
function noteWeight(note, beatsPerBar) {
  const place = note.beat % beatsPerBar
  const onBeat = (at) => Math.abs(place - at) < CHORD_WINDOW
  let strength = 0
  if (onBeat(0)) strength = 3
  else if (onBeat(beatsPerBar / 2)) strength = 2
  else if (Math.abs(place - Math.round(place)) < CHORD_WINDOW) strength = 1
  return strength + Math.min(note.beats, 4) * 0.75
}

// Picks the notes to catch, about one every `every` seconds. Each is the best
// of those that come at a comfortable distance after the last, with a nudge
// towards a new spot so there's something to paint. The rest play by themselves.
export function markMainNotes(melody, beatSeconds, beatsPerBar, every = MAIN_NOTE_SECONDS) {
  const chosen = new Set()
  let last = null
  let index = 0
  while (index < melody.length) {
    const earliest = last ? last.beat + (every * MIN_GAP) / beatSeconds : melody[0].beat
    const latest = last ? last.beat + (every * MAX_GAP) / beatSeconds : melody[0].beat + every / beatSeconds
    while (index < melody.length && melody[index].beat < earliest - CHORD_WINDOW) index += 1
    if (index === melody.length) break
    const window = []
    for (let i = index; i < melody.length && melody[i].beat <= latest + CHORD_WINDOW; i++) window.push(melody[i])
    if (!window.length) window.push(melody[index]) // a long rest: take the next note after it
    const score = (note) => {
      const gapPenalty = last ? Math.abs((note.beat - last.beat) * beatSeconds - every) : 0
      const samePenalty = last && sameSpot(note.spot, last.spot) ? 1.5 : 0
      return noteWeight(note, beatsPerBar) - gapPenalty - samePenalty
    }
    const best = window.reduce((a, b) => (score(b) > score(a) ? b : a))
    chosen.add(best)
    last = best
  }
  return melody.map((n) => ({ ...n, catch: chosen.has(n) }))
}

function thinBacking(notes) {
  const onsets = new Map()
  for (const n of notes) {
    const key = Math.round(n.beat * 4)
    if (!onsets.has(key)) onsets.set(key, [])
    onsets.get(key).push(n)
  }
  const perOnset = [...onsets.values()].flatMap((group) => {
    const unique = [...new Map(group.map((n) => [n.midi, n])).values()].sort((a, b) => a.midi - b.midi)
    const [lowest, ...rest] = unique
    rest.sort((a, b) => b.velocity - a.velocity)
    return [lowest, ...rest.slice(0, BACKING_PER_ONSET - 1)]
  })
  const beats = new Map()
  for (const n of perOnset) {
    const key = Math.floor(n.beat)
    if (!beats.has(key)) beats.set(key, [])
    beats.get(key).push(n)
  }
  return [...beats.values()]
    .flatMap((group) => group.sort((a, b) => b.velocity - a.velocity).slice(0, BACKING_PER_BEAT))
    .sort((a, b) => a.beat - b.beat || a.midi - b.midi)
}

// Which beats to use, as [first, end). Starts at the bar of the first melody
// note unless `bars` (1-based, inclusive) says otherwise.
function chooseRange(melody, beatsPerBar, beatSeconds, bars) {
  if (bars) {
    const [first, last] = bars
    if (!(first >= 1 && last >= first)) throw new Error(`bars should look like [17, 40], got [${bars}]`)
    return [(first - 1) * beatsPerBar, last * beatsPerBar]
  }
  const start = Math.floor(melody[0].beat / beatsPerBar) * beatsPerBar
  const lastNote = melody[melody.length - 1]
  const songEnd = lastNote.beat + lastNote.beats
  const wantedBars = Math.max(1, Math.ceil(DEFAULT_SECONDS / beatSeconds / beatsPerBar))
  return [start, Math.min(start + wantedBars * beatsPerBar, Math.ceil((songEnd - start) / beatsPerBar) * beatsPerBar + start)]
}

function clip(notes, start, end) {
  return notes
    .filter((n) => n.beat >= start - CHORD_WINDOW && n.beat < end - CHORD_WINDOW)
    .map((n) => ({ ...n, beat: Math.max(0, n.beat - start), beats: Math.min(n.beats, end - n.beat) }))
}

function firstTempo(header) {
  return header.tempos?.[0]?.bpm ?? 120
}

// `options` are the song's entry in music/songs.config.mjs: title, bars,
// melodyTrack, tempo, key and melodyFloor, all optional. Returns { song, report }.
export function midiToSong(midi, { id, ...options }) {
  const warnings = []
  const tracks = tracksWithBeats(midi)
  const melodyTrack = pickMelodyTrack(tracks, options.melodyTrack)
  // Below the floor is accompaniment, however high it is at that moment
  const floor = options.melodyFloor ?? 0
  const { kept, left: leftOver } = skyline(melodyTrack.notes.filter((n) => n.midi >= floor))
  if (!kept.length) throw new Error(`no notes at or above melodyFloor ${floor}`)
  const left = [...leftOver, ...melodyTrack.notes.filter((n) => n.midi < floor)]

  const signature = midi.header.timeSignatures?.[0]?.timeSignature ?? [4, 4]
  const beatsPerBar = (signature[0] * 4) / signature[1]
  if ((midi.header.timeSignatures?.length ?? 0) > 1) warnings.push('time signature changes: bar numbers may drift after the first change')

  const bpm = options.tempo ?? firstTempo(midi.header)
  if (!(bpm > 0)) throw new Error(`tempo should be a positive number, got ${bpm}`)
  if (!options.tempo && new Set((midi.header.tempos ?? []).map((t) => Math.round(t.bpm))).size > 1) {
    warnings.push(`tempo changes in the file: using the first, ${Math.round(bpm)} BPM`)
  }
  const beatSeconds = 60 / bpm

  const [start, end] = chooseRange(kept, beatsPerBar, beatSeconds, options.bars)
  const melodyNotes = clip(kept, start, end)
  if (!melodyNotes.length) throw new Error('no melody notes in the chosen bars')

  const others = tracks.filter((t) => t !== melodyTrack && !t.percussion).flatMap((t) => t.notes)
  const backingNotes = clip([...others, ...left], start, end)

  const key = options.key ? parseKey(options.key) : estimateKey([...melodyNotes, ...backingNotes])
  const home = pickHome(melodyNotes, key)
  const placed = melodyNotes.map((n) => ({ ...n, spot: spotForNote(n.midi, home, key.mode) }))
  const melody = markMainNotes(placed, beatSeconds, beatsPerBar, options.every)
  const totalBeats = end - start
  const backing = thinBacking(backingNotes)

  const mainBeats = melody.filter((n) => n.catch).map((n) => n.beat)
  const gaps = mainBeats.slice(1).map((beat, i) => (beat - mainBeats[i]) * beatSeconds)
  const longestGap = gaps.length ? Math.max(...gaps) : 0
  if (longestGap > LONG_GAP_SECONDS) warnings.push(`a ${longestGap.toFixed(1)}s stretch with nothing to catch: the melody rests here, or try a different section or melodyTrack`)
  if (melodyTrack.notes.length !== kept.length && overlapShare(melodyTrack.notes) > 0.3) {
    warnings.push(`the melody track plays chords, so its top notes were used: listen for wrong notes, or set melodyTrack`)
  }

  const song = {
    id,
    title: options.title ?? id.replace(/-/g, ' '),
    bpm: round(bpm),
    beatsPerBar,
    key: key.name,
    home,
    beats: round(totalBeats),
    ...(options.flight ? { flight: options.flight } : {}),
    melody: melody.map((n) => ({ beat: round(n.beat), beats: round(n.beats), midi: n.midi, spot: n.spot, catch: n.catch })),
    backing: backing.map((n) => ({ beat: round(n.beat), beats: round(n.beats), midi: n.midi, velocity: round(n.velocity) })),
  }

  const catches = melody.filter((n) => n.catch).length
  const report = {
    bpm: Math.round(bpm),
    key: key.name,
    melodyTrack: melodyTrack.index,
    melodyTrackName: melodyTrack.name,
    seconds: Math.round(totalBeats * beatSeconds),
    catches,
    autoPlayed: melody.length - catches,
    averageGap: gaps.length ? gaps.reduce((sum, g) => sum + g, 0) / gaps.length : null,
    spotsUsed: new Set(melody.filter((n) => n.catch).map((n) => n.spot.degree)).size,
    rings: [...new Set(melody.filter((n) => n.catch).map((n) => n.spot.ring))].sort((a, b) => a - b),
    warnings,
  }
  return { song, report }
}
