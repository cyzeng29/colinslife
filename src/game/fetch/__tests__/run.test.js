import { describe, expect, it } from 'vitest'
import { pathFrom, reachIndex, stepKora } from '../run.js'

const PLACE = { x: 810, y: 300 }
const START = { x: 500, y: 372 }
const fresh = () => ({ start: START, arc: 0, x: START.x, y: START.y, moving: false })
const near = (a, b, within = 1) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(within)

function wiggly(from, to) {
  const out = []
  for (let t = 0; t <= 1; t += 0.05) out.push({ x: from.x + (to.x - from.x) * t + Math.sin(t * 40) * 25, y: from.y + (to.y - from.y) * t + Math.cos(t * 40) * 25 })
  out.push(to)
  return out
}

// Runs her in small steps for `beats`, with the frisbee landing at the end
function run(ink, beats = 4, step = 0.05) {
  let kora = fresh()
  for (let left = beats; left > 0; left -= step) kora = stepKora(kora, ink, PLACE, step, left)
  return kora
}

describe('reaching a place', () => {
  it('counts a line that passes close enough', () => {
    expect(reachIndex(pathFrom(START, [PLACE]), PLACE)).not.toBeNull()
    expect(reachIndex(pathFrom(START, [{ x: PLACE.x, y: PLACE.y + 45 }]), PLACE)).not.toBeNull()
  })

  it("doesn't count a line that stops short or goes elsewhere", () => {
    expect(reachIndex(pathFrom(START, [{ x: PLACE.x - 100, y: PLACE.y }]), PLACE)).toBeNull()
    expect(reachIndex(pathFrom(START, [{ x: 100, y: 500 }]), PLACE)).toBeNull()
  })

  it("can't be skipped by a stroke fast enough to leave big gaps", () => {
    expect(reachIndex(pathFrom(START, [{ x: PLACE.x - 300, y: PLACE.y }, { x: PLACE.x + 90, y: PLACE.y }]), PLACE)).not.toBeNull()
  })

  it('counts Kora already standing there, with no paint at all', () => {
    expect(reachIndex(pathFrom(PLACE, []), PLACE)).toBe(0)
  })

  it('stops at its closest point on the first pass', () => {
    const path = pathFrom(START, [PLACE, { x: 100, y: 100 }])
    near(path[reachIndex(path, PLACE)], PLACE, 8)
  })
})

describe('Kora along the line', () => {
  it('arrives exactly as the frisbee lands, on a straight line', () => {
    near(run([PLACE]), PLACE, 8)
  })

  it('arrives on time along a wild line too', () => {
    near(run(wiggly(START, PLACE)), PLACE, 50)
  })

  it("isn't there early", () => {
    let kora = fresh()
    for (let left = 4; left > 2; left -= 0.05) kora = stepKora(kora, [PLACE], PLACE, 0.05, left)
    expect(Math.hypot(kora.x - PLACE.x, kora.y - PLACE.y)).toBeGreaterThan(50)
  })

  it('stays put with nothing painted', () => {
    const kora = run([])
    near(kora, START)
    expect(kora.moving).toBe(false)
  })

  it('follows paint that stops short, and only forward', () => {
    const end = { x: START.x + 40, y: START.y }
    near(run([end]), end)
    expect(stepKora({ ...fresh(), arc: 500 }, [end], PLACE, 0.1, 1).arc).toBe(500)
  })

  it('says when she is moving', () => {
    expect(stepKora(fresh(), [PLACE], PLACE, 0.1, 2).moving).toBe(true)
  })
})
