/**
 * The pushed books' meshes (tesseract.md §5, "Other pocket objects"), pocket-local, and the per-frame code that poses
 * them from push.ts's pool: the books' covers and spines (1 draw) and page edges (1), both instanced on the lattice's
 * solid material; the glowing holes their slots leave (1); the rewind's gold trail motes (1); and the aim's highlight
 * rim (1). Every one shares a material and an instancing layout with a lattice part, so none adds a shader program.
 */
import * as THREE from 'three'
import { glowMaterial } from '../../world/sectors/scatter'
import { SPINES } from './books'
import { cellCentre, O } from './lattice'
import { latticeMaterials } from './latticeScene'
import { bookPose, pathTime, pool, PUSH, stepPushes, WALL_FRAME, type BookKey, type BookSpec } from './push'

/** Colours (tesseract.md §5's table): the holes' light and the rim, HDR so they bloom; the motes' gold. */
const HOLE = { color: '#ffc77a', k: 1.6, edge: 0.8 }
const RIM = { color: '#fff1c8', k: 2.0, width: 0.012, gap: 0.004 }
const MOTE = { color: '#ffd27a', k: 2.2, size: 0.03, lag: 0.06 }
/** Gold motes trailing each rewinding book. */
const PUSH_MOTES = 8
/** How far in front of the wall's outer face the holes and the rim sit (m). */
const OUT = { hole: 0.004, rim: 0.006 }
const PAGE_LO = new THREE.Color('#d9c8a4')
const PAGE_HI = new THREE.Color('#f1e6cc')

// ---- geometry, kept for the page ------------------------------------------------------------------------------------
type Geos = { covers: THREE.BufferGeometry; pages: THREE.BufferGeometry; hole: THREE.BufferGeometry; mote: THREE.BufferGeometry }
let _geos: Geos | null = null
/** A unit box split by face: covers and spine (±x, −z), page edges (head, tail and fore-edge: ±y, +z), each face
 *  shaded as if lit from above. */
function geos(): Geos {
  if (_geos) return _geos
  const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed()
  const pos = box.getAttribute('position')
  // BoxGeometry's faces, 6 vertices each: +x, −x, +y, −y, +z, −z
  const shade = [0.8, 0.8, 1.0, 0.6, 0.85, 0.95]
  const part = (faces: number[]) => {
    const p: number[] = [], c: number[] = []
    for (const f of faces)
      for (let v = f * 6; v < f * 6 + 6; v++) {
        p.push(pos.getX(v), pos.getY(v), pos.getZ(v))
        c.push(shade[f], shade[f], shade[f])
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
    return g
  }
  box.dispose()
  // a hole: a 3 × 3 grid facing +z, brightest in the middle, so it reads as light through a gap
  const hole = new THREE.BufferGeometry()
  {
    const p: number[] = [], c: number[] = []
    const lit = new THREE.Color(HOLE.color).multiplyScalar(HOLE.k), dim = lit.clone().multiplyScalar(HOLE.edge)
    const at = (gx: number, gy: number) => {
      p.push(gx / 2 - 0.5, gy / 2 - 0.5, 0)
      const col = gx === 1 && gy === 1 ? lit : dim
      c.push(col.r, col.g, col.b)
    }
    for (let gy = 0; gy < 2; gy++)
      for (let gx = 0; gx < 2; gx++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) at(gx + a, gy + b)
    hole.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    hole.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
  }
  const mote = new THREE.OctahedronGeometry(1, 0)
  {
    const gold = new THREE.Color(MOTE.color).multiplyScalar(MOTE.k), n = mote.getAttribute('position').count
    const c = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.set([gold.r, gold.g, gold.b], i * 3)
    mote.setAttribute('color', new THREE.BufferAttribute(c, 3))
    mote.deleteAttribute('normal')
    mote.deleteAttribute('uv')
  }
  _geos = { covers: part([0, 1, 5]), pages: part([2, 3, 4]), hole, mote }
  return _geos
}

/** The rim: 4 strips round a w × h rectangle (facing +z), 24 vertices rewritten when the target changes. */
function rimGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24 * 3), 3))
  const c = new THREE.Color(RIM.color).multiplyScalar(RIM.k), col = new Float32Array(24 * 3)
  for (let i = 0; i < 24; i++) col.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}
