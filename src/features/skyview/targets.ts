/**
 * What the spyglass labels (skyview.md §3.2): the ten places other than the lighthouse, spawn and the tree, each with
 * an anchor above its pad. What a label says matches the map exactly: the name only once the place is visited
 * (otherwise ???), and the blue hour badge only where the map shows one. Pure: no scene, no DOM.
 */
import * as THREE from 'three'
import { clockPos, POIS, POI_RING, SPAWN, TREE } from '../../lib/config'
import type { QuestionMeta } from '../../lib/types'
import { groundHeight, treeEnvelope } from '../../world/shape'

export type TargetKind = 'poi' | 'spawn' | 'tree'
export type Target = {
  id: string
  kind: TargetKind
  hour: number | null
  name: string
  blurb: string
  /** Where the label hangs (world). */
  anchor: THREE.Vector3
  /** The place's centre on the ground (world): distances are measured to it. */
  centre: THREE.Vector3
}

/** Anchor heights above each pad (m). Rushmore's hangs over the carving, 18 m beyond the ring. */
const HEIGHT: Record<string, number> = { lake: 6, mill: 8, ski: 14, library: 10, station: 10, springs: 6, observatory: 16, bakery: 10, castle: 24, rushmore: 30, spawn: 10, tree: 61 }

function at(x: number, z: number, h: number) {
  return new THREE.Vector3(x, groundHeight(x, z) + h, z)
}

export const TARGETS: Target[] = [
  ...POIS.filter((p) => p.id !== 'lighthouse').map((p): Target => {
    const [cx, cz] = clockPos(p.hour)
    const [ax, az] = p.id === 'rushmore' ? clockPos(p.hour, POI_RING + 18) : [cx, cz]
    return { id: p.id, kind: 'poi', hour: p.hour, name: p.name, blurb: p.blurb, anchor: at(ax, az, HEIGHT[p.id] ?? 10), centre: at(cx, cz, 0) }
  }),
  { id: 'spawn', kind: 'spawn', hour: 6, name: 'Spawn', blurb: 'Where everyone arrives.', anchor: at(SPAWN.x, SPAWN.z, HEIGHT.spawn), centre: at(SPAWN.x, SPAWN.z, 0) },
  { id: 'tree', kind: 'tree', hour: null, name: 'The Tree', blurb: 'One branch grows for every day solved.', anchor: new THREE.Vector3(0, groundHeight(0, 0) + HEIGHT.tree, 0), centre: new THREE.Vector3(0, groundHeight(0, 0), 0) },
]

export type LabelView = {
  /** The name, or ??? for a place not visited yet. */
  text: string
  known: boolean
  /** The map's blue hour badge: known, and one of its questions found. */
  hasQ: boolean
  /** The focus card's second line. */
  line: string
}

/** A label's content from the same state the map reads (MapView's rule). */
export function labelView(t: Target, visited: readonly string[], questions: readonly QuestionMeta[], finds: readonly number[]): LabelView {
  if (t.kind !== 'poi') return { text: t.name, known: true, hasQ: false, line: t.blurb }
  const known = visited.includes(t.id)
  const hasQ = known && questions.some((q) => q.hide.poi === t.id && finds.includes(q.day))
  return known ? { text: t.name, known, hasQ, line: t.blurb } : { text: '???', known, hasQ: false, line: 'Not found yet' }
}

/** Horizontal metres, rounded to 5 below 100 and to 10 above. */
export function roundDistance(m: number): number {
  return m < 100 ? Math.round(m / 5) * 5 : Math.round(m / 10) * 10
}

export const distanceText = (m: number) => `${roundDistance(m)} m`

/**
 * The live region's line for a focused label: "Ice Castle, 470 metres. Glassy towers, a throne and a frozen fountain."
 * An occluded label's card line (see `occlusionLine`) replaces the blurb, here as on the card.
 */
export function focusLine(v: LabelView, metres: number, line: string = v.line): string {
  return `${v.text === '???' ? 'An undiscovered place' : v.text}, ${roundDistance(metres)} metres. ${line}`
}

/** What hides a label's place from the eye: the tree, the land, or nothing. */
export type Occlusion = 'tree' | 'hill' | null

/** The land is sampled at least this often along a ray, in metres (and at 24 points at least, skyview.md §3.2). */
const HILL_STEP = 4

