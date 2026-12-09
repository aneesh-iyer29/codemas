/**
 * The hills behind the Frost Kingdom (r 552 → 860): the glacier tongue bending down its valley (a satin ribbon
 * with ogive bands and serac bands across the flow), its lobed, fractured ice front at the edge of the playable
 * ground (the only part with colliders), broken ice cliffs along the valley walls, crystal spires standing on the
 * ridges against the sky and a faint aurora above the ridgeline.
 */
import * as THREE from 'three'
import type { Item, Shape } from '../scatter'
import { toeLobe, VALLEY, valleyHalf, valleyOff } from '../biomes/castle'
import { type Bag, cone, dome, lump } from './geo'
import { type Ctx, crystalSpireCluster } from './landmarks'
import { PAL } from './props'
import { at, D2R, meshY, rng } from './util'
import { railBlocked } from '../../rail/route'

// ---------------------------------------------------------------------------------------------------------
// A fractured slab of glacier ice: a 1 × 1 × 1 box (base at y = 0) with its vertices jittered (shared corners
// move together, so it stays closed), tapering a little toward a broken top.

const _cliffs = new Map<number, THREE.BufferGeometry>()
function cliffGeo(seed: number) {
  let g = _cliffs.get(seed)
  if (!g) {
    const b = new THREE.BoxGeometry(1, 1, 1, 3, 4, 2)
    b.translate(0, 0.5, 0)
    const p = b.attributes.position as THREE.BufferAttribute
    const h = (i: number, j: number, k: number, c: number) => {
      const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7 + seed * 19.3 + c * 53.1) * 43758.5453
      return v - Math.floor(v) - 0.5
    }
    for (let n = 0; n < p.count; n++) {
      const x = p.getX(n), y = p.getY(n), z = p.getZ(n)
      const i = Math.round(x * 6), j = Math.round(y * 8), k = Math.round(z * 4)
      const taper = 1 - 0.3 * y
      const up = y > 0.01 ? 1 : 0
      const top = y > 0.99 ? 1 : 0
      p.setXYZ(n, x * taper + h(i, j, k, 1) * 0.18 * up, y + up * h(i, j, k, 2) * 0.1 + top * h(i, 0, k, 3) * 0.34, z * taper + h(i, j, k, 4) * 0.2 * up)
    }
    g = b.toNonIndexed()
    g.computeVertexNormals()
    _cliffs.set(seed, g)
  }
  return g
}

// Above the icefall (r 600–705, a jumble of broken towers) the glacier is crossed by ragged transverse bands of
// seracs and crevasses where it flows over bumps in its bed: irregularly spaced, bowed downstream like the ogives.
const SERAC_BANDS = (() => {
  const rand = rng(717)
  const out: number[] = []
  for (let R = 714; R < 846; R += 17 + rand() * 19) out.push(R)
  return out
})()
const bandR = (R: number, v: number) => R - 7 * v * v
function bandDist(r: number, v: number) {
  let d = Infinity
  for (const R of SERAC_BANDS) d = Math.min(d, Math.abs(r - bandR(R, v)))
  return d
}

