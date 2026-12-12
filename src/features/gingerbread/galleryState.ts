/**
 * The gallery's state (gingerbread.md §2 "Gallery", §3.9, §7 "Gallery panel"; build-gingerbread change 14): one
 * zustand store over the API, made by `createGallery(deps)` so tests can drive it, and `gameGallery()` for the game.
 * - Segments Newest, Most loved and Your hearts; search, SEARCH_DEBOUNCE ms after the last keystroke; pages of PAGE
 *   with Show more. A read that a newer one has overtaken (another segment, query or opening) is dropped.
 * - A failed first page shows the error state alone; a failed next page keeps the rows. Try again repeats the read.
 * - Hearts are optimistic: the count moves at once, then takes the server's count, and an error puts it back. One
 *   heart at a time per house. Your own house and (outside the demo) the samples take none (lane.ts `canHeart`).
 * - Report: one of three reasons, once per house; the server's answer decides (a repeat is a quiet success). Then
 *   the house is looked up again by its name: if your report was its third, it's hidden, so it leaves the list, its
 *   detail closes and the lane forgets it (`onGone`); "Show me on the lane" can't bring it back.
 * - Remove my house…: your own house, after its confirm. It leaves the list and its detail closes; `onRemoved` hears it
 *   (the lane reads again, and this device keeps the house as a draft). The confirm stays while the removal is sent.
 * - Esc closes the overflow menu, then a sheet, then the detail, and only then leaves (`escape()`).
 */
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { canHeart, canReport } from './lane'
import type { GbPage, GbReportReason, GbRow, GbSort, GingerbreadApi } from './types'

/** Houses per read. */
export const PAGE = 24
/** The search field's quiet time before the list follows it (ms). */
export const SEARCH_DEBOUNCE = 250
/** How many houses the look-up after a report reads (the server's most). */
const RECHECK = 48

export type GallerySheet = 'report' | 'remove' | null
export type GalleryStatus = 'idle' | 'loading' | 'more' | 'failed'

export interface GalleryState {
  sort: GbSort
  /** The search field's text. */
  query: string
  /** The query the rows answer (trimmed): the panel's "No houses match" names it. */
  shown: string
  rows: GbRow[]
  /** Houses in the segment (for the query), past the rows read so far. */
  total: number
  /** loading: a first page is on its way (the rows are the old ones, or none); more: the next page; failed: the last read. */
  status: GalleryStatus
  /** Whose detail is open. */
  selected: string | null
  sheet: GallerySheet
  /** The detail's overflow menu. */
  menu: boolean
  /** The gallery opens: the first page of the current segment and query, the detail and sheets closed. */
  open(): void
  /** The gallery closes: reads under way are dropped. */
  close(): void
  setSort(sort: GbSort): void
  setQuery(text: string): void
  more(): void
  retry(): void
  select(owner: string | null): void
  setSheet(sheet: GallerySheet): void
  setMenu(open: boolean): void
  /** Gives or takes back your heart on `owner`'s house. */
  heart(owner: string): Promise<void>
  /** Reports the selected house. Resolves with the server's error code, or null when sent. */
  report(reason: GbReportReason): Promise<string | null>
  /** Removes your own house (the selected one). Resolves with the server's error code, or null when removed. */
  remove(): Promise<string | null>
  /**
   * Closes the top layer (menu, sheet, detail; a removal on its way keeps its confirm); false when nothing was open.
   */
  escape(): boolean
}

export interface GalleryDeps {
  api: Pick<GingerbreadApi, 'gallery' | 'heart' | 'report' | 'remove'>
  later(f: () => void, ms: number): () => void
  /** Whether the samples take hearts here (api.ts `sampleHearts()`). */
  sampleHearts(): boolean
  /** A heart landed with the server's count (the lane's plates follow). */
  onHeart?(owner: string, hearted: boolean, hearts: number): void
  /** A house you reported has left the gallery (your report was its third): the lane forgets it too. */
  onGone?(owner: string): void
  /** You removed your own house (this row): the lane and the tent hear it. */
  onRemoved?(row: GbRow): void
}

