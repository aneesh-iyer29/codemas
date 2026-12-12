/**
 * The soft landing (build-castle.md P0 6): the detector World.tsx runs every frame (src/features/castle/landing.ts) on
 * paths a player makes in the hall, and the snow puff it throws (puff.ts). A walk off P6 into the slot and a jump off
 * P6 onto the pile are caught once each; a hop on the pile, a fall to the floor beside it, a jump between pillars and
 * a teleport into the slot are not; a jump into the slot from the floor still puffs, under the toast's drop.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { castleToPile, PILE, pileToCastle, pillarCol, PILLARS, type V3 } from '../../src/world/sectors/castle/hall.ts'
import { inSlot, type Landing, LandingWatch, MIN_DROP, onPile } from '../../src/features/castle/landing.ts'
import { Puff, PUFF_MAX, PUFF_REDUCED } from '../../src/features/castle/puff.ts'
import { surfaceAt, TOP, WALKER } from './sim.ts'

/** P6 and P5: where they stand (PILLARS) and their colliders' radius and top (pillarCol). */
const P6 = { ...PILLARS[PILLARS.length - 1], ...pillarCol(PILLARS.length - 1) }
const P5 = { ...PILLARS[PILLARS.length - 2], ...pillarCol(PILLARS.length - 2) }
const { tilt, slot, ZF, D } = PILE
/** P6's centre from the pile's origin, along its yaw-only z (the line the face looks along). */
const L = D - slot.y * Math.sin(tilt) + ZF * Math.cos(tilt)

/** Runs castle-local feet positions (and grounded) through a fresh watch: every landing it reports. */
function watchPath(path: { f: V3; grounded: boolean }[]): Landing[] {
  const w = new LandingWatch()
  const lp: V3 = [0, 0, 0]
  const out: Landing[] = []
  for (const p of path) {
    castleToPile(p.f[0], p.f[1], p.f[2], lp)
    const ev = w.step(p.f, lp, p.grounded)
    if (ev) out.push(ev)
  }
  return out
}

/** A point on the line from P6 to the pile, `s` metres from P6's centre, the feet `b` above the hall floor. */
const onLine = (s: number, b: number): V3 => pileToCastle(0, b, L - s, [0, 0, 0], false)

/** The slot floor's height under feet on the line (the sill's top, leaning with the face). */
function slotFloorAt(s: number): number {
  const z0 = L - s
  // leaning y = slot.y on the sill: y = yl·c + zl·s with zl from z0 = −yl·s + zl·c
  const c = Math.cos(tilt), sn = Math.sin(tilt)
  const zl = (z0 + slot.y * sn) / c
  return slot.y * c + zl * sn + WALKER.OFFSET
}

/**
 * A walk off P6 at the hole: on its top to the rim's release (0.42 past the edge), then falling from the walker's
 * grounded −1 m/s (as sim.ts and Player.tsx) until the slot's floor.
 */
function walkOffPath(fps: number): { f: V3; grounded: boolean }[] {
  const dt = 1 / fps, out: { f: V3; grounded: boolean }[] = []
  let s = 0, b = TOP, vy = 0, air = false
  for (let k = 0; k < fps * 3; k++) {
    if (!air && s > P6.r + 0.42) {
      air = true
      vy = -1
    }
    if (air) {
      const vy0 = vy
      vy -= WALKER.G * dt
      b += (vy0 + vy) * 0.5 * dt
    }
    const lp = castleToPile(...onLine(s, b), [0, 0, 0])
    const floor = inSlot(lp) ? slotFloorAt(s) : 0
    if (air && b <= floor) {
      b = floor
      out.push({ f: onLine(s, b), grounded: true })
      // standing in the slot a moment
      for (let j = 0; j < fps; j++) out.push({ f: onLine(s, b), grounded: true })
      return out
    }
    out.push({ f: onLine(s, b), grounded: !air })
    // the pocket's back stops the walker
    if (!inSlot(lp) || lp[2] > ZF - slot.d + WALKER.R + 0.2) s += WALKER.WALK * dt
  }
  throw new Error('the walk-off never came down')
}

/** A jump off P6's centre at the hole, at the walker's speed, until it comes down on the pile (sim.ts surfaceAt). */
function jumpOffPath(fps: number): { f: V3; grounded: boolean }[] {
  const dt = 1 / fps, out: { f: V3; grounded: boolean }[] = [{ f: onLine(0, TOP), grounded: true }]
  let s = 0, b = TOP, vy = WALKER.JUMP
  for (let k = 0; k < fps * 3; k++) {
    const vy0 = vy
    vy -= WALKER.G * dt
    s += WALKER.WALK * dt
    b += (vy0 + vy) * 0.5 * dt
    const under = surfaceAt(s).h + WALKER.OFFSET
    if (vy < 0 && b <= under) {
      for (let j = 0; j < fps; j++) out.push({ f: onLine(s, under), grounded: true })
      return out
    }
    out.push({ f: onLine(s, b), grounded: false })
  }
  throw new Error('the jump never came down')
}

/** A straight jump from castle-local `from` (feet) moving at `v` (castle x, z per s), landing on `land(x, z)`. */
function jumpPath(from: V3, v: [number, number], land: (x: number, z: number) => number, fps = 60): { f: V3; grounded: boolean }[] {
  const dt = 1 / fps, out: { f: V3; grounded: boolean }[] = [{ f: [...from] as V3, grounded: true }]
  let [x, b, z] = from, vy = WALKER.JUMP
  for (let k = 0; k < fps * 3; k++) {
    const vy0 = vy
    vy -= WALKER.G * dt
    x += v[0] * dt
    z += v[1] * dt
    b += (vy0 + vy) * 0.5 * dt
    const h = land(x, z)
    if (vy < 0 && b <= h) {
      for (let j = 0; j < fps; j++) out.push({ f: [x, h, z], grounded: true })
      return out
    }
    out.push({ f: [x, b, z], grounded: false })
  }
  throw new Error('the jump never came down')
}