/** The glacier's surface in its valley, from the top of the ice front up to the edge of the sector. */
export function glacierSheet() {
  const pos: number[] = [], col: number[] = []
  const r0 = VALLEY.toeR1 + 1, r1 = 858
  const rows = 17
  const steps: number[] = []
  for (let r = r0; r <= r1; r += r < 720 ? 2.5 : 4) steps.push(r)
  const c = new THREE.Color()
  const base = new THREE.Color('#8cc6ea'), ogive = new THREE.Color('#4f90cc'), crev = new THREE.Color('#1b4884'), rim = new THREE.Color('#d6ebf9')
  const grid: number[][] = []
  for (const r of steps) {
    const row: number[] = []
    const c0 = valleyOff(r), hw = valleyHalf(r) + 0.6
    for (let k = 0; k < rows; k++) {
      const v = (k / (rows - 1)) * 2 - 1
      const [x, z] = at(r, c0 + v * hw)
      row.push(pos.length / 3)
      pos.push(x, meshY(x, z) + 0.35, z)
      // ogives bowed downstream; dark crevasse stripes along each serac band; frosted margins
      const band = 0.5 + 0.5 * Math.sin(r * 0.19 - v * v * 2.6)
      c.copy(base).lerp(ogive, band * 0.6)
      if (r > 600 && r < 705) {
        // the icefall: a broken lattice of crevasses
        if (Math.sin(r * 0.55 + v * 1.7) * Math.cos(v * 4.1 - r * 0.13) > 0.42) c.lerp(crev, 0.7)
      } else {
        const d = bandDist(r, v)
        if (d < 3.2 && Math.sin(v * 11 + r * 0.9) > -0.35) c.lerp(crev, 0.72 * (1 - d / 3.2))
      }
      c.lerp(rim, Math.max(0, Math.abs(v) - 0.72) * 2.4)
      col.push(c.r, c.g, c.b)
    }
    grid.push(row)
  }
  const idx: number[] = []
  for (let i = 0; i < grid.length - 1; i++)
    for (let k = 0; k < rows - 1; k++) {
      const a = grid[i][k], b = grid[i][k + 1], d = grid[i + 1][k], e = grid[i + 1][k + 1]
      idx.push(a, d, b, b, d, e)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  if (g.attributes.normal.getY(0) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
    g.setIndex(idx)
    g.computeVertexNormals()
  }
  return g.toNonIndexed()
}

/** Seracs: a jumble of broken towers in the icefall, ragged bands across the flow above it, a few loose blocks. */
export function seracs(): Item[] {
  const rand = rng(707)
  const out: Item[] = []
  const put = (r: number, v: number, s: number) => {
    const [x, z] = at(r, valleyOff(r) + v * valleyHalf(r) * 0.92)
    out.push({ x, y: meshY(x, z) - s * 0.3, z, sx: s * (0.7 + rand() * 0.6), sy: s * (0.8 + rand() * 1.1), sz: s * (0.6 + rand() * 0.6), rx: (rand() - 0.5) * 0.6, ry: rand() * 3, rz: (rand() - 0.5) * 0.6 })
  }
  // the icefall: thickest mid-flow, thinning to the margins, in clumps
  for (let i = 0; i < 70; i++) {
    const r = 600 + rand() * 104
    const v = (rand() * 2 - 1) * 0.92
    if (rand() > 0.3 + 0.7 * (1 - v * v)) continue
    const s = (1.6 + rand() * 3.0) * (1 - 0.3 * v * v)
    put(r, v, s)
    for (let k = 0; k < 2; k++) if (rand() < 0.55) put(r + (rand() - 0.5) * 7, v + (rand() - 0.5) * 0.14, s * (0.4 + rand() * 0.4))
  }
  // ragged bands up the glacier, broken off in places
  for (const R of SERAC_BANDS) {
    const width = 2 * valleyHalf(R) * R * D2R
    const n = Math.round(width / 7)
    const v0 = -1 + rand() * 0.5, v1 = 1 - rand() * 0.5
    for (let i = 0; i < n; i++) {
      const v = v0 + ((i + 0.5) / n) * (v1 - v0) + (rand() - 0.5) * 0.1
      if (rand() < 0.3) continue
      put(bandR(R, v) + (rand() - 0.5) * 6, v, (1.2 + rand() * 1.8) * (1 - 0.35 * v * v))
    }
  }
  for (let i = 0; i < 18; i++) put(705 + rand() * 135, (rand() * 2 - 1) * 0.85, 0.9 + rand() * 1.2)
  return out
}

/** How far the nearest face of a (rough, star-shaped) lump lies from its centre once rotated and scaled as placed. */
function inradius(geo: THREE.BufferGeometry, rot: [number, number, number], scale: [number, number, number]) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale))
  const p = geo.attributes.position, idx = geo.index
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), e = new THREE.Vector3()
  let best = Infinity
  for (let t = 0, nt = (idx ? idx.count : p.count) / 3; t < nt; t++) {
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, idx ? idx.getX(t * 3 + k) : t * 3 + k).applyMatrix4(m)
    n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])).normalize()
    best = Math.min(best, Math.abs(n.dot(v[0])))
  }
  return best
}

/**
 * Broken cliffs of glacier ice where the valley walls rise (r > 640): slabs of very different height and length
 * leaning out over the ice, set back by differing amounts, long gaps between groups, lower slabs stepped in
 * front, fallen blocks at their feet. Down on the raised tongue its margins are only rubble and low ice.
 */
