import { describe, expect, it } from 'vitest'
import { GREEN_BRUSH, createPaintStroke, paintStroke } from '../paintBrush.js'

// Records what the brush paints. `under` is the colour read back from the canvas.
function fakeContext(under = [0, 0, 0, 0]) {
  const calls = []
  return {
    calls,
    set strokeStyle(v) {
      this._style = v
    },
    get strokeStyle() {
      return this._style
    },
    beginPath() {},
    moveTo(x, y) {
      this._from = [x, y]
    },
    lineTo(x, y) {
      this._to = [x, y]
    },
    stroke() {
      calls.push({ style: this._style, width: this.lineWidth, from: this._from, to: this._to })
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4)
      for (let i = 0; i < data.length; i += 4) data.set(under, i)
      return { data }
    },
  }
}

const line = (length, msPerUnit = 2) =>
  Array.from({ length: Math.floor(length / 10) + 1 }, (_, i) => ({ x: i * 10, y: 100, t: i * 10 * msPerUnit }))
const STYLE = { color: '#5b6b45', seed: 7 }
const red = (call) => Number(call.style.match(/rgba\((\d+)/)[1])
const average = (list) => list.reduce((sum, n) => sum + n, 0) / list.length
const spread = (calls) => Math.max(...calls.map((c) => c.to[1])) - Math.min(...calls.map((c) => c.to[1]))

describe('paint strokes', () => {
  it('repaints exactly from the same seed', () => {
    const a = fakeContext()
    const b = fakeContext()
    paintStroke(a, { ...STYLE, points: line(300) })
    paintStroke(b, { ...STYLE, points: line(300) })
    expect(a.calls.length).toBeGreaterThan(0)
    expect(a.calls).toEqual(b.calls)
  })

  it('looks different with a different seed', () => {
    const a = fakeContext()
    const b = fakeContext()
    paintStroke(a, { ...STYLE, points: line(300) })
    paintStroke(b, { color: STYLE.color, seed: 8, points: line(300) })
    expect(a.calls).not.toEqual(b.calls)
  })

  it('paints the same whether drawn live or repainted', () => {
    const points = line(300)
    const live = fakeContext()
    const stroke = createPaintStroke(live, STYLE)
    points.forEach(stroke.add)
    stroke.finish()
    const saved = fakeContext()
    paintStroke(saved, { ...STYLE, points })
    expect(live.calls).toEqual(saved.calls)
  })

  it('leaves a mark for a single tap', () => {
    const ctx = fakeContext()
    paintStroke(ctx, { ...STYLE, points: [{ x: 50, y: 50, t: 0 }] })
    expect(ctx.calls.length).toBeGreaterThan(0)
  })

  it('paints nothing with no points', () => {
    const ctx = fakeContext()
    paintStroke(ctx, { ...STYLE, points: [] })
    expect(ctx.calls).toHaveLength(0)
  })

  it('is narrower when the hand moves fast', () => {
    const slow = fakeContext()
    const fast = fakeContext()
    paintStroke(slow, { ...STYLE, points: line(400, 10) })
    paintStroke(fast, { ...STYLE, points: line(400, 0.2) })
    expect(spread(fast.calls)).toBeLessThan(spread(slow.calls))
  })

  it('is wider with more stylus pressure', () => {
    const press = (pressure) => {
      const ctx = fakeContext()
      paintStroke(ctx, { ...STYLE, points: line(400).map((p) => ({ ...p, pressure })) })
      return spread(ctx.calls)
    }
    expect(press(1)).toBeGreaterThan(press(0.1))
  })

  it('runs dry along a long line, but never stops painting', () => {
    const ctx = fakeContext()
    paintStroke(ctx, { ...STYLE, points: line(4000) })
    const nearX = (x) => ctx.calls.filter((c) => Math.abs(c.to[0] - x) < 200)
    const start = nearX(300)
    const end = nearX(3800)
    expect(end.length).toBeLessThan(start.length)
    expect(end.length).toBeGreaterThan(0)
  })

  it('takes on wet paint it crosses, but not bare canvas', () => {
    const dry = fakeContext([0, 0, 0, 0])
    const wet = fakeContext([255, 0, 0, 255])
    paintStroke(dry, { ...STYLE, points: line(300) })
    paintStroke(wet, { ...STYLE, points: line(300) })
    expect(average(wet.calls.slice(-100).map(red))).toBeGreaterThan(average(dry.calls.slice(-100).map(red)) + 30)
  })

  it('keeps the green brush one colour and unbroken, even over wet paint', () => {
    const ctx = fakeContext([255, 0, 0, 255])
    paintStroke(ctx, { ...GREEN_BRUSH, points: line(3000) })
    expect(new Set(ctx.calls.map((c) => c.style)).size).toBe(1)
    // every hair marks every step, right to the end of a long line
    const perStep = ctx.calls.length / (3000 / 2.5)
    expect(perStep).toBeGreaterThan(GREEN_BRUSH.bristles * 0.95)
  })

  it('paints a far narrower line with the green brush', () => {
    const ctx = fakeContext()
    paintStroke(ctx, { ...GREEN_BRUSH, points: line(400) })
    expect(spread(ctx.calls)).toBeLessThan(8)
  })

  it('paints wider with a thicker brush', () => {
    const paint = (width) => {
      const ctx = fakeContext()
      paintStroke(ctx, { ...STYLE, width, points: line(400) })
      return spread(ctx.calls)
    }
    expect(paint(1.7)).toBeGreaterThan(paint(0.45) * 2)
  })

  it('has its own colour come back after leaving wet paint', () => {
    const ctx = fakeContext([255, 0, 0, 255])
    const original = ctx.getImageData
    let wetReads = 20
    ctx.getImageData = (x, y, w, h) => (wetReads-- > 0 ? original(x, y, w, h) : { data: new Uint8ClampedArray(w * h * 4) })
    paintStroke(ctx, { ...STYLE, points: line(1200) })
    const peak = average(ctx.calls.slice(1800, 2200).map(red))
    expect(average(ctx.calls.slice(-200).map(red))).toBeLessThan(peak - 30)
  })
})
