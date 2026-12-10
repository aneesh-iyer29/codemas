/**
 * Small shared geometry for the lake feature: the rod's unit cylinder, and the catches (a wrapped gift with a fish charm,
 * an old boot, a char, the bobber) as single vertex-coloured meshes.
 */
import * as THREE from 'three'
import { PAPERS, WRAP_GOLDEN } from './lakePile'

/** A unit cylinder standing on the origin (base at y 0, top at y 1), radius 1. */
export function rodGeometry(): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(1, 1, 1, 8, 1).translate(0, 0.5, 0)
}

type Paint = string | ((x: number, y: number, z: number) => string)
const col = new THREE.Color()

/** Merges parts into one non-indexed geometry with a colour per triangle (painted at its centroid). */
export function merge(parts: { geo: THREE.BufferGeometry; paint: Paint }[]): THREE.BufferGeometry {
  const pos: number[] = []
  const nor: number[] = []
  const cols: number[] = []
  for (const { geo, paint } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.computeVertexNormals()
    const p = g.attributes.position as THREE.BufferAttribute
    const n = g.attributes.normal as THREE.BufferAttribute
    for (let i = 0; i < p.count; i += 3) {
      const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3
      const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3
      const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3
      col.set(typeof paint === 'string' ? paint : paint(cx, cy, cz))
      for (let k = 0; k < 3; k++) {
        pos.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k))
        nor.push(n.getX(i + k), n.getY(i + k), n.getZ(i + k))
        cols.push(col.r, col.g, col.b)
      }
    }
    if (g !== geo) g.dispose()
    geo.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  out.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  return out
}

/** Whether a point on a wrap shows the pattern's ink (stripes, polka dots, plaid, zigzags), in metres on the paper. */
export function inked(pattern: number, a: number, b: number): boolean {
  switch (pattern & 3) {
    case 0:
      return ((((a + b) / 0.12) % 1) + 1) % 1 < 0.42
    case 1: {
      const u = ((a / 0.15) % 1 + 1) % 1 - 0.5
      const w = ((b / 0.15) % 1 + 1) % 1 - 0.5
      return u * u + w * w < 0.07
    }
    case 2:
      return (((a / 0.14) % 1) + 1) % 1 < 0.22 || (((b / 0.14) % 1) + 1) % 1 < 0.22
    default: {
      const z = Math.abs(((a / 0.1) % 2 + 2) % 2 - 1) * 0.06
      return ((((b - z) / 0.11) % 1) + 1) % 1 < 0.35
    }
  }
}

/** The golden gift's foil (fishing.md §5, `aWrap = 48`; the pile's shader uses the same gold): plain, no pattern. */
export const GOLD_FOIL = { hex: '#e9b949', ink: '#e9b949', name: 'gold foil' } as const

/**
 * A catch as one mesh, centred on the origin. `wrap` and `coat` matter for the gift (paper, pattern, ribbon); wrap 48 is
 * the golden gift's foil.
 */
export function catchGeometry(kind: 'gift' | 'boot' | 'fish' | 'bobber', wrap: number, coat: string): THREE.BufferGeometry {
  if (kind === 'bobber') {
    return merge([
      { geo: new THREE.SphereGeometry(0.07, 10, 6), paint: (_x, y) => (y > 0.004 ? '#f4f2ee' : '#d23a3a') },
      { geo: new THREE.CylinderGeometry(0.008, 0.008, 0.07, 5).translate(0, 0.1, 0), paint: '#2b2b30' },
    ])
  }
  if (kind === 'boot') {
    return merge([
      { geo: new THREE.BoxGeometry(0.13, 0.26, 0.15).translate(0, 0.06, -0.05), paint: '#5a3a28' },
      { geo: new THREE.BoxGeometry(0.13, 0.1, 0.17).translate(0, -0.03, 0.1), paint: '#5a3a28' },
      { geo: new THREE.BoxGeometry(0.14, 0.03, 0.33).translate(0, -0.09, 0.03), paint: '#2b1d14' },
      { geo: new THREE.TorusGeometry(0.05, 0.008, 4, 8).rotateY(Math.PI / 2).translate(0, 0.2, -0.05), paint: '#3a2a1e' },
    ])
  }
  if (kind === 'fish') {
    return merge([
      { geo: new THREE.SphereGeometry(1, 12, 8).scale(0.055, 0.07, 0.2), paint: (_x, y) => (y < -0.012 ? '#e8a0a8' : '#8fb3c8') },
      { geo: new THREE.ConeGeometry(0.06, 0.1, 4).rotateX(-Math.PI / 2).scale(0.25, 1, 1).translate(0, 0, 0.24), paint: '#7a9db3' },
      { geo: new THREE.SphereGeometry(0.012, 5, 4).translate(0.04, 0.02, -0.13), paint: '#1b1b1f' },
      { geo: new THREE.SphereGeometry(0.012, 5, 4).translate(-0.04, 0.02, -0.13), paint: '#1b1b1f' },
    ])
  }
  const golden = wrap >= WRAP_GOLDEN
  const paper = golden ? GOLD_FOIL : (PAPERS[Math.max(0, Math.min(11, wrap >> 2))] ?? PAPERS[0])
  const pattern = wrap & 3
  const W = 0.34
  const H = 0.27
  const D = 0.3
  // the paper: pattern by face, sampled in metres across the face
  const paint = (x: number, y: number, z: number) => {
    const ax = Math.abs(x) / (W / 2)
    const ay = Math.abs(y) / (H / 2)
    const az = Math.abs(z) / (D / 2)
    const [a, b] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y]
    return !golden && inked(pattern, a, b) ? paper.ink : paper.hex
  }
  return merge([
    { geo: new THREE.BoxGeometry(W, H, D, 8, 7, 8), paint },
    { geo: new THREE.BoxGeometry(W + 0.006, H + 0.006, 0.055), paint: coat },
    { geo: new THREE.BoxGeometry(0.055, H + 0.006, D + 0.006), paint: coat },
    { geo: new THREE.TorusGeometry(0.05, 0.016, 4, 8).rotateY(0.7).translate(0.035, H / 2 + 0.03, 0), paint: coat },
    { geo: new THREE.TorusGeometry(0.05, 0.016, 4, 8).rotateY(-0.7).translate(-0.035, H / 2 + 0.03, 0), paint: coat },
    // the fish charm on a short cord from the bow
    { geo: new THREE.CylinderGeometry(0.003, 0.003, 0.09, 3).translate(0.07, H / 2 - 0.02, 0.03), paint: '#d8c48a' },
    { geo: new THREE.OctahedronGeometry(0.03, 0).scale(1.6, 0.8, 0.4).translate(0.07, H / 2 - 0.08, 0.035), paint: '#e9c35a' },
  ])
}