function writeRim(g: THREE.BufferGeometry, w: number, h: number) {
  const a = g.getAttribute('position') as THREE.BufferAttribute
  const x0 = -w / 2 - RIM.gap, x1 = w / 2 + RIM.gap, y0 = -h / 2 - RIM.gap, y1 = h / 2 + RIM.gap, s = RIM.width
  const strips: [number, number, number, number][] = [
    [x0 - s, x1 + s, y1, y1 + s],
    [x0 - s, x1 + s, y0 - s, y0],
    [x0 - s, x0, y0, y1],
    [x1, x1 + s, y0, y1],
  ]
  let i = 0
  for (const [l, r, b, t] of strips)
    for (const [x, y] of [[l, b], [r, b], [r, t], [l, b], [r, t], [l, t]]) a.setXYZ(i++, x, y, 0)
  a.needsUpdate = true
  g.computeBoundingSphere()
}

// ---- the parts of one visit ---------------------------------------------------------------------------------------
export type PushParts = {
  books: THREE.InstancedMesh
  pages: THREE.InstancedMesh
  holes: THREE.InstancedMesh
  motes: THREE.InstancedMesh
  rim: THREE.Mesh
  /** the entry drawn in each slot last, to colour a slot once when it changes hands */
  ids: (string | null)[]
  /** something was drawn last frame (so an empty pool clears once, then idles, its meshes hidden: no draws) */
  drawn: boolean
  rimKey: string | null
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
const WHITE = new THREE.Color(1, 1, 1)

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, count: number, name: string): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, count)
  m.name = name
  m.frustumCulled = false
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  for (let i = 0; i < count; i++) {
    m.setMatrixAt(i, ZERO)
    m.setColorAt(i, WHITE)
  }
  return m
}

export function buildPushParts(): PushParts {
  const G = geos(), solid = latticeMaterials().solid, glow = glowMaterial()
  const rim = new THREE.Mesh(rimGeometry(), glow)
  rim.name = 'tesseract-rim~glow'
  rim.frustumCulled = false
  rim.visible = false
  return {
    books: instanced(G.covers, solid, PUSH.slots, 'tesseract-books'),
    pages: instanced(G.pages, solid, PUSH.slots, 'tesseract-book-pages'),
    holes: instanced(G.hole, glow, PUSH.slots, 'tesseract-holes~glow'),
    motes: instanced(G.mote, glow, PUSH.slots * PUSH_MOTES, 'tesseract-motes~glow'),
    rim,
    ids: new Array(PUSH.slots).fill(null),
    drawn: true,
    rimKey: null,
  }
}
export function disposePushParts(p: PushParts): void {
  p.books.dispose()
  p.pages.dispose()
  p.holes.dispose()
  p.motes.dispose()
  p.rim.geometry.dispose()
}

let live: PushParts | null = null
/** Pushes.tsx: these parts are drawn now (null: no longer). */
export function attachPushes(p: PushParts | null): void {
  live = p
}

// ---- per frame ----------------------------------------------------------------------------------------------------
const _pos = new THREE.Vector3()
const _quat = new THREE.Quaternion()
const _scale = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _c = new THREE.Color()
const _n = new THREE.Vector3()
const _t = new THREE.Vector3()
const _b = new THREE.Matrix4()
const UP = new THREE.Vector3(0, 1, 0)

/** A point on a book's slot, out on the wall's outer face (pocket-local), and the face's orientation (x along the
 *  wall, y up, z out). */
function onFace(key: BookKey, spec: BookSpec, out: number, pos: THREE.Vector3, quat: THREE.Quaternion) {
  const f = WALL_FRAME[key.wall]
  _n.set(f.n[0], f.n[1], f.n[2])
  _t.set(f.t[0], f.t[1], f.t[2])
  cellCentre(key.cell[0], key.cell[1], key.cell[2], pos)
  pos.addScaledVector(_n, f.h + out).addScaledVector(_t, (spec.x0 + spec.x1) / 2 - f.L / 2)
  pos.y += -O.y + spec.y + spec.h / 2
  quat.setFromRotationMatrix(_b.makeBasis(_t, UP, _n))
}

