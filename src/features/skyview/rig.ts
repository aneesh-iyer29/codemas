/**
 * The aim-and-zoom rig both skyview activities share (skyview.md §3.1, §3.4): a yaw and pitch held relative to a
 * centre bearing, clamped to a window, and a zoom in log space; targets move with input and the view eases toward
 * them (aim τ 0.07 s, zoom τ 0.12 s). Mouse and touch sensitivity fall with zoom (÷ z^0.9), so the world moves under
 * the reticle at about the same speed at every zoom. Allocation-free.
 */
import * as THREE from 'three'
import type { ActivityInput, CameraOut } from '../../activity'

export const DEG = Math.PI / 180

/** Field of view (degrees) at zoom z: 72° at 1×, so 1× matches walking. */
export const fovForZoom = (z: number) => (2 * Math.atan(Math.tan(36 * DEG) / z)) / DEG

export const wrap = (a: number) => {
  a = (a + Math.PI) % (Math.PI * 2)
  return (a < 0 ? a + Math.PI * 2 : a) - Math.PI
}

export type RigLimits = {
  /** The bearing the window centres on (camera yaw: 0 looks along −Z). */
  centre: number
  /** Half the yaw window, radians. */
  yawLimit: number
  pitchMin: number
  pitchMax: number
  zMin: number
  zMax: number
  aimTau: number
  zoomTau: number
}

export type Rig = {
  lim: RigLimits
  /** Targets: yaw relative to the centre, pitch, log zoom. */
  ty: number
  tp: number
  tz: number
  /** What the camera shows (eased). */
  y: number
  p: number
  z: number
  /** A glide in progress (lookout: zoom to a label), or null. `slop`: look input it has absorbed (radians). */
  glide: { from: [number, number, number]; to: [number, number, number]; t: number; dur: number; slop: number } | null
}

export function makeRig(lim: RigLimits): Rig {
  return { lim, ty: 0, tp: 0, tz: 0, y: 0, p: 0, z: 0, glide: null }
}

/** Points the rig (relative yaw, pitch, zoom) at once, targets and view alike. */
export function setRig(r: Rig, relYaw: number, pitch: number, zoom: number) {
  r.ty = r.y = clampYaw(r, relYaw)
  r.tp = r.p = clampPitch(r, pitch)
  r.tz = r.z = logZoom(r, zoom)
  r.glide = null
}

/** A zoom as the rig's clamped log; a zoom that isn't a positive number (a `zoom=-1` in dev) keeps the current one. */
const logZoom = (r: Rig, zoom: number) => (zoom > 0 && Number.isFinite(zoom) ? clampLogZ(r, Math.log(zoom)) : Number.isFinite(r.tz) ? r.tz : 0)

const clampYaw = (r: Rig, v: number) => Math.min(r.lim.yawLimit, Math.max(-r.lim.yawLimit, v))
const clampPitch = (r: Rig, v: number) => Math.min(r.lim.pitchMax, Math.max(r.lim.pitchMin, v))
const clampLogZ = (r: Rig, v: number) => Math.min(Math.log(r.lim.zMax), Math.max(Math.log(r.lim.zMin), v))

/** The zoom the camera shows now. */
export const rigZoom = (r: Rig) => Math.exp(r.z)
/** The world bearing the camera faces now (camera yaw). */
export const rigYaw = (r: Rig) => wrap(r.lim.centre + r.y)

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/** Starts a glide to (relative yaw, pitch, zoom) over `dur` seconds (cubic in and out). */
export function glideRig(r: Rig, relYaw: number, pitch: number, zoom: number, dur = 0.7) {
  r.glide = { from: [r.y, r.p, r.z], to: [clampYaw(r, relYaw), clampPitch(r, pitch), logZoom(r, zoom)], t: 0, dur, slop: 0 }
}

/** Look input a glide absorbs before the player takes over: a hand resting on the mouse mustn't cancel a click's zoom. */
export const GLIDE_SLOP = 0.5 * DEG

