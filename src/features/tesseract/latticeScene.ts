/**
 * The lattice's objects and the code that moves them (tesseract.md §5); LatticeView.tsx mounts them. Nothing here has a
 * frame hook: the module calls `latticeFollow(eye, yaw)` from its update, which moves both tiers a whole period when the
 * eye's cell changes and redraws the thread home. The geometry and the materials stay for the page, so a second visit
 * compiles nothing new; each visit's atlas swaps into the two wall materials.
 */
import * as THREE from 'three'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { glowMaterial } from '../../world/sectors/scatter'
import { cellTint, latticeGeometry, latticeStrings, type Block } from './geometry'
import { cellCentre, cellNear, PERIOD } from './lattice'
import { THREAD, threadPath } from './thread'

/** The strings' warm gold (HDR, over bloom's threshold) and width in CSS pixels; the thread's width. */
const STRING = { color: '#ffcf86', k: 1.4, width: 1.6 }
const THREAD_WIDTH = 2.2

// ---- materials, kept for the page -----------------------------------------------------------------------------------
export type LatticeMaterials = {
  /** the near tier's walls: see-through where the books leave gaps */
  walls: THREE.MeshBasicMaterial
  /** the far tier's: opaque, so the same gaps show lit */
  farWalls: THREE.MeshBasicMaterial
  solid: THREE.MeshBasicMaterial
  strings: LineMaterial
  thread: LineMaterial
}
let _mats: LatticeMaterials | null = null
export function latticeMaterials(): LatticeMaterials {
  if (_mats) return _mats
  const strings = new LineMaterial({ linewidth: STRING.width, fog: true, toneMapped: false })
  strings.color.set(STRING.color).multiplyScalar(STRING.k)
  _mats = {
    walls: new THREE.MeshBasicMaterial({ vertexColors: true, alphaTest: 0.5 }),
    farWalls: new THREE.MeshBasicMaterial({ vertexColors: true }),
    solid: new THREE.MeshBasicMaterial({ vertexColors: true }),
    strings,
    thread: new LineMaterial({ linewidth: THREAD_WIDTH, fog: true, toneMapped: false }),
  }
  return _mats
}
/** Puts this visit's atlas into the wall materials (null when the pocket unmounts). */
export function setLatticeAtlas(atlas: THREE.Texture | null) {
  const M = latticeMaterials()
  M.walls.map = M.farWalls.map = atlas
  if (atlas) M.walls.needsUpdate = M.farWalls.needsUpdate = true
}
/** The line materials work in pixels: they need the canvas's size. */
export function setLineResolution(w: number, h: number) {
  const M = latticeMaterials()
  M.strings.resolution.set(w, h)
  M.thread.resolution.set(w, h)
}

const _stringGeo = new Map<string, LineSegmentsGeometry>()
function stringGeometry(b: Block): LineSegmentsGeometry {
  const key = `${b.i}:${b.j}:${b.k}`
  let g = _stringGeo.get(key)
  if (!g) _stringGeo.set(key, (g = new LineSegmentsGeometry().setPositions(latticeStrings(b))))
  return g
}

// ---- building -------------------------------------------------------------------------------------------------------
const _m = new THREE.Matrix4()
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
const _c = new THREE.Color()
const _v = new THREE.Vector3()

const inner = (di: number, dj: number, dk: number) => Math.abs(di) <= 1 && Math.abs(dj) <= 1 && Math.abs(dk) <= 1
function farIndex(b: Block, di: number, dj: number, dk: number): number {
  if (Math.abs(di) > b.i || Math.abs(dj) > b.j || Math.abs(dk) > b.k) return -1
  return ((di + b.i) * (2 * b.j + 1) + (dj + b.j)) * (2 * b.k + 1) + (dk + b.k)
}

export type LatticeParts = ReturnType<typeof buildLattice>

/** The tiers, the strings and the thread for a far block of half size `block` (cells). */
export function buildLattice(block: Block) {
  const geo = latticeGeometry(), M = latticeMaterials()
  const inst = (g: THREE.BufferGeometry, m: THREE.Material, count: number, name: string) => {
    const mesh = new THREE.InstancedMesh(g, m, count)
    mesh.name = name
    mesh.frustumCulled = false
    // the colour attribute exists before the first compile, so the warmed program is the one that draws
    mesh.setColorAt(0, _c.setRGB(1, 1, 1))
    return mesh
  }
  const near = new THREE.Group()
  near.name = 'tesseract-near-block'
  const nearMeshes = [
    inst(geo.walls, M.walls, 27, 'tesseract-near-walls'),
    inst(geo.solid, M.solid, 27, 'tesseract-near'),
    inst(geo.glow, glowMaterial(), 27, 'tesseract-near~glow'),
  ]
  near.add(...nearMeshes)
  const far = new THREE.Group()
  far.name = 'tesseract-far-block'
  const count = (2 * block.i + 1) * (2 * block.j + 1) * (2 * block.k + 1)
  const farMeshes = [inst(geo.farWalls, M.farWalls, count, 'tesseract-far-walls'), inst(geo.farSlabs, M.solid, count, 'tesseract-far-slabs')]
  // a translation per cell; the inner 27 are the near tier's, zero for good
  let n = 0
  for (let di = -block.i; di <= block.i; di++)
    for (let dj = -block.j; dj <= block.j; dj++)
      for (let dk = -block.k; dk <= block.k; dk++, n++) {
        if (inner(di, dj, dk)) _m.copy(ZERO)
        else _m.makeTranslation(di * PERIOD.x, dj * PERIOD.y, dk * PERIOD.z)
        for (const m of farMeshes) m.setMatrixAt(n, _m)
      }
  far.add(...farMeshes)
  // the strings span the far block and move with it
  const strings = new LineSegments2(stringGeometry(block), M.strings)
  strings.name = 'tesseract-strings~glow'
  strings.frustumCulled = false
  far.add(strings)
  // the thread: a fixed buffer of segments, rewritten every frame
  const seg = new Float32Array((THREAD.points - 1) * 6)
  const tgeo = new LineSegmentsGeometry().setPositions(seg)
  const buf = (tgeo.attributes.instanceStart as THREE.InterleavedBufferAttribute).data
  buf.setUsage(THREE.DynamicDrawUsage)
  const thread = new LineSegments2(tgeo, M.thread)
  thread.name = 'tesseract-thread~glow'
  thread.frustumCulled = false
  return { block, near, far, nearMeshes, farMeshes, thread, tgeo, seg, buf }
}

