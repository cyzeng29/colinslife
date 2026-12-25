import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import FetchGame from '../create/FetchGame.jsx'
import { playNote } from '../../audio/notes.js'
import { makeDemoSong } from '../../game/fetch/demoSong.js'
import { placeOnScene, sceneFor } from '../../game/fetch/scenes.js'

vi.mock('../../audio/notes.js', async (original) => ({ ...(await original()), playNote: vi.fn() }))

if (!window.PointerEvent) {
  window.PointerEvent = class PointerEvent extends MouseEvent {
    constructor(type, init = {}) {
      super(type, init)
      this.pointerId = init.pointerId
      this.pointerType = init.pointerType ?? 'mouse'
    }
  }
}

const FAKED = ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout']

function fakeContext() {
  return {
    stroke: vi.fn(),
    beginPath() {},
    moveTo() {},
    lineTo() {},
    save() {},
    restore() {},
    setTransform() {},
    clearRect: vi.fn(),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  }
}

function serve(routes) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const name = url.split('/').pop().replace('.json', '')
      if (!(name in routes)) return { ok: false, status: 404, json: async () => ({}) }
      return { ok: true, status: 200, json: async () => routes[name] }
    }),
  )
}

// A quick song, so a whole game fits in a test
const SHORT = { ...makeDemoSong(), id: 'short', title: 'short song', beats: 16 }
SHORT.melody = SHORT.melody.filter((n) => n.beat < 16)
SHORT.backing = SHORT.backing.filter((n) => n.beat < 16)

const runFor = (ms) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
const click = (name) => fireEvent.click(screen.getByRole('button', { name }))

// For a canvas shown at 2000 x 1200, where a screen pixel is a board unit
const fullSize = (canvas) => (canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 2000, height: 1200 }))
const hoverAt = (canvas, { x, y }, pointer = {}) => fireEvent.pointerMove(canvas, { clientX: x + 500, clientY: y + 300, pointerId: 1, ...pointer })
const guidePoints = () =>
  (screen.getByTestId('fetch-guide').getAttribute('d') || '')
    .slice(1)
    .split('L')
    .filter(Boolean)
    .map((pair) => pair.split(' ').map(Number))
    .map(([x, y]) => ({ x, y }))
// Follows the dotted line with the pointer, as far along it as `share`
function traceGuide(canvas, share = 1, pointer = {}) {
  const points = guidePoints()
  points.slice(0, Math.ceil(points.length * share)).forEach((point) => hoverAt(canvas, point, pointer))
}

async function openSong() {
  serve({ index: [{ id: 'short', title: 'short song' }], short: SHORT })
  render(<FetchGame />)
  await runFor(0)
  click('short song')
  await runFor(0)
}

