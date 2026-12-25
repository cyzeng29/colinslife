// Image steps for the game's sprites: filling a drawn outline so nothing shows
// through it, and shrinking. Images are { width, height, data } as in png.mjs.

const INK = 40 // this opaque (0-255) counts as a drawn line

// Marks every pixel within `radius` of a marked pixel, walking outwards
function grow(mask, width, height, radius) {
  const out = Uint8Array.from(mask)
  let frontier = []
  mask.forEach((on, i) => on && frontier.push(i))
  for (let step = 0; step < radius && frontier.length; step++) {
    const next = []
    for (const i of frontier) {
      const x = i % width
      for (const n of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (n >= 0 && n < out.length && !out[n]) {
          out[n] = 1
          next.push(n)
        }
      }
    }
    frontier = next
  }
  return out
}

// Paints `color` under the lines, inside whatever they enclose. Gaps in the
// line up to about twice `bridge` wide are treated as closed. The lines
// themselves are left as drawn.
export function fillEnclosed({ width, height, data }, color, bridge) {
  const ink = new Uint8Array(width * height)
  for (let i = 0; i < ink.length; i++) ink[i] = data[i * 4 + 3] >= INK ? 1 : 0
  const walls = grow(ink, width, height, bridge)

  // Everything reachable from the edge without crossing a wall is outside
  const outside = new Uint8Array(width * height)
  const stack = []
  const visit = (i) => {
    if (!walls[i] && !outside[i]) {
      outside[i] = 1
      stack.push(i)
    }
  }
  for (let x = 0; x < width; x++) {
    visit(x)
    visit((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    visit(y * width)
    visit(y * width + width - 1)
  }
  while (stack.length) {
    const i = stack.pop()
    const x = i % width
    if (x > 0) visit(i - 1)
    if (x < width - 1) visit(i + 1)
    if (i >= width) visit(i - width)
    if (i < width * (height - 1)) visit(i + width)
  }

  // Walls were thickened, so give that back on the outer side
  const fullOutside = grow(outside, width, height, bridge)
  const result = Buffer.from(data)
  for (let i = 0; i < ink.length; i++) {
    if (fullOutside[i]) continue
    const at = i * 4
    const alpha = data[at + 3] / 255
    for (let c = 0; c < 3; c++) result[at + c] = Math.round(data[at + c] * alpha + color[c] * (1 - alpha))
    result[at + 3] = 255
  }
  return { width, height, data: result }
}

// Recolours everything drawn, keeping how opaque each pixel is
export function tint({ width, height, data }, color) {
  const result = Buffer.from(data)
  for (let at = 0; at < result.length; at += 4) {
    if (result[at + 3]) for (let c = 0; c < 3; c++) result[at + c] = color[c]
  }
  return { width, height, data: result }
}

// Shrinks by averaging, weighted by opacity so edges don't pick up a dark fringe
export function shrink({ width, height, data }, outWidth, outHeight) {
  const result = Buffer.alloc(outWidth * outHeight * 4)
  for (let y = 0; y < outHeight; y++) {
    const y0 = Math.floor((y * height) / outHeight)
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * height) / outHeight))
    for (let x = 0; x < outWidth; x++) {
      const x0 = Math.floor((x * width) / outWidth)
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * width) / outWidth))
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const at = (sy * width + sx) * 4
          const alpha = data[at + 3]
          r += data[at] * alpha
          g += data[at + 1] * alpha
          b += data[at + 2] * alpha
          a += alpha
        }
      }
      const at = (y * outWidth + x) * 4
      const count = (y1 - y0) * (x1 - x0)
      if (a) {
        result[at] = Math.round(r / a)
        result[at + 1] = Math.round(g / a)
        result[at + 2] = Math.round(b / a)
        result[at + 3] = Math.round(a / count)
      }
    }
  }
  return { width: outWidth, height: outHeight, data: result }
}

// The outline of the biggest solid shape in an image, as points in order around
// it, in the image's pixels. Holes and smaller separate pieces are ignored.
export function outerContour({ width, height, data }, threshold = 40) {
  const on = new Uint8Array(width * height)
  for (let i = 0; i < on.length; i++) on[i] = data[i * 4 + 3] >= threshold ? 1 : 0

  // Keep only the largest connected piece
  const seen = new Uint8Array(on.length)
  let best = []
  for (let i = 0; i < on.length; i++) {
    if (!on[i] || seen[i]) continue
    const piece = []
    const stack = [i]
    seen[i] = 1
    while (stack.length) {
      const at = stack.pop()
      piece.push(at)
      const x = at % width
      for (const n of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
        if (n >= 0 && n < on.length && on[n] && !seen[n]) {
          seen[n] = 1
          stack.push(n)
        }
      }
    }
    if (piece.length > best.length) best = piece
  }
  if (!best.length) return []
  const inside = new Uint8Array(on.length)
  for (const at of best) inside[at] = 1

  // Walk clockwise around its edge, starting from its top-left pixel
  const steps = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
  const isOn = (x, y) => x >= 0 && y >= 0 && x < width && y < height && inside[y * width + x]
  const start = Math.min(...best)
  const startX = start % width
  const startY = Math.floor(start / width)
  const points = [{ x: startX, y: startY }]
  let x = startX
  let y = startY
  let search = 7
  for (let guard = 0; guard < on.length * 2; guard++) {
    let moved = false
    for (let i = 0; i < 8; i++) {
      const d = (search + i) % 8
      if (isOn(x + steps[d][0], y + steps[d][1])) {
        x += steps[d][0]
        y += steps[d][1]
        search = (d + 6) % 8
        moved = true
        break
      }
    }
    if (!moved || (x === startX && y === startY)) break
    points.push({ x, y })
  }
  return points
}