const code = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function createGallery(d: GalleryDeps): UseBoundStore<StoreApi<GalleryState>> {
  /** Bumped by every first-page read, by open() and by close(): an answer applies only if it's still the latest. */
  let gen = 0
  let cancelSearch: (() => void) | null = null
  /** Whether the last read was a next page (Try again repeats it). */
  let lastMore = false
  const hearting = new Set<string>()
  /** Whether a removal is on its way (its confirm stays meanwhile). */
  let removing = false

  return create<GalleryState>()((set, get) => {
    const read = (more: boolean) => {
      const s = get()
      const n = more ? gen : ++gen
      lastMore = more
      const offset = more ? s.rows.length : 0
      const query = s.query.trim()
      set({ status: more ? 'more' : 'loading' })
      d.api.gallery({ sort: s.sort, query: query || undefined, limit: PAGE, offset }).then(
        (page) => {
          if (n !== gen) return
          if (more) {
            // a house that moved up a page meanwhile isn't listed twice
            const have = new Set(get().rows.map((r) => r.owner))
            set({ rows: [...get().rows, ...page.rows.filter((r) => !have.has(r.owner))], total: page.total, status: 'idle' })
          } else {
            const sel = get().selected
            set({
              rows: page.rows,
              total: page.total,
              shown: query,
              status: 'idle',
              // the detail stays open while its house is still listed
              selected: sel && page.rows.some((r) => r.owner === sel) ? sel : null,
            })
          }
        },
        (e) => {
          if (n !== gen) return
          console.warn('[codemas] gingerbread gallery: reading houses failed', e)
          // a failed next page keeps what's listed; a failed first page shows the error alone
          set(more ? { status: 'failed' } : { status: 'failed', rows: [], total: 0, shown: query, selected: null })
        },
      )
    }
    const patch = (owner: string, f: (r: GbRow) => GbRow) => set({ rows: get().rows.map((r) => (r.owner === owner ? f(r) : r)) })
    /**
     * After your report: whether `row` is still in the gallery, by a search for its name (a third report hides it).
     * Only a full answer that lacks it counts as gone; a failed or partial one changes nothing.
     */
    const recheck = async (row: GbRow) => {
      const n = gen
      let page: GbPage
      try {
        page = await d.api.gallery({ sort: 'new', query: row.name, limit: RECHECK, offset: 0 })
      } catch {
        return
      }
      if (page.rows.some((r) => r.owner === row.owner) || page.total > page.rows.length) return
      if (n === gen) {
        const s = get()
        const listed = s.rows.some((r) => r.owner === row.owner)
        const open = s.selected === row.owner
        set({
          rows: s.rows.filter((r) => r.owner !== row.owner),
          total: listed ? Math.max(0, s.total - 1) : s.total,
          ...(open ? { selected: null, sheet: null, menu: false } : {}),
        })
      }
      d.onGone?.(row.owner)
    }

    return {
      sort: 'new',
      query: '',
      shown: '',
      rows: [],
      total: 0,
      status: 'idle',
      selected: null,
      sheet: null,
      menu: false,

      open() {
        cancelSearch?.()
        cancelSearch = null
        set({ selected: null, sheet: null, menu: false })
        read(false)
      },
      close() {
        gen++
        cancelSearch?.()
        cancelSearch = null
        set({ sheet: null, menu: false, status: get().status === 'failed' ? 'failed' : 'idle' })
      },
      setSort(sort) {
        if (sort === get().sort) return
        cancelSearch?.()
        cancelSearch = null
        set({ sort, selected: null, sheet: null, menu: false })
        read(false)
      },
      setQuery(text) {
        set({ query: text })
        cancelSearch?.()
        cancelSearch = d.later(() => {
          cancelSearch = null
          if (get().query.trim() === get().shown && get().status !== 'failed') return
          set({ selected: null, sheet: null, menu: false })
          read(false)
        }, SEARCH_DEBOUNCE)
      },
      more() {
        const s = get()
        if (s.status !== 'idle' || s.rows.length >= s.total) return
        read(true)
      },
      retry() {
        if (get().status !== 'failed') return
        read(lastMore && get().rows.length > 0)
      },
      select(owner) {
        set({ selected: owner, sheet: null, menu: false })
      },
      setSheet(sheet) {
        set({ sheet, menu: false })
      },
      setMenu(open) {
        set({ menu: open })
      },

      async heart(owner) {
        const row = get().rows.find((r) => r.owner === owner)
        if (!row || !canHeart(row, d.sampleHearts()) || hearting.has(owner)) return
        hearting.add(owner)
        const on = !row.hearted
        const before = { hearted: row.hearted, hearts: row.hearts }
        patch(owner, (r) => ({ ...r, hearted: on, hearts: Math.max(0, r.hearts + (on ? 1 : -1)) }))
        try {
          const n = await d.api.heart(owner, on)
          patch(owner, (r) => ({ ...r, hearted: on, hearts: n }))
          d.onHeart?.(owner, on, n)
        } catch (e) {
          console.warn('[codemas] gingerbread gallery: the heart was refused', e)
          patch(owner, (r) => ({ ...r, ...before }))
        } finally {
          hearting.delete(owner)
        }
      },

      async report(reason) {
        const owner = get().selected
        const row = owner ? get().rows.find((r) => r.owner === owner) : null
        if (!row || !canReport(row)) return 'NOT_FOUND'
        try {
          await d.api.report(row.owner, reason)
        } catch (e) {
          return code(e)
        }
        set({ sheet: null })
        void recheck(row)
        return null
      },

      async remove() {
        const owner = get().selected
        const row = owner ? get().rows.find((r) => r.owner === owner) : null
        if (!row?.mine) return 'NOT_FOUND'
        if (removing) return 'BUSY'
        removing = true
        try {
          await d.api.remove()
        } catch (e) {
          return code(e)
        } finally {
          removing = false
        }
        const s = get()
        const listed = s.rows.some((r) => r.owner === row.owner)
        set({
          rows: s.rows.filter((r) => r.owner !== row.owner),
          total: listed ? Math.max(0, s.total - 1) : s.total,
          ...(s.selected === row.owner ? { selected: null, sheet: null, menu: false } : {}),
        })
        d.onRemoved?.(row)
        return null
      },

      escape() {
        const s = get()
        if (s.sheet === 'remove' && removing) return true
        if (s.menu) set({ menu: false })
        else if (s.sheet) set({ sheet: null })
        else if (s.selected) set({ selected: null })
        else return false
        return true
      },
    }
  })
}
