/**
 * The visiting monkeys and the soakers' towels (springs.md §3.9, §6.1), part of the springs World. The monkeys come
 * from monkeys.ts, a pure function of the soakers (you and every remote with `act.k === 'soak'`) and the shared
 * clock, so every client draws the same ones: two instanced draws, sitting and walking, at most 10 each. A soaker who
 * gets out (or goes stale) is remembered for 90 s, so their monkeys can walk home. Remote soakers wear a towel in
 * place of their hat: one instanced draw, set on each drawn soaker's solved head.
 *
 * The ground the monkeys cross from their dens comes from rays, cast when the first soaker shows up (the POI's colliders
 * are in by then) and again every 2 s while any ray finds nothing.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useRapier } from '@react-three/rapier'
import { forEachRemote, remoteAnchor, useFeatureFrame, worldNow } from '../../activity'
import { useGame } from '../../lib/store'
import { makePartMatrices, makeRig, solveAvatar } from '../../world/Avatar'
import { propMaterialBare } from '../../world/sectors/scatter'
import { monkeyProp, monkeyWalkProp, towelProp } from '../../world/sectors/springs/kit'
import { SOAK_POOLS } from '../../world/sectors/springs/seats'
import { soakDev, soakLive } from './live'
import { groundPoints, visitingMonkeys, type MonkeyLevels, type MonkeyPose, type Soaker } from './monkeys'
import { MONKEYS } from './tuning'

/** How long a soaker who got out stays on the list (their monkeys' 8 s, then the walk home). */
const KEEP_MS = 90_000
const TOWELS = 24
/** The towel's seat on the head, in the head's frame (its origin at the neck; the head's crown is at +0.40). */
const TOWEL_Y = 0.37
/** How often to measure again while a ray found nothing (ms). */
const REMEASURE_MS = 2000

const rig = makeRig()
const parts = makePartMatrices()
const _o = new THREE.Object3D()
const _m = new THREE.Matrix4()
const _t = new THREE.Matrix4().makeTranslation(0, TOWEL_Y, 0)

/** Soakers by id, kept after they get out (`left`). */
const known = new Map<string, Soaker>()
const seen = new Set<string>()
const soakers: Soaker[] = []
const poses: MonkeyPose[] = []
/** Monkeys whose place freed up after their soaker sat down: when they set out. */
const since = new Map<string, number>()
let assignedPrev = new Set<string>()
let assignedNow = new Set<string>()
const knownPrev = new Set<string>()
let levels: MonkeyLevels | undefined
let misses = 0
let measuredAt = -Infinity

/** Everyone soaking now, and those who got out within KEEP_MS, into `soakers`. */
function gather(now: number) {
  seen.clear()
  forEachRemote((id, _pose, r) => {
    const a = r.state.act
    if (!a || a.k !== 'soak' || typeof a.o !== 'string' || typeof a.t0 !== 'number') return
    seen.add(id)
    const k = known.get(id)
    if (k && k.seat === a.o && k.t0 === a.t0 && k.left === undefined) return
    known.set(id, { id, seat: a.o, t0: a.t0 })
  })
  const me = useGame.getState().profile?.id ?? 'local'
  if (soakLive.on) {
    seen.add(me)
    const k = known.get(me)
    if (!k || k.seat !== soakLive.seat || k.t0 !== soakLive.t0 || k.left !== undefined) known.set(me, { id: me, seat: soakLive.seat, t0: soakLive.t0 })
  } else if (soakLive.left > 0 && now - soakLive.left < KEEP_MS && !known.has(me)) {
    known.set(me, { id: me, seat: soakLive.lastSeat, t0: soakLive.lastT0, left: soakLive.left })
  }
  soakers.length = 0
  for (const [id, s] of known) {
    if (!seen.has(id) && s.left === undefined) s.left = id === me && soakLive.left > 0 ? soakLive.left : now
    if (s.left !== undefined && now - s.left > KEEP_MS) {
      known.delete(id)
      continue
    }
    soakers.push(s)
  }
}

/** The ground the monkeys cross from their dens, by rays down through the physics world (near the water where nothing
 * answers; the player's kinematic capsule is skipped), and how many rays found nothing. */
function measure(world: ReturnType<typeof useRapier>['world'], rapier: ReturnType<typeof useRapier>['rapier']): { levels: MonkeyLevels; misses: number } {
  const ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  const flags = rapier.QueryFilterFlags.EXCLUDE_SENSORS | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC
  let missed = 0
  const ground = SOAK_POOLS.map((p, pi) =>
    p.dens.map((_, di) =>
      groundPoints(pi, di).map((q) => {
        const top = p.water + 3
        ray.origin.x = q.x
        ray.origin.y = top
        ray.origin.z = q.z
        const hit = world.castRay(ray, 8, true, flags)
        if (!hit) missed++
        return hit ? top - hit.timeOfImpact : p.water - 0.25
      }),
    ),
  )
  return { levels: { ground }, misses: missed }
}

