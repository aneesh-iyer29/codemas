/**
 * The environment stack (FEATURES.md §2.10): activities push patches over the world's look (fog, sky, lights, snow,
 * stars, detail ranges, the colour grade, forest detail) and pop them when they end. The latest push wins per field.
 * Numbers and colours blend over `blendSec`; `hideWorld`, `stars` and `forestLod` switch at once.
 *
 * Nothing here runs a frame of its own: CameraDirector calls EnvDriver's `envStep(dt)` first in its frame, which
 * resolves the stack into `envNow` and writes the lights, the overworld group, the stars and the grade only when they
 * change; CameraDirector itself is the one writer of `scene.fog` and `scene.background`. With an empty stack every
 * value is the world's own, exactly.
 */
import * as THREE from 'three'

export interface EnvPatch {
  /**
   * The 'overworld' group goes invisible (colliders stay), at once: `pushEnv` hides it before it returns, so
   * `pushEnv(…, { hideWorld: true }); await warmPrograms()` may run back to back inside your fade. The map still shows
   * the overworld while it is open.
   */
  hideWorld?: boolean
  /**
   * 0..1. At 1: hemisphere light ×0.25, sun ×0.12 tinted #a8b8ff, environment ×0.3, fog and background #1a2142, fog
   * density ×0.8. The Sky dome isn't touched (night activities draw their own).
   */
  night?: number
  /** Base fog colour, fog density and background; CameraDirector still applies its mode factors to the density. */
  fogColor?: string
  fogDensity?: number
  background?: string
  /** Multiplies the snowfall (0 stops it). */
  snow?: number
  /** The evening stars in Sky.tsx. */
  stars?: boolean
  /** Multiplies `Detail` ranges (places/kit.tsx), capped at 4. */
  lodScale?: number
  /** Multiply the hemisphere light, the sun and the environment map. */
  hemi?: number
  sun?: number
  envMap?: number
  /**
   * The colour grade: saturation 1 = today's look, 0 = grey, up to 1.5 past today; keepRed 0..1 keeps reds saturated.
   * (hue, warmth and contrast are P1: accepted, not applied yet.) null = neutral.
   */
  grade?: { saturation?: number; keepRed?: number; hue?: number; warmth?: number; contrast?: number } | null
  /** Pine and boulder detail distances (m) and the shadow-focus radius kept at full detail; null = the defaults. */
  forestLod?: { near?: number; mid?: number; shadowReach?: number } | null
  /** P1: 0..1 dithers the tree's camera-facing half. Accepted, not applied yet. */
  treeFade?: number
}

/** The world's own values, from EnvDriver (the scene's fog and lights as World.tsx made them). */
export interface EnvBase {
  fogColor: string
  fogDensity: number
  background: string
}

// numeric channels, blended
const NIGHT = 0, FOGD = 1, FOGC = 2, BG = 5, SNOW = 8, LOD = 9, HEMI = 10, SUN = 11, ENVM = 12, SAT = 13, RED = 14, FADE = 15
const CH = 16

const NIGHT_FOG = new THREE.Color('#1a2142')
const _c = new THREE.Color()

let base: EnvBase = { fogColor: '#a9b0e0', fogDensity: 0.00085, background: '#a9b0e0' }
/** @internal The world's own fog colour and background as colours, for the map (it shows the plain overworld). */
export const envBase = { fogColor: new THREE.Color(base.fogColor), background: new THREE.Color(base.background) }
const stack: { owner: string; patch: EnvPatch }[] = []
let onSwitch: (() => void) | null = null
const from = new Float64Array(CH)
const target = new Float64Array(CH)
const cur = new Float64Array(CH)
let blendT = 1
let blendLen = 0
let dirty = true

/**
 * The resolved environment: what envStep last wrote, for the readers (Snow, Sky, kit's Detail, Forest, CameraDirector).
 * Fog and background already include `night`. `version` bumps whenever anything changes. Read-only outside env.
 */
export const envNow = {
  version: 0,
  hideWorld: false,
  stars: true,
  forestLod: null as { near?: number; mid?: number; shadowReach?: number } | null,
  night: 0,
  fogColor: new THREE.Color(base.fogColor),
  fogDensity: base.fogDensity,
  background: new THREE.Color(base.background),
  snow: 1,
  lodScale: 1,
  hemi: 1,
  sun: 1,
  envMap: 1,
  saturation: 1,
  keepRed: 0,
  treeFade: 0,
}

function latest<K extends keyof EnvPatch>(k: K): EnvPatch[K] | undefined {
  for (let i = stack.length - 1; i >= 0; i--) {
    const v = stack[i].patch[k]
    if (v !== undefined) return v
  }
  return undefined
}

function computeTarget() {
  target[NIGHT] = Math.min(1, Math.max(0, latest('night') ?? 0))
  target[FOGD] = latest('fogDensity') ?? base.fogDensity
  _c.set(latest('fogColor') ?? base.fogColor)
  target[FOGC] = _c.r
  target[FOGC + 1] = _c.g
  target[FOGC + 2] = _c.b
  _c.set(latest('background') ?? base.background)
  target[BG] = _c.r
  target[BG + 1] = _c.g
  target[BG + 2] = _c.b
  target[SNOW] = Math.max(0, latest('snow') ?? 1)
  target[LOD] = Math.min(4, Math.max(0, latest('lodScale') ?? 1))
  target[HEMI] = latest('hemi') ?? 1
  target[SUN] = latest('sun') ?? 1
  target[ENVM] = latest('envMap') ?? 1
  // grade: the latest patch that names it decides both fields (null = neutral)
  let grade: EnvPatch['grade'] | undefined
  for (let i = stack.length - 1; i >= 0 && grade === undefined; i--) grade = stack[i].patch.grade
  target[SAT] = Math.min(1.5, Math.max(0, grade?.saturation ?? 1))
  target[RED] = Math.min(1, Math.max(0, grade?.keepRed ?? 0))
  target[FADE] = Math.min(1, Math.max(0, latest('treeFade') ?? 0))
}

