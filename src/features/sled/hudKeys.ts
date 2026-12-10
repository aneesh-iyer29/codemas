/**
 * Enter and Space on a focused sled button (SledHud.tsx). Pure of React apart from the event's type, so the rules are
 * testable without a DOM (tests/sled/hud-keys.test.ts).
 */
import type { KeyboardEvent } from 'react'
import { hudView } from './state'

/** What press() needs of the run's ctx: whether the framework's paused sheet is up (`ActivityCtx.paused`). */
type Pausable = { readonly paused: boolean }

/**
 * Enter and Space press the focused sled button itself. App's key handler would otherwise hand them to the ride, which
 * takes Enter as "yes" to an offer, and the button would never fire.
 * - Not while a paused sheet is up, the framework's (`ctx.paused`) or the run's own (`hudView().sheet`): there Enter is
 *   the sheet's Resume, so the key goes on to App untouched (App's preventDefault keeps the button from clicking).
 * - The key's auto-repeats are swallowed until its keyup. The press often unmounts the button (a card closes, the
 *   glide ends), focus drops to the page, and a held Space would reach App as a fresh hold: a push-off.
 */
export function press(ctx: Pausable, fn: () => void) {
  return (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    if (ctx.paused || hudView().sheet) return
    e.preventDefault()
    e.stopPropagation()
    if (e.repeat) return
    swallowRepeats(e.code)
    fn()
  }
}

/**
 * Space clicks a focused button on its keyup. Chrome and Safari skip that once the keydown was cancelled (press() or,
 * under a paused sheet, App cancels it), but not every engine is known to: cancelled here as well, so a sled button
 * only ever fires from press() or a pointer, never from a Space that press() let through to App under a sheet.
 */
export function spaceUp(e: KeyboardEvent<HTMLButtonElement>): void {
  if (e.key === ' ') e.preventDefault()
}

/**
 * The key a press took, until its keyup, or the window's blur (a keyup lost to another window). Its repeats are stopped
 * on the window in the capture phase, ahead of everything else (App listens on the window, bubbling).
 */
let held: string | null = null
function onDown(e: globalThis.KeyboardEvent) {
  if (e.code !== held || !e.repeat) return
  e.preventDefault()
  e.stopImmediatePropagation()
}
function onUp(e: globalThis.KeyboardEvent) {
  if (e.code === held) release()
}
function release() {
  held = null
  window.removeEventListener('keydown', onDown, true)
  window.removeEventListener('keyup', onUp, true)
  window.removeEventListener('blur', release)
}
/** Swallow `code`'s auto-repeats until its keyup. */
export function swallowRepeats(code: string): void {
  if (typeof window === 'undefined') return
  if (held === null) {
    window.addEventListener('keydown', onDown, true)
    window.addEventListener('keyup', onUp, true)
    window.addEventListener('blur', release)
  }
  held = code
}
