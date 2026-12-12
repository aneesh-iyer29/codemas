/**
 * Dev only: `__codemas.castle` for shots and checks (build-castle.md's verification), and `?castle=pillars|peak`.
 * Loaded from the entry's boot in dev builds. The World leaves its physics world and scene on `window.__castleDev` for
 * the ray and shape checks: a global, not a call into this module, because after an edit Vite can load a second copy
 * of it under another ?t=, and a handover would reach the wrong one. Nothing here ships. Castle-local metres, heights
 * above the hall's floor.
 *
 * - `pillars()`: each pillar's collider (castle-local and world), and its step and gap from the last.
 * - `face()`: the pile: its yaw (and the yaw that faces P6), the slot's floor corners and the face's normal in world terms.
 * - `local()`: the player's feet (castle-local, and in the pile's leaning frame), grounded, the last frame's vy.
 * - `ceiling()`: from the head at each pillar's top and along a jump off P6 at the hole, rays straight up against the
 *   colliders and against the drawn castle: what each meets first and how far up.
 * - `slotEmpty()`: the colliders inside the slot's volume (a Rapier shape query): should be none.
 * - `go(where)`: 'pillars' (inside the doors, looking along the line), 'climb' (on the floor before P1, facing it),
 *   'peak' (on P6's top, facing the hole), 'hole' (in front of the face, looking into the hole), 'back' (on the floor
 *   by the pile, looking back along the line).
 * - `climb()`: from 'climb', hop onto P1 and on up to P6, jumping from each top's middle and letting go of forward over
 *   the next one's middle; each landing, and the highest head against `ceiling()`.
 * - `walkOff({ touch, jump })`: from 'peak', walk (or jump) straight at the hole until the player rests; the path every
 *   50 ms (t, feet y, distance in front of the face, height up the face, across), the lowest point, where the feet
 *   crossed the face, where it came to rest, `slotEmpty()`, and the soft landing: falls caught, puffs and toasts.
 * - `soft({ hold, clear })`: `hold` freezes the next puff at that age (s) for a shot (0 lets it run out), `clear`
 *   forgets this session's toast so the next caught fall shows it again. Returns what has been caught so far.
 * `?castle=pillars` or `?castle=peak` runs `go` once the world is ready.
 */
import * as THREE from 'three'
import type { useRapier } from '@react-three/rapier'
import { scriptInput, teleportPlayer } from '../../activity'
import { player } from '../../lib/runtime'
import { useGame } from '../../lib/store'
import { HALL, PILE, pilePieces, pileToCastle, pillarCol, PILLARS, type V3 } from '../../world/sectors/castle/hall'
import { CASTLE, castleToWorld, walkYaw } from './place'
import { castle } from './state'

type Rapier = ReturnType<typeof useRapier>
/** What the castle World left for these checks (null while it isn't mounted). */
type Ctx = { rapier: Rapier; scene: THREE.Scene }
const ctx = (): Ctx | null => (window as unknown as { __castleDev?: Ctx }).__castleDev ?? null

const r2 = (v: number) => Math.round(v * 100) / 100
/** The 'Soft landing' toasts shown since install (by id), and how many times install ran. */
const softIds = new Set<number>()
let installs = 0
const r3 = (v: number) => Math.round(v * 1000) / 1000
const w3 = (v: THREE.Vector3) => [r2(v.x), r2(v.y), r2(v.z)]
const _v = new THREE.Vector3()
const P6i = PILLARS.length - 1

/** Castle-local (y above the hall floor) → world. */
const hallToWorld = (x: number, y: number, z: number, out = new THREE.Vector3()) => castleToWorld(x, y + HALL.F, z, out)

type DevApi = { onTick: (cb: (dt: number) => void) => () => void }
const dev = () => (window as unknown as { __codemas: DevApi }).__codemas

/** Runs `step` at the top of every tick until it returns true, or for `max` s of game time. Resolves with the time taken. */
function run(step: (dt: number, t: number) => boolean | void, max = 6): Promise<number> {
  return new Promise((resolve) => {
    let t = 0
    const off = dev().onTick((dt) => {
      t += dt
      let done = false
      try {
        done = !!step(dt, t)
      } catch (e) {
        console.error(e)
        done = true
      }
      if (done || t > max) {
        off()
        resolve(t)
      }
    })
  })
}

/** Waits until the player has stood still on the ground for `s` seconds. */
const settle = (s = 0.4) => {
  let still = 0
  return run((dt) => {
    still = player.grounded && player.speed < 0.3 ? still + dt : 0
    return still >= s
  }, 4)
}