function restack(blendSec: number) {
  computeTarget()
  from.set(cur)
  blendLen = Math.max(0, blendSec)
  blendT = blendLen > 0 ? 0 : 1
  // switches apply at once
  envNow.hideWorld = latest('hideWorld') ?? false
  envNow.stars = latest('stars') ?? true
  let lod: EnvPatch['forestLod'] | undefined
  for (let i = stack.length - 1; i >= 0 && lod === undefined; i--) lod = stack[i].patch.forestLod
  envNow.forestLod = lod ?? null
  dirty = true
  onSwitch?.() // the overworld and the stars change now, not at the next frame (warmPrograms may follow at once)
}

/** @internal EnvDriver: writes hideWorld and stars into the scene; called whenever the stack changes. */
export function setEnvSwitchHook(fn: (() => void) | null) {
  onSwitch = fn
}

restack(0) // the empty stack: every target is the world's own

/** Pushes (or replaces) `owner`'s patch on top of the stack, blending numbers and colours over blendSec (default 0). */
export function pushEnv(owner: string, patch: EnvPatch, blendSec = 0): void {
  const i = stack.findIndex((e) => e.owner === owner)
  if (i >= 0) stack.splice(i, 1)
  stack.push({ owner, patch: { ...patch } })
  restack(blendSec)
}

/** Takes `owner`'s patch off the stack (no-op if it has none), blending back over blendSec (default 0). */
export function popEnv(owner: string, blendSec = 0): void {
  const i = stack.findIndex((e) => e.owner === owner)
  if (i < 0) return
  stack.splice(i, 1)
  restack(blendSec)
}

/** @internal EnvDriver: the world's own fog and background. */
export function setEnvBase(b: EnvBase) {
  base = { ...b }
  envBase.fogColor.set(base.fogColor)
  envBase.background.set(base.background)
  restack(0)
}

/** @internal dev: the stack's owners and patches, top last. */
export function envStack(): readonly { owner: string; patch: Readonly<EnvPatch> }[] {
  return stack.map((e) => ({ owner: e.owner, patch: { ...e.patch } }))
}

const smooth = (x: number) => x * x * (3 - 2 * x)

/**
 * @internal EnvDriver's envStep: advances the blend and resolves `envNow`. Returns true when anything changed this
 * frame (a constant-time false when idle).
 */
export function resolveEnv(dt: number): boolean {
  if (!dirty && blendT >= 1) return false
  if (blendT < 1) {
    blendT = blendLen > 0 ? Math.min(1, blendT + dt / blendLen) : 1
    const k = smooth(blendT)
    if (blendT >= 1) cur.set(target)
    else for (let i = 0; i < CH; i++) cur[i] = from[i] + (target[i] - from[i]) * k
  } else cur.set(target)
  dirty = false
  const n = cur[NIGHT]
  envNow.night = n
  envNow.fogDensity = n > 0 ? cur[FOGD] * (1 - 0.2 * n) : cur[FOGD]
  envNow.fogColor.setRGB(cur[FOGC], cur[FOGC + 1], cur[FOGC + 2])
  envNow.background.setRGB(cur[BG], cur[BG + 1], cur[BG + 2])
  if (n > 0) {
    envNow.fogColor.lerp(NIGHT_FOG, n)
    envNow.background.lerp(NIGHT_FOG, n)
  }
  envNow.snow = cur[SNOW]
  envNow.lodScale = cur[LOD]
  envNow.hemi = cur[HEMI]
  envNow.sun = cur[SUN]
  envNow.envMap = cur[ENVM]
  envNow.saturation = cur[SAT]
  envNow.keepRed = cur[RED]
  envNow.treeFade = cur[FADE]
  envNow.version++
  return true
}

// ---- snow shelters (addendum 4): boxes no flake is drawn inside --------------------------------------------------

export interface SnowShelter {
  /** centre */
  x: number
  y: number
  z: number
  /** half extents along the box's own axes */
  hx: number
  hy: number
  hz: number
  /** rotation about +Y, radians (like `object.rotation.y`) */
  yaw?: number
}

/** At most this many shelters at once (shader uniforms); later ones are ignored until a slot frees, with a dev warning. */
export const MAX_SNOW_SHELTERS = 16
const shelters = new Map<string, Required<SnowShelter>>()
/** Bumps when the shelter list changes, so Snow re-uploads its uniforms only then. */
export const shelterState = { version: 0 }

/**
 * Keeps snow out of an interior (the library reading room, the mill house, the castle hall…): no flake is drawn
 * inside the box. Registering an id again replaces its box. Returns the unregister function. Up to 16 at once.
 */
export function registerSnowShelter(id: string, box: SnowShelter): () => void {
  if (!shelters.has(id) && shelters.size >= MAX_SNOW_SHELTERS) {
    if (import.meta.env?.DEV) console.warn(`[env] snow shelter "${id}" ignored: ${MAX_SNOW_SHELTERS} are registered already`)
    return () => {}
  }
  const entry = { x: box.x, y: box.y, z: box.z, hx: box.hx, hy: box.hy, hz: box.hz, yaw: box.yaw ?? 0 }
  shelters.set(id, entry)
  shelterState.version++
  return () => {
    if (shelters.get(id) !== entry) return
    shelters.delete(id)
    shelterState.version++
  }
}

/** @internal Snow: the registered shelters, in insertion order. */
export function snowShelters(): Iterable<Readonly<Required<SnowShelter>>> {
  return shelters.values()
}
