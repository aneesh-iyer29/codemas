/**
 * The sled's own HUD (sled.md §7), beside the framework's capsule, hint and paused sheet: the intro card on the first
 * ready of the day and the easier-run and guide offers (at the side, so the rider and the hill stay in view), the
 * assist capsule, the arrival caption over the scene, the glide's skip button on touch (the hint says Esc elsewhere),
 * and a polite live region that announces the captions. Accent colours only (build-sled.md item 16); red stays in the world.
 */
import { type KeyboardEvent, useSyncExternalStore } from 'react'
import { HudSlot, input } from '../../activity'
import type { ActivityCtx } from '../../activity'
import type { SledParams } from './entry'
import { hudActions, hudView, subscribeHud } from './state'

function Keys({ k }: { k: string[] }) {
  return (
    <span className="sled-keys">
      {k.map((x) => (
        <kbd key={x}>{x}</kbd>
      ))}
    </span>
  )
}

/**
 * Enter and Space press the focused sled button itself. App's key handler would otherwise hand them to the ride, which
 * takes Enter as "yes" to an offer, and the button would never fire.
 */
function press(fn: () => void) {
  return (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat) fn()
  }
}

export function SledHud(_: { ctx: ActivityCtx<SledParams> }) {
  const v = useSyncExternalStore(subscribeHud, hudView, hudView)
  const touch = input.touch
  return (
    <>
      <style>{CSS}</style>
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
            {/* on touch the capsule's × is the way out, and the card must stay clear of the action button */}
            {!touch && (
              <div className="sled-actions">
                <button type="button" className="btn" onClick={() => hudActions.leave()} onKeyDown={press(() => hudActions.leave())}>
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
              <button type="button" className="btn primary" onClick={() => hudActions.choose('easier', true)} onKeyDown={press(() => hudActions.choose('easier', true))}>
                Try the easier run
              </button>
              <button type="button" className="btn" onClick={() => hudActions.choose('easier', false)} onKeyDown={press(() => hudActions.choose('easier', false))}>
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
              <button type="button" className="btn primary" onClick={() => hudActions.choose('guide', true)} onKeyDown={press(() => hudActions.choose('guide', true))}>
                Guide me down
              </button>
              <button type="button" className="btn" onClick={() => hudActions.choose('guide', false)} onKeyDown={press(() => hudActions.choose('guide', false))}>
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
            <button type="button" className="btn" onClick={() => hudActions.setAssist(0)} onKeyDown={press(() => hudActions.setAssist(0))}>
              Back to the full run
            </button>
          </div>
        </HudSlot>
      )}
      {v.card === null && v.assist === 0 && v.unlocked > 0 && v.ready && (
        <HudSlot name="card">
          <div className="sled-chipcard lg lg-thick lg-sheen lg-lens lg-capsule">
            <button type="button" className="btn" onClick={() => hudActions.setAssist(v.unlocked)} onKeyDown={press(() => hudActions.setAssist(v.unlocked))}>
              {v.unlocked === 2 ? 'Guide me down' : 'Try the easier run'}
            </button>
          </div>
        </HudSlot>
      )}
      {v.skip && touch && (
        <HudSlot name="dock">
          <button type="button" className="btn sled-skip lg lg-thick lg-sheen lg-lens lg-capsule" onClick={() => hudActions.skip()} onKeyDown={press(() => hudActions.skip())}>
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

const CSS = `
.sled-card { padding: 18px 20px 16px; pointer-events: auto; }
.sled-card h2 { margin: 0 0 6px; font-size: 22px; line-height: 1.2; }
.sled-card p { margin: 0 0 10px; color: var(--text-2); font-size: 14px; line-height: 1.45; }
.sled-rows { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 6px; font-size: 14px; }
.sled-rows li { display: flex; align-items: center; gap: 10px; }
.sled-keys { display: inline-flex; gap: 4px; min-width: 56px; }
.sled-keys kbd { min-width: 24px; height: 24px; border-radius: 7px; font-size: 12px; }
.sled-actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
.sled-chipcard { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 6px 6px 6px 14px; width: max-content; margin: 0 auto; pointer-events: auto; font-size: 14px; }
.sled-chipcard:not(:has(span)) { padding-left: 6px; }
.sled-skip { pointer-events: auto; padding: 0 20px; height: 44px; }
.sled-caption { bottom: auto; top: 22%; }
`
