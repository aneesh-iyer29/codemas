import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { SPAWN } from '../lib/config'
import { insideSpawnPlaza, spawnLocked } from '../lib/spawnLock'
import { player } from '../lib/runtime'
import { useGame } from '../lib/store'
import { footstep } from '../lib/audio'
import { activityTick, bindPlayer, playerBound, TICK_WALK, unbindPlayer, walker } from '../activity/driver'
import { input, walkJump } from '../activity/input'
import { resolvePrompt } from '../activity/prompts'
import { CAPSULE_HALF, CAPSULE_R, CENTER_UP, EYE } from '../activity/standSpot'
import { hasFallHooks, movingPush, queueTeleport, runFallHooks, teleportPlayer, teleportQueued, type FallState } from '../activity/transitions'
import { groundHeight } from './shape'

const WALK = 9
const RUN = 26
const JUMP = 9
const GRAVITY = 26
/** Touch stick: deflection inside this is ignored; past it, speed rises linearly to the stick's top speed. */
const DEAD = 0.12

const desired = new THREE.Vector3()
const spawnFeet = new THREE.Vector3()
const next = { x: 0, y: 0, z: 0 }
const push = { x: 0, z: 0 }
const fall: FallState = { vy: 0, feet: new THREE.Vector3(), clearance: 0 }

/**
 * First-person walker on a Rapier kinematic character controller (handles slopes, steps and the branch path). Its
 * frame runs first (priority −3): the activity driver's tick, then, with no activity, one controller move from the
 * shared input, then the prompt. The physics step follows at −2, so every frame moves the body exactly once.
 */
