// The guided brush: the player's hand traces the dotted line and the brush keeps to it.
export const GUIDE_REACH = 40 // how near the line, in board units, a hand must be to move the brush
export const GUIDE_AHEAD = 64 // how far along the line from the brush a hand can pick it up

// The dotted line still to paint, as an SVG path through the points
export function guidePath(points) {
  if (points.length < 2) return ''
  return 'M' + points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')
}

// How far along `segment` the brush has got, given where the hand is. The line
// has to be traced: only the stretch just ahead of the brush counts, so resting
// on the place the frisbee will land paints nothing. Never goes back.
export function progressAlong(segment, hand, progress, reach = GUIDE_REACH, ahead = GUIDE_AHEAD) {
  let best = progress
  let nearest = Infinity
  let along = 0
  for (let i = progress; i < segment.length; i++) {
    if (i > progress) along += Math.hypot(segment[i].x - segment[i - 1].x, segment[i].y - segment[i - 1].y)
    if (along > ahead) break
    const off = Math.hypot(segment[i].x - hand.x, segment[i].y - hand.y)
    if (off <= nearest) {
      nearest = off
      best = i
    }
  }
  return nearest <= reach ? best : progress
}

// The hand's way from where it was to where it is, in short steps, so a quick
// sweep along the line counts as much as a slow one
export function handPath(from, to, step = 12) {
  if (!from) return [to]
  const pieces = Math.min(60, Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / step)))
  return Array.from({ length: pieces }, (_, i) => {
    const t = (i + 1) / pieces
    return { ...to, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
  })
}
