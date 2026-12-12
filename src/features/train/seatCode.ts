/**
 * A seat's presence value (build-central.md change 11), on its own so the presence view in the main bundle can read
 * riders without pulling in rules.ts. rules.ts re-exports both.
 */
import { TRAINS } from '../../world/rail/timetable'

/** A seat's presence value, train * 100 + seat, and back. */
export const seatCode = (train: number, seat: number) => train * 100 + seat
export function decodeSeat(s: number | undefined, out = { train: 0, seat: 0 }): { train: number; seat: number } | null {
  if (s === undefined || !Number.isFinite(s) || s < 0) return null
  const train = Math.floor(s / 100)
  const seat = Math.round(s - train * 100)
  if (train >= TRAINS + 2) return null
  if (!(seat < 48 || seat === 90 || seat === 95)) return null
  out.train = train
  out.seat = seat
  return out
}
