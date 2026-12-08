/**
 * Small geometry kit for the far world: a merger that bakes many transformed, vertex-coloured primitives into
 * one non-indexed geometry (a whole landmark set in one draw), and a few primitives with their base at y = 0.
 * Build-time only (allocations are fine here; nothing in this file runs per frame).
 */
import * as THREE from 'three'
import { roughen } from '../../materials'

export type V3 = [number, number, number]

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _nm = new THREE.Matrix3()
const _v = new THREE.Vector3()
const _l = new THREE.Vector3()
const _c = new THREE.Color()
const _f = new THREE.Color()

/** A transform (shared matrix: consume it right away). Rotation is Euler YXZ: yaw, then pitch, then roll. */
export function T(pos: V3, rot: V3 = [0, 0, 0], scale: number | V3 = 1) {
  _e.set(rot[0], rot[1], rot[2], 'YXZ')
  _q.setFromEuler(_e)
  _p.set(pos[0], pos[1], pos[2])
  if (typeof scale === 'number') _s.set(scale, scale, scale)
  else _s.set(scale[0], scale[1], scale[2])
  return _m.compose(_p, _q, _s)
}

/** Per-vertex colour: world position (x, y, z) and the primitive's local position (lx, ly, lz). */
export type ColorFn = (x: number, y: number, z: number, lx: number, ly: number, lz: number, out: THREE.Color) => void

/** Accumulates transformed triangles with colours into one non-indexed geometry. */
export class Merger {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  /** Add a geometry under transform m, coloured by a colour, a function, or 'vertex' (its own colours). */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation | ColorFn | 'vertex', mul = 1) {
    const p = geo.attributes.position
    const n = geo.attributes.normal
    const idx = geo.index
    _nm.getNormalMatrix(m)
    const own = color === 'vertex' ? geo.attributes.color : null
    const fn = typeof color === 'function' ? (color as ColorFn) : null
    if (!fn && !own) _f.set(color as THREE.ColorRepresentation).multiplyScalar(mul)
    const count = idx ? idx.count : p.count
    for (let k = 0; k < count; k++) {
      const i = idx ? idx.getX(k) : k
      _l.fromBufferAttribute(p, i)
      _v.copy(_l).applyMatrix4(m)
      this.pos.push(_v.x, _v.y, _v.z)
      if (own) this.col.push(own.getX(i) * mul, own.getY(i) * mul, own.getZ(i) * mul)
      else if (fn) {
        fn(_v.x, _v.y, _v.z, _l.x, _l.y, _l.z, _c)
        this.col.push(_c.r * mul, _c.g * mul, _c.b * mul)
      } else this.col.push(_f.r, _f.g, _f.b)
      _v.fromBufferAttribute(n, i).applyMatrix3(_nm).normalize()
      this.nor.push(_v.x, _v.y, _v.z)
    }
    return this
  }
  get triangles() {
    return this.pos.length / 9
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}

/** Flat-shaded copy (each face its own normal), for crisp low-poly facets. */
export function facet(src: THREE.BufferGeometry) {
  const g = src.index ? src.toNonIndexed() : src.clone()
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  return g
}

const base = (g: THREE.BufferGeometry) => g.translate(0, 0.5, 0)

/** Primitives, unit sized. Boxes/cylinders/cones stand on y = 0 (height 1); balls are centred. */
export const PRIM = {
  box: base(new THREE.BoxGeometry(1, 1, 1)),
  boxC: new THREE.BoxGeometry(1, 1, 1),
  cyl4: base(new THREE.CylinderGeometry(1, 1, 1, 4, 1)),
  cyl6: base(new THREE.CylinderGeometry(1, 1, 1, 6, 1)),
  cyl8: base(new THREE.CylinderGeometry(1, 1, 1, 8, 1)),
  cyl12: base(new THREE.CylinderGeometry(1, 1, 1, 12, 1)),
  /** tapered: top radius 0.6 */
  taper8: base(new THREE.CylinderGeometry(0.6, 1, 1, 8, 1)),
  cone4: base(new THREE.ConeGeometry(1, 1, 4, 1)),
  cone6: base(new THREE.ConeGeometry(1, 1, 6, 1)),
  cone8: base(new THREE.ConeGeometry(1, 1, 8, 1)),
  cone12: base(new THREE.ConeGeometry(1, 1, 12, 1)),
  ball0: new THREE.IcosahedronGeometry(1, 0),
  ball1: new THREE.IcosahedronGeometry(1, 1),
  ballF: facet(new THREE.IcosahedronGeometry(1, 1)),
  roof: roofPrism(),
}

/** A gable roof: 1 × 1 footprint on y = 0, ridge along x at y = 1. */
function roofPrism() {
  const v = [
    // two slopes
    -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, 0, -0.5, 0, 0.5, 0.5, 1, 0, -0.5, 1, 0,
    0.5, 0, -0.5, -0.5, 0, -0.5, -0.5, 1, 0, 0.5, 0, -0.5, -0.5, 1, 0, 0.5, 1, 0,
    // gables
    0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0,
  ]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.computeVertexNormals()
  return g
}

/** A roughened, faceted rock (unit radius) for tors, seracs and spires. */
export function rock(seed: number, detail = 1, amount = 0.22) {
  return facet(roughen(new THREE.IcosahedronGeometry(1, detail), amount, 2.2, seed))
}

const _W = new THREE.Matrix4()
const _fq = new THREE.Quaternion()
const _fp = new THREE.Vector3()
const _fs = new THREE.Vector3(1, 1, 1)
const _up = new THREE.Vector3(0, 1, 0)
/** A local frame (origin + yaw about y) to compose parts in: frame.T(...) is world × local. */
export class Frame {
  m = new THREE.Matrix4()
  set(x: number, y: number, z: number, yaw: number, scale = 1) {
    _fq.setFromAxisAngle(_up, yaw)
    this.m.compose(_fp.set(x, y, z), _fq, _fs.set(scale, scale, scale))
    return this
  }
  T(pos: V3, rot: V3 = [0, 0, 0], scale: number | V3 = 1) {
    return _W.multiplyMatrices(this.m, T(pos, rot, scale))
  }
  /** world × between(P, Q) for a unit y-axis primitive stretched between two local points. */
  between(P: V3, Q: V3, rx: number, rz = rx) {
    return _W.multiplyMatrices(this.m, between(P, Q, rx, rz))
  }
  /** World position of a local point. */
  at(lx: number, ly: number, lz: number): V3 {
    _fp.set(lx, ly, lz).applyMatrix4(this.m)
    return [_fp.x, _fp.y, _fp.z]
  }
}

const _dir = new THREE.Vector3()
const _yAxis = new THREE.Vector3(0, 1, 0)
/** Transform that stretches a unit y-axis primitive (base y = 0, top y = 1) from P to Q, radius rx (rz). */
export function between(P: V3, Q: V3, rx: number, rz = rx) {
  _dir.set(Q[0] - P[0], Q[1] - P[1], Q[2] - P[2])
  const len = _dir.length() || 1e-6
  _dir.divideScalar(len)
  _q.setFromUnitVectors(_yAxis, _dir)
  _p.set(P[0], P[1], P[2])
  _s.set(rx, len, rz)
  return _m.compose(_p, _q, _s)
}
