// What a saved painting shows: the part of the paint that's on screen, on paper,
// with the finished drawing over it where the song has one.
import { EXTENT } from './board.js'
import { PAINT_SCALE, PAINT_SIZE } from './paintBrush.js'

// The part of the canvas inside the board, in canvas pixels. `shown` is the whole
// canvas's place on screen and `area` the board's, which clips it.
export function visiblePaint(shown, area, size = PAINT_SIZE) {
  const scale = size.w / shown.width
  const left = Math.max(0, area.left - shown.left) * scale
  const top = Math.max(0, area.top - shown.top) * scale
  return { left, top, width: Math.min(size.w - left, area.width * scale), height: Math.min(size.h - top, area.height * scale) }
}

// Where a drawing at `box` (board units) goes on the saved page
export function drawingOnPage(box, crop) {
  return {
    x: (box.x - EXTENT.x) * PAINT_SCALE - crop.left,
    y: (box.y - EXTENT.y) * PAINT_SCALE - crop.top,
    w: box.w * PAINT_SCALE,
    h: box.h * PAINT_SCALE,
  }
}
