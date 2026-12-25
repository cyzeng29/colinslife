import { describe, expect, it } from 'vitest'
import { EXTENT } from '../board.js'
import { PAINT_SCALE, PAINT_SIZE } from '../paintBrush.js'
import { drawingOnPage, visiblePaint } from '../painting.js'

describe('a saved painting', () => {
  // the canvas is twice the board each way, centred on it
  const board = { left: 100, top: 50, width: 1000, height: 600 }
  const canvas = { left: -400, top: -250, width: 2000, height: 1200 }

  it('is the part of the paint that is on screen', () => {
    const crop = visiblePaint(canvas, board)
    expect(crop).toEqual({ left: 500 * PAINT_SCALE, top: 300 * PAINT_SCALE, width: 1000 * PAINT_SCALE, height: 600 * PAINT_SCALE })
  })

  it('never reaches past the paint in a window wider than the canvas', () => {
    const crop = visiblePaint({ left: 200, top: 0, width: 1000, height: 600 }, { left: 0, top: 0, width: 1400, height: 600 })
    expect(crop.left).toBe(0)
    expect(crop.width).toBe(PAINT_SIZE.w)
    expect(crop.height).toBe(PAINT_SIZE.h)
  })

  it('puts the finished drawing where it was on the field', () => {
    const crop = visiblePaint(canvas, board)
    const at = drawingOnPage({ x: 100, y: 60, w: 800, h: 480 }, crop)
    expect(at).toEqual({ x: 100 * PAINT_SCALE, y: 60 * PAINT_SCALE, w: 800 * PAINT_SCALE, h: 480 * PAINT_SCALE })
    expect(drawingOnPage({ x: EXTENT.x, y: EXTENT.y, w: 1, h: 1 }, { left: 0, top: 0 })).toMatchObject({ x: 0, y: 0 })
  })
})
