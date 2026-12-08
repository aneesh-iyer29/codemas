import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { SPAWN } from '../lib/config'
import { interactables, keys, player } from '../lib/runtime'
import { useGame } from '../lib/store'
import { footstep } from '../lib/audio'

const EYE = 1.6
const CAPSULE_HALF = 0.5
const CAPSULE_R = 0.38
const WALK = 9
const RUN = 26
const JUMP = 9
const GRAVITY = 26

/** First-person walker on a Rapier kinematic character controller (handles slopes, steps and the branch path). */
export function Player() {
  const body = useRef<RapierRigidBody>(null)
  const collider = useRef<RapierCollider>(null)
  const { world } = useRapier()
  const { gl } = useThree()
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null)
  const vy = useRef(0)
  const stepAcc = useRef(0)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __codemas?: Record<string, unknown> }
    w.__codemas = { ...w.__codemas, teleport: (x: number, y: number, z: number, yaw = player.yaw) => {
      body.current?.setTranslation({ x, y, z }, true)
      player.yaw = yaw
    } }
  }, [])

  useEffect(() => {
    const c = world.createCharacterController(0.05)
    c.enableAutostep(0.7, 0.25, true)
    c.enableSnapToGround(0.6)
    c.setMaxSlopeClimbAngle((52 * Math.PI) / 180)
    c.setMinSlopeSlideAngle((60 * Math.PI) / 180)
    c.setApplyImpulsesToDynamicBodies(false)
    controller.current = c
    return () => world.removeCharacterController(c)
  }, [world])

  // mouse look (only while the pointer is locked to the canvas)
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== gl.domElement) return
      if (useGame.getState().mode !== 'play') return
      player.yaw -= e.movementX * 0.0022
      player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * 0.0022, -1.45, 1.45)
    }
    document.addEventListener('mousemove', onMove)
    return () => document.removeEventListener('mousemove', onMove)
  }, [gl])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 15)
    const rb = body.current
    const col = collider.current
    const ctl = controller.current
    if (!rb || !col || !ctl) return
    const st = useGame.getState()
    const active = st.mode === 'play' && !st.modal && st.phase === 'ready'

    const move = new THREE.Vector3()
    if (active) {
      const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw))
      const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw))
      if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(fwd)
      if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(fwd)
      if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right)
      if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right)
      if (move.lengthSq() > 0) move.normalize().multiplyScalar(keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN : WALK)
    }

    const grounded = ctl.computedGrounded()
    if (grounded && vy.current < 0) vy.current = -1
    if (active && grounded && keys.has('Space')) vy.current = JUMP
    vy.current -= GRAVITY * dt

    const desired = { x: move.x * dt, y: vy.current * dt, z: move.z * dt }
    ctl.computeColliderMovement(col, desired)
    const m = ctl.computedMovement()
    const t = rb.translation()
    const next = { x: t.x + m.x, y: t.y + m.y, z: t.z + m.z }

    // fell out of the world somehow: back to spawn
    if (next.y < -30) {
      next.x = SPAWN.x
      next.y = 3
      next.z = SPAWN.z
      vy.current = 0
    }
    rb.setNextKinematicTranslation(next)
    if (m.y > desired.y + 1e-4 && vy.current > 0) vy.current = Math.min(vy.current, m.y / dt) // bumped head

    player.pos.set(next.x, next.y + EYE - (CAPSULE_HALF + CAPSULE_R), next.z)
    player.grounded = grounded
    player.speed = Math.hypot(m.x, m.z) / dt
    player.moving = player.speed > 0.5

    // footsteps on snow
    if (grounded && player.moving) {
      stepAcc.current += player.speed * dt
      if (stepAcc.current > (player.speed > 10 ? 2.6 : 2.0)) {
        stepAcc.current = 0
        footstep()
      }
    }

    // nearest thing to press E on
    let best: { id: string; label: string; d: number } | null = null
    if (active) {
      interactables.forEach((it) => {
        const d = it.pos.distanceTo(player.pos)
        if (d < it.radius && (!best || d < best.d)) {
          const label = it.label()
          if (label) best = { id: it.id, label, d }
        }
      })
    }
    const b = best as { id: string; label: string } | null
    st.setPrompt(b ? { id: b.id, label: b.label } : null)
  })

  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[SPAWN.x, 2, SPAWN.z]} enabledRotations={[false, false, false]}>
      <CapsuleCollider ref={collider} args={[CAPSULE_HALF, CAPSULE_R]} />
    </RigidBody>
  )
}
