// Tiny synth for the piano keys. No audio files needed: each note is two
// oscillators with a quick attack and a slow fade.

let ctx = null

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

// Browsers keep audio locked until the visitor interacts with the page
// (hovering does not count). Unlock on the first click, tap, or keypress.
if (typeof window !== 'undefined') {
  const unlock = () => ensureContext()
  window.addEventListener('pointerdown', unlock, { once: true })
  window.addEventListener('keydown', unlock, { once: true })
}

export const midiToFreq = (midi) => 440 * 2 ** ((midi - 69) / 12)

// `delay` is in seconds from now, for notes that must land exactly on a beat.
// `muffled` is a dull, quiet thud, for a note nobody caught.
// Returns a way to hush the note early (or nothing, if it never sounded).
export function playNote(freq, { volume = 0.12, duration = 1.4, delay = 0, muffled = false } = {}) {
  // Still locked (no click yet): stay silent instead of queuing a stray sound
  if (!ctx || ctx.state !== 'running') return

  const now = ctx.currentTime + delay
  const master = ctx.createGain()
  master.gain.setValueAtTime(0.0001, now)
  master.gain.exponentialRampToValueAtTime(volume, now + 0.015)
  master.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  if (muffled) {
    const dull = ctx.createBiquadFilter()
    dull.type = 'lowpass'
    dull.frequency.value = 420
    master.connect(dull).connect(ctx.destination)
  } else {
    master.connect(ctx.destination)
  }

  // A triangle wave for body, plus a quieter sine an octave up for shimmer
  const partials = [
    { type: 'triangle', mult: 1, level: 1 },
    { type: 'sine', mult: 2, level: 0.35 },
  ]
  partials.forEach(({ type, mult, level }) => {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq * mult
    g.gain.value = level
    osc.connect(g).connect(master)
    osc.start(now)
    osc.stop(now + duration + 0.05)
  })

  return () => {
    const at = ctx.currentTime
    if (master.gain.cancelAndHoldAtTime) master.gain.cancelAndHoldAtTime(at)
    else master.gain.cancelScheduledValues(at)
    master.gain.setTargetAtTime(0.0001, at, 0.03)
  }
}
