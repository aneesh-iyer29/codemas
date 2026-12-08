import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { setTouchAction, setTouchBrake, setTouchButton, setTouchJump, setTouchRun, setTouchStick } from '../../activity/input'
import { ringRef } from '../../activity/prompts'
import { activityDef } from '../../activity/registry'
import { useActivity } from '../../activity/store'
import type { ActivityDef, TouchLayout } from '../../activity/types'
import { useGame } from '../../lib/store'
import { useMenu } from '../Menu'
import './activity.css'

/**
 * The touch layer (FEATURES.md §2.4): on-screen controls for phones and tablets. Hud.tsx mounts it only while the
 * layer is on (`touchLayerOn()`), and it shows while the world is in play with nothing over it (no menu, map, window,
 * cinematic or paused sheet). The layout is the running activity's `def.touch`, or 'walk' with none (and while an
 * activity's module loads, when the walker still walks):
 * - walk: a dynamic stick on the left half (132 px base, 56 px knob, dead zone 0.12), a latching Run button above the
 *   64 px jump button; a drag on the right half looks (the canvas's own gestures); the prompt is a button (Hud.tsx);
 * - stick: the same stick, the right half looks, and the 84 px action button with the progress ring (setRing);
 * - halves: holding the left or the right half steers, both halves brake; the action button pushes;
 * - look and gestures: the canvas has everything (drag, pinch, canvasGestures);
 * - none: a layer that swallows taps, so the canvas does nothing.
 * Every layout adds the def's `touchButtons`. Everything feeds input.ts, so the walker (Player) and `ActivityInput`
 * both read it. The stick moves through refs: a touch move never re-renders React.
 */

/** The stick: base and knob sizes in CSS pixels; the knob travels the base's radius. */
const BASE = 132
const R = BASE / 2
/** Below this deflection the stick reads as centred (the walker's speed starts here: Player maps 0.12–1 to 0–WALK). */
const DEAD = 0.12
/** The base stays this far inside its zone when it jumps to the finger (near an edge it can't sit under it). */
const EDGE = 8
/** Run lets go after this long without stick input past the dead zone. */
const RUN_IDLE_MS = 1500

/**
 * The stick's finger (−1: none), its centre (where the finger landed: a touch never starts deflected, even when the
 * base can't sit under it near the zone's edge), and when it last read past the dead zone (Run's timer). One at a time.
 */
const stick = { id: -1, cx: 0, cy: 0, active: false, lastAt: 0 }

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
/** Taps on the layer never select text, open the long-press menu or zoom the page. */
const noMenu = (e: { preventDefault(): void }) => e.preventDefault()

function Stick() {
  const zone = useRef<HTMLDivElement>(null)
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)

  const release = () => {
    if (stick.id < 0) return
    stick.id = -1
    if (stick.active) stick.lastAt = performance.now()
    stick.active = false
    setTouchStick(0, 0)
    if (base.current) {
      base.current.style.transform = ''
      base.current.removeAttribute('data-held')
    }
    if (knob.current) knob.current.style.transform = ''
  }
  useEffect(() => release, [])

  const move = (x: number, y: number) => {
    const dx = x - stick.cx
    const dy = y - stick.cy
    const d = Math.hypot(dx, dy)
    const k = d > R ? R / d : 1
    if (knob.current) knob.current.style.transform = `translate(${dx * k}px, ${dy * k}px)`
    const m = Math.min(1, d / R)
    if (m < DEAD) {
      if (stick.active) stick.lastAt = performance.now()
      stick.active = false
      setTouchStick(0, 0)
      return
    }
    stick.active = true
    stick.lastAt = performance.now()
    // x right, y forward (screen up)
    setTouchStick((dx / d) * m, (-dy / d) * m)
  }

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    if (stick.id >= 0 || !zone.current || !base.current) return
    try {
      zone.current.setPointerCapture(e.pointerId)
    } catch {
      /* not capturable */
    }
    stick.id = e.pointerId
    stick.cx = e.clientX
    stick.cy = e.clientY
    // the base jumps to the finger, kept whole inside the zone; the knob shows the deflection from where it landed
    const r = zone.current.getBoundingClientRect()
    const bx = clamp(e.clientX, r.left + R + EDGE, r.right - R - EDGE)
    const by = clamp(e.clientY, r.top + R + EDGE, r.bottom - R - EDGE)
    const b = base.current
    b.style.transform = ''
    const rest = b.getBoundingClientRect()
    b.style.transform = `translate(${bx - (rest.left + R)}px, ${by - (rest.top + R)}px)`
    b.setAttribute('data-held', '')
    move(e.clientX, e.clientY)
  }
  const drag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId === stick.id) move(e.clientX, e.clientY)
  }
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId === stick.id) release()
  }

  return (
    <div className="tc-zone tc-stick-zone" ref={zone} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} aria-hidden>
      <div className="tc-stick" ref={base}>
        <div className="tc-knob" ref={knob} />
      </div>
    </div>
  )
}

