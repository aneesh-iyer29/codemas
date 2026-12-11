/**
 * The build HUD's words and tiles (gingerbread.md §7 "Build HUD", "Toasts", "Live region"): the tray's tabs and the
 * tiles in each, what a tile is called out loud, the status word in the title capsule, what the live region says
 * after an edit, and the toast a bake ends with. Pure, so the tests read it directly.
 */
import { COST, K, LIMITS, S, isLine, isRoof, isWall, type PieceV1 } from './format'
import type { BakeResult, Op, Status } from './editor'

export type TabId = 'house' | 'icing' | 'openings' | 'candy' | 'yard'

/** A tray tile: the kind it picks, with its size or variant (`extra`), its name and its size word. */
export interface Tile {
  kind: number
  extra: number
  label: string
  size?: string
}

const t = (kind: number, label: string, extra = 0, size?: string): Tile => ({ kind, extra, label, size })

export const TABS: readonly { id: TabId; label: string; tiles: readonly Tile[] }[] = [
  { id: 'house', label: 'House', tiles: [] },
  { id: 'icing', label: 'Icing', tiles: [t(K.piping, 'Piping', 4), t(K.licorice, 'Licorice', 4)] },
  {
    id: 'openings',
    label: 'Windows and doors',
    tiles: [
      t(K.door, 'Arched door', 0),
      t(K.door, 'Plank door', 1),
      t(K.door, 'Round door', 2),
      t(K.window, 'Square window', 0),
      t(K.window, 'Arched window', 1),
      t(K.window, 'Round window', 2),
      t(K.window, 'Bay window', 3),
      t(K.chimney, 'Brick chimney', 0),
      t(K.chimney, 'Striped chimney', 1),
      t(K.chimney, 'Stone chimney', 2),
      t(K.wreath, 'Wreath'),
    ],
  },
  {
    id: 'candy',
    label: 'Candy',
    tiles: [
      t(K.gumdrop, 'Gumdrop', 0, 'small'),
      t(K.gumdrop, 'Gumdrop', 1, 'medium'),
      t(K.gumdrop, 'Gumdrop', 2, 'large'),
      t(K.peppermint, 'Peppermint'),
      t(K.cane, 'Candy cane'),
      t(K.hearts, 'Candy hearts'),
      t(K.buttons, 'Candy buttons'),
      t(K.sprinkles, 'Sprinkles'),
    ],
  },
  {
    id: 'yard',
    label: 'Yard',
    tiles: [
      t(K.lollipop, 'Lollipop', 0, 'small'),
      t(K.lollipop, 'Lollipop', 1, 'large'),
      t(K.tree, 'Little tree', 0, 'small'),
      t(K.tree, 'Little tree', 1, 'large'),
      t(K.snowman, 'Snowman'),
      t(K.friend, 'Gingerbread friend'),
      t(K.lamp, 'Candy lamp'),
      t(K.drift, 'Snowdrift', 0, 'small'),
      t(K.drift, 'Snowdrift', 1, 'medium'),
      t(K.drift, 'Snowdrift', 2, 'large'),
    ],
  },
]

/** A kind's cost, as said out loud: '1 sugar', 'no sugar', or by the metre for lines. */
export function costWords(kind: number): string {
  if (isLine(kind)) return '1 sugar a metre'
  const c = COST[kind] ?? 0
  return c ? `${c} sugar` : 'no sugar'
}

/** A tile's accessible name: 'Gumdrop, medium, 1 sugar'. */
export const tileLabel = (tile: Tile) => [tile.label, tile.size, costWords(tile.kind)].filter(Boolean).join(', ')

/** The tile that picks this kind and extra, if any. */
export function tileFor(kind: number, extra: number): { tab: number; index: number } | null {
  for (let tab = 0; tab < TABS.length; tab++) {
    const index = TABS[tab].tiles.findIndex((x) => x.kind === kind && (x.extra === extra || isLine(kind)))
    if (index >= 0) return { tab, index }
  }
  return null
}

/** Pieces named in a sentence, by kind id. */
const NAMES: readonly string[] = [
  'door',
  'window',
  'chimney',
  'gumdrop',
  'peppermint',
  'candy cane',
  'lollipop',
  'piping',
  'licorice',
  'sprinkles',
  'candy hearts',
  'candy buttons',
  'gingerbread friend',
  'snowdrift',
  'little tree',
  'wreath',
  'candy lamp',
  'snowman',
]
export const pieceWord = (kind: number) => NAMES[kind] ?? 'piece'

