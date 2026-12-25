// A made-up tune for trying the game before any real songs are added. Only
// offered while developing.
import { markMainNotes, spotForNote } from './midiToSong.js'

const HOME = 60
const BPM = 112
const BARS_PER_CHORD = [
  [[60, 1], [64, 0.5], [67, 0.5], [72, 2]],
  [[69, 1], [67, 0.5], [65, 0.5], [64, 2]],
  [[65, 1], [69, 0.5], [72, 0.5], [71, 2]],
  [[67, 1], [65, 0.5], [64, 0.5], [62, 2]],
]
const CHORDS = [[36, 48, 52, 55], [41, 48, 53, 57], [38, 50, 53, 57], [43, 50, 55, 59]]
const BARS = 16

export function makeDemoSong() {
  const notes = []
  const backing = []
  for (let bar = 0; bar < BARS; bar++) {
    const beat = bar * 4
    let at = beat
    for (const [midi, beats] of BARS_PER_CHORD[bar % 4]) {
      notes.push({ beat: at, beats, midi, spot: spotForNote(midi, HOME, 'major') })
      at += beats
    }
    for (const midi of CHORDS[bar % 4]) backing.push({ beat, beats: 4, midi, velocity: 0.5 })
  }
  const melody = markMainNotes(notes, 60 / BPM, 4)
  return { id: 'demo', title: 'test tune', bpm: BPM, beatsPerBar: 4, key: 'C major', home: HOME, beats: BARS * 4, melody, backing }
}
