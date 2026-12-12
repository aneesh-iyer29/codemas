/**
 * Gingerbread Lane's houses (gingerbread.md §3.8 "Swapping a plot" and §11): what laneFeed.ts says stands on each plot,
 * built one house per idle slice and swapped in place. Three.js only (no React), so Node tests run it.
 *
 * - Each plot: the house's shell (shell.ts `buildHouse` with its fixtures and lines merged: a solid mesh that casts
 *   shadows, and a glow mesh) in a group at the board's centre and top, its front toward the path. Every plot's pieces
 *   share one PieceBatcher, so the lane's pieces cost one draw per template.
 * - A swap: the old house sinks into its board (0.4 s), then the new one rises (0.6 s, overshooting to 1.04). Under
 *   reduced motion, or for an `instant` want, it is immediate. Pieces leave as the sink starts and come back as the
 *   rise ends. Every geometry a house was built with is disposed when it goes.
 * - A plot never swaps while the player is within 9 m of its board; the swap waits until they walk away. A plot that
 *   shows nothing yet, and a `force` want ("Show on the lane"), don't wait.
 * - Pieces drop to LOD1 beyond 45 m of the nearest board and hide beyond 90 m, and the whole lane hides beyond 170 m
 *   of its centre. `unload()` drops every house (the lane unloads beyond 450 m); wanting rows again builds them anew.
 */
import * as THREE from 'three'
import type { Shape } from '../../world/sectors/scatter'
import { PieceBatcher, type BatchEntry } from './batcher'
import { BOARD_R, fnvNum } from './format'
import { pieceTemplates } from './pieces'
import { POI_X, POI_YAW, POI_Z, type Plot } from './plots'
import { buildHouse } from './shell'
import type { GbLaneRow } from './types'

/** Seconds. */
export const SINK = 0.4
export const RISE = 0.6
/** Metres from a board within which its plot doesn't swap. */
export const QUIET = 9
export const LOD1_AT = 45
export const PIECES_HIDE_AT = 90
export const LANE_HIDE_AT = 170

/** A row's identity on a plot: a re-bake (a new rev) is a new house. */
export const rowKey = (r: GbLaneRow | null) => (r ? `${r.owner}:${r.rev}` : '')

const C = Math.cos(POI_YAW)
const S = Math.sin(POI_YAW)

export interface LaneMaterials {
  plain: THREE.Material
  glow: THREE.Material
  candy: THREE.Material
}

interface Built {
  row: GbLaneRow
  key: string
  solid: THREE.Mesh
  glow: THREE.Mesh | null
  colliders: Shape[]
}

const IDLE = 0
const SINKING = 1
const RISING = 2

interface Slot {
  plot: Plot
  /** The plot's frame: the board's centre and top, turned to face the path. */
  frame: THREE.Group
  /** The part that sinks and rises. */
  body: THREE.Group
  /** House space to the lane group's space, for the batcher. */
  matrix: THREE.Matrix4
  shown: Built | null
  /** Built and waiting for the shown house to sink; 'none' when the plot is to show nothing. */
  next: Built | 'none' | null
  want: GbLaneRow | null
  wantKey: string
  force: boolean
  instant: boolean
  phase: number
  t: number
}

/** The rise's scale: up to 1.04 at 70%, settling to 1. */
function riseScale(u: number): number {
  if (u >= 1) return 1
  if (u < 0.7) {
    const k = u / 0.7
    return 1.04 * (1 - (1 - k) * (1 - k))
  }
  const k = (u - 0.7) / 0.3
  return 1.04 - 0.04 * k * k * (3 - 2 * k)
}

/** `force`: swap even within 9 m of the board. `instant`: no sink or rise. */
export interface WantOpts {
  force?: boolean
  instant?: boolean
}

export class LaneHouses {
  /** Lives in the bakery POI's frame (plots.ts). */
  readonly group = new THREE.Group()
  private readonly slots: Slot[]
  private readonly batcher: PieceBatcher
  private readonly mats: LaneMaterials
  /** A plot's colliders changed (house space, in the plot's frame); [] when it shows nothing. */
  onColliders: (i: number, shapes: Shape[]) => void
  private readonly live = new Set<THREE.BufferGeometry>()
  private readonly cx: number
  private readonly cz: number
  private lod: 0 | 1 | 'hidden' = 0

