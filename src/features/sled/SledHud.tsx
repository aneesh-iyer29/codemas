/**
 * The sled's own HUD (sled.md §7), beside the framework's capsule, hint and paused sheet: the intro card on the first
 * ready of the day, with "Fastest today" (api.ts: the server's board, or the demo names' in demo builds; none in
 * production's local mode), and the easier-run and guide offers (at the side, so the rider and the hill stay in view), the
 * assist capsule, the arrival caption over the scene, the glide's skip button on touch (the hint says Esc elsewhere),
 * and a polite live region that announces the captions. Accent colours only (build-sled.md item 16); red stays in the world.
 */
import { useSyncExternalStore } from 'react'
import { HudSlot, input, kernel } from '../../activity'
import type { ActivityCtx } from '../../activity'
import type { SledParams } from './entry'
import { press, spaceUp } from './hudKeys'
import { hudActions, hudView, loadDay, subscribeHud, type BoardRow } from './state'
import { fastestRows, type FastRow } from './api'

function Keys({ k }: { k: string[] }) {
  return (
    <span className="sled-keys">
      {k.map((x) => (
        <kbd key={x}>{x}</kbd>
      ))}
    </span>
  )
}

/** "Fastest today" on the intro card: the board the ride asked for as it started (it comes in the entry fade, as a
 *  rule), with the player's own best; nothing while there is no board. */
function Fastest({ board }: { board: readonly BoardRow[] }) {
  return <FastestList rows={fastestRows(board, kernel.username(), loadDay().best)} />
}

