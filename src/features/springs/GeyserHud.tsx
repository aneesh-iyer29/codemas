/**
 * The geyser activity's HUD (springs.md §7): the gentle "Land" button in the dock (E on a keyboard; the capsule's × is
 * the exit that never waits), and the column's mist over the screen's edges while you ride through the spray. The mist's
 * strength is a CSS variable the camera writes each frame, never React state.
 */
import { useSyncExternalStore } from 'react'
import { HudSlot } from '../../activity'
import DockButton from './DockButton'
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

const landNow = () => {
  asks.land = true
}

export default function GeyserHud() {
  const v = useSyncExternalStore(subscribeHud, hudView, hudView)
  return (
    <>
      <style>{CSS}</style>
      <HudSlot name="layer">
        <div className="springs-spray" ref={bindSpray} aria-hidden />
      </HudSlot>
      {v.land && <DockButton label="Land" onPress={landNow} />}
    </>
  )
}

const CSS = `
.springs-spray { position: absolute; inset: 0; opacity: var(--spray, 0);
  background:
    linear-gradient(to bottom, rgb(255 255 255 / 0.95), rgb(255 255 255 / 0) 34%),
    radial-gradient(ellipse 72% 66% at 50% 52%, rgb(255 255 255 / 0) 55%, rgb(250 252 255 / 0.92) 100%); }
`
