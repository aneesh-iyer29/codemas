/**
 * The `build` activity (gingerbread.md §1 "Building", §2, §3.5; build-gingerbread.md changes 5, 6, 6b and 11), loaded
 * lazily from its def in entry.ts. The player stands at a decorating station; their house sits at 1:12 on its
 * turntable, and the camera looks across it from their side while the table turns.
 * - enter: the station (`station` 1–4, else the nearest), the editor opened for the signed-in player, the turntable's
 *   wall kit taken away (table.ts). Dev builds: `gb=demo:N` puts sample house N on the table.
 * - update: keys (no Ctrl or Meta: Z undo, Shift+Z or Y redo, B bake, R and Shift+R rotate, Delete or Backspace
 *   remove, [ and ] tabs, 1–9 tiles, Enter places at the centre, arrows nudge a selection or else turn and tilt), the
 *   turn from drags with inertia, zoom, the idle spin, and the model's place.
 * - camera: the turntable rig (FOV 40, tilt 8–70°, 0.55–1.8 m). pose: standing at the station, facing the table.
 * - presence: `act { k: 'build', s, o, n: [rev] }`. requestExit: Esc closes a sheet first.
 * - exit: the draft is written at once, and "Draft saved" says so when there were unbaked changes.
 */
import * as THREE from 'three'
import {
  aim,
  kernel,
  prefersReducedMotion,
  type ActivityCtx,
  type ActivityInput,
  type ActivityModule,
  type ExitReason,
} from '../../activity'
import { player } from '../../lib/runtime'
import BuildHud from './BuildHud'
import BuildView from './BuildView'
import { loadHouse, pickTile, redo, removeSelected, rotate, toast, undo } from './buildActions'
import {
  DEG,
  cameraTarget,
  hooks,
  layout,
  mini,
  noteInput,
  placeModel,
  resetView,
  say,
  showChip,
  stationNumber,
  stationWorld,
  useBuildUi,
  view,
} from './buildState'
import { gameEditor } from './editor'
import { BOARD, BOARD_R, CAM, FINE, GRID, K, MODEL_SCALE, UNIT, openingSize, type ShellV1 } from './format'
import { dims, reasonText } from './surfaces'
import { setHasHouse, setTableStation } from './table'
import { DRAFT_SAVED, TABS, statusWord } from './tray'

export type BuildParams = { station?: number | string; gb?: string } | null | undefined

