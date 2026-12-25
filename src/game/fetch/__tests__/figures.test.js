import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FIGURES, dotsFor, fitFigure, placeCatches } from '../figures.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
// An L shape traced around its edge, with a fine run of points along each side
function lShape() {
  const corners = [[0, 0], [0.4, 0], [0.4, 0.6], [1, 0.6], [1, 1], [0, 1]]
  const points = []
  corners.forEach(([x, y], i) => {
    const [nx, ny] = corners[(i + 1) % corners.length]
    for (let t = 0; t < 1; t += 0.05) points.push([x + (nx - x) * t, y + (ny - y) * t])
  })
  return { id: 'l', aspect: 1, points }
}

describe('the drawings', () => {
  it('has a set of them, each with an image and an outline', () => {
    expect(FIGURES.length).toBeGreaterThanOrEqual(5)
    for (const figure of FIGURES) {
      expect(existsSync(`public/${figure.src}`), figure.id).toBe(true)
      expect(figure.points.length).toBeGreaterThan(100)
      for (const [x, y] of figure.points) {
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThanOrEqual(1)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThanOrEqual(1)
      }
    }
  })

  it('fits each on the field, centred', () => {
    for (const figure of FIGURES) {
      const { x, y, w, h } = fitFigure(figure)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x + w).toBeLessThanOrEqual(1000)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y + h).toBeLessThanOrEqual(600)
      expect(x + w / 2).toBeCloseTo(500)
      expect(y + h / 2).toBeCloseTo(300)
    }
  })
})

describe('the dots', () => {
  it('makes exactly as many as there are notes', () => {
    for (const figure of FIGURES) for (const count of [3, 16, 30, 500]) expect(dotsFor(figure, count)).toHaveLength(count)
  })

  it('lands on corners, which make the shape recognisable', () => {
    const shape = lShape()
    const { x, y, w, h } = fitFigure(shape)
    const dots = dotsFor(shape, 20)
    const corners = [[0.4, 0], [0.4, 0.6], [1, 0.6], [1, 1], [0, 1]].map(([cx, cy]) => ({ x: x + cx * w, y: y + cy * h }))
    const landed = corners.filter((corner) => Math.min(...dots.map((d) => distance(d, corner))) < 12)
    expect(landed.length).toBeGreaterThanOrEqual(3)
  })

  it('goes around the outline in order, without jumping across it', () => {
    const shape = lShape()
    const { w, h } = fitFigure(shape)
    const dots = dotsFor(shape, 12)
    const around = dots.reduce((sum, dot, i) => sum + distance(dot, dots[(i + 1) % dots.length]), 0)
    expect(around).toBeGreaterThan(2 * (w + h) * 0.85)
    expect(around).toBeLessThan(2 * (w + h) * 1.05)
  })

  it('keeps dots far enough apart that each takes painting to reach', () => {
    for (const figure of FIGURES) {
      for (const count of [8, 16, 30, 60]) {
        const dots = dotsFor(figure, count)
        for (let i = 1; i < dots.length; i++) expect(distance(dots[i], dots[i - 1]), `${figure.id} ${count}`).toBeGreaterThan(50)
      }
    }
  })

  it('draws a short song in one clean trip around', () => {
    const shape = lShape()
    const { w, h } = fitFigure(shape)
    const dots = dotsFor(shape, 16)
    const around = dots.reduce((sum, dot, i) => sum + distance(dot, dots[(i + 1) % dots.length]), 0)
    expect(around).toBeLessThan(2 * (w + h) * 1.05)
  })

  it('gives a song plenty of different dots, for as much detail as it can', () => {
    for (const figure of FIGURES) {
      const dots = dotsFor(figure, 16)
      expect(new Set(dots.map((d) => `${d.x},${d.y}`)).size, figure.id).toBeGreaterThanOrEqual(12)
    }
  })

  it('stays on the field', () => {
    for (const figure of FIGURES) {
      for (const dot of dotsFor(figure, 30)) {
        expect(dot.x).toBeGreaterThan(0)
        expect(dot.x).toBeLessThan(1000)
        expect(dot.y).toBeGreaterThan(0)
        expect(dot.y).toBeLessThan(600)
      }
    }
  })

  it('gives each main note its dot, in the order they play', () => {
    const note = (beat, isCatch = true) => ({ beat, beats: 1, midi: 60, catch: isCatch })
    const song = { melody: [note(0), note(1, false), note(2), note(4)] }
    const figure = FIGURES[0]
    const placed = placeCatches(song, figure)
    expect(placed.map((n) => n.beat)).toEqual([0, 2, 4])
    expect(placed.map((n) => n.place)).toEqual(dotsFor(figure, 3))
  })

  it('is the same every time, so a replay matches', () => {
    expect(dotsFor(FIGURES[1], 20)).toEqual(dotsFor(FIGURES[1], 20))
  })
})
