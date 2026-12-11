/**
 * The railway corridor across the mill POI's front (src/world/sectors/mill/poi.ts), measured the way
 * `__codemas.rail.conflicts(6)` and `heightDelta(14)` measure: a merged mesh by every vertex plus a 2 m grid inside
 * triangles longer than 4 m, a collider by its xz extent. Nothing the POI draws or collides with stands within 6 m of
 * the centreline or in the Elsewhere halt's reserve. Where the rail's bed moved the ground by more than 0.1 m, only
 * the lane stands, laid on the new ground; it stops 6.1–7.6 m short of the line at the crossing (h2), as the sector's
 * walk does, easing into the ground's own colour. Everything else stands on the ground the player sees, and the
 * paddock keeps its donkey, trough and hay rack inside its rails. build-sled.md item 13 and verification 7; train.md
 * §4.3 and §4.8.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildPoi, DUCKPOND, PADDOCK } from '../../src/world/sectors/mill/poi'
import { Asm } from '../../src/world/sectors/mill/asm'
import { poiToWorld } from '../../src/world/sectors/mill/anchors'
import { groundMeshH } from '../../src/world/sectors/mill/ground'
import { railBlocked, railTable, railTint, trackCoords } from '../../src/world/rail/route'
import { shapeClear } from '../../src/world/rail/clear'
import { baseHeight, groundHeight, pathMask } from '../../src/world/shape'
import { biomeColor } from '../../src/world/Ground'

// Each placement a POI group makes in its own frame (an Asm's `at` at its top level), with the lowest point of what
// it set there: a group's merged mesh can't show a prop set above the pad, which has no vertex at pad level.
type Placed = { group: string; at: readonly number[]; low: THREE.Vector3 }
const tops = new WeakMap<Asm, Omit<Placed, 'group'>[]>(), builtBy = new WeakMap<THREE.BufferGeometry, Asm>()
const { at: at0, build: build0 } = Asm.prototype
Asm.prototype.at = function (this: Asm, pos, rot, fn, scale) {
  const me = this as unknown as { stack: unknown[]; solids: THREE.BufferGeometry[]; bares: THREE.BufferGeometry[] }
  if (me.stack.length !== 1) return at0.call(this, pos, rot, fn, scale)
  const from = [me.solids.length, me.bares.length]
  at0.call(this, pos, rot, fn, scale)
  const low = new THREE.Vector3(0, Infinity, 0), q = new THREE.Vector3()
  for (const g of [...me.solids.slice(from[0]), ...me.bares.slice(from[1])]) {
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) if (q.fromBufferAttribute(p, i).y < low.y) low.copy(q)
  }
  if (low.y < Infinity) tops.set(this, [...(tops.get(this) ?? []), { at: pos, low }])
  return this
}
Asm.prototype.build = function (this: Asm) {
  const b = build0.call(this)
  for (const g of [b.prop.solid, b.bare.solid, b.prop.glow]) if (g) builtBy.set(g, this)
  return b
}
const B = buildPoi()
Object.assign(Asm.prototype, { at: at0, build: build0 })
const placed: Placed[] = B.groups.flatMap((gr) => {
  const asm = builtBy.get((gr.built.prop.solid ?? gr.built.bare.solid ?? gr.built.prop.glow)!)
  return (asm ? (tops.get(asm) ?? []) : []).map((p) => ({ ...p, group: gr.name }))
})
const w = { x: 0, z: 0 }
poiToWorld(0, 0, w)
const PAD_Y = groundHeight(w.x, w.z)

// every mesh Mill.tsx draws, with its place in the POI's frame (the donkey's head at rest; the hoist's sack unswung)
const meshes: { name: string; g: THREE.BufferGeometry; m: THREE.Matrix4 }[] = []
const I = new THREE.Matrix4()
for (const gr of B.groups)
  for (const [suffix, p] of [['', gr.built.prop], ['-bare', gr.built.bare]] as const) {
    if (p?.solid) meshes.push({ name: gr.name + suffix, g: p.solid, m: I })
    if (p?.glow) meshes.push({ name: `${gr.name}${suffix}~glow`, g: p.glow, m: I })
  }
const head = new THREE.Matrix4().compose(new THREE.Vector3(...B.donkey.pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, B.donkey.yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, 1))
meshes.push(
  { name: 'house-lights~glow', g: B.bulbs, m: I },
  { name: 'house-glass', g: B.glass, m: I },
  { name: 'donkey-head', g: B.donkey.head, m: head },
  { name: 'hoist', g: B.hoist.geo, m: new THREE.Matrix4().makeTranslation(...B.hoist.pos) },
  { name: 'race-ice', g: B.ice, m: I },
  { name: 'track', g: B.track, m: I },
)

/** A mesh's surface in world space, as the survey samples it: every vertex, plus a 2 m grid inside long triangles. */
function surface(g: THREE.BufferGeometry, m: THREE.Matrix4, each: (x: number, y: number, z: number, lx: number, lz: number) => void) {
  const pos = g.getAttribute('position')
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const emit = (p: THREE.Vector3) => {
    poiToWorld(p.x, p.z, w)
    each(w.x, p.y + PAD_Y, w.z, p.x, p.z)
  }
  for (let i = 0; i < pos.count; i++) emit(v[0].fromBufferAttribute(pos, i).applyMatrix4(m))
  const idx = g.index
  const tris = Math.floor((idx ? idx.count : pos.count) / 3)
  const q = new THREE.Vector3()
  for (let t = 0; t < tris; t++) {
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx ? idx.getX(t * 3 + k) : t * 3 + k).applyMatrix4(m)
    const len = Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0]))
    if (len <= 4) continue
    const n = Math.ceil(len / 2)
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) emit(q.set(0, 0, 0).addScaledVector(v[0], 1 - (i + j) / n).addScaledVector(v[1], i / n).addScaledVector(v[2], j / n))
  }
}

