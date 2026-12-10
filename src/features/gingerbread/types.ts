/**
 * The gingerbread backend's shapes (gingerbread.md §9.4), shared by api.ts, lane.ts, the lane and the gallery.
 * Types only.
 */
import type { HouseBody } from './format'

export type GbSort = 'new' | 'loved' | 'hearted'
/** Why a house stands on a plot. 'visitor' is the house "Show on the lane" put there for you. */
export type GbReason = 'yours' | 'loved' | 'new' | 'spotlight' | 'demo' | 'visitor'
export type GbReportReason = 'name' | 'design' | 'other'

export interface GbRow {
  /** The baker's user id, or `sample:<n>` for a bakery sample. */
  owner: string
  /** The baker's username; '' for a sample outside the demo. */
  username: string
  name: string
  hearts: number
  rev: number
  /** ISO time of the first bake (never changes on a re-bake). */
  created_at: string
  body: HouseBody
  mine: boolean
  hearted: boolean
  hidden: boolean
  /**
   * A bakery sample (demo.ts). Outside the demo (`kernel.demo` false) it reads "A bakery sample", shows no hearts,
   * and takes no hearts or reports.
   */
  demo?: boolean
}
export interface GbLaneRow extends GbRow {
  reason: GbReason
}
export interface GbPage {
  rows: GbRow[]
  total: number
}
export interface GbSaved {
  rev: number
  created_at: string
  hidden: boolean
}
export interface GbGalleryQuery {
  sort: GbSort
  query?: string
  limit?: number
  offset?: number
}

/**
 * Both backends (api.ts): `localGingerbread(kernel)` in this browser's storage, `supabaseGingerbread(kernel)` on the
 * edition's RPCs. Every method rejects with `Error(code)`: NOT_SIGNED_IN, NO_PROFILE, NOT_RELEASED (writes before
 * Day 1), RATE_LIMITED, BAD_NAME, NAME_NOT_ALLOWED, BAD_HOUSE, BAD_REPORT, OWN_HOUSE, NOT_FOUND, or a network error's
 * message.
 */
export interface GingerbreadApi {
  /** Your house (hidden or not), or null. */
  mine(): Promise<GbRow | null>
  /** The lane's raw picks (at most 11: 4 most loved, 3 newest, 4 hourly spotlights), no hidden houses, no samples. */
  lane(): Promise<GbLaneRow[]>
  gallery(q: GbGalleryQuery): Promise<GbPage>
  get(owner: string): Promise<GbRow | null>
  save(name: string, house: HouseBody): Promise<GbSaved>
  remove(): Promise<void>
  /**
   * Gives or takes back your heart; resolves with the house's new count (0 for a hidden or missing house, which a
   * take-back never fails on).
   */
  heart(owner: string, on: boolean): Promise<number>
  report(owner: string, reason: GbReportReason): Promise<void>
  /** The bakery samples baked by now (their dates follow `?asof`), with hearts only in the demo. */
  samples(): Promise<GbRow[]>
  /** Hears changes this backend sees without the network (local: another tab's bake). Returns the unsubscribe. */
  subscribe(cb: () => void): () => void
}
