import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import sprites from '../../../data/gameSprites.json'
import { CATCH_RADIUS } from '../run.js'
import { LANDING, MACHINE, frisbeeAt, frisbeeFrame, koraFrame, landingShadow, petalPath } from '../field.js'

describe('the field', () => {
  it('flies a frisbee from the machine to its spot, up and over', () => {
    const fired = { beat: 0, landBeat: 2, note: { place: { x: 810, y: 300 } } }
    expect(frisbeeAt(fired, 0).x).toBeCloseTo(MACHINE.x)
    const middle = frisbeeAt(fired, 1)
    expect(middle.y).toBeLessThan(middle.ground.y)
    const end = frisbeeAt(fired, 2)
    expect(end.x).toBeCloseTo(810)
    expect(end.y).toBeCloseTo(end.ground.y)
  })

  it('runs Kora through her frames, and shows the catch over everything', () => {
    const seen = [0, 1, 2, 3].map((runFrame) => koraFrame({ moving: true, runFrame }))
    expect(seen).toEqual(['kora-run-1', 'kora-run-2', 'kora-run-3', 'kora-run-1'])
    expect(koraFrame({ moving: false, runFrame: 2 })).toBe('kora-idle-1')
    expect(koraFrame({ moving: true, catching: true, runFrame: 2 })).toBe('kora-catch-1')
  })

  it('trails motion lines behind a frisbee, except straight up and down', () => {
    expect(frisbeeFrame({ x: 810, y: 300 })).toBe('frisbee-right')
    expect(frisbeeFrame({ x: 190, y: 300 })).toBe('frisbee-left')
    expect(frisbeeFrame({ x: 500, y: 100 })).toBe('frisbee')
    expect(frisbeeFrame({ x: 810, y: 300 }, true)).toBe('frisbee')
  })

  it('has an image for every sprite, with its anchor inside it', () => {
    for (const [slug, { w, h, ax, ay }] of Object.entries(sprites)) {
      expect(existsSync(`public/images/game/${slug}.png`), slug).toBe(true)
      expect(ax).toBeGreaterThan(0)
      expect(ax).toBeLessThan(w)
      expect(ay).toBeGreaterThan(0)
      expect(ay).toBeLessThanOrEqual(h)
    }
  })

  it('moves a frisbee fastest as it leaves, and slows to land', () => {
    const fired = { beat: 0, landBeat: 4, note: { place: { x: 810, y: 300 } } }
    const across = (beat) => frisbeeAt(fired, beat).ground.x
    expect(across(1) - across(0)).toBeGreaterThan(across(4) - across(3))
  })

  it('grows a landing shadow faster and faster, darkening as it falls', () => {
    const sizes = [0, 0.25, 0.5, 0.75, 1].map((p) => landingShadow(p))
    for (let i = 1; i < sizes.length; i++) {
      expect(sizes[i].rx).toBeGreaterThan(sizes[i - 1].rx)
      expect(sizes[i].opacity).toBeGreaterThan(sizes[i - 1].opacity)
    }
    expect(sizes[4].rx - sizes[3].rx).toBeGreaterThan(sizes[1].rx - sizes[0].rx)
    expect(sizes[0].rx).toBeGreaterThan(0)
  })

  it('keeps the shadow inside the area a line has to reach', () => {
    expect(landingShadow(1).rx).toBeLessThanOrEqual(CATCH_RADIUS)
  })

  it('grows the shadow in plain steps under reduced motion', () => {
    expect(landingShadow(0.3, true)).toEqual(landingShadow(0.5, true))
    expect(landingShadow(0.6, true).rx).toBeGreaterThan(landingShadow(0.5, true).rx)
  })

  it('flies from wherever the machine stands, trailing lines the right way', () => {
    const machine = { x: 900, y: 525 }
    const fired = { beat: 0, landBeat: 2, note: { place: { x: 600, y: 200 } } }
    expect(frisbeeAt(fired, 0, false, machine)).toMatchObject({ x: 900, y: 525 })
    expect(frisbeeAt(fired, 2, false, machine).x).toBeCloseTo(600)
    expect(frisbeeFrame({ x: 600, y: 200 }, false, machine)).toBe('frisbee-left')
    expect(frisbeeFrame({ x: 600, y: 200 })).toBe('frisbee-right')
  })

  it('draws a reached spot as petals around the plain outline', () => {
    const numbers = petalPath().match(/-?\d+(\.\d+)?/g).map(Number)
    const xs = numbers.filter((_, i) => i % 2 === 0)
    expect(petalPath()).toMatch(/^M.*Z$/)
    expect(Math.max(...xs)).toBeGreaterThan(LANDING.rx) // a different shape, not just a colour
    expect(xs).toContain(LANDING.rx) // and still the same spot
  })

  it('waits at the spot under reduced motion', () => {
    const fired = { beat: 0, landBeat: 2, note: { place: { x: 810, y: 300 } } }
    expect(frisbeeAt(fired, 0, true).x).toBeCloseTo(810)
  })
})