/** Where a piece sits, in a sentence. */
export const surfaceWord = (s: number) => (isWall(s) ? 'the wall' : isRoof(s) || s === S.top ? 'the roof' : 'the board')

/** The sugar meter's words. */
export const sugarText = (n: number) => `Sugar ${n} of ${LIMITS.sugar}`
export const sugarLabel = (n: number) => `${n} of ${LIMITS.sugar} sugar used`
export const SUGAR_FULL = 'Out of sugar. Erase something to add more.'

/** The live region after an edit (§7): 'Placed gumdrop on the roof. Sugar 64 of 120.' */
export const placedText = (p: PieceV1, sugar: number) =>
  `Placed ${pieceWord(p[0])} on ${surfaceWord(p[1])}. ${sugarText(sugar)}.`
export const removedText = (p: PieceV1) => `Removed ${pieceWord(p[0])}.`

/** What undo or redo just did, for the live region: 'Undid placing peppermint.' */
export function undoText(op: Op, redo: boolean): string {
  const did = redo ? 'Redid' : 'Undid'
  switch (op.t) {
    case 'add':
      return `${did} placing ${pieceWord(op.p[0])}.`
    case 'remove':
      return `${did} removing ${pieceWord(op.p[0])}.`
    case 'set':
      return `${did} changing ${pieceWord(op.after[0])}.`
    case 'shell':
      return `${did} the house change.`
    case 'replace':
      return `${did} the new house.`
  }
}

/** The title capsule's muted status word. */
export function statusWord(status: Status, loading: boolean): string | null {
  if (loading) return null
  switch (status) {
    case 'new':
      return 'Not baked yet'
    case 'draft':
      return 'Draft saved'
    case 'baking':
      return 'Baking…'
    case 'baked':
      return 'Baked'
  }
}

export type ToastSpec = { title: string; body?: string; tone?: 'gold' | 'plain' }

/**
 * The toast a bake ends with (§7 "Toasts"), or null when there is none: a name the sheet refuses shows under its
 * field, and a second press while one bakes says nothing. `first`: the player had nothing baked before.
 */
export function bakeToast(r: BakeResult, name: string, first: boolean): ToastSpec | null {
  if (r.ok) {
    if (r.hidden) {
      return { title: 'Your house is hidden for now', body: "We're checking a report. Only you can see it." }
    }
    if (first) return { title: 'Baked', body: `Walk down Gingerbread Lane to see ${name} full size.`, tone: 'gold' }
    return { title: 'Baked', body: `${name} is on Gingerbread Lane.`, tone: 'gold' }
  }
  switch (r.error) {
    case 'BAD_NAME':
    case 'NAME_NOT_ALLOWED':
    case 'BUSY':
      return null
    case 'RATE_LIMITED':
      return { title: 'You just baked', body: 'Try again in a few seconds.' }
    case 'NOT_RELEASED':
      return { title: 'Baking opens on Day 1', body: 'Your changes are kept on this device.' }
    case 'NOT_SIGNED_IN':
    case 'NO_PROFILE':
      return { title: 'Sign in to bake', body: 'Your changes are kept on this device.' }
    case 'PLAYER_CHANGED':
      return { title: "Couldn't bake that", body: 'Your account changed. Try again in a moment.' }
    case 'NOT_LOADED':
      return { title: "Couldn't bake that", body: "Your house hasn't loaded yet. Try again in a moment." }
    case 'BAD_HOUSE':
      return {
        title: "Couldn't bake that",
        body: "Part of this house won't save. Undo your last change and try again.",
      }
    default:
      return { title: "Couldn't bake that", body: 'Check your connection and try again. Your draft is safe.' }
  }
}

/** Leaving with unbaked changes. */
export const DRAFT_SAVED: ToastSpec = {
  title: 'Draft saved',
  body: 'Your changes are kept on this device. Bake them to update the lane.',
}

/** A shell change that took pieces off. */
export const droppedToast = (n: number): ToastSpec => ({
  title: n === 1 ? "1 piece didn't fit, so it came off." : `${n} pieces didn't fit, so they came off.`,
  body: n === 1 ? 'Undo puts it back.' : 'Undo puts them back.',
})
