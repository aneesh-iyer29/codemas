// All sound is synthesized with WebAudio: no audio files to load.
// Wind, a soft music box playing "Deck the Halls" (public domain), footsteps in snow, and solve chimes.

let ctx: AudioContext | null = null
let master: GainNode | null = null
let musicGain: GainNode | null = null
let started = false
let muted = false

const NOTE: Record<string, number> = { B3: 59, C4: 60, D4: 62, E4: 64, F4: 65, 'F#4': 66, G4: 67, A4: 69, B4: 71, C5: 72 }
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

const P1: [string, number][] = [['G4', 1.5], ['F4', 0.5], ['E4', 1], ['D4', 1], ['C4', 1], ['D4', 1], ['E4', 1], ['C4', 1], ['D4', 0.5], ['E4', 0.5], ['F4', 0.5], ['D4', 0.5], ['E4', 1.5], ['D4', 0.5], ['C4', 1], ['B3', 1], ['C4', 2]]
const P3: [string, number][] = [['D4', 1.5], ['E4', 0.5], ['F4', 1], ['D4', 1], ['E4', 1.5], ['F4', 0.5], ['G4', 1], ['D4', 1], ['E4', 0.5], ['F#4', 0.5], ['G4', 1], ['A4', 0.5], ['B4', 0.5], ['C5', 1], ['B4', 1], ['A4', 1], ['G4', 2]]
const P4: [string, number][] = [['G4', 1.5], ['F4', 0.5], ['E4', 1], ['D4', 1], ['C4', 1], ['D4', 1], ['E4', 1], ['C4', 1], ['A4', 0.5], ['A4', 0.5], ['A4', 0.5], ['A4', 0.5], ['G4', 1.5], ['F4', 0.5], ['E4', 1], ['D4', 1], ['C4', 2]]
const MELODY = [...P1, ...P1, ...P3, ...P4]

function noiseBuffer(c: AudioContext, seconds: number) {
  const b = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return b
}

function bell(c: AudioContext, out: AudioNode, freq: number, at: number, vol: number, len = 1.6) {
  for (const [mult, v] of [[1, 1], [2, 0.35], [3.01, 0.12]] as const) {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = 'sine'
    o.frequency.value = freq * mult
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(vol * v, at + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, at + len / mult)
    o.connect(g).connect(out)
    o.start(at)
    o.stop(at + len + 0.1)
  }
}

function startMusic(c: AudioContext) {
  const out = musicGain!
  const q = 0.58
  const loopLen = MELODY.reduce((a, [, d]) => a + d, 0) * q + 6
  const playLoop = (start: number) => {
    let t = start
    for (const [n, d] of MELODY) {
      bell(c, out, hz(NOTE[n] + 12), t, 0.05)
      t += d * q
    }
  }
  let next = c.currentTime + 2
  playLoop(next)
  setInterval(() => {
    if (c.currentTime > next + loopLen - 3) {
      next += loopLen
      playLoop(next)
    }
  }, 1000)
}

function startWind(c: AudioContext) {
  const src = c.createBufferSource()
  src.buffer = noiseBuffer(c, 4)
  src.loop = true
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 400
  bp.Q.value = 0.6
  const lfo = c.createOscillator()
  const lfoGain = c.createGain()
  lfo.frequency.value = 0.07
  lfoGain.gain.value = 220
  lfo.connect(lfoGain).connect(bp.frequency)
  const g = c.createGain()
  g.gain.value = 0.045
  src.connect(bp).connect(g).connect(master!)
  src.start()
  lfo.start()
}

/** Master switch: sound is off for everyone while this is false. Flip it to true to bring it back. */
export const SOUND_ENABLED = false

/** Call from a user gesture (click/keypress); browsers block audio before that. */
export function startAudio(isMuted: boolean) {
  muted = isMuted
  if (!SOUND_ENABLED || started) return
  started = true
  ctx = new AudioContext()
  master = ctx.createGain()
  master.gain.value = muted ? 0 : 0.9
  // a simple echo for some space
  const delay = ctx.createDelay()
  delay.delayTime.value = 0.32
  const fb = ctx.createGain()
  fb.gain.value = 0.28
  musicGain = ctx.createGain()
  musicGain.gain.value = 1
  musicGain.connect(master)
  musicGain.connect(delay)
  delay.connect(fb).connect(delay)
  delay.connect(master)
  master.connect(ctx.destination)
  startWind(ctx)
  startMusic(ctx)
}

export function setMuted(m: boolean) {
  muted = m
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.1)
}

export function footstep() {
  if (!ctx || !master || muted) return
  const c = ctx
  const src = c.createBufferSource()
  src.buffer = noiseBuffer(c, 0.12)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 1100 + Math.random() * 500
  const hp = c.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 180
  const g = c.createGain()
  const t = c.currentTime
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(0.16, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.11)
  src.connect(lp).connect(hp).connect(g).connect(master)
  src.start()
}

export function chime(kind: 'solve' | 'discover' | 'wrong') {
  if (!ctx || !musicGain || muted) return
  const t = ctx.currentTime
  if (kind === 'solve') [72, 76, 79, 84, 88].forEach((n, i) => bell(ctx!, musicGain!, hz(n), t + i * 0.09, 0.12, 2.2))
  if (kind === 'discover') [79, 86].forEach((n, i) => bell(ctx!, musicGain!, hz(n), t + i * 0.12, 0.09))
  if (kind === 'wrong') bell(ctx, musicGain, hz(52), t, 0.1, 0.5)
}
