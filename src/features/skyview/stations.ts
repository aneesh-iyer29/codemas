/**
 * Where skyview's stations are (skyview.md §4): the spyglass on the lighthouse gallery (hour 8) and the two blankets
 * and the great telescope at the observatory (hour 9), in world metres. Each POI has its local frame (+Z toward the
 * tree, so +X is on your left as you face it); `toWorld` turns POI-local points into world ones the way Pois.tsx
 * places the POI.
 *
 * Pure numbers and three's Vector3: no React, no scene. The lighthouse values come from its tower plan (the finisher's
 * gallery and its clear spyglass spot); the observatory's from its builder's plan (the drum, the ladder, the plaza).
 */
import * as THREE from 'three'
import { clockPos, faceTreeYaw } from '../../lib/config'
import { groundHeight } from '../../world/shape'
import { DECK_R_TREE, DECK_Y, LENS_Y, SPY, T_R1, TX, TZ } from '../../world/sectors/lighthouse/towerPlan'
import { FLOOR, MAIN } from '../../world/sectors/observatory/poi'

/** A POI's frame: its centre (on the ground) and its yaw (local +Z toward the tree). */
export type PoiFrame = { hour: number; cx: number; cy: number; cz: number; yaw: number; cos: number; sin: number }

function frameOf(hour: number): PoiFrame {
  const [cx, cz] = clockPos(hour)
  const yaw = faceTreeYaw(hour)
  return { hour, cx, cy: groundHeight(cx, cz), cz, yaw, cos: Math.cos(yaw), sin: Math.sin(yaw) }
}

export const LIGHTHOUSE = frameOf(8)
export const OBSERVATORY = frameOf(9)

/** POI-local (x, y, z) to world, as `<group position={c} rotation={[0, yaw, 0]}>` places it. */
export function toWorld(f: PoiFrame, x: number, y: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(f.cx + x * f.cos + z * f.sin, f.cy + y, f.cz - x * f.sin + z * f.cos)
}

/** A POI-local heading (rotation about +Y) as a world one. */
export const yawToWorld = (f: PoiFrame, localYaw: number) => f.yaw + localYaw

/** The camera yaw (three's convention: 0 looks along −Z) that looks from `from` toward (x, z). */
export const yawToward = (from: THREE.Vector3, x: number, z: number) => Math.atan2(-(x - from.x), -(z - from.z))

// ---- the lighthouse lookout ---------------------------------------------------------------------------------------

/** The spyglass on the gallery's clear tree-side spot (POI-local; y is the deck). */
export const SPOT = { x: SPY.x, y: SPY.y, z: SPY.z, yaw: SPY.yaw }
/** The spyglass's yoke pivot: the deck plus 1.32 m. */
export const PIVOT_UP = 1.32

/** A point in the spyglass's own frame (x right, z ahead toward the tree), POI-local, then world. */
function spotPoint(dx: number, dy: number, dz: number, out = new THREE.Vector3()) {
  const c = Math.cos(SPOT.yaw), s = Math.sin(SPOT.yaw)
  return toWorld(LIGHTHOUSE, SPOT.x + dx * c + dz * s, SPOT.y + dy, SPOT.z - dx * s + dz * c, out)
}

export const LOOKOUT_GEO = {
  /** The spyglass's foot (world), on the deck. */
  foot: spotPoint(0, 0, 0),
  /** The pivot, where the prompt sits. */
  pivot: spotPoint(0, PIVOT_UP, 0),
  /** The eye: the spot plus (0, 1.45, −0.30) in the spyglass's frame. */
  eye: spotPoint(0, 1.45, -0.3),
  /** Where the looker's avatar stands (its root, on the deck), behind the eyepiece. */
  standRoot: spotPoint(0, 0.05, -0.72),
  /**
   * Clear deck beside the stand (feet), left and right, for stepping back when the spot the player came from won't
   * take a standing capsule: 0.95 m to the side, clear of the post, the watch room's wall and the railing.
   */
  sides: [spotPoint(0.95, 0, -0.15), spotPoint(-0.95, 0, -0.15)] as const,
  /** The heading the spyglass faces, world. */
  yaw: yawToWorld(LIGHTHOUSE, SPOT.yaw),
  /** The deck's height and the tower axis (world), for the prompt's guard. */
  deckY: LIGHTHOUSE.cy + DECK_Y,
  axis: toWorld(LIGHTHOUSE, TX, DECK_Y, TZ),
  /** The watch room's outer radius: a player inside it is not on the gallery. */
  towerR: T_R1,
  /** The deck's outer radius where it is widest (the tree side, round the spyglass): past it is the railing and air. */
  deckR: DECK_R_TREE,
  /** The great lens (world), where the beam starts. */
  lens: toWorld(LIGHTHOUSE, TX, LENS_Y, TZ),
}