  constructor(
    plots: readonly Plot[],
    heights: readonly number[],
    mats: LaneMaterials,
    onColliders: (i: number, shapes: Shape[]) => void = () => {},
  ) {
    this.mats = mats
    this.onColliders = onColliders
    this.group.name = 'gingerbread-lane-houses'
    const { lod0, lod1 } = pieceTemplates()
    this.batcher = new PieceBatcher(lod0, lod1, mats)
    this.group.add(this.batcher.group)
    this.slots = plots.map((plot, i) => {
      const frame = new THREE.Group()
      frame.name = `gingerbread-plot-${plot.id}`
      frame.position.set(plot.x, heights[i] ?? 0, plot.z)
      frame.rotation.y = plot.yaw
      frame.updateMatrix()
      const body = new THREE.Group()
      frame.add(body)
      this.group.add(frame)
      return {
        plot,
        frame,
        body,
        matrix: frame.matrix.clone(),
        shown: null,
        next: null,
        want: null,
        wantKey: '',
        force: false,
        instant: false,
        phase: IDLE,
        t: 0,
      }
    })
    this.cx = plots.reduce((a, p) => a + p.x, 0) / Math.max(1, plots.length)
    this.cz = plots.reduce((a, p) => a + p.z, 0) / Math.max(1, plots.length)
  }

  /**
   * What plot `i` should show. `force`: build and swap even with the player close by; `instant`: no sink or rise
   * (reduced motion, shots, a swap under a fade).
   */
  want(i: number, row: GbLaneRow | null, o: WantOpts = {}): void {
    const s = this.slots[i]
    if (!s) return
    const key = rowKey(row)
    if (key === s.wantKey) {
      // the same house, perhaps with a new heart count: the plate redraws, the house stays
      s.want = row
      if (o.force) s.force = true
      if (o.instant) s.instant = true
      return
    }
    s.want = row
    s.wantKey = key
    s.force = !!o.force
    s.instant = !!o.instant
  }

  /** Whether plot i's house differs from what it should show (built, swapping or waiting). */
  private stale(s: Slot): boolean {
    const have = s.next ? (s.next === 'none' ? '' : s.next.key) : s.shown ? s.shown.key : ''
    return have !== s.wantKey
  }

  /** Whether any plot still waits to build or swap, or is mid-swap. */
  busy(): boolean {
    return this.slots.some((s) => this.stale(s) || s.phase !== IDLE)
  }

  /** Metres from (px, pz) (POI frame) to plot i's board. */
  private boardDist(s: Slot, px: number, pz: number): number {
    return Math.max(0, Math.hypot(px - s.plot.x, pz - s.plot.z) - BOARD_R)
  }

