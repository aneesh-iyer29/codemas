/**
 * The train's card (train.md §7; build-central.md change 4), in the activity HUD's expanded-card host under the
 * capsule: on the platform, the destination picker; waiting, your stop and "Skip the wait"; aboard, the train's name,
 * the status line, Get off, Skip to, Stay on, the stop list and Change view.
 *
 * Buttons only queue intents (rideStore.ts); the activity acts on them at the top of the next frame. Keys: a running
 * activity's Enter, Space and arrows normally go to the game (App.tsx), so a focused card button keeps those three
 * itself here (Enter and Space press it, Up and Down move along the stop list). E, F, V and Esc work from anywhere.
 */
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { CheckGlyph, EyeGlyph, HudSlot, SkipGlyph } from '../../activity'
import { intent, useCard, type CardRow } from './rideStore'
import './train.css'

const OWN_KEYS = new Set(['Enter', 'NumpadEnter', 'Space', 'ArrowUp', 'ArrowDown'])

function onKeys(e: KeyboardEvent<HTMLElement>) {
  const t = e.target as HTMLElement
  if (!(t instanceof HTMLButtonElement) || !OWN_KEYS.has(e.code)) return
  // keep these from the game's window listener, which would swallow the button's own Enter and Space
  e.stopPropagation()
  if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return
  const list = t.closest('.tr-stops')
  if (!list) return
  e.preventDefault()
  const rows = [...list.querySelectorAll<HTMLButtonElement>('button.tr-row:not(:disabled)')]
  const i = rows.indexOf(t as HTMLButtonElement)
  const next = rows[e.code === 'ArrowDown' ? Math.min(rows.length - 1, i + 1) : Math.max(0, i - 1)]
  next?.focus()
}

function StopRows({ rows, chosen, picking, locked }: { rows: CardRow[]; chosen: number; picking: boolean; locked: boolean }) {
  return (
    <ul className="tr-stops" aria-label={picking ? 'Stops' : 'Choose a stop'}>
      {rows.map((r) => {
        const on = r.j === chosen
        return (
          <li key={r.j}>
            <button
              type="button"
              className="tr-row"
              aria-pressed={picking ? undefined : on}
              disabled={r.now || locked}
              onClick={() => intent({ t: 'pick', j: r.j })}
            >
              <span className="tr-row-check" aria-hidden>
                {on && <CheckGlyph size={14} strokeWidth={2.25} />}
              </span>
              <span className="tr-row-label">
                <span className="tr-row-name">{r.name}</span>
                {r.site && <span className="tr-row-site">{r.site}</span>}
              </span>
              <span className="tr-row-time">{r.time}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function RideCard() {
  const c = useCard()
  const live = useRef<HTMLParagraphElement>(null)
  // the live region speaks when the stop or the state changes, never each second (§7.4)
  const spoken = useRef('')
  useEffect(() => {
    if (!live.current || spoken.current === c.statusKey) return
    spoken.current = c.statusKey
    live.current.textContent = c.status
  }, [c.statusKey, c.status])

  const picking = c.phase === 'pick'
  const waiting = c.phase === 'wait'
  const aboard = !!c.primary
  if (!c.status && !c.rows.length && !aboard) return null
  return (
    <HudSlot name="card-expanded">
      <section className="tr-card act-hit lg lg-thick lg-sheen lg-lens lg-panel" role="region" aria-label="Train" onKeyDownCapture={onKeys}>
        <header className="tr-head">
          <h2 className="tr-title display">{c.title}</h2>
          {aboard && (
            <button type="button" className="tr-icon act-hit" aria-label="Change view" title="Change view (V)" onClick={() => intent({ t: 'view' })}>
              <EyeGlyph size={17} />
            </button>
          )}
        </header>
        <p className="tr-status" aria-hidden>
          {c.status}
        </p>
        <p className="sr-only" aria-live="polite" ref={live} />

        {picking && <StopRows rows={c.rows} chosen={c.chosen} picking locked={!!c.locked} />}

        {waiting && (
          <div className="tr-actions">
            {c.skipWait && (
              <button type="button" className="btn primary tr-btn" onClick={() => intent({ t: 'skipWait' })}>
                <SkipGlyph size={15} />
                Skip the wait
                <kbd>F</kbd>
              </button>
            )}
            <button type="button" className="btn tr-btn" onClick={() => intent({ t: 'change' })}>
              Change stop
            </button>
          </div>
        )}

        {aboard && (
          <>
            <div className="tr-actions">
              {c.stayOn ? (
                <button type="button" className="btn primary tr-btn" onClick={() => intent({ t: 'stay' })}>
                  Stay on
                </button>
              ) : (
                <button type="button" className={`btn tr-btn${c.primary!.pressed ? ' is-on' : ' primary'}`} aria-pressed={c.primary!.label === 'Get off here' ? undefined : c.primary!.pressed} onClick={() => intent({ t: 'primary' })}>
                  {c.primary!.label}
                  <kbd>E</kbd>
                </button>
              )}
              {c.skip && (
                <button type="button" className="btn tr-btn" onClick={() => intent({ t: 'skip' })}>
                  <SkipGlyph size={15} />
                  {c.skip}
                  <kbd>F</kbd>
                </button>
              )}
            </div>
            <button type="button" className="tr-toggle" aria-expanded={c.listOpen} onClick={() => intent({ t: 'list' })}>
              {c.listOpen ? 'Hide stops' : 'Choose a stop'}
            </button>
            {c.listOpen && <StopRows rows={c.rows} chosen={c.chosen} picking={false} locked={false} />}
            {c.hint && <p className="tr-hint">{c.hint}</p>}
          </>
        )}
      </section>
    </HudSlot>
  )
}
