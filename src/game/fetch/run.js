// Kora and the line she's following: whether it reaches the place a frisbee will
// land, and how far along it she should be to get there exactly as it does.

export const CATCH_RADIUS = 50 // how close a line must pass to a landing place
const SPACING = 8 // lines are measured at this spacing, so fast strokes can't skip one

const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)

// The straight bit from Kora to where the paint begins, then the paint itself
export function pathFrom(start, ink) {
  const path = [{ x: start.x, y: start.y }]
  for (const to of ink) {
    const from = path[path.length - 1]
    const pieces = Math.max(1, Math.ceil(distance(from, to) / SPACING))
    for (let j = 1; j <= pieces; j++) {
      path.push({ x: from.x + ((to.x - from.x) * j) / pieces, y: from.y + ((to.y - from.y) * j) / pieces })
    }
  }
  return path
}

// Where the path gets closest on its first pass by the place, or null if it
// hasn't reached it. Kora standing there already counts.
export function reachIndex(path, place) {
  let at = 0
  while (at < path.length && distance(path[at], place) > CATCH_RADIUS) at += 1
  if (at === path.length) return null
  while (at + 1 < path.length && distance(path[at + 1], place) < distance(path[at], place)) at += 1
  return at
}

function arcsOf(path) {
  const arcs = [0]
  for (let i = 1; i < path.length; i++) arcs.push(arcs[i - 1] + distance(path[i - 1], path[i]))
  return arcs
}

function pointAtArc(path, arcs, arc) {
  let i = 0
  while (i + 1 < arcs.length && arcs[i + 1] <= arc) i += 1
  if (i === arcs.length - 1) return path[i]
  const span = arcs[i + 1] - arcs[i]
  const t = span ? (arc - arcs[i]) / span : 0
  return { x: path[i].x + (path[i + 1].x - path[i].x) * t, y: path[i].y + (path[i + 1].y - path[i].y) * t }
}

// Moves her on by `beats`, with `left` beats until the frisbee lands. She paces
// herself to reach the place on the beat, or else the end of the paint so far.
export function stepKora(kora, ink, place, beats, left) {
  const path = pathFrom(kora.start, ink)
  const arcs = arcsOf(path)
  const reach = place ? reachIndex(path, place) : null
  const goal = reach !== null ? arcs[reach] : arcs[arcs.length - 1]
  const share = left <= beats ? 1 : beats / left
  const arc = Math.max(kora.arc, kora.arc + (goal - kora.arc) * share)
  const { x, y } = pointAtArc(path, arcs, arc)
  return { ...kora, arc, x, y, moving: arc - kora.arc > 0.01 }
}
