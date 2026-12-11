/**
 * Build mode's shared state, for the module (build.ts), the 3D view (BuildView.tsx) and the HUD (BuildHud.tsx):
 * - `view`: the turntable's turn, the camera's tilt and distance, and what a drag is doing;
 * - `model`: the 1:12 house's group on the station's turntable (house space inside it), and picking against it;
 * - `useBuildUi`: the HUD's own state (the tray tab, the reason chip, the live region).
 * No React and no editor here, so each part imports it without a cycle.
 */
import * as THREE from 'three'
import { create } from 'zustand'
import { canvasGestures } from '../../activity'
import { groundHeight } from '../../world/shape'
import { BOARD_T, CAM, HOUSE_Z, MODEL_SCALE, type HouseBody } from './format'
import { POI_X, POI_YAW, POI_Z, STAND_X, STAND_YAW, STATIONS, TURNTABLE_TOP, poiToWorld } from './plots'
import { hitPiece, hitSurface, type SurfaceHit } from './surfaces'

export const DEG = Math.PI / 180
const POI_Y = groundHeight(POI_X, POI_Z)

/** Station n (1–4), or the nearest one to (x, z) when n isn't one. */
export function stationNumber(n: unknown, x: number, z: number): number {
  const i = Math.round(Number(n))
  if (i >= 1 && i <= STATIONS.length) return i
  let best = 1
  let bestD = Infinity
  STATIONS.forEach((s, j) => {
    const [wx, wz] = poiToWorld(s.x, s.z)
    const d = (wx - x) ** 2 + (wz - z) ** 2
    if (d < bestD) [best, bestD] = [j + 1, d]
  })
  return best
}

/** A station in world metres: its turntable's centre and top, the stand spot and its floor, the builder's yaw. */
export interface StationWorld {
  tx: number
  tz: number
  top: number
  sx: number
  sz: number
  floor: number
  yaw: number
}
const WORLD: StationWorld[] = STATIONS.map((s) => {
  const [tx, tz] = poiToWorld(s.x, s.z)
  const [sx, sz] = poiToWorld(STAND_X, s.z)
  return { tx, tz, top: POI_Y + TURNTABLE_TOP, sx, sz, floor: POI_Y, yaw: POI_YAW + STAND_YAW }
})
/** Station n (1–4) in world metres (the same object every call). */
export const stationWorld = (n: number): StationWorld => WORLD[Math.max(0, Math.min(WORLD.length - 1, n - 1))]

/** What a drag on the canvas is doing. 'dropped': the table reopened under it, so the rest of it does nothing. */
export type DragMode = null | 'spin' | 'move' | 'line' | 'dropped'

export const view = {
  station: 1,
  /** The turntable's turn (radians) and its spin after a drag lets go (rad/s). */
  spin: 0,
  spinVel: 0,
  tilt: CAM.tilt0 * DEG,
  dist: CAM.dist0 as number,
  /** The camera's target height in house metres, eased toward the shell's mid-height. */
  midY: 1.6,
  drag: null as DragMode,
  /** performance.now() of the last input: the idle spin starts 20 s after it. */
  lastInput: 0,
  idleSpin: 0,
  /** The player zoomed: the distance stops following the house's size. */
  zoomed: false,
  /** How far (radians) the camera looks below the house's middle, so the house stands above the dock. */
  shift: 0,
}

/** The HUD's layout as the camera needs it: CSS pixels from the dock's top edge to the bottom of the window. */
export const layout = { pad: 0 }

export function resetView(station: number) {
  view.station = station
  view.spin = 0
  view.spinVel = 0
  view.tilt = CAM.tilt0 * DEG
  view.dist = CAM.dist0
  view.drag = null
  view.lastInput = performance.now()
  view.idleSpin = 0
  view.zoomed = false
  view.shift = 0
}

export const noteInput = () => {
  view.lastInput = performance.now()
}

/** The house at 1:12 on the turntable: house space inside, its matrix written by `placeModel`. */
export const model = new THREE.Group()
model.name = 'gingerbread-build'
model.matrixAutoUpdate = false

const _p = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3(MODEL_SCALE, MODEL_SCALE, MODEL_SCALE)
const UP = new THREE.Vector3(0, 1, 0)

