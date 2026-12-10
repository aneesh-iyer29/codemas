import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { flight, player } from '../lib/runtime'
import { useGame } from '../lib/store'
import { RAMP, rampPoint } from './shape'
import { GROW_SECONDS } from './BranchPath'
import { RECOVER_SECONDS } from './HiddenGifts'
import { envBase, envNow } from '../activity/env'
import { envStep } from './EnvDriver'
import { activityCamera, activityLate } from '../activity/driver'
import { cameraOut, rigState, RETURN_BLEND, takeCameraSnap } from '../activity/camera'

const ATTRACT_R = 620
const ATTRACT_H = 430
const MAP_HEIGHT = 1350
/**
 * The near plane from the camera's height (every view but an activity's rig, which sets its own). With near 0.1 a
 * depth step is about a metre at the map's 1350 m, so the sea ice, ponds, paving and paths a few cm above the snow drew
 * as snow or flickered with it there and over the landing orbit. Within 1000 m of the tree every drawable sits below
 * 265 m and the frontier's flocks (moved in their shader, sky.ts) fly below 310 m; the hills and frontier that rise
 * higher start 1003 m out (measured 9 Dec 2026). So a camera above FAR_FLOOR is at least y − FAR_FLOOR from all of the
 * first, and one inside r 700 m is over 300 m from all of the second. A tenth of the first, capped at 100 m, keeps the
 * near plane far inside both: about 11 m on the orbit, 100 m over the map, and 0.1 below 320 m, so it shrinks as a
 * blend comes down to the player and stays 0.1 wherever a player can stand. Add nothing taller near the valley
 * without raising FAR_FLOOR over it.
 */
const FAR_FLOOR = 320
const farNear = (y: number) => THREE.MathUtils.clamp((y - FAR_FLOOR) * 0.1, 0.1, 100)
// a camera (not a plain Object3D) so lookAt points its -Z at the target, like the real camera
const tmpObj = new THREE.PerspectiveCamera()
const tmpQ = new THREE.Quaternion()
const tmpP = new THREE.Vector3()
const away = new THREE.Vector3()
const look = new THREE.Vector3()

/**
 * Owns the camera: first person, an activity's rig, the top-down map, the branch-growing cinematic, and the landing
 * orbit. Its frame runs after the physics step (priority −1) and before everything else: the env stack (envStep), the
 * rig, the fog, the camera's matrices, then the activity's late(camera), so every later frame reads the final camera.
 * It is the one writer of `scene.fog` and `scene.background`: density = the env's base × the mode's factor (map 0,
 * landing orbit 0.55, a rig's fogScale, the dev pin's multiplier). Only the mode's factor eases (mode changes); the
 * env's own density, colour and background follow the env's blend exactly. The map shows the plain overworld: the
 * world's own colours, and the overworld even under hideWorld (envStep).
 */