/**
 * Poses every book in the pool at `now` (seconds, the pool's clock). Called once a frame while floating. The meshes
 * start shown, so the entry's warm-up compiles their programs, and hide while there's nothing for them to draw.
 */
export function drawPushes(now: number): void {
  const p = live
  if (!p) return
  stepPushes(now)
  const any = pool.some(Boolean)
  if (!any && !p.drawn) return
  let colours = false, trail = false
  for (let i = 0; i < pool.length; i++) {
    const e = pool[i]
    const s = e ? pathTime(e.times, now - e.t0, e.rewindAt) : -1
    if (!e || s < 0) {
      p.books.setMatrixAt(i, ZERO)
      p.pages.setMatrixAt(i, ZERO)
      p.holes.setMatrixAt(i, ZERO)
      for (let k = 0; k < PUSH_MOTES; k++) p.motes.setMatrixAt(i * PUSH_MOTES + k, ZERO)
      p.ids[i] = null
      continue
    }
    if (p.ids[i] !== e.id) {
      p.ids[i] = e.id
      p.books.setColorAt(i, _c.set(SPINES[e.spec.c] ?? SPINES[0]))
      p.pages.setColorAt(i, _c.copy(PAGE_LO).lerp(PAGE_HI, e.spec.page).multiplyScalar(0.85))
      colours = true
    }
    bookPose(e.key, e.spec, e.times, s, _pos, _quat)
    _m.compose(_pos, _quat, _scale.set(e.spec.w, e.spec.h, e.spec.d))
    p.books.setMatrixAt(i, _m)
    p.pages.setMatrixAt(i, _m)
    onFace(e.key, e.spec, OUT.hole, _pos, _quat)
    p.holes.setMatrixAt(i, _m.compose(_pos, _quat, _scale.set(e.spec.w + 0.006, e.spec.h + 0.006, 1)))
    // the rewind's trail: where the book was a moment before, smaller each step back
    const rewinding = now - e.t0 >= e.rewindAt
    if (rewinding) trail = true
    for (let k = 0; k < PUSH_MOTES; k++) {
      const j = i * PUSH_MOTES + k
      if (!rewinding) {
        p.motes.setMatrixAt(j, ZERO)
        continue
      }
      bookPose(e.key, e.spec, e.times, Math.min(e.times.end, s + (k + 1) * MOTE.lag), _pos, _quat)
      const r = MOTE.size * (1 - k / PUSH_MOTES)
      // a fixed scatter per mote, so the trail is a ribbon of sparks, not a line
      _pos.x += Math.sin(k * 12.9898 + i) * 0.06
      _pos.y += Math.sin(k * 78.233 + i) * 0.06
      _pos.z += Math.sin(k * 37.719 + i) * 0.06
      p.motes.setMatrixAt(j, _m.compose(_pos, _quat.identity(), _scale.setScalar(r)))
    }
  }
  p.books.instanceMatrix.needsUpdate = p.pages.instanceMatrix.needsUpdate = true
  p.holes.instanceMatrix.needsUpdate = p.motes.instanceMatrix.needsUpdate = true
  if (colours) p.books.instanceColor!.needsUpdate = p.pages.instanceColor!.needsUpdate = true
  p.books.visible = p.pages.visible = p.holes.visible = any
  p.motes.visible = trail
  p.drawn = any
}

/** The aim's highlight: a glowing frame round the targeted book on the wall's outer face (null hides it). */
export function aimRim(target: { key: BookKey; spec: BookSpec } | null, id: string | null): void {
  const p = live
  if (!p) return
  if (!target || !id) {
    p.rim.visible = false
    p.rimKey = null
    return
  }
  if (p.rimKey !== id) {
    p.rimKey = id
    writeRim(p.rim.geometry, target.spec.w, target.spec.h)
    onFace(target.key, target.spec, OUT.rim, p.rim.position, p.rim.quaternion)
  }
  p.rim.visible = true
}

/** Dev: what the scene holds. */
export function pushSceneState() {
  if (!live) return null
  const p = live
  return { slots: p.ids.filter(Boolean).length, rim: p.rim.visible ? p.rimKey : null, shown: { books: p.books.visible, holes: p.holes.visible, motes: p.motes.visible } }
}
