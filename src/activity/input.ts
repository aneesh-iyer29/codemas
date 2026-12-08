/**
 * The one input surface (FEATURES.md §2.4). Keys, the mouse and touch feed raw state here from DOM events; the driver
 * folds it into the shared `input` object once per frame, at the top of Player's tick (also while walking).
 * No Ctrl or Meta bindings anywhere: crouch is C, cycle is V.
 */
import { keys, player } from '../lib/runtime'
import { useGame } from '../lib/store'
import { activeId } from './store'
import { featureOn } from '../features/flags'
import type { ActivityDef, ActivityInput } from './types'

/** The shared input object: rebuilt each frame, never reallocated. */
export const input: Readonly<ActivityInput> = {
  moveX: 0,
  moveY: 0,
  lookDX: 0,
  lookDY: 0,
  zoom: 0,
  primary: false,
  primaryPressed: false,
  secondary: false,
  secondaryPressed: false,
  boost: false,
  brake: false,
  crouch: false,
  cyclePressed: false,
  confirmPressed: false,
  buttons: {},
  pressed: {},
  tap: null,
  touch: false,
  pointerLocked: false,
}
const out = input as ActivityInput

/** Radians per pixel: a locked mouse, and a drag on the canvas (free mouse or touch). */
export const LOOK_LOCKED = 0.0022
export const LOOK_DRAG = 0.005
/** Radians per second of arrow-key look, for activities that have no use for moving (touch layout 'look'). */
const ARROW_LOOK = 1.6
/** Log-zoom per second of +/−, and per wheel pixel. */
const KEY_ZOOM = 1.2
const WHEEL_ZOOM = 0.0015

// ---- raw state, written by DOM events ------------------------------------------------------------------------
/** Keys that went down since the last frame (so a tap between two frames still counts once). */
const edges = new Set<string>()
let lockedDX = 0
let lockedDY = 0
let dragDX = 0
let dragDY = 0
let zoomAcc = 0
let pendingTap: { x: number; y: number } | null = null
const tapBox = { x: 0, y: 0 }
let lastTouch = false
let mouseHeld = false
let mouseEdge = false
/** Touch controls (TouchControls.tsx, F2) write these. */
const touch = { stickX: 0, stickY: 0, run: false, brake: false, jump: false, jumpEdge: false, action: false, actionEdge: false, secondary: false, secondaryEdge: false }
const touchButtons: Record<string, boolean> = {}
const touchButtonEdges = new Set<string>()

/** A partial override from scripts (bots, tests, `__codemas.activity.input`). */
let script: Partial<ActivityInput> | null = null
const ONE_FRAME = ['lookDX', 'lookDY', 'zoom', 'primaryPressed', 'secondaryPressed', 'cyclePressed', 'confirmPressed', 'pressed', 'tap'] as const
const prev = { primary: false, secondary: false }

/**
 * Overrides parts of the input from a script. Held fields (moveX/Y, primary, boost, touch, pointerLocked…) stay until
 * the next patch changes them or `scriptInput(null)` clears the script; per-frame fields (lookDX/DY, zoom, the
 * *Pressed edges, pressed, tap) last one frame. With no activity it drives the walker: moveX/Y, primary = jump,
 * boost = run; `touch: true` routes moveX/Y through the touch stick mapping. `pointerLocked: true` makes real canvas
 * mouse buttons count as locked (headless browsers may refuse the lock).
 */
export function scriptInput(patch: Partial<ActivityInput> | null): void {
  if (!patch) {
    script = null
    return
  }
  script = { ...script, ...patch }
  if (patch.buttons) script.buttons = { ...patch.buttons }
}

/**
 * Whether the touch layer is on: the `touch` feature is switched on, and a coarse pointer (a phone or a tablet), or
 * in dev builds `?touch=1|0` to force it. Production keeps `touch` out of VITE_FEATURES until a real phone is checked.
 * Read once and fixed for the page's life, like the quality tier, so the `data-touch-layer` layout, the HUD, the
 * canvas gestures and pointer lock always agree (a device that changes pointer mid-session keeps its first answer).
 */
let touchLayer: boolean | null = null
export function touchLayerOn(): boolean {
  if (touchLayer === null) {
    let forced: boolean | null = null
    if (import.meta.env?.DEV && typeof location !== 'undefined') {
      const t = new URLSearchParams(location.search).get('touch')
      if (t === '1' || t === '0') forced = t === '1'
    }
    touchLayer = featureOn('touch') && (forced ?? (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches))
  }
  return touchLayer
}

