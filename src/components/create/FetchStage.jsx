import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { midiToFreq, playNote } from '../../audio/notes.js'
import { create as copy } from '../../data/content.js'
import { currentCatch, koraPlace, landingProgress, totalBeats } from '../../game/fetch/conductor.js'
import { frisbeeAt, frisbeeFrame, koraFrame, landingShadow } from '../../game/fetch/field.js'
import { motionTransform, runFrameIndex, startMotion, stepMotion } from '../../game/fetch/koraMotion.js'
import { FIGURES, fitFigure } from '../../game/fetch/figures.js'
import { EXTENT } from '../../game/fetch/board.js'
import { GUIDE_AHEAD, GUIDE_REACH, guidePath, handPath, progressAlong } from '../../game/fetch/guide.js'
import { GREEN_BRUSH, PALE_BRUSH, PAINT_SIZE } from '../../game/fetch/paintBrush.js'
import { machineFor, placeOnScene, sceneFor } from '../../game/fetch/scenes.js'
import useFetchGame from '../../hooks/useFetchGame.js'
import useInputKind, { pointerKind } from '../../hooks/useInputKind.js'
import useMediaQuery from '../../hooks/useMediaQuery.js'
import usePaintCanvas from '../../hooks/usePaintCanvas.js'
import { LayerImg } from '../landing/CanvasRegion.jsx'
import FetchBar from './FetchBar.jsx'
import FetchField from './FetchField.jsx'
import savePainting from './savePainting.js'

const BURST_MS = 360
const POSE_MS = 280
const LANDED_MS = 420
const FEET_BELOW = 35 // she stands this far below her place on the line, so the line runs through her body
const VOLUMES = { melody: 0.15, muffled: 0.06, auto: 0.08, backing: 0.035 }
const RINGING = 96 // notes kept track of, to hush on the way out
const FINGER = { reach: 26, ahead: 36 } // the least the guide allows, in screen pixels, so a small screen isn't fiddly

const asset = (src) => import.meta.env.BASE_URL + src

