/**
 * Skyview's feature Hud (FEATURES.md §2.14): the eyepiece of the spyglass and of the great telescope (skyview.md §7).
 * It sits under the touch layer, the HUD and the activity shell, so the menu button, the touch zoom buttons, the bar
 * and the labels all stay on top of it, and it stays mounted after the activity so its iris can open back out.
 */
import { useSyncExternalStore } from 'react'
import { eyepiece, onSky, setFlushEl } from './skyState'
import './skyview.css'

const eyeVersion = () => eyepiece.version

export default function SkyviewHud() {
  useSyncExternalStore(onSky, eyeVersion, eyeVersion)
  if (eyepiece.mode === 'none') return null
  return (
    <div className={`sv-eyepiece${eyepiece.closing ? ' is-closing' : ''}`} data-mode={eyepiece.mode} aria-hidden>
      {eyepiece.mode === 'lookout' && <div className="sv-flush" ref={setFlushEl} />}
      {eyepiece.mode === 'lookout' && <div className="sv-reticle" />}
    </div>
  )
}
