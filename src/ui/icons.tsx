/**
 * Line glyphs in the spirit of SF Symbols: a 20px grid, 1.5px strokes, round caps. They take the text colour,
 * so they follow hover and highlight states for free.
 */
type IconProps = { size?: number; className?: string }

function Glyph({ size = 18, className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  )
}

export const MenuGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M4 6.5h12M4 10h12M4 13.5h12" />
  </Glyph>
)

export const MapGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M2.75 5.25 7.25 3.5l5.5 2 4.5-1.75v11l-4.5 1.75-5.5-2-4.5 1.75z" />
    <path d="M7.25 3.5v11M12.75 5.5v11" />
  </Glyph>
)

export const TrophyGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M6.25 3.25h7.5v4.5a3.75 3.75 0 0 1-7.5 0z" />
    <path d="M6.25 4.75H4.5a2.25 2.25 0 0 0 2.4 2.95M13.75 4.75h1.75a2.25 2.25 0 0 1-2.4 2.95" />
    <path d="M10 11.5v3M7 16.75h6M8 14.5h4" />
  </Glyph>
)

export const HelpGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <circle cx="10" cy="10" r="7.25" />
    <path d="M7.9 7.9a2.15 2.15 0 1 1 3.05 1.95c-.55.25-.95.7-.95 1.3v.35" />
    <circle cx="10" cy="13.9" r=".35" fill="currentColor" />
  </Glyph>
)

export const DocGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M5.25 2.75h6.25l3.25 3.25v11.25h-9.5z" />
    <path d="M11.5 2.75V6h3.25M7.75 9.75h4.5M7.75 12.25h4.5M7.75 14.75h2.75" />
  </Glyph>
)

export const ExternalGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M7 13 13.25 6.75M8.25 6.75h5v5" />
  </Glyph>
)

export const SignOutGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M8.75 3.5H5.5a1.25 1.25 0 0 0-1.25 1.25v10.5a1.25 1.25 0 0 0 1.25 1.25h3.25" />
    <path d="M9 10h7.75M13.75 7l3 3-3 3" />
  </Glyph>
)

export const SpeakerGlyph = ({ muted, ...p }: IconProps & { muted?: boolean }) => (
  <Glyph {...p}>
    <path d="M3.5 7.75h2.75L10 4.5v11l-3.75-3.25H3.5z" />
    {muted ? <path d="m13 8 4 4M17 8l-4 4" /> : <path d="M13 7.5a3.5 3.5 0 0 1 0 5M15.25 5.5a6.5 6.5 0 0 1 0 9" />}
  </Glyph>
)

export const CloseGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="m5.75 5.75 8.5 8.5M14.25 5.75l-8.5 8.5" />
  </Glyph>
)

export const CheckGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="m4.75 10.5 3.25 3.25 7.25-7.5" />
  </Glyph>
)

export const PinGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M10 17.25s5.25-4.9 5.25-8.75a5.25 5.25 0 0 0-10.5 0c0 3.85 5.25 8.75 5.25 8.75z" />
    <circle cx="10" cy="8.5" r="1.9" />
  </Glyph>
)

export const PrintGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M6 7.25V3.25h8v4M6 14H3.75V8.25h12.5V14H14M6 11.5h8v5.25H6z" />
  </Glyph>
)
