import { useCallback, useEffect, useRef, useState } from 'react'
import { addInk as withInk, advance, createConductor, currentCatch, isReached, totalBeats, upcomingCatch } from '../game/fetch/conductor.js'

const MAX_STEP_MS = 250 // a stalled tab only moves the song on this far
const SOUND_AHEAD_SECONDS = 0.2 // sounds are scheduled this early, so they land exactly
const READY_SECONDS = 0.6 // practice: the ready spot is on show this long before the throw

function viewOf(state) {
  return {
    target: currentCatch(state),
    upcoming: upcomingCatch(state),
    index: state.next,
    caught: state.caught,
    total: state.catches.length,
    played: state.results.length,
  }
}

// Runs a performance of the song against a clock that stops when paused.
// Calls onEvent for each thing as it happens and onFrame(conductor) each frame,
// for moving sprites without re-rendering. Sound events carry `delay`, in
// seconds from now. Pauses by itself when the tab is hidden.
// With `waitForLine` nothing is thrown until the line reaches the first spot and
// has been seen to: practice, with the same rules and no deadline. `countIn`
// false skips the count-in.
export default function useFetchGame(song, { figure, onEvent, onFrame, countIn = true, waitForLine = false }) {
  const [phase, setPhase] = useState('playing') // playing | paused | replaying | replay-paused | done
  const conductor = useRef(null)
  const [view, setView] = useState(() => {
    conductor.current = createConductor(song, { figure, countIn })
    return viewOf(conductor.current)
  })
  const [reached, setReached] = useState(false)
  const [result, setResult] = useState(null) // the tally, kept through a replay
  const clock = useRef(0)
  const waiting = useRef(waitForLine) // the clock is held
  const readyFor = useRef(0)
  const lastFrame = useRef(0)
  const frame = useRef(null)
  const handlers = useRef({})
  handlers.current = { onEvent, onFrame }
  const beatsPerSecond = song.bpm / 60

  const run = useCallback(() => {
    lastFrame.current = performance.now()
    const tick = () => {
      const now = performance.now()
      const step = Math.min(now - lastFrame.current, MAX_STEP_MS) / 1000
      lastFrame.current = now
      if (!waiting.current) clock.current += step
      else if (isReached(conductor.current)) {
        readyFor.current += step
        if (readyFor.current >= READY_SECONDS) waiting.current = false
      }
      const beat = clock.current * beatsPerSecond
      const before = conductor.current
      // Held, nothing is due yet: not even the throw that opens a practice
      const { state, events } = waiting.current ? { state: before, events: [] } : advance(before, beat, SOUND_AHEAD_SECONDS * beatsPerSecond)
      conductor.current = state
      if (state.next !== before.next) {
        setView(viewOf(state))
        setReached(isReached(state))
      }
      handlers.current.onFrame?.(state)
      let done = false
      for (const event of events) {
        if (event.type === 'done') done = true
        else handlers.current.onEvent?.(event.type === 'sound' ? { ...event, delay: Math.max(0, (event.beat - beat) / beatsPerSecond) } : event)
      }
      if (done) {
        setResult((kept) => kept ?? { caught: state.caught, played: state.results.length })
        setPhase('done')
      } else frame.current = requestAnimationFrame(tick)
    }
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(tick)
  }, [beatsPerSecond])

  const begin = useCallback(
    (state, nextPhase) => {
      conductor.current = state
      clock.current = 0
      waiting.current = waitForLine && nextPhase === 'playing'
      readyFor.current = 0
      setReached(false)
      setView(viewOf(state))
      setPhase(nextPhase)
      run()
    },
    [run, waitForLine],
  )

  const restart = useCallback(
    (nextFigure) => {
      setResult(null)
      begin(createConductor(song, { figure: nextFigure, countIn }), 'playing')
    },
    [begin, song, countIn],
  )

  const replay = useCallback(() => {
    const { results, figure: drawn } = conductor.current
    begin(createConductor(song, { recorded: results, figure: drawn, countIn }), 'replaying')
  }, [begin, song, countIn])

  const pause = useCallback(() => {
    cancelAnimationFrame(frame.current)
    setPhase((p) => (p === 'replaying' ? 'replay-paused' : p === 'playing' ? 'paused' : p))
  }, [])

  const resume = useCallback(() => {
    setPhase((p) => (p === 'replay-paused' ? 'replaying' : 'playing'))
    run()
  }, [run])

  // More of the line to the current spot
  const addInk = useCallback((points) => {
    conductor.current = withInk(conductor.current, points)
    setReached(isReached(conductor.current))
  }, [])

  // Where to start a line for someone not using a pointer
  const koraNow = useCallback(() => conductor.current.kora, [])

  const moving = phase === 'playing' || phase === 'replaying'
  useEffect(() => {
    if (!moving) return undefined
    const onVisibility = () => {
      if (document.hidden) pause()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [moving, pause])

  // Starts as soon as it's on screen
  useEffect(() => {
    run()
    return () => cancelAnimationFrame(frame.current)
  }, [run])

  return { phase, view, reached, result, total: totalBeats(conductor.current), restart, replay, pause, resume, addInk, koraNow }
}
