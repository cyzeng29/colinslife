// How Kora looks as she moves, separate from where the game says she is: she
// rounds off the corners of a shaky line, turns around rather than snapping, and
// her legs keep pace with the ground. Times are in seconds, distances in board units.

const FOLLOW = 0.07 // how closely she tracks her place on the line
const VELOCITY_SMOOTHING = 0.12
const MOVING_SPEED = 14 // slower than this and she's not really running
const STOP_DELAY = 0.14 // standing only once she's been slow this long, so she doesn't flicker
const TURN_SPEED = 28 // sideways speed that counts as heading that way
const TURN_DELAY = 0.1 // a wobble shorter than this doesn't turn her around
const TURN_TIME = 0.14 // how long the turn itself takes
const STRIDE = 24 // ground covered per drawing of the run
const MIN_FPS = 8 // her legs stay lively when she's slow
const MAX_FPS = 15 // and readable when she sprints
const MAX_LEAN = 12 // degrees, nose down running downhill
const LEAN_FOLLOW = 0.12
const BOB = 4 // how high each stride lifts her

const FRAMES_PER_BOUND = 3

export function startMotion(x, y, facing = 1) {
  return { x, y, vx: 0, vy: 0, facing, turn: facing, pendingTurn: 0, phase: 0, lean: 0, moving: false, slowFor: 0 }
}

const follow = (from, to, dt, time) => from + (to - from) * (1 - Math.exp(-dt / time))

export function stepMotion(m, target, dt) {
  if (dt <= 0) return startMotion(target.x, target.y, m.facing) // the clock restarted

  const x = follow(m.x, target.x, dt, FOLLOW)
  const y = follow(m.y, target.y, dt, FOLLOW)
  const vx = follow(m.vx, (x - m.x) / dt, dt, VELOCITY_SMOOTHING)
  const vy = follow(m.vy, (y - m.y) / dt, dt, VELOCITY_SMOOTHING)
  const speed = Math.hypot(vx, vy)

  const slowFor = speed < MOVING_SPEED ? m.slowFor + dt : 0
  const moving = speed >= MOVING_SPEED || (m.moving && slowFor < STOP_DELAY)

  const heading = Math.abs(vx) > TURN_SPEED ? Math.sign(vx) : m.facing
  const pendingTurn = heading !== m.facing ? m.pendingTurn + dt : 0
  const facing = pendingTurn >= TURN_DELAY ? heading : m.facing
  const change = (2 * dt) / TURN_TIME
  const turn = Math.max(-1, Math.min(1, m.turn + Math.max(-change, Math.min(change, facing - m.turn))))

  const fps = Math.max(MIN_FPS, Math.min(MAX_FPS, speed / STRIDE))
  const phase = moving ? m.phase + fps * dt : m.phase

  const slope = moving && speed > 0 ? (Math.atan2(vy, Math.abs(vx)) * 180) / Math.PI : 0
  const lean = follow(m.lean, Math.max(-MAX_LEAN, Math.min(MAX_LEAN, slope * 0.35)), dt, LEAN_FOLLOW)

  return { x, y, vx, vy, facing, turn, pendingTurn: facing === heading ? 0 : pendingTurn, phase, lean, moving, slowFor }
}

// Which drawing of the run she's on, counting up
export const runFrameIndex = (m) => Math.floor(m.phase) % FRAMES_PER_BOUND

// How to place her, with her feet this far below her place on the line
export function motionTransform(m, feet) {
  const bob = m.moving ? Math.abs(Math.sin((m.phase * Math.PI) / FRAMES_PER_BOUND)) * BOB : 0
  // Never quite edge on, so she doesn't vanish mid-turn
  const width = Math.abs(m.turn) < 0.08 ? 0.08 * (m.facing || 1) : m.turn
  // Flipped, the same rotation would lift her nose rather than lower it
  const rotate = m.lean * Math.sign(width)
  return `translate(${m.x} ${m.y + feet - bob}) rotate(${rotate}) scale(${width} 1)`
}
