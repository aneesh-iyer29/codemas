// World layout. The tree sits at the origin; the map is a clock face seen from above with 12 o'clock at -Z.
// Spawn is at 6 o'clock (+Z), looking north at the tree.

export const TREE = {
  height: 58,
  baseRadius: 18,
  skirtBottom: 10, // height of the lowest branches: an open, walk-in hollow for the presents
  trunkRadius: 2.6,
}

// Scale: the tree clearing is about a sixth of the play area's diameter.
export const CLEARING_RADIUS = 90 // the open snow around the tree
export const POI_RING = 330 // distance from the tree to each point of interest
export const PLAY_RADIUS = 560 // walkable land ends here, hills rise beyond
export const DISCOVER_RADIUS = 48

/** [x, z] for a clock hour at a given distance from the tree. */
export function clockPos(hour: number, r = POI_RING): [number, number] {
  const a = (hour / 12) * Math.PI * 2
  return [Math.sin(a) * r, -Math.cos(a) * r]
}

/** Yaw (rotation about Y) that turns an object's local +Z toward the tree from a clock position. */
export function faceTreeYaw(hour: number): number {
  const [x, z] = clockPos(hour)
  return Math.atan2(-x, -z)
}

export const SPAWN = (() => {
  const [x, z] = clockPos(6, POI_RING + 6)
  return { x, z, yaw: 0 }
})()

export type Poi = {
  id: string
  hour: number
  name: string
  blurb: string
  built: boolean
}

// 11 points of interest at every clock hour except 6 (spawn). Names stay "???" on a player's map until
// they walk into one. Each has named hiding places for a day's locked gift (see src/world/pois).
export const POIS: Poi[] = [
  { id: 'lake', hour: 1, name: 'Frozen Lake', blurb: 'A skating rink, an ice-fishing camp and a warming hut.', built: true },
  { id: 'mill', hour: 2, name: 'Elsewhere', blurb: 'A warm house at the foot of a long sled hill.', built: true },
  { id: 'ski', hour: 3, name: 'Ski Lodge', blurb: 'A chairlift that stopped for the season, and a lodge.', built: true },
  { id: 'library', hour: 4, name: 'Cozy Library', blurb: 'Warm windows, tall shelves and an armchair by the fire.', built: true },
  { id: 'station', hour: 5, name: 'Codemas Central', blurb: 'A grand station where the trains round the valley begin.', built: true },
  { id: 'springs', hour: 7, name: 'Hot Springs', blurb: 'Steaming pools under a small waterfall.', built: true },
  { id: 'lighthouse', hour: 8, name: 'Lighthouse', blurb: 'A striped lighthouse on a frozen cliff.', built: true },
  { id: 'observatory', hour: 9, name: 'Observatory', blurb: 'A domed telescope pointed at the winter sky.', built: true },
  { id: 'bakery', hour: 10, name: 'Gingerbread Bakery', blurb: 'A bakery that might be made of what it sells.', built: true },
  { id: 'castle', hour: 11, name: 'Ice Castle', blurb: 'Glassy towers, a throne and a frozen fountain.', built: true },
  { id: 'rushmore', hour: 12, name: 'Mount Rushmore', blurb: 'Four familiar faces, carved in snowy granite.', built: true },
]

export const poiById = (id: string | null | undefined) => POIS.find((p) => p.id === id)

/**
 * Extra places that discover a site besides its marker (FEATURES.md §2.10): walking into Codemas Central's waiting room
 * (clock 5, r 252) reveals the station. `r` is the discovery radius.
 */
export const DISCOVERY_EXTRA: readonly { poi: string; x: number; z: number; r: number }[] = [
  (() => {
    const [x, z] = clockPos(5, 252)
    return { poi: 'station', x, z, r: 34 }
  })(),
]

/**
 * What there is to do at a site, one line each, and the feature that runs it (features/flags.ts `poiActivityLine`
 * shows a line only while that feature is on). The library's secret door is never listed.
 */
export const POI_ACTIVITY: Readonly<Record<string, { line: string; feature: string }>> = {
  lake: { line: 'Ice fishing on the lake', feature: 'lake' },
  mill: { line: 'Sled run to the house', feature: 'sled' },
  ski: { line: 'Chairlift and three ski runs', feature: 'ski' },
  station: { line: 'Trains to every site', feature: 'train' },
  springs: { line: 'Geyser rides and hot pools', feature: 'springs' },
  lighthouse: { line: 'A spyglass at the top', feature: 'skyview' },
  observatory: { line: 'Stargazing on the blankets', feature: 'skyview' },
  bakery: { line: 'Build a gingerbread house', feature: 'gingerbread' },
  castle: { line: 'Snow pillars to climb', feature: 'castle' },
}

// ---------------------------------------------------------------------------------------------------------
// Days. Questions release at noon US Eastern (EST = UTC-5 in December), Dec 14 to Dec 25.
// ---------------------------------------------------------------------------------------------------------
export const DAY_COUNT = 12
/**
 * Whole days the schedule moves by in a rehearsal build: the beta runs it 8 days early (VITE_SCHEDULE_SHIFT_DAYS=-8)
 * against the beta's puzzles, whose questions.release_at moved by the same amount. Unset, so 0, in production.
 */
