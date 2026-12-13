/**
 * Line glyphs in the style of the owner's site (lucide): a 24px grid, 1.75 strokes, round caps and joins. They take
 * the text colour, so they follow hover and highlight states for free. Features draw their own with `Glyph`
 * (FEATURES.md §2.15); the shared set below covers the activities' capsules, chips and buttons.
 */
export type IconProps = {
  size?: number
  className?: string
  /** Heavier for the smallest marks, like a semibold symbol. */
  strokeWidth?: number
}

/** The frame every glyph draws in: 24 × 24 units at `size` px, strokes in the text colour. Children are SVG shapes. */
export function Glyph({ size = 18, className, strokeWidth = 1.75, children }: IconProps & { children: React.ReactNode }) {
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

// ---- the shared set (FEATURES.md §2.15) ---------------------------------------------------------------------------

export const PauseGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <rect x="6" y="5" width="4" height="14" rx="1" />
    <rect x="14" y="5" width="4" height="14" rx="1" />
  </Glyph>
)

export const PlayGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M7 4.5v15l12-7.5z" />
  </Glyph>
)

export const CameraGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M4 7.5h3L8.5 5h7L17 7.5h3A1.5 1.5 0 0 1 21.5 9v9a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5z" />
    <circle cx="12" cy="13" r="3.5" />
  </Glyph>
)

export const EyeGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="3" />
  </Glyph>
)

/** Skip ahead: a play mark against a bar. */
export const SkipGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M5 5v14l10-7z" />
    <path d="M19 5v14" />
  </Glyph>
)

export const TrainGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <rect x="5" y="3" width="14" height="15" rx="3" />
    <path d="M5 10h14M12 3v7" />
    <path d="M8.5 14h.01M15.5 14h.01" strokeWidth={2.5} />
    <path d="m8 18-2 3M16 18l2 3" />
  </Glyph>
)

export const TicketGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M3 8.5v-2A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v2a3.5 3.5 0 0 0 0 7v2a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-2a3.5 3.5 0 0 0 0-7z" />
    <path d="M14 5v2M14 11v2M14 17v2" />
  </Glyph>
)

export const FishGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M6 12c2-3.5 5-5.5 8-5.5 3.2 0 5.7 2.3 7 5.5-1.3 3.2-3.8 5.5-7 5.5-3 0-6-2-8-5.5z" />
    <path d="M6 12 2.5 8.5v7z" />
    <path d="M16.5 10.5h.01" strokeWidth={2.5} />
  </Glyph>
)

/** A sled from the side: seat, struts and a runner curling up at the front. */
export const SledGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M5 11.5h12" />
    <path d="M7.5 11.5V16M14.5 11.5V16" />
    <path d="M3 16h14.5a3.5 3.5 0 0 0 3.5-3.5" />
  </Glyph>
)

/** A pair of skis, tips up. */
export const SkiGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M3 15 14 4q2-2 3.5-.5" />
    <path d="M7 19 18 8q2-2 3.5-.5" />
    <path d="m7 9.5 2.5 2.5M11 13.5l2.5 2.5" />
  </Glyph>
)

/** A chairlift chair on its cable. */
export const LiftGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M2 6 22 3" />
    <path d="M12 4.5V10" />
    <path d="M7.5 10h9M8.5 10v6h8.5v2.5" />
  </Glyph>
)

export const TelescopeGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="m3.5 10.5 12-5.5 1.7 3.8-12 5.5z" />
    <path d="m15.5 5 2.5-1.1 1.7 3.8-2.5 1.1" />
    <path d="M10.5 12 7 21M10.5 12l3.5 9" />
  </Glyph>
)

/** A hand-held telescope: three sections, widening to the lens. */
export const SpyglassGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="m3 15 4-1.6 1 2.5-4 1.6z" />
    <path d="m7.6 12.6 5-2 1.4 3.5-5 2z" />
    <path d="m13.2 9.4 6.2-2.5 1.8 4.6-6.2 2.5z" />
  </Glyph>
)

export const BookGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5z" />
    <path d="M12 6.5v13" />
  </Glyph>
)