function pillars() {
  return PILLARS.map((p, i) => {
    const c = pillarCol(i), prev = i ? pillarCol(i - 1) : null
    return {
      i: i + 1,
      local: [p.x, r2(c.top), p.z],
      world: w3(hallToWorld(p.x, c.top, p.z, _v)),
      r: r2(c.r),
      step: prev ? r2(c.top - prev.top) : null,
      gap: i ? r2(Math.hypot(p.x - PILLARS[i - 1].x, p.z - PILLARS[i - 1].z) - p.r - PILLARS[i - 1].r) : null,
    }
  })
}

function face() {
  const { slot, ZF } = PILE
  const P6 = PILLARS[P6i]
  const pt = (x: number, y: number, z: number) => w3(hallToWorld(...pileToCastle(x, y, z), _v))
  const n = pileToCastle(0, 0, 1)
  return {
    pile: [r2(PILE.x), r2(PILE.z)],
    yawDeg: r2((PILE.yaw * 180) / Math.PI),
    facesP6Deg: r2((Math.atan2(P6.x - PILE.x, P6.z - PILE.z) * 180) / Math.PI),
    D: PILE.D,
    tiltDeg: r2((PILE.tilt * 180) / Math.PI),
    slot: { ...slot, floorL: pt(-slot.hw, slot.y, ZF), floorR: pt(slot.hw, slot.y, ZF), roofL: pt(-slot.hw, slot.y + slot.h, ZF) },
    normal: [r3(n[0] - PILE.x), r3(n[1]), r3(n[2] - PILE.z)],
  }
}

function local() {
  return {
    near: castle.near,
    feet: castle.feet.map(r2),
    pile: castle.pile.map(r2),
    grounded: player.grounded,
    vy: r2(castle.vy),
    yawDeg: r2(((player.yaw - CASTLE.yaw) * 180) / Math.PI),
  }
}

/** The first collider straight up from (castle-local, y above the hall floor), and the first drawn castle surface. */
function upFrom(x: number, y: number, z: number) {
  const out: { collider: number | null; colliderName?: string; drawn: number | null; drawnName?: string } = { collider: null, drawn: null }
  const o = hallToWorld(x, y, z)
  const phys = ctx()?.rapier
  if (phys) {
    const { world, rapier, colliderStates } = phys
    const ray = new rapier.Ray({ x: o.x, y: o.y, z: o.z }, { x: 0, y: 1, z: 0 })
    const hit = world.castRay(ray, 40, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC)
    if (hit) {
      out.collider = r2(hit.timeOfImpact)
      let ob: THREE.Object3D | null | undefined = colliderStates.get(hit.collider.handle)?.object
      while (ob && !ob.name) ob = ob.parent
      out.colliderName = ob?.name
    }
  }
  const castleGroup = ctx()?.scene.getObjectByName('ice-castle')
  if (castleGroup) {
    const rc = new THREE.Raycaster(o, new THREE.Vector3(0, 1, 0), 0, 40)
    const hits = rc.intersectObject(castleGroup, true).filter((h) => h.object.visible && !h.object.name.startsWith('air-'))
    if (hits[0]) {
      out.drawn = r2(hits[0].distance)
      out.drawnName = hits[0].object.name
    }
  }
  return out
}

/** The head (feet + 1.76) at each pillar's top, standing and at a jump's top, and along a jump off P6 at the hole. */
function ceiling() {
  const HEAD = 1.76, JUMP_TOP = 81 / 52
  const tops = PILLARS.map((p, i) => {
    const y = pillarCol(i).top + 0.05 + JUMP_TOP + HEAD
    return { at: `P${i + 1} jump`, head: r2(y), ...upFrom(p.x, y, p.z) }
  })
  // a jump off P6's middle at walking speed toward the pile: the head every 0.5 m along it
  const P6 = PILLARS[P6i]
  const dx = PILE.x - P6.x, dz = PILE.z - P6.z, len = Math.hypot(dx, dz)
  const arc = []
  for (let s = 0; s <= 6; s += 0.5) {
    const t = s / 9
    const y = pillarCol(P6i).top + 0.05 + 9 * t - 13 * t * t + HEAD
    arc.push({ at: `P6 jump s=${s}`, head: r2(y), ...upFrom(P6.x + (dx / len) * s, y, P6.z + (dz / len) * s) })
  }
  const all = [...tops, ...arc]
  const least = (k: 'collider' | 'drawn') => Math.min(...all.map((a) => a[k] ?? Infinity))
  return { leastCollider: r2(least('collider')), leastDrawn: r2(least('drawn')), rays: all }
}

