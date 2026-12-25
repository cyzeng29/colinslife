// Places a song's notes along a drawn scene: each stroke's curve is shared out
// between the notes of its phrase, by how long each one waits for, so what's left
// to paint before a note is `segment` and where it lands is `place`.
import { SCENES } from '../../data/gameScenes.js'
import { MACHINE } from './field.js'

const POINT_SPACING = 4 // board units between points on a smoothed curve
const CURVE_SAMPLES = 24 // slices of each span while measuring the curve
const TAPER = 70 // board units the line takes to swell in and thin out
const PACE = 0.8 // board units per millisecond, so the brush keeps one width

export const sceneFor = (songId) => SCENES[songId] ?? null

// Where the frisbee machine stands: a scene can move it clear of its drawing
export const machineFor = (scene) => (scene?.machine ? { x: scene.machine[0], y: scene.machine[1] } : MACHINE)

// A Catmull-Rom curve through the points, as [x, y] points close together
function smooth(points, closed) {
  const at = (i) => (closed ? points[(i + points.length) % points.length] : points[Math.max(0, Math.min(points.length - 1, i))])
  const spans = closed ? points.length : points.length - 1
  const dense = []
  for (let i = 0; i < spans; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let n = 0; n < CURVE_SAMPLES; n++) {
      const t = n / CURVE_SAMPLES
      const blend = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)
      dense.push({ x: blend(0), y: blend(1) })
    }
  }
  const last = closed ? points[0] : points[points.length - 1]
  dense.push({ x: last[0], y: last[1] })
  return dense
}

// Even spacing along the curve, with each point's pressure: thin at the ends, and
// a slow swell between, as a hand makes. `t` is a steady pace, so width comes from
// the pressure and not from how quickly the player happened to move.
function strokeLine(stroke) {
  const dense = smooth(stroke.points, stroke.closed)
  const line = [{ ...dense[0], arc: 0 }]
  let arc = 0
  let sinceLast = 0
  for (let i = 1; i < dense.length; i++) {
    const step = Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y)
    arc += step
    sinceLast += step
    if (sinceLast >= POINT_SPACING || i === dense.length - 1) {
      line.push({ ...dense[i], arc })
      sinceLast = 0
    }
  }
  return line.map((p) => {
    const ends = Math.min(1, Math.min(p.arc, arc - p.arc) / TAPER)
    return { x: p.x, y: p.y, t: p.arc / PACE, pressure: (0.1 + 0.9 * ends) * (0.5 + 0.12 * Math.sin(p.arc / 55)) }
  })
}

// Each note's share of the stroke: the wait before it, with the first note given
// the same as the one after it (or an even share, alone)
function shareOut(notes, length) {
  const waits = notes.map((n, i) => (i ? n.beat - notes[i - 1].beat : notes.length > 1 ? notes[1].beat - n.beat : 1))
  const total = waits.reduce((sum, w) => sum + w, 0)
  let walked = 0
  return waits.map((wait) => {
    walked += wait
    return Math.round((walked / total) * (length - 1))
  })
}

// The song's main notes, each with its `place` and the `segment` of line that
// leads to it. `startsStroke` marks the first of each phrase: the brush lifts first.
export function placeOnScene(song, scene) {
  const notes = song.melody.filter((n) => n.catch)
  return scene.strokes.flatMap((stroke) => {
    const own = notes.filter((n) => n.beat >= stroke.from && n.beat < stroke.to)
    if (!own.length) return []
    const line = strokeLine(stroke)
    let from = 0
    return shareOut(own, line.length).map((to, i) => {
      const segment = line.slice(from, to + 1)
      from = to
      return { ...own[i], place: { x: line[to].x, y: line[to].y }, segment, startsStroke: i === 0 }
    })
  })
}
