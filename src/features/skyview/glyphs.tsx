/** The lookout's touch zoom buttons (skyview.md §7): + and −, drawn in the shared 24-unit glyph frame. */
import { Glyph, type IconProps } from '../../activity'

export function ZoomInGlyph(p: IconProps) {
  return (
    <Glyph {...p}>
      <path d="M12 5v14M5 12h14" />
    </Glyph>
  )
}

export function ZoomOutGlyph(p: IconProps) {
  return (
    <Glyph {...p}>
      <path d="M5 12h14" />
    </Glyph>
  )
}
