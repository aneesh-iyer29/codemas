/**
 * The springs activities' gentle exit in the dock (springs.md §7.1): "Land" while you fly, "Get out" while you soak.
 * On a keyboard it shows its E key cap and can't be tabbed to while the mouse is captured (the HUD is inert then);
 * on touch it's a plain 44 px capsule. Space belongs to the activity, so it never clicks it.
 */
import type { KeyboardEvent } from 'react'
import { HudSlot, touchLayerOn } from '../../activity'
import { useGame } from '../../lib/store'

const spaceUp = (e: KeyboardEvent<HTMLButtonElement>) => {
  if (e.key === ' ') e.preventDefault()
}

export default function DockButton({ label, onPress }: { label: string; onPress: () => void }) {
  const locked = useGame((s) => s.locked)
  const touch = touchLayerOn()
  return (
    <HudSlot name="dock">
      <style>{CSS}</style>
      <div className="springs-dock">
        <button
          type="button"
          className="btn springs-dock-btn lg lg-thick lg-sheen lg-lens lg-capsule"
          aria-label={label}
          tabIndex={locked ? -1 : 0}
          onClick={onPress}
          onKeyUp={spaceUp}
        >
          <span>{label}</span>
          {!touch && <kbd>E</kbd>}
        </button>
      </div>
    </HudSlot>
  )
}

// the dock is a full-width bottom sheet on touch and in narrow windows: the button stays centred, off the edge
const CSS = `
.springs-dock { display: flex; justify-content: center; pointer-events: none; }
@media (pointer: coarse), (max-width: 899px) { .springs-dock { padding: 0 16px 16px; } }
.springs-dock-btn { pointer-events: auto; height: 44px; padding: 0 14px 0 20px; display: inline-flex; align-items: center; gap: 10px; }
.springs-dock-btn:not(:has(kbd)) { padding: 0 22px; }
.springs-dock-btn kbd { font: inherit; font-size: 12px; line-height: 1; padding: 4px 7px; border-radius: 6px; background: rgb(255 255 255 / 0.5); box-shadow: inset 0 0 0 1px rgb(30 34 50 / 0.12); }
`
