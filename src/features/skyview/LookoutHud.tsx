/**
 * The lookout's HUD (skyview.md §7), inside the activity shell: the twelve place labels in the full-screen layer, over
 * the eyepiece (the feature Hud's, SkyviewHud), and a polite live region for focus changes. The lookout module
 * positions the labels every frame (transforms only, written when they move) and drives the rest through
 * `lookoutView` on state changes. Label text follows the map: names only for visited places.
 */
import { useSyncExternalStore } from 'react'
import { HudSlot, type ActivityCtx } from '../../activity'
import { useGame } from '../../lib/store'
import { LOOKOUT_GEO } from './stations'
import { TARGETS, distanceText, labelView, occlusionLine, type Occlusion } from './targets'
import './skyview.css'

export const lookoutView = {
  /** The focused label (its index in TARGETS), or −1. */
  focus: -1,
  /** The last input was touch (the card says Tap rather than Click). */
  touch: false,
  /** A click on the focused label would zoom in (it doesn't at or past its glide zoom): the card's footer shows. */
  canZoom: true,
  /** What hides each label's place from the eye (by TARGETS index): its card says why. */
  occluded: [] as readonly Occlusion[],
  /** The live region's text. */
  announce: '',
  version: 0,
}

type ViewPatch = Partial<Omit<typeof lookoutView, 'version'>>
const subs = new Set<() => void>()
export function setLookoutView(patch: ViewPatch) {
  let changed = false
  for (const k in patch) {
    const key = k as keyof ViewPatch
    if (lookoutView[key] !== patch[key]) changed = true
  }
  if (!changed) return
  Object.assign(lookoutView, patch)
  lookoutView.version++
  subs.forEach((f) => f())
}
const subscribe = (f: () => void) => {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}
const snapshot = () => lookoutView.version

/** The label elements, by target index (the module writes their transforms). */
export const labelEls: (HTMLDivElement | null)[] = TARGETS.map(() => null)

/** Horizontal metres from the eye to each place's centre: fixed, since the eye never moves. */
export const DISTANCES = TARGETS.map((t) => Math.hypot(t.centre.x - LOOKOUT_GEO.eye.x, t.centre.z - LOOKOUT_GEO.eye.z))

const refFor = TARGETS.map((_, i) => (el: HTMLDivElement | null) => {
  labelEls[i] = el
})

export function LookoutHud(_props: { ctx: ActivityCtx<unknown> }) {
  useSyncExternalStore(subscribe, snapshot, snapshot)
  const visited = useGame((s) => s.visited)
  const questions = useGame((s) => s.questions)
  const finds = useGame((s) => s.finds)
  const v = lookoutView
  return (
    <>
      <HudSlot name="layer">
        <div className="sv-labels" aria-hidden>
          {TARGETS.map((t, i) => {
            const lv = labelView(t, visited, questions, finds)
            const focus = v.focus === i
            const occ = v.occluded[i] ?? null
            const cls = `sv-label map-label lg lg-thick lg-capsule ${lv.known ? 'known' : 'unknown'}${lv.hasQ ? ' has-q' : ''}${occ ? ' is-hidden' : ''}${focus ? ' is-focus' : ''}`
            return (
              <div key={t.id} ref={refFor[i]} className={cls} style={{ visibility: 'hidden', opacity: 0 }}>
                <div className="sv-label-row">
                  {t.hour !== null && <span className="map-hour">{t.hour}</span>}
                  <span className="sv-label-name">{lv.text}</span>
                  <span className="sv-dist">{distanceText(DISTANCES[i])}</span>
                </div>
                {focus && <div className="sv-card-line">{occ ? occlusionLine(occ) : lv.line}</div>}
                {focus && v.canZoom && <div className="sv-card-foot">{v.touch ? 'Tap to zoom in' : 'Click to zoom in'}</div>}
              </div>
            )
          })}
        </div>
      </HudSlot>
      <p className="sr-only" aria-live="polite">
        {v.announce}
      </p>
    </>
  )
}
