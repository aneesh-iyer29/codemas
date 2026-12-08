/**
 * Binds the env stack (activity/env.ts) to the scene: the hemisphere light, the sun, the environment map's
 * intensity, the overworld group, the stars and the colour grade. It has no frame of its own: CameraDirector calls
 * `envStep(dt, mapOpen)` first in its frame, which blends and writes the lights and the grade only when they change,
 * and checks the switches with a few compares. The overworld and the stars also switch the moment the stack changes
 * (env.ts calls `applySwitches`), so `pushEnv(…, { hideWorld: true }); await warmPrograms()` compiles for the new
 * light state. Fog and the background are CameraDirector's to write, from `envNow`.
 */
import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { envNow, resolveEnv, setEnvBase, setEnvSwitchHook } from '../activity/env'
import { setGrade } from './GradeEffect'

type Targets = {
  scene: THREE.Scene | null
  hemi: THREE.HemisphereLight | null
  sun: THREE.DirectionalLight | null
  overworld: THREE.Object3D | null
  stars: THREE.Object3D | null
}
const targets: Targets = { scene: null, hemi: null, sun: null, overworld: null, stars: null }
/** Each target's own values, read when it is bound: what a neutral env writes back exactly. */
const own = { hemi: 1, sun: 1, sunColor: new THREE.Color(), env: 1 }
const NIGHT_SUN = new THREE.Color('#a8b8ff')
const _sun = new THREE.Color()
/** The environment intensity the env resolves to (re-asserted every frame: drei's <Environment> may put back its own). */
let envWritten = 1
/** The map is open: it always shows the overworld from above, hideWorld or not (FEATURES §2.2). */
let mapOpen = false

/** @internal World.tsx and Sky.tsx hand their objects over (null lets go); a bound object's values are the base. */
export function bindEnvTarget<K extends keyof Targets>(k: K, obj: Targets[K]) {
  targets[k] = obj
  if (obj && k === 'hemi') own.hemi = (obj as THREE.HemisphereLight).intensity
  if (obj && k === 'sun') {
    own.sun = (obj as THREE.DirectionalLight).intensity
    own.sunColor.copy((obj as THREE.DirectionalLight).color)
  }
  if (obj && k === 'scene') own.env = (obj as THREE.Scene).environmentIntensity
  if (obj) write()
}

/** The overworld (shown while the map is open), the stars, and the environment intensity: compares only, unless one moved. */
function applySwitches() {
  const { scene, overworld, stars } = targets
  const hide = envNow.hideWorld && !mapOpen
  if (overworld && overworld.visible === hide) overworld.visible = !hide
  if (stars && stars.visible !== envNow.stars) stars.visible = envNow.stars
  if (scene && scene.environmentIntensity !== envWritten) scene.environmentIntensity = envWritten
}
setEnvSwitchHook(applySwitches)

/** Writes the resolved env into whatever is bound, touching only values that differ. */
function write() {
  const n = envNow.night
  const { hemi, sun } = targets
  if (hemi) {
    const v = n > 0 ? own.hemi * envNow.hemi * (1 - 0.75 * n) : own.hemi * envNow.hemi
    if (hemi.intensity !== v) hemi.intensity = v
  }
  if (sun) {
    const v = n > 0 ? own.sun * envNow.sun * (1 - 0.88 * n) : own.sun * envNow.sun
    if (sun.intensity !== v) sun.intensity = v
    _sun.copy(own.sunColor)
    if (n > 0) _sun.lerp(NIGHT_SUN, n)
    if (!sun.color.equals(_sun)) sun.color.copy(_sun)
  }
  envWritten = n > 0 ? own.env * envNow.envMap * (1 - 0.7 * n) : own.env * envNow.envMap
  applySwitches()
  setGrade(envNow.saturation, envNow.keepRed)
}

/**
 * Advances the env stack's blend and writes what changed. CameraDirector calls it first in its frame, with whether the
 * map is open. Idle, it costs the stack's early out plus the switch compares.
 */
export function envStep(dt: number, map = false) {
  mapOpen = map
  if (resolveEnv(dt)) write()
  else applySwitches()
}

/** Hands the scene and the world's own fog and background to the env. Mounted once, outside the overworld group. */
export function EnvDriver({ fogColor, fogDensity, background }: { fogColor: string; fogDensity: number; background: string }) {
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    setEnvBase({ fogColor, fogDensity, background })
    bindEnvTarget('scene', scene)
    return () => bindEnvTarget('scene', null)
  }, [scene, fogColor, fogDensity, background])
  return null
}