export function iceCliffs(far: Bag, shapes: Shape[]) {
  const rand = rng(808)
  for (const side of [-1, 1]) {
    const edge = (q: number, dv: number) => at(q, valleyOff(q) + side * (valleyHalf(q) + dv))
    // the tongue's margins: tumbled blocks and low broken ice (the first stand inside the wall: a ball within each)
    for (let r = 588; r < 650; r += 4 + rand() * 5) {
      const [x, z] = edge(r, -0.2 + rand() * 0.9)
      const s = 1.2 + rand() * 2.2
      const geo = lump(1, 0, 0.28, 1.5, Math.floor(r)), y = meshY(x, z) - s * 0.2
      const deep = rand() < 0.5, rot: [number, number, number] = [rand() * 3, rand() * 3, rand() * 3], scale: [number, number, number] = [s * 1.3, s * 0.8, s]
      far.add(geo, deep ? PAL.deep : PAL.glacier, { pos: [x, y, z], rot, scale, top: PAL.iceLite, flat: true })
      const rb = 0.95 * inradius(geo, rot, scale)
      // (inside the wall and clear of the rail corridor by 6 m past its reach, what `rail.conflicts(6)` checks)
      if (Math.hypot(x, z) < 596 && !railBlocked(x, z, rb + 1.5)) shapes.push({ kind: 'ball', x, y, z, r: rb })
    }
    let r = 640 + rand() * 10
    while (r < 852) {
      const L = 6 + rand() * 16
      const rm = r + L / 2
      r += L + (rand() < 0.42 ? 9 + rand() * 18 : 0.5 + rand() * 3)
      const grow = Math.min(1, (rm - 640) / 160)
      const dv = 0.3 + rand() * 1.9
      const [x, z] = edge(rm, dv)
      const [ax, az] = edge(rm - 5, dv), [bx, bz] = edge(rm + 5, dv)
      const yaw = Math.atan2(bx - ax, bz - az) // local +Z along the wall; local +X points across (−CW)
      const H = (6 + grow * 12) * (0.6 + rand() * 0.9) + rand() * 6
      const T = 4 + rand() * 4.5
      const y = meshY(x, z) - 1.6
      const lean = -side * (0.04 + rand() * 0.2)
      const seed = Math.floor(rand() * 7)
      far.at(x, y, z, yaw, () => {
        far.add(cliffGeo(seed), rand() < 0.5 ? PAL.navy : PAL.deep, { scale: [T, H, L], top: PAL.glacier, flat: true })
        // a lower slab stepped in front (toward the ice), and sometimes a splinter behind standing taller
        if (rand() < 0.6) far.add(cliffGeo((seed + 3) % 7), PAL.deep, { pos: [-side * T * 0.55, 0, (rand() - 0.5) * L * 0.45], scale: [T * 0.7, H * (0.35 + rand() * 0.3), L * (0.3 + rand() * 0.35)], top: PAL.glacier, flat: true })
        if (rand() < 0.35) far.add(cliffGeo((seed + 5) % 7), PAL.navy, { pos: [side * T * 0.3, 0, (rand() - 0.5) * L * 0.5], rot: [0, rand(), 0], scale: [T * 0.5, H * (1.1 + rand() * 0.4), L * 0.25], top: PAL.iceLite, flat: true })
        // icicles streaming down the face that looks over the ice
        for (let k = 0; k < 3; k++) {
          const len = H * (0.15 + rand() * 0.2)
          far.add(cone(1, 1, 5), PAL.iceLite, { pos: [-side * T * 0.42, H * (0.7 + rand() * 0.2) - len / 2, (rand() - 0.5) * L * 0.7], rot: [Math.PI, rand() * 3, 0], scale: [0.35 + rand() * 0.3, len, 0.35], top: PAL.white })
        }
      }, 1, 0, lean)
      // fallen blocks on the ice at the foot of the cliff
      const nf = Math.floor(rand() * 3)
      for (let k = 0; k < nf; k++) {
        const [fx, fz] = edge(rm + (rand() - 0.5) * L, dv - 0.9 - rand() * 1.4)
        const s = 1.2 + rand() * 2.4
        far.add(lump(1, 0, 0.28, 1.5, k + seed), rand() < 0.5 ? PAL.navy : PAL.glacier, { pos: [fx, meshY(fx, fz) + s * 0.15, fz], rot: [rand() * 3, rand() * 3, rand() * 3], scale: [s * 1.2, s * 0.8, s], top: PAL.iceLite, flat: true })
      }
    }
  }
}

