/**
 * The rail's glowing bits as one instanced draw (train.md §5.2, §5.3): halt dial lamps, lamp-post heads and the
 * semaphore lenses, crossing lamps and the avenue's ground lamps, and the halts' small glowing ornaments. Each is an
 * instance of one low-poly ball, squashed and turned as it needs, coloured by `instanceColor` (HDR: above the bloom
 * threshold when lit). The pool is filled once as the halts and crossings are laid; after that only colours change,
 * and the colour buffer uploads only on a frame that changed one.
 */
import * as THREE from 'three'
import { glowMaterial } from '../sectors/scatter'

export type LampSpec = { x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number; color: THREE.ColorRepresentation; intensity?: number }

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _y = new THREE.Vector3(0, 1, 0)
const _c = new THREE.Color()

/** A ball with white vertex colours (glowMaterial multiplies them by the instance colour). */
function ballGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 1)
  const n = g.getAttribute('position').count
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3))
  return g
}

export class LampPool {
  private readonly specs: LampSpec[] = []
  mesh: THREE.InstancedMesh | null = null
  private dirty = false

  /** Adds a lamp (before `build`); returns its index. */
  add(l: LampSpec): number {
    this.specs.push(l)
    return this.specs.length - 1
  }

  get count(): number {
    return this.specs.length
  }

  /** The instanced mesh for every lamp added so far, in its starting colours. */
  build(): THREE.InstancedMesh {
    const n = Math.max(1, this.specs.length)
    const mesh = new THREE.InstancedMesh(ballGeometry(), glowMaterial(), n)
    mesh.name = 'rail-lamps'
    mesh.count = this.specs.length
    this.specs.forEach((l, i) => {
      _q.setFromAxisAngle(_y, l.yaw)
      mesh.setMatrixAt(i, _m.compose(_p.set(l.x, l.y, l.z), _q, _s.set(l.sx, l.sy, l.sz)))
      mesh.setColorAt(i, _c.set(l.color).multiplyScalar(l.intensity ?? 1))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
    mesh.frustumCulled = true
    this.mesh = mesh
    return mesh
  }

  /** Sets lamp i's colour (linear RGB, HDR allowed). Cheap to call every frame with the same values. */
  set(i: number, r: number, g: number, b: number) {
    const m = this.mesh
    if (!m || !m.instanceColor || i < 0 || i >= m.count) return
    const a = m.instanceColor.array as Float32Array
    const o = i * 3
    if (a[o] === r && a[o + 1] === g && a[o + 2] === b) return
    a[o] = r
    a[o + 1] = g
    a[o + 2] = b
    this.dirty = true
  }

  /** Uploads the colours if any changed since the last flush. */
  flush() {
    if (this.dirty && this.mesh?.instanceColor) this.mesh.instanceColor.needsUpdate = true
    this.dirty = false
  }

  dispose() {
    this.mesh?.geometry.dispose()
    this.mesh?.dispose()
    this.mesh = null
  }
}

/** Lamp colours, linear and pre-scaled (lit ones bloom). */
export const LAMP = {
  redOn: [3.2, 0.32, 0.16],
  redOff: [0.12, 0.02, 0.015],
  amberOn: [3.0, 1.35, 0.22],
  amberOff: [0.14, 0.07, 0.02],
  greenOn: [0.35, 2.6, 0.6],
  head: [2.6, 1.9, 1.0],
} as const
