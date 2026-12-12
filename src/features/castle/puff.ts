/**
 * The castle's snow puff (build-castle.md P0 6): up to 24 soft snow clumps in one instanced mesh, thrown up and out
 * where the pile catches the player, then falling back as they shrink. World.tsx owns it, steps it from its one frame
 * hook and gives it the castle's lit snow material; it casts no shadow. Between bursts it draws nothing (count 0).
 * World coordinates.
 */
import * as THREE from 'three'

/** Clumps in a burst, and with reduced motion. */
export const PUFF_MAX = 24
export const PUFF_REDUCED = 10

export type BurstOptions = {
  /** World y the clumps settle on. */
  floor: number
  /** A horizontal world direction to throw them along (unit, or near it); none throws them all round. */
  out?: { x: number; z: number }
  /** With `out`: start them across a patch this wide and tall (half sizes, m) facing `out`, not round one point. */
  spread?: { w: number; h: number }
  /** 0..1: how hard (a bigger drop throws them farther and bigger). */
  strength?: number
  /** prefersReducedMotion(): fewer clumps, slower and shorter. */
  reduced?: boolean
}

const GRAVITY = 7.5
const DRAG = 2.2
const GROW = 0.06

function clumpGeometry(): THREE.BufferGeometry {
  // a round low-poly ball (smooth normals), white on top shading to the castle's snow blue underneath
  const g = new THREE.IcosahedronGeometry(1, 1)
  const top = new THREE.Color('#f6f9fd'), low = new THREE.Color('#d6e2f1')
  const pos = g.getAttribute('position')
  const col = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    c.lerpColors(low, top, THREE.MathUtils.clamp(pos.getY(i) * 0.5 + 0.5, 0, 1))
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _spin = new THREE.Quaternion()
const _axis = new THREE.Vector3()
const _e = new THREE.Euler()

export class Puff {
  readonly mesh: THREE.InstancedMesh
  /** Seconds since the last burst (Infinity before any). */
  age = Infinity
  private n = 0
  private span = 0
  private floor = 0
  private readonly pos = new Float32Array(PUFF_MAX * 3)
  private readonly vel = new Float32Array(PUFF_MAX * 3)
  /** each clump's size and its squash (x, y, z factors) */
  private readonly size = new Float32Array(PUFF_MAX)
  private readonly shape = new Float32Array(PUFF_MAX * 3)
  private readonly life = new Float32Array(PUFF_MAX)
  private readonly turn = new Float32Array(PUFF_MAX * 4)
  private readonly rot = Array.from({ length: PUFF_MAX }, () => new THREE.Quaternion())
  private readonly rand: () => number

  /** `rand` for repeatable bursts (tests); Math.random otherwise. */
  constructor(material: THREE.Material, rand: () => number = Math.random) {
    this.rand = rand
    this.mesh = new THREE.InstancedMesh(clumpGeometry(), material, PUFF_MAX)
    this.mesh.name = 'castle-puff'
    this.mesh.count = 0
    this.mesh.castShadow = false
    this.mesh.receiveShadow = false
    // the clumps fly a metre or two from wherever the burst is: no stale bounds to cull them by
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  }

  /** Clumps alive in the current burst (0 between bursts). */
  get live(): number {
    return this.mesh.count
  }

  /** Throws a new burst from (x, y, z), replacing any still in the air. */
  burst(x: number, y: number, z: number, o: BurstOptions): void {
    const r = this.rand
    const k = THREE.MathUtils.clamp(o.strength ?? 1, 0, 1)
    const slow = o.reduced ? 0.6 : 1
    const out = o.out, sp = o.spread
    this.n = o.reduced ? PUFF_REDUCED : PUFF_MAX
    this.floor = o.floor
    this.span = 0
    for (let i = 0; i < this.n; i++) {
      const j = i * 3
      // up and outward, all round or leaning along `out`
      const a = r() * Math.PI * 2
      const up = 0.3 + 0.7 * r()
      const h = Math.sqrt(1 - up * up)
      let dx = h * Math.cos(a), dy = up, dz = h * Math.sin(a)
      if (out) {
        dx += out.x * 0.9
        dz += out.z * 0.9
        const l = Math.hypot(dx, dy, dz)
        dx /= l
        dy /= l
        dz /= l
      }
      const v = (1.6 + 2.6 * r()) * (0.55 + 0.45 * k) * slow
      this.vel[j] = dx * v
      this.vel[j + 1] = dy * v
      this.vel[j + 2] = dz * v
      if (out && sp) {
        // across the patch the body passes through (out × up is across it)
        const across = (r() * 2 - 1) * sp.w, high = (r() * 2 - 1) * sp.h
        this.pos[j] = x - out.z * across + out.x * 0.1
        this.pos[j + 1] = y + high
        this.pos[j + 2] = z + out.x * across + out.z * 0.1
      } else {
        // from a little cloud round the point, not one spot
        this.pos[j] = x + dx * 0.25 + (r() - 0.5) * 0.3
        this.pos[j + 1] = y + (r() - 0.5) * 0.3
        this.pos[j + 2] = z + dz * 0.25 + (r() - 0.5) * 0.3
      }
      this.size[i] = (0.08 + 0.1 * r()) * (0.8 + 0.4 * k)
      this.shape[j] = 0.8 + 0.35 * r()
      this.shape[j + 1] = 0.7 + 0.3 * r()
      this.shape[j + 2] = 0.8 + 0.35 * r()
      this.life[i] = (0.7 + 0.4 * r()) * slow
      this.span = Math.max(this.span, this.life[i])
      this.rot[i].setFromEuler(_e.set(r() * 6.3, r() * 6.3, r() * 6.3))
      _axis.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize()
      this.turn[i * 4] = _axis.x
      this.turn[i * 4 + 1] = _axis.y
      this.turn[i * 4 + 2] = _axis.z
      this.turn[i * 4 + 3] = (2 + 4 * r()) * slow
    }
    this.age = 0
    this.mesh.count = this.n
    this.write(0)
  }

  /** Advances the burst by dt seconds (the frame hook's dt). Does nothing between bursts. */
  step(dt: number): void {
    if (this.mesh.count === 0) return
    if (this.age >= this.span) {
      this.mesh.count = 0
      return
    }
    this.write(Math.min(Math.max(dt, 0), 0.1))
  }

  private write(dt: number): void {
    this.age += dt
    const t = this.age
    const drag = Math.exp(-DRAG * dt)
    for (let i = 0; i < this.n; i++) {
      const j = i * 3
      if (dt > 0) {
        this.vel[j + 1] -= GRAVITY * dt
        for (let a = 0; a < 3; a++) {
          this.vel[j + a] *= drag
          this.pos[j + a] += this.vel[j + a] * dt
        }
        const rest = this.floor + this.size[i] * 0.6
        if (this.pos[j + 1] < rest) {
          // settled on the snow: stop falling, slide to a halt
          this.pos[j + 1] = rest
          this.vel[j + 1] = 0
          this.vel[j] *= 0.5
          this.vel[j + 2] *= 0.5
        }
      }
      const u = t / this.life[i]
      const s = u >= 1 ? 0 : this.size[i] * Math.min(1, t / GROW + 0.25) * Math.pow(1 - u, 0.7)
      _axis.set(this.turn[i * 4], this.turn[i * 4 + 1], this.turn[i * 4 + 2])
      _spin.setFromAxisAngle(_axis, this.turn[i * 4 + 3] * t)
      _q.multiplyQuaternions(_spin, this.rot[i])
      _p.set(this.pos[j], this.pos[j + 1], this.pos[j + 2])
      _s.set(s * this.shape[j], s * this.shape[j + 1], s * this.shape[j + 2])
      this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s))
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }

  /** Frees the clumps' buffers (the material is the caller's). */
  dispose(): void {
    this.mesh.geometry.dispose()
    this.mesh.dispose()
  }
}
