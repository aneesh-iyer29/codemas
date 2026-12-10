/**
 * What the stargaze activity tells the night sky each frame (skyview.md §9.3's `skyState`). The activity's update
 * writes it; NightSky (in the feature's World, so it can outlive the activity while night lifts) reads it into its
 * uniforms. `show` decides whether NightSky is mounted at all: from the start of a stargaze until night has lifted.
 */
import type { LoadedPortrait } from './portrait'
import { NIGHT_OUT, REVEAL, type Timeline } from './reveal'

export const sky = {
  /** A stargaze is running. */
  active: false,
  /** NightSky is mounted (from a start until night has lifted after the end). */
  show: false,
  /** The dome's alpha and every star's: 0 (day) to 1, eased like the env's blend. */
  night: 0,
  /** Timeline seconds, after the skip mapping. */
  t: 0,
  /** The reveal was skipped (its clock jumps to the end, so the scripted shooting star stays dark). */
  skipped: false,
  /** The wink is built into the portrait's shaders (the owner's switch, or `wink=1` in dev); and how closed it is now. */
  winkOn: false,
  wink: 0,
  /** Reveal ranks lit so far, 0..1.15: the field (brightest first) and the portrait. */
  field: 0,
  stars: 0,
  milky: 0,
  zoom: 1,
  tl: REVEAL as Timeline,
  reduced: false,
  /** The constellation to draw, or null for stars only. */
  portrait: null as LoadedPortrait | null,
  /** performance.now() when the stargaze ended, and the night then (the lift runs from there). */
  endedAt: 0,
  nightAtEnd: 0,
  /** Bumps when the portrait or the timeline changes, so NightSky rebuilds what depends on them. */
  version: 0,
}

/** The spyglass head's aim (camera yaw and pitch, radians) while this player looks through it: the lookout writes it. */
export const spy = { active: false, yaw: 0, pitch: 0 }

/** The long beam: mounted (the player is on the gallery) and its world heading, for dev checks. */
export const beamState = { mounted: false, yaw: 0 }

let flushEl: HTMLElement | null = null
/** The eyepiece's warm rim layer (the feature Hud sets it while the lookout's eyepiece is up). */
export function setFlushEl(el: HTMLElement | null) {
  flushEl = el
}
/** The beam passes along the view: the eyepiece's rim flushes warm, 0 → 0.22 → 0 over 0.5 s (skyview.md §3.3). */
export function flushEyepiece() {
  flushEl?.animate([{ opacity: 0 }, { opacity: 0.22 }, { opacity: 0 }], { duration: 500, easing: 'ease-in-out' })
}

const listeners = new Set<() => void>()
/** Hear `show` or `version` change (NightSky mounts on the one and rebuilds on the other). */
export function onSky(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}
const notify = () => listeners.forEach((l) => l())
export function setSkyShow(v: boolean) {
  if (sky.show === v) return
  sky.show = v
  notify()
}
/** The portrait or the timeline changed. */
export function bumpSky() {
  sky.version++
  notify()
}

/**
 * The eyepiece (skyview.md §7), drawn by the feature's Hud below the HUD and the touch layer so the menu button and
 * the zoom buttons stay on top. It outlives the activity by its 0.35 s iris-out.
 */
export const eyepiece = { mode: 'none' as 'none' | 'lookout' | 'scope', closing: false, version: 0 }
let eyeToken = 0
export function openEyepiece(mode: 'lookout' | 'scope') {
  eyeToken++
  eyepiece.mode = mode
  eyepiece.closing = false
  eyepiece.version++
  notify()
}
/** The iris opens back out over 0.35 s (at once under reduced motion), then the eyepiece goes. */
export function closeEyepiece(instant = false) {
  if (eyepiece.mode === 'none') return
  const token = ++eyeToken
  if (instant) {
    eyepiece.mode = 'none'
    eyepiece.closing = false
  } else {
    eyepiece.closing = true
    setTimeout(() => {
      if (token !== eyeToken) return
      eyepiece.mode = 'none'
      eyepiece.closing = false
      eyepiece.version++
      notify()
    }, 380)
  }
  eyepiece.version++
  notify()
}

let nightGlass = false
/**
 * The HUD's night glass (skyview.md §3.5): `data-ambience="night"` on <html> once night passes 0.55, off again below
 * 0.45. NightSky calls it every frame it draws, and with 0 when it goes.
 */
export function setNightGlass(night: number) {
  const on = nightGlass ? night > 0.45 : night > 0.55
  if (on === nightGlass) return
  nightGlass = on
  if (typeof document === 'undefined') return
  if (on) document.documentElement.dataset.ambience = 'night'
  else delete document.documentElement.dataset.ambience
}

/** Night lifting after the end: the dome's alpha this long after it, eased like the env's pop. */
export function liftNight(nowMs: number): number {
  const t = Math.min(1, Math.max(0, (nowMs - sky.endedAt) / 1000 / NIGHT_OUT))
  return sky.nightAtEnd * (1 - t * t * (3 - 2 * t))
}
