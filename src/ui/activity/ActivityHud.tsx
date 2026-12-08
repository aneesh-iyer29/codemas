import { useEffect, useRef, type CSSProperties } from 'react'
import { endActivity, lifecycle, useActivity } from '../../activity/store'
import { resumeFromSheet } from '../../activity/driver'
import { ActivityBoundary } from '../../activity/hooks'
import { touchLayerOn } from '../../activity/input'
import { ringRef } from '../../activity/prompts'
import { useGame } from '../../lib/store'
import { CloseGlyph } from '../icons'
import { useMenu } from '../Menu'
import type { HudSlotName } from '../../activity/types'
import { setSlot } from './HudSlot'
import './activity.css'

/** The hosts' ref callbacks, made once: a new callback each render would unregister and re-register every host. */
const slotRefs = Object.fromEntries(
  (['layer', 'card-expanded', 'rail', 'panel-right', 'panel-center', 'card', 'dock'] as const).map((n) => [n, (el: HTMLElement | null) => setSlot(n, el)]),
) as Record<HudSlotName, (el: HTMLElement | null) => void>

/** The ring drawn by the hint and the prompt: its value is the `--ring` CSS variable (ctx.setRing / setPromptRing). */
export function Ring() {
  const prev = useRef<HTMLElement | null>(null)
  return (
    <span className="act-ring" ref={(el) => ringRef(el, prev)} aria-hidden>
      <svg viewBox="0 0 24 24" width="22" height="22">
        <circle className="track" cx="12" cy="12" r="9" pathLength={100} />
        <circle className="arc" cx="12" cy="12" r="9" pathLength={100} />
      </svg>
    </span>
  )
}

/**
 * The glass activity HUD (FEATURES.md §2.6): the capsule with its ×, detail, chips and progress line, the hint in the
 * prompt slot, the hosts for HudSlot portals, the activity's own Hud, and the paused sheet. Mounted by Hud.tsx beside
 * `.hud`, outside its inert wrapper, so live regions still speak while the pointer is locked.
 */
export function ActivityHud() {
  const cur = useActivity((s) => s.current)
  const hud = useActivity((s) => s.hud)
  const locked = useGame((s) => s.locked)
  const modal = useGame((s) => s.modal)
  const mode = useGame((s) => s.mode)
  const menuOpen = useMenu((s) => s.open)
  const capsule = useRef<HTMLDivElement>(null)
  const live = cur && cur.phase !== 'loading' ? lifecycle.running() : null
  const since = live?.since ?? 0

  // on entry with a free pointer, focus lands on the capsule itself (never the ×, which is next in Tab order), unless
  // the menu, the map or a window has the keyboard (an activity that finished loading under them)
  useEffect(() => {
    if (!since || document.pointerLockElement) return
    const g = useGame.getState()
    if (useMenu.getState().open || g.modal || g.mode === 'map') return
    capsule.current?.focus({ preventScroll: true })
  }, [since])

  // the sheet never takes focus: Enter and Space go to the activity (FEATURES §2.4), Enter being Resume on the
  // framework's sheet and input.confirmPressed on an activity's own; its buttons are for the mouse and touch
  const sheet = !!live && (cur!.paused || !!hud.paused) && !menuOpen && mode !== 'map' && !modal

  // when the sheet goes ([Resume], Enter), focus comes back to the capsule the way entry puts it there: a clicked
  // [Resume] leaves with the focus and drops it on BODY. Only from nowhere, and never out of a menu, window or the map
  // (the sheet also goes when one of those opens over it).
  const hadSheet = useRef(false)
  useEffect(() => {
    const had = hadSheet.current
    hadSheet.current = sheet
    if (!had || sheet || document.pointerLockElement) return
    const g = useGame.getState()
    if (useMenu.getState().open || g.modal || g.mode === 'map') return
    const a = document.activeElement
    if (a && a !== document.body && a.isConnected) return
    capsule.current?.focus({ preventScroll: true })
  }, [sheet])

  if (!live || !cur) return null
  const { def, mod, ctx } = live
  const touch = touchLayerOn()
  const Glyph = def.glyph
  const Hud = mod.Hud
  const tab = locked ? -1 : 0
  const hint = hud.hint
  const progress = typeof hud.progress === 'number' ? Math.min(1, Math.max(0, hud.progress)) : null

  return (
    <div className="act-shell" data-touch={touch ? '' : undefined} data-mode={mode}>
      <div className="act-layer" ref={slotRefs['layer']} />
      <div className="act-capsule lg lg-thick lg-sheen lg-lens lg-capsule" ref={capsule} tabIndex={-1} role="group" aria-label={def.title}>
        {Glyph && (
          <span className="act-glyph" aria-hidden>
            <Glyph size={18} />
          </span>
        )}
        <span className="act-title">{def.title}</span>
        {hud.detail && <span className="act-detail">{hud.detail}</span>}
        {hud.chips?.map((c) => (
          <span key={c.id} className={`act-chip ${c.tone ?? 'plain'}`}>
            {c.text}
          </span>
        ))}
        <button type="button" className="close-btn act-close" aria-label={def.exitLabel} title={`${def.exitLabel} (Esc)`} tabIndex={tab} onClick={() => endActivity('button')}>
          <CloseGlyph size={15} strokeWidth={2} />
        </button>
        {progress !== null && <span className="act-progress" style={{ '--p': progress } as CSSProperties} aria-hidden />}
      </div>
      <div className="act-card-expanded" data-open={hud.expanded ? '' : undefined} ref={slotRefs['card-expanded']} />
      <div className="act-rail" ref={slotRefs['rail']} />
      <div className="act-panel-right" ref={slotRefs['panel-right']} />
      <div className="act-panel-center" ref={slotRefs['panel-center']} />
      <div className="act-card act-card-host" ref={slotRefs['card']} />
      <div className="act-dock" ref={slotRefs['dock']} />
      {hint && mode === 'play' && !modal && !menuOpen && (
        <div className={`prompt act-hint lg lg-thick lg-sheen lg-lens lg-capsule${hint.status ? ' is-status' : ''}`} role="status">
          {hint.key && !hint.status && <kbd>{hint.key}</kbd>}
          <span>{hint.text}</span>
          {hint.ring && <Ring />}
        </div>
      )}
      {Hud && (
        <ActivityBoundary key={since} title={def.title} onError={() => endActivity('error')}>
          <Hud ctx={ctx} />
        </ActivityBoundary>
      )}
      {/* focus stays put when the sheet shows, so its title is announced here instead */}
      <p className="sr-only" aria-live="polite">
        {sheet ? (hud.paused?.title ?? 'Paused') : ''}
      </p>
      {sheet && (
        <div className="act-paused-scrim">
          <div className="act-paused lg lg-thick lg-sheen lg-lens lg-window" role="dialog" aria-labelledby="act-paused-title">
            <h2 id="act-paused-title" className="display">
              {hud.paused?.title ?? 'Paused'}
            </h2>
            {hud.paused?.body && <p>{hud.paused.body}</p>}
            <div className="act-paused-actions">
              <button type="button" className="btn primary" tabIndex={tab} onClick={resumeFromSheet}>
                Resume
              </button>
              <button type="button" className="btn" tabIndex={tab} onClick={() => endActivity('button')}>
                Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
