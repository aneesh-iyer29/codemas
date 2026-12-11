/**
 * Level crossings (train.md §3.5, §4.5, §5.3; build-rail changes 10 and 11):
 * - every crossing gets a flush plank deck (its top level with the rail heads, 0.40 over the bed) with packed ramps down
 *   to the ground either side, so a path crosses without stepping over rails; its colliders are 'rideable', so skiers
 *   and sleds aren't stopped by them;
 * - h1–h4 and h7–h12: a crossbuck post each side at d ±4.2, diagonally placed (the outer one left of the path seen
 *   from the tree, the inner one right), each with 2 red lamps and a 4.2 m red-and-white arm over its half of the path;
 *   at h3 the posts stand 6.5 m from the ski lane's axis;
 * - h6, the avenue in the spawn sightline: the deck with white edge stripes, 4 ground lamps a side and 4 bollards
 *   0.85 m tall; nothing over 1 m;
 * - the library footpath crossing (θ 127.1): planks and a 1.1 m crossbuck each side, no barrier.
 * Decks, posts, bollards and stripes are static, written into the track chunks (`crossingStatic`); the arms (one
 * InstancedMesh) and the lamps (the shared LampPool) follow `crossingPhase` while the rail is on.
 */
import * as THREE from 'three'
import type { ColliderDef } from '../sectors/scatter'
import { ringLength } from './route'
import { CROSSINGS, FOOTPATH_CROSSING } from './stops'
import { crossingPhase } from './timetable'
import { col, Frame, Geo, newTrackAt, SLEEPER_TOP, trackAt, trackBox } from './kit'
import { LAMP, type LampPool } from './lamps'

const L = ringLength()
const mod = (a: number, n: number) => ((a % n) + n) % n

export type DeckKind = 'barrier' | 'ski' | 'avenue' | 'foot'
/** A crossing deck: centre s, length along the line, and its CROSSINGS index for `crossingPhase` (−1: no lamps). */
export type Deck = { id: string; s: number; len: number; kind: DeckKind; phase: number }

/** Planks 6 m along the line (a spoke path plus 2 m), 8 m at the ski lane, 6.4 m for the 4.4 m avenue, 4 m for the trail. */
export const DECKS: readonly Deck[] = [
  ...CROSSINGS.map((c, i): Deck => {
    const kind: DeckKind = c.id === 'h6' ? 'avenue' : c.id === 'h3' ? 'ski' : 'barrier'
    return { id: c.id, s: c.s, len: kind === 'ski' ? 8 : kind === 'avenue' ? 6.4 : 6, kind, phase: i }
  }),
  { id: 'trail', s: FOOTPATH_CROSSING.s, len: 4, kind: 'foot', phase: -1 },
]

export const DECK_TOP = 0.4
const DECK_HALF = 1.3
const RAMP_END = 3.9
/** The deck's or a ramp's surface over the bed at offset d. */
const surfaceY = (d: number) => (Math.abs(d) <= DECK_HALF ? DECK_TOP : DECK_TOP * (1 - (Math.abs(d) - DECK_HALF) / (RAMP_END - DECK_HALF)))
/** h6's ground lamps: set into the ramps' lower half, since the avenue's paving covers the ground past their feet. */
const GROUND_LAMP_D = 2.9
/** Planks run along the rails: [centre d, half-width], two outside each rail and four between, clear of the flangeways. */
const PLANKS: readonly (readonly [number, number])[] = [
  [-1.17, 0.12], [-0.92, 0.12], [-0.465, 0.15], [-0.155, 0.15], [0.155, 0.15], [0.465, 0.15], [0.92, 0.12], [1.17, 0.12],
]
const PLANK_A = col('#7a6048'), PLANK_B = col('#6e5440'), PLANK_TOP_A = col('#8a7058'), PLANK_TOP_B = col('#7d634c')
const RAMP_C = col('#b9b2a6'), STRIPE = col('#f2f0ea')
const POST_WHITE = col('#ece8de'), POST_DARK = col('#2b2a2e'), SIGN_RED = col('#b8262c'), FOOT_C = col('#8d8a84'), BOLLARD = col('#d8d2c6'), BOLLARD_BAND = col('#b8262c')

