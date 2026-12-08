import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { flight, player } from '../lib/runtime'
import { useGame } from '../lib/store'
import { RAMP, rampPoint } from './shape'
import { GROW_SECONDS } from './BranchPath'
import { RECOVER_SECONDS } from './HiddenGifts'
import { FOG_DENSITY } from './Sky'

const ATTRACT_R = 620
const ATTRACT_H = 430
const MAP_HEIGHT = 1350
// a camera (not a plain Object3D) so lookAt points its -Z at the target, like the real camera
const tmpObj = new THREE.PerspectiveCamera()
const tmpQ = new THREE.Quaternion()
const tmpP = new THREE.Vector3()
const away = new THREE.Vector3()
const look = new THREE.Vector3()

/** Owns the camera: first person, the top-down map, the branch-growing cinematic, and the landing orbit. */
export function CameraDirector() {
  const { camera, scene } = useThree()
  const cam = camera as THREE.PerspectiveCamera
  const last = useRef<string>('')
  const blend = useRef(1)

  useFrame((_, dt) => {
    const st = useGame.getState()
    const key = st.phase !== 'ready' ? 'attract' : st.mode === 'cinematic' && st.recovering ? 'recover' : st.mode
    if (key !== last.current) {
      last.current = key
      blend.current = 0
    }
    blend.current = Math.min(1, blend.current + dt / 1.1)
    const ease = 1 - Math.pow(1 - blend.current, 3)
    const fog = scene.fog as THREE.FogExp2 | null
    const t = performance.now() / 1000

    let fov = 72
    let fogDensity = FOG_DENSITY
    if (key === 'attract') {
      // a slow, high orbit over the whole valley: the tree in the middle and every place around it
      const a = t * 0.03 + 2.4
      tmpP.set(Math.sin(a) * ATTRACT_R, ATTRACT_H + Math.sin(t * 0.11) * 8, Math.cos(a) * ATTRACT_R)
      tmpObj.position.copy(tmpP)
      tmpObj.up.set(0, 1, 0)
      // aim a little left of the tree so the valley sits to the right of the landing card
      tmpObj.lookAt(-Math.cos(a) * 130, 0, Math.sin(a) * 130)
      fov = 60
      fogDensity = FOG_DENSITY * 0.55
    } else if (key === 'map') {
      tmpP.set(0, MAP_HEIGHT, 0.01)
      tmpObj.position.copy(tmpP)
      tmpObj.up.set(0, 0, -1) // 12 o'clock at the top of the screen
      tmpObj.lookAt(0, 0, 0)
      fov = 50
      fogDensity = 0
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
      cam.updateProjectionMatrix()
      if (fog) fog.density = FOG_DENSITY * (devCam.fog ?? 1)
      return
    }

    if (ease >= 1) {
      cam.position.copy(tmpObj.position)
      cam.quaternion.copy(tmpObj.quaternion)
    } else {
      cam.position.lerp(tmpObj.position, ease)
      tmpQ.copy(tmpObj.quaternion)
      cam.quaternion.slerp(tmpQ, ease)
    }
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 4)
    cam.updateProjectionMatrix()
    if (fog) fog.density += (fogDensity - fog.density) * Math.min(1, dt * 3)
  })

  return null
}
