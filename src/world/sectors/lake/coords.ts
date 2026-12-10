/**
 * A lake's own coordinates (u along its long axis, v across it) and its ice height: light and pure (the biomes only),
 * so code outside the lazily loaded sector can place things on the lakes. ice.tsx re-exports all of it.
 */
import type { Lake } from '../biomes/lake'

/** How far the ice surface sits above a lake's floor. */
export const ICE_LIFT = 0.08
export const iceY = (L: Lake) => L.level + ICE_LIFT

/** World x, z at metres (u along the lake's long axis, v across it, + toward positive off). */
export function lakeUV(L: Lake, u: number, v: number): [number, number] {
  return [L.cx + u * L.ax - v * L.az, L.cz + u * L.az + v * L.ax]
}
/** Yaw that turns a prop's +Z to point along the lake's +u axis. */
export const lakeYaw = (L: Lake) => Math.atan2(L.ax, L.az)