/** Where a deck's posts stand, and which way their arms reach (+1: along +s). */
export function postsOf(k: Deck): { s: number; d: number; reach: number; face: number }[] {
  if (k.kind === 'avenue') return []
  if (k.kind === 'foot') return [
    { s: k.s - (k.len / 2 + 0.6), d: 3.3, reach: 0, face: 1 },
    { s: k.s + (k.len / 2 + 0.6), d: -3.3, reach: 0, face: -1 },
  ]
  const lat = k.kind === 'ski' ? 6.5 : k.len / 2 + 0.6
  // the outer post faces walkers coming in from outside (+d), the inner one walkers coming from the tree
  return [
    { s: k.s - lat, d: 4.2, reach: 1, face: 1 },
    { s: k.s + lat, d: -4.2, reach: -1, face: -1 },
  ]
}

const _t = newTrackAt(), _t2 = newTrackAt()
const fr = new Frame()

/** One side's ramp: from the deck edge at DECK_TOP down to the ground at RAMP_END, along s0..s1, with end caps. */
function ramp(g: Geo, s0: number, s1: number, side: number) {
  const n = Math.max(1, Math.ceil((s1 - s0) / 2))
  const d0 = side * DECK_HALF, d1 = side * RAMP_END
  for (let i = 0; i < n; i++) {
    const a = trackAt(s0 + ((s1 - s0) * i) / n, _t), b = trackAt(s0 + ((s1 - s0) * (i + 1)) / n, _t2)
    const ny = 1, no = (side * DECK_TOP) / (RAMP_END - DECK_HALF)
    const nx = ((a.ox + b.ox) / 2) * no, nz = ((a.oz + b.oz) / 2) * no
    const l = Math.hypot(nx, ny, nz)
    g.quad(
      a.x + a.ox * d0, a.bed + DECK_TOP, a.z + a.oz * d0,
      b.x + b.ox * d0, b.bed + DECK_TOP, b.z + b.oz * d0,
      b.x + b.ox * d1, b.bed, b.z + b.oz * d1,
      a.x + a.ox * d1, a.bed, a.z + a.oz * d1,
      nx / l, ny / l, nz / l, RAMP_C,
    )
  }
  // end caps (triangles, as degenerate quads), and the deck edge's lip down to the ramp's foot level
  for (const [s, f] of [[s0, -1], [s1, 1]] as const) {
    const t = trackAt(s, _t)
    g.quad(
      t.x + t.ox * d0, t.bed + DECK_TOP, t.z + t.oz * d0,
      t.x + t.ox * d1, t.bed - 0.05, t.z + t.oz * d1,
      t.x + t.ox * d1, t.bed - 0.05, t.z + t.oz * d1,
      t.x + t.ox * d0, t.bed - 0.05, t.z + t.oz * d0,
      t.fx * f, 0, t.fz * f, RAMP_C,
    )
  }
}

/** A white stripe across the deck and both ramps at s, 0.15 wide, just proud of their surfaces. */
function stripe(g: Geo, s: number) {
  const a = trackAt(s - 0.075, _t), b = trackAt(s + 0.075, _t2)
  const y = (d: number) => surfaceY(d) + 0.012
  const ds = [-RAMP_END + 0.1, -DECK_HALF, DECK_HALF, RAMP_END - 0.1]
  for (let i = 0; i < 3; i++) {
    const d0 = ds[i], d1 = ds[i + 1]
    g.quad(
      a.x + a.ox * d0, a.bed + y(d0), a.z + a.oz * d0,
      a.x + a.ox * d1, a.bed + y(d1), a.z + a.oz * d1,
      b.x + b.ox * d1, b.bed + y(d1), b.z + b.oz * d1,
      b.x + b.ox * d0, b.bed + y(d0), b.z + b.oz * d0,
      0, 1, 0, STRIPE,
    )
  }
}