const tc = { s: 0, d: 0 }
const BAND_LO = 170, BAND_HI = 340
const theta = (x: number, z: number) => ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360

test('nothing the POI draws stands within 6 m of the centreline or in a halt\'s reserve', () => {
  const hits: string[] = []
  for (const { name, g, m } of meshes) {
    let n = 0, best = Infinity, at = ''
    surface(g, m, (x, _y, z, lx, lz) => {
      const r = Math.hypot(x, z)
      if (r < BAND_LO || r > BAND_HI) return
      trackCoords(x, z, tc)
      if (Math.abs(tc.d) >= 6 && !railBlocked(x, z, 0)) return
      n++
      if (Math.abs(tc.d) < best) [best, at] = [Math.abs(tc.d), `θ ${theta(x, z).toFixed(2)} d ${tc.d.toFixed(2)} (POI ${lx.toFixed(1)}, ${lz.toFixed(1)})`]
    })
    if (n) hits.push(`${name}: ${n} points, nearest at ${at}`)
  }
  assert.deepEqual(hits, [])
})

test('no collider of the POI stands within 6 m of the centreline or in a halt\'s reserve', () => {
  const bad: string[] = []
  for (const sh of B.cols) {
    poiToWorld(sh.x, sh.z, w)
    const shape = sh.kind === 'box' ? { kind: 'box', x: w.x, z: w.z, hx: sh.hx, hz: sh.hz } : { kind: 'cyl', x: w.x, z: w.z, r: sh.r }
    if (!shapeClear(shape, 6)) bad.push(`${sh.kind} at POI (${sh.x.toFixed(1)}, ${sh.z.toFixed(1)})`)
  }
  assert.deepEqual(bad, [])
  // the paddock's rails stand right by the halt: their colliders come in pieces of at most 4 m, each passing on its own
  const rails = B.cols.filter((s) => s.kind === 'box' && s.x > 22 && s.x < 36 && s.z > 20 && s.z < 31 && Math.abs(s.hx - 0.12) < 1e-6)
  assert.ok(rails.length >= 11, `${rails.length} rail pieces`)
  for (const s of rails) assert.ok(s.kind === 'box' && s.hz <= 2.0001, `a rail piece ${s.kind === 'box' ? (2 * s.hz).toFixed(2) : '?'} m long`)
})