/** The slot's volume (in front of the pocket's back, 1 cm in from each side, 0.3 m out past the face): colliders inside. */
function slotEmpty() {
  const phys = ctx()?.rapier
  if (!phys) return { error: 'no physics (the castle World is not mounted)' }
  const { world, rapier, colliderStates } = phys
  const { slot, ZF } = PILE
  const zc = ZF - slot.d / 2 + 0.15
  const c = hallToWorld(...pileToCastle(0, slot.y + slot.h / 2, zc))
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PILE.tilt, CASTLE.yaw + PILE.yaw, 0, 'YXZ'))
  const shape = new rapier.Cuboid(slot.hw - 0.01, slot.h / 2 - 0.01, slot.d / 2 + 0.15 - 0.01)
  const found: string[] = []
  world.intersectionsWithShape({ x: c.x, y: c.y, z: c.z }, { x: q.x, y: q.y, z: q.z, w: q.w }, shape, (col) => {
    let ob: THREE.Object3D | null | undefined = colliderStates.get(col.handle)?.object
    while (ob && !ob.name) ob = ob.parent
    found.push(`${ob?.name ?? '?'}#${col.handle}`)
    return true
  }, rapier.QueryFilterFlags.EXCLUDE_SENSORS | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC)
  return { colliders: found.length, found, centre: w3(c), pieces: pilePieces().length }
}

/** Puts the player's feet at a castle-local point (y above the hall floor), walking along (dx, dz). */
function stand(x: number, y: number, z: number, dx: number, dz: number) {
  return teleportPlayer(hallToWorld(x, y, z), walkYaw(dx, dz))
}

function go(where: string) {
  const P6 = PILLARS[P6i], P1 = PILLARS[0]
  const toPile: [number, number] = [PILE.x - P6.x, PILE.z - P6.z]
  scriptInput(null)
  // inside the doors, looking at the middle of the line
  if (where === 'pillars') return stand(0, 0.02, HALL.Z1 - 1.6, (P1.x + P6.x) / 2, P1.z - (HALL.Z1 - 1.6))
  if (where === 'climb') return stand(P1.x - 2.6, 0.02, P1.z, 1, 0)
  if (where === 'peak') return stand(P6.x, pillarCol(P6i).top + 0.06, P6.z, ...toPile)
  if (where === 'hole') {
    const [x, , z] = pileToCastle(0, 0, PILE.ZF + 3.2, [0, 0, 0], false)
    return stand(x, 0.02, z, ...toPile)
  }
  if (where === 'back') {
    const [x, , z] = pileToCastle(3.6, 0, PILE.ZF + 0.8, [0, 0, 0], false)
    return stand(x, 0.02, z, -toPile[0], -toPile[1])
  }
  return false
}

const feetLocal = (): V3 => [castle.feet[0], castle.feet[1], castle.feet[2]]

async function climb() {
  go('climb')
  await settle(0.5)
  const hops: Record<string, unknown>[] = []
  let maxHead = -Infinity
  for (let i = 0; i < PILLARS.length; i++) {
    const p = PILLARS[i], top = pillarCol(i).top
    const f0 = feetLocal()
    const dx = p.x - f0[0], dz = p.z - f0[2]
    player.yaw = walkYaw(dx, dz)
    let phase: 'jump' | 'fly' | 'down' = 'jump'
    let air = 0
    const t = await run((dt) => {
      const f = feetLocal()
      maxHead = Math.max(maxHead, f[1] + 1.76)
      if (phase === 'jump') {
        scriptInput({ moveY: 1, primary: true })
        if (!player.grounded) {
          scriptInput({ primary: false })
          phase = 'fly'
        }
        return false
      }
      air += dt
      const ex = p.x - f[0], ez = p.z - f[2]
      // let go of forward over the next top's middle (or once past it)
      if (phase === 'fly' && (Math.hypot(ex, ez) < 0.25 || ex * dx + ez * dz < 0)) {
        scriptInput({ moveY: 0 })
        phase = 'down'
      }
      if (player.grounded && air > 0.1) {
        scriptInput({ moveY: 0 })
        return true
      }
    }, 3)
    await settle(0.25)
    const f = feetLocal()
    hops.push({ hop: i + 1, feetY: r3(f[1]), standsAt: r3(top + 0.05), onTop: Math.abs(f[1] - (top + 0.05)) < 0.08, fromMiddle: r2(Math.hypot(p.x - f[0], p.z - f[2])), air: r2(air), t: r2(t) })
  }
  scriptInput(null)
  const c = ceiling()
  return { hops, allTops: hops.every((h) => h.onTop), maxHead: r2(maxHead), leastCollider: c.leastCollider, leastDrawn: c.leastDrawn }
}

