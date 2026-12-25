// Optional fixes for each song, keyed by its file name in lower case with
// dashes. Everything can be left out if the report from `npm run songs` looks
// and sounds right.
//   title        what the song picker shows
//   bars         [first, last], to use only part of the song
//   melodyTrack  the track number, if it guessed the wrong one
//   tempo        BPM, to slow a song down
//   key          like 'G major', if it guessed the wrong one
//   melodyFloor  the lowest note a melody can use (60 is middle C), for piano
//                pieces where the left hand would otherwise get picked
//   every        seconds between notes to catch (2 unless set): fewer seconds
//                means more places to paint to, for a more detailed scene
//   flight       seconds a frisbee is in the air (1.2 unless set): keep it
//                under `every`, so one lands before the next is thrown
export default {
  'a-sky-full-of-stars': { title: 'a sky full of stars' },
  'rivers-flow-in-you': { title: 'river flows in you', melodyFloor: 60, every: 1, flight: 0.8 },
}