test('where the rail\'s bed moved the ground, only the lane stands, laid on the new ground', () => {
  const L = railTable()
  const moved: Record<string, { n: number; dyMin: number; dyMax: number; meshOff: number }> = {}
  for (const { name, g, m } of meshes)
    surface(g, m, (x, y, z) => {
      const r = Math.hypot(x, z)
      if (r < BAND_LO || r > BAND_HI) return
      trackCoords(x, z, tc)
      let a = Math.atan2(x, -z) * (1800 / Math.PI)
      if (a < 0) a += 3600
      const i = Math.min(3599, a | 0), ad = Math.abs(tc.d)
      if (!(ad < 14 || ad < (tc.d >= 0 ? L.BOUT[i] : L.BIN[i]))) return
      const base = baseHeight(x, z)
      if (Math.abs(y - base) > 0.5) return
      const ground = groundHeight(x, z)
      if (Math.abs(ground - base) <= 0.1) return
      const e = (moved[name] ??= { n: 0, dyMin: Infinity, dyMax: -Infinity, meshOff: 0 })
      e.n++
      e.dyMin = Math.min(e.dyMin, y - ground)
      e.dyMax = Math.max(e.dyMax, y - ground)
      e.meshOff = Math.max(e.meshOff, Math.abs(y - (groundMeshH(x, z) + 0.03)))
    })
  assert.deepEqual(Object.keys(moved), ['track'])
  const t = moved.track
  assert.ok(t.n >= 12, `the lane reaches the lifted ground (${t.n} points)`)
  // it follows the ground the player sees (the 4 m mesh) and so stays within 0.1 m of groundHeight, as the rail's other
  // paths do (rail-notes: dy 0.03–0.06)
  assert.ok(t.meshOff < 0.002, `the lane lies 3 cm over the rendered ground (off by ${t.meshOff.toFixed(3)})`)
  assert.ok(t.dyMin > -0.1 && t.dyMax < 0.1, `the lane's dy ${t.dyMin.toFixed(2)}…${t.dyMax.toFixed(2)}`)
})

test('the lane runs on to 6.1–7.6 m short of the crossing, eased into the ground\'s own colour', () => {
  const pos = B.track.getAttribute('position'), col = B.track.getAttribute('color')
  let nearest = Infinity, k = -1
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i), lz = pos.getZ(i)
    if (lz < 25 || Math.abs(lx) > 3) continue
    poiToWorld(lx, lz, w)
    trackCoords(w.x, w.z, tc)
    if (Math.abs(tc.d) < nearest) [nearest, k] = [Math.abs(tc.d), i]
  }
  assert.ok(nearest >= 6.1 && nearest < 7.6, `the lane's nearest point to the centreline is at d ${nearest.toFixed(2)}`)
  // its end row is the colour of the ground as drawn under it, so it leaves no seam against the spoke path at its
  // vertices (corridor-poi review: ΔE about 10 against a fixed snow white). Ground.tsx colours only its 4 m grid's
  // vertices (the biome's, worn toward the trodden paths' grey, the rail's ballast tinted in), and the GPU blends them
  // across each cell's two triangles, split along a + b = 1: the path is narrower than a cell, so the colour at the
  // point itself is up to ΔE 6.9 off what's drawn there (review of corridor-poi-lows). Each row is 4 vertices, the
  // front lane's first.
  const trodden = new THREE.Color('#c9c6dc'), ballast = new THREE.Color('#6d655c')
  const atVertex = (x: number, z: number, out: THREE.Color) => {
    biomeColor(x, z, out).lerp(trodden, pathMask(x, z) * 0.7)
    const rt = railTint(x, z)
    return rt > 0 ? out.lerp(ballast, rt * 0.55) : out
  }
  const corner = new THREE.Color()
  const ground = (x: number, z: number, out: THREE.Color) => {
    const i = Math.floor(x / 4), j = Math.floor(z / 4), a = x / 4 - i, b = z / 4 - j
    const tri: [number, number, number][] = a + b <= 1
      ? [[i, j, 1 - a - b], [i + 1, j, a], [i, j + 1, b]]
      : [[i + 1, j + 1, a + b - 1], [i, j + 1, 1 - a], [i + 1, j, 1 - b]]
    out.setRGB(0, 0, 0)
    for (const [ci, cj, wt] of tri) {
      atVertex(ci * 4, cj * 4, corner)
      out.r += corner.r * wt
      out.g += corner.g * wt
      out.b += corner.b * wt
    }
    return out
  }
  const g = new THREE.Color(), c = new THREE.Color()
  const off = (i: number) => {
    poiToWorld(pos.getX(i), pos.getZ(i), w)
    ground(w.x, w.z, g)
    c.setRGB(col.getX(i), col.getY(i), col.getZ(i))
    return Math.hypot(c.r - g.r, c.g - g.g, c.b - g.b)
  }
  const row = k - (k % 4)
  for (let i = row; i < row + 4; i++) assert.ok(off(i) < 0.005, `the end row's vertex ${i - row} is ${off(i).toFixed(3)} off the ground's colour`)
  // and further in it is the lane's own trodden tone, not the ground's
  let lane = 0, n = 0
  for (let i = 0; i < pos.count; i++)
    if (pos.getZ(i) > 22 && pos.getZ(i) < 28 && Math.abs(pos.getX(i)) < 1) {
      lane = Math.max(lane, off(i))
      n++
    }
  assert.ok(n >= 4 && lane > 0.1, `the lane at z 22–28 stands out from the ground (${lane.toFixed(3)}, ${n} points)`)
})

