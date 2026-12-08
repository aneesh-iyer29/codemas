import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { player, type Remote } from '../lib/runtime'
import { useGame } from '../lib/store'
import type { PlayerState } from '../lib/types'
import { DEFAULT_AVATAR } from '../lib/types'
import { rigState } from '../activity/camera'
import { activityPose, activityPresence, avatarEye } from '../activity/driver'
import { presenceView, type RemotePose } from '../activity/presence'
import { activeId } from '../activity/store'
import { teleportCount } from '../activity/transitions'
import type { ActPresence } from '../activity/types'
import { AvatarSet, avatarColors, makePartMatrices, makeRig, solveAvatar } from './Avatar'

/*
 * Your own avatar, drawn only while an activity's camera rig asks for it (`CameraOut.showSelf`): the same parts and
 * material as everyone else (four draws). Pose mode uses the activity's PoseOut; a motor activity with a registered
 * presence view is posed by that view (its position and yaw stay yours); otherwise it walks or stands.
 */

const rig = makeRig()
const parts = makePartMatrices()
const eye = new THREE.Vector3()
const prev = new THREE.Vector3()
const vel = new THREE.Vector3()
const act: ActPresence = { k: 'test' }
const viewOut: RemotePose = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, pose: 'stand', lean: 0, crouch: 0, headYaw: 0, hide: false, prop: null }
/** What a view sees of you: refreshed at 10 Hz from the running activity's presence. */
const selfState: PlayerState = { id: 'self', username: '', avatar: DEFAULT_AVATAR, p: [0, 0, 0], yaw: 0, moving: false, t: 0, act: null }
const self: Remote = { state: selfState, last: 0, pos: new THREE.Vector3(), yaw: 0, vel: new THREE.Vector3(), actAt: 0, bot: false }
let polled = -Infinity
let velTp = -1

export function LocalAvatar() {
  const look = useGame((s) => s.profile?.avatar ?? null)
  const set = useMemo(() => new AvatarSet(1, { shadows: true, name: 'local-avatar' }), [])
  const colors = useMemo(() => (look ? avatarColors(look) : null), [look])
  useEffect(() => () => set.dispose(), [set])

  useFrame((_, dt) => {
    set.begin()
    avatarEye(eye)
    const tp = teleportCount()
    // a teleport, a placement (more than 80 m/s) or the first frame is no motion: start from rest
    if (tp !== velTp || !(dt > 0) || prev.distanceToSquared(eye) > 6400 * dt * dt) {
      velTp = tp
      vel.set(0, 0, 0)
    } else vel.lerp(prev.sub(eye).multiplyScalar(-1 / dt), 1 - Math.exp(-dt * 8))
    prev.copy(eye)
    if (!rigState.showSelf || !colors) {
      set.end()
      return
    }
    const now = performance.now()
    const pose = activityPose()
    rig.root.set(eye.x, eye.y - 1.6, eye.z)
    rig.yaw = pose ? pose.yaw : player.yaw
    rig.pitch = pose ? pose.pitch : player.pitch
    rig.lean = pose ? pose.lean : 0
    rig.crouch = pose ? pose.crouch : 0
    rig.headYaw = 0
    rig.hideHat = false
    const speed = Math.hypot(vel.x, vel.z)
    rig.pose = pose ? pose.pose : speed > 0.5 ? 'walk' : 'stand'
    // a motor activity's look comes from its presence view, fed with what presence would send
    const id = activeId()
    const view = !pose ? presenceView(id) : undefined
    if (view && id) {
      if (now - polled > 100) {
        polled = now
        if (activityPresence(act)) {
          if (selfState.act?.k !== act.k) self.actAt = now
          selfState.act = act
        }
      }
      selfState.p[0] = eye.x
      selfState.p[1] = eye.y
      selfState.p[2] = eye.z
      selfState.yaw = rig.yaw
      selfState.pitch = rig.pitch
      selfState.moving = speed > 0.5
      self.pos.copy(eye)
      self.yaw = rig.yaw
      self.vel.copy(vel)
      self.last = now
      viewOut.pos.copy(eye)
      viewOut.yaw = rig.yaw
      viewOut.pitch = rig.pitch
      viewOut.pose = rig.pose
      viewOut.lean = viewOut.crouch = viewOut.headYaw = 0
      viewOut.hide = false
      viewOut.prop = null
      try {
        view.pose(self, viewOut, dt)
        rig.pose = viewOut.pose
        rig.lean = viewOut.lean
        rig.crouch = viewOut.crouch
        rig.headYaw = viewOut.headYaw
        rig.hideHat = viewOut.hide
      } catch {
        /* walk, then */
      }
    }
    rig.phase = (rig.phase + dt * Math.min(14, speed * 1.1)) % (Math.PI * 2)
    rig.swing += ((rig.pose === 'walk' ? Math.min(1, speed / 2) : 0) - rig.swing) * (1 - Math.exp(-dt * 8))
    set.add(solveAvatar(rig, parts), colors, 1, rig.hideHat)
    set.end()
  })

  return <primitive object={set.group} />
}
