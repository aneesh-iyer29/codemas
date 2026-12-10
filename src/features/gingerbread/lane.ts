/**
 * Which houses stand on Gingerbread Lane (gingerbread.md §3.8, build-gingerbread.md changes 1 and 14). Pure.
 *
 * - `pickLane(rows, now)`: the server's picks, as the local backend makes them: up to 4 most loved (hearts ≥ 1, most
 *   hearts first, then oldest), 3 newest, and 4 hourly spotlights (ordered by a hash of owner and UTC hour), no
 *   hidden houses. The server orders spotlights by md5 instead; either way they're stable within an hour.
 *   (`spin` gives the local order.)
 * - `composeLane(raw, mine, samples, slots)`: the plots, in order: yours first (hidden or not), then the picks in
 *   order skipping duplicates and hidden houses, then the samples in their fixed order. With 7 plots that's yours,
 *   4 loved and 2 newest; spotlights and samples show only when those run short.
 * - `placeVisitor(lane, row)`: "Show on the lane" puts a house on the visitor plot (the first after yours, or the
 *   first), or finds it where it already stands.
 */
import { fnv1a } from './format'
import type { GbLaneRow, GbRow } from './types'

export const LOVED = 4
export const NEWEST = 3
export const SPOTLIGHT = 4

/** 'YYYYMMDDHH' of an instant, in UTC (the server's `date_trunc('hour', now())`). */
export function hourKey(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}`
}

/**
 * A house's place in an hour's spotlight order: FNV-1a of owner and hour, then murmur3's finaliser, so the order
 * reshuffles every hour (plain FNV-1a barely moves when only the hour's last digit changes).
 */
export function spin(owner: string, hour: string): number {
  let h = parseInt(fnv1a(`${hour}:${owner}`), 16)
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

const time = (iso: string) => {
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : 0
}

/** The lane's raw picks from every house (the local backend's `gingerbread_lane`). */
export function pickLane(rows: GbRow[], nowMs: number): GbLaneRow[] {
  const visible = rows.filter((r) => !r.hidden)
  const loved = visible
    .filter((r) => r.hearts > 0)
    .sort((a, b) => b.hearts - a.hearts || time(a.created_at) - time(b.created_at) || (a.owner < b.owner ? -1 : 1))
    .slice(0, LOVED)
  const taken = new Set(loved.map((r) => r.owner))
  const newest = visible
    .filter((r) => !taken.has(r.owner))
    .sort((a, b) => time(b.created_at) - time(a.created_at) || (a.owner < b.owner ? -1 : 1))
    .slice(0, NEWEST)
  for (const r of newest) taken.add(r.owner)
  const hour = hourKey(nowMs)
  const spot = visible
    .filter((r) => !taken.has(r.owner))
    .map((r) => [spin(r.owner, hour), r] as const)
    .sort((a, b) => a[0] - b[0] || (a[1].owner < b[1].owner ? -1 : 1))
    .slice(0, SPOTLIGHT)
    .map(([, r]) => r)
  return [
    ...loved.map((r): GbLaneRow => ({ ...r, reason: 'loved' })),
    ...newest.map((r): GbLaneRow => ({ ...r, reason: 'new' })),
    ...spot.map((r): GbLaneRow => ({ ...r, reason: 'spotlight' })),
  ]
}

/** The lane's plots, in plot order. */
export function composeLane(raw: GbLaneRow[], mine: GbRow | null, samples: GbRow[], slots: number): GbLaneRow[] {
  const out: GbLaneRow[] = []
  const seen = new Set<string>()
  if (mine && slots > 0) {
    out.push({ ...mine, mine: true, reason: 'yours' })
    seen.add(mine.owner)
  }
  for (const r of raw) {
    if (out.length >= slots) break
    if (seen.has(r.owner) || r.hidden) continue
    seen.add(r.owner)
    out.push(r)
  }
  for (const d of samples) {
    if (out.length >= slots) break
    if (seen.has(d.owner)) continue
    seen.add(d.owner)
    out.push({ ...d, demo: true, reason: 'demo' })
  }
  return out
}

/** The visitor plot's index: the first after yours, or the first if the lane doesn't hold yours. */
export const visitorSlot = (lane: GbLaneRow[]) => (lane[0]?.reason === 'yours' ? 1 : 0)

/**
 * "Show on the lane": the plot that shows `row`. Where it already stands, that plot; otherwise the visitor plot, which
 * it takes over (the lane is returned changed).
 */
export function placeVisitor(lane: GbLaneRow[], row: GbRow): { lane: GbLaneRow[]; slot: number } {
  const at = lane.findIndex((r) => r.owner === row.owner)
  if (at >= 0) return { lane, slot: at }
  const slot = Math.min(visitorSlot(lane), lane.length)
  const next = lane.slice()
  next[slot] = { ...row, reason: 'visitor' }
  return { lane: next, slot }
}

/**
 * A plate's three lines: the name; "by {username}", "Your house" or "A bakery sample"; and "{n} hearts", null for a
 * sample that takes no hearts. `demo` is `kernel.demo` (samples name their bakers); `takesHearts` is api.ts's
 * `sampleHearts()` (only the local demo counts hearts on samples).
 */
export function plateLines(row: GbRow, demo: boolean, takesHearts: boolean): [string, string, string | null] {
  const by = row.mine ? 'Your house' : (row.demo && !demo) || !row.username ? 'A bakery sample' : `by ${row.username}`
  const hearts = row.demo && !takesHearts ? null : row.hearts === 1 ? '1 heart' : `${row.hearts} hearts`
  return [row.name, by, hearts]
}

/** Whether a row takes a heart from you: not your own, and a sample only where samples take hearts (`sampleHearts()`). */
export const canHeart = (row: GbRow, takesHearts: boolean) => !row.mine && (!row.demo || takesHearts)
export const canReport = (row: GbRow) => !row.mine && !row.demo
