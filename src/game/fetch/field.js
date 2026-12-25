// Where things are on the field, and how they look there, in board units.
import { BOARD } from './board.js'

export const MACHINE = { x: BOARD.w / 2, y: BOARD.h / 2 }
export const KORA_HOME = { x: MACHINE.x, y: MACHINE.y + 100 }
const FLIGHT_HEIGHT = 70 // how high a frisbee rises above the straight line

export const LANDING = { rx: 40, ry: 17 } // a frisbee's shadow as it lands, and the outline that waits for it
const SHADOW = { ...LANDING, small: 0.18, faint: 0.4 }
const REDUCED_STEPS = 4

// The shadow of a frisbee coming down: tiny at first, then growing faster and
// faster as it falls. Under reduced motion it grows in a few plain steps.
export function landingShadow(progress, reducedMotion = false) {
  const t = reducedMotion ? Math.ceil(progress * REDUCED_STEPS) / REDUCED_STEPS : progress
  const size = SHADOW.small + (1 - SHADOW.small) * t * t
  return { rx: SHADOW.rx * size, ry: SHADOW.ry * size, opacity: SHADOW.faint + (1 - SHADOW.faint) * t }
}

const RUN_FRAMES = ['kora-run-1', 'kora-run-2', 'kora-run-3']
const SIDEWAYS = 40 // a flight this far across shows its motion lines

// Which drawing of Kora to show right now
export function koraFrame({ moving, catching, runFrame = 0 }) {
  if (catching) return 'kora-catch-1'
  if (!moving) return 'kora-idle-1'
  return RUN_FRAMES[runFrame % RUN_FRAMES.length]
}

// Which drawing of a frisbee suits its flight. Motion lines trail behind it.
export function frisbeeFrame(place, reducedMotion = false, machine = MACHINE) {
  const across = place.x - machine.x
  if (reducedMotion || Math.abs(across) < SIDEWAYS) return 'frisbee'
  return across < 0 ? 'frisbee-left' : 'frisbee-right'
}

// A frisbee in flight, from the machine to where it lands. `ground` is its
// shadow. With reduced motion it simply waits at its landing spot.
export function frisbeeAt(fired, beat, reducedMotion = false, machine = MACHINE) {
  const to = fired.note.place
  if (reducedMotion) return { x: to.x, y: to.y, ground: to }
  const flown = Math.max(0, Math.min(1, (beat - fired.beat) / (fired.landBeat - fired.beat)))
  const t = 1 - (1 - flown) ** 1.5 // leaves the machine fast and floats down to land
  const ground = { x: machine.x + (to.x - machine.x) * t, y: machine.y + (to.y - machine.y) * t }
  return { x: ground.x, y: ground.y - Math.sin(t * Math.PI) * FLIGHT_HEIGHT, ground }
}

const PETALS = 8
const PETAL_REACH = 1.36 // how far each petal swells past the outline

// The outline of a landing spot the line has reached: the same oval, in petals.
// It's the catch burst standing still, so being ready looks like the catch to come.
export function petalPath({ rx, ry } = LANDING) {
  const at = (turn, scale) => {
    const angle = turn * 2 * Math.PI
    return `${(Math.cos(angle) * rx * scale).toFixed(1)} ${(Math.sin(angle) * ry * scale).toFixed(1)}`
  }
  let d = `M${at(0, 1)}`
  for (let i = 0; i < PETALS; i++) d += `Q${at((i + 0.5) / PETALS, PETAL_REACH)} ${at((i + 1) / PETALS, 1)}`
  return d + 'Z'
}
