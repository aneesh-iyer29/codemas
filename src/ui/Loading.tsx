import { useEffect, useRef, useState } from 'react'
import { useGame } from '../lib/store'

const WORD = 'CODEMAS'
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const STEPS = ['Packing the snow', 'Planting the forest', 'Stringing the lights', 'Wrapping the presents']
const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Snowfall and a few twinkling stars on a canvas behind the title. */
function SnowCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    let w = 0
    let h = 0
    const dpr = Math.min(2, devicePixelRatio)
    const resize = () => {
      w = c.clientWidth
      h = c.clientHeight
      c.width = w * dpr
      c.height = h * dpr
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    addEventListener('resize', resize)
    const flakes = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2, s: 0.25 + Math.random() * 0.6, p: Math.random() * 6.28 }))
    const stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random() * 0.45, r: 0.4 + Math.random() * 0.9, p: Math.random() * 6.28 }))
    let raf = 0
    let last = performance.now()
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      g.clearRect(0, 0, w, h)
      for (const s of stars) {
        g.globalAlpha = 0.35 + 0.35 * Math.sin(now / 900 + s.p)
        g.fillStyle = '#fff'
        g.beginPath()
        g.arc(s.x * w, s.y * h, s.r, 0, 6.283)
        g.fill()
      }
      for (const f of flakes) {
        if (!reduced) {
          f.y += (f.s * dt * 60) / h * (0.6 + f.r * 0.5)
          f.x += Math.sin(now / 1400 + f.p) * 0.00025
          if (f.y > 1.02) { f.y = -0.02; f.x = Math.random() }
        }
        g.globalAlpha = 0.25 + f.r * 0.22
        g.fillStyle = '#f3f5fc'
        g.beginPath()
        g.arc(f.x * w, f.y * h, f.r, 0, 6.283)
        g.fill()
      }
      g.globalAlpha = 1
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize)
    }
  }, [])
  return <canvas ref={ref} className="loading-snow" aria-hidden />
}

// deterministic ridge line: a few octaves of sines, so the silhouette reads as real mountains
function ridge(base: number, amp: number, seed: number, step = 12) {
  let d = `M0 900 L0 ${base}`
  for (let x = 0; x <= 1440; x += step) {
    const n =
      Math.pow(1 - Math.abs(Math.sin(x * 0.0034 + seed)), 1.7) * 0.7 +
      (1 - Math.abs(Math.sin(x * 0.012 + seed * 2.3))) * 0.22 +
      Math.sin(x * 0.045 + seed * 4.1) * 0.04
    d += ` L${x} ${(base - n * amp).toFixed(1)}`
  }
  return d + ' L1440 900Z'
}

function pine(x: number, y: number, s: number) {
  let d = `M${x - 1.6 * s} ${y} h${3.2 * s} v${-9 * s} h${-3.2 * s}Z`
  for (let i = 0; i < 4; i++) {
    const w = (26 - i * 5.5) * s
    const top = y - (16 + i * 22) * s - 34 * s
    const bot = y - 6 * s - i * 22 * s
    d += ` M${x} ${top} L${x + w} ${bot} Q${x} ${bot - 6 * s} ${x - w} ${bot}Z`
  }
  return d
}

/** Painted ridges in the world's palette, so the loading screen dissolves straight into the scene. */
function Ridges() {
  return (
    <svg className="loading-ridges" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <path fill="#b9b3d9" d={ridge(600, 190, 1.3)} />
      <path fill="#8e8fc6" d={ridge(680, 150, 4.7)} />
      <path fill="#6b6fae" d={ridge(740, 80, 8.1, 10)} />
      <path fill="#dcdcf3" d="M0 790 C260 752 470 782 720 768 C1000 752 1220 784 1440 760 L1440 900 L0 900Z" />
      <g fill="#1e3b3b">
        {[
          [120, 800, 1.05], [176, 796, 1.35], [228, 802, 0.9], [262, 798, 0.7],
          [1160, 790, 0.8], [1212, 794, 1.3], [1268, 790, 1.0], [1318, 796, 1.5], [1372, 792, 0.85],
        ].map(([x, y, sc]) => (
          <path key={x} d={pine(x, y, sc)} />
        ))}
      </g>
    </svg>
  )
}

/**
 * The title arrives as a cipher and decodes itself, one letter at a time. The last letter waits for the
 * world to be ready, so the reveal finishes exactly when there is something to show.
 */
export function Loading() {
  // ?holdload in dev keeps this screen up for design review
  const hold = import.meta.env.DEV && location.search.includes('holdload')
  const ready = useGame((s) => s.worldReady) && !hold
  const [locked, setLocked] = useState(reduced ? WORD.length : 0)
  const [noise, setNoise] = useState(() => WORD.split(''))
  const [step, setStep] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (reduced) return
    const id = setInterval(() => setNoise(WORD.split('').map(() => ALPHA[Math.floor(Math.random() * 26)])), 55)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    if (locked >= WORD.length) return
    if (locked === WORD.length - 1 && !ready) return
    const id = setTimeout(() => setLocked((n) => n + 1), locked === 0 ? 380 : 170)
    return () => clearTimeout(id)
  }, [locked, ready])
  useEffect(() => {
    const id = setInterval(() => setStep((s) => (s + 1) % STEPS.length), 900)
    return () => clearInterval(id)
  }, [])
  const done = locked >= WORD.length && ready
  useEffect(() => {
    if (!done) return
    const id = setTimeout(() => setLeaving(true), 520)
    return () => clearTimeout(id)
  }, [done])

  if (gone) return null
  return (
    <div className={`loading ${leaving ? 'leaving' : ''}`} onTransitionEnd={(e) => leaving && e.target === e.currentTarget && setGone(true)} role="status" aria-live="polite">
      <div className="loading-sky" />
      <SnowCanvas />
      <Ridges />
      <div className="loading-center">
        <h1 className="decode" aria-label="Codemas">
          {WORD.split('').map((ch, i) => (
            // the hidden final letter sizes the cell, so nothing shifts as letters lock in
            <span key={i} className={`cell ${i < locked ? 'on' : ''}`} aria-hidden>
              <span className="final">{ch}</span>
              {i >= locked && <span className="noise">{noise[i]}</span>}
            </span>
          ))}
        </h1>
        <p className="loading-step">{done ? 'Ready' : `${STEPS[step]}…`}</p>
      </div>
    </div>
  )
}