// ---- DOM feeds ----------------------------------------------------------------------------------------------
/** App.tsx's keydown, for keys that reach the game (not a focused text field, not an open menu or window). */
export function keyDown(code: string, repeat: boolean) {
  keys.add(code)
  if (!repeat) edges.add(code)
  lastTouch = false
}
export function keyUp(code: string) {
  keys.delete(code)
}
export function clearKeys() {
  keys.clear()
  edges.clear()
  mouseHeld = false
}
/** Locked mouse movement while an activity is active (otherwise it turns the walker directly). */
export function addLockedLook(dx: number, dy: number) {
  lockedDX += dx
  lockedDY += dy
  lastTouch = false
}
/** A drag on the canvas with a free pointer, in pixels. */
export function addDragLook(dx: number, dy: number, isTouch: boolean) {
  dragDX += dx
  dragDY += dy
  lastTouch = isTouch
}
export function addZoom(logDelta: number) {
  zoomAcc += logDelta
}
export function addWheel(deltaY: number) {
  zoomAcc -= deltaY * WHEEL_ZOOM
}
export function addTap(x: number, y: number, isTouch: boolean) {
  tapBox.x = x
  tapBox.y = y
  pendingTap = tapBox
  lastTouch = isTouch
}
export function setMouseButton(down: boolean) {
  if (down && !mouseHeld) mouseEdge = true
  mouseHeld = down
  lastTouch = false
}
export function noteTouch() {
  lastTouch = true
}
/** For TouchControls (F2): the stick (−1..1, y forward), Run, jump, the action and secondary buttons, feature buttons. */
export function setTouchStick(x: number, y: number) {
  touch.stickX = x
  touch.stickY = y
  lastTouch = true
}
export function setTouchRun(on: boolean) {
  touch.run = on
}
/** The halves layout: both halves held. */
export function setTouchBrake(on: boolean) {
  touch.brake = on
  if (on) lastTouch = true
}
export function setTouchJump(down: boolean) {
  if (down && !touch.jump) touch.jumpEdge = true
  touch.jump = down
  lastTouch = true
}
export function setTouchAction(down: boolean) {
  if (down && !touch.action) touch.actionEdge = true
  touch.action = down
  lastTouch = true
}
export function setTouchSecondary(down: boolean) {
  if (down && !touch.secondary) touch.secondaryEdge = true
  touch.secondary = down
  lastTouch = true
}
export function setTouchButton(id: string, down: boolean) {
  if (down && !touchButtons[id]) touchButtonEdges.add(id)
  touchButtons[id] = down
  lastTouch = true
}

/** Whether the real pointer is locked to the page. */
export function pointerIsLocked(): boolean {
  return typeof document !== 'undefined' && !!document.pointerLockElement
}

// ---- the walker ----------------------------------------------------------------------------------------------
/** This frame's jump press (touch button or Space), kept after buildInput clears the edges: a tap shorter than a frame still jumps. */
let jumpTap = false

/** Jump for the walker: Space, the touch jump button (held, or tapped since the last frame) or a scripted primary. Never the mouse. */
export function walkJump(): boolean {
  return keys.has('Space') || touch.jump || jumpTap || !!script?.primary
}

// ---- once per frame ------------------------------------------------------------------------------------------
const has = (c: string) => keys.has(c)

/**
 * Folds the raw state into `input` for this frame and clears the edges. `def` is the active activity's (null while
 * walking); `silent` empties everything (a menu, map or window has the keyboard under a 'continue' policy).
 */
