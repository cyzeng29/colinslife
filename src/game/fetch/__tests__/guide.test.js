import { describe, expect, it } from 'vitest'
import { GUIDE_AHEAD, GUIDE_REACH, guidePath, handPath, progressAlong } from '../guide.js'

// A bow from (0, 0) to (400, 0), rising 60 in the middle
const BOW = Array.from({ length: 101 }, (_, i) => ({ x: i * 4, y: -60 * Math.sin((i / 100) * Math.PI) }))

describe('the guided brush', () => {
  it('follows a hand tracing the curve, all the way along it', () => {
    let progress = 0
    const seen = []
    for (let i = 0; i < BOW.length; i += 5) {
      progress = progressAlong(BOW, { x: BOW[i].x, y: BOW[i].y + 10 }, progress)
      seen.push(progress)
    }
    expect(seen).toEqual([...seen].sort((a, b) => a - b))
    expect(progress).toBe(BOW.length - 1)
  })

  it('has to be traced: a hand waiting at the far end moves nothing', () => {
    expect(progressAlong(BOW, BOW[BOW.length - 1], 0)).toBe(0)
    expect(progressAlong(BOW, { x: 200, y: -60 }, 0)).toBe(0)
  })

  it('picks the line up only just ahead of the brush', () => {
    const near = progressAlong(BOW, BOW[12], 0)
    expect(near).toBe(12)
    expect(Math.hypot(BOW[near].x - BOW[0].x, BOW[near].y - BOW[0].y)).toBeLessThanOrEqual(GUIDE_AHEAD)
    expect(progressAlong(BOW, BOW[40], 0)).toBe(0)
  })

  it('cuts a quick sweep into short steps, so it still counts', () => {
    const steps = handPath({ x: 0, y: 0 }, { x: 120, y: 0, t: 5 })
    expect(steps).toHaveLength(10)
    expect(steps[9]).toMatchObject({ x: 120, y: 0, t: 5 })
    expect(handPath(null, { x: 9, y: 9 })).toEqual([{ x: 9, y: 9 }])
  })

  it('never goes back when the hand does', () => {
    expect(progressAlong(BOW, { x: 40, y: 0 }, 50)).toBe(50)
  })

  it('paints nothing while the hand is far off the line', () => {
    expect(progressAlong(BOW, { x: 200, y: GUIDE_REACH + 200 }, 10)).toBe(10)
  })

  it('draws what is left to paint, and nothing for a single point', () => {
    expect(guidePath([{ x: 1, y: 2 }, { x: 3.26, y: 4 }])).toBe('M1.0 2.0L3.3 4.0')
    expect(guidePath([{ x: 1, y: 2 }])).toBe('')
    expect(guidePath([])).toBe('')
  })
})
