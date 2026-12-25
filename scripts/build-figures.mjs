// npm run figures
// Turns Colin's drawings into the pictures the fetch game can connect the dots
// of: a web image of each (public/images/game/figure-*.png) and its traced outline
// (src/data/gameFigures.json). Add a drawing to FIGURES below and run it again.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { alphaBounds, crop, decodePng, encodePng } from './png.mjs'
import { fillEnclosed, outerContour, shrink } from './spriteTools.mjs'

const FIGURES = [
  { id: 'kora', title: 'kora', src: 'drawings/game/kora-idle-1.png', fill: true },
  { id: 'penguin-music', title: 'penguin with a guitar', src: 'public/images/desk/penguin-music.png' },
  { id: 'penguin-art', title: 'penguin at an easel', src: 'public/images/desk/penguin-art.png' },
  { id: 'penguin-sports', title: 'sporty penguin', src: 'public/images/desk/penguin-sports.png' },
  { id: 'backpack', title: 'backpack', src: 'public/images/landing/backpack.png' },
  { id: 'character', title: 'colin', src: 'public/images/landing/char-front.png' },
]
const OUT = 'public/images/game'
const MAP = 'src/data/gameFigures.json'
const MAX_IMAGE = 1000 // longest side of the picture shown
const TRACE_SIZE = 360 // the outline is traced at this size
const OUTLINE_POINTS = 240
const PAPER = [253, 253, 250]
const BRIDGE = 8

const fitted = (image, longest) => {
  const scale = Math.min(1, longest / Math.max(image.width, image.height))
  return shrink(image, Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)))
}

// Evenly spaced points around a closed outline
function evenly(points, count) {
  const edges = points.map((p, i) => Math.hypot(points[(i + 1) % points.length].x - p.x, points[(i + 1) % points.length].y - p.y))
  const total = edges.reduce((a, b) => a + b, 0)
  const out = []
  let walked = 0
  let i = 0
  for (let n = 0; n < count; n++) {
    const wanted = (n / count) * total
    while (walked + edges[i] < wanted) walked += edges[i++]
    const t = edges[i] ? (wanted - walked) / edges[i] : 0
    const a = points[i]
    const b = points[(i + 1) % points.length]
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  }
  return out
}

mkdirSync(OUT, { recursive: true })
const figures = FIGURES.map(({ id, title, src, fill }) => {
  const drawn = decodePng(readFileSync(src))
  const box = alphaBounds(drawn)
  if (!box) throw new Error(`${src}: nothing drawn`)
  const pad = BRIDGE + 4
  const cropped = crop(drawn, {
    x: Math.max(0, box.x - pad),
    y: Math.max(0, box.y - pad),
    w: Math.min(drawn.width - Math.max(0, box.x - pad), box.w + pad * 2),
    h: Math.min(drawn.height - Math.max(0, box.y - pad), box.h + pad * 2),
  })
  const artwork = fill ? fillEnclosed(cropped, PAPER, BRIDGE) : cropped
  const shown = fitted(artwork, MAX_IMAGE)
  writeFileSync(`${OUT}/figure-${id}.png`, encodePng(shown))

  const small = fitted(artwork, TRACE_SIZE)
  const outline = outerContour(fillEnclosed(small, PAPER, 3))
  if (outline.length < 8) throw new Error(`${src}: couldn't trace an outline`)
  const points = evenly(outline, OUTLINE_POINTS).map((p) => [
    Math.round((p.x / small.width) * 10000) / 10000,
    Math.round((p.y / small.height) * 10000) / 10000,
  ])
  console.log(`${id.padEnd(16)} ${shown.width}x${shown.height}, outline of ${outline.length} pixels`)
  return { id, title, src: `images/game/figure-${id}.png`, aspect: Math.round((shown.width / shown.height) * 1000) / 1000, points }
})
writeFileSync(MAP, JSON.stringify(figures) + '\n')
