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
    let raf = 0
    let last = performance.now()
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      g.clearRect(0, 0, w, h)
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

// A painted sunset over a sea of clouds, seen from a snowy village: warm sun on the horizon, a dark forested
// ridge, chalets with lit windows, and pink-lit drifts in front. Drop a photo at public/loading.jpg to use
// that instead.
/** A forested hillside: the top edge follows y(x), fringed with little pine tips. */
function treeline(y: (x: number) => number, x0: number, x1: number, seed: number, h: number) {
  const step = 9
  let d = `M${x0} 700 L${x0} ${y(x0).toFixed(1)}`
  for (let x = x0; x <= x1; x += step) {
    const i = x / step
    const tip = h * (0.5 + 0.5 * Math.abs(Math.sin(i * 1.7 + seed)))
    const yy = y(x)
    d += ` L${(x - step * 0.45).toFixed(1)} ${yy.toFixed(1)} L${x.toFixed(1)} ${(yy - tip).toFixed(1)} L${(x + step * 0.45).toFixed(1)} ${yy.toFixed(1)}`
  }
  return d + ` L${x1} 700 Z`
}

function pine(x: number, y: number, s: number) {
  let d = `M${x - 1.6 * s} ${y} h${3.2 * s} v${-9 * s} h${-3.2 * s}Z`
  for (let i = 0; i < 5; i++) {
    const w = (24 - i * 4.4) * s
    const bot = y - 8 * s - i * 19 * s
    const top = bot - 30 * s
    d += ` M${x} ${top} L${x + w} ${bot} Q${x} ${bot - 5 * s} ${x - w} ${bot}Z`
  }
  return d
}

function Chalet({ x, y, w, h, flip = false, lit = 3 }: { x: number; y: number; w: number; h: number; flip?: boolean; lit?: number }) {
  const roof = h * 0.75
  const sx = flip ? -1 : 1
  return (
    <g transform={`translate(${x} ${y}) scale(${sx} 1)`}>
      <rect x={0} y={-h} width={w} height={h} fill="#5a2c22" />
      <rect x={0} y={-h} width={w} height={h} fill="url(#wallGlow)" />
      {Array.from({ length: lit }, (_, i) => (
        <g key={i}>
          <rect x={w * 0.14 + i * w * 0.28} y={-h * 0.72} width={w * 0.13} height={h * 0.26} fill="#ffb86b" />
          <rect x={w * 0.14 + i * w * 0.28} y={-h * 0.72} width={w * 0.13} height={h * 0.26} fill="none" stroke="#3a1c16" strokeWidth={3} />
        </g>
      ))}
      <path d={`M${-w * 0.12} ${-h + 4} L${w * 0.42} ${-h - roof} L${w * 1.12} ${-h + 4} Z`} fill="#3a2028" />
      <path d={`M${-w * 0.14} ${-h - 2} L${w * 0.42} ${-h - roof - 8} L${w * 1.14} ${-h - 2} L${w * 1.1} ${-h + 10} L${w * 0.42} ${-h - roof + 6} L${-w * 0.1} ${-h + 10} Z`} fill="#f4e6ee" />
      <path d={`M${w * 0.42} ${-h - roof - 8} L${w * 1.14} ${-h - 2} L${w * 1.1} ${-h + 10} L${w * 0.42} ${-h - roof + 6} Z`} fill="#c9b3d0" />
      <rect x={w * 0.7} y={-h - roof * 0.95} width={w * 0.07} height={roof * 0.5} fill="#e8dce6" />
      <rect x={w * 0.69} y={-h - roof * 0.97} width={w * 0.09} height={roof * 0.07} fill="#f8f0f5" />
    </g>
  )
}