export const SCHEDULE_SHIFT_DAYS = Math.max(-30, Math.min(30, Math.trunc(Number(import.meta.env?.VITE_SCHEDULE_SHIFT_DAYS) || 0)))
/**
 * The edition this build plays. One Supabase project holds two (supabase/migrations/0003_live_edition.sql), each with
 * its own puzzles, progress and leaderboard: the real event in the `live` schema and the beta's rehearsal in `public`.
 * The schedule picks, so a build can't pair the real calendar with the beta's puzzles or the other way round: a
 * shifted build plays the beta, an unshifted one the real event.
 */
export const EDITION: 'live' | 'beta' = SCHEDULE_SHIFT_DAYS === 0 ? 'live' : 'beta'
export const releaseAt = (day: number) => new Date(Date.UTC(2026, 11, 13 + day + SCHEDULE_SHIFT_DAYS, 17, 0, 0))
export const DAYS = Array.from({ length: DAY_COUNT }, (_, i) => i + 1)

export const dayDateLabel = (day: number) =>
  releaseAt(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })

/** The run of days the way copy says it, read from the schedule: 'Dec 14 to 25' (or 'Nov 30 to Dec 11' across a month). */
export const DATES_LABEL = (() => {
  const [m1, d1] = dayDateLabel(1).split(' ')
  const [m2, d2] = dayDateLabel(DAY_COUNT).split(' ')
  return m1 === m2 ? `${m1} ${d1} to ${d2}` : `${m1} ${d1} to ${m2} ${d2}`
})()

/** Latest released day at time `now` (0 before Day 1). */
export function currentDay(now: Date): number {
  let d = 0
  for (const day of DAYS) if (releaseAt(day).getTime() <= now.getTime()) d = day
  return d
}

export function nextRelease(now: Date): { day: number; at: Date } | null {
  for (const day of DAYS) if (releaseAt(day).getTime() > now.getTime()) return { day, at: releaseAt(day) }
  return null
}

export const CHRISTMAS = releaseAt(12) // the star lights up when Day 12 drops

export const REFERENCE_PDF = '/codebusters-reference.pdf'

/**
 * Master switch for seeing other players in the world, back on since 10 Dec 2026. Off, nobody joins the Supabase
 * `world` channel (so no Realtime socket opens), nothing about you is sent, nobody else is drawn and the Menu has no
 * Online row. The leaderboard and the board in the world are separate and stay either way.
 * Flip it only in one deploy with the copy that describes it: the privacy policy's "Other signed-in players" section
 * and the lines that go with it (then update the policy's date), and "with other players" in the about line, the intro
 * and the username hint. The commits "Drop live player sharing from the privacy policy" and "Stop promising other
 * players in the about line, intro and username hint" took them out the first time. Check it with two accounts in two
 * browsers; tests/framework/other-players.test.ts checks the policy.
 */
export const SHOW_OTHER_PLAYERS = true

/**
 * Presence messages a second this edition's channel may use (FEATURES.md §2.9, addendum 15). Supabase Pro allows 500 a
 * second for the whole project as a rolling one-minute average and counts every broadcast once per sender plus once
 * per receiver, so one channel costs about N × Σ(send rates) for N players. Each client slows its own sends to keep its
 * estimate of its channel's total under this number: idle and seated players first, then movers. Both editions share
 * the project but never hear each other's channel, so their shares add up to 350 for the project: the real event gets
 * 300, the beta's few testers 50 (about three players moving at full rate). Unused while SHOW_OTHER_PLAYERS is false.
 */
export const PRESENCE_BUDGET = EDITION === 'live' ? 300 : 50

// Day 1 opens the game: until then the real site keeps everyone inside the spawn plaza (spawnLock.ts).
export const LAUNCH = releaseAt(1)

/** The privacy policy and terms: absolute URLs, the same wherever they're linked. */
export const PRIVACY_URL = 'https://codemas.aneeshiyer.com/privacy'
export const TERMS_URL = 'https://codemas.aneeshiyer.com/terms'
/** What Codemas is, in one line (keep in step with the static intro in index.html). */
export const ABOUT_LINE = `A new Codebusters cipher every day at noon ET, ${DATES_LABEL}, 2026, in a snowy 3D world you explore with other players.`
/** Why Codemas uses Google sign-in, wherever someone can sign in or read about it. */
export const SIGNIN_LINE = 'For players 13 and older. Sign in to save your progress: Google shares your name, email address, profile picture and Google account ID with Codemas. Other players never see them.'
export const SCHOOL_TIP = 'School account blocked? Try a personal Google account.'
/** The demo build only, while there's no Google sign-in. Delete at go-live. */
export const PREVIEW_LINE = 'Until sign-in opens, this demo keeps everything in your browser. Once it opens, you’ll sign in with Google to save your progress, and Google will share your name, email address, profile picture and Google account ID with Codemas.'
