/** Camera rigs (FEATURES.md §2.5): the shared CameraOut, `aim`, and the snap and blend requests CameraDirector reads. */
import * as THREE from 'three'
import type { CameraOut } from './types'

const m4 = new THREE.Matrix4()
const UP = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)
const qRoll = new THREE.Quaternion()

/** Sets out.pos to eye and turns out.quat so the camera looks at target (its −Z toward it), rolled by `roll` radians. */
export function aim(out: CameraOut, eye: THREE.Vector3, target: THREE.Vector3, roll = 0): void {
  out.pos.copy(eye)
  m4.lookAt(eye, target, UP)
  out.quat.setFromRotationMatrix(m4)
  if (roll) out.quat.multiply(qRoll.setFromAxisAngle(Z, roll))
}

/** The one CameraOut, refilled with the current camera every frame before the rig runs. */
export const cameraOut: CameraOut = {
  pos: new THREE.Vector3(),
  quat: new THREE.Quaternion(),
  fov: 72,
  near: 0.1,
  fogScale: 1,
  blend: 1.1,
  showSelf: false,
}

/** Refill `out` from the camera, with the defaults for everything else. */
export function prefillCamera(out: CameraOut, cam: THREE.PerspectiveCamera) {
  out.pos.copy(cam.position)
  out.quat.copy(cam.quaternion)
  out.fov = cam.fov
  out.near = 0.1
  out.fogScale = 1
  out.blend = 1.1
  out.showSelf = false
}

let snap = false
/** The next camera frame snaps instead of blending (queued teleports, fades). */
export function requestCameraSnap() {
  snap = true
}
/** @internal CameraDirector: whether to snap this frame (consumes the request). */
export function takeCameraSnap(): boolean {
  const s = snap
  snap = false
  return s
}

/** Seconds to blend back to first person when an activity's rig lets go (0.6 s; a snap after a fade). */
export const RETURN_BLEND = 0.6

/** Written by CameraDirector each frame: whether a rig has the camera, and whether it wants your own avatar drawn. */
export const rigState = { on: false, showSelf: false }
