// World layout. The tree sits at the origin; the map is a clock face seen from above with 12 o'clock at -Z.
// Spawn is at 6 o'clock (+Z), looking north at the tree.

export const TREE = {
  height: 58,
  baseRadius: 18,
  skirtBottom: 10, // height of the lowest branches: an open, walk-in hollow for the presents
  trunkRadius: 2.6,
}

// Scale: the tree clearing is about a sixth of the play area's diameter.
export const CLEARING_RADIUS = 44 // the open snow around the tree
export const POI_RING = 165 // distance from the tree to each point of interest
export const PLAY_RADIUS = 260 // flat walkable land ends here, hills rise beyond
export const DISCOVER_RADIUS = 26

/** [x, z] for a clock hour at a given distance from the tree. */
export function clockPos(hour: number, r = POI_RING): [number, number] {
  const a = (hour / 12) * Math.PI * 2
  return [Math.sin(a) * r, -Math.cos(a) * r]
}

/** Yaw (rotation about Y) that turns an object's local +Z toward the tree from a clock position. */
export function faceTreeYaw(hour: number): number {
  const [x, z] = clockPos(hour)
  return Math.atan2(-x, -z)
}

export const SPAWN = (() => {
  const [x, z] = clockPos(6, POI_RING + 6)
  return { x, z, yaw: 0 }
})()

export type Poi = {
  id: string
  hour: number
  name: string
  blurb: string
  built: boolean
}

// 11 points of interest at every clock hour except 6 (spawn). Names stay "???" on a player's map until
// they walk into one. Unbuilt ones show a placeholder plaza; swap `built` once a POI model exists.
export const POIS: Poi[] = [
  { id: 'rushmore', hour: 12, name: 'Mount Rushmore', blurb: 'Four familiar faces, carved in snowy granite.', built: true },
  ...[1, 2, 3, 4, 5, 7, 8, 9, 10, 11].map((h) => ({
    id: `poi-${h}`,
    hour: h,
    name: `Site ${h}`,
    blurb: 'Still under construction. Check back soon.',
    built: false,
  })),
].sort((a, b) => a.hour - b.hour)

export const poiById = (id: string | null | undefined) => POIS.find((p) => p.id === id)

// ---------------------------------------------------------------------------------------------------------
// Days. Questions release at noon US Eastern (EST = UTC-5 in December), Dec 14 to Dec 25.
// ---------------------------------------------------------------------------------------------------------
export const DAY_COUNT = 12
export const releaseAt = (day: number) => new Date(Date.UTC(2026, 11, 13 + day, 17, 0, 0))
export const DAYS = Array.from({ length: DAY_COUNT }, (_, i) => i + 1)

export const dayDateLabel = (day: number) =>
  releaseAt(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })

/** Latest released day at time `now` (0 before Dec 14). */
export function currentDay(now: Date): number {
  let d = 0
  for (const day of DAYS) if (releaseAt(day).getTime() <= now.getTime()) d = day
  return d
}

export function nextRelease(now: Date): { day: number; at: Date } | null {
  for (const day of DAYS) if (releaseAt(day).getTime() > now.getTime()) return { day, at: releaseAt(day) }
  return null
}

export const CHRISTMAS = releaseAt(12) // the star lights up when Day 12 drops

export const REFERENCE_PDF = '/codebusters-reference.pdf'

// Before Day 1 the spawn plaza is fenced in. The fence only blocks people when VITE_LOCK_SPAWN=1 is set in
// production (leave it unset while testing), or add ?lock=1 to the URL to preview the locked gate.
export const LAUNCH = releaseAt(1)
export const LOCK_SPAWN =
  import.meta.env.VITE_LOCK_SPAWN === '1' || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('lock'))
export const spawnLocked = (at: Date) => LOCK_SPAWN && at.getTime() < LAUNCH.getTime()