/** A crossbuck post: footing, white post with dark bands, the X boards, and (for barrier posts) the lamp bar and arm housing. */
function post(g: Geo, p: { s: number; d: number; reach: number; face: number }, small: boolean) {
  fr.at(p.s, p.d, 0)
  const ground = 0
  if (small) {
    // the trail's 1.1 m crossbuck: a short post and the X just under its top
    fr.box(g, 0, ground + 0.5, 0, 0.05, 0.5, 0.05, POST_WHITE, 1)
    xBoards(g, 0.95, 0.5, 0.11)
    return
  }
  fr.box(g, 0, ground + 0.08, 0, 0.22, 0.08, 0.22, FOOT_C, 1)
  fr.box(g, 0, ground + 1.6, 0, 0.07, 1.5, 0.07, POST_WHITE, 1)
  for (const y of [0.5, 1.2]) fr.box(g, 0, ground + y, 0, 0.075, 0.1, 0.075, POST_DARK, 1)
  xBoards(g, 2.75, 0.62, 0.12)
  // the lamp bar and two hooded lamp boxes facing along the path (outward for the outer post), the lenses are lamps
  fr.box(g, 0, ground + 2.1, 0, 0.5, 0.04, 0.05, POST_DARK)
  for (const x of [-0.38, 0.38]) {
    fr.box(g, x, ground + 2.1, 0, 0.16, 0.16, 0.08, POST_DARK)
    fr.box(g, x, ground + 2.27, p.face * 0.14, 0.15, 0.02, 0.08, POST_DARK)
  }
  // the arm's gearbox at the foot, beside the post on the arm's side
  fr.box(g, p.reach * 0.32, ground + 0.6, 0, 0.18, 0.32, 0.16, POST_DARK, 1)
}
/** Two boards crossed at ±35° in the frame's (s, y) plane, centred at height y. */
function xBoards(g: Geo, y: number, half: number, w: number) {
  for (const a of [0.61, -0.61]) {
    const c = Math.cos(a), sn = Math.sin(a)
    const o = fr.p(0, y, 0)
    // board axis: c·F + sn·U; across it: −sn·F + c·U; thickness along S
    const A = [fr.F[0] * c, sn, fr.F[2] * c], B = [-fr.F[0] * sn, c, -fr.F[2] * sn]
    g.box(o, A, B, fr.S, half, w, 0.02, SIGN_RED)
    g.box([o[0] + fr.S[0] * 0.022, o[1], o[2] + fr.S[2] * 0.022], A, B, fr.S, half - 0.04, w - 0.04, 0.004, POST_WHITE)
    g.box([o[0] - fr.S[0] * 0.022, o[1], o[2] - fr.S[2] * 0.022], A, B, fr.S, half - 0.04, w - 0.04, 0.004, POST_WHITE)
  }
}

function bollard(g: Geo, s: number, d: number) {
  fr.at(s, d, 0)
  fr.box(g, 0, 0.4, 0, 0.11, 0.4, 0.11, BOLLARD, 1)
  fr.box(g, 0, 0.62, 0, 0.115, 0.06, 0.115, BOLLARD_BAND, 1)
  fr.box(g, 0, 0.83, 0, 0.13, 0.02, 0.13, BOLLARD, 1)
}

/** The static parts of every crossing whose centre lies in chunk range r: deck, ramps, stripes, posts, bollards. */
export function crossingStatic(g: Geo, r: readonly [number, number]) {
  for (const k of DECKS) {
    let s = mod(k.s, L)
    if (s < r[0]) s += L
    if (s >= r[1]) continue
    const s0 = s - k.len / 2, s1 = s + k.len / 2
    PLANKS.forEach(([d, hw], i) => trackBox(g, s0, s1, d - hw, d + hw, SLEEPER_TOP, DECK_TOP, i % 2 ? PLANK_B : PLANK_A, i % 2 ? PLANK_TOP_B : PLANK_TOP_A, 1, 2))
    ramp(g, s0, s1, 1)
    ramp(g, s0, s1, -1)
    const kk = { ...k, s }
    if (k.kind === 'avenue') {
      for (const ds of [-2.2, 2.2]) stripe(g, s + ds)
      for (const ds of [-2.65, 2.65]) for (const d of [-4.7, 4.7]) bollard(g, s + ds, d)
    }
    for (const p of postsOf(kk)) post(g, p, k.kind === 'foot')
  }
}

// ---- colliders ----------------------------------------------------------------------------------------------------

const _q = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _qr = new THREE.Quaternion()
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0)

