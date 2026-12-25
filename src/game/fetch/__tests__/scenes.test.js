import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BOARD } from '../board.js'
import { CATCH_RADIUS } from '../run.js'
import sprites from '../../../data/gameSprites.json'
import { MACHINE } from '../field.js'
import { machineFor, placeOnScene, sceneFor } from '../scenes.js'

const song = JSON.parse(readFileSync('public/songs/rivers-flow-in-you.json', 'utf8'))
const scene = sceneFor('rivers-flow-in-you')
const placed = placeOnScene(song, scene)

describe('the river scene', () => {
  it('stands the machine on the field, clear of everything painted', () => {
    const at = machineFor(scene)
    const { w, h, ax, ay } = sprites.machine
    const box = { left: at.x - ax, right: at.x - ax + w, top: at.y - ay, bottom: at.y - ay + h }
    expect(box.left).toBeGreaterThanOrEqual(0)
    expect(box.right).toBeLessThanOrEqual(BOARD.w)
    expect(box.bottom).toBeLessThanOrEqual(BOARD.h)
    const covered = placed.flatMap((c) => c.segment).filter((p) => p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom)
    expect(covered).toHaveLength(0)
    expect(machineFor(null)).toEqual(MACHINE)
  })

  it('gives every note a place, in order', () => {
    const notes = song.melody.filter((n) => n.catch)
    expect(placed.map((c) => c.beat)).toEqual(notes.map((n) => n.beat))
  })

  it('has at least two notes on every stroke', () => {
    expect(placed.filter((c) => c.startsStroke)).toHaveLength(scene.strokes.length)
    for (const stroke of scene.strokes) {
      expect(placed.filter((c) => c.beat >= stroke.from && c.beat < stroke.to).length).toBeGreaterThanOrEqual(2)
    }
  })

  // Kora waits where she last caught one, and a catch needs the line within
  // CATCH_RADIUS, so every landing has to be further than that from the last
  // and from where its own stretch of line begins
  it('keeps each landing far enough away to take painting', () => {
    placed.forEach((c, i) => {
      const from = (p) => Math.hypot(c.place.x - p.x, c.place.y - p.y)
      expect(from(c.segment[0]), `note ${i} from its start`).toBeGreaterThan(CATCH_RADIUS + 5)
      if (i) expect(from(placed[i - 1].place), `note ${i} from the last`).toBeGreaterThan(CATCH_RADIUS + 5)
    })
  })

  it('has a place to paint to about every second, for a detailed drawing', () => {
    expect(placed.length).toBeGreaterThanOrEqual(50)
    expect(scene.strokes.length).toBeGreaterThanOrEqual(15)
    expect(song.flight).toBeLessThan(1)
  })

  it('stays on the field', () => {
    for (const { x, y } of placed.flatMap((c) => c.segment)) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(BOARD.w)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(BOARD.h)
    }
  })

  it('joins each segment to the next within a stroke, ending where the note lands', () => {
    placed.forEach((c, i) => {
      expect(c.segment[c.segment.length - 1]).toMatchObject(c.place)
      if (i && !c.startsStroke) expect(c.segment[0]).toMatchObject(placed[i - 1].place)
    })
  })

  it('has nothing for a song without a scene', () => {
    expect(sceneFor('some-other-song')).toBeNull()
  })
})
