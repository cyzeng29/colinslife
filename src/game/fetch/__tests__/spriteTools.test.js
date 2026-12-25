import { describe, expect, it } from 'vitest'
import { fillEnclosed, outerContour, shrink, tint } from '../../../../scripts/spriteTools.mjs'

const INK = [100, 110, 100, 255]
const FILL = [250, 250, 250]

function canvas(width, height, draw) {
  const data = Buffer.alloc(width * height * 4)
  draw((x, y) => data.set(INK, (y * width + x) * 4))
  return { width, height, data }
}
const at = ({ width, data }, x, y) => [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)]

// A square outline from (10,10) to (30,30), optionally with a gap in its top
function square(gap = 0) {
  return canvas(40, 40, (plot) => {
    for (let i = 10; i <= 30; i++) {
      if (i < 20 || i >= 20 + gap) plot(i, 10)
      plot(i, 30)
      plot(10, i)
      plot(30, i)
    }
  })
}

describe('recolouring the lines', () => {
  it('changes what is drawn and leaves the rest clear', () => {
    const out = tint(square(), [91, 107, 69])
    expect(at(out, 10, 10)).toEqual([91, 107, 69, 255])
    expect(at(out, 20, 20)[3]).toBe(0)
  })
})

describe('filling an outline', () => {
  it('fills inside and leaves outside clear', () => {
    const out = fillEnclosed(square(), FILL, 2)
    expect(at(out, 20, 20)).toEqual([...FILL, 255])
    expect(at(out, 3, 3)[3]).toBe(0)
    expect(at(out, 35, 20)[3]).toBe(0)
  })

  it('leaves the line as drawn', () => {
    expect(at(fillEnclosed(square(), FILL, 2), 10, 20)).toEqual(INK)
  })

  it('closes a small gap in the line', () => {
    expect(at(fillEnclosed(square(3), FILL, 2), 20, 20)[3]).toBe(255)
  })

  it("doesn't fill a shape with a wide opening", () => {
    expect(at(fillEnclosed(square(12), FILL, 2), 20, 20)[3]).toBe(0)
  })
})

describe('shrinking', () => {
  it('keeps colour at soft edges rather than darkening towards transparent', () => {
    const image = canvas(2, 1, (plot) => plot(0, 0))
    const out = shrink(image, 1, 1)
    expect(at(out, 0, 0)).toEqual([100, 110, 100, 128])
  })
})

describe('tracing an outline', () => {
  const solid = (width, height, inside) => {
    const data = Buffer.alloc(width * height * 4)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (inside(x, y)) data[(y * width + x) * 4 + 3] = 255
    return { width, height, data }
  }

  it('walks around a shape in order, with each step next to the last', () => {
    const points = outerContour(solid(20, 20, (x, y) => x >= 5 && x < 15 && y >= 5 && y < 15))
    expect(points.length).toBe(36)
    for (let i = 1; i < points.length; i++) {
      expect(Math.max(Math.abs(points[i].x - points[i - 1].x), Math.abs(points[i].y - points[i - 1].y))).toBe(1)
    }
    expect(points[0]).toEqual({ x: 5, y: 5 })
  })

  it('only follows the outside of a shape with a hole', () => {
    const ring = (x, y) => x >= 2 && x < 18 && y >= 2 && y < 18 && !(x >= 8 && x < 12 && y >= 8 && y < 12)
    const points = outerContour(solid(20, 20, ring))
    expect(points.every((p) => p.x === 2 || p.x === 17 || p.y === 2 || p.y === 17)).toBe(true)
  })

  it('keeps to the biggest piece', () => {
    const points = outerContour(solid(30, 10, (x, y) => (x < 3 && y < 3) || (x >= 10 && x < 25 && y >= 2 && y < 8)))
    expect(Math.min(...points.map((p) => p.x))).toBe(10)
  })

  it('finds nothing in an empty image', () => {
    expect(outerContour(solid(5, 5, () => false))).toEqual([])
  })
})