/** The deck and its two ramps as boxes ('rideable': walked on, ridden over), plus the posts and bollards (solid). */
export function crossingColliders(): { rideable: ColliderDef[]; solid: ColliderDef[] } {
  const rideable: ColliderDef[] = [], solid: ColliderDef[] = []
  const slope = Math.atan2(DECK_TOP, RAMP_END - DECK_HALF)
  const halfRamp = Math.hypot(DECK_TOP, RAMP_END - DECK_HALF) / 2
  const th = 0.1 // box half-thickness under each surface
  for (const k of DECKS) {
    const t = trackAt(k.s, _t)
    _qy.setFromAxisAngle(AY, t.yaw)
    rideable.push({ shape: 'cuboid', args: [k.len / 2, th, DECK_HALF], position: [t.x, t.bed + DECK_TOP - th, t.z], quaternion: [_qy.x, _qy.y, _qy.z, _qy.w] })
    for (const side of [1, -1]) {
      // local z is inward (the car convention), so the outer ramp (side +1) lies at −z and falls toward it: its
      // normal leans to −z, a negative turn about +x
      const roll = -side * slope
      _qr.setFromAxisAngle(AX, roll)
      _q.copy(_qy).multiply(_qr)
      const dm = side * (DECK_HALF + RAMP_END) / 2, ym = DECK_TOP / 2
      // the box's centre sits th under the ramp's surface, along the surface's normal
      const nU = Math.cos(slope), nO = side * Math.sin(slope) // the normal's up and outward parts
      const cx = t.x + t.ox * (dm - nO * th), cz = t.z + t.oz * (dm - nO * th), cy = t.bed + ym - nU * th
      rideable.push({ shape: 'cuboid', args: [k.len / 2, th, halfRamp], position: [cx, cy, cz], quaternion: [_q.x, _q.y, _q.z, _q.w] })
    }
    for (const p of postsOf(k)) {
      const pt = trackAt(p.s, _t2)
      const x = pt.x + pt.ox * p.d, z = pt.z + pt.oz * p.d
      solid.push(k.kind === 'foot' ? { shape: 'cylinder', args: [0.55, 0.08], position: [x, pt.bed + 0.55, z] } : { shape: 'cylinder', args: [1.55, 0.2], position: [x, pt.bed + 1.55, z] })
    }
    if (k.kind === 'avenue')
      for (const ds of [-2.65, 2.65])
        for (const d of [-4.7, 4.7]) {
          const pt = trackAt(k.s + ds, _t2)
          solid.push({ shape: 'cylinder', args: [0.43, 0.14], position: [pt.x + pt.ox * d, pt.bed + 0.43, pt.z + pt.oz * d] })
        }
  }
  return { rideable, solid }
}

/**
 * The deck's height over the bed at track coordinates (s, d): DECK_TOP on the planks, falling to 0 down the ramps, 0
 * off the decks. For anything that rides the terrain over a crossing (the ski surface at h3, say) and wants to ride the
 * deck too.
 */
export function deckLift(s: number, d: number): number {
  const ad = Math.abs(d)
  if (ad >= RAMP_END) return 0
  for (const k of DECKS) {
    let ds = mod(s - k.s, L)
    if (ds > L / 2) ds -= L
    if (Math.abs(ds) > k.len / 2) continue
    return ad <= DECK_HALF ? DECK_TOP : DECK_TOP * (1 - (ad - DECK_HALF) / (RAMP_END - DECK_HALF))
  }
  return 0
}

// ---- the moving parts: arms and lamps -----------------------------------------------------------------------------

const ARM_LEN = 4.2
/** The arm, pivot at the origin, reaching along +x: red and white bands, a small counterweight behind the pivot. */
function armGeometry(): THREE.BufferGeometry {
  const g = new Geo(512)
  const F = [1, 0, 0], U = [0, 1, 0], S = [0, 0, 1]
  const red = col('#c42a2e'), white = col('#f4f1ea'), dark = col('#2b2a2e')
  const bands = 7
  for (let i = 0; i < bands; i++) {
    const x0 = 0.15 + ((ARM_LEN - 0.15) * i) / bands, x1 = 0.15 + ((ARM_LEN - 0.15) * (i + 1)) / bands
    g.box([(x0 + x1) / 2, 0, 0], F, U, S, (x1 - x0) / 2, 0.05 - i * 0.002, 0.035, i % 2 ? white : red)
  }
  g.box([-0.25, 0, 0], F, U, S, 0.22, 0.09, 0.07, dark)
  g.box([0, 0, 0], F, U, S, 0.07, 0.07, 0.09, dark)
  return g.build()!
}

const ARM_MAT = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })

type ArmRef = { deck: number; px: number; py: number; pz: number; yaw: number }
type LampRef = { deck: number; lamp: number; pair: number }

/**
 * The crossings' moving parts: one InstancedMesh of arms (20) and indices into the LampPool for their lamps (4 per
 * barrier crossing, 8 ground lamps at h6). `update(t, camX, camZ)` moves what lies within 150 m of the camera.
 */
export class CrossingFx {
  readonly arms: THREE.InstancedMesh
  private readonly armRefs: ArmRef[] = []
  private readonly lampRefs: LampRef[] = []
  private readonly near: boolean[] = []
  /** each deck's centre, for the distance check */
  private readonly at: { x: number; z: number }[] = []
  private readonly phase = { lamps: false, arm: 0 }
  private readonly lastArm: number[] = []
  private readonly pool: LampPool