export function disposeLattice(p: LatticeParts) {
  for (const m of [...p.nearMeshes, ...p.farMeshes]) m.dispose()
  p.tgeo.dispose()
}

// ---- following the eye ----------------------------------------------------------------------------------------------
type Live = {
  p: LatticeParts
  cell: [number, number, number]
  /** The far instance zeroed for home (home has its own meshes), as an offset from the block's centre. */
  homeOff: [number, number, number] | null
}
let live: Live | null = null

/** Moves both tiers to cell (ci, cj, ck): new tints from the absolute cells, home's instance zeroed, the last one back. */
function snap(L: Live, ci: number, cj: number, ck: number) {
  const { near, far, nearMeshes, farMeshes, block: B } = L.p
  L.cell = [ci, cj, ck]
  cellCentre(ci, cj, ck, _v)
  near.position.copy(_v)
  far.position.copy(_v)
  let n = 0
  for (let di = -1; di <= 1; di++)
    for (let dj = -1; dj <= 1; dj++)
      for (let dk = -1; dk <= 1; dk++, n++) {
        const a = ci + di, b = cj + dj, c = ck + dk
        if (!a && !b && !c) _m.copy(ZERO)
        else _m.makeTranslation(di * PERIOD.x, dj * PERIOD.y, dk * PERIOD.z)
        cellTint(a, b, c, _c)
        for (const m of nearMeshes) {
          m.setMatrixAt(n, _m)
          m.setColorAt(n, _c)
        }
      }
  if (L.homeOff) {
    const [di, dj, dk] = L.homeOff
    _m.makeTranslation(di * PERIOD.x, dj * PERIOD.y, dk * PERIOD.z)
    for (const m of farMeshes) m.setMatrixAt(farIndex(B, di, dj, dk), _m)
    L.homeOff = null
  }
  const hi = farIndex(B, -ci, -cj, -ck)
  if (hi >= 0 && !inner(-ci, -cj, -ck)) {
    for (const m of farMeshes) m.setMatrixAt(hi, ZERO)
    L.homeOff = [-ci, -cj, -ck]
  }
  n = 0
  for (let di = -B.i; di <= B.i; di++)
    for (let dj = -B.j; dj <= B.j; dj++)
      for (let dk = -B.k; dk <= B.k; dk++, n++) {
        cellTint(ci + di, cj + dj, ck + dk, _c)
        for (const m of farMeshes) m.setColorAt(n, _c)
      }
  for (const m of [...nearMeshes, ...farMeshes]) {
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }
}

/** LatticeView.tsx: these parts are drawn now (null: no longer). */
export function attachLattice(p: LatticeParts | null) {
  if (!p) {
    live = null
    return
  }
  const L: Live = { p, cell: [0, 0, 0], homeOff: null }
  snap(L, 0, 0, 0)
  live = L
}
export const latticeAttached = (p: LatticeParts) => live?.p === p

const pts = new Float32Array(THREAD.points * 3)
const threadColor = new THREE.Color(THREAD.color)

/**
 * Every frame, from the module's update: follows the eye (pocket-local) with the tiers and redraws the thread home
 * from it. Costs a compare and 42 floats unless the eye crosses into another cell (one loop over the far block then).
 */
export function latticeFollow(eye: THREE.Vector3, yaw: number) {
  const L = live
  if (!L) return
  const ci = cellNear(eye.x, 0), cj = cellNear(eye.y, 1), ck = cellNear(eye.z, 2)
  if (ci !== L.cell[0] || cj !== L.cell[1] || ck !== L.cell[2]) snap(L, ci, cj, ck)
  const home = threadPath(eye, yaw, pts)
  // segment i runs from point i to point i + 1: six floats in a row in both arrays
  const seg = L.p.seg
  for (let i = 0; i < THREAD.points - 1; i++) for (let c = 0; c < 6; c++) seg[i * 6 + c] = pts[i * 3 + c]
  L.p.buf.needsUpdate = true
  latticeMaterials().thread.color.copy(threadColor).multiplyScalar(home ? THREAD.home : THREAD.away)
}

/** For the dev hooks and the notes: the cell the tiers stand on, the block's size, home's zeroed far instance. */
export function latticeState() {
  return live ? { cell: [...live.cell], block: { ...live.p.block }, homeOff: live.homeOff && [...live.homeOff] } : null
}