export function Player() {
  const body = useRef<RapierRigidBody>(null)
  const collider = useRef<RapierCollider>(null)
  const { world, rapier } = useRapier()
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null)
  const stepAcc = useRef(0)
  const ray = useRef<InstanceType<typeof rapier.Ray> | null>(null)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __codemas?: Record<string, unknown> }
    // dev: y is the capsule's centre, as before (feet = y − 0.88); queued like every other move
    w.__codemas = {
      ...w.__codemas,
      teleport: (x: number, y: number, z: number, yaw = player.yaw) => queueTeleport(new THREE.Vector3(x, y - CENTER_UP, z), yaw, null, true),
      /** Moves the body straight there (feet), with no checks: what a stray activity write would do. */
      place: (x: number, y: number, z: number) => {
        const v = { x, y: y + CENTER_UP, z }
        body.current?.setTranslation(v, true)
        body.current?.setNextKinematicTranslation(v)
      },
      /** Where the body is now: its feet and facing, from the physics body (not the camera). */
      where: () => {
        const t = body.current?.translation()
        return t ? { x: +t.x.toFixed(3), y: +(t.y - CENTER_UP).toFixed(3), z: +t.z.toFixed(3), yaw: +player.yaw.toFixed(4) } : null
      },
    }
  }, [])

  useEffect(() => {
    const c = world.createCharacterController(0.05)
    c.enableAutostep(0.7, 0.25, true)
    c.enableSnapToGround(0.6)
    c.setMaxSlopeClimbAngle((52 * Math.PI) / 180)
    c.setMinSlopeSlideAngle((60 * Math.PI) / 180)
    c.setApplyImpulsesToDynamicBodies(false)
    controller.current = c
    return () => {
      unbindPlayer()
      world.removeCharacterController(c)
    }
  }, [world])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 15)
    const rb = body.current
    const col = collider.current
    const ctl = controller.current
    if (!rb || !col || !ctl) return
    if (!playerBound()) bindPlayer({ world, rapier, body: rb, collider: col, controller: ctl })

    // before launch nobody leaves the spawn plaza (spawnLock.ts): the wall and the shut gate stop walkers, no queued move
    // lands outside, and if anything else ever carries the body, or the view (an activity's pose), a metre past the
    // fence, it goes straight back to spawn (which ends the activity)
    const at = rb.translation()
    if ((!insideSpawnPlaza(at.x, at.z, 1) || !insideSpawnPlaza(player.pos.x, player.pos.z, 1)) && !teleportQueued() && spawnLocked()) {
      spawnFeet.set(SPAWN.x, groundHeight(SPAWN.x, SPAWN.z), SPAWN.z)
      teleportPlayer(spawnFeet, SPAWN.yaw, { validate: true })
    }

    if (activityTick(dt) !== TICK_WALK) {
      resolvePrompt()
      return
    }

    const st = useGame.getState()
    const active = st.mode === 'play' && !st.modal && st.phase === 'ready'

    // horizontal: rebuilt from the input every frame (keys, the touch stick, or a script)
    let vx = 0
    let vz = 0
    if (active) {
      const ix = input.moveX
      const iy = input.moveY
      const mag = Math.hypot(ix, iy)
      if (mag > 1e-6) {
        const top = input.boost ? RUN : WALK
        const speed = input.touch ? top * Math.min(1, Math.max(0, (mag - DEAD) / (1 - DEAD))) : top
        const s = Math.sin(player.yaw)
        const c = Math.cos(player.yaw)
        // forward is (−sin, −cos), right is (cos, −sin)
        const fx = -s * iy + c * ix
        const fz = -c * iy - s * ix
        const k = speed / Math.hypot(fx, fz)
        vx = fx * k
        vz = fz * k
      }
    }

    // vertical: integrated exactly over the frame (the average of the old and new speed), so a jump peaks at
    // JUMP² / 2g = 1.56 m at any frame rate
    const grounded = ctl.computedGrounded()
    let vy = walker.vy
    if (grounded && vy < 0) vy = -1
    if (active && grounded && walkJump()) vy = JUMP
    const vy0 = vy
    vy -= GRAVITY * dt
    walker.vy = vy

    const t = rb.translation()
    desired.set(vx * dt, (vy0 + vy) * 0.5 * dt, vz * dt)
    // moving blockers (trains) push the capsule out through the controller
    if (movingPush(t.x, t.z, CAPSULE_R, push)) {
      desired.x += push.x
      desired.z += push.z
    }
    ctl.computeColliderMovement(col, desired)
    const m = ctl.computedMovement()
    next.x = t.x + m.x
    next.y = t.y + m.y
    next.z = t.z + m.z

    // fell out of the world somehow: back to spawn
    if (next.y < -30) {
      next.x = SPAWN.x
      next.y = 3
      next.z = SPAWN.z
      walker.vy = 0
    }
    rb.setNextKinematicTranslation(next)
    if (m.y > desired.y + 1e-4 && walker.vy > 0) walker.vy = Math.min(walker.vy, m.y / dt) // bumped head

    player.pos.set(next.x, next.y + EYE - (CAPSULE_HALF + CAPSULE_R), next.z)
    player.grounded = grounded
    player.speed = Math.hypot(m.x, m.z) / dt
    player.moving = player.speed > 0.5

    // falling: hooks (castle hole, soft landings) may take over
    if (!grounded && hasFallHooks()) {
      fall.vy = walker.vy
      fall.feet.set(next.x, next.y - CENTER_UP, next.z)
      ray.current ??= new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
      const r = ray.current
      r.origin.x = next.x
      r.origin.y = fall.feet.y
      r.origin.z = next.z
      const hit = world.castRay(r, 80, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, col)
      fall.clearance = hit ? hit.timeOfImpact : fall.feet.y - groundHeight(next.x, next.z)
      runFallHooks(fall)
    }

    // footsteps on snow
    if (grounded && player.moving) {
      stepAcc.current += player.speed * dt
      if (stepAcc.current > (player.speed > 10 ? 2.6 : 2.0)) {
        stepAcc.current = 0
        footstep()
      }
    }

    resolvePrompt()
  }, -3)

  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[SPAWN.x, 2, SPAWN.z]} enabledRotations={[false, false, false]}>
      <CapsuleCollider ref={collider} args={[CAPSULE_HALF, CAPSULE_R]} />
    </RigidBody>
  )
}