/** Drag look arrives at 0.005 rad per pixel (input.ts LOOK_DRAG); the design turns 0.0065 and tilts 0.004. */
const SPIN_K = CAM.spin / 0.005
const TILT_K = CAM.tiltRate / 0.005
/** A wheel pixel is 0.0015 of log zoom (input.ts); the design's distance curve is 1.0012 per pixel. */
const ZOOM_K = Math.log(1.0012) / 0.0015
/** Arrow keys and A/D, W/S with nothing selected (rad/s). */
const ARROW_SPIN = 1.6
const ARROW_TILT = 0.9
const TILT_MIN = CAM.tilt[0] * DEG
const TILT_MAX = CAM.tilt[1] * DEG
const DIGITS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9']
const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] as const
const NUDGE: Record<(typeof ARROWS)[number], [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const HALF_FOV = Math.tan((CAM.fov * DEG) / 2)
/** Before the dock is measured (the HUD mounts after enter): about its height on a laptop. */
const PAD_GUESS = 340

/** The window's height the dock leaves for the house: its pixels, and a fraction of the window. */
function room(): { h: number; pad: number } {
  const h = Math.max(1, window.innerHeight)
  return { h, pad: Math.min(layout.pad || PAD_GUESS, h * 0.6) }
}

/**
 * The distance that fits the house and its board in the room above the dock, at this tilt (until the player zooms,
 * the camera follows it, so a second storey or a bigger board stays in view).
 */
function fitDist(sh: ShellV1): number {
  const { h, pad } = room()
  const tall = dims(sh).top * MODEL_SCALE
  const wide = (sh.board === 'square' ? BOARD : 2 * BOARD_R) * MODEL_SCALE
  // seen from the tilt: the walls foreshortened, and the board's depth showing
  const seen = tall * Math.cos(view.tilt) + wide * Math.sin(view.tilt)
  const fitV = seen / 2 / (HALF_FOV * ((h - pad) / h) * 0.78)
  const fitH = wide / 2 / (HALF_FOV * (window.innerWidth / h) * 0.8)
  return clamp(Math.max(fitV, fitH), CAM.dist[0], CAM.dist[1])
}

// ---- the module -----------------------------------------------------------------------------------------------------

let running = false
let firstVisit = true
let offEditor: (() => void) | null = null
let lastDetail: string | null | undefined
let midShell: ShellV1 | null = null
let midTarget = 1.6
let pickedSpin = 0
let miniX = NaN
let miniY = NaN
const revBox = [0]
const _target = new THREE.Vector3()
const _eye = new THREE.Vector3()
const _feet = new THREE.Vector3()
const _w = new THREE.Vector3()
const _pitch = new THREE.Quaternion()
const X_AXIS = new THREE.Vector3(1, 0, 0)

function nudge(i: number, du: number, dv: number, fine: boolean) {
  const s = gameEditor().getState()
  const p = s.house.pieces[i]
  if (!p) return
  // a window's hit is its middle (snap takes half its height off)
  const lift = p[0] === K.window ? openingSize(p[0], p[6] ?? 0)[1] / 2 : 0
  const step = fine ? FINE : GRID
  const r = s.move(i, { surface: p[1], u: p[2] * UNIT + du * step, v: p[3] * UNIT + lift + dv * step, t: 1 }, fine)
  s.commitMove()
  if (!r.ok) say(reasonText(r.reason, p[0]))
}

function keys(input: Readonly<ActivityInput>) {
  const s = gameEditor().getState()
  if (s.sheet || s.loading || s.failed) return
  const pr = input.pressed
  const shift = input.boost
  // an edit from the keys is input too: the idle spin waits for it like for a drag
  let used = !!(pr.KeyZ || pr.KeyY || pr.KeyB || pr.KeyR || pr.Delete || pr.Backspace || pr.BracketLeft || pr.BracketRight)
  used ||= input.confirmPressed
  if (pr.KeyZ) (shift ? redo : undo)()
  if (pr.KeyY) redo()
  // nothing to bake while it bakes or once it's baked (the Bake button is off then too)
  if (pr.KeyB && s.status !== 'baking' && s.status !== 'baked') s.setSheet('name')
  if (pr.KeyR) rotate(shift ? -1 : 1)
  if (pr.Delete || pr.Backspace) removeSelected()
  if (pr.BracketLeft || pr.BracketRight) {
    const n = TABS.length
    useBuildUi.setState({ tab: (useBuildUi.getState().tab + (pr.BracketRight ? 1 : -1) + n) % n })
  }
  for (let i = 0; i < DIGITS.length; i++) {
    if (!pr[DIGITS[i]]) continue
    used = true
    pickTile(useBuildUi.getState().tab, i)
  }
  if (input.confirmPressed) hooks.act?.()
  const sel = gameEditor().getState().selected
  if (sel !== null)
    for (const a of ARROWS) {
      if (!pr[a]) continue
      used = true
      nudge(sel, NUDGE[a][0], NUDGE[a][1], shift)
    }
  if (used) noteInput()
}

const buildModule: ActivityModule<BuildParams> = {
  enter(ctx: ActivityCtx<BuildParams>) {
    running = true
    const station = stationNumber(ctx.params?.station, player.pos.x, player.pos.z)
    resetView(station)
    // framed at once, not eased in under the camera's glide
    const sh = gameEditor().getState().house.shell
    const { h, pad } = room()
    view.dist = fitDist(sh)
    view.midY = dims(sh).top / 2
    view.shift = Math.atan((pad / h) * HALF_FOV)
    setTableStation(station)
    placeModel()
    showChip(null)
    miniX = miniY = NaN
    const ed = gameEditor()
    if (firstVisit) {
      // the editor starts with a door picked: the tray opens on the candy, with a gumdrop
      firstVisit = false
      ed.getState().setKind(K.gumdrop, 1)
      useBuildUi.setState({ tab: 3 })
    }
    lastDetail = undefined
    // the station prompts' wording next time (Build or Decorate) comes from this visit's read once it lands, and only
    // for the player it was read for: until then the editor still holds what it had before
    let reader: string | null = null
    const detail = () => {
      const s = ed.getState()
      const uid = kernel.userId()
      if (s.loading) reader = uid
      else if (reader && reader === uid && !s.failed) setHasHouse(uid, !!s.baked)
      const d = statusWord(s.status, s.loading)
      if (d === lastDetail) return
      lastDetail = d
      ctx.setHud({ detail: d })
    }
    offEditor?.()
    offEditor = ed.subscribe(detail)
    detail()
    const demo = import.meta.env.DEV ? /^demo:(\d+)$/.exec(String(ctx.params?.gb ?? '')) : null
    const opened = demo
      ? import('./demo').then((m) => {
          const sample = m.SAMPLES[Number(demo[1]) - 1]
          return sample ? loadHouse(sample.body, station).then(() => undefined) : ed.getState().open(station)
        })
      : ed.getState().open(station)
    opened.catch((e) => console.error('[codemas] gingerbread: opening the table failed', e))
  },

  update(_ctx, dt, input) {
    const s = gameEditor().getState()
    const reduced = prefersReducedMotion()
    const any = input.lookDX || input.lookDY || input.zoom || input.moveX || input.moveY
    if (any) noteInput()
    keys(input)
    // the turn and the tilt: drags (not while one moves a piece or draws a line), and the arrows with nothing selected
    if (view.drag === null || view.drag === 'spin') {
      const d = input.lookDX * SPIN_K
      view.spin += d
      view.tilt = clamp(view.tilt + input.lookDY * TILT_K, TILT_MIN, TILT_MAX)
      if (view.drag === 'spin' && dt > 0) view.spinVel += (d / dt - view.spinVel) * 0.5
    }
    if (s.selected === null && !s.sheet) {
      view.spin += input.moveX * ARROW_SPIN * dt
      view.tilt = clamp(view.tilt - input.moveY * ARROW_TILT * dt, TILT_MIN, TILT_MAX)
    }
    if (input.zoom) {
      view.zoomed = true
      view.dist = clamp(view.dist * Math.exp(-input.zoom * ZOOM_K), CAM.dist[0], CAM.dist[1])
    }
    // a let-go turn keeps going and dies away (not with reduced motion)
    if (view.drag === null) {
      if (reduced) view.spinVel = 0
      else if (view.spinVel) {
        view.spin += view.spinVel * dt
        view.spinVel *= Math.exp(-CAM.inertia * dt)
        if (Math.abs(view.spinVel) < 1e-3) view.spinVel = 0
      }
    }
    // left alone for 20 s with nothing selected, the table eases into a slow turn
    const idle = (performance.now() - view.lastInput) / 1000
    if (!reduced && idle > CAM.idleAfter && s.selected === null && !s.sheet) {
      view.idleSpin = Math.min(CAM.idleSpin, view.idleSpin + dt * 0.04)
      view.spin += view.idleSpin * dt
    } else view.idleSpin = 0
    // the camera looks at the shell's middle, eased when its height changes
    if (s.house.shell !== midShell) {
      midShell = s.house.shell
      midTarget = dims(midShell).top / 2
    }
    const ease = 1 - Math.exp(-6 * dt)
    view.midY += (midTarget - view.midY) * ease
    if (!view.zoomed) view.dist += (fitDist(s.house.shell) - view.dist) * ease
    // the house stands in the room above the dock: the camera looks that much below its middle
    const { h, pad } = room()
    view.shift += (Math.atan((pad / h) * HALF_FOV) - view.shift) * ease
    placeModel()
    if (Math.abs(view.spin - pickedSpin) > 0.003) {
      pickedSpin = view.spin
      hooks.repick?.()
    }
  },

  pose(out) {
    const st = stationWorld(view.station)
    out.pos.set(st.sx, st.floor + 1.6, st.sz)
    out.yaw = st.yaw
    out.pitch = -0.35
    out.pose = 'stand'
    out.lean = 0
    out.crouch = 0
    out.vel.set(0, 0, 0)
    out.prop = null
  },

  camera(out) {
    cameraTarget(_target)
    const st = stationWorld(view.station)
    // the builder's side of the table: from the turntable toward the stand spot
    const dx = st.sx - st.tx
    const dz = st.sz - st.tz
    const k = Math.hypot(dx, dz) || 1
    const c = Math.cos(view.tilt) * view.dist
    _eye.set(_target.x + (dx / k) * c, _target.y + Math.sin(view.tilt) * view.dist, _target.z + (dz / k) * c)
    aim(out, _eye, _target)
    out.quat.multiply(_pitch.setFromAxisAngle(X_AXIS, -view.shift))
    out.fov = CAM.fov
    out.near = 0.03
    return true
  },

  late(camera) {
    const el = mini.el
    if (!el) return
    const s = gameEditor().getState()
    const a = hooks.anchor
    let x = NaN
    let y = NaN
    if (a?.visible && s.tool === 'place' && s.selected !== null && !s.loading) {
      // over the ring's highest point on screen: the edge up or down its surface (a door's top, a board piece's far
      // side), or its centre
      for (let e = -1; e <= 1; e++) {
        _w.set(0, e, 0).applyMatrix4(a.matrixWorld).project(camera)
        if (_w.z >= 1) continue
        const py = Math.round((0.5 - _w.y * 0.5) * window.innerHeight)
        if (Number.isNaN(y) || py < y) {
          y = py
          x = Math.round((_w.x * 0.5 + 0.5) * window.innerWidth)
        }
      }
    }
    if (x === miniX && y === miniY) return
    if (Number.isNaN(x) && Number.isNaN(miniX)) return
    miniX = x
    miniY = y
    if (Number.isNaN(x)) el.style.visibility = 'hidden'
    else {
      el.style.visibility = 'visible'
      el.style.transform = `translate(${x}px, ${y}px)`
    }
  },

  presence(out) {
    const s = gameEditor().getState()
    out.k = 'build'
    out.s = view.station
    out.o = kernel.userId() ?? undefined
    revBox[0] = s.baked?.rev ?? 0
    out.n = revBox
  },

  requestExit() {
    // Esc closes a sheet or popover first
    return !gameEditor().getState().escape()
  },

  exit(reason: ExitReason) {
    if (!running) return
    running = false
    try {
      offEditor?.()
      offEditor = null
      view.drag = null
      showChip(null)
      setTableStation(0)
      const s = gameEditor().getState()
      // a bake under way says how it went when it lands
      const unbaked = s.status === 'draft'
      s.close()
      // after a sign-out the draft stays with the player who made it (written by the autosave)
      if (unbaked && reason !== 'signout') toast(DRAFT_SAVED)
    } catch (e) {
      console.error('[codemas] gingerbread: leaving the table failed', e)
    }
  },

  exitPose() {
    const st = stationWorld(view.station)
    return { pos: _feet.set(st.sx, st.floor, st.sz), yaw: st.yaw, pitch: 0 }
  },

  Hud: BuildHud,
  World: BuildView,
}

export default buildModule