function SunsetScene() {
  return (
    <svg className="loading-scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6c78a8" />
          <stop offset="0.22" stopColor="#a58aac" />
          <stop offset="0.4" stopColor="#e7a07e" />
          <stop offset="0.52" stopColor="#ff8a45" />
          <stop offset="0.6" stopColor="#ff6a30" />
        </linearGradient>
        <radialGradient id="sunGlow" gradientUnits="userSpaceOnUse" cx="640" cy="440" r="760">
          <stop offset="0" stopColor="#fff6d0" stopOpacity="1" />
          <stop offset="0.04" stopColor="#ffd36e" stopOpacity="0.95" />
          <stop offset="0.14" stopColor="#ff9a45" stopOpacity="0.6" />
          <stop offset="0.4" stopColor="#ff7a38" stopOpacity="0.22" />
          <stop offset="1" stopColor="#ff6a30" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fog" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6a07a" />
          <stop offset="0.5" stopColor="#e7988c" />
          <stop offset="1" stopColor="#c98c9a" />
        </linearGradient>
        <linearGradient id="snowFront" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2a59a" />
          <stop offset="0.45" stopColor="#f7c0b8" />
          <stop offset="1" stopColor="#efd6e0" />
        </linearGradient>
        <linearGradient id="snowMid" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d9b6c9" />
          <stop offset="0.5" stopColor="#f0c3c4" />
          <stop offset="1" stopColor="#ddbfd3" />
        </linearGradient>
        <linearGradient id="wallGlow" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ff7a3d" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ff7a3d" stopOpacity="0" />
        </linearGradient>
        <filter id="soft" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id="softer" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>

      <rect width="1600" height="900" fill="url(#sky)" />
      {/* wispy clouds */}
      <g filter="url(#soft)" opacity="0.75">
        <ellipse cx="260" cy="150" rx="260" ry="26" fill="#f0a089" />
        <ellipse cx="420" cy="230" rx="200" ry="18" fill="#f4b08e" />
        <ellipse cx="180" cy="330" rx="220" ry="14" fill="#ee9a7a" />
        <ellipse cx="900" cy="345" rx="320" ry="7" fill="#ffd0a0" />
        <ellipse cx="1200" cy="120" rx="160" ry="20" fill="#c98a9e" />
      </g>
      <g filter="url(#soft)">
        <ellipse cx="760" cy="252" rx="92" ry="26" fill="#5c3446" />
        <ellipse cx="800" cy="244" rx="58" ry="20" fill="#7a3b4a" />
        <ellipse cx="740" cy="262" rx="70" ry="10" fill="#e8705a" opacity="0.8" />
      </g>
      <rect width="1600" height="900" fill="url(#sunGlow)" />
      <circle cx="640" cy="440" r="40" fill="#ffe7a8" opacity="0.55" filter="url(#soft)" />
      <circle cx="640" cy="440" r="15" fill="#fffbe8" />
      <ellipse cx="640" cy="440" rx="140" ry="4" fill="#fff0c0" opacity="0.8" filter="url(#soft)" />

      {/* far peaks poking through the sea of clouds */}
      <path d="M760 436 l20 -6 l26 6 Z M940 438 l30 -7 l40 7 Z M1180 436 l24 -8 l18 3 l28 5 Z M1300 438 l60 -9 l50 9 Z" fill="#6b4a63" opacity="0.8" />
      {/* the sea of clouds, brightest under the sun */}
      <path d="M0 452 C200 440 420 446 640 448 C900 450 1200 444 1600 452 L1600 600 L0 600 Z" fill="url(#fog)" />
      <g filter="url(#softer)">
        <ellipse cx="660" cy="462" rx="460" ry="30" fill="#ffc29a" opacity="0.95" />
        <ellipse cx="1100" cy="500" rx="420" ry="44" fill="#f0a294" opacity="0.8" />
        <ellipse cx="1420" cy="470" rx="240" ry="34" fill="#e6a0a2" opacity="0.7" />
        <ellipse cx="860" cy="530" rx="300" ry="30" fill="#f7b4a0" opacity="0.7" />
        <ellipse cx="180" cy="420" rx="180" ry="26" fill="#5a3a52" opacity="0.5" />
      </g>
      <path d="M980 468 C1050 455 1120 452 1200 462 L1060 480 Z" fill="#5a3a50" opacity="0.65" />

      {/* the dark forested ridge falling away to the right */}
      <path d={treeline((x) => 410 + 190 * Math.pow(Math.max(0, x - 150) / 870, 1.6), 0, 1020, 3, 18)} fill="#3b2a3c" />
      <path d={treeline((x) => 470 + 150 * Math.pow(Math.max(0, x - 200) / 760, 1.4), 0, 960, 6, 15)} fill="#2a1e2c" />
      <path d={treeline((x) => 540 + 90 * (x / 900), 260, 900, 9, 12)} fill="#21182a" />

      {/* rolling snow in the middle distance */}
      <path d="M340 650 C520 615 700 625 860 612 C980 604 1080 596 1240 600 C1380 604 1480 618 1600 626 L1600 760 L340 760 Z" fill="url(#snowMid)" />
      <g fill="#1f1d27">
        {[[880, 612, 0.55], [905, 616, 0.45], [1120, 600, 0.45], [1150, 598, 0.6], [1185, 602, 0.5], [1360, 606, 0.6], [1440, 612, 0.55], [1470, 616, 0.5]].map(([x, y, sc]) => (
          <path key={`${x}`} d={pine(x, y, sc)} />
        ))}
      </g>
      <Chalet x={985} y={676} w={110} h={56} lit={2} />

      {/* foreground drifts lit pink by the sun, with cool shadows */}
      <path d="M0 720 C240 650 520 640 760 660 C1000 680 1220 640 1420 650 L1600 660 L1600 900 L0 900 Z" fill="url(#snowFront)" />
      <path d="M0 800 C220 760 380 770 560 800 C700 822 760 850 820 900 L0 900 Z" fill="#c9a8c7" opacity="0.55" />
      <path d="M1100 900 C1180 840 1320 812 1600 800 L1600 900 Z" fill="#b99fc4" opacity="0.5" />
      <path d="M560 690 C640 700 700 740 720 780" stroke="#e48f86" strokeWidth="5" fill="none" opacity="0.5" />

      {/* the big tree and companions */}
      <g fill="#1d1a24">
        <path d={pine(640, 724, 2.7)} />
        <path d={pine(210, 760, 1.25)} />
        <path d={pine(1110, 820, 0.55)} />
        <path d={pine(90, 880, 1.6)} />
      </g>
      {/* a bare larch against the sky */}
      <g stroke="#2a2028" strokeLinecap="round" fill="none">
        <path d="M232 720 L236 200" strokeWidth="5" />
        {Array.from({ length: 14 }, (_, i) => {
          const y = 240 + i * 34
          const len = 30 + i * 6
          return (
            <g key={i} strokeWidth={2.2 - i * 0.08}>
              <path d={`M234 ${y} q${-len * 0.5} ${-10} ${-len} ${-26}`} />
              <path d={`M235 ${y + 14} q${len * 0.5} ${-10} ${len} ${-24}`} />
            </g>
          )
        })}
      </g>

      {/* chalets framing the view */}
      <Chalet x={-40} y={720} w={260} h={170} lit={2} />
      <Chalet x={1640} y={790} w={330} h={260} flip lit={3} />
      <g filter="url(#soft)" opacity="0.5">
        <ellipse cx="1430" cy="380" rx="20" ry="40" fill="#a68aa0" />
        <ellipse cx="1470" cy="320" rx="40" ry="26" fill="#a68aa0" />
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
  const [photo, setPhoto] = useState(false)
  useEffect(() => {
    const img = new Image()
    img.onload = () => setPhoto(true)
    img.src = '/loading.jpg'
  }, [])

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
      <SunsetScene />
      {photo && <div className="loading-photo" style={{ backgroundImage: 'url(/loading.jpg)' }} />}
      <SnowCanvas />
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
