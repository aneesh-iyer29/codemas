/**
 * The railway corridor across the mill POI's front (src/world/sectors/mill/poi.ts), measured the way
 * `__codemas.rail.conflicts(6)` and `heightDelta(14)` measure: a merged mesh by every vertex plus a 2 m grid inside
 * triangles longer than 4 m, a collider by its xz extent. Nothing the POI draws or collides with stands within 6 m of
 * the centreline or in the Elsewhere halt's reserve. Where the rail's bed moved the ground by more than 0.1 m, only
 * the lane stands, laid on the new ground; it stops 6 m short of the crossing (h2), as the sector's walk does.
 * build-sled.md item 13 and verification 7; train.md §4.3 and §4.8.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildPoi } from '../../src/world/sectors/mill/poi'
import { poiToWorld } from '../../src/world/sectors/mill/anchors'
import { groundMeshH } from '../../src/world/sectors/mill/ground'
import { railBlocked, railTable, trackCoords } from '../../src/world/rail/route'
import { shapeClear } from '../../src/world/rail/clear'
import { baseHeight, groundHeight } from '../../src/world/shape'

const B = buildPoi()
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

test('the lane runs on to 6 m short of the crossing, eased into the snow', () => {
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
  // its end row has faded most of the way to the snow's colour (it eases out over its last 4 m; rows are ≤ 1.5 m apart)
  const snow = new THREE.Color('#f3f1ec'), tone = new THREE.Color('#b8aa96')
  const off = (r: number, g: number, b: number) => Math.hypot(r - snow.r, g - snow.g, b - snow.b)
  assert.ok(off(col.getX(k), col.getY(k), col.getZ(k)) <= 0.45 * off(tone.r, tone.g, tone.b))
})
