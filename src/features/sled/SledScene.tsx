/**
 * The sled activity's own meshes (sled.md §5 "Activity-only meshes"), inside Physics while it runs: the local rider's
 * red sled (1 draw, casting a shadow), pooled snow for the crash burst and the runners' spray (1 draw), and on the
 * easier run the golden trail along the safe line for the next 60 m (amber lights every metre, 1 draw). None casts a shadow. Driven from live.ts.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { prefersReducedMotion, useFeatureFrame } from '../../activity'
import { frameAt, halfWidth, RUN_LEN, safeLineD, type RunFrame } from '../../world/sectors/mill/run'
import { runSurfaceY } from '../../world/sectors/mill/ground'
import { burst, drawn, trail } from './live'
import { sledGeometry, sledMaterial } from './sledProp'

const SNOW = 48
const BURST = 24
const TRAIL = 60
const TRAIL_STEP = 1

const F: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _e = new THREE.Euler(0, 0, 0, 'YXZ')
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)

export function SledScene() {
  const sled = useMemo(() => {
    const m = new THREE.Mesh(sledGeometry(), sledMaterial())
    m.name = 'sled-ride'
    // no shadow of its own (the budget allows the feature one added caster, the course's near firs): the rider's
    // shadow already sits it on the snow
    m.receiveShadow = true
    m.visible = false
    return m
  }, [])
  const snow = useMemo(() => {
    const g = new THREE.OctahedronGeometry(0.07, 0)
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#dfe6f2', emissiveIntensity: 0.35 })
    const m = new THREE.InstancedMesh(g, mat, SNOW)
    m.name = 'sled-snow'
    m.frustumCulled = false
    m.visible = false
    for (let i = 0; i < SNOW; i++) m.setMatrixAt(i, ZERO)
    return m
  }, [])
  const dots = useMemo(() => {
    // small amber lights just above the snow: they read from the low chase camera (flat discs vanish at that angle),
    // are darker than the snow, and are red enough (g < 0.42 r) that the grey grade's keepRed holds their colour
    const g = new THREE.IcosahedronGeometry(0.11, 0)
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.4, 0.07), toneMapped: false })
    const m = new THREE.InstancedMesh(g, mat, TRAIL)
    m.name = 'sled-trail~glow'
    m.frustumCulled = false
    m.visible = false
    return m
  }, [])
  // the particles: position, velocity, age and life, per slot
  const P = useMemo(() => ({ x: new Float32Array(SNOW * 3), v: new Float32Array(SNOW * 3), age: new Float32Array(SNOW).fill(9), life: new Float32Array(SNOW).fill(1), next: 0, seen: burst.n, sprayAcc: 0, trailS: -1 }), [])

  useEffect(
    () => () => {
      snow.geometry.dispose()
      ;(snow.material as THREE.Material).dispose()
      dots.geometry.dispose()
      ;(dots.material as THREE.Material).dispose()
    },
    [snow, dots],
  )

  useFeatureFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 15)
    // the sled
    sled.visible = drawn.on
    if (drawn.on) {
      sled.position.set(drawn.x, drawn.y, drawn.z)
      sled.rotation.set(drawn.pitch, drawn.yaw, drawn.roll, 'YXZ')
    }

    // snow: a burst when a crash fires one, and spray from the runners
    const reduced = prefersReducedMotion()
    const emit = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number) => {
      const i = P.next
      P.next = (P.next + 1) % SNOW
      P.x[i * 3] = x
      P.x[i * 3 + 1] = y
      P.x[i * 3 + 2] = z
      P.v[i * 3] = vx
      P.v[i * 3 + 1] = vy
      P.v[i * 3 + 2] = vz
      P.age[i] = 0
      P.life[i] = life
    }
    if (burst.n !== P.seen) {
      P.seen = burst.n
      for (let k = 0; k < BURST; k++) {
        const a = (k / BURST) * Math.PI * 2 + Math.random() * 0.4
        const sp = (reduced ? 1.2 : 2.2) + Math.random() * 2
        emit(burst.x, burst.y + 0.3, burst.z, Math.cos(a) * sp, 1.5 + Math.random() * 2.5, Math.sin(a) * sp, 0.6 + Math.random() * 0.4)
      }
    }
    if (drawn.on && drawn.spray > 0.05 && drawn.v > 2) {
      P.sprayAcc += dt * 40 * drawn.spray
      const fx = -Math.sin(drawn.yaw), fz = -Math.cos(drawn.yaw)
      while (P.sprayAcc >= 1) {
        P.sprayAcc -= 1
        const side = Math.random() < 0.5 ? -1 : 1
        const bx = drawn.x + fx * 0.45 + fz * side * 0.22, bz = drawn.z + fz * 0.45 - fx * side * 0.22
        emit(bx, drawn.y + 0.05, bz, fz * side * 1.4 - fx * 0.6 + (Math.random() - 0.5), 1 + Math.random() * 1.2, -fx * side * 1.4 - fz * 0.6 + (Math.random() - 0.5), 0.35 + Math.random() * 0.2)
      }
    } else P.sprayAcc = 0
    let live = 0
    for (let i = 0; i < SNOW; i++) {
      if (P.age[i] >= P.life[i]) {
        if (P.age[i] < 8) {
          snow.setMatrixAt(i, ZERO)
          P.age[i] = 9
        }
        continue
      }
      live++
      P.age[i] += dt
      P.v[i * 3 + 1] -= 7 * dt
      const drag = Math.exp(-dt * 2.2)
      P.v[i * 3] *= drag
      P.v[i * 3 + 2] *= drag
      P.x[i * 3] += P.v[i * 3] * dt
      P.x[i * 3 + 1] += P.v[i * 3 + 1] * dt
      P.x[i * 3 + 2] += P.v[i * 3 + 2] * dt
      const k = Math.max(0, 1 - P.age[i] / P.life[i])
      _p.set(P.x[i * 3], P.x[i * 3 + 1], P.x[i * 3 + 2])
      _s.setScalar(0.4 + 0.9 * k)
      _e.set(P.age[i] * 3, i, 0)
      _q.setFromEuler(_e)
      snow.setMatrixAt(i, _m.compose(_p, _q, _s))
    }
    snow.visible = live > 0
    if (live > 0 || snow.visible) snow.instanceMatrix.needsUpdate = true

    // the golden trail: every metre along the safe line ahead (rebuilt when the sled has moved on a step)
    dots.visible = trail.on
    if (trail.on) {
      const s0 = Math.floor(trail.s / TRAIL_STEP) * TRAIL_STEP
      if (s0 !== P.trailS) {
        P.trailS = s0
        _q.identity()
        for (let i = 0; i < TRAIL; i++) {
          const s = s0 + TRAIL_STEP * (i + 1)
          if (s > RUN_LEN - 2) {
            dots.setMatrixAt(i, ZERO)
            continue
          }
          const d = Math.max(-halfWidth(s), Math.min(halfWidth(s), safeLineD(s)))
          frameAt(s, F)
          const x = F.x + F.rx * d, z = F.z + F.rz * d
          _p.set(x, runSurfaceY(s, d, x, z) + 0.2, z)
          // they shrink a little into the distance, so the near ones lead the eye
          _s.setScalar(1 - (0.4 * i) / TRAIL)
          dots.setMatrixAt(i, _m.compose(_p, _q, _s))
        }
        dots.instanceMatrix.needsUpdate = true
      }
    } else P.trailS = -1
  })

  return (
    <group name="sled-activity">
      <primitive object={sled} />
      <primitive object={snow} />
      <primitive object={dots} />
    </group>
  )
}
