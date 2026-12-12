/**
 * The castle's sparkles (build-castle.md P1): small glowing ice flakes in one instanced mesh, on the glow material so
 * bloom lifts them.
 * - `twinkle`: a chime's burst on each pillar landing.
 * - `swirl`: the peak's spiral, yours or another player's.
 * - `path`: the frost hint, a faint dotted arc to the next top.
 * World.tsx owns it and steps it from its one frame hook. Between uses it is hidden, so it costs no draw (the registry's
 * warm-up compiles hidden meshes too). World coordinates.
 */
import * as THREE from 'three'

/** Flakes in flight at once (twinkles and swirls share them), and the frost path's most dots. */
export const SPARKLE_POOL = 96
export const PATH_DOTS = 24
/** The frost path's dots sit about this far apart (m), at least 6 of them. */
const DOT_GAP = 0.26
const MAX = SPARKLE_POOL + PATH_DOTS

const GRAVITY = 3
/** Icy white-blue, bright enough for bloom; the path is dimmer. */
const BRIGHT = new THREE.Color(1.7, 2.1, 2.7)
const FAINT = new THREE.Color(0.75, 0.95, 1.25)

/** One flake: a small octahedron, its glow in the vertex colours (white) times the instance colour. */
function flakeGeometry(): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(1, 0)
  const n = g.getAttribute('position').count
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3))
  return g
}

const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _up = new THREE.Vector3(0, 1, 0)

export type SparkleOptions = { reduced?: boolean }

export class Sparkles {
  readonly mesh: THREE.InstancedMesh
  private readonly rand: () => number
  // the pool: position, velocity, age, life, size, and for swirls the centre, radius, angle and spin
  private readonly pos = new Float32Array(SPARKLE_POOL * 3)
  private readonly vel = new Float32Array(SPARKLE_POOL * 3)
  private readonly age = new Float32Array(SPARKLE_POOL).fill(Infinity)
  private readonly life = new Float32Array(SPARKLE_POOL)
  private readonly size = new Float32Array(SPARKLE_POOL)
  private readonly swirlC = new Float32Array(SPARKLE_POOL * 3)
  private readonly swirlR = new Float32Array(SPARKLE_POOL)
  private readonly swirlA = new Float32Array(SPARKLE_POOL)
  private readonly swirlW = new Float32Array(SPARKLE_POOL)
  private readonly swirling = new Uint8Array(SPARKLE_POOL)
  private next = 0
  // the frost path: its dots, how much it shows (0..1) and whether it should
  private readonly dots = new Float32Array(PATH_DOTS * 3)
  private nDots = 0
  private shown = 0
  private want = false
  private t = 0