/** The list itself (fastestRows' lines, the player's marked): nothing without lines. Exported for the markup tests. */
export function FastestList({ rows }: { rows: readonly FastRow[] }) {
  if (!rows.length) return null
  return (
    <section className="sled-fast" aria-labelledby="sled-fast-title">
      <h3 id="sled-fast-title">Fastest today</h3>
      <ol>
        {rows.map((r) => (
          <li key={r.you ? '~you' : r.name} className={r.you ? 'you' : undefined}>
            <span>{r.name}</span>
            <span className="sled-time">{r.time}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function SledHud({ ctx }: { ctx: ActivityCtx<SledParams> }) {
  const v = useSyncExternalStore(subscribeHud, hudView, hudView)
  const touch = input.touch
  return (
    <>
      <style>{HUD_CSS}</style>
      {v.card === 'intro' && (
        <HudSlot name="panel-right">
          <div className="sled-card lg lg-thick lg-sheen lg-lens lg-panel" role="note" aria-labelledby="sled-intro-title">
            <h2 id="sled-intro-title" className="display">
              The hill
            </h2>
            <p>Get down to the warm house at the bottom. Touch anything on the way and you start again from the top.</p>
            {touch ? (
              <ul className="sled-rows">
                <li>Tap the action button to push off</li>
                <li>Hold the left or right side to steer</li>
                <li>Hold both sides to brake</li>
              </ul>
            ) : (
              <ul className="sled-rows">
                <li>
                  <Keys k={['W']} /> Push off
                </li>
                <li>
                  <Keys k={['A', 'D']} /> Steer
                </li>
                <li>
                  <Keys k={['S']} /> Brake
                </li>
                <li>
                  <Keys k={['Esc']} /> Leave
                </li>
              </ul>
            )}
            <Fastest board={v.board} />
            {/* on touch the capsule's × is the way out, and the card must stay clear of the action button */}
            {!touch && (
              <div className="sled-actions">
                <button type="button" className="btn" onClick={() => hudActions.leave()} onKeyUp={spaceUp} onKeyDown={press(ctx, () => hudActions.leave())}>
                  Leave
                </button>
              </div>
            )}
          </div>
        </HudSlot>
      )}
      {v.card === 'easier' && (
        <HudSlot name="panel-right">
          <div className="sled-card lg lg-thick lg-sheen lg-lens lg-panel" role="dialog" aria-labelledby="sled-offer-title">
            <h2 id="sled-offer-title" className="display">
              Try an easier run?
            </h2>
            <p>Slower and more forgiving, with a golden trail to follow. The door still opens at the bottom.</p>
            <div className="sled-actions">
              <button type="button" className="btn primary" onClick={() => hudActions.choose('easier', true)} onKeyUp={spaceUp} onKeyDown={press(ctx, () => hudActions.choose('easier', true))}>
                Try the easier run
              </button>
              <button type="button" className="btn" onClick={() => hudActions.choose('easier', false)} onKeyUp={spaceUp} onKeyDown={press(ctx, () => hudActions.choose('easier', false))}>
                Keep it as it is
              </button>
            </div>
          </div>
        </HudSlot>
      )}
      {v.card === 'guide' && (
        <HudSlot name="panel-right">
          <div className="sled-card lg lg-thick lg-sheen lg-lens lg-panel" role="dialog" aria-labelledby="sled-offer-title">
            <h2 id="sled-offer-title" className="display">
              Want a guide down?
            </h2>
            <p>The sled steers itself to the bottom. You can still steer whenever you like.</p>
            <div className="sled-actions">
              <button type="button" className="btn primary" onClick={() => hudActions.choose('guide', true)} onKeyUp={spaceUp} onKeyDown={press(ctx, () => hudActions.choose('guide', true))}>
                Guide me down
              </button>
              <button type="button" className="btn" onClick={() => hudActions.choose('guide', false)} onKeyUp={spaceUp} onKeyDown={press(ctx, () => hudActions.choose('guide', false))}>
                Keep trying
              </button>
            </div>
          </div>
        </HudSlot>
      )}
      {v.card === null && v.assist > 0 && v.ready && (
        <HudSlot name="card">
          <div className="sled-chipcard lg lg-thick lg-sheen lg-lens lg-capsule">
            <span>{v.assist === 2 ? 'The guide steers for you' : 'The easier run is on'}</span>
            <button type="button" className="btn" onClick={() => hudActions.setAssist(0)} onKeyUp={spaceUp} onKeyDown={press(ctx, () => hudActions.setAssist(0))}>
              Back to the full run
            </button>
          </div>
        </HudSlot>
      )}
      {v.card === null && v.assist === 0 && v.unlocked > 0 && v.ready && (
        <HudSlot name="card">
          <div className="sled-chipcard lg lg-thick lg-sheen lg-lens lg-capsule">
            <button type="button" className="btn" onClick={() => hudActions.setAssist(v.unlocked)} onKeyUp={spaceUp} onKeyDown={press(ctx, () => hudActions.setAssist(v.unlocked))}>
              {v.unlocked === 2 ? 'Guide me down' : 'Try the easier run'}
            </button>
          </div>
        </HudSlot>
      )}
      {v.skip && touch && (
        <HudSlot name="dock">
          <button type="button" className="btn sled-skip lg lg-thick lg-sheen lg-lens lg-capsule" onClick={() => hudActions.skip()} onKeyUp={spaceUp} onKeyDown={press(ctx, () => hudActions.skip())}>
            Skip
          </button>
        </HudSlot>
      )}
      {v.caption && (
        <HudSlot name="layer">
          <p className="cinematic-caption display sled-caption" key={v.caption}>
            {v.caption}
          </p>
        </HudSlot>
      )}
      <p className="sr-only" aria-live="polite">
        {v.caption ?? v.say ?? ''}
      </p>
    </>
  )
}

/** The HUD's styles (exported for the tests of its rules). */
export const HUD_CSS = `
.sled-card { padding: 18px 20px 16px; pointer-events: auto; }
.sled-card h2 { margin: 0 0 6px; font-size: 22px; line-height: 1.2; }
.sled-card p { margin: 0 0 10px; color: var(--text-2); font-size: 14px; line-height: 1.45; }
.sled-rows { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 6px; font-size: 14px; }
.sled-rows li { display: flex; align-items: center; gap: 10px; }
.sled-keys { display: inline-flex; gap: 4px; min-width: 56px; }
.sled-keys kbd { min-width: 24px; height: 24px; border-radius: 7px; font-size: 12px; }
.sled-actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
.sled-fast { margin: 0 0 12px; }
.sled-fast h3 { margin: 0 0 6px; font-size: 13px; font-weight: 600; color: var(--text-2); }
.sled-fast ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: 14px; }
.sled-fast li { display: flex; justify-content: space-between; gap: 16px; }
.sled-fast li span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sled-fast .sled-time { font-variant-numeric: tabular-nums; }
.sled-fast li.you { color: var(--accent-strong); font-weight: 600; }
/* the list is optional: where the whole card can't fit (a phone on its side) it gives way, never pushing the card off
   the screen (the card alone is about 300 px tall below a 60 px inset, the list 106 px more) */
@media (max-height: 500px) { .sled-fast { display: none; } }
.sled-chipcard { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 6px 6px 6px 14px; width: max-content; margin: 0 auto; pointer-events: auto; font-size: 14px; }
.sled-chipcard:not(:has(span)) { padding-left: 6px; }
.sled-skip { pointer-events: auto; padding: 0 20px; height: 44px; }
.sled-caption { bottom: auto; top: 22%; }
`