/**
 * Whether the tree or the land stands between the eye and a label's anchor (skyview.md §3.2): the ray passes inside the
 * tree's envelope below its top, or less than 1.5 m above the ground. The tree's own label never counts the tree. Pure.
 *
 * The design samples 24 points at 4 Hz. Over 600 m those are 25 m apart, wider than the tree (23 m across at half its
 * height), so a ray could pass through it between two samples. The lookout's eye never moves, so it runs this once at
 * load and can afford to be exact: the tree is solved for (`treeBlocks`), and the land is sampled every 4 m.
 */
export function occlusion(eye: THREE.Vector3, t: Target): Occlusion {
  const a = t.anchor
  if (t.kind !== 'tree' && treeBlocks(eye, a)) return 'tree'
  const n = Math.max(24, Math.ceil(Math.hypot(a.x - eye.x, a.z - eye.z) / HILL_STEP))
  for (let k = 0; k < n; k++) {
    const f = (k + 0.5) / n
    const x = eye.x + (a.x - eye.x) * f
    const z = eye.z + (a.z - eye.z) * f
    if (eye.y + (a.y - eye.y) * f < groundHeight(x, z) + 1.5) return 'hill'
  }
  return null
}

/**
 * Whether the segment from `a` to `b` passes inside the tree's envelope below its top. The tree's tiers stand at world y
 * (its trunk runs down into the basin), so the envelope takes y as it is. Along the segment, the distance from the axis
 * is convex and the envelope's radius concave, so their difference is convex: a ternary search finds its least value.
 */
function treeBlocks(a: THREE.Vector3, b: THREE.Vector3): boolean {
  const dy = b.y - a.y
  let lo = 0
  let hi = 1
  if (Math.abs(dy) < 1e-9) {
    if (a.y >= TREE.height) return false
  } else {
    const top = (TREE.height - a.y) / dy // where the segment crosses the tree's top
    if (dy > 0) hi = Math.min(hi, top)
    else lo = Math.max(lo, top)
    if (lo >= hi) return false
  }
  const gap = (f: number) => Math.hypot(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f) - treeEnvelope(a.y + dy * f)
  for (let i = 0; i < 40; i++) {
    const m1 = lo + (hi - lo) / 3
    const m2 = hi - (hi - lo) / 3
    if (gap(m1) < gap(m2)) hi = m2
    else lo = m1
  }
  return gap((lo + hi) / 2) < 0
}

/** The focus card's line for an occluded label. */
export const occlusionLine = (o: Exclude<Occlusion, null>) => (o === 'tree' ? 'Behind the tree from here' : 'Over the hill from here')

// ---- where a label lands on screen (lookout.ts calls it each frame; tests call it with a known camera) ------------------

/** The eyepiece's radius on a W × H screen, CSS px: the CSS's `--sv-r`, min(46vh, 46vw). */
export const eyepieceRadius = (W: number, H: number) => Math.min(0.46 * W, 0.46 * H)
/** A label shows while its anchor is 12 px or more inside the rim, fading in over the 24 px before that. */
export const LABEL_RIM_PX = 12
export const LABEL_FADE_PX = 24

/** A label's place on screen (CSS px from the top left), whether its anchor is ahead, and how much of it shows. */
export type LabelSpot = { x: number; y: number; ahead: boolean; on: boolean; alpha: number }

const _p = new THREE.Vector3()
/** Projects `anchor` through `camera` (matrices up to date; `fwd` its unit view direction) onto a W × H screen. */
export function projectLabel(anchor: THREE.Vector3, camera: THREE.Camera, fwd: THREE.Vector3, W: number, H: number, out: LabelSpot): LabelSpot {
  out.ahead = _p.copy(anchor).sub(camera.position).dot(fwd) > 0
  _p.copy(anchor).project(camera)
  out.x = ((_p.x + 1) / 2) * W
  out.y = ((1 - _p.y) / 2) * H
  const inside = eyepieceRadius(W, H) - LABEL_RIM_PX - Math.hypot(out.x - W / 2, out.y - H / 2)
  out.on = out.ahead && inside > 0
  out.alpha = out.on ? Math.min(1, inside / LABEL_FADE_PX) : 0
  return out
}