/** A button held while a finger is on it (captured, so sliding off doesn't drop it); `onChange` hears down and up. */
function HoldButton({ className, label, pressed, onChange, children }: { className: string; label: string; pressed?: boolean; onChange: (down: boolean) => void; children: ReactNode }) {
  const held = useRef(-1)
  // the latest callback, for letting go on unmount
  const change = useRef(onChange)
  useEffect(() => {
    change.current = onChange
  })
  useEffect(
    () => () => {
      if (held.current >= 0) change.current(false)
      held.current = -1
    },
    [],
  )
  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    if (held.current >= 0) return
    held.current = e.pointerId
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* not capturable */
    }
    e.currentTarget.setAttribute('data-held', '')
    onChange(true)
  }
  const up = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== held.current) return
    held.current = -1
    e.currentTarget.removeAttribute('data-held')
    onChange(false)
  }
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`tc-btn ${className}`}
      aria-label={label}
      aria-pressed={pressed}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={noMenu}
    >
      {children}
    </button>
  )
}

/** Run latches: a tap switches the stick's top speed to RUN, until a tap again or 1.5 s without stick input. */
function RunButton() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    setTouchRun(on)
    if (!on) return
    stick.lastAt = performance.now() // the 1.5 s start when it latches
    const id = window.setInterval(() => {
      const now = performance.now()
      if (stick.active) stick.lastAt = now
      else if (now - stick.lastAt > RUN_IDLE_MS) setOn(false)
    }, 200)
    return () => window.clearInterval(id)
  }, [on])
  useEffect(() => () => setTouchRun(false), [])
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`tc-btn tc-run lg lg-thick lg-sheen lg-lens${on ? ' is-on' : ''}`}
      aria-pressed={on}
      onPointerDown={(e) => {
        e.preventDefault()
        setOn((v) => !v)
      }}
      onContextMenu={noMenu}
    >
      Run
    </button>
  )
}

/** The action button (the activity's primary), with the progress ring when the HUD asks for it (`hud.ring`). */
function ActionButton({ ring, label }: { ring: boolean; label: string }) {
  const prev = useRef<HTMLElement | null>(null)
  return (
    <HoldButton className="tc-action lg lg-thick lg-sheen lg-lens" label={label} onChange={setTouchAction}>
      <span className="tc-action-dot" aria-hidden />
      {ring && (
        <span className="tc-ring" ref={(el) => ringRef(el, prev)} aria-hidden>
          <svg viewBox="0 0 100 100">
            <circle className="track" cx="50" cy="50" r="47" pathLength={100} />
            <circle className="arc" cx="50" cy="50" r="47" pathLength={100} />
          </svg>
        </span>
      )}
    </HoldButton>
  )
}

