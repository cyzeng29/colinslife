// The game's coordinates. The field (spots, machine, Kora's home) is always
// BOARD.w x BOARD.h and always fits on screen. Paint can go further, across
// EXTENT, so the page is covered whatever the window's shape.
export const BOARD = { w: 1000, h: 600 }
export const EXTENT = { x: -500, y: -300, w: 2000, h: 1200 }

const within = (t) => Math.min(1, Math.max(0, t))

// Where a pointer is, in board units, on an element covering the whole EXTENT
export function boardPoint(e, element) {
  const rect = element.getBoundingClientRect()
  return {
    x: EXTENT.x + within((e.clientX - rect.left) / rect.width) * EXTENT.w,
    y: EXTENT.y + within((e.clientY - rect.top) / rect.height) * EXTENT.h,
  }
}

// An SVG path through the points, rounded off between them
export function stringPath(points) {
  if (!points.length) return ''
  const [first, ...rest] = points
  let d = `M${first.x} ${first.y}`
  rest.forEach((p, i) => {
    const next = rest[i + 1]
    if (next) d += ` Q${p.x} ${p.y} ${(p.x + next.x) / 2} ${(p.y + next.y) / 2}`
    else d += ` L${p.x} ${p.y}`
  })
  return d
}
