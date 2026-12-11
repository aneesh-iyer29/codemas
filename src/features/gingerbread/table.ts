/**
 * What the tent (place.tsx) and build mode share. Tiny on purpose: the tent's chunk and build mode's both import it.
 * - The station the local player is decorating at (1–4), or 0: the build module sets it, and the tent takes that
 *   turntable's wall kit away while the player's own house stands there.
 * - Whether the signed-in player has a baked house, as far as this device knows: the station prompts say "Build" or
 *   "Decorate" by it. Build mode keeps it (device storage, per player) once it has read the player's house.
 */
import { kernel } from '../../activity'

let station = 0
const subs = new Set<() => void>()

export const tableStation = () => station

export function setTableStation(n: number) {
  if (n === station) return
  station = n
  subs.forEach((f) => f())
}

export function onTableStation(f: () => void): () => void {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}

const hasKey = (uid: string) => `gingerbread:has:${uid}`
let known: { uid: string | null; has: boolean } = { uid: null, has: false }

/** Whether the signed-in player has a baked house (this device's last word on it; false until build mode reads it). */
export function hasHouse(): boolean {
  const uid = kernel.userId()
  if (known.uid !== uid) known = { uid, has: !!uid && kernel.kv.read<number>(hasKey(uid), 0) === 1 }
  return known.has
}

/** Build mode: what it read, or what a bake made, for player `uid`. */
export function setHasHouse(uid: string, has: boolean) {
  if (known.uid === uid && known.has === has) return
  kernel.kv.write(hasKey(uid), has ? 1 : undefined)
  known = { uid, has }
}
