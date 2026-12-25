import { describe, expect, it } from 'vitest'
import { BOARD, EXTENT, boardPoint, stringPath } from '../board.js'

const element = { getBoundingClientRect: () => ({ left: 100, top: 50, width: 2000, height: 1200 }) }

describe('board coordinates', () => {
  it('keeps the field centred in the paint surface', () => {
    expect(EXTENT.x + EXTENT.w / 2).toBe(BOARD.w / 2)
    expect(EXTENT.y + EXTENT.h / 2).toBe(BOARD.h / 2)
  })

  it('finds a pointer in board units', () => {
    expect(boardPoint({ clientX: 100, clientY: 50 }, element)).toEqual({ x: -500, y: -300 })
    expect(boardPoint({ clientX: 1100, clientY: 650 }, element)).toEqual({ x: 500, y: 300 })
  })

  it('keeps a pointer on the surface', () => {
    expect(boardPoint({ clientX: -900, clientY: 9000 }, element)).toEqual({ x: EXTENT.x, y: EXTENT.y + EXTENT.h })
  })

  it('draws a path through points', () => {
    expect(stringPath([])).toBe('')
    expect(stringPath([{ x: 0, y: 0 }, { x: 4, y: 4 }])).toBe('M0 0 L4 4')
  })
})
