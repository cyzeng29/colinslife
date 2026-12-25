// npm run sprites
// Turns Colin's frames for the fetch game (drawings/game/*.png, full-canvas with
// transparent backgrounds) into small web images (public/images/game/) plus a
// map of their size and anchor in board units (src/data/gameSprites.json).
// Re-run after adding or redrawing a frame: add new frames to SPRITES below.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { alphaBounds, crop, decodePng, encodePng } from './png.mjs'
import { fillEnclosed, shrink, tint } from './spriteTools.mjs'

const SRC = 'drawings/game'
const OUT = 'public/images/game'
const MAP = 'src/data/gameSprites.json'
const PIXELS_PER_UNIT = 2 // sharp on high-resolution screens
const FILL = [253, 253, 250] // inside the outlines, so paint doesn't show through
const LINE = [91, 107, 69] // the site's olive: the frames are drawn in a paler grey that's hard to see on the paper
const BRIDGE = 8 // gaps in a line up to about twice this many pixels still hold the fill

// scale is board units per drawn pixel. anchor is the drawn pixel that sits on
// the sprite's position. Frames sharing a group are cropped alike, so they
// stay lined up with each other as they animate.
const KORA = { group: 'kora', scale: 0.15, anchor: [1362, 1000] } // her feet
const DISC = { scale: 0.15 }
const SPRITES = {
  'kora-idle-1': KORA,
  'kora-run-1': KORA,
  'kora-run-2': KORA,
  'kora-run-3': KORA,
  'kora-catch-1': KORA,
  frisbee: { ...DISC, anchor: [1873, 675] },
  'frisbee-left': { ...DISC, anchor: [2080, 880] },
  'frisbee-right': { ...DISC, anchor: [1791, 990] },
  'frisbee-landed': { ...DISC, anchor: [1727, 1220] },
  machine: { scale: 0.19, anchor: [1384, 1476] },
}

mkdirSync(OUT, { recursive: true })
const images = {}
for (const slug of Object.keys(SPRITES)) {
  const path = `${SRC}/${slug}.png`
  if (!existsSync(path)) throw new Error(`missing ${path}`)
  images[slug] = decodePng(readFileSync(path))
}

function boundsOf(slug) {
  const image = images[slug]
  const box = alphaBounds(image)
  if (!box) throw new Error(`${slug}: nothing drawn`)
  return box
}

function groupBox(group) {
  const boxes = Object.entries(SPRITES)
    .filter(([, s]) => s.group === group)
    .map(([slug]) => boundsOf(slug))
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}

const map = {}
for (const [slug, { group, scale, anchor }] of Object.entries(SPRITES)) {
  const pad = BRIDGE + 4 // the fill needs clear space around the drawing to tell what's outside
  const box = group ? groupBox(group) : boundsOf(slug)
  const padded = { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 }
  const filled = fillEnclosed(tint(crop(images[slug], padded), LINE), FILL, BRIDGE)
  const width = Math.round(padded.w * scale * PIXELS_PER_UNIT)
  const height = Math.round(padded.h * scale * PIXELS_PER_UNIT)
  writeFileSync(`${OUT}/${slug}.png`, encodePng(shrink(filled, width, height)))
  map[slug] = {
    w: Math.round(padded.w * scale * 10) / 10,
    h: Math.round(padded.h * scale * 10) / 10,
    ax: Math.round((anchor[0] - padded.x) * scale * 10) / 10,
    ay: Math.round((anchor[1] - padded.y) * scale * 10) / 10,
  }
  console.log(`${slug.padEnd(16)} ${width}x${height}`)
}
writeFileSync(MAP, JSON.stringify(map, null, 2) + '\n')