/** Crystal spires standing on the ridges either side of the glacier (so they show against the sky). */
export function ridgeSpires(cx: Ctx) {
  crystalSpireCluster(cx, ...at(752, -11.2), 909, 1.15, false)
  crystalSpireCluster(cx, ...at(798, 12.4), 919, 1.0, false)
  crystalSpireCluster(cx, ...at(842, -8.8), 929, 0.85, false)
  crystalSpireCluster(cx, ...at(706, -13.4), 939, 0.6, false)
  crystalSpireCluster(cx, ...at(726, 13.0), 949, 0.55, false)
}

/**
 * The glacier's lobed ice front, at the edge of the playable ground: fractured slabs and splinters of blue ice
 * following its three lobes (dark fractures between them), a taller broken tier behind, seracs on the lip,
 * frozen falls poured over it and calved blocks lying in front. Eight collider boxes follow the lobes.
 */
export function glacierFront(cx: Ctx) {
  const rand = rng(606)
  const b = cx.iceOuter
  const c0 = valleyOff(575), hw = valleyHalf(575)
  const o0 = c0 - hw - 2.6, o1 = c0 + hw + 2.6
  const faceR = (o: number) => VALLEY.toeR0 - toeLobe(o)
  const yFloor = (o: number) => meshY(...at(faceR(o) - 3, o))
  const yTop = (o: number) => meshY(...at(faceR(o) + 15, o))
  const yawAt = (o: number) => Math.atan2(-Math.sin((330 + o) * D2R), Math.cos((330 + o) * D2R)) // local +Z toward the tree
  // a dark backing behind the front tier, so the fractures between the slabs read deep
  for (let o = o0 + 0.6; o < o1 - 0.6; o += 1.6) {
    const lo = yFloor(o), face = Math.max(0.6, yTop(o) - lo)
    const [x, z] = at(faceR(o) + 1.6, o)
    b.at(x, lo - 0.6, z, yawAt(o), () => b.add(cliffGeo(6), '#123f78', { scale: [17, face * 0.92 + 0.6, 2.4], top: PAL.navy, flat: true }))
  }
  let o = o0
  let i = 0
  while (o < o1) {
    const wM = 2.6 + rand() * 3.8
    const dO = wM / 575 / D2R
    const om = o + dO / 2
    o += dO + (0.25 + rand() * 0.5) / 575 / D2R
    i++
    const edge = Math.min(1, (om - o0) / 2.4, (o1 - om) / 2.4)
    const fr = faceR(om), lo = yFloor(om), face = Math.max(0.6, yTop(om) - lo)
    const yaw = yawAt(om) + (rand() - 0.5) * 0.3
    // front tier: a fractured slab standing at the foot of the face, its top broken off at 70–105 % of it
    {
      const [x, z] = at(fr - 1.2 + (rand() - 0.5) * 0.8, om)
      const H = (face * (0.7 + rand() * 0.35) + 0.8) * (0.35 + 0.65 * edge)
      b.at(x, Math.min(lo, meshY(x, z)) - 0.5, z, yaw, () => b.add(cliffGeo(i % 7), rand() < 0.55 ? PAL.navy : PAL.deep, { scale: [wM, H, 2.6 + rand() * 1.6], top: rand() < 0.5 ? PAL.glacier : PAL.iceLite, flat: true }), 1, (rand() - 0.5) * 0.12, (rand() - 0.5) * 0.1)
    }
    // the broken tier behind, standing proud of the lip in places
    if (edge > 0.5 && rand() < 0.75) {
      const [x, z] = at(fr + 5 + rand() * 3, om + (rand() - 0.5) * 0.2)
      const H = face * (0.5 + rand() * 0.35) + 2 + rand() * 3
      b.at(x, meshY(x, z) - H * 0.55, z, yaw + (rand() - 0.5) * 0.4, () => b.add(cliffGeo((i + 2) % 7), PAL.deep, { scale: [wM * (0.6 + rand() * 0.5), H, 3 + rand() * 2], top: PAL.white, flat: true }), 1, -0.12 - rand() * 0.15, (rand() - 0.5) * 0.25)
    }
    // seracs tumbling on the lip
    if (edge > 0.8 && i % 2 === 0) {
      const [sx, sz] = at(fr + 13 + rand() * 4, om)
      b.at(sx, meshY(sx, sz) - 0.8, sz, rand() * 6, () => b.add(cliffGeo((i + 4) % 7), rand() < 0.5 ? PAL.ice : PAL.glacier, { scale: [2.2 + rand() * 1.4, 3 + rand() * 4, 2 + rand() * 1.2], top: PAL.white, flat: true }), 1, (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.4)
    }
    // a frozen fall poured over the lip
    if (edge > 0.9 && i % 4 === 1) {
      const [fx, fz] = at(fr - 2.6, om)
      const fy = Math.min(lo, meshY(fx, fz))
      const len0 = lo + face * 0.95 - fy
      b.at(fx, fy - 0.2, fz, yawAt(om), () => {
        for (let k = 0; k < 6; k++) {
          const len = len0 * (0.55 + rand() * 0.45)
          b.add(cone(1, 1, 6), k % 2 ? PAL.ice : PAL.iceLite, { pos: [(k - 2.5) * 0.45, len0 + 0.2 - len / 2, (rand() - 0.5) * 0.4], rot: [Math.PI, rand() * 3, 0], scale: [0.3 + rand() * 0.22, len, 0.3], top: PAL.white })
        }
        b.add(dome(1, 10, 4), PAL.iceLite, { scale: [2.0, 0.55, 1.3] })
      })
    }
    // calved blocks in front (all under a metre: no colliders needed)
    if (rand() < 0.3) {
      const [kx, kz] = at(fr - 5 - rand() * 6, om + (rand() - 0.5) * 0.4)
      const s = 0.45 + rand() * 0.4
      b.add(lump(1, 0, 0.3, 1.5, i), rand() < 0.5 ? PAL.navy : PAL.glacier, { pos: [kx, meshY(kx, kz) + s * 0.1, kz], rot: [rand() * 3, rand() * 3, rand() * 3], scale: [s * 1.3, s * 0.9, s], top: PAL.iceLite, flat: true })
    }
  }
  // colliders: a chevron of two boxes per lobe (their fronts level with the slabs'), and one box out to each end
  const cuts = [o0, 1 - 3.222 * 1.5, 1 - 3.222, 1 - 3.222 * 0.5, 1, 1 + 3.222 * 0.5, 1 + 3.222, 1 + 3.222 * 1.5, o1]
  for (let k = 0; k < cuts.length - 1; k++) {
    const oa = cuts[k], ob = cuts[k + 1]
    const [ax, az] = at(faceR(oa) - 3.2, oa), [bx, bz] = at(faceR(ob) - 3.2, ob)
    const om = (oa + ob) / 2
    const [nx, nz] = at(1, om)
    const depth = 7.5
    const lo = Math.min(yFloor(oa), yFloor(ob)), hi = Math.max(yTop(oa), yTop(ob), yTop(om))
    cx.shapes.push({ kind: 'box', x: (ax + bx) / 2 + nx * depth, y: (lo - 1 + hi + 1.5) / 2, z: (az + bz) / 2 + nz * depth, hx: depth, hy: (hi + 1.5 - lo + 1) / 2, hz: Math.hypot(bx - ax, bz - az) / 2 + 0.3, ry: Math.atan2(bx - ax, bz - az) })
  }
  // a frozen meltwater pool at its foot
  return { pool: at(faceR(c0) - 12.5, c0 + 0.2) }
}

/** Curtains of aurora above the ridgeline (uv.x along, uv.y up). */
export function auroraGeo() {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  const curtains: [number, number, number, number, number][] = [
    // r, off0, off1, y0, height
    [846, -15, 15, 128, 95],
    [818, -10, 13, 150, 70],
  ]
  for (const [R, o0, o1, y0, H] of curtains) {
    const n = 48
    const base = pos.length / 3
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const off = o0 + (o1 - o0) * t
      const r = R + Math.sin(t * 9.4 + R) * 14
      const [x, z] = at(r, off)
      const yb = y0 + Math.sin(t * 6.1 + R * 0.1) * 14
      pos.push(x, yb, z, x, yb + H, z)
      uv.push(t, 0, t, 1)
      if (i > 0) {
        const a = base + (i - 1) * 2
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}
