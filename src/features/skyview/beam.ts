/**
 * The lighthouse beam's heading in the world (skyview.md §3.3). The lighthouse turns its beam on a shared angle (the
 * wall clock, the same for every player) inside its own frame: two cones along ±X of a group at the lens, rotated by
 * that angle about +Y. In the world that rotation is the lighthouse's yaw plus the angle, so a horizontal direction
 * (dx, dz) has the heading atan2(−dz, dx), and the beam points along it at `beamYaw()` and at `beamYaw() + π`.
 */
import { beamAngle } from '../../world/places/Lighthouse'
import { LIGHTHOUSE, yawToWorld } from './stations'

/** Dev only (`__codemas.skyview.beam`): hold the long beam at this heading for a shot, or null for the clock. */
export const devBeam = { hold: null as number | null }

/** The beam's world heading now (one cone; the other is opposite). */
export const beamYaw = () => (import.meta.env.DEV && devBeam.hold !== null ? devBeam.hold : yawToWorld(LIGHTHOUSE, beamAngle()))

/** The heading of the horizontal direction (dx, dz), as `beamYaw` counts it. */
export const headingOf = (dx: number, dz: number) => Math.atan2(-dz, dx)
