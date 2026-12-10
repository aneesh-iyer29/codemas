/**
 * Every platform's middle, for entry.ts: where the feature's World (the boarding prompts) mounts, and where the
 * activity's chunk is fetched ahead (build-central.md change 2: `prefetchNear(platform anchors, 120, load)`). Main
 * bundle, so it uses only the pure rail modules already there.
 */
import { ringLength, trackPoint } from '../../world/rail/route'
import { STOPS } from '../../world/rail/timetable'

const mod = (a: number, n: number) => ((a % n) + n) % n

/** The prompts' World mounts within this of a platform's middle (Central's platform reaches 35 m from its middle). */
export const MOUNT_R = 80

export const PLATFORM_ANCHORS: { x: number; z: number; r: number }[] = STOPS.map((s) => {
  const p = s.platform
  const o = trackPoint(p.s0 + mod(p.s1 - p.s0, ringLength()) / 2, (p.d0 + p.d1) / 2, { x: 0, z: 0 })
  return { x: o.x, z: o.z, r: MOUNT_R }
})
