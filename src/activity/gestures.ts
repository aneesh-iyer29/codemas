/**
 * Canvas gestures (FEATURES.md §2.4): Pointer Events on the canvas element only, so presses on HUD DOM never arrive.
 * Under 6 px of movement is a tap; a long press is 400 ms. While an activity runs they also feed `input` (drag look,
 * taps, pinch and wheel zoom), and a canvas click takes the pointer lock back for an activity that wants it.
 */
import * as THREE from 'three'
import { activeId } from './store'
import { addDragLook, addTap, addWheel, addZoom, noteTouch, setMouseButton, touchLayerOn, walkerDragLook } from './input'
import { requestLock, wantsLock } from './driver'
import type { Gesture } from './types'

const listeners = new Set<(g: Gesture) => void>()
let canvas: HTMLCanvasElement | null = null
let camera: THREE.Camera | null = null
const ndc = new THREE.Vector3()

export const canvasGestures: {
  on(cb: (g: Gesture) => void): () => void
  screenRay(x: number, y: number, out: THREE.Ray): THREE.Ray
} = {
  on(cb) {
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
    }
  },
  /** The ray from the camera through a point given in CSS pixels from the canvas's top-left. */
  screenRay(x, y, out) {
    if (!canvas || !camera) {
      out.origin.set(0, 0, 0)
      out.direction.set(0, 0, -1)
      return out
    }
    const w = canvas.clientWidth || 1
    const h = canvas.clientHeight || 1
    out.origin.setFromMatrixPosition(camera.matrixWorld)
    ndc.set((x / w) * 2 - 1, -(y / h) * 2 + 1, 0.5).unproject(camera)
    out.direction.copy(ndc).sub(out.origin).normalize()
    return out
  },
}

const TAP_PX = 6
const LONG_MS = 400

/** One pointer. `multi`: part of a two-finger gesture at some point, so its lift is never a tap or a long press. */
type Pt = { id: number; x0: number; y0: number; x: number; y: number; moved: boolean; long: boolean; lock: boolean; multi: boolean; button: number; type: Gesture['pointerType']; timer: number }
const pts = new Map<number, Pt>()
let pinchD = 0
let pinchCx = 0
let pinchCy = 0
let twoFinger = false

function emit(type: Gesture['type'], e: { altKey: boolean; shiftKey: boolean }, x: number, y: number, dx: number, dy: number, scale: number, pointerType: Gesture['pointerType'], button: number) {
  if (!listeners.size) return
  const g: Gesture = { type, x, y, dx, dy, scale, pointerType, button, alt: e.altKey, shift: e.shiftKey }
  for (const cb of listeners) {
    try {
      cb(g)
    } catch (err) {
      console.error('[codemas] gesture listener failed', err)
    }
  }
}

