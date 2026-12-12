/**
 * The geyser activity's HUD (springs.md §7): the gentle "Land" button in the dock (E on a keyboard; the capsule's × is
 * the exit that never waits), and the column's mist over the screen's edges while you ride through the spray. The mist's
 * strength is a CSS variable the camera writes each frame, never React state.
 */
import { useSyncExternalStore, type KeyboardEvent } from 'react'
import { HudSlot, touchLayerOn } from '../../activity'
import { useGame } from '../../lib/store'
import { asks, hudView, subscribeHud } from './live'

let sprayEl: HTMLDivElement | null = null
let sprayAt = -1

/** The mist's opacity, 0..0.55 (written only when it changes by a visible amount). */
export function writeSpray(v: number) {
  const q = v < 0.005 ? 0 : Math.round(v * 200) / 200
  if (q === sprayAt || !sprayEl) return
  sprayAt = q
  sprayEl.style.setProperty('--spray', String(q))
}

const bindSpray = (el: HTMLDivElement | null) => {
  sprayEl = el
  sprayAt = -1
}

/** Space belongs to the activity (it folds the parasol): it never clicks a focused button. */
const spaceUp = (e: KeyboardEvent<HTMLButtonElement>) => {
  if (e.key === ' ') e.preventDefault()
}

export default function GeyserHud() {
  const v = useSyncExternalStore(subscribeHud, hudView, hudView)
  const locked = useGame((s) => s.locked)
  const touch = touchLayerOn()
  return (
    <>
      <style>{CSS}</style>
      <HudSlot name="layer">
        <div className="springs-spray" ref={bindSpray} aria-hidden />
      </HudSlot>
      {v.land && (
        <HudSlot name="dock">
          <div className="springs-dock">
            <button
              type="button"
              className="btn springs-land lg lg-thick lg-sheen lg-lens lg-capsule"
              aria-label="Land"
              tabIndex={locked ? -1 : 0}
              onClick={() => (asks.land = true)}
              onKeyUp={spaceUp}
            >
              <span>Land</span>
              {!touch && <kbd>E</kbd>}
            </button>
          </div>
        </HudSlot>
      )}
    </>
  )
}

// the dock is a full-width bottom sheet on touch and in narrow windows: the button stays centred, off the edge
const CSS = `
.springs-spray { position: absolute; inset: 0; opacity: var(--spray, 0);
  background:
    linear-gradient(to bottom, rgb(255 255 255 / 0.95), rgb(255 255 255 / 0) 34%),
    radial-gradient(ellipse 72% 66% at 50% 52%, rgb(255 255 255 / 0) 55%, rgb(250 252 255 / 0.92) 100%); }
.springs-dock { display: flex; justify-content: center; pointer-events: none; }
@media (pointer: coarse), (max-width: 899px) { .springs-dock { padding: 0 16px 16px; } }
.springs-land { pointer-events: auto; height: 44px; padding: 0 14px 0 20px; display: inline-flex; align-items: center; gap: 10px; }
.springs-land:not(:has(kbd)) { padding: 0 22px; }
.springs-land kbd { font: inherit; font-size: 12px; line-height: 1; padding: 4px 7px; border-radius: 6px; background: rgb(255 255 255 / 0.5); box-shadow: inset 0 0 0 1px rgb(30 34 50 / 0.12); }
`