  constructor(pool: LampPool) {
    this.pool = pool
    const refs: ArmRef[] = []
    DECKS.forEach((k, i) => {
      if (k.phase < 0) return
      const t = trackAt(k.s, _t)
      if (k.kind === 'avenue') {
        // 4 ground lamps a side, across the avenue, half sunk in the ramp (about 0.15 m over the bed)
        for (const side of [1, -1])
          for (let j = 0; j < 4; j++) {
            const ds = -1.65 + j * 1.1
            const pt = trackAt(k.s + ds, _t2)
            const d = side * GROUND_LAMP_D
            const lamp = pool.add({ x: pt.x + pt.ox * d, y: pt.bed + surfaceY(d) + 0.015, z: pt.z + pt.oz * d, sx: 0.13, sy: 0.04, sz: 0.13, yaw: 0, color: '#000000' })
            this.lampRefs.push({ deck: i, lamp, pair: j % 2 })
          }
        return
      }
      for (const p of postsOf(k)) {
        fr.at(p.s, p.d, 0)
        for (const [j, x] of [-0.38, 0.38].entries()) {
          const o = fr.p(x, 2.1, p.face * 0.09)
          // a lens: the ball flattened along its z, turned so that z lies across the line (it faces along the path)
          const lamp = pool.add({ x: o[0], y: o[1], z: o[2], sx: 0.11, sy: 0.11, sz: 0.035, yaw: fr.yaw, color: '#000000' })
          this.lampRefs.push({ deck: i, lamp, pair: j })
        }
        const o = fr.p(p.reach * 0.32, 0.92, p.face * 0.2)
        refs.push({ deck: i, px: o[0], py: o[1], pz: o[2], yaw: t.yaw + (p.reach > 0 ? 0 : Math.PI) })
      }
    })
    this.armRefs = refs
    this.arms = new THREE.InstancedMesh(armGeometry(), ARM_MAT(), Math.max(1, refs.length))
    this.arms.name = 'crossing-arms'
    this.arms.count = refs.length
    this.arms.castShadow = true
    refs.forEach((_, i) => {
      this.lastArm[i] = -1
      this.setArm(i, 0)
    })
    this.arms.computeBoundingSphere()
    for (const k of DECKS) {
      const p = trackAt(k.s, _t)
      this.at.push({ x: p.x, z: p.z })
      this.near.push(false)
    }
  }

  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly qz = new THREE.Quaternion()
  private readonly pv = new THREE.Vector3()
  private readonly one = new THREE.Vector3(1, 1, 1)
  private readonly az = new THREE.Vector3(0, 0, 1)
  private setArm(i: number, arm: number) {
    if (this.lastArm[i] === arm) return
    this.lastArm[i] = arm
    const r = this.armRefs[i]
    this.q.setFromAxisAngle(AY, r.yaw)
    this.qz.setFromAxisAngle(this.az, (1 - arm) * (Math.PI / 2) * 0.98)
    this.q.multiply(this.qz)
    this.arms.setMatrixAt(i, this.m.compose(this.pv.set(r.px, r.py, r.pz), this.q, this.one))
    this.arms.instanceMatrix.needsUpdate = true
  }

  /** Arms and lamps at rail time t, for crossings within 150 m of (camX, camZ). `on` false: the line stands quiet. */
  update(t: number, camX: number, camZ: number, on: boolean) {
    for (let i = 0; i < DECKS.length; i++) {
      const p = this.at[i]
      this.near[i] = DECKS[i].phase >= 0 && (p.x - camX) ** 2 + (p.z - camZ) ** 2 < 150 * 150
    }
    const blink = Math.floor(t * 3) % 2 // the pair alternates at 1.5 Hz
    for (let i = 0; i < this.armRefs.length; i++) {
      const r = this.armRefs[i]
      if (!this.near[r.deck] && this.lastArm[i] >= 0) continue
      const ph = on ? crossingPhase(DECKS[r.deck].phase, t, this.phase) : null
      this.setArm(i, ph ? ph.arm : 0)
    }
    for (const r of this.lampRefs) {
      if (!this.near[r.deck]) continue
      const ph = on ? crossingPhase(DECKS[r.deck].phase, t, this.phase) : null
      const lit = !!ph?.lamps && r.pair === blink
      const c = lit ? LAMP.redOn : LAMP.redOff
      this.pool.set(r.lamp, c[0], c[1], c[2])
    }
  }

  dispose() {
    this.arms.geometry.dispose()
    ;(this.arms.material as THREE.Material).dispose()
    this.arms.dispose()
  }
}
