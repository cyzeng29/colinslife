// One throw to learn the game with: a single note to catch, on the short curve
// in gameScenes.js. Played with no count-in and no deadline (see useFetchGame).
import { create as copy } from '../../data/content.js'

export const PRACTICE_ID = 'practice'

export function makePracticeSong() {
  return {
    id: PRACTICE_ID,
    title: copy.practiceTitle,
    bpm: 150,
    beatsPerBar: 4,
    key: 'A major',
    home: 69,
    beats: 0,
    melody: [{ beat: 0, beats: 2, midi: 69, catch: true }],
    backing: [],
  }
}
