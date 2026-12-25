// The pictures a song can connect the dots of. Each is one of Colin's drawings
// with its traced outline (`npm run figures`); the frisbees land along that
// outline, in order, so the player's line draws it.
import figures from '../../data/gameFigures.json'
import { MACHINE } from './field.js'

export const FIGURES = figures
const BOX = { w: 820, h: 470 } // on the field, whatever the window's shape
const SAFE_GAP = 55 // dots are never closer than this, just outside what a line has to reach
const SNAPS = [0.2, 0.1, 0] // how far a dot may move to find a corner, as a share of the step between dots: as far as spacing allows
const CORNER_REACH = 6 // outline points either side to judge a corner by

// Where a figure sits on the field, in board units: as big as fits, centred
export function fitFigure({ aspect }) {
  const w = Math.min(BOX.w, BOX.h * aspect)
  const h = w / aspect
  return { x: MACHINE.x - w / 2, y: MACHINE.y - h / 2, w, h }
}

function outlineOnField(figure) {
  const { x, y, w, h } = fitFigure(figure)
  return figure.points.map(([px, py]) => ({ x: x + px * w, y: y + py * h }))
}

const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)

// How sharp a corner the outline makes at point i, looking a little either side
function sharpness(points, i) {
  const a = points[(i - CORNER_REACH + points.length) % points.length]
  const b = points[i]
  const c = points[(i + CORNER_REACH) % points.length]
  return Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y))
}

// Dots at even steps around the outline, each moved to the sharpest corner close
// by. Even steps keep them apart; the corners keep the shape recognisable.
// `offset` is a share of a step to start late by.
function dotsAround(outline, arcs, perimeter, count, offset, snap) {
  const step = perimeter / count
  return Array.from({ length: count }, (_, n) => {
    const wanted = (n + offset) * step
    let best = null
    let bestScore = -1
    outline.forEach((_point, i) => {
      const off = Math.abs(arcs[i] - wanted)
      if (Math.min(off, perimeter - off) <= step * snap) {
        const score = sharpness(outline, i)
        if (score > bestScore) {
          bestScore = score
          best = outline[i]
        }
      }
    })
    return best ?? outline[Math.floor((wanted / perimeter) * outline.length) % outline.length]
  })
}

function dotsInLaps(outline, arcs, perimeter, count, laps, snap) {
  const dots = []
  for (let lap = 0; lap < laps; lap++) {
    const share = Math.floor(((lap + 1) * count) / laps) - Math.floor((lap * count) / laps)
    // Later trips land between the earlier dots, adding detail rather than repeating
    dots.push(...dotsAround(outline, arcs, perimeter, share, lap / laps, snap))
  }
  return dots
}

const wellSpaced = (dots) => dots.every((dot, i) => i === 0 || distance(dots[i - 1], dot) >= SAFE_GAP)

// `count` dots around the figure, in order. A song with more notes than fit on
// one trip around goes around again, using as few trips as keep every dot far
// enough from the last to take painting, since a single trip draws the cleanest line.
export function dotsFor(figure, count) {
  const outline = outlineOnField(figure)
  const arcs = [0]
  for (let i = 1; i < outline.length; i++) arcs.push(arcs[i - 1] + distance(outline[i - 1], outline[i]))
  const perimeter = arcs[arcs.length - 1] + distance(outline[outline.length - 1], outline[0])
  let dots = []
  for (let laps = 1; laps <= count; laps++) {
    for (const snap of SNAPS) {
      dots = dotsInLaps(outline, arcs, perimeter, count, laps, snap)
      if (wellSpaced(dots)) return dots
    }
  }
  return dots
}

// The song's main notes, each with its `place` on the field
export function placeCatches(song, figure) {
  const notes = song.melody.filter((n) => n.catch)
  const dots = dotsFor(figure, notes.length)
  return notes.map((note, i) => ({ ...note, place: dots[i] }))
}
