// A wet acrylic brush for a canvas: a stroke is many separate bristles that
// each carry their own paint, run dry, and pick up wet colour they cross. All
// randomness comes from the seed and each step depends only on distance
// travelled, so a saved stroke repaints exactly however its points arrived.
// Points are in board units: { x, y, pressure?, t? } with t in milliseconds.
import { EXTENT } from './board.js'

export const PAINT_SCALE = 1.5 // canvas pixels per board unit
export const PAINT_SIZE = { w: EXTENT.w * PAINT_SCALE, h: EXTENT.h * PAINT_SCALE }
const canvasX = (x) => Math.round((x - EXTENT.x) * PAINT_SCALE)
const canvasY = (y) => Math.round((y - EXTENT.y) * PAINT_SCALE)

// The game's one brush: a fine liner holding the same green the whole way
export const GREEN_BRUSH = { color: '#3f7d55', seed: 11, width: 0.08, bristles: 10, bristleSize: 0.32, steady: true }

// Where the line was missed, filled in faintly once the song is over
export const PALE_BRUSH = { ...GREEN_BRUSH, color: '#b4cfba' }

const BRISTLES = 64
const STEP = 2.5 // board units between dabs along the stroke
const WIDE = 40 // brush width when moving slowly
const NARROW = 18 // and when moving fast
const FAST = 2.2 // board units per millisecond that counts as fully fast
const SETTLE = 0.06 // how quickly width and direction follow the hand, per step
const LOAD_ROAD = 1500 // board units before a bristle has run nearly dry
const MIN_LOAD = 0.3 // never fully dry, so a long line stays readable
const CLUMPS = 7 // bristles stick together in bunches, which makes the streaks
const GRAIN_CELL = 1.1 // size of the canvas weave, in board units
const SAMPLE_EVERY = 3 // steps between looks at the paint underneath
const PICKUP = 0.035 // how much of the colour underneath a bristle takes on, per step
const RECOVER = 0.012 // how fast a bristle's own paint comes back through, per step
const WET_ALPHA = 40 // paint thinner than this (0-255) isn't picked up

function seededRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function toRgb(hex) {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

const clampByte = (n) => Math.max(0, Math.min(255, Math.round(n)))
const css = ([r, g, b], alpha) => `rgba(${clampByte(r)},${clampByte(g)},${clampByte(b)},${alpha.toFixed(3)})`
const shade = (rgb, amount) => rgb.map((c) => c + amount)

// The canvas weave: a fixed value from 0 to 1 for each spot on the board
function weave(x, y) {
  const n = Math.sin(Math.floor(x / GRAIN_CELL) * 127.1 + Math.floor(y / GRAIN_CELL) * 311.7) * 43758.5453
  return n - Math.floor(n)
}

// A drying bristle skips in long streaks along the stroke, and only the very
// driest ones also miss the low spots of the weave
function isBare(bristle, at, step) {
  const dryness = bristle.dryAt - bristle.load
  if (dryness <= 0) return false
  const streak = Math.sin(step * bristle.rate * 2 + bristle.phase) + Math.sin(step * bristle.rate * 5.3 + bristle.phase * 2)
  if (streak < 1.6 - dryness * 9) return true
  return dryness > 0.1 && weave(at.x, at.y) < dryness * 1.2
}

// Keeps drawing the same random numbers either way, so a seed's strokes don't shift
function ridge(random, steady) {
  const raised = random() < 0.45 ? (random() < 0.5 ? 1 : -1) : 0
  return steady ? 0 : raised
}

// `steady` bristles never run dry, skip or change colour.
function makeBristles(random, color, { count, size, steady }) {
  const base = toRgb(color)
  const clumps = Array.from({ length: CLUMPS }, (_, i) => ({
    middle: -1 + ((i + 0.5) / CLUMPS) * 2 + (random() - 0.5) * 0.2,
    tint: (random() - 0.5) * 42,
  }))
  return Array.from({ length: count }, () => {
    const clump = clumps[Math.floor(random() * CLUMPS)]
    const load = 0.75 + random() * 0.25
    const tint = shade(base, clump.tint + (random() - 0.5) * 22)
    const paint = steady ? base : tint
    const offset = Math.max(-1, Math.min(1, clump.middle + (random() - 0.5) * (3.6 / CLUMPS)))
    return {
      offset,
      thickness: (1 + random() * 2.2) * size,
      load: steady ? 1 : load,
      drain: steady ? 0 : (load - MIN_LOAD) / (LOAD_ROAD * (0.6 + random() * 0.8)),
      wobble: 0.3 + random() * 0.5,
      ridge: ridge(random, steady), // catches light or shadow
      paint,
      rgb: paint,
      // Outer bristles start to skip first, each along its own long dashes
      dryAt: steady ? 0 : 0.34 + Math.abs(offset) * 0.26 + random() * 0.12,
      phase: random() * 100,
      rate: 0.012 + random() * 0.02,
      last: null,
    }
  })
}

// Starts a stroke on ctx, whose transform must already map board units to the
// canvas (see preparePaintContext). Feed it points, then call finish().
// `width` scales the brush, `bristles` and `bristleSize` its hairs, and `steady`
// keeps its paint even from start to finish.
export function createPaintStroke(ctx, { color, seed, width: brushWidth = 1, bristles: count = BRISTLES, bristleSize = 1, steady = false }) {
  const random = seededRandom(seed)
  const bristles = makeBristles(random, color, { count, size: bristleSize, steady })
  let previous = null // last input point
  let curveStart = null
  let carry = 0 // distance walked since the last dab
  let steps = 0
  let halfWidth = null
  let dir = null
  let normal = null
  let targetWidth = WIDE / 2
  let underneath = null
  let finished = false

  function lookUnderneath(x, y) {
    const reach = Math.ceil((WIDE / 2 + 8) * PAINT_SCALE)
    const left = canvasX(x) - reach
    const top = canvasY(y) - reach
    const size = reach * 2
    underneath = { left, top, size, data: ctx.getImageData(left, top, size, size).data }
  }

  function pickUp(bristle, x, y) {
    if (!underneath || steady) return
    const px = canvasX(x) - underneath.left
    const py = canvasY(y) - underneath.top
    if (px < 0 || py < 0 || px >= underneath.size || py >= underneath.size) return
    const at = (py * underneath.size + px) * 4
    const alpha = underneath.data[at + 3]
    if (alpha < WET_ALPHA) return
    const mix = PICKUP * (alpha / 255)
    bristle.rgb = bristle.rgb.map((c, i) => c + (underneath.data[at + i] - c) * mix)
  }

  function segment(rgb, alpha, width, from, to) {
    ctx.strokeStyle = css(rgb, alpha)
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
  }

  function dab(x, y, heading, pressure) {
    dir = dir
      ? { x: dir.x + (heading.x - dir.x) * SETTLE * 3, y: dir.y + (heading.y - dir.y) * SETTLE * 3 }
      : heading
    const length = Math.hypot(dir.x, dir.y) || 1
    const next = { x: -dir.y / length, y: dir.x / length }
    // Doubling back shouldn't twist the brush over and cross all its bristles
    normal = normal && normal.x * next.x + normal.y * next.y < 0 ? { x: -next.x, y: -next.y } : next
    const wanted = targetWidth * pressure * brushWidth
    halfWidth = halfWidth === null ? wanted * 0.55 : halfWidth + (wanted - halfWidth) * SETTLE

    if (steps % SAMPLE_EVERY === 0) {
      const ahead = halfWidth * 0.25 + 5
      lookUnderneath(x + (dir.x / length) * ahead, y + (dir.y / length) * ahead)
    }
    steps += 1

    ctx.lineCap = 'round'
    for (const bristle of bristles) {
      const jitter = (random() - 0.5) * bristle.wobble
      const at = {
        x: x + normal.x * (bristle.offset * halfWidth + jitter),
        y: y + normal.y * (bristle.offset * halfWidth + jitter),
      }
      const ahead = halfWidth * 0.25 + 5
      pickUp(bristle, at.x + (dir.x / length) * ahead, at.y + (dir.y / length) * ahead)
      bristle.rgb = bristle.rgb.map((c, i) => c + (bristle.paint[i] - c) * RECOVER)
      bristle.load = Math.max(MIN_LOAD, bristle.load - bristle.drain * STEP)
      const bare = isBare(bristle, at, steps)
      if (bristle.last && !bare) {
        const alpha = 0.5 + bristle.load * 0.5
        const width = bristle.thickness * (0.75 + bristle.load * 0.5)
        segment(bristle.rgb, alpha, width, bristle.last, at)
        if (bristle.ridge) {
          // Light from the top left: raised paint gets a bright and a dark edge
          const lift = bristle.ridge * width * 0.35
          const edge = { x: lift * -0.7, y: lift * -0.7 }
          const tone = shade(bristle.rgb, bristle.ridge * 55)
          segment(
            tone,
            0.3 * bristle.load,
            width * 0.45,
            { x: bristle.last.x + edge.x, y: bristle.last.y + edge.y },
            { x: at.x + edge.x, y: at.y + edge.y },
          )
        }
      }
      bristle.last = at
    }
  }

  // Walks a quadratic curve, dabbing every STEP units of distance
  function walk(from, control, to, pressure) {
    const rough = Math.hypot(control.x - from.x, control.y - from.y) + Math.hypot(to.x - control.x, to.y - control.y)
    const slices = Math.max(1, Math.ceil(rough))
    let last = from
    for (let i = 1; i <= slices; i++) {
      const t = i / slices
      const u = 1 - t
      const point = {
        x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
        y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
      }
      const length = Math.hypot(point.x - last.x, point.y - last.y)
      if (length > 0) {
        const heading = { x: (point.x - last.x) / length, y: (point.y - last.y) / length }
        carry += length
        while (carry >= STEP) {
          carry -= STEP
          dab(point.x - heading.x * carry, point.y - heading.y * carry, heading, pressure)
        }
      }
      last = point
    }
  }

  const pressureScale = (point) => 0.6 + (point.pressure > 0 ? point.pressure : 0.5) * 0.8

  function add(point) {
    if (finished) return
    if (previous) {
      const distance = Math.hypot(point.x - previous.x, point.y - previous.y)
      const time = point.t - previous.t
      if (time > 0) {
        const fastness = Math.min(1, distance / time / FAST)
        targetWidth = (WIDE + (NARROW - WIDE) * fastness) / 2
      }
      const middle = { x: (previous.x + point.x) / 2, y: (previous.y + point.y) / 2 }
      walk(curveStart, previous, middle, pressureScale(point))
      curveStart = middle
    } else {
      curveStart = point
    }
    previous = point
  }

  function finish() {
    if (finished || !previous) return
    finished = true
    if (steps === 0) {
      // A tap: a single round press of the brush
      for (const bristle of bristles) {
        const angle = random() * Math.PI * 2
        const reach = bristle.offset * WIDE * 0.25
        const at = { x: previous.x + Math.cos(angle) * reach, y: previous.y + Math.sin(angle) * reach }
        segment(bristle.rgb, 0.9, bristle.thickness * 1.3, at, { x: at.x + 0.01, y: at.y })
      }
      return
    }
    walk(curveStart, previous, previous, pressureScale(previous))
  }

  return { add, finish }
}

// Paints a whole saved stroke
export function paintStroke(ctx, { points, ...style }) {
  const stroke = createPaintStroke(ctx, style)
  points.forEach(stroke.add)
  stroke.finish()
}

// Sets ctx up to draw in board units. The canvas is a fixed size whatever it
// shows at, so a painting looks the same on any screen and exports sharply.
export function preparePaintContext(ctx) {
  ctx.setTransform(PAINT_SCALE, 0, 0, PAINT_SCALE, -EXTENT.x * PAINT_SCALE, -EXTENT.y * PAINT_SCALE)
}