/** Puts the model on its station's turntable at the current turn. Its front faces the builder at turn 0. */
export function placeModel() {
  const st = stationWorld(view.station)
  // the model's origin is its board's top: the board rests on the turntable's disc, not level with its top (they'd
  // z-fight); picking and the camera's target follow the model's matrix
  _p.set(st.tx, st.top + BOARD_T * MODEL_SCALE, st.tz)
  _q.setFromAxisAngle(UP, POI_YAW + Math.PI / 2 + view.spin)
  model.matrix.compose(_p, _q, _s)
  model.updateMatrixWorld(true)
}

/** The camera's target in world metres: the house's middle at `view.midY`. */
export function cameraTarget(out: THREE.Vector3): THREE.Vector3 {
  return out.set(0, view.midY, HOUSE_Z).applyMatrix4(model.matrix)
}

// ---- picking --------------------------------------------------------------------------------------------------------

const _ray = new THREE.Ray()
const _inv = new THREE.Matrix4()
const _ro = new THREE.Vector3()
const _rd = new THREE.Vector3()

/** The last pick: the piece under the pointer (−1 for none), else whether a surface is, and where. */
export const picked = { piece: -1, surface: false, hit: { surface: 0, u: 0, v: 0, t: 0 } as SurfaceHit }

function houseRay(x: number, y: number) {
  canvasGestures.screenRay(x, y, _ray)
  _inv.copy(model.matrixWorld).invert()
  _ro.copy(_ray.origin).applyMatrix4(_inv)
  _rd.copy(_ray.direction).transformDirection(_inv)
}

/** What the pointer at (x, y) (CSS pixels from the canvas's top-left) is over: the nearest t wins, pieces win ties. */
export function pick(h: HouseBody, x: number, y: number): typeof picked {
  houseRay(x, y)
  const ph = hitPiece(h, _ro, _rd)
  const on = hitSurface(h.shell, _ro, _rd, picked.hit)
  picked.piece = ph && (!on || ph.t <= picked.hit.t + 1e-6) ? ph.index : -1
  picked.surface = on && picked.piece < 0
  return picked
}

/** The surface under the pointer, pieces ignored (a move, a line): written to `out`. */
export function pickSurface(h: HouseBody, x: number, y: number, out: SurfaceHit): boolean {
  houseRay(x, y)
  return hitSurface(h.shell, _ro, _rd, out)
}

// ---- the HUD's own state --------------------------------------------------------------------------------------------

export interface BuildUi {
  /** The tray tab (TABS index). */
  tab: number
  /** The reason chip by the pointer, or null. */
  chip: { text: string; x: number; y: number; n: number } | null
  /** The live region's text; `n` changes so the same words are read again. */
  live: { text: string; n: number }
  /** The last input was touch: the HUD says Tap rather than Click. */
  touch: boolean
}

export const useBuildUi = create<BuildUi>(() => ({ tab: 3, chip: null, live: { text: '', n: 0 }, touch: false }))

let liveN = 0
/** Says `text` in the live region. */
export function say(text: string) {
  useBuildUi.setState({ live: { text, n: ++liveN } })
}

let chipN = 0
let chipTimer = 0
/** Shows the reason chip at (x, y), for `ms` (0: until the next call), or hides it. Said in the live region too. */
export function showChip(text: string | null, x = 0, y = 0, ms = 0) {
  clearTimeout(chipTimer)
  const cur = useBuildUi.getState().chip
  if (!text) {
    if (cur) useBuildUi.setState({ chip: null })
    return
  }
  if (!cur || cur.text !== text) say(text)
  if (!cur || cur.text !== text || cur.x !== x || cur.y !== y) useBuildUi.setState({ chip: { text, x, y, n: ++chipN } })
  if (ms) chipTimer = window.setTimeout(() => useBuildUi.setState({ chip: null }), ms)
}

/** The mini bar's element, placed over the selected piece every frame by the module's late(). */
export const mini: { el: HTMLElement | null } = { el: null }

/** What the 3D view lends the module while it is mounted. */
export const hooks: {
  /** Picks again under a pointer that stayed put while the table turned. */
  repick: (() => void) | null
  /** A tap at (x, y), by default the canvas's centre (Enter): place, select or erase there. */
  act: ((x?: number, y?: number) => void) | null
  /** The selection ring: the mini bar stands over it while it shows. */
  anchor: THREE.Object3D | null
} = { repick: null, act: null, anchor: null }
