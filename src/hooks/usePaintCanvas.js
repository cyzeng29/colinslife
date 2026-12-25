import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { boardPoint } from '../game/fetch/board.js'
import { PAINT_SIZE, createPaintStroke, paintStroke, preparePaintContext } from '../game/fetch/paintBrush.js'

// The paint layer. A mouse paints wherever it hovers, with no press needed, and
// clicking does nothing. Touch and pen have no hover, so they paint while pressed.
// A lone tap isn't a line: onPoint only hears points once there are at least two.
// `strokeStyle()` gives the brush settings for each stroke.
// With `onHand`, the hand doesn't paint: it's reported, on the same terms, and
// the caller paints with `guided` (add points to the current stroke, or lift).
// onHand's second argument is true for a touch that has just come down.
export default function usePaintCanvas(strokeStyle, { onPoint, onHand, disabled = false } = {}) {
  const canvasRef = useRef(null)
  const context = useRef(null)
  const live = useRef(null) // { stroke, pointerId, first, last }
  const guidedStroke = useRef(null)
  const pressed = useRef(null) // the touch or pen reported to onHand
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    // Read back often to mix wet paint, so keep this canvas in main memory
    const ctx = canvasRef.current?.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      setUnavailable(true)
      return
    }
    preparePaintContext(ctx)
    context.current = ctx
  }, [])

  const toPoint = (e) => ({ ...boardPoint(e, canvasRef.current), pressure: e.pressure, t: e.timeStamp })

  function begin(e) {
    const point = toPoint(e)
    const stroke = createPaintStroke(context.current, strokeStyle())
    stroke.add(point)
    live.current = { stroke, pointerId: e.pointerId, first: point, last: point }
  }

  function extend(e) {
    // The browser groups fast movement into one event; use every point in it
    const events = e.nativeEvent?.getCoalescedEvents?.() ?? []
    for (const event of events.length ? events : [e]) {
      const point = toPoint(event)
      const current = live.current
      current.stroke.add(point)
      if (current.first) {
        onPoint?.(current.first)
        current.first = null
      }
      onPoint?.(point)
      current.last = point
    }
  }

  const finish = useCallback(() => {
    live.current?.stroke.finish()
    live.current = null
  }, [])

  useEffect(() => {
    if (disabled) finish()
  }, [disabled, finish])

  const guided = useMemo(
    () => ({
      add(points) {
        if (!context.current || !points.length) return
        guidedStroke.current ??= createPaintStroke(context.current, strokeStyle())
        points.forEach(guidedStroke.current.add)
      },
      lift() {
        guidedStroke.current?.finish()
        guidedStroke.current = null
      },
    }),
    [strokeStyle],
  )

  const wipe = useCallback(() => {
    const ctx = context.current
    if (!ctx) return
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, PAINT_SIZE.w, PAINT_SIZE.h)
    ctx.restore()
  }, [])

  // Adds a stroke that wasn't drawn by hand
  const addStroke = useCallback(
    (points, style = strokeStyle()) => {
      if (context.current) paintStroke(context.current, { points, ...style })
    },
    [strokeStyle],
  )

  const canPaint = () => !disabled && context.current
  const isMouse = (e) => (e.pointerType ?? 'mouse') === 'mouse'

  const guidedHandlers = {
    onPointerMove(e) {
      if (canPaint() && (isMouse(e) || pressed.current === e.pointerId)) onHand(toPoint(e))
    },
    onPointerDown(e) {
      if (isMouse(e) || !canPaint()) return
      e.currentTarget.setPointerCapture?.(e.pointerId)
      pressed.current = e.pointerId
      onHand(toPoint(e), true) // a new touch: it didn't travel here
    },
    onPointerUp() {
      pressed.current = null
    },
    onPointerCancel() {
      pressed.current = null
    },
  }

  const handlers = onHand ? guidedHandlers : {
    onPointerMove(e) {
      if (!canPaint()) return
      if (live.current?.pointerId === e.pointerId) extend(e)
      else if (isMouse(e) && !live.current) begin(e)
    },
    onPointerLeave(e) {
      if (isMouse(e)) finish()
    },
    onPointerDown(e) {
      if (isMouse(e) || !canPaint() || live.current) return
      e.currentTarget.setPointerCapture?.(e.pointerId)
      begin(e)
    },
    onPointerUp(e) {
      if (!isMouse(e) && live.current?.pointerId === e.pointerId) finish()
    },
    onPointerCancel(e) {
      if (live.current?.pointerId === e.pointerId) finish()
    },
  }

  return { canvasRef, handlers, unavailable, clear: wipe, addStroke, guided }
}
