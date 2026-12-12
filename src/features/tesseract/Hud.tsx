/**
 * The pocket's controls card (tesseract-notes §11): a small glass card in the HUD's 'card' slot for the first moments
 * of a visit. It leaves after 14 s, or sooner once the float calls `dismissFloatHud()` (state.ts). On touch it
 * names the stick, the two buttons and the tap instead of keys. Escape and the capsule's × are the framework's.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { HudSlot, input, touchLayerOn } from '../../activity'
import type { ActivityCtx } from '../../activity'
import type { FloatParams } from './entry'
import { dismissFloatHud, floatHudDismissed, onFloatHud } from './state'
import './tesseract.css'

const SHOW_MS = 14000
const LEAVE_MS = 400

function Keys({ k }: { k: string[] }) {
  return (
    <span className="tess-keys">
      {k.map((x) => (
        <kbd key={x}>{x}</kbd>
      ))}
    </span>
  )
}

export function FloatHud(_p: { ctx: ActivityCtx<FloatParams> }) {
  const told = useSyncExternalStore(onFloatHud, floatHudDismissed)
  const [timeUp, setTimeUp] = useState(false)
  const [gone, setGone] = useState(false)
  const leaving = told || timeUp
  useEffect(() => {
    dismissFloatHud(false)
    const t = window.setTimeout(() => setTimeUp(true), SHOW_MS)
    return () => window.clearTimeout(t)
  }, [])
  useEffect(() => {
    if (!leaving) return
    const t = window.setTimeout(() => setGone(true), LEAVE_MS)
    return () => window.clearTimeout(t)
  }, [leaving])
  if (gone) return null
  return (
    <HudSlot name="card">
      <section className="tess-card lg lg-thick lg-sheen lg-lens lg-panel" role="note" aria-label="How to float" data-leaving={leaving ? '' : undefined}>
        {touchLayerOn() || input.touch ? (
          <ul className="tess-rows">
            <li>Drag to look. Push the stick to float.</li>
            <li>Hold the up or down button to rise or sink.</li>
            <li>Tap a book to push it.</li>
            <li className="tess-note">The thread leads back to the door.</li>
          </ul>
        ) : (
          <ul className="tess-rows">
            <li>
              <Keys k={['W', 'A', 'S', 'D']} /> Float
            </li>
            <li>
              <Keys k={['Space']} /> Rise <Keys k={['Shift']} /> Sink
            </li>
            <li>
              <Keys k={['E']} /> Push a book <Keys k={['Esc']} /> Step out
            </li>
            <li className="tess-note">The thread leads back to the door.</li>
          </ul>
        )}
      </section>
    </HudSlot>
  )
}
