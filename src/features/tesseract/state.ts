/**
 * State shared by the main-bundle half of the feature (the World host, the door) and the pocket chunk (the `float`
 * activity). Plain module state with listeners: no React, no three.
 */

// ---- the pocket ---------------------------------------------------------------------------------------------------
/**
 * `shown`: the World host mounts the pocket scene (the entry fade sets it behind the opaque veil, the exit fade clears
 * it). `mounted`: the scene's first commit has happened.
 */
export const pocket = { shown: false, mounted: false }
const listeners = new Set<() => void>()
let waiters: (() => void)[] = []

/** For useSyncExternalStore: hears every change of `pocket.shown`. */
export function onPocket(f: () => void): () => void {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}
export function showPocket(on: boolean): void {
  if (pocket.shown === on) return
  pocket.shown = on
  if (!on) pocket.mounted = false
  listeners.forEach((f) => f())
}
/** The pocket scene calls this from its layout effect (true) and its cleanup (false). */
export function notePocketMounted(on: boolean): void {
  pocket.mounted = on
  if (!on) return
  const w = waiters
  waiters = []
  w.forEach((f) => f())
}
/** Resolves once the shown pocket has mounted (at once if it has), or false after `ms`. */
export function pocketMounted(ms: number): Promise<boolean> {
  if (pocket.mounted) return Promise.resolve(true)
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      resolve(true)
    }
    const timer = setTimeout(() => {
      waiters = waiters.filter((f) => f !== done)
      resolve(false)
    }, ms)
    waiters.push(done)
  })
}

// ---- the door -----------------------------------------------------------------------------------------------------
/**
 * The secret door as this player sees it. `mounted`: the library has drawn it. `t`: seconds into its opening (0 shut,
 * up to the lever's tip plus the swing). `open`: swung far enough to walk through. `force`: dev `?tessdoor=open` or
 * `__codemas.tesseract.door(open)` (null follows the walker).
 */
export const door = { mounted: false, t: 0, open: false, force: null as boolean | null }

// ---- the controls card --------------------------------------------------------------------------------------------
/** Hud.tsx's card leaves early once the float says you've got the hang of it; each visit's card starts fresh. */
let hudDismissed = false
const hudListeners = new Set<() => void>()
export function onFloatHud(f: () => void): () => void {
  hudListeners.add(f)
  return () => {
    hudListeners.delete(f)
  }
}
export const floatHudDismissed = () => hudDismissed
export function dismissFloatHud(on = true): void {
  if (hudDismissed === on) return
  hudDismissed = on
  hudListeners.forEach((f) => f())
}
