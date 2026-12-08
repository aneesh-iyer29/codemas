/**
 * The observatory's hiding spots (POI-local frame: +Z toward the tree, y = where the gift's base sits). Kept
 * apart from places/Observatory.tsx so offline layout checks can read them without React.
 */
import { DRAWER, DRAWER_TOP, FLOOR, MAIN, VISITOR } from './poi'

export type Spot = { id: string; label: string; x: number; y: number; z: number }

export const SPOT_LIST: Spot[] = [
  // on the floor at the front left of the pier, seen through the open door
  { id: 'telescope', label: "Tucked beside the big telescope's base", x: MAIN[0] - 1.5, y: FLOOR, z: MAIN[2] + 1.5 },
  // in the map cabinet's top drawer, pulled right out toward the door
  { id: 'map-drawer', label: 'In the pulled-out map drawer', x: DRAWER[0], y: DRAWER_TOP, z: DRAWER[1] },
  // on the plinth's top step, between the tripod's legs
  { id: 'tripod', label: 'Under the visitor telescope outside', x: VISITOR[0], y: 0.5, z: VISITOR[2] },
]