const local = (e: PointerEvent | WheelEvent) => {
  const r = canvas!.getBoundingClientRect()
  return [e.clientX - r.left, e.clientY - r.top] as const
}
const kind = (e: PointerEvent): Gesture['pointerType'] => (e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse')

function onDown(e: PointerEvent) {
  const type = kind(e)
  if (type === 'touch') noteTouch()
  // a 'lock' activity whose lock was refused (or lost) asks again on the first canvas click; that click only takes the
  // lock back, so it is neither a press of the activity's primary nor a tap
  const lock = type === 'mouse' && e.button === 0 && wantsLock()
  if (lock) requestLock()
  else if (type === 'mouse' && e.button === 0) setMouseButton(true)
  const [x, y] = local(e)
  const p: Pt = { id: e.pointerId, x0: x, y0: y, x, y, moved: false, long: false, lock, multi: false, button: e.button, type, timer: 0 }
  p.timer = window.setTimeout(() => {
    if (!p.moved && !p.lock && !p.multi && pts.get(p.id) === p && !twoFinger) {
      p.long = true
      emit('longpress', e, p.x, p.y, 0, 0, 1, p.type, p.button)
    }
  }, LONG_MS)
  pts.set(e.pointerId, p)
  try {
    canvas?.setPointerCapture(e.pointerId)
  } catch {
    /* not capturable */
  }
  const touches = [...pts.values()].filter((q) => q.type === 'touch')
  if (touches.length >= 2) {
    if (!twoFinger) {
      const [a, b] = touches
      pinchD = Math.hypot(a.x - b.x, a.y - b.y) || 1
      pinchCx = (a.x + b.x) / 2
      pinchCy = (a.y + b.y) / 2
    }
    twoFinger = true
    for (const q of touches) {
      clearTimeout(q.timer)
      q.multi = true
      // a one-finger drag becomes the pinch: it ends here
      if (q.moved) {
        q.moved = false
        emit('dragend', e, q.x, q.y, 0, 0, 1, q.type, q.button)
      }
    }
  }
}

function onMove(e: PointerEvent) {
  const p = pts.get(e.pointerId)
  if (!p) return
  const [x, y] = local(e)
  const dx = x - p.x
  const dy = y - p.y
  p.x = x
  p.y = y
  if (twoFinger) {
    const touches = [...pts.values()].filter((q) => q.type === 'touch')
    if (touches.length < 2) return
    const [a, b] = touches
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1
    const cx = (a.x + b.x) / 2
    const cy = (a.y + b.y) / 2
    const scale = d / pinchD
    emit('pinch', e, cx, cy, cx - pinchCx, cy - pinchCy, scale, 'touch', 0)
    emit('twodrag', e, cx, cy, cx - pinchCx, cy - pinchCy, scale, 'touch', 0)
    if (activeId()) addZoom(Math.log(scale))
    pinchD = d
    pinchCx = cx
    pinchCy = cy
    return
  }
  if (!p.moved && Math.hypot(x - p.x0, y - p.y0) >= TAP_PX) {
    p.moved = true
    clearTimeout(p.timer)
    emit('dragstart', e, p.x0, p.y0, x - p.x0, y - p.y0, 1, p.type, p.button)
    look(p, x - p.x0, y - p.y0)
    return
  }
  if (p.moved) {
    emit('drag', e, x, y, dx, dy, 1, p.type, p.button)
    look(p, dx, dy)
  }
}

/** A drag looks: the running activity's look, or with the touch layer on and no activity the walker's (walk layout). */
function look(p: Pt, dx: number, dy: number) {
  if (document.pointerLockElement) return
  if (activeId()) addDragLook(dx, dy, p.type === 'touch')
  else if (p.type === 'touch' && touchLayerOn()) walkerDragLook(dx, dy)
}

function onUp(e: PointerEvent) {
  const p = pts.get(e.pointerId)
  if (kind(e) === 'mouse' && e.button === 0) setMouseButton(false)
  if (!p) return
  pts.delete(e.pointerId)
  clearTimeout(p.timer)
  if (twoFinger) {
    const left = [...pts.values()].filter((q) => q.type === 'touch')
    if (left.length < 2) {
      twoFinger = false
      // the finger still down may drag on from where it is now, never from where it first landed
      for (const q of left) {
        q.x0 = q.x
        q.y0 = q.y
        q.moved = false
      }
    }
    return
  }
  if (e.type === 'pointercancel') {
    if (p.moved) emit('dragend', e, p.x, p.y, 0, 0, 1, p.type, p.button)
    return
  }
  if (p.moved) emit('dragend', e, p.x, p.y, 0, 0, 1, p.type, p.button)
  else if (!p.long && !p.lock && !p.multi) {
    emit('tap', e, p.x, p.y, 0, 0, 1, p.type, p.button)
    if (activeId() && !document.pointerLockElement && p.button === 0) addTap(p.x, p.y, p.type === 'touch')
  }
}

function onWheel(e: WheelEvent) {
  const [x, y] = local(e)
  const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY
  emit('wheel', e, x, y, 0, dy, Math.exp(-dy * 0.0015), 'mouse', 0)
  if (activeId()) {
    addWheel(dy)
    e.preventDefault()
  }
}

/** @internal World.tsx: binds the canvas and camera. Returns the unbind. */
export function bindCanvas(el: HTMLCanvasElement, cam: THREE.Camera): () => void {
  canvas = el
  camera = cam
  if (touchLayerOn()) el.style.touchAction = 'none'
  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onUp)
  el.addEventListener('wheel', onWheel, { passive: false })
  const upAnywhere = (e: PointerEvent) => {
    if (e.button === 0 && kind(e) === 'mouse') setMouseButton(false)
  }
  window.addEventListener('pointerup', upAnywhere)
  return () => {
    el.removeEventListener('pointerdown', onDown)
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerup', onUp)
    el.removeEventListener('pointercancel', onUp)
    el.removeEventListener('wheel', onWheel)
    window.removeEventListener('pointerup', upAnywhere)
    for (const p of pts.values()) clearTimeout(p.timer)
    pts.clear()
    if (canvas === el) {
      canvas = null
      camera = null
    }
  }
}
