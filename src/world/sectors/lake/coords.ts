/**
 * A lake's own coordinates (u along its long axis, v across it) and its ice height: light and pure (the biomes only),
 * so code outside the lazily loaded sector can place things on the lakes. ice.tsx re-exports all of it.
 */
import { LAKES, lakeDist, type Lake } from '../biomes/lake'

/** How far the ice surface sits above a lake's floor. */
export const ICE_LIFT = 0.08
export const iceY = (L: Lake) => L.level + ICE_LIFT
/** How far each lake's ice sheet runs on past its floor's edge, under the bank (m): ice.tsx's sheets. */
export const SHEET_EXT = 3.2

/**
 * The ice surface over (x, z): the highest sheet that reaches it, else -Infinity. What stands there stands on
 * max(groundHeight, this): on a lake's own ice, on a neighbour's (twinA's sits 20 cm under twinB's), or on the snow.
 */
export function iceUnder(x: number, z: number): number {
  let y = -Infinity
  for (const L of LAKES) if (lakeDist(L, x, z) < SHEET_EXT) y = Math.max(y, iceY(L))
  return y
}

/** World x, z at metres (u along the lake's long axis, v across it, + toward positive off). */
export function lakeUV(L: Lake, u: number, v: number): [number, number] {
  return [L.cx + u * L.ax - v * L.az, L.cz + u * L.az + v * L.ax]
}
/** Yaw that turns a prop's +Z to point along the lake's +u axis. */
export const lakeYaw = (L: Lake) => Math.atan2(L.ax, L.az)