  /** `rand` for repeatable tests; Math.random otherwise. */
  constructor(material: THREE.Material, rand: () => number = Math.random) {
    this.rand = rand
    this.mesh = new THREE.InstancedMesh(flakeGeometry(), material, MAX)
    this.mesh.name = 'castle-sparkles'
    this.mesh.count = 0
    this.mesh.visible = false
    this.mesh.castShadow = false
    this.mesh.receiveShadow = false
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    // per-flake brightness (set from the start, so the warmed shader is the one that draws)
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3)
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
  }

  /** Flakes drawn this frame (0 when nothing shows). */
  get live(): number {
    return this.mesh.count
  }

  /** How much the frost path shows, 0..1. */
  get pathShown(): number {
    return this.shown
  }

  /** The frost path's dots (drawn while it shows). */
  get pathDots(): number {
    return this.nDots
  }

  private slot(): number {
    // the oldest flake gives way when the pool is full
    for (let k = 0; k < SPARKLE_POOL; k++) {
      const i = (this.next + k) % SPARKLE_POOL
      if (this.age[i] >= this.life[i]) {
        this.next = (i + 1) % SPARKLE_POOL
        return i
      }
    }
    const i = this.next
    this.next = (i + 1) % SPARKLE_POOL
    return i
  }

  /** A chime's twinkle: a few flakes popping up and out of (x, y, z) and drifting down. */
  twinkle(x: number, y: number, z: number, o: SparkleOptions = {}): void {
    const r = this.rand, n = o.reduced ? 4 : 10, slow = o.reduced ? 0.5 : 1
    for (let k = 0; k < n; k++) {
      const i = this.slot(), j = i * 3
      const a = r() * Math.PI * 2, v = (0.8 + 1.4 * r()) * slow
      this.pos[j] = x + Math.cos(a) * 0.25
      this.pos[j + 1] = y + 0.05
      this.pos[j + 2] = z + Math.sin(a) * 0.25
      this.vel[j] = Math.cos(a) * v * 0.6
      this.vel[j + 1] = (1.2 + 1.6 * r()) * slow
      this.vel[j + 2] = Math.sin(a) * v * 0.6
      this.age[i] = 0
      this.life[i] = 0.5 + 0.35 * r()
      this.size[i] = 0.035 + 0.03 * r()
      this.swirling[i] = 0
    }
  }

  /** The peak's swirl: flakes spiralling up round a standing player whose feet are at (x, y, z). */
  swirl(x: number, y: number, z: number, o: SparkleOptions = {}): void {
    const r = this.rand, n = o.reduced ? 12 : 36, slow = o.reduced ? 0.5 : 1
    for (let k = 0; k < n; k++) {
      const i = this.slot(), j = i * 3
      this.swirlC[j] = x
      this.swirlC[j + 1] = y + 0.1 + r() * 0.5
      this.swirlC[j + 2] = z
      this.swirlR[i] = 0.55 + 0.45 * r()
      this.swirlA[i] = (k / n) * Math.PI * 2 + r() * 0.4
      this.swirlW[i] = (2.4 + 1.2 * r()) * slow
      this.vel[j + 1] = (0.9 + 0.9 * r()) * slow
      this.age[i] = 0
      this.life[i] = 1.2 + 0.6 * r()
      this.size[i] = 0.04 + 0.035 * r()
      this.swirling[i] = 1
    }
  }

  /** The frost hint: a dotted arc from `a` to `b` (world points), or none (null). It fades in and out. */
  path(a: THREE.Vector3 | null, b?: THREE.Vector3, lift = 0.7): void {
    this.want = !!a && !!b
    if (!a || !b) return
    const n = (this.nDots = THREE.MathUtils.clamp(Math.round(a.distanceTo(b) / DOT_GAP), 6, PATH_DOTS))
    for (let k = 0; k < n; k++) {
      const u = (k + 1) / (n + 1), j = k * 3
      this.dots[j] = a.x + (b.x - a.x) * u
      this.dots[j + 1] = a.y + (b.y - a.y) * u + 4 * lift * u * (1 - u)
      this.dots[j + 2] = a.z + (b.z - a.z) * u
    }
  }

  /** Advances everything by dt seconds (the frame hook's dt). */
  step(dt: number): void {
    dt = Math.min(Math.max(dt, 0), 0.1)
    this.t += dt
    this.shown = THREE.MathUtils.clamp(this.shown + (this.want ? dt / 0.4 : -dt / 0.3), 0, 1)
    let w = 0
    const col = this.mesh.instanceColor!
    for (let i = 0; i < SPARKLE_POOL; i++) {
      if (this.age[i] >= this.life[i]) continue
      this.age[i] += dt
      const u = this.age[i] / this.life[i]
      if (u >= 1) continue
      const j = i * 3
      if (this.swirling[i]) {
        this.swirlA[i] += this.swirlW[i] * dt
        this.swirlC[j + 1] += this.vel[j + 1] * dt
        const rr = this.swirlR[i] * (1 - 0.35 * u)
        this.pos[j] = this.swirlC[j] + Math.cos(this.swirlA[i]) * rr
        this.pos[j + 1] = this.swirlC[j + 1]
        this.pos[j + 2] = this.swirlC[j + 2] + Math.sin(this.swirlA[i]) * rr
      } else {
        this.vel[j + 1] -= GRAVITY * dt
        for (let a = 0; a < 3; a++) this.pos[j + a] += this.vel[j + a] * dt
      }
      // pop in, glint, fade out
      const s = this.size[i] * Math.min(1, u * 8) * (1 - u * u) * (0.75 + 0.25 * Math.sin(this.t * 18 + i))
      _p.set(this.pos[j], this.pos[j + 1], this.pos[j + 2])
      _q.setFromAxisAngle(_up, this.t * 3 + i)
      this.mesh.setMatrixAt(w, _m.compose(_p, _q, _s.setScalar(s)))
      col.setXYZ(w, BRIGHT.r, BRIGHT.g, BRIGHT.b)
      w++
    }
    if (this.shown > 0) {
      for (let k = 0; k < this.nDots; k++) {
        const j = k * 3
        // a slow shimmer running along the arc toward the next top
        const s = 0.055 * this.shown * (0.55 + 0.45 * Math.sin(this.t * 4 - k * 0.7))
        _p.set(this.dots[j], this.dots[j + 1], this.dots[j + 2])
        _q.setFromAxisAngle(_up, this.t + k)
        this.mesh.setMatrixAt(w, _m.compose(_p, _q, _s.setScalar(s)))
        col.setXYZ(w, FAINT.r, FAINT.g, FAINT.b)
        w++
      }
    }
    this.mesh.count = w
    this.mesh.visible = w > 0
    if (w > 0) {
      this.mesh.instanceMatrix.needsUpdate = true
      col.needsUpdate = true
    }
  }

  /** Frees the flakes' buffers (the material is the caller's). */
  dispose(): void {
    this.mesh.geometry.dispose()
    this.mesh.dispose()
  }
}
