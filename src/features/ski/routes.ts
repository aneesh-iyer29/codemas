/**
 * The ways down Pine Peak as centre lines (pure): each run from its start through the apron and home along the
 * Glide home lane into the clearing, Ridge Road from the unload deck to the Ibex start, and the way home on its own.
 * The activity places skiers on them (`?activity=ski&run=summit&at=120`: 120 m down the Summit Run), recovery finds
 * the nearest centre line uphill of a crash, and scripts/ski-sim.mjs skis the same points.
 */
import { ROADS, RUNS } from '../../world/sectors/biomes/ski'

export type RouteId = 'snowberry' | 'summit' | 'ibex' | 'ridge' | 'home'
export const ROUTE_IDS: readonly RouteId[] = ['snowberry', 'summit', 'ibex', 'ridge', 'home']

/** World (x, z) of a point r from the tree and lat metres to the side of the +x spoke. */
export const rl = (r: number, lat: number): [number, number] => [r * Math.cos(lat / r), r * Math.sin(lat / r)]

/** Points along a run's centre line from r0 down to r1. */
function runLine(id: string, r0: number, r1: number, step = 4): [number, number][] {
  const run = RUNS.find((p) => p.id === id)!
  const out: [number, number][] = []
  for (let r = r0; r >= r1; r -= step) out.push(rl(r, run.lat(r)))
  return out
}
const roadLine = (id: string) => ROADS.find((p) => p.id === id)!.pts.map(([r, l]) => rl(r, l))

/** The way home from the apron: the funnel's mouth, the ski-through, the lane, into the clearing. */
export const homeLine = (): [number, number][] => [rl(380, 0), rl(366, 0), ...Array.from({ length: 37 }, (_, i) => rl(360 - i * 9, 0)), [30, 0]]

/** Each route's points, from its start. */
export const ROUTE_PTS: Record<RouteId, () => [number, number][]> = {
  snowberry: () => [...roadLine('snowberry'), ...runLine('summit-run', 430, 392), ...homeLine()],
  summit: () => [...runLine('summit-run', 528, 392), ...homeLine()],
  ibex: () => [...runLine('ibex-moguls', 540, 412), rl(398, 36), rl(386, 14), ...homeLine()],
  ridge: () => roadLine('ridge'),
  home: homeLine,
}

/** What the HUD and toasts call each route. */
export const RUN_NAMES: Record<RouteId, string> = { snowberry: 'Snowberry', summit: 'Summit Run', ibex: 'Ibex Bumps', ridge: 'Ridge Road', home: 'Glide home' }

export type Route = { id: RouteId; x: Float64Array; z: Float64Array; s: Float64Array; len: number }
const cache = new Map<RouteId, Route>()

export function route(id: RouteId): Route {
  let r = cache.get(id)
  if (!r) {
    const pts = ROUTE_PTS[id]()
    const n = pts.length
    const x = new Float64Array(n), z = new Float64Array(n), s = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      x[i] = pts[i][0]
      z[i] = pts[i][1]
      s[i] = i ? s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]) : 0
    }
    r = { id, x, z, s, len: s[n - 1] }
    cache.set(id, r)
  }
  return r
}

export const isRouteId = (v: unknown): v is RouteId => typeof v === 'string' && (ROUTE_IDS as readonly string[]).includes(v)

/** The point `s` metres along a route (clamped to its ends) and the direction of travel there as a yaw. */
export function routePoint(r: Route, s: number, out: { x: number; z: number; yaw: number }) {
  const n = r.x.length
  const t = Math.min(Math.max(s, 0), r.len)
  let i = 1
  while (i < n - 1 && r.s[i] < t) i++
  const a = i - 1
  const seg = r.s[i] - r.s[a] || 1
  const f = (t - r.s[a]) / seg
  const dx = r.x[i] - r.x[a], dz = r.z[i] - r.z[a]
  out.x = r.x[a] + dx * f
  out.z = r.z[a] + dz * f
  out.yaw = Math.atan2(-dx, -dz)
  return out
}

/** The nearest point of a route to (x, z): its distance along the route and how far off it is. */
export function nearestOnRoute(r: Route, x: number, z: number, out: { s: number; d: number }) {
  let best = Infinity, bs = 0
  for (let i = 1; i < r.x.length; i++) {
    const ax = r.x[i - 1], az = r.z[i - 1]
    const dx = r.x[i] - ax, dz = r.z[i] - az
    const L2 = dx * dx + dz * dz || 1
    const f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2))
    const px = ax + dx * f - x, pz = az + dz * f - z
    const d2 = px * px + pz * pz
    if (d2 < best) {
      best = d2
      bs = r.s[i - 1] + f * (r.s[i] - r.s[i - 1])
    }
  }
  out.s = bs
  out.d = Math.sqrt(best)
  return out
}