/** Dev: the soakers and monkeys this World sees, and the ground it measured. */
function readout() {
  return {
    soakers: soakers.map((s) => ({ ...s })),
    monkeys: poses.map((p) => ({ key: p.key, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), walking: p.walking, scale: p.scale })),
    ground: levels?.ground.map((p) => p.map((d) => d.map((y) => +y.toFixed(3)))),
    misses,
  }
}

export default function Soakers() {
  const { world, rapier } = useRapier()

  const m = useMemo(() => {
    const mk = (geo: THREE.BufferGeometry, name: string, n: number) => {
      const im = new THREE.InstancedMesh(geo, propMaterialBare(), n)
      im.name = name
      im.count = 0
      im.visible = false
      im.frustumCulled = false
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      return im
    }
    return {
      sit: mk(monkeyProp().solid!, 'monkeys-visiting', MONKEYS.total),
      walk: mk(monkeyWalkProp().solid!, 'monkeys-visiting-walk', MONKEYS.total),
      towels: mk(towelProp().solid!, 'soak-towels', TOWELS),
    }
  }, [])
  useEffect(
    () => () => {
      m.sit.dispose()
      m.walk.dispose()
      m.towels.dispose()
    },
    [m],
  )
  useEffect(() => {
    soakDev.read = readout
    // a new physics world: measure again when someone soaks
    levels = undefined
    misses = 0
    measuredAt = -Infinity
    return () => {
      if (soakDev.read === readout) soakDev.read = null
    }
  }, [world])

  useFeatureFrame(() => {
    const now = worldNow()
    gather(now)
    if (soakers.length && (!levels || misses > 0)) {
      const t = performance.now()
      if (t - measuredAt >= REMEASURE_MS) {
        measuredAt = t
        ;({ levels, misses } = measure(world, rapier))
      }
    }
    // a monkey whose soaker was already here but who only now got a place sets out now, not mid-walk
    const opts = { levels, assigned: assignedNow, sinceOf: (key: string) => since.get(key) }
    visitingMonkeys(soakers, now, poses, opts)
    let fresh = false
    for (const key of assignedNow) {
      if (assignedPrev.has(key) || since.has(key)) continue
      const id = key.slice(0, key.lastIndexOf(':'))
      if (knownPrev.has(id)) {
        since.set(key, now)
        fresh = true
      }
    }
    for (const key of since.keys()) if (!assignedNow.has(key)) since.delete(key)
    if (fresh) visitingMonkeys(soakers, now, poses, opts)
    const swap = assignedPrev
    assignedPrev = assignedNow
    assignedNow = swap
    knownPrev.clear()
    for (const id of known.keys()) knownPrev.add(id)

    let ns = 0
    let nw = 0
    for (const p of poses) {
      const im = p.walking ? m.walk : m.sit
      _o.position.set(p.x, p.y, p.z)
      _o.rotation.set(p.tilt, p.yaw, 0, 'YXZ')
      _o.scale.setScalar(p.scale)
      _o.updateMatrix()
      im.setMatrixAt(p.walking ? nw++ : ns++, _o.matrix)
    }
    show(m.sit, ns)
    show(m.walk, nw)

    // towels on remote soakers' heads, for the soakers Players draws
    let nt = 0
    forEachRemote((id, pose) => {
      if (pose.pose !== 'soak' || nt >= TOWELS) return
      const a = remoteAnchor(id)
      if (!a || !a.visible) return
      rig.root.set(pose.pos.x, pose.pos.y - 1.6, pose.pos.z)
      rig.yaw = pose.yaw
      rig.pitch = pose.pitch
      rig.headYaw = pose.headYaw
      rig.pose = 'soak'
      rig.lean = 0
      rig.crouch = 0
      solveAvatar(rig, parts)
      _m.multiplyMatrices(parts.head, _t)
      m.towels.setMatrixAt(nt++, _m)
    })
    show(m.towels, nt)
  })

  return (
    <group name="springs-soakers">
      <primitive object={m.sit} />
      <primitive object={m.walk} />
      <primitive object={m.towels} />
    </group>
  )
}

function show(mesh: THREE.InstancedMesh, n: number) {
  mesh.count = n
  mesh.visible = n > 0
  if (n > 0) mesh.instanceMatrix.needsUpdate = true
}