export function buildInput(def: ActivityDef | null, dt: number, silent: boolean) {
  const arrowsLook = !!def && def.touch === 'look'
  const realLocked = pointerIsLocked()
  const s = script

  for (const k in out.buttons) out.buttons[k] = false
  for (const k in out.pressed) out.pressed[k] = false

  if (silent) {
    out.moveX = out.moveY = out.lookDX = out.lookDY = out.zoom = 0
    out.primary = out.primaryPressed = out.secondary = out.secondaryPressed = false
    out.boost = out.brake = out.crouch = out.cyclePressed = out.confirmPressed = false
    out.tap = null
    out.touch = lastTouch
    out.pointerLocked = realLocked
  } else {
    let mx = 0
    let my = 0
    if (has('KeyD') || (!arrowsLook && has('ArrowRight'))) mx += 1
    if (has('KeyA') || (!arrowsLook && has('ArrowLeft'))) mx -= 1
    if (has('KeyW') || (!arrowsLook && has('ArrowUp'))) my += 1
    if (has('KeyS') || (!arrowsLook && has('ArrowDown'))) my -= 1
    if (touch.stickX || touch.stickY) {
      mx = touch.stickX
      my = touch.stickY
    }
    let lx = lockedDX * LOOK_LOCKED + dragDX * LOOK_DRAG
    let ly = lockedDY * LOOK_LOCKED + dragDY * LOOK_DRAG
    if (arrowsLook) {
      lx += ((has('ArrowRight') ? 1 : 0) - (has('ArrowLeft') ? 1 : 0)) * ARROW_LOOK * dt
      ly += ((has('ArrowDown') ? 1 : 0) - (has('ArrowUp') ? 1 : 0)) * ARROW_LOOK * dt
    }
    let zoom = zoomAcc
    if (has('Equal') || has('NumpadAdd')) zoom += KEY_ZOOM * dt
    if (has('Minus') || has('NumpadSubtract')) zoom -= KEY_ZOOM * dt

    const scriptLocked = !!s?.pointerLocked
    const mouseCounts = realLocked || scriptLocked
    out.moveX = s?.moveX ?? mx
    out.moveY = s?.moveY ?? my
    out.lookDX = lx + (s?.lookDX ?? 0)
    out.lookDY = ly + (s?.lookDY ?? 0)
    out.zoom = zoom + (s?.zoom ?? 0)
    out.primary = has('Space') || touch.action || (mouseCounts && mouseHeld) || !!s?.primary
    out.primaryPressed = (out.primary && !prev.primary) || edges.has('Space') || touch.actionEdge || (mouseCounts && mouseEdge) || !!s?.primaryPressed
    out.secondary = has('KeyE') || touch.secondary || !!s?.secondary
    out.secondaryPressed = (out.secondary && !prev.secondary) || edges.has('KeyE') || touch.secondaryEdge || !!s?.secondaryPressed
    out.boost = has('ShiftLeft') || has('ShiftRight') || touch.run || !!s?.boost
    out.brake = has('KeyS') || (!arrowsLook && has('ArrowDown')) || touch.brake || !!s?.brake
    out.crouch = has('KeyC') || !!s?.crouch
    out.cyclePressed = edges.has('KeyV') || !!s?.cyclePressed
    out.confirmPressed = edges.has('Enter') || edges.has('NumpadEnter') || !!s?.confirmPressed
    if (def?.keys) {
      for (const code of def.keys) {
        out.buttons[code] = has(code)
        out.pressed[code] = edges.has(code)
      }
    }
    if (def?.touchButtons) {
      for (const b of def.touchButtons) {
        out.buttons[b.id] = !!touchButtons[b.id]
        out.pressed[b.id] = touchButtonEdges.has(b.id)
      }
    }
    if (s?.buttons) for (const k in s.buttons) out.buttons[k] = s.buttons[k]
    if (s?.pressed) for (const k in s.pressed) out.pressed[k] = s.pressed[k]
    out.tap = s?.tap ?? (realLocked ? null : pendingTap)
    out.touch = s?.touch ?? lastTouch
    out.pointerLocked = realLocked || scriptLocked
  }

  prev.primary = out.primary
  prev.secondary = out.secondary
  if (s) {
    for (const k of ONE_FRAME) if (k in s) delete s[k]
    let left = false
    for (const k in s) {
      if (k) left = true
      break
    }
    if (!left) script = null
  }
  jumpTap = touch.jumpEdge || edges.has('Space')
  edges.clear()
  touchButtonEdges.clear()
  touch.jumpEdge = touch.actionEdge = touch.secondaryEdge = false
  lockedDX = lockedDY = dragDX = dragDY = zoomAcc = 0
  pendingTap = null
  mouseEdge = false
}

/** Walker look from a touch drag on the canvas (the walk layout's right half), when no activity runs. */
export function walkerDragLook(dx: number, dy: number) {
  const g = useGame.getState()
  if (g.mode !== 'play' || g.modal) return
  player.yaw -= dx * LOOK_DRAG
  player.pitch = Math.min(1.45, Math.max(-1.45, player.pitch - dy * LOOK_DRAG))
  lastTouch = true
}

/** Walker look from a locked mouse, when no activity has the mouse (today's behaviour, applied at once). */
export function walkerLook(dx: number, dy: number) {
  if (useGame.getState().mode !== 'play') return
  player.yaw -= dx * LOOK_LOCKED
  player.pitch = Math.min(1.45, Math.max(-1.45, player.pitch - dy * LOOK_LOCKED))
  lastTouch = false
}

/** @internal World.tsx: locked mouse movement turns the walker, or feeds the running activity's look. */
export function bindMouseLook(canvas: HTMLCanvasElement): () => void {
  const onMove = (e: MouseEvent) => {
    if (document.pointerLockElement !== canvas) return
    if (activeId()) addLockedLook(e.movementX, e.movementY)
    else walkerLook(e.movementX, e.movementY)
  }
  document.addEventListener('mousemove', onMove)
  return () => document.removeEventListener('mousemove', onMove)
}

/** Dev: the raw script, for `__codemas.activity.input()` with no argument. */
export function scriptState(): Partial<ActivityInput> | null {
  return script
}
