import { useVeil } from '../../activity/transitions'

/** Whether a #rgb or #rrggbb colour is dark (the caption then turns light). Anything else counts as dark. */
function dark(color: string): boolean {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())
  if (!m) return true
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.5
}

/**
 * The transitions' full-screen colour fade: above the canvas, below the HUD, with an optional caption in the
 * cinematic style. Never takes pointer events.
 */
export function Veil() {
  const { on, color, caption, ms } = useVeil()
  return (
    <div className="act-veil" aria-hidden={!caption} data-on={on ? '' : undefined} style={{ background: color, transitionDuration: `${ms}ms` }}>
      {caption && on && (
        <p className={`cinematic-caption display act-veil-caption${dark(color) ? ' on-dark' : ''}`} key={caption}>
          {caption}
        </p>
      )}
    </div>
  )
}