function inSlot(lp: V3) {
  const { slot, ZF } = PILE
  return Math.abs(lp[0]) <= slot.hw && lp[1] >= slot.y - 0.06 && lp[1] <= slot.y + slot.h && lp[2] <= ZF && lp[2] >= ZF - slot.d - 0.05
}

/**
 * `toward` walks along another castle-local direction instead of at the hole (to see where the walker lets go of P6's
 * rim), `every` samples the path that often (0: every tick), `max` stops after that many seconds.
 */
async function walkOff(o: { touch?: boolean; jump?: boolean; toward?: [number, number]; every?: number; max?: number } = {}) {
  go('peak')
  await settle(0.6)
  if (o.toward) player.yaw = walkYaw(o.toward[0], o.toward[1])
  const P6 = PILLARS[P6i]
  const every = o.every ?? 0.05
  const path: number[][] = []
  let next = 0, lowest = Infinity, air = false, crossed: Record<string, number> | null = null, landed: Record<string, unknown> | null = null
  let still = 0, everInSlot = false, fall = 0
  const c0 = castle.caught, p0 = castle.puffs, s0 = softIds.size
  scriptInput({ moveY: 1, touch: !!o.touch, primary: !!o.jump })
  const t = await run((dt, t) => {
    const f = feetLocal(), lp = castle.pile
    if (t >= next) {
      // t, feet y, in front of the face, up the face, across it, grounded, from P6's centre
      path.push([r3(t), r3(f[1]), r2(lp[2] - PILE.ZF), r2(lp[1]), r2(lp[0]), player.grounded ? 1 : 0, r3(Math.hypot(f[0] - P6.x, f[2] - P6.z))])
      next = every > 0 ? next + every : t
    }
    if (!player.grounded) {
      air = true
      if (o.jump) scriptInput({ primary: false })
    }
    lowest = Math.min(lowest, f[1])
    if (!landed) fall = Math.max(fall, -castle.vy)
    if (!crossed && lp[2] <= PILE.ZF) crossed = { t: r2(t), y: r2(f[1]), up: r2(lp[1]), across: r2(lp[0]), vy: r2(castle.vy) }
    if (inSlot(lp)) everInSlot = true
    if (air && player.grounded && !landed) {
      landed = { t: r2(t), feet: f.map(r2), pile: [lp[0], lp[1], lp[2]].map(r2), inSlot: inSlot(lp), fall: r2(fall) }
      if (o.jump) scriptInput({ moveY: 0 })
    }
    still = landed && player.grounded && player.speed < 0.3 ? still + dt : 0
    return still > 0.4
  }, o.max ?? 5)
  scriptInput(null)
  const f = feetLocal(), lp = castle.pile
  const soft = { caught: castle.caught - c0, puffs: castle.puffs - p0, toasts: softIds.size - s0, last: castle.last && { kind: castle.last.kind, drop: r2(castle.last.drop) } }
  return { touch: !!o.touch, jump: !!o.jump, t: r2(t), lowest: r2(lowest), crossed, landed, rest: { feet: f.map(r2), pile: [lp[0], lp[1], lp[2]].map(r2), inSlot: inSlot([lp[0], lp[1], lp[2]]) }, everInSlot, slot: slotEmpty(), soft, path }
}

function soft(o: { hold?: number; clear?: boolean } = {}) {
  if (o.hold !== undefined) castle.freeze = o.hold
  if (o.clear) sessionStorage.removeItem('codemas:castle:soft-landing')
  const puff = ctx()?.scene.getObjectByName('castle-puff') as THREE.InstancedMesh | undefined
  const showing = useGame.getState().toasts.filter((t) => t.title === 'Soft landing').length
  return { caught: castle.caught, puffs: castle.puffs, toasts: softIds.size, showing, installs, last: castle.last, hold: castle.freeze, live: puff?.count ?? null, toastSeen: sessionStorage.getItem('codemas:castle:soft-landing') }
}

const api = { pillars, face, local, ceiling, slotEmpty, go, climb, walkOff, soft }

export function install() {
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  w.__codemas = { ...w.__codemas, castle: api }
  if (installs++) return
  useGame.subscribe((st) => {
    for (const t of st.toasts) if (t.title === 'Soft landing') softIds.add(t.id)
  })
  const q = new URLSearchParams(location.search).get('castle')
  if (q !== 'pillars' && q !== 'peak') return
  const place = () => {
    // the hall's colliders come with the world; wait for it, then a moment for the first physics step
    setTimeout(() => go(q), 300)
  }
  if (useGame.getState().worldReady) place()
  else {
    const off = useGame.subscribe((s) => {
      if (!s.worldReady) return
      off()
      place()
    })
  }
}