test('a walk off P6 into the slot is caught once, as a slot entry with the toast drop', () => {
  for (const fps of [30, 60, 120]) {
    const caught = watchPath(walkOffPath(fps))
    assert.equal(caught.length, 1, `${fps} fps: ${JSON.stringify(caught)}`)
    assert.equal(caught[0].kind, 'slot')
    assert.ok(caught[0].drop >= MIN_DROP + 1.5, `${fps} fps: drop ${caught[0].drop}`)
  }
})

test('a jump off P6 onto the pile is caught once, as a pile landing', () => {
  for (const fps of [30, 60, 120]) {
    const caught = watchPath(jumpOffPath(fps))
    assert.equal(caught.length, 1, `${fps} fps: ${JSON.stringify(caught)}`)
    assert.equal(caught[0].kind, 'pile')
    assert.ok(caught[0].drop >= MIN_DROP && caught[0].drop < 4, `${fps} fps: drop ${caught[0].drop}`)
  }
})

test('what the pile does not catch: a hop on its top, the floor beside it, a pillar, a teleport', () => {
  // a hop straight up and down on the pile's crest (behind the face's top)
  const crest = jumpOffPath(60).at(-1)!.f
  assert.ok(onPile(crest), `the crest ${crest} is on the pile`)
  assert.deepEqual(watchPath(jumpPath(crest, [0, 0], () => crest[1])), [])
  // off P6's side, toward the hall's middle, down to the floor
  assert.deepEqual(watchPath(jumpPath([P6.x, TOP, P6.z], [0, WALKER.WALK], () => WALKER.OFFSET)), [])
  // a jump back from P6 down to P5's top: a 2.6 m drop, but not onto the pile
  const toP5 = jumpPath([P6.x, TOP, P6.z], [-(P6.x - P5.x) / 0.95, 0], (x, z) => (Math.hypot(x - P5.x, z - P5.z) < P5.r ? P5.top + WALKER.OFFSET : WALKER.OFFSET))
  assert.ok(toP5.at(-1)!.f[1] > P5.top, 'the jump comes down on P5')
  assert.deepEqual(watchPath(toP5), [])
  // standing by the doors, then put straight into the slot: no fall, no puff
  const inside = walkOffPath(60).at(-1)!.f
  const tp = [{ f: [0, WALKER.OFFSET, -5] as V3, grounded: true }, ...Array.from({ length: 30 }, () => ({ f: inside, grounded: true }))]
  assert.deepEqual(watchPath(tp), [])
})

test('a jump into the slot from the floor puffs, under the toast drop', () => {
  // from the floor 1.6 m in front of the face, at a walk that comes down inside the slot
  const from = onLine(D - 1.6, WALKER.OFFSET)
  const dir = onLine(D - 0.6, WALKER.OFFSET)
  const n = Math.hypot(dir[0] - from[0], dir[2] - from[2])
  const v: [number, number] = [((dir[0] - from[0]) / n) * 3.5, ((dir[2] - from[2]) / n) * 3.5]
  const lp: V3 = [0, 0, 0]
  const path = jumpPath(from, v, (x, z) => {
    castleToPile(x, 1, z, lp)
    return inSlot(lp) ? 0.9 : WALKER.OFFSET
  })
  const caught = watchPath(path)
  assert.equal(caught.length, 1, JSON.stringify(caught))
  assert.equal(caught[0].kind, 'slot')
  assert.ok(caught[0].drop < MIN_DROP, `drop ${caught[0].drop}`)
})

/** A repeatable random. */
function lcg(seed = 7) {
  let x = seed
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296)
}

test('the puff: 24 chunks (10 with reduced motion), off the floor, gone within about a second, in budget', () => {
  for (const [reduced, spread] of [[false, undefined], [true, undefined], [false, { w: 0.45, h: 0.75 }]] as const) {
    const puff = new Puff(new THREE.MeshBasicMaterial(), lcg())
    const tris = puff.mesh.geometry.getAttribute('position').count / 3
    assert.ok(tris * PUFF_MAX <= 2000, `${tris * PUFF_MAX} triangles`)
    assert.equal(puff.live, 0)
    puff.burst(0, 1, 0, { floor: 0.5, out: { x: 1, z: 0 }, spread, strength: 1, reduced })
    assert.equal(puff.live, reduced ? PUFF_REDUCED : PUFF_MAX)
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
    let t = 0, low = Infinity, far = 0
    while (puff.live > 0 && t < 3) {
      puff.step(1 / 60)
      t += 1 / 60
      for (let i = 0; i < puff.live; i++) {
        puff.mesh.getMatrixAt(i, m)
        m.decompose(p, q, s)
        if (s.x > 0) {
          low = Math.min(low, p.y)
          far = Math.max(far, Math.hypot(p.x, p.z))
        }
      }
    }
    assert.equal(puff.live, 0, `still ${puff.live} live at ${t}`)
    assert.ok(t <= (reduced ? 0.75 : 1.2), `${reduced ? 'reduced' : 'full'}: ${t.toFixed(2)} s`)
    assert.ok(low >= 0.5, `a chunk at ${low}, under the floor`)
    assert.ok(far > 0.5 && far < 3.5, `thrown ${far.toFixed(2)} m`)
    // stepping between bursts does nothing
    puff.step(1 / 60)
    assert.equal(puff.live, 0)
  }
})
