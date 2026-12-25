import { describe, expect, it } from 'vitest'
import { motionTransform, runFrameIndex, startMotion, stepMotion } from '../koraMotion.js'

const DT = 1 / 60

// Runs her along a path given as a function of time
function run(path, seconds, m = startMotion(path(0).x, path(0).y)) {
  const steps = []
  let current = m
  for (let t = DT; t <= seconds; t += DT) {
    current = stepMotion(current, path(t), DT)
    steps.push(current)
  }
  return steps
}
const rightward = (speed) => (t) => ({ x: speed * t, y: 0 })

describe('following the line', () => {
  it('catches up to where she should be once the line stops', () => {
    const end = run(() => ({ x: 100, y: 50 }), 1, startMotion(0, 0)).at(-1)
    expect(end.x).toBeCloseTo(100, 0)
    expect(end.y).toBeCloseTo(50, 0)
  })

  it('stays close behind a moving target', () => {
    const end = run(rightward(200), 1).at(-1)
    expect(200 - end.x).toBeLessThan(20)
  })

  it('rounds off a sudden jump instead of teleporting', () => {
    const [first] = run(() => ({ x: 100, y: 0 }), DT * 2, startMotion(0, 0))
    expect(first.x).toBeLessThan(30)
  })

  it('smooths out a shaky line', () => {
    const shake = (t) => ({ x: 100 * t, y: Math.sin(t * 80) * 10 })
    const late = run(shake, 2).slice(30)
    const widest = Math.max(...late.map((m) => Math.abs(m.y)))
    expect(widest).toBeLessThan(6)
  })

  it('jumps straight there when the clock restarts, keeping her heading', () => {
    const m = stepMotion({ ...startMotion(0, 0, -1) }, { x: 500, y: 300 }, 0)
    expect(m.x).toBe(500)
    expect(m.facing).toBe(-1)
    expect(m.moving).toBe(false)
  })
})

describe('turning around', () => {
  it('turns gradually, passing through the middle', () => {
    const steps = run(rightward(-200), 0.6, startMotion(0, 0, 1))
    expect(steps.at(-1).facing).toBe(-1)
    expect(steps.at(-1).turn).toBe(-1)
    expect(steps.some((m) => Math.abs(m.turn) < 0.5)).toBe(true)
    for (let i = 1; i < steps.length; i++) expect(Math.abs(steps[i].turn - steps[i - 1].turn)).toBeLessThan(0.3)
  })

  it("isn't turned around by a little wobble", () => {
    const wobble = (t) => ({ x: 80 * t + Math.sin(t * 60) * 1.2, y: 0 })
    const steps = run(wobble, 2, startMotion(0, 0, 1))
    expect(steps.every((m) => m.facing === 1)).toBe(true)
  })

  it('never goes fully edge on', () => {
    expect(motionTransform({ ...startMotion(0, 0, -1), turn: 0 }, 0)).toContain('scale(-0.08')
    expect(motionTransform({ ...startMotion(0, 0, 1), turn: 0 }, 0)).toContain('scale(0.08')
  })
})

describe('her legs', () => {
  it('cycles through every drawing while running', () => {
    const seen = new Set(run(rightward(150), 1).map(runFrameIndex))
    expect([...seen].sort()).toEqual([0, 1, 2])
  })

  it('goes faster at a sprint, but stays readable', () => {
    const covered = (speed) => run(rightward(speed), 1).at(-1).phase
    expect(covered(300)).toBeGreaterThan(covered(190))
    expect(covered(2000)).toBeLessThanOrEqual(16)
  })

  it('stays lively at a walk', () => {
    expect(run(rightward(40), 1).at(-1).phase).toBeGreaterThan(5)
  })

  it('stops when she stops, without flickering first', () => {
    const halt = (t) => ({ x: Math.min(t, 1) * 100, y: 0 })
    const steps = run(halt, 2)
    let changes = 0
    for (let i = 1; i < steps.length; i++) if (steps[i].moving !== steps[i - 1].moving) changes += 1
    expect(steps.at(-1).moving).toBe(false)
    expect(changes).toBeLessThanOrEqual(2)
  })
})

describe('her body', () => {
  it('leans nose down going downhill, whichever way she faces', () => {
    const downhill = (dir) => run((t) => ({ x: dir * 100 * t, y: 100 * t }), 1, startMotion(0, 0, dir)).at(-1)
    const rotation = (m) => Number(motionTransform(m, 0).match(/rotate\(([-\d.]+)\)/)[1])
    expect(rotation(downhill(1))).toBeGreaterThan(2)
    expect(rotation(downhill(-1))).toBeLessThan(-2)
  })

  it('stands level when still', () => {
    const still = run(() => ({ x: 5, y: 5 }), 2, startMotion(5, 5)).at(-1)
    expect(Number(motionTransform(still, 0).match(/rotate\(([-\d.]+)\)/)[1])).toBeCloseTo(0)
  })
})