/**
 * One frame of input: look (radians from the framework, scaled down with zoom), held aim keys (rad/s), and zoom (log
 * delta). Touch drags move the scene with the finger. During a glide, look input moves the glide's end until it adds up
 * to 0.5°, then the player takes over where the view is; wheel or pinch zoom takes over at once.
 */
export function steerRig(r: Rig, input: Readonly<ActivityInput>, dt: number, keyAim = 0) {
  const z = Math.exp(r.tz)
  const k = 1 / Math.pow(z, 0.9)
  // the framework's look is the walker's (mouse right turns right); a touch drag drags the world with the finger
  const sign = input.touch ? 1 : -1
  let dy = sign * input.lookDX * k
  let dp = sign * input.lookDY * k
  if (keyAim) {
    const ka = (keyAim * dt) / Math.pow(z, 0.6)
    dy -= input.moveX * ka
    dp += input.moveY * ka
  }
  const g = r.glide
  if (g && (dy !== 0 || dp !== 0 || input.zoom !== 0)) {
    g.slop += Math.abs(dy) + Math.abs(dp)
    if (input.zoom === 0 && g.slop <= GLIDE_SLOP) {
      // a nudge: the glide ends that much further along, and the zoom finishes
      g.to[0] = clampYaw(r, g.to[0] + dy)
      g.to[1] = clampPitch(r, g.to[1] + dp)
      return
    }
    // take over from the glide where the view is
    r.ty = r.y
    r.tp = r.p
    r.tz = r.z
    r.glide = null
  }
  r.ty = clampYaw(r, r.ty + dy)
  r.tp = clampPitch(r, r.tp + dp)
  if (input.zoom) r.tz = clampLogZ(r, r.tz + input.zoom)
}

/** Moves the zoom target by a log step (held zoom buttons), ending any glide. */
export function nudgeZoom(r: Rig, dLog: number) {
  if (!dLog) return
  if (r.glide) {
    r.ty = r.y
    r.tp = r.p
    r.tz = r.z
    r.glide = null
  }
  r.tz = clampLogZ(r, r.tz + dLog)
}

/** Eases the view toward the targets (or along the glide). */
export function easeRig(r: Rig, dt: number) {
  if (r.glide) {
    const g = r.glide
    g.t = Math.min(1, g.t + dt / g.dur)
    const e = easeInOut(g.t)
    r.y = r.ty = g.from[0] + (g.to[0] - g.from[0]) * e
    r.p = r.tp = g.from[1] + (g.to[1] - g.from[1]) * e
    r.z = r.tz = g.from[2] + (g.to[2] - g.from[2]) * e
    if (g.t >= 1) r.glide = null
    return
  }
  const ka = 1 - Math.exp(-dt / r.lim.aimTau)
  const kz = 1 - Math.exp(-dt / r.lim.zoomTau)
  r.y += (r.ty - r.y) * ka
  r.p += (r.tp - r.p) * ka
  r.z += (r.tz - r.z) * kz
}

const _e = new THREE.Euler(0, 0, 0, 'YXZ')
/** Writes the rig's view into a CameraOut from `eye`. */
export function writeCamera(r: Rig, out: CameraOut, eye: THREE.Vector3) {
  out.pos.copy(eye)
  _e.set(r.p, rigYaw(r), 0, 'YXZ')
  out.quat.setFromEuler(_e)
  out.fov = fovForZoom(Math.exp(r.z))
}

/** Eight winds from a camera yaw (0 = north, −Z): 'north-east' and so on. */
const WINDS = ['north', 'north-west', 'west', 'south-west', 'south', 'south-east', 'east', 'north-east']
export function heading(cameraYaw: number): string {
  // camera yaw turns left (counter-clockwise from above) as it grows
  const i = Math.round(wrap(cameraYaw) / (Math.PI / 4))
  return WINDS[(i + 8) % 8]
}

/** Zoom as the HUD shows it: '2.2×', '6×'. */
export function zoomText(z: number): string {
  const r = Math.round(z * 10) / 10
  return `${Number.isInteger(r) ? r.toFixed(0) : r.toFixed(1)}×`
}