/** A quill. */
export const FeatherGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M19.5 4.5C14 5 9.5 9 8 15c6-1.5 10-6 11.5-10.5z" />
    <path d="M4 20 13 11" />
  </Glyph>
)

export const UndoGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </Glyph>
)

export const RedoGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
  </Glyph>
)

export const RotateGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M20 12a8 8 0 1 1-2.3-5.6" />
    <path d="M20 4v4.5h-4.5" />
  </Glyph>
)

export const EraserGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="m7 20.5-3.4-3.4a2 2 0 0 1 0-2.8L13.8 4.1a2 2 0 0 1 2.8 0l3.3 3.3a2 2 0 0 1 0 2.8L10 20.5z" />
    <path d="M7 20.5h13.5M9 11l5.5 5.5" />
  </Glyph>
)

const HEART = 'M12 20s-7.5-4.6-9-9.2C1.9 7.4 4 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.2 0 5.3 2.9 4.2 6.3C19.5 15.4 12 20 12 20z'
export const HeartGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d={HEART} />
  </Glyph>
)

/** The heart filled in (given, liked). */
export const HeartFilledGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d={HEART} fill="currentColor" />
  </Glyph>
)

export const FlagGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M5 21V4" />
    <path d="M5 4.5c2.5-1.5 5-1.5 7 0s4.5 1.5 7 0v9c-2.5 1.5-5 1.5-7 0s-4.5-1.5-7 0" />
  </Glyph>
)

export const DiceGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
    <g fill="currentColor" stroke="none">
      <circle cx="8.5" cy="8.5" r="1.2" />
      <circle cx="15.5" cy="8.5" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="8.5" cy="15.5" r="1.2" />
      <circle cx="15.5" cy="15.5" r="1.2" />
    </g>
  </Glyph>
)

export const SearchGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20.5 20.5-4.8-4.8" />
  </Glyph>
)

/** A pin standing on the ground (a place on the map; `PinGlyph` is the bare pin). */
export const MapPinGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M12 18s5.5-4.9 5.5-9a5.5 5.5 0 0 0-11 0c0 4.1 5.5 9 5.5 9z" />
    <circle cx="12" cy="9" r="2" />
    <path d="M7.5 17.5C4.8 18 3 18.7 3 19.5c0 1.1 4 2 9 2s9-.9 9-2c0-.8-1.8-1.5-4.5-2" />
  </Glyph>
)

export const SparklesGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M12 3.5c.6 3.7 2.8 5.9 6.5 6.5-3.7.6-5.9 2.8-6.5 6.5-.6-3.7-2.8-5.9-6.5-6.5 3.7-.6 5.9-2.8 6.5-6.5z" />
    <path d="M19 16v4M17 18h4M5 3.5v3M3.5 5h3" />
  </Glyph>
)

/** A candy cane. */
export const CandyGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M9 21V8.5a4 4 0 0 1 8 0V10" />
    <path d="m9 17.5 2.5-1.5M9 13l2.5-1.5M12 5.5l1.5 2.5M15.5 6l-1 2.5" />
  </Glyph>
)

export const HouseGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M3.5 10.5 12 3.5l8.5 7" />
    <path d="M5.5 9v11h13V9" />
    <path d="M10 20v-5.5h4V20" />
  </Glyph>
)

export const ArrowUpGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M12 19.5v-15M5.5 11 12 4.5l6.5 6.5" />
  </Glyph>
)

export const ArrowDownGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M12 4.5v15M5.5 13l6.5 6.5 6.5-6.5" />
  </Glyph>
)

/** An open hand (grab, wave). */
export const HandGlyph = (p: IconProps) => (
  <Glyph {...p}>
    <path d="M8 11.5V6a1.5 1.5 0 0 1 3 0v5" />
    <path d="M11 10V4.5a1.5 1.5 0 0 1 3 0V10" />
    <path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v4.5" />
    <path d="M17 10.5V9a1.5 1.5 0 0 1 3 0v6a6.5 6.5 0 0 1-6.5 6.5h-1.6a6.5 6.5 0 0 1-4.6-1.9L4 16.3a1.6 1.6 0 0 1 2.3-2.3L8 15.5v-4" />
  </Glyph>
)

/** Google's standard G, unchanged (Sign in with Google branding guidelines). */
export function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}
