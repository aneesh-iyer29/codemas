/**
 * Ribbons laid on the ground (the spoke path, the village lane, the frozen stream) and their little textures.
 *
 * The ground is drawn as a 4 m grid of triangles (Ground.tsx), so a ribbon that follows the true height
 * function sinks into it wherever the land is convex. These ribbons sample the drawn surface instead (the same
 * two triangles per cell as the PlaneGeometry) and use several vertices across, so they lie flush on it.
 */
import * as THREE from 'three'
import { groundHeight } from '../../shape'

const CELL = 4
const ORIGIN = -880

/** height of the ground mesh as drawn at (x, z): triangles (0,0)-(0,1)-(1,0) and (0,1)-(1,1)-(1,0) per cell */
export function drawnHeight(x: number, z: number) {
  const fx = (x - ORIGIN) / CELL, fz = (z - ORIGIN) / CELL
  const i = Math.floor(fx), j = Math.floor(fz)
  const a = fx - i, b = fz - j
  const x0 = ORIGIN + i * CELL, z0 = ORIGIN + j * CELL
  const h10 = groundHeight(x0 + CELL, z0), h01 = groundHeight(x0, z0 + CELL)
  if (a + b < 1) {
    const h00 = groundHeight(x0, z0)
    return h00 + (h10 - h00) * a + (h01 - h00) * b
  }
  const h11 = groundHeight(x0 + CELL, z0 + CELL)
  return h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b)
}

/**
 * A ribbon `width` m wide along the polyline `pts` (world x, z), `cols` vertices across, a row every `step` m.
 * uv.x runs 0..1 across it, uv.y counts `tile`-metre repeats along it (so a repeating texture keeps its scale).
 */
export function groundRibbon(pts: [number, number][], width: number, o: { cols?: number; step?: number; lift?: number; tile?: number; fade?: number } = {}) {
  const cols = o.cols ?? 5, step = o.step ?? 1.5, lift = o.lift ?? 0.05, tile = o.tile ?? 16, fade = o.fade ?? 0
  const dense: [number, number][] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step))
    for (let k = 0; k < n; k++) dense.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
  }
  dense.push(pts[pts.length - 1])
  let total = 0
  for (let i = 1; i < dense.length; i++) total += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1])
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], col: number[] = []
  let len = 0
  for (let i = 0; i < dense.length; i++) {
    const [x, z] = dense[i]
    const [px, pz] = dense[Math.max(0, i - 1)], [nx, nz] = dense[Math.min(dense.length - 1, i + 1)]
    let dx = nx - px, dz = nz - pz
    const l = Math.hypot(dx, dz) || 1
    dx /= l
    dz /= l
    if (i > 0) len += Math.hypot(x - dense[i - 1][0], z - dense[i - 1][1])
    // vertex alpha fades the two ends in over `fade` m
    const a = fade > 0 ? sstep(0, fade, Math.min(len, total - len)) : 1
    for (let c = 0; c < cols; c++) {
      const f = c / (cols - 1)
      const off = (f - 0.5) * width
      const sx = x - dz * off, sz = z + dx * off
      pos.push(sx, drawnHeight(sx, sz) + lift, sz)
      uv.push(f, len / tile)
      col.push(1, 1, 1, a)
    }
    if (i > 0) {
      // wound counter-clockwise seen from above, so the ribbon faces up (the shared groundStrip faces down)
      const r0 = (i - 1) * cols, r1 = i * cols
      for (let c = 0; c < cols - 1; c++) idx.push(r0 + c, r0 + c + 1, r1 + c, r0 + c + 1, r1 + c + 1, r1 + c)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

// ---------------------------------------------------------------------------------------------------------
// textures: tiny procedural DataTextures, uv.x across the ribbon, uv.y along it (repeating)

const hash = (i: number, j: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453
  return s - Math.floor(s)
}
/** smooth value noise on an integer lattice, periodic in y with period `py` */
const vnoise = (x: number, y: number, py: number) => {
  const i = Math.floor(x), j = Math.floor(y)
  const fx = x - i, fy = y - j
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
  const h = (a: number, b: number) => hash(a, ((b % py) + py) % py)
  const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}
const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function makeTexture(w: number, h: number, fn: (x: number, y: number) => [number, number, number, number]) {
  const data = new Uint8Array(w * h * 4)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [r, g, b, a] = fn((i + 0.5) / w, (j + 0.5) / h)
      const k = (j * w + i) * 4
      data[k] = Math.max(0, Math.min(255, r * 255))
      data[k + 1] = Math.max(0, Math.min(255, g * 255))
      data[k + 2] = Math.max(0, Math.min(255, b * 255))
      data[k + 3] = Math.max(0, Math.min(255, a * 255))
    }
  const tex = new THREE.DataTexture(data, w, h)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

/**
 * Trodden snow: a grey-lilac band, two darker foot-worn ruts, slushy blotches along it, and a ragged soft
 * edge. `base` is the band's colour, `rut` how much darker the ruts are, `ruts` their positions across it.
 */
export function troddenTexture(base: [number, number, number], rut: number, ruts: number[], rutW: number, seed: number) {
  const W = 32, H = 64
  return makeTexture(W, H, (x, y) => {
    const n = vnoise(x * 6 + seed, y * 10, 10)
    const m = vnoise(x * 14 + seed * 2, y * 26, 26)
    let r = 0
    for (const c of ruts) r = Math.max(r, Math.exp(-(((x - c) / rutW) ** 2)))
    const dark = 1 - rut * r * (0.75 + 0.5 * m) - 0.07 * (n - 0.5) - 0.04 * (m - 0.5)
    // a ragged edge: the band thins and widens along its length
    const d = Math.min(x, 1 - x)
    const e0 = 0.015 + 0.06 * vnoise(seed + 9, y * 8, 8), e1 = e0 + 0.12 + 0.05 * n
    const a = sstep(e0, e1, d)
    return [base[0] * dark, base[1] * dark, base[2] * dark, a]
  })
}

/** Frozen stream: clear blue-teal ice, a darker band along each bank, pale snow-dusted streaks and cracks. */
export function iceTexture(widthM: number) {
  const W = 32, H = 64
  const edge = 0.4 / widthM
  return makeTexture(W, H, (x, y) => {
    const d = Math.min(x, 1 - x)
    const n = vnoise(x * 5, y * 12, 12)
    const streak = sstep(0.62, 0.8, vnoise(x * 3 + 4, y * 5, 5)) * (0.55 + 0.45 * n)
    const crack = Math.max(0, 1 - Math.abs(vnoise(x * 4 + 11, y * 9, 9) - 0.5) * 24)
    let c: [number, number, number] = [0.56 + 0.06 * n, 0.75 + 0.05 * n, 0.87 + 0.03 * n]
    // snow dust and cracks
    c = [c[0] + (0.9 - c[0]) * streak * 0.7, c[1] + (0.94 - c[1]) * streak * 0.7, c[2] + (0.98 - c[2]) * streak * 0.7]
    c = [c[0] + (0.93 - c[0]) * crack * 0.55, c[1] + (0.96 - c[1]) * crack * 0.55, c[2] + (1 - c[2]) * crack * 0.55]
    // the darker rim where the ice meets the banks
    const rim = 1 - sstep(edge * 0.55, edge * 1.15, d)
    c = [c[0] + (0.25 - c[0]) * rim * 0.75, c[1] + (0.38 - c[1]) * rim * 0.75, c[2] + (0.5 - c[2]) * rim * 0.75]
    return [c[0], c[1], c[2], 1]
  })
}
