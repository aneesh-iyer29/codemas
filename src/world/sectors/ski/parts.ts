/**
 * Geometry helpers for the ski sector's props: unit primitives shared by every part, small constructors
 * that turn them into buildProp() parts (boxes, rods, beams between two points, cones), and the palette.
 */
import * as THREE from 'three'
import type { Part } from '../scatter'

export type V3 = [number, number, number]

/** The ski sector's palette (sRGB). */
export const C = {
  groomed: '#fbfcff',
  corduroy: '#e4eaf5',
  blue: '#2a6fd6',
  red: '#d63a3a',
  black: '#222226',
  green: '#2f9a4a',
  orange: '#ff7a1a',
  yellow: '#f2c230',
  steel: '#6b7280',
  steelDark: '#4a505c',
  steelLight: '#9aa2ae',
  fir: '#1f3b30',
  firLight: '#2b4d3f',
  trunk: '#4a3426',
  wood: '#7a4a2c',
  woodLight: '#a8754a',
  woodDark: '#4e2f1c',
  shutter: '#2f6b4a',
  rock: '#7c7f88',
  rockLight: '#9a9da7',
  rockDark: '#5d6069',
  snow: '#f4f7ff',
  white: '#ffffff',
  cream: '#f1e6cf',
  glass: '#26324a',
  rubber: '#26262b',
  concrete: '#a7a9ae',
  chair: '#e0542e',
  pink: '#ff5fa2',
  purple: '#7a4fd0',
  teal: '#2bb5a8',
} as const

const cache = new Map<string, THREE.BufferGeometry>()
const once = (key: string, make: () => THREE.BufferGeometry) => {
  let g = cache.get(key)
  if (!g) cache.set(key, (g = make()))
  return g
}

/** Unit box (1×1×1, centred). */
export const BOX = once('box', () => new THREE.BoxGeometry(1, 1, 1))
/** Unit cylinder (radius 1, height 1, centred), optionally tapered (top radius `top`). */
export const cylGeo = (seg = 8, top = 1) => once(`cyl${seg}-${top}`, () => new THREE.CylinderGeometry(top, 1, 1, seg))
/** Unit cone (radius 1, height 1, centred). */
export const coneGeo = (seg = 8) => once(`cone${seg}`, () => new THREE.ConeGeometry(1, 1, seg))
/** Unit sphere (radius 1). */
export const ballGeo = (detail = 1) => once(`ball${detail}`, () => new THREE.IcosahedronGeometry(1, detail))
/** Unit half-sphere dome (radius 1, flat side down at y = 0). */
export const domeGeo = (seg = 12) => once(`dome${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(3, seg / 3), 0, Math.PI * 2, 0, Math.PI / 2))
/** Unit torus (ring radius 1). */
export const torusGeo = (tube = 0.08, seg = 16) => once(`torus${tube}-${seg}`, () => new THREE.TorusGeometry(1, tube, 5, seg))

type Opt = { glow?: boolean; intensity?: number }

export const box = (size: V3, color: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], o: Opt = {}): Part => ({ geo: BOX, color, pos, rot, scale: size, ...o })
/** Vertical cylinder of radius r and height h, centred at pos (seg sides; `top` tapers the top radius). */
export const cyl = (r: number, h: number, color: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], seg = 8, top = 1, o: Opt = {}): Part => ({ geo: cylGeo(seg, top), color, pos, rot, scale: [r, h, r], ...o })
/** Cone of radius r and height h, centred at pos. */
export const cone = (r: number, h: number, color: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], seg = 8, o: Opt = {}): Part => ({ geo: coneGeo(seg), color, pos, rot, scale: [r, h, r], ...o })
/** Ellipsoid with radii s, centred at pos. */
export const ball = (s: V3 | number, color: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], detail = 1, o: Opt = {}): Part => ({ geo: ballGeo(detail), color, pos, rot, scale: s, ...o })

const _up = new THREE.Vector3(0, 1, 0)
const _d = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
function orient(a: V3, b: V3) {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const len = _d.length()
  _q.setFromUnitVectors(_up, _d.normalize())
  _e.setFromQuaternion(_q)
  return { len, rot: [_e.x, _e.y, _e.z] as V3, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] as V3 }
}
/** XYZ Euler angles (as parts and items expect) for a turn to `yaw` with local +Z then climbing by `pitch`. */
export function yawPitch(yaw: number, pitch: number): V3 {
  _e.set(-pitch, yaw, 0, 'YXZ')
  _q.setFromEuler(_e)
  _e.setFromQuaternion(_q, 'XYZ')
  return [_e.x, _e.y, _e.z]
}
/** A round rod from a to b. */
export function rod(a: V3, b: V3, r: number, color: string, seg = 6, o: Opt = {}): Part {
  const { len, rot, mid } = orient(a, b)
  return { geo: cylGeo(seg), color, pos: mid, rot, scale: [r, len, r], ...o }
}
/** A square beam (w × w) from a to b. */
export function beam(a: V3, b: V3, w: number, color: string, o: Opt = {}): Part {
  const { len, rot, mid } = orient(a, b)
  return { geo: BOX, color, pos: mid, rot, scale: [w, len, w], ...o }
}
/** A sagging cable from a to b as `n` rod segments (sag = metres of droop at the middle). */
export function cable(a: V3, b: V3, sag: number, r: number, color: string, n = 6): Part[] {
  const out: Part[] = []
  let prev = a
  for (let i = 1; i <= n; i++) {
    const t = i / n
    const p: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]
    out.push(rod(prev, p, r, color, 4))
    prev = p
  }
  return out
}

/** The triangles of one material group of a geometry (ExtrudeGeometry: 0 = the shape's faces, 1 = the sides). */
export function geoGroup(g: THREE.BufferGeometry, index: number) {
  const src = g.index ? g.toNonIndexed() : g
  const pos = src.attributes.position as THREE.BufferAttribute
  const ranges = src.groups.filter((r) => r.materialIndex === index)
  const n = ranges.reduce((a, r) => a + Math.min(r.count, pos.count - r.start), 0)
  const out = new Float32Array(n * 3)
  let k = 0
  for (const r of ranges) for (let i = r.start; i < Math.min(r.start + r.count, pos.count); i++) out.set([pos.getX(i), pos.getY(i), pos.getZ(i)], 3 * k++)
  const res = new THREE.BufferGeometry()
  res.setAttribute('position', new THREE.BufferAttribute(out, 3))
  res.computeVertexNormals()
  return res
}

/** Mirror helper: the same parts at +x and −x. */
export const both = (f: (s: 1 | -1) => Part[]) => [...f(1), ...f(-1)]
