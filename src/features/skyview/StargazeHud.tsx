/**
 * Stargazing's HUD (skyview.md §7), inside the activity shell: the caption (only when the constellation has a name:
 * Newsreader, low on the screen, risen and faded by CSS) and a polite live region that announces it. The telescope's
 * eyepiece is the feature Hud's (SkyviewHud). The stargaze module drives this through `stargazeView`, on state changes
 * only; nothing here runs per frame.
 */
import { useSyncExternalStore } from 'react'
import type { ActivityCtx } from '../../activity'
import './skyview.css'

export const stargazeView = {
  /** The constellation's caption, or null when it has no name. */
  caption: null as { title: string; sub: string } | null,
  /** The caption is rising, holding or fading (its CSS animation runs while this is on). */
  captionOn: false,
  version: 0,
}

type ViewPatch = Partial<Omit<typeof stargazeView, 'version'>>
const subs = new Set<() => void>()
export function setStargazeView(patch: ViewPatch) {
  Object.assign(stargazeView, patch)
  stargazeView.version++
  subs.forEach((f) => f())
}
const subscribe = (f: () => void) => {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}
const snapshot = () => stargazeView.version

export function StargazeHud(_props: { ctx: ActivityCtx<unknown> }) {
  useSyncExternalStore(subscribe, snapshot, snapshot)
  const v = stargazeView
  return (
    <>
      {v.caption && (
        <div className={`sv-caption${v.captionOn ? ' is-on' : ''}`} aria-hidden>
          <p className="sv-caption-title">{v.caption.title}</p>
          {v.caption.sub && <p className="sv-caption-sub">{v.caption.sub}</p>}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {v.captionOn && v.caption ? `A constellation appears: ${v.caption.title}.` : ''}
      </p>
    </>
  )
}
