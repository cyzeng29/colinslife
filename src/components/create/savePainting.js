import { drawingOnPage, visiblePaint } from '../../game/fetch/painting.js'

const PAPER = '#eeeeec'

// Downloads what's on screen as a PNG: the paint, with the finished drawing over
// it. Kora, the machine and the controls aren't part of the painting.
export default function savePainting({ canvas, board, drawing, box, title }) {
  const crop = visiblePaint(canvas.getBoundingClientRect(), board.getBoundingClientRect())
  const page = document.createElement('canvas')
  page.width = Math.round(crop.width)
  page.height = Math.round(crop.height)
  const ctx = page.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, page.width, page.height)
  ctx.drawImage(canvas, crop.left, crop.top, crop.width, crop.height, 0, 0, page.width, page.height)
  if (drawing?.naturalWidth) {
    const at = drawingOnPage(box, crop)
    ctx.drawImage(drawing, at.x, at.y, at.w, at.h)
  }
  page.toBlob((blob) => {
    if (!blob) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${title.replace(/\s+/g, '-')}-painting.png`
    link.click()
    URL.revokeObjectURL(link.href)
  })
}
