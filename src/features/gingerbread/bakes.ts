/**
 * Your own bakes, heard in this tab at once: the lane reads again (gingerbread.md §3.8 "After your own Bake,
 * immediately and locally"). Other players hear a bake as the `gb` activity event, which never comes back to its
 * sender, and the Supabase half has no local change feed. Tiny on purpose: the editor's chunk and the lane's import it.
 */
const subs = new Set<() => void>()

/** The editor: a bake of yours landed. */
export function bakedHere(): void {
  for (const f of [...subs]) {
    try {
      f()
    } catch (e) {
      console.error('[codemas] gingerbread: a bake listener failed', e)
    }
  }
}

/** Calls `f` after each bake of yours lands; returns the unsubscribe. */
export function onBakedHere(f: () => void): () => void {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}
