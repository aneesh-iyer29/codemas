/**
 * The visitors' book card (springs.md §7.1: bottom centre, 144 px up, 320 px wide, a glass panel), drawn as the springs
 * feature's Hud, outside the activity shell, since the player reads it on foot by the shrine. Its state, copy and
 * calls are book.ts's.
 * - Not a modal (springs.md §7.3): no focus trap, and it never takes the mouse. Its close button is a real button.
 * - Esc closes it, in the capture phase, ahead of App's window listener, which would otherwise open the menu.
 * - It closes, too, once the player isn't on foot in the world: an activity, a window, the menu, the map or a cinematic
 *   (as lake's gift tag hides).
 * - Its lines are a polite live region, so a screen reader hears the counts when they come.
 * Unwired until the summit wiring lands: entry.ts gets `Hud: lazy(() => import('./BookCard'))`.
 */
import { useEffect } from 'react'
import { CloseGlyph, useActivity } from '../../activity'
import { useGame } from '../../lib/store'
import { useMenu } from '../../ui/Menu'
import { book, bookLines, BOOK_RESTING, BOOK_TITLE } from './book'
import './book.css'

/** On foot in the world: no window, menu, map, cinematic or activity. */
function playing(): boolean {
  const g = useGame.getState()
  return g.phase === 'ready' && g.mode === 'play' && !g.modal && !useMenu.getState().open && !useActivity.getState().current
}

export default function BookCard() {
  const { open, status, info } = book.use()

  useEffect(() => {
    if (!open) return
    const check = () => {
      if (!playing()) book.close()
    }
    check()
    const offs = [useGame.subscribe(check), useMenu.subscribe(check), useActivity.subscribe(check)]
    const esc = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' || e.repeat) return
      e.stopPropagation()
      book.close()
    }
    window.addEventListener('keydown', esc, true)
    return () => {
      for (const off of offs) off()
      window.removeEventListener('keydown', esc, true)
    }
  }, [open])

  if (!open) return null
  const lines = status === 'resting' ? [BOOK_RESTING] : info ? bookLines(info) : []
  return (
    <section className="sp-book lg lg-thick lg-sheen lg-panel" role="region" aria-label={BOOK_TITLE}>
      <header className="sp-book-head">
        <h2 className="sp-book-title display">{BOOK_TITLE}</h2>
        <button type="button" className="sp-book-x" aria-label="Close" title="Close (Esc)" onClick={book.close}>
          <CloseGlyph size={16} />
        </button>
      </header>
      <div className="sp-book-body" aria-live="polite" aria-busy={status === 'loading'}>
        {lines.length ? (
          lines.map((l) => (
            <p key={l} className="sp-book-line">
              {l}
            </p>
          ))
        ) : (
          <p className="sp-book-line sp-book-wait" aria-hidden>
            …
          </p>
        )}
      </div>
    </section>
  )
}