test('the paddock keeps the donkey, its trough and hay rack inside its rails', () => {
  const { x0, x1, z0, z1 } = PADDOCK
  // every collider in the paddock bar its rails (hx 0.12), each corner more than 0.15 m inside the rails' line
  const inside = B.cols.filter((s) => s.kind === 'box' && s.x > x0 - 3 && s.x < x1 + 3 && s.z > z0 - 3 && s.z < z1 + 3 && Math.abs(s.hx - 0.12) > 1e-6)
  assert.equal(inside.length, 3, `${inside.length} colliders in and round the paddock besides its rails`)
  const v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  for (const s of inside) {
    if (s.kind !== 'box') continue
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set(a * s.hx, 0, b * s.hz).applyAxisAngle(up, s.ry ?? 0)
      const x = s.x + v.x, z = s.z + v.z
      assert.ok(x > x0 + 0.15 && x < x1 - 0.15 && z > z0 + 0.15 && z < z1 - 0.15, `a corner of the box at (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) stands at (${x.toFixed(2)}, ${z.toFixed(2)})`)
    }
  }
  // the donkey's head, at rest, stays in too: every vertex of it more than 0.1 m inside
  const p = new THREE.Vector3(), hp = B.donkey.head.getAttribute('position')
  for (let i = 0; i < hp.count; i++) {
    p.fromBufferAttribute(hp, i).applyMatrix4(head)
    assert.ok(p.x > x0 + 0.1 && p.x < x1 - 0.1 && p.z > z0 + 0.1 && p.z < z1 - 0.1, `the donkey's head reaches (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`)
  }
})

test('everything the POI stands on the ground stands on the ground the player sees', () => {
  // every vertex at its group's foot (y ≤ 5 mm over the pad) against the rendered ground (groundMeshH, the 4 m mesh):
  // nothing floats over it by more than 2 cm, and nothing but a tree's trunk is sunk more than 0.35 m into it (the
  // posts and sills go in a little by design; a tree's base sinks where its pad is sloped, the most 0.6 m: the oak
  // behind the paddock, at POI (31.3, 19.2))
  const bad: string[] = []
  for (const { name, g, m } of meshes) {
    if (name.includes('~glow') || name === 'track' || name === 'race-ice') continue
    let float = -Infinity, sunk = Infinity, fAt = '', sAt = ''
    const pos = g.getAttribute('position')
    const q = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      q.fromBufferAttribute(pos, i).applyMatrix4(m)
      if (q.y > 0.005) continue
      poiToWorld(q.x, q.z, w)
      const off = PAD_Y + q.y - groundMeshH(w.x, w.z)
      if (off > float) [float, fAt] = [off, `(${q.x.toFixed(1)}, ${q.z.toFixed(1)})`]
      if (off < sunk) [sunk, sAt] = [off, `(${q.x.toFixed(1)}, ${q.z.toFixed(1)})`]
    }
    if (float > 0.02) bad.push(`${name} floats ${float.toFixed(3)} m at POI ${fAt}`)
    if (!name.startsWith('trees') && sunk < -0.35) bad.push(`${name} sinks ${(-sunk).toFixed(3)} m at POI ${sAt}`)
  }
  assert.deepEqual(bad, [])
})

test('and nothing the POI sets on the pad floats over that ground', () => {
  // each placement in a group's own frame, by its lowest point, wherever that is within 0.5 m over the ground: the
  // test above reads only vertices at pad level, so the pond's bench set 0.1 m up, or the sledge 0.05 m, passed every
  // test (review of corridor-poi-lows). What stands on the pond's ice stands over the ground by the ice.
  const bad: string[] = []
  let n = 0
  for (const p of placed) {
    poiToWorld(p.low.x, p.low.z, w)
    const off = PAD_Y + p.low.y - groundMeshH(w.x, w.z)
    if (off > 0.5 || ((p.low.x - DUCKPOND.x) / DUCKPOND.rx) ** 2 + ((p.low.z - DUCKPOND.z) / DUCKPOND.rz) ** 2 < 1) continue
    n++
    if (off > 0.02) bad.push(`${p.group}: what's set at [${p.at.map((v) => v.toFixed(2))}] floats ${off.toFixed(3)} m at POI (${p.low.x.toFixed(1)}, ${p.low.z.toFixed(1)})`)
  }
  assert.deepEqual(bad, [])
  assert.ok(n >= 60, `${n} placements checked`)
})