export function CameraDirector() {
  const { camera, scene } = useThree()
  const cam = camera as THREE.PerspectiveCamera
  const last = useRef<string>('')
  const blend = useRef(1)
  const blendSeconds = useRef(1.1)
  const proj = useRef({ fov: -1, near: -1 })
  const envSeen = useRef(-1)
  const mapSeen = useRef(false)
  const fogK = useRef(1) // the mode's fog factor, eased toward each mode's own

  useFrame((_, dt) => {
    const st = useGame.getState()
    const mapOpen = st.phase === 'ready' && st.mode === 'map' // the 'map' key below
    envStep(dt, mapOpen)
    // an activity's rig, while playing (the map and the cinematics keep their own views)
    const rig = st.phase === 'ready' && st.mode === 'play' && activityCamera(cameraOut, dt, cam)
    rigState.on = rig
    rigState.showSelf = rig && cameraOut.showSelf
    const key = st.phase !== 'ready' ? 'attract' : st.mode === 'cinematic' && st.recovering ? 'recover' : rig ? 'activity' : st.mode
    if (key !== last.current) {
      // a rig blends in over its own time (0 = snap); letting go of one blends back to first person over 0.6 s
      blendSeconds.current = key === 'activity' ? cameraOut.blend : last.current === 'activity' && key === 'play' ? RETURN_BLEND : 1.1
      last.current = key
      blend.current = blendSeconds.current > 0 ? 0 : 1
    }
    // queued teleports and fades snap the player's view
    if (takeCameraSnap() && (key === 'play' || key === 'activity')) blend.current = 1
    if (blend.current < 1) blend.current = Math.min(1, blend.current + dt / blendSeconds.current)
    const ease = 1 - Math.pow(1 - blend.current, 3)
    const fog = scene.fog as THREE.FogExp2 | null
    const t = performance.now() / 1000
    if (envSeen.current !== envNow.version || mapSeen.current !== mapOpen) {
      envSeen.current = envNow.version
      mapSeen.current = mapOpen
      if (fog) fog.color.copy(mapOpen ? envBase.fogColor : envNow.fogColor)
      const bg = scene.background as THREE.Color | null
      if (bg?.isColor) bg.copy(mapOpen ? envBase.background : envNow.background)
    }

    let fov = 72
    let near = 0.1
    let fogMode = 1 // this mode's factor on the env's density
    if (key === 'activity') {
      tmpObj.position.copy(cameraOut.pos)
      tmpObj.quaternion.copy(cameraOut.quat)
      fov = cameraOut.fov
      near = cameraOut.near
      fogMode = cameraOut.fogScale
    } else if (key === 'attract') {
      // a slow, high orbit over the whole valley: the tree in the middle and every place around it
      const a = t * 0.03 + 2.4
      tmpP.set(Math.sin(a) * ATTRACT_R, ATTRACT_H + Math.sin(t * 0.11) * 8, Math.cos(a) * ATTRACT_R)
      tmpObj.position.copy(tmpP)
      tmpObj.up.set(0, 1, 0)
      // aim a little left of the tree so the valley sits to the right of the landing card
      tmpObj.lookAt(-Math.cos(a) * 130, 0, Math.sin(a) * 130)
      fov = 60
      fogMode = 0.55
    } else if (key === 'map') {
      tmpP.set(0, MAP_HEIGHT, 0.01)
      tmpObj.position.copy(tmpP)
      tmpObj.up.set(0, 0, -1) // 12 o'clock at the top of the screen
      tmpObj.lookAt(0, 0, 0)
      fov = 50
      fogMode = 0
    } else if (key === 'recover' && st.recovering) {
      // follow the gift home: close on the lock bursting, then chase it over the world, then watch it land
      const e = (performance.now() - st.recovering.start) / 1000
      away.copy(flight.pos).sub(flight.target).setY(0)
      if (away.lengthSq() < 1) away.set(0, 0, 1)
      away.normalize()
      const dist = THREE.MathUtils.lerp(6, 12, THREE.MathUtils.smoothstep(e, 1.2, 2.2))
      tmpP.copy(flight.pos).addScaledVector(away, dist)
      tmpP.y = flight.pos.y + THREE.MathUtils.lerp(2.2, 5, THREE.MathUtils.smoothstep(e, 1.2, 2.2))
      if (e > 3.4) {
        // settle on a view of the tree's base as it lands
        const k = THREE.MathUtils.smoothstep(e, 3.4, 4.0)
        const landing = look.copy(flight.target).addScaledVector(away.set(flight.target.x, 0, flight.target.z).normalize(), 14)
        landing.y = flight.target.y + 4
        tmpP.lerp(landing, k)
      }
      tmpObj.position.copy(tmpP)
      tmpObj.up.set(0, 1, 0)
      tmpObj.lookAt(look.copy(flight.pos).setY(flight.pos.y + 0.4))
      fov = 55
      if (e > RECOVER_SECONDS + 0.5) {
        flight.active = false
        st.finishRecovering()
      }
    } else if (key === 'cinematic' && st.growing) {
      const g = st.growing
      const p = Math.min(1, (performance.now() - g.start) / 1000 / GROW_SECONDS)
      const tip = rampPoint((g.segment + p) / RAMP.segments).pos
      const mid = rampPoint((g.segment + 0.5) / RAMP.segments)
      const a = mid.angle + 0.5 - p * 0.9
      tmpP.set(Math.sin(a) * 74, mid.pos.y + 12, -Math.cos(a) * 74)
      tmpObj.position.copy(tmpP)
      tmpObj.up.set(0, 1, 0)
      tmpObj.lookAt(tip.x * 0.6, tip.y, tip.z * 0.6)
      fov = 50
      if ((performance.now() - g.start) / 1000 > GROW_SECONDS + 1.3) st.finishGrowing()
    } else {
      tmpObj.position.copy(player.pos)
      tmpObj.up.set(0, 1, 0)
      tmpObj.rotation.set(player.pitch, player.yaw, 0, 'YXZ')
    }

    // dev: __codemas.cam = { pos: [x, y, z], look: [x, y, z], fov?, fog? } pins the camera (for reviewing the
    // world); fog is a multiplier on the normal fog (the landing orbit uses 0.55)
    const devCam = import.meta.env.DEV
      ? (window as unknown as { __codemas?: { cam?: { pos: number[]; look: number[]; fov?: number; fog?: number } | null } }).__codemas?.cam
      : null
    if (devCam) {
      tmpObj.position.set(devCam.pos[0], devCam.pos[1], devCam.pos[2])
      tmpObj.up.set(0, 1, 0)
      tmpObj.lookAt(devCam.look[0], devCam.look[1], devCam.look[2])
      cam.position.copy(tmpObj.position)
      cam.quaternion.copy(tmpObj.quaternion)
      cam.fov = devCam.fov ?? 60
      cam.near = 0.1
      fogK.current = devCam.fog ?? 1
      if (fog) fog.density = envNow.fogDensity * fogK.current
    } else {
      if (ease >= 1) {
        cam.position.copy(tmpObj.position)
        cam.quaternion.copy(tmpObj.quaternion)
      } else {
        cam.position.lerp(tmpObj.position, ease)
        tmpQ.copy(tmpObj.quaternion)
        cam.quaternion.slerp(tmpQ, ease)
      }
      if (key === 'activity') {
        // a rig's fov and near land exactly once its blend is done, so its zoom and label maths stay exact
        cam.fov = ease >= 1 ? fov : cam.fov + (fov - cam.fov) * ease
        cam.near = near
      } else {
        cam.fov += (fov - cam.fov) * Math.min(1, dt * 4)
        if (Math.abs(fov - cam.fov) < 1e-3) cam.fov = fov
        // from where the camera is now: small while a blend into the map or the orbit is still low, and still out on the
        // way back down, so the flat surfaces keep their depth through the descent too
        cam.near = farNear(cam.position.y)
      }
      // only the mode's factor eases (into the map, the landing orbit, a rig); the env's density lands as the env blends it
      fogK.current += (fogMode - fogK.current) * Math.min(1, dt * 3)
      if (fog) fog.density = envNow.fogDensity * fogK.current
    }
    if (cam.fov !== proj.current.fov || cam.near !== proj.current.near) {
      cam.updateProjectionMatrix()
      proj.current.fov = cam.fov
      proj.current.near = cam.near
    }
    cam.updateMatrixWorld()
    activityLate(cam)
  }, -1)

  return null
}
