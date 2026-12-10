/**
 * The lake's shared types (fishing.md §9, build-lake.md change 2): the gift pile under the tree and the fishing
 * session's catches. Types only, so the pure modules, the API halves, the sim script and the tests can all import it.
 */

/** One gift in the pile. `slot` is its place under the tree (0..PILE_CAP − 1) and the storage key. */
export type LakeGift = {
  slot: number
  /** The catcher: a uuid (Supabase), `local-<name>` (local mode) or `fake:<name>` (the demo's fake fishers). */
  userId: string
  username: string
  /** The catcher's coat colour, `#rrggbb`: the ribbon. */
  coat: string
  /** paper × 4 + pattern, 0..47 (lakePile.ts PAPERS and PATTERNS). */
  wrap: number
  golden: boolean
  /** Where it was fished: `poi-1`, `long-3`, `tarn-2`… */
  hole: string
  /** Epoch ms. */
  caughtAt: number
}

/** The pile: PILE_CAP entries, index = slot, null = an empty slot. */
export type Pile = (LakeGift | null)[]

/** 0 ok, 1 great (under 0.2 s in the red), 2 perfect (never in the red). */
export type Quality = 0 | 1 | 2

/** What the client sends when a gift leaves the water. */
export type CatchInput = {
  wrap: number
  quality: Quality
  hole: string
  /**
   * Free slots this catch must not fill (they lie within 2 m of an unsolved tree hide): at most 16, each 0..119. A full
   * pile's replace rule ignores them, so the list never picks which gift goes (0008).
   */
  avoid: number[]
}

/** The server's (or the local pile's) answer: the gift as stored, what it replaced at the cap, and the new count. */
export type CatchResult = { gift: LakeGift; replaced: LakeGift | null; count: number }

/** One slot changing: a new gift (`replaced` is the gift that was there), or a slot emptied (`gift` null). */
export type PileChange = { slot: number; gift: LakeGift | null; replaced: LakeGift | null; source: 'me' | 'remote' | 'fake' }

/** What the pile store needs from a backend half (api.ts: `localLake` or `supabaseLake`). */
export interface LakeApi {
  /** Whether this is the edition's shared pile (supabaseLake), not one kept in this browser or in memory. */
  readonly shared: boolean
  /**
   * The signed-in player's key among the gifts' `userId`s, or null: their id, or on the shared pile (where account ids
   * stay on the server) `name:<lowercased username>`. Ask it at the moment of each check.
   */
  ownerKey(): string | null
  /** The whole pile, PILE_CAP long. Rejects on a network error (the store keeps what it had). */
  load(): Promise<Pile>
  /** Puts a caught gift under the tree. Rejects with an uppercase code (BAD_CATCH, RATE_LIMITED, NOT_SIGNED_IN…). */
  catchGift(c: CatchInput): Promise<CatchResult>
  /** Hears every slot that changes after `load`, from this tab and others. Returns the unsubscribe. */
  subscribe(cb: (c: PileChange) => void): () => void
}
