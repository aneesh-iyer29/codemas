/**
 * Line glyphs in the style of the owner's site (lucide): a 24px grid, 1.75 strokes, round caps and joins. They take
 * the text colour, so they follow hover and highlight states for free.
 */
type IconProps = {
  size?: number
  className?: string
  /** Heavier for the smallest marks, like a semibold symbol. */
  strokeWidth?: number
}

function Glyph({ size = 18, className, strokeWidth = 1.75, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  )
}

export const ChevronGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="m6 9 6 6 6-6" />
  </Glyph>
)

export const MapGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M3 6.75 9 4.5l6 2.25 6-2.25v12.75L15 19.5l-6-2.25-6 2.25z" />
    <path d="M9 4.5v12.75M15 6.75V19.5" />
  </Glyph>
)

export const TrophyGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
    <path d="M7 6H4.5v1a3.5 3.5 0 0 0 3.25 3.5M17 6h2.5v1a3.5 3.5 0 0 1-3.25 3.5" />
    <path d="M12 14v3.5M10 17.5h4l1.25 3h-6.5z" />
  </Glyph>
)

export const HelpGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.4 9.4a2.75 2.75 0 0 1 5.35.9c0 1.85-2.75 2.45-2.75 4.2" />
    <path d="M12 17.5h.01" />
  </Glyph>
)

export const DocGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M14 3H7.5A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </Glyph>
)

export const SignOutGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M9 21H5.5A2.5 2.5 0 0 1 3 18.5v-13A2.5 2.5 0 0 1 5.5 3H9" />
    <path d="m16 17 5-5-5-5M21 12H9" />
  </Glyph>
)

export const SpeakerGlyph = ({ muted, ...p }: IconProps & { muted?: boolean }) => (
  <Glyph {...p}>
    <path d="M11 5 6.5 9H3.5v6h3l4.5 4z" />
    {muted ? <path d="m16 9 6 6M22 9l-6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
  </Glyph>
)

export const CloseGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M18 6 6 18M6 6l12 12" />
  </Glyph>
)

export const CheckGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M20 6 9 17l-5-5" />
  </Glyph>
)

export const PinGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M12 21.5s7-6.2 7-11.5a7 7 0 0 0-14 0c0 5.3 7 11.5 7 11.5z" />
    <circle cx="12" cy="10" r="2.5" />
  </Glyph>
)

export const PrintGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M6 9V3.5h12V9" />
    <path d="M6 18H4.5A2.5 2.5 0 0 1 2 15.5v-4A2.5 2.5 0 0 1 4.5 9h15a2.5 2.5 0 0 1 2.5 2.5v4a2.5 2.5 0 0 1-2.5 2.5H18" />
    <path d="M6 14h12v7H6z" />
  </Glyph>
)
