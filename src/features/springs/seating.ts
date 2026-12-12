/**
 * Who sits where (springs.md §3.8, §6.4): remote soakers from presence (`act {k: 'soak', o: seat, t0}`), seat races
 * (the earlier t0 keeps the seat, a tie goes to the lower id) and the nearest free seat of a pool. Seat ids, never
 * indexes, go over the wire, so a later seat table can't seat anyone in the wrong pool.
 */
import { forEachRemote } from '../../activity'
import { seatOf, seatsIn, type SoakSeat } from '../../world/sectors/springs/seats'

export interface Sitter {
  id: string
  seat: string
  /** worldNow() ms when they sat down. */
  t0: number
}

/** Whether `a` sat down before `b`: the earlier t0, then the lower id. */
export const satFirst = (a: Sitter, b: Sitter): boolean => a.t0 < b.t0 || (a.t0 === b.t0 && a.id < b.id)

/** Remote soakers right now, into `out` (cleared first). Odd packets (no seat, an unknown seat, no t0) don't count. */
export function remoteSitters(out: Sitter[]): Sitter[] {
  out.length = 0
  forEachRemote((id, _pose, r) => {
    const a = r.state.act
    if (!a || a.k !== 'soak' || typeof a.o !== 'string' || typeof a.t0 !== 'number' || !Number.isFinite(a.t0)) return
    if (!seatOf(a.o)) return
    out.push({ id, seat: a.o, t0: a.t0 })
  })
  return out
}

/** Whether `me` keeps its seat against everyone else sitting there. */
export function keepsSeat(me: Sitter, others: readonly Sitter[]): boolean {
  for (const o of others) if (o.seat === me.seat && o.id !== me.id && satFirst(o, me)) return false
  return true
}

/** The free seat of pool `pi` nearest (x, z), or null when every one is taken. */
export function nearestFreeSeat(pi: number, x: number, z: number, taken: ReadonlySet<string>): SoakSeat | null {
  let best: SoakSeat | null = null
  let bd = Infinity
  for (const s of seatsIn(pi)) {
    if (taken.has(s.id)) continue
    const d = Math.hypot(s.x - x, s.z - z)
    if (d < bd) {
      bd = d
      best = s
    }
  }
  return best
}