/** The halves layout: each half is held by any number of fingers; one half steers, both brake. */
function Halves() {
  const left = useRef(new Set<number>())
  const right = useRef(new Set<number>())
  const lz = useRef<HTMLDivElement>(null)
  const rz = useRef<HTMLDivElement>(null)
  const apply = () => {
    const l = left.current.size > 0
    const r = right.current.size > 0
    lz.current?.toggleAttribute('data-held', l)
    rz.current?.toggleAttribute('data-held', r)
    setTouchBrake(l && r)
    setTouchStick(l && !r ? -1 : r && !l ? 1 : 0, 0)
  }
  useEffect(() => {
    const l = left.current
    const r = right.current
    return () => {
      l.clear()
      r.clear()
      setTouchBrake(false)
      setTouchStick(0, 0)
    }
  }, [])
  const zone = (side: 'left' | 'right') => {
    const set = side === 'left' ? left : right
    const up = (e: ReactPointerEvent<HTMLDivElement>) => {
      if (set.current.delete(e.pointerId)) apply()
    }
    return {
      className: `tc-zone tc-half ${side}`,
      ref: side === 'left' ? lz : rz,
      onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
        e.preventDefault()
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          /* not capturable */
        }
        set.current.add(e.pointerId)
        apply()
      },
      onPointerUp: up,
      onPointerCancel: up,
      onLostPointerCapture: up,
    }
  }
  return (
    <>
      <div {...zone('left')} aria-hidden />
      <div {...zone('right')} aria-hidden />
    </>
  )
}

/** The def's own buttons: beside the action button, or in its place (44 px tall or more). */
function FeatureButtons({ def, beside }: { def: ActivityDef | undefined; beside: 'action' | 'jump' | null }) {
  const list = def?.touchButtons
  if (!list?.length) return null
  return (
    <div className={`tc-buttons${beside ? ` beside-${beside}` : ''}`}>
      {list.map((b) => {
        const G = b.glyph
        return (
          <HoldButton key={b.id} className={`tc-feature lg lg-thick lg-sheen lg-lens lg-capsule${b.hold ? ' is-hold' : ''}`} label={b.label} onChange={(d) => setTouchButton(b.id, d)}>
            {G ? <G size={20} /> : b.label}
          </HoldButton>
        )
      })}
    </div>
  )
}

/** Mounted by Hud.tsx while the touch layer is on. */
export function TouchControls() {
  const mode = useGame((s) => s.mode)
  const modal = useGame((s) => !!s.modal)
  const worldReady = useGame((s) => s.worldReady)
  const loaderGone = useGame((s) => s.loaderGone)
  const menuOpen = useMenu((s) => s.open)
  const cur = useActivity((s) => s.current)
  const ownSheet = useActivity((s) => !!s.hud.paused)
  const ring = useActivity((s) => !!s.hud.ring)
  const hint = useActivity((s) => s.hud.hint?.text)

  // while an activity's module loads the walker still walks, so the walk layout stays
  const loading = cur?.phase === 'loading'
  const def = cur && !loading ? activityDef(cur.id) : undefined
  const paused = !!cur && !loading && (cur.paused || ownSheet)
  const show = worldReady && loaderGone && mode === 'play' && !modal && !menuOpen && !paused
  if (!show) return null
  const layout: TouchLayout = def ? def.touch : 'walk'
  const action = layout === 'stick' || layout === 'halves'

  // keyed by layout and run, so a new layout or activity starts with nothing held (each part lets go as it unmounts);
  // the walk layout of a loading activity keeps the walker's key, so a held stick isn't dropped while it loads
  const run = def ? (cur?.since ?? 0) : 0
  return (
    <div className="tc-layer" data-layout={layout} key={`${layout}:${run}`} onContextMenu={noMenu}>
      {layout === 'none' && <div className="tc-zone tc-swallow" onPointerDown={noMenu} aria-hidden />}
      {(layout === 'walk' || layout === 'stick') && <Stick />}
      {layout === 'halves' && <Halves />}
      {layout === 'walk' && (
        <>
          <RunButton />
          <HoldButton className="tc-jump lg lg-thick lg-sheen lg-lens" label="Jump" onChange={setTouchJump}>
            Jump
          </HoldButton>
        </>
      )}
      {action && <ActionButton ring={ring} label={hint || 'Action'} />}
      <FeatureButtons def={def} beside={action ? 'action' : layout === 'walk' ? 'jump' : null} />
    </div>
  )
}