describe('fetch game', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: FAKED })
    playNote.mockClear()
    window.matchMedia = (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext())
    vi.spyOn(Math, 'random').mockReturnValue(0)
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 1000, height: 600 })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe('picking a song', () => {
    it('lists what the library has, with the test tune while developing', async () => {
      serve({ index: [{ id: 'a', title: 'first song' }] })
      render(<FetchGame />)
      expect(screen.getByRole('status')).toHaveTextContent('finding the songs')
      await runFor(0)
      expect(screen.getByRole('button', { name: 'first song' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'test tune' })).toBeInTheDocument()
    })

    it('says so when the list fails, and offers the test tune anyway', async () => {
      serve({})
      render(<FetchGame />)
      await runFor(0)
      expect(screen.getByRole('alert')).toHaveTextContent("couldn't load")
      expect(screen.getByRole('button', { name: 'test tune' })).toBeInTheDocument()
    })

    it('says so when a song fails to load, and stays on the list', async () => {
      serve({ index: [{ id: 'gone', title: 'gone song' }] })
      render(<FetchGame />)
      await runFor(0)
      click('gone song')
      await runFor(0)
      expect(screen.getByRole('alert')).toHaveTextContent("couldn't load")
      expect(screen.getByRole('button', { name: 'gone song' })).toBeInTheDocument()
    })

    it('goes back to the list', async () => {
      await openSong()
      click('other songs')
      expect(screen.getByRole('button', { name: 'short song' })).toHaveFocus()
    })
  })

  describe('playing', () => {
    const COUNT_IN_MS = 4400 // two bars at the test tune's tempo, and a little

    it('shows the spot to reach and the one after', async () => {
      await openSong()
      expect(screen.getByTestId('fetch-target')).toBeInTheDocument()
      expect(screen.getByTestId('fetch-next')).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent('move your cursor to the ring before the frisbee lands.')
    })

    it('tells the spot to reach from the one after by shape, and has no guide to follow', async () => {
      await openSong()
      expect(screen.getByTestId('fetch-ring').tagName).toBe('ellipse')
      const size = (id) => Number(screen.getByTestId(id).getAttribute('rx'))
      expect(size('fetch-next')).toBeLessThan(size('fetch-ring') / 2)
      expect(screen.queryByTestId('fetch-ready')).not.toBeInTheDocument()
      expect(screen.queryByTestId('fetch-guide')).not.toBeInTheDocument()
    })

    it('opens the outline into petals once the line is enough, until the catch', async () => {
      await openSong()
      click('paint it for me')
      expect(screen.getByTestId('fetch-ready')).toBeInTheDocument()
      expect(screen.queryByTestId('fetch-ring')).not.toBeInTheDocument()
      await runFor(COUNT_IN_MS - 1500)
      expect(screen.getByTestId('fetch-ready')).toBeInTheDocument()
      await runFor(1500)
      expect(screen.getByTestId('fetch-count')).toHaveTextContent(/^1 \//)
      expect(screen.queryByTestId('fetch-ready')).not.toBeInTheDocument()
      expect(screen.getByTestId('fetch-ring')).toBeInTheDocument()
    })

    it('keeps the music going, muffling notes when nothing is painted', async () => {
      await openSong()
      await runFor(COUNT_IN_MS)
      expect(playNote.mock.calls.some(([, o]) => o.muffled)).toBe(true)
      expect(screen.getByTestId('fetch-count')).toHaveTextContent(/^0 \//)
      expect(screen.queryAllByTestId('fetch-burst')).toHaveLength(0)
      expect(screen.getByTestId('fetch-landed')).toBeInTheDocument()
    })

    it('catches the note with a line, from the keyboard', async () => {
      await openSong()
      click('paint it for me')
      await runFor(COUNT_IN_MS)
      expect(playNote.mock.calls.some(([, o]) => o.volume === 0.15)).toBe(true)
      expect(screen.getByTestId('fetch-count')).toHaveTextContent(/^1 \//)
      expect(document.querySelector('.fetch-kora .is-current').dataset.frame).toBe('kora-catch-1')
      expect(screen.queryByTestId('fetch-landed')).not.toBeInTheDocument()
    })

    // the mocked canvas is 1000 x 600 on screen, covering the 2000 x 1200 surface
    const onScreen = (el) => ({ clientX: (Number(el.getAttribute('cx')) + 500) / 2, clientY: (Number(el.getAttribute('cy')) + 300) / 2 })

    it('paints wherever the mouse hovers, with no press needed', async () => {
      await openSong()
      const canvas = screen.getByTestId('fetch-canvas')
      fireEvent.pointerMove(canvas, { clientX: 500, clientY: 300, pointerId: 1 })
      fireEvent.pointerMove(canvas, { ...onScreen(screen.getByTestId('fetch-target')), pointerId: 1 })
      expect(screen.getByTestId('fetch-target')).toHaveClass('is-reached')
      await runFor(COUNT_IN_MS)
      expect(screen.getByTestId('fetch-count')).toHaveTextContent(/^1 \//)
    })

    it("doesn't move Kora for a click", async () => {
      await openSong()
      const canvas = screen.getByTestId('fetch-canvas')
      const place = onScreen(screen.getByTestId('fetch-target'))
      fireEvent.pointerDown(canvas, { button: 0, ...place, pointerId: 1 })
      fireEvent.pointerUp(canvas, { button: 0, ...place, pointerId: 1 })
      fireEvent.click(canvas, place)
      expect(screen.getByTestId('fetch-target')).not.toHaveClass('is-reached')
      await runFor(COUNT_IN_MS)
      expect(screen.getByTestId('fetch-count')).toHaveTextContent(/^0 \//)
    })

    it("doesn't count a single point as a line", async () => {
      await openSong()
      fireEvent.pointerMove(screen.getByTestId('fetch-canvas'), { ...onScreen(screen.getByTestId('fetch-target')), pointerId: 1 })
      expect(screen.getByTestId('fetch-target')).not.toHaveClass('is-reached')
    })

    it('paints by dragging on a touch screen, where a tap does nothing', async () => {
      await openSong()
      const canvas = screen.getByTestId('fetch-canvas')
      const target = screen.getByTestId('fetch-target')
      const touch = { pointerId: 2, pointerType: 'touch' }
      const place = onScreen(target)
      fireEvent.pointerMove(canvas, { ...touch, clientX: 400, clientY: 300 })
      fireEvent.pointerDown(canvas, { ...touch, ...place })
      fireEvent.pointerUp(canvas, { ...touch, ...place })
      expect(target).not.toHaveClass('is-reached')
      fireEvent.pointerDown(canvas, { ...touch, clientX: 500, clientY: 300 })
      fireEvent.pointerMove(canvas, { ...touch, ...place })
      fireEvent.pointerUp(canvas, { ...touch, ...place })
      expect(target).toHaveClass('is-reached')
    })

    it("doesn't paint while paused", async () => {
      await openSong()
      click('pause')
      const canvas = screen.getByTestId('fetch-canvas')
      fireEvent.pointerMove(canvas, { clientX: 500, clientY: 300, pointerId: 1 })
      fireEvent.pointerMove(canvas, { ...onScreen(screen.getByTestId('fetch-target')), pointerId: 1 })
      expect(screen.getByTestId('fetch-target')).not.toHaveClass('is-reached')
    })

    it('moves on to the next spot after each landing', async () => {
      await openSong()
      const before = screen.getByTestId('fetch-next').getAttribute('cx')
      await runFor(COUNT_IN_MS)
      expect(screen.getByTestId('fetch-target').getAttribute('cx')).toBe(before)
    })

    it('leaves no dots behind after a catch, only the paint', async () => {
      await openSong()
      click('paint it for me')
      await runFor(COUNT_IN_MS)
      expect(screen.getByTestId('fetch-count')).toHaveTextContent(/^1 \//)
      expect(screen.getByTestId('fetch-field').querySelector('circle')).toBeNull()
    })

    it('keeps the finished drawing hidden until the end', async () => {
      await openSong()
      expect(screen.getByTestId('fetch-art')).not.toHaveClass('is-shown')
      expect(screen.getByTestId('fetch-machine')).toBeInTheDocument()
    })

    it('stops when paused and carries on when resumed', async () => {
      await openSong()
      await runFor(1000)
      click('pause')
      expect(screen.getByRole('status')).toHaveTextContent('paused')
      const heard = playNote.mock.calls.length
      await runFor(3000)
      expect(playNote.mock.calls.length).toBe(heard)
      click('resume')
      await runFor(3000)
      expect(playNote.mock.calls.length).toBeGreaterThan(heard)
    })

    it('names the song once, with how far through it is', async () => {
      await openSong()
      expect(screen.getAllByText('short song')).toHaveLength(1)
      const progress = screen.getByRole('progressbar', { name: 'song progress' })
      expect(progress).toHaveAttribute('aria-valuenow', '0')
      await runFor(2100)
      expect(progress).toHaveAttribute('aria-valuenow', '2')
      expect(Number(progress.style.getPropertyValue('--played'))).toBeGreaterThan(0)
    })

    it('holds the progress while paused, and starts it again with a new game', async () => {
      await openSong()
      await runFor(2100)
      click('pause')
      const progress = screen.getByRole('progressbar')
      const played = progress.style.getPropertyValue('--played')
      await runFor(3000)
      expect(progress).toHaveAttribute('aria-valuenow', '2')
      expect(progress.style.getPropertyValue('--played')).toBe(played)
      click('resume')
      await runFor(1100)
      expect(progress).toHaveAttribute('aria-valuenow', '3')
    })

    it('words the instruction for whoever is playing, changing only with the way they play', async () => {
      await openSong()
      const canvas = screen.getByTestId('fetch-canvas')
      const says = (text) => expect(screen.getByRole('status')).toHaveTextContent(text)
      fireEvent.pointerDown(canvas, { pointerId: 2, pointerType: 'touch', clientX: 10, clientY: 10 })
      says('press and drag to the ring before the frisbee lands.')
      fireEvent.pointerMove(canvas, { pointerId: 2, pointerType: 'touch', clientX: 20, clientY: 10 })
      says('press and drag to the ring before the frisbee lands.')
      fireEvent.keyDown(screen.getByRole('button', { name: 'pause' }), { key: 'Tab' })
      says('press "paint it for me" before each frisbee lands.')
      fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 30, clientY: 10 })
      says('move your cursor to the ring before the frisbee lands.')
    })

    it('keeps the keyboard on paint it for me from one catch to the next', async () => {
      await openSong()
      const assist = screen.getByRole('button', { name: 'paint it for me' })
      assist.focus()
      fireEvent.click(assist)
      await runFor(COUNT_IN_MS)
      expect(screen.getByTestId('fetch-count')).toHaveTextContent(/^1 \//)
      expect(assist).toHaveFocus()
    })

    it('hushes whatever is still ringing on the way out', async () => {
      const hush = vi.fn()
      playNote.mockReturnValue(hush)
      await openSong()
      await runFor(1500)
      click('other songs')
      expect(hush).toHaveBeenCalledTimes(playNote.mock.calls.length)
      playNote.mockReset()
    })

    it('pauses itself when the tab is hidden', async () => {
      await openSong()
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      fireEvent(document, new Event('visibilitychange'))
      Object.defineProperty(document, 'hidden', { value: false, configurable: true })
      expect(screen.getByRole('status')).toHaveTextContent('paused')
      expect(screen.getByRole('button', { name: 'resume' })).toBeInTheDocument()
    })
  })

  describe('one practice throw', () => {
    async function openPractice(index = [{ id: 'short', title: 'short song' }]) {
      serve({ index, short: SHORT })
      render(<FetchGame />)
      await runFor(0)
      click('try one throw')
    }
    const thrown = () => screen.queryAllByTestId('fetch-disc').length

    it('is offered first, with the songs right below', async () => {
      serve({ index: [{ id: 'short', title: 'short song' }], short: SHORT })
      render(<FetchGame />)
      await runFor(0)
      expect(screen.getByRole('heading', { name: 'fetch' })).toBeInTheDocument()
      expect(screen.getByText('help kora catch frisbees and paint a picture.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'try one throw' })).toHaveClass('is-primary')
      expect(screen.getByRole('button', { name: 'short song' })).toBeInTheDocument()
    })

    it('throws nothing until the line is ready, however long that takes', async () => {
      await openPractice()
      expect(screen.getByRole('status')).toHaveTextContent('trace the dotted line with your cursor. kora follows it.')
      expect(screen.getByTestId('fetch-guide').getAttribute('d')).not.toBe('')
      await runFor(20000)
      expect(thrown()).toBe(0)
      expect(playNote).not.toHaveBeenCalled()
      expect(screen.getByTestId('fetch-ring')).toBeInTheDocument()
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
      expect(screen.queryByText(/caught/)).not.toBeInTheDocument()
    })

    it('shows the ready spot, then throws once and she catches it', async () => {
      await openPractice()
      await runFor(5000)
      click('paint it for me')
      expect(screen.getByTestId('fetch-ready')).toBeInTheDocument()
      await runFor(400)
      expect(thrown()).toBe(0) // the ready spot is there to be seen first
      await runFor(600)
      expect(thrown()).toBe(1)
      for (let i = 0; i < 20 && !screen.queryByRole('button', { name: 'try again' }); i++) await runFor(500)
      expect(screen.getByRole('status')).toHaveTextContent("that's it. during the song, paint before the frisbee lands.")
      expect(playNote).toHaveBeenCalledTimes(1)
      expect(playNote.mock.calls[0][1]).toMatchObject({ volume: 0.15, muffled: false })
      expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['start playing', 'try again', 'other songs'])
      expect(screen.getByRole('button', { name: 'start playing' })).toHaveFocus()
      expect(screen.queryByTestId('fetch-asleep')).not.toBeInTheDocument()
      expect(screen.getByTestId('fetch-machine')).toBeInTheDocument()
    })

    it('paints with a hovering mouse, and with a finger only while it presses', async () => {
      await openPractice()
      const canvas = screen.getByTestId('fetch-canvas')
      fullSize(canvas)
      const whole = guidePoints().length
      traceGuide(canvas, 1, { pointerId: 2, pointerType: 'touch' }) // over the line, not touching it
      expect(guidePoints()).toHaveLength(whole)
      expect(screen.queryByTestId('fetch-ready')).not.toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent('press and trace the dotted line. kora follows it.')
      traceGuide(canvas)
      expect(screen.getByTestId('fetch-ready')).toBeInTheDocument()
    })

    it('starts again from nothing', async () => {
      await openPractice()
      click('paint it for me')
      for (let i = 0; i < 20 && !screen.queryByRole('button', { name: 'try again' }); i++) await runFor(500)
      click('try again')
      expect(screen.getByTestId('fetch-ring')).toBeInTheDocument()
      expect(screen.queryByTestId('fetch-ready')).not.toBeInTheDocument()
      expect(screen.getByTestId('fetch-guide').getAttribute('d')).not.toBe('')
      expect(HTMLCanvasElement.prototype.getContext.mock.results[0].value.clearRect).toHaveBeenCalled()
      await runFor(10000)
      expect(thrown()).toBe(0)
      expect(playNote).toHaveBeenCalledTimes(1)
    })

    it('can be left at any time, with nothing still to happen', async () => {
      await openPractice()
      click('paint it for me')
      await runFor(300)
      click('other songs')
      expect(screen.getByRole('button', { name: 'short song' })).toHaveFocus()
      await runFor(10000)
      expect(playNote).not.toHaveBeenCalled()
    })

    it('goes on to the song, with its count-in and its own tally', async () => {
      await openPractice()
      click('paint it for me')
      for (let i = 0; i < 20 && !screen.queryByRole('button', { name: 'start playing' }); i++) await runFor(500)
      playNote.mockClear()
      click('start playing')
      await runFor(0)
      expect(screen.getByText('short song')).toBeInTheDocument()
      expect(screen.getByTestId('fetch-count')).toHaveTextContent(/^0 \//)
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
      await runFor(1000)
      expect(thrown()).toBe(0) // counting in, as ever
      expect(playNote).toHaveBeenCalled()
    })

    it('offers only another go when there are no songs', async () => {
      vi.stubEnv('DEV', false)
      await openPractice([])
      click('paint it for me')
      for (let i = 0; i < 20 && !screen.queryByRole('button', { name: 'try again' }); i++) await runFor(500)
      expect(screen.queryByRole('button', { name: 'start playing' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'try again' })).toHaveFocus()
      vi.unstubAllEnvs()
    })
  })

  describe('a song with its own scene', () => {
    const RIVER = JSON.parse(readFileSync('public/songs/rivers-flow-in-you.json', 'utf8'))
    const LINE = placeOnScene(RIVER, sceneFor(RIVER.id))

    async function openRiver() {
      serve({ index: [{ id: RIVER.id, title: RIVER.title }], [RIVER.id]: RIVER })
      render(<FetchGame />)
      await runFor(0)
      click(RIVER.title)
      await runFor(0)
    }

    it('lands the first frisbee on the scene, and paint it for me catches it', async () => {
      await openRiver()
      expect(Number(screen.getByTestId('fetch-target').getAttribute('cx'))).toBeCloseTo(LINE[0].place.x)
      click('paint it for me')
      expect(screen.getByTestId('fetch-target')).toHaveClass('is-reached')
      expect(screen.getByRole('status')).toHaveTextContent('trace the dotted line with your cursor. kora follows it.')
    })

    it('moves the brush when the hand comes near the line, and not when far off', async () => {
      await openRiver()
      const canvas = screen.getByTestId('fetch-canvas')
      fullSize(canvas)
      hoverAt(canvas, { x: 1400, y: 900 })
      expect(screen.getByTestId('fetch-target')).not.toHaveClass('is-reached')
      traceGuide(canvas)
      expect(screen.getByTestId('fetch-target')).toHaveClass('is-reached')
    })

    it('has to be traced: resting on the landing spot paints nothing', async () => {
      await openRiver()
      const canvas = screen.getByTestId('fetch-canvas')
      fullSize(canvas)
      const { clearRect, stroke } = HTMLCanvasElement.prototype.getContext.mock.results[0].value
      for (let i = 0; i < 5; i++) hoverAt(canvas, { x: LINE[0].place.x + i, y: LINE[0].place.y })
      expect(screen.getByTestId('fetch-target')).not.toHaveClass('is-reached')
      expect(guideLength()).toBe(LINE[0].segment.length)
      expect(stroke).not.toHaveBeenCalled()
      expect(clearRect).not.toHaveBeenCalled()
    })

    it('follows a quick sweep along the line as well as a slow one', async () => {
      await openRiver()
      const canvas = screen.getByTestId('fetch-canvas')
      fullSize(canvas)
      const points = guidePoints()
      for (let i = 0; i < points.length; i += 10) hoverAt(canvas, points[i]) // big jumps, but along the line
      hoverAt(canvas, points[points.length - 1])
      expect(screen.getByTestId('fetch-target')).toHaveClass('is-reached')
    })

    it('lets a steady hand run on into the next stretch, and no further', async () => {
      await openRiver()
      const canvas = screen.getByTestId('fetch-canvas')
      fullSize(canvas)
      traceGuide(canvas)
      expect(guideLength()).toBe(LINE[1].segment.length) // the frisbee is still in the air
      traceGuide(canvas)
      expect(screen.getByTestId('fetch-guide').getAttribute('d')).toBe('')
      expect(screen.getByTestId('fetch-guide-tip')).toHaveAttribute('visibility', 'hidden')
      for (let i = 0; i < 20 && !/^1 \//.test(screen.getByTestId('fetch-count').textContent); i++) await runFor(500)
      expect(screen.getByTestId('fetch-target')).toHaveClass('is-reached') // the second is already painted
      expect(guideLength()).toBe(LINE[2].segment.length)
    })

    const guideEnd = () => screen.getByTestId('fetch-guide').getAttribute('d').split('L').pop().split(' ').map(Number)
    const guideLength = () => screen.getByTestId('fetch-guide').getAttribute('d').split('L').length

    it('dots the line as far as the spot to reach, and no further', async () => {
      await openRiver()
      expect(guideLength()).toBe(LINE[0].segment.length)
      expect(guideEnd()[0]).toBeCloseTo(LINE[0].place.x, 0)
      expect(guideEnd()[1]).toBeCloseTo(LINE[0].place.y, 0)
      expect(screen.getByTestId('fetch-machine').getAttribute('transform')).toBe('translate(900 525)')
    })

    it('shortens the guide as the line is painted, then dots the next stretch', async () => {
      await openRiver()
      const canvas = screen.getByTestId('fetch-canvas')
      fullSize(canvas)
      const middle = LINE[0].segment[Math.floor(LINE[0].segment.length / 2)]
      traceGuide(canvas, 0.5)
      expect(guideLength()).toBeLessThan(LINE[0].segment.length)
      expect(guideLength()).toBeGreaterThan(1)
      expect(Number(screen.getByTestId('fetch-guide-tip').getAttribute('cx'))).toBeCloseTo(middle.x, -1)
      click('paint it for me')
      for (let i = 0; i < 20 && !/^1 \//.test(screen.getByTestId('fetch-count').textContent); i++) await runFor(500)
      expect(guideLength()).toBe(LINE[1].segment.length)
      expect(guideEnd()[0]).toBeCloseTo(LINE[1].place.x, 0)
    })

    it('finishes with the painted scene and no drawing over it', async () => {
      await openRiver()
      for (let i = 0; i < 240 && !screen.queryByTestId('fetch-asleep'); i++) await runFor(500)
      expect(screen.getByRole('status')).toHaveTextContent(new RegExp(`kora caught \\d+ of ${LINE.length}`))
      expect(screen.queryByTestId('fetch-art')).not.toBeInTheDocument()
    })
  })

  describe('the end', () => {
    async function finish() {
      await openSong()
      for (let i = 0; i < 60; i++) {
        const button = screen.queryByRole('button', { name: 'paint it for me' })
        if (button && button.getAttribute('aria-disabled') !== 'true') fireEvent.click(button)
        await runFor(500)
        if (screen.queryByTestId('fetch-asleep')) break
      }
    }

    it('shows the tally and Kora asleep', async () => {
      await finish()
      expect(screen.getByRole('status')).toHaveTextContent(/^kora caught \d+ of \d+$/)
      expect(screen.getByTestId('fetch-asleep')).toBeInTheDocument()
      expect(screen.getByTestId('fetch-kora')).toHaveClass('is-asleep')
      expect(screen.getByTestId('fetch-art')).toHaveClass('is-shown')
      expect(screen.queryByTestId('fetch-machine')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'save painting' })).toHaveFocus()
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    })

    it('puts keeping the painting first, then playing again, then the rest', async () => {
      await finish()
      const names = screen.getAllByRole('button').map((b) => b.textContent)
      expect(names).toEqual(['save painting', 'play again', 'watch it back', 'other songs'])
      expect(screen.getByRole('button', { name: 'save painting' })).toHaveClass('is-primary')
    })

    it('follows the song again while watching it back, and ends on the same painting', async () => {
      await finish()
      const painted = HTMLCanvasElement.prototype.getContext.mock.results[0].value.clearRect.mock.calls.length
      click('watch it back')
      expect(screen.getByRole('status')).toHaveTextContent('watching it back')
      await runFor(3200)
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3')
      const canvas = screen.getByTestId('fetch-canvas')
      fireEvent.pointerMove(canvas, { clientX: 100, clientY: 100, pointerId: 1 })
      fireEvent.pointerMove(canvas, { clientX: 300, clientY: 200, pointerId: 1 })
      expect(HTMLCanvasElement.prototype.getContext.mock.results[0].value.clearRect.mock.calls.length).toBe(painted)
    })

    it('watches it back without asking for anything, keeping the tally', async () => {
      await finish()
      const tally = screen.getByRole('status').textContent
      click('watch it back')
      expect(screen.queryByTestId('fetch-target')).not.toBeInTheDocument()
      expect(screen.queryByTestId('fetch-ring')).not.toBeInTheDocument()
      expect(screen.queryByTestId('fetch-ready')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'paint it for me' })).not.toBeInTheDocument()
      await runFor(40000)
      expect(screen.getByRole('status').textContent).toBe(tally)
    })

    it('starts over clean, with the next drawing', async () => {
      await finish()
      const before = screen.getByTestId('fetch-art').getAttribute('href')
      click('play again')
      expect(screen.getByTestId('fetch-art').getAttribute('href')).not.toBe(before)
      expect(screen.getByTestId('fetch-art')).not.toHaveClass('is-shown')
      expect(screen.getByTestId('fetch-machine')).toBeInTheDocument()
      expect(screen.getByTestId('fetch-target')).toBeInTheDocument()
      expect(screen.getByTestId('fetch-count')).toHaveTextContent(/^0 \//)
    })
  })
})