// One song being played: the paint, the field over it and the controls under it.
// With `practice` it's the one throw that teaches the game: nothing is thrown
// until the line is ready, there's no tally, and `onStart` goes on to a song.
export default function FetchStage({ song, onQuit, practice = false, onStart }) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [discs, setDiscs] = useState([])
  const [bursts, setBursts] = useState([])
  const [landed, setLanded] = useState([])
  const [firing, setFiring] = useState(false)
  const [pose, setPose] = useState('') // is-catching or is-missing, for a moment
  const koraRef = useRef(null)
  const fieldWrap = useRef(null)
  const shadowRef = useRef(null)
  const guideRef = useRef(null)
  const tipRef = useRef(null)
  const focusRef = useRef(null)
  const timers = useRef(new Set())
  const nextId = useRef(0)
  const motionState = useRef(null)
  const lastBeat = useRef(0)
  const catching = useRef(false)
  const shownFrame = useRef('kora-idle-1')
  const live = useRef(new Map()) // disc id to what was fired
  const motion = useRef(reducedMotion)
  motion.current = reducedMotion
  // A song with its own scene is painted along that scene's line
  const scene = sceneFor(song.id)
  const line = useMemo(() => (scene ? placeOnScene(song, scene) : null), [song, scene])
  const machine = useMemo(() => machineFor(scene), [scene])
  const brushAt = useRef({ index: 0, progress: 0 }) // how far along which note's segment
  const landedCount = useRef(0) // notes that have come down: the brush may be one stretch past this
  const lastHand = useRef(null)
  const missed = useRef([]) // what's still unpainted of the notes missed
  const performing = useRef(true) // not a replay
  const progressRef = useRef(null)
  const ringing = useRef([])
  const shownSecond = useRef(0)
  const [second, setSecond] = useState(0)
  const [input, noteInput] = useInputKind()

  const later = useCallback((ms, action) => {
    const id = setTimeout(() => {
      timers.current.delete(id)
      action()
    }, ms)
    timers.current.add(id)
  }, [])
  // Leaving: nothing still to happen, and no notes left ringing
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout)
      ringing.current.forEach((hush) => hush())
    },
    [],
  )

  function onEvent(event) {
    if (event.type === 'sound') {
      const seconds = (event.beats * 60) / song.bpm
      const volume = VOLUMES[event.part] * (event.part === 'backing' ? (event.velocity ?? 0.7) * 1.4 : 1)
      const hush = playNote(midiToFreq(event.midi), {
        volume,
        delay: event.delay,
        muffled: event.part === 'muffled',
        duration: Math.max(0.5, Math.min(2.4, seconds + (event.part === 'backing' ? 0.2 : 0.7))),
      })
      if (hush) {
        ringing.current.push(hush)
        if (ringing.current.length > RINGING) ringing.current.splice(0, RINGING / 2) // long faded by now
      }
    } else if (event.type === 'fire') {
      const id = nextId.current++
      live.current.set(id, event)
      setDiscs((list) => [...list, { id, frame: frisbeeFrame(event.note.place, motion.current, machine) }])
      setFiring(true)
      later(180, () => setFiring(false))
    } else if (event.type === 'catch' || event.type === 'miss') {
      settleLine(event.type === 'catch')
      for (const [id, fired] of live.current) {
        if (fired.note === event.note) {
          live.current.delete(id)
          setDiscs((list) => list.filter((d) => d.id !== id))
        }
      }
      const id = nextId.current++
      const position = event.note.place
      if (event.type === 'catch') {
        catching.current = true
        setPose('is-catching')
        later(POSE_MS, () => {
          catching.current = false
          setPose('')
        })
        setBursts((list) => [...list, { id, position }])
        later(BURST_MS, () => setBursts((list) => list.filter((b) => b.id !== id)))
      } else {
        setPose('is-missing')
        later(POSE_MS, () => setPose(''))
        setLanded((list) => [...list, { id, position }])
        later(LANDED_MS, () => setLanded((list) => list.filter((l) => l.id !== id)))
      }
    }
  }

  function onFrame(conductor) {
    const { beat } = conductor
    // The same clock moves the progress line, so it stops and replays with the song
    const total = totalBeats(conductor)
    progressRef.current?.style.setProperty('--played', Math.min(1, beat / total).toFixed(4))
    const now = Math.floor((Math.min(beat, total) * 60) / song.bpm)
    if (now !== shownSecond.current) {
      shownSecond.current = now
      setSecond(now)
    }
    const where = koraPlace(conductor, motion.current)
    const seconds = ((beat - lastBeat.current) * 60) / song.bpm
    lastBeat.current = beat
    const was = motionState.current ?? startMotion(where.x, where.y)
    // Reduced motion: she appears at each spot with none of the in-between
    const moved = motion.current ? stepMotion(was, where, 0) : stepMotion(was, where, seconds)
    motionState.current = moved
    koraRef.current?.setAttribute('transform', motionTransform(moved, FEET_BELOW))
    const frame = koraFrame({ moving: moved.moving, catching: catching.current, runFrame: runFrameIndex(moved) })
    if (frame !== shownFrame.current) {
      koraRef.current?.querySelector(`[data-frame="${shownFrame.current}"]`)?.classList.remove('is-current')
      koraRef.current?.querySelector(`[data-frame="${frame}"]`)?.classList.add('is-current')
      shownFrame.current = frame
    }
    if (shadowRef.current && currentCatch(conductor)) {
      const { rx, ry, opacity } = landingShadow(landingProgress(conductor), motion.current)
      shadowRef.current.setAttribute('rx', rx)
      shadowRef.current.setAttribute('ry', ry)
      shadowRef.current.setAttribute('opacity', opacity)
    }
    const field = fieldWrap.current?.querySelector('[data-testid="fetch-field"]')
    if (!field) return
    for (const el of field.querySelectorAll('[data-disc]')) {
      const fired = live.current.get(Number(el.dataset.disc))
      if (!fired) continue
      const at = frisbeeAt(fired, beat, motion.current, machine)
      el.children[0].setAttribute('transform', `translate(${at.x} ${at.y})`)
    }
  }

  // Which drawing this game connects the dots of. Play again moves to the next.
  const [figureIndex, setFigureIndex] = useState(() => Math.floor(Math.random() * FIGURES.length))
  const figure = FIGURES[figureIndex]
  const box = fitFigure(figure)
  const drawing = useRef(null)
  useEffect(() => {
    const image = new Image()
    image.src = asset(figure.src) // ready to appear straight away at the end
    drawing.current = image
  }, [figure])

  const game = useFetchGame(song, { figure, onEvent, onFrame, countIn: !practice, waitForLine: practice })
  const { phase, view, reached, result } = game

  const strokeStyle = useCallback(() => GREEN_BRUSH, [])
  const canPaint = phase === 'playing' && Boolean(view.target)
  const { canvasRef, handlers, unavailable, clear, addStroke, guided } = usePaintCanvas(strokeStyle, {
    disabled: !canPaint,
    onPoint: (point) => game.addInk([point]),
    onHand: line ? trace : undefined,
  })

  // The dotted guide: what's left of the line to the current spot, from a small
  // ring where the brush is. Set directly, as it changes with every bit painted.
  function drawGuide() {
    if (line) brushOpen() // on to the next stretch, if this one's done and there's one to show
    const { index, progress } = brushAt.current
    const rest = line?.[index]?.segment.slice(progress) ?? []
    guideRef.current?.setAttribute('d', guidePath(rest))
    if (!tipRef.current) return
    tipRef.current.setAttribute('visibility', rest.length > 1 ? 'visible' : 'hidden')
    if (rest.length) {
      tipRef.current.setAttribute('cx', rest[0].x.toFixed(1))
      tipRef.current.setAttribute('cy', rest[0].y.toFixed(1))
    }
  }
  useEffect(drawGuide) // it's only on the field while there's a spot to paint to

  // The hand has moved. The brush follows only while the hand keeps to the dotted
  // line just ahead of it, and may run on into the next note's stretch, so a
  // steady hand never has to stop and wait for a frisbee.
  function trace(hand, fresh) {
    const shown = canvasRef.current.getBoundingClientRect()
    const perPixel = shown.width ? EXTENT.w / shown.width : 1
    const reach = Math.max(GUIDE_REACH, FINGER.reach * perPixel)
    const ahead = Math.max(GUIDE_AHEAD, FINGER.ahead * perPixel)
    for (const at of handPath(fresh ? null : lastHand.current, hand)) {
      let moved = true
      while (moved) {
        if (!brushOpen()) break
        const { index, progress } = brushAt.current
        const to = progressAlong(line[index].segment, at, progress, reach, ahead)
        moved = to > progress
        if (moved) paintTo(to)
      }
    }
    lastHand.current = hand
  }

  // Whether there's line for the brush to paint: it steps on to the next
  // stretch when one is done, but no more than one past the frisbee in the air
  function brushOpen() {
    const { index, progress } = brushAt.current
    if (index >= line.length) return false
    if (progress < line[index].segment.length - 1) return true
    if (index > landedCount.current || index + 1 >= line.length) return false
    brushAt.current = { index: index + 1, progress: 0 }
    return true
  }

  // Paints the brush's segment on as far as `to`, and tells the game. The first
  // point only starts the stroke: it's where the last note's line ended.
  function paintTo(to) {
    const { index, progress } = brushAt.current
    if (to <= progress) return
    const { segment, startsStroke } = line[index]
    if (progress === 0 && startsStroke) guided.lift()
    const points = segment.slice(progress === 0 ? 0 : progress + 1, to + 1)
    guided.add(points)
    game.addInk(points)
    brushAt.current = { index, progress: to }
    drawGuide()
  }

  // A note has landed. A catch finishes its stretch of line, so caught stretches
  // join up; a miss leaves the rest for the pale fill at the end.
  function settleLine(hit) {
    if (!line || !performing.current) return
    const landed = landedCount.current
    landedCount.current = landed + 1
    const { index, progress } = brushAt.current
    if (index === landed) {
      const { segment } = line[index]
      if (hit) {
        if (progress === 0 && line[index].startsStroke) guided.lift()
        guided.add(segment.slice(progress === 0 ? 0 : progress + 1))
      } else {
        guided.lift()
        missed.current.push(segment.slice(progress))
      }
      brushAt.current = { index: index + 1, progress: 0 }
    }
    drawGuide()
  }

  // The song's over: the scene is completed faintly where it was missed
  useEffect(() => {
    if (phase !== 'done' || !line || !performing.current) return
    guided.lift()
    missed.current.forEach((points) => points.length > 1 && addStroke(points, PALE_BRUSH))
    missed.current = []
  }, [phase, line, guided, addStroke])

  function paintForMe() {
    if (!canPaint) return
    if (line) {
      if (brushOpen()) paintTo(line[brushAt.current.index].segment.length - 1)
      return
    }
    const { x, y } = game.koraNow()
    const straight = [{ x, y, t: 0 }, { ...view.target.note.place, t: 400 }]
    addStroke(straight)
    game.addInk(straight)
  }

  function clearSprites() {
    live.current.clear()
    setDiscs([])
    setBursts([])
    setLanded([])
  }

  function playAgain() {
    guided.lift()
    clear()
    clearSprites()
    brushAt.current = { index: 0, progress: 0 }
    landedCount.current = 0
    lastHand.current = null
    missed.current = []
    performing.current = true
    const next = (figureIndex + 1) % FIGURES.length
    setFigureIndex(next)
    game.restart(FIGURES[next])
  }

  function replay() {
    performing.current = false
    clearSprites()
    game.replay()
  }

  // Focus shouldn't vanish with the button that had it
  const screen = useRef(phase)
  useEffect(() => {
    if ((phase === 'done' || screen.current === 'done') && screen.current !== phase) focusRef.current?.focus()
    screen.current = phase
  }, [phase])
  useEffect(() => focusRef.current?.focus({ preventScroll: true }), [])

  const isDone = phase === 'done'
  const showSpots = phase === 'playing' || phase === 'paused'
  const isPaused = phase === 'paused' || phase === 'replay-paused'
  const isReplay = phase === 'replaying' || phase === 'replay-paused'
  const asleep = isDone && !practice // practice ends with her awake and ready
  const b = copy.buttons

  let prompt = input === 'keyboard' ? copy.hints.keyboard : copy.hints[line ? 'guided' : 'free'][input]
  if (isDone) prompt = practice ? copy.practiceDone : copy.result(result.caught, result.played)
  else if (isPaused) prompt = copy.paused
  else if (isReplay) prompt = copy.replaying

  const save = () => savePainting({ canvas: canvasRef.current, board: fieldWrap.current, drawing: scene ? null : drawing.current, box, title: song.title })
  const pauseButton = (
    <button ref={focusRef} type="button" className={'fetch-button has-icon ' + (isPaused ? 'is-play' : 'is-pause')} onClick={isPaused ? game.resume : game.pause}>
      {isPaused ? b.resume : b.pause}
    </button>
  )
  const assistButton = (
    <button type="button" className="fetch-button" onClick={paintForMe} aria-disabled={!canPaint}>
      {b.assist}
    </button>
  )
  const songsButton = (
    <button type="button" className={'fetch-button' + (isDone ? ' is-quiet' : '')} onClick={onQuit}>
      {b.songs}
    </button>
  )

  let actions
  if (!isDone) {
    actions = (
      <>
        {pauseButton}
        {!isReplay && assistButton}
        {songsButton}
      </>
    )
  } else if (practice) {
    actions = (
      <>
        {onStart ? (
          <button ref={focusRef} type="button" className="fetch-button is-primary" onClick={onStart}>
            {b.start}
          </button>
        ) : null}
        <button ref={onStart ? null : focusRef} type="button" className="fetch-button" onClick={playAgain}>
          {b.retry}
        </button>
        {songsButton}
      </>
    )
  } else {
    // The painting is the reward: keeping it comes first
    actions = (
      <>
        <button ref={focusRef} type="button" className="fetch-button is-primary" onClick={save}>
          {b.save}
        </button>
        <button type="button" className="fetch-button" onClick={playAgain}>
          {b.again}
        </button>
        <button type="button" className="fetch-button is-quiet" onClick={replay}>
          {b.replay}
        </button>
        {songsButton}
      </>
    )
  }

  const seconds = Math.round((game.total * 60) / song.bpm)

  return (
    <div className="fetch-stage" data-testid="fetch-stage" onKeyDown={(e) => e.key === 'Tab' && noteInput('keyboard')}>
      <div
        ref={fieldWrap}
        className="fetch-board"
        onPointerDownCapture={(e) => noteInput(pointerKind(e))}
        onPointerMoveCapture={(e) => noteInput(pointerKind(e))}
      >
        <canvas
          ref={canvasRef}
          className="fetch-layer fetch-canvas"
          width={PAINT_SIZE.w}
          height={PAINT_SIZE.h}
          role="img"
          aria-label={copy.canvas(song.title)}
          data-testid="fetch-canvas"
          {...handlers}
        />
        <FetchField
          ref={koraRef}
          target={showSpots && view.target ? view.target.note.place : null}
          upcoming={showSpots && view.upcoming ? view.upcoming.note.place : null}
          reached={reached}
          discs={discs}
          bursts={bursts}
          landed={landed}
          firing={firing}
          koraClass={pose + (asleep ? ' is-asleep' : '')}
          shadowRef={shadowRef}
          guideRef={guideRef}
          tipRef={tipRef}
          guided={Boolean(line) && showSpots}
          machine={machine}
          art={scene ? null : { ...box, href: asset(figure.src) }}
          artShown={isDone}
          machineHidden={asleep}
        />
        {asleep && (
          <div className="fetch-asleep" data-testid="fetch-asleep">
            <LayerImg slug="dog" alt={copy.asleep} />
          </div>
        )}
        {unavailable && <p className="fetch-unavailable">{copy.unavailable}</p>}
      </div>

      <FetchBar
        title={song.title}
        clock={practice || isDone ? null : { now: Math.min(second, seconds), total: seconds }}
        progressRef={progressRef}
        prompt={prompt}
        tally={practice || isDone ? null : { caught: view.caught, total: view.total }}
        finished={isDone}
      >
        {actions}
      </FetchBar>
    </div>
  )
}