/**
 * Whether feet at (x, y, z) (world) stand on the gallery deck: from 0.3 m under its surface to 3 m over it (a jump),
 * outside the watch room's wall, and no further from the axis than the deck's widest plus 0.5 m. The spyglass's prompt
 * and the long beam's mount both ask it, so neither happens on the stair, in the watch room, or on any other high place.
 */
export function onDeck(x: number, y: number, z: number): boolean {
  const g = LOOKOUT_GEO
  if (y < g.deckY - 0.3 || y > g.deckY + 3) return false
  const r = Math.hypot(x - g.axis.x, z - g.axis.z)
  return r > g.towerR + 0.1 && r <= g.deckR + 0.5
}

// ---- the observatory ----------------------------------------------------------------------------------------------

/** The observing ladder inside the drum (POI-local): its centre, yaw and platform height (poi.ts places it). */
export const LADDER_LOCAL = { x: MAIN[0] + 0.25, z: MAIN[2] - 3.9, yaw: 0.15, top: 2.1 }

export type StationId = 'blanket-l' | 'blanket-r' | 'scope'
export const STATION_IDS: readonly StationId[] = ['blanket-l', 'blanket-r', 'scope']

/**
 * The two blankets on the star plaza at plaza angles ±40°, R 8 (POI-local centres; the tile top is at y 0.08). Lying
 * with your feet toward the tree (local +Z), local +X is on your left: the design's blanket A (red, with the mug) is
 * 'blanket-l', on the north side, and blanket B (navy) is 'blanket-r'.
 */
export const BLANKET_LOCAL: Record<'blanket-l' | 'blanket-r', [number, number, number]> = {
  'blanket-l': [5.14, 0.08, 13.13],
  'blanket-r': [-5.14, 0.08, 13.13],
}

export type StationGeo = {
  id: StationId
  /** The prompt's anchor (world) and reach. */
  prompt: THREE.Vector3
  radius: number
  /** The camera's eye (world). */
  eye: THREE.Vector3
  /** The avatar's root (world) and heading while here. */
  root: THREE.Vector3
  rootYaw: number
  /** Where a player stands after (feet, world) and faces. */
  exitFeet: THREE.Vector3
  exitYaw: number
}

function blanket(id: 'blanket-l' | 'blanket-r'): StationGeo {
  const [x, y, z] = BLANKET_LOCAL[id]
  // a blanket's long axis runs along local Z, the bolster at its −Z end; the head rests on it, the feet toward the tree
  return {
    id,
    prompt: toWorld(OBSERVATORY, x, 0.9, z),
    radius: 1.6,
    eye: toWorld(OBSERVATORY, x, y + 0.42, z - 0.7),
    // recline: the back of the coat lies 0.15 above the root, the head 0.95 m behind it (Avatar.tsx)
    root: toWorld(OBSERVATORY, x, y + 0.03 - 0.15, z + 0.1),
    rootYaw: yawToWorld(OBSERVATORY, Math.PI),
    // stand up beside the blanket, on the side away from the walk, facing the tree
    exitFeet: toWorld(OBSERVATORY, x + Math.sign(x) * 1.1, y, z),
    exitYaw: yawToWorld(OBSERVATORY, Math.PI),
  }
}

const SCOPE_STAND: [number, number] = [0.4, -11.45]

export const STATIONS: Record<StationId, StationGeo> = {
  'blanket-l': blanket('blanket-l'),
  'blanket-r': blanket('blanket-r'),
  scope: {
    id: 'scope',
    prompt: toWorld(OBSERVATORY, 0.4, FLOOR + 1.2, -11.6),
    radius: 1.8,
    // a virtual eye above the dome, so nothing is in the near field (the eyepiece mask hides that it isn't at the ladder)
    eye: toWorld(OBSERVATORY, 0, 30, -9),
    root: toWorld(OBSERVATORY, SCOPE_STAND[0], FLOOR + 0.05, SCOPE_STAND[1]),
    // lean toward the ladder (local −Z, away from the tree)
    rootYaw: yawToWorld(OBSERVATORY, 0),
    exitFeet: toWorld(OBSERVATORY, SCOPE_STAND[0], FLOOR, SCOPE_STAND[1] + 0.3),
    exitYaw: yawToWorld(OBSERVATORY, 0),
  },
}

/** A station from an activity param, defaulting to the left blanket. */
export const stationOf = (v: unknown): StationId => (v === 'blanket-r' || v === 'scope' ? v : 'blanket-l')

/** The two places skyview lives, for the registry's mount latch (world x, z). */
export const ANCHORS = {
  lighthouse: { x: LIGHTHOUSE.cx, z: LIGHTHOUSE.cz },
  observatory: { x: OBSERVATORY.cx, z: OBSERVATORY.cz },
}
