/**
 * Dev-only URL switches for reviewing the world (always off in production builds):
 *   ?focus=7            render only sector 7 and its POI; also `center`, `frontier`, `6` (spawn town and its
 *                       sector). Comma-separate several: ?focus=7,8,frontier
 *   ?shot=1             no UI, no loader, no ground collider: a bare world for headless screenshots
 *                       (scripts/shoot.mjs drives it)
 */
const q = import.meta.env.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search) : null

export const FOCUS: string[] | null =
  q
    ?.get('focus')
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean) ?? null

export const SHOT = !!q?.has('shot')

/** Whether a part of the world is rendered under the current ?focus (always true without it). */
export const shows = (part: string | number) => !FOCUS || FOCUS.includes(String(part))