  /**
   * Builds the next house that may go up now (one idle slice's work), with the player at world (wx, wz). Returns the
   * plot it built for, or -1 when none may.
   */
  buildOne(wx: number, wz: number, reduced = false): number {
    const dx = wx - POI_X
    const dz = wz - POI_Z
    const px = C * dx - S * dz
    const pz = S * dx + C * dz
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i]
      if (s.phase !== IDLE || !this.stale(s)) continue
      if (s.shown && !s.force && this.boardDist(s, px, pz) < QUIET) continue
      let built: Built | 'none' = 'none'
      try {
        if (s.want) built = this.build(s.want, s.wantKey)
      } catch (e) {
        // a house that can't be built leaves its plot empty rather than retrying every slice
        console.error('[codemas] gingerbread lane: building a house failed', e)
        s.want = null
        s.wantKey = ''
      }
      const instant = reduced || s.instant
      s.force = false
      s.instant = false
      if (!s.shown) {
        if (built !== 'none') this.attach(i, built, instant)
        else this.refill()
      } else {
        s.next = built
        s.phase = SINKING
        s.t = 0
        // its pieces leave as it starts to sink
        this.refill()
        if (instant) this.endSink(i, true)
      }
      return i
    }
    return -1
  }

  /** Per frame: the swaps, the pieces' detail and the lane's visibility, with the player at world (wx, wz). */
  frame(dt: number, wx: number, wz: number): void {
    const dx = wx - POI_X
    const dz = wz - POI_Z
    const px = C * dx - S * dz
    const pz = S * dx + C * dz
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i]
      if (s.phase === SINKING) {
        s.t += dt
        const u = Math.min(1, s.t / SINK)
        s.body.scale.y = Math.max(0.001, 1 - u * u)
        if (u >= 1) this.endSink(i, false)
      } else if (s.phase === RISING) {
        s.t += dt
        const u = Math.min(1, s.t / RISE)
        s.body.scale.y = Math.max(0.001, riseScale(u))
        if (u >= 1) this.endRise()
      }
    }
    let near = Infinity
    for (const s of this.slots) near = Math.min(near, this.boardDist(s, px, pz))
    const lod: 0 | 1 | 'hidden' = near < LOD1_AT ? 0 : near < PIECES_HIDE_AT ? 1 : 'hidden'
    if (lod !== this.lod) {
      this.lod = lod
      this.batcher.setLod(lod)
    }
    this.group.visible = Math.hypot(px - this.cx, pz - this.cz) < LANE_HIDE_AT
  }

  /** Drops every house and forgets what the plots should show. */
  unload(): void {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i]
      if (s.next && s.next !== 'none') this.drop(s.next)
      if (s.shown) {
        this.drop(s.shown)
        this.onColliders(i, [])
      }
      s.shown = s.next = s.want = null
      s.wantKey = ''
      s.force = s.instant = false
      s.phase = IDLE
      s.t = 0
      s.body.scale.y = 1
    }
    this.refill()
  }

  dispose(): void {
    this.unload()
    this.batcher.dispose()
    this.group.removeFromParent()
  }

  /** The row each plot shows now (tests and the dev hook). */
  shownRows(): (GbLaneRow | null)[] {
    return this.slots.map((s) => s.shown?.row ?? null)
  }

  /** Geometries made for houses and not yet disposed (tests: no leaks). */
  liveGeometries(): number {
    return this.live.size
  }

  /** Instances drawn, by piece template (tests and the census). */
  pieceCounts(): Map<number, number> {
    return this.batcher.counts()
  }

  private build(row: GbLaneRow, key: string): Built {
    const m = buildHouse(row.body, { fixtures: true, seed: fnvNum(row.owner) })
    const solid = new THREE.Mesh(m.solid, this.mats.plain)
    solid.name = 'gingerbread-lane-house'
    solid.castShadow = true
    solid.receiveShadow = true
    this.live.add(m.solid)
    let glow: THREE.Mesh | null = null
    if (m.glow) {
      glow = new THREE.Mesh(m.glow, this.mats.glow)
      glow.name = 'gingerbread-lane-house~glow'
      this.live.add(m.glow)
    }
    return { row, key, solid, glow, colliders: m.colliders }
  }

  private drop(b: Built): void {
    for (const mesh of b.glow ? [b.solid, b.glow] : [b.solid]) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      this.live.delete(mesh.geometry)
    }
  }

  /** Puts a built house on plot i: it rises (or stands at once). */
  private attach(i: number, b: Built, instant: boolean): void {
    const s = this.slots[i]
    s.shown = b
    s.body.add(b.solid)
    if (b.glow) s.body.add(b.glow)
    this.onColliders(i, b.colliders)
    if (instant) {
      s.phase = IDLE
      s.body.scale.y = 1
      this.refill()
    } else {
      s.phase = RISING
      s.t = 0
      s.body.scale.y = 0.001
    }
  }

  private endSink(i: number, instant: boolean): void {
    const s = this.slots[i]
    if (s.shown) this.drop(s.shown)
    s.shown = null
    const next = s.next
    s.next = null
    s.phase = IDLE
    s.body.scale.y = 1
    if (next && next !== 'none') this.attach(i, next, instant)
    else {
      this.onColliders(i, [])
      this.refill()
    }
  }

  private endRise(): void {
    for (const s of this.slots) {
      if (s.phase !== RISING || s.t < RISE) continue
      s.phase = IDLE
      s.body.scale.y = 1
    }
    this.refill()
  }

  /** Every standing (not swapping) house's pieces into the batcher. */
  private refill(): void {
    const entries: BatchEntry[] = []
    for (const s of this.slots) {
      if (s.phase === IDLE && s.shown) entries.push({ house: s.shown.row.body, matrix: s.matrix, skipFixtures: true })
    }
    this.batcher.set(entries)
  }
}
