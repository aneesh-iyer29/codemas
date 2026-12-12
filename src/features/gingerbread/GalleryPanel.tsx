/**
 * The gallery's HUD (gingerbread.md §2 "Gallery", §7 "Gallery panel"; build-gingerbread change 14), in the activity
 * shell's slots:
 * - panel-right: the title and its count, the segments (Newest, Most loved, Your hearts), search, the cards (name, "by
 *   {username}", hearts, "Yours"), Show more, and the empty and error states; or one house's detail: whether it's on
 *   the lane now, Show me on the lane, Heart, Decorate (your own), and Report… (on your own, Remove my house…) behind
 *   the overflow button.
 * - panel-center: the report sheet, or the confirm for removing your house.
 * The framework hands Enter and Space to a running activity, never to a focused HUD button; this panel is the whole
 * activity, so on its buttons those keys stay with the button (`keepKeys`). Focus moves into the detail when it opens
 * and back to its card when it closes (to the search field if the house left the list); the sheet takes focus and
 * gives it back to the overflow button.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import {
  BookGlyph,
  FlagGlyph,
  Glyph,
  HeartFilledGlyph,
  HeartGlyph,
  HudSlot,
  kernel,
  MapPinGlyph,
  SearchGlyph,
  startActivity,
  type ActivityCtx,
} from '../../activity'
import { useGame } from '../../lib/store'
import { canHeart, canReport } from './lane'
import { gameGallery, showOnLane } from './galleryGame'
import type { GalleryState } from './galleryState'
import { laneFeed } from './laneGame'
import { sampleHearts } from './api'
import type { GbReportReason, GbRow, GbSort } from './types'
import './gingerbread.css'
import './gallery.css'

const store = gameGallery()
const useGallery = <T,>(f: (s: GalleryState) => T): T => store(f)

/** Enter and Space on this panel's controls work the control, not the activity (see the header). */
function keepKeys(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  if ((e.key === 'Enter' || e.key === ' ') && t.closest('button, input, label')) e.stopPropagation()
}

const SORTS: readonly [GbSort, string][] = [
  ['new', 'Newest'],
  ['loved', 'Most loved'],
  ['hearted', 'Your hearts'],
]
const REASONS: readonly [GbReportReason, string][] = [
  ['name', 'Rude or hurtful name'],
  ['design', 'Rude or hurtful design'],
  ['other', 'Something else'],
]

const heartsText = (n: number) => (n === 1 ? '1 heart' : `${n} hearts`)
/** The baker line: yours, a sample outside the demo, or the username. */
function byLine(r: GbRow): string {
  if (r.mine) return 'Your house'
  if ((r.demo && !kernel.demo) || !r.username) return 'A bakery sample'
  return `by ${r.username}`
}
/** Whether a row's hearts show at all (a sample outside the demo has none). */
const showsHearts = (r: GbRow) => !r.demo || sampleHearts()

function subtitle(total: number): string {
  if (kernel.mode === 'supabase') return `${total} baked so far`
  return kernel.demo ? 'Baked by visitors and the bakers' : 'Your house and the bakery’s samples'
}

function MoreGlyph() {
  return (
    <Glyph>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </Glyph>
  )
}
function BackGlyph() {
  return (
    <Glyph>
      <path d="m15 18-6-6 6-6" />
    </Glyph>
  )
}
function TrashGlyph() {
  return (
    <Glyph size={16}>
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </Glyph>
  )
}

/** The lane's owners now (the detail's status line). */
function useLaneOwners(): ReadonlySet<string> {
  const f = laneFeed()
  const rows = useSyncExternalStore(f.subscribe, f.rows)
  return useMemo(() => new Set(rows.flatMap((r) => (r ? [r.owner] : []))), [rows])
}

const toastReported = () => useGame.getState().toast({ title: 'Thanks', body: 'We’ll take a look.', tone: 'plain' })
const toastRemoved = () =>
  useGame.getState().toast({ title: 'House removed', body: 'Your draft stays on this device.', tone: 'plain' })

function HeartButton(p: { row: GbRow; big?: boolean }) {
  const { row } = p
  const label = row.hearted ? `Take back your heart from ${row.name}` : `Give ${row.name} a heart`
  return (
    <button
      type="button"
      className={p.big ? 'btn gb-heart-big' : 'gb-heart'}
      aria-pressed={row.hearted}
      aria-label={label}
      title={label}
      onClick={() => void store.getState().heart(row.owner)}
    >
      {row.hearted ? <HeartFilledGlyph size={16} /> : <HeartGlyph size={16} />}
      <span className="gb-heart-n">{row.hearts}</span>
    </button>
  )
}

function Card(p: { row: GbRow }) {
  const { row } = p
  const takes = canHeart(row, sampleHearts())
  return (
    <li className="gb-gcard">
      <button type="button" className="gb-gcard-main" data-owner={row.owner} onClick={() => store.getState().select(row.owner)}>
        <span className="gb-gcard-name">
          {row.name}
          {row.mine && <span className="gb-badge">Yours</span>}
        </span>
        <span className="gb-gcard-by">{byLine(row)}</span>
      </button>
      {takes ? (
        <HeartButton row={row} />
      ) : (
        showsHearts(row) && (
          <span className="gb-heart gb-heart-static">
            <HeartGlyph size={16} />
            <span className="gb-heart-n" aria-hidden>
              {row.hearts}
            </span>
            <span className="gb-sr">{heartsText(row.hearts)}</span>
          </span>
        )
      )}
    </li>
  )
}

function Empty(p: { children: ReactNode }) {
  return <p className="gb-gallery-empty">{p.children}</p>
}

function List(p: { ctx: ActivityCtx<unknown> }) {
  const sort = useGallery((s) => s.sort)
  const query = useGallery((s) => s.query)
  const shown = useGallery((s) => s.shown)
  const rows = useGallery((s) => s.rows)
  const total = useGallery((s) => s.total)
  const status = useGallery((s) => s.status)
  const s = store.getState()
  const failedFirst = status === 'failed' && rows.length === 0
  let empty: ReactNode = null
  if (!rows.length && status === 'idle') {
    if (shown) empty = `No houses match “${shown}”.`
    else if (sort === 'hearted') empty = 'Houses you give a heart to show up here.'
    else empty = 'No houses yet. Be the first to bake one.'
  }
  return (
    <>
      <div className="gb-seg gb-gallery-seg" role="group" aria-label="Sort the houses">
        {SORTS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={sort === k} onClick={() => s.setSort(k)}>
            {label}
          </button>
        ))}
      </div>
      <label className="gb-gallery-search">
        <SearchGlyph size={16} />
        <input
          type="search"
          value={query}
          placeholder="Search houses or bakers"
          aria-label="Search houses or bakers"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => s.setQuery(e.target.value)}
          onKeyDown={(e) => {
            // a text field keeps its keys, Escape included: it clears the search, then leaves
            if (e.key !== 'Escape') return
            e.stopPropagation()
            if (query) s.setQuery('')
            else p.ctx.end('escape')
          }}
        />
      </label>
      <div className="gb-gallery-list" aria-busy={status === 'loading'}>
        {failedFirst ? (
          <div className="gb-gallery-empty">
            <p>Couldn’t load houses. Check your connection.</p>
            <button type="button" className="btn" onClick={() => s.retry()}>
              Try again
            </button>
          </div>
        ) : empty ? (
          <Empty>{empty}</Empty>
        ) : !rows.length && status === 'loading' ? (
          <Empty>Loading houses…</Empty>
        ) : (
          <ul className="gb-gcards">
            {rows.map((r) => (
              <Card key={r.owner} row={r} />
            ))}
          </ul>
        )}
        {rows.length > 0 && status === 'failed' && (
          <div className="gb-gallery-more">
            <p className="gb-error">Couldn't load houses. Check your connection.</p>
            <button type="button" className="btn" onClick={() => s.retry()}>
              Try again
            </button>
          </div>
        )}
        {rows.length > 0 && rows.length < total && status !== 'failed' && (
          <div className="gb-gallery-more">
            <button type="button" className="btn" disabled={status === 'more'} onClick={() => s.more()}>
              Show more
            </button>
          </div>
        )}
      </div>
    </>
  )
}

function Detail(p: { row: GbRow; onLane: boolean; onShow: () => void }) {
  const { row } = p
  const menu = useGallery((s) => s.menu)
  const sheet = useGallery((s) => s.sheet)
  const s = store.getState()
  const title = useRef<HTMLHeadingElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const menuBox = useRef<HTMLDivElement>(null)
  const layered = useRef(false)
  useEffect(() => {
    title.current?.focus()
  }, [row.owner])
  // the menu or the report sheet, once closed, hands focus back to the overflow button
  useEffect(() => {
    if (menu || sheet) layered.current = true
    else if (layered.current) {
      layered.current = false
      more.current?.focus()
    }
  }, [menu, sheet])
  // the menu: its first item takes focus; a press outside closes it
  useEffect(() => {
    if (!menu) return
    menuBox.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
    const away = (e: PointerEvent) => {
      if (!menuBox.current?.contains(e.target as Node) && e.target !== more.current) s.setMenu(false)
    }
    document.addEventListener('pointerdown', away, true)
    return () => document.removeEventListener('pointerdown', away, true)
  }, [menu, s])
  const takes = canHeart(row, sampleHearts())
  const reportable = canReport(row)
  const removable = row.mine
  return (
    <div className="gb-gdetail">
      <button type="button" className="gb-gback" onClick={() => s.select(null)}>
        <BackGlyph />
        All houses
      </button>
      <h3 ref={title} tabIndex={-1} className="gb-gdetail-name">
        {row.name}
        {row.mine && <span className="gb-badge">Yours</span>}
      </h3>
      <p className="gb-gdetail-by">{byLine(row)}</p>
      {showsHearts(row) && <p className="gb-gdetail-hearts">{heartsText(row.hearts)}</p>}
      <p className="gb-gdetail-status">{p.onLane ? 'On the lane now' : 'Not on the lane right now'}</p>
      <div className="gb-gdetail-actions">
        <button type="button" className="btn primary" onClick={p.onShow}>
          <MapPinGlyph size={16} />
          Show me on the lane
        </button>
        {takes && <HeartButton row={row} big />}
        {row.mine && (
          <button type="button" className="btn" onClick={() => void startActivity('build', {})}>
            Decorate
          </button>
        )}
        {(reportable || removable) && (
          <div className="gb-gmenu-host">
            <button
              ref={more}
              type="button"
              className="gb-icon-btn"
              aria-label={`More for ${row.name}`}
              title="More"
              aria-haspopup="menu"
              aria-expanded={menu}
              onClick={() => s.setMenu(!menu)}
            >
              <MoreGlyph />
            </button>
            {menu && (
              <div ref={menuBox} className="gb-gmenu lg lg-thick" role="menu" aria-label={`More for ${row.name}`}>
                {reportable && (
                  <button type="button" role="menuitem" onClick={() => s.setSheet('report')}>
                    <FlagGlyph size={16} />
                    Report…
                  </button>
                )}
                {removable && (
                  <button type="button" role="menuitem" className="gb-danger" onClick={() => s.setSheet('remove')}>
                    <TrashGlyph />
                    Remove my house…
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function ReportSheet(p: { row: GbRow }) {
  const [reason, setReason] = useState<GbReportReason | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLFormElement>(null)
  useEffect(() => {
    box.current?.querySelector<HTMLInputElement>('input')?.focus()
  }, [])
  const s = store.getState()
  return (
    <form
      ref={box}
      className="gb-sheet lg lg-thick lg-sheen lg-lens lg-window"
      role="dialog"
      aria-labelledby="gb-report-title"
      onKeyDown={(e) => {
        keepKeys(e)
        // its radio buttons keep their keys, Escape included: it closes the sheet
        if (e.key === 'Escape') {
          e.stopPropagation()
          s.setSheet(null)
        }
      }}
      onSubmit={async (e) => {
        e.preventDefault()
        if (!reason || busy) return
        setBusy(true)
        const failed = await s.report(reason)
        setBusy(false)
        if (!failed) toastReported()
        else setError(failed === 'RATE_LIMITED' ? 'That’s a lot of reports today. Try again tomorrow.' : 'Couldn’t send that. Check your connection and try again.')
      }}
    >
      <h2 id="gb-report-title">What’s wrong with this house?</h2>
      <p className="gb-help gb-report-name">{p.row.name}</p>
      <fieldset className="gb-report-reasons">
        <legend className="gb-sr">Reason</legend>
        {REASONS.map(([k, label]) => (
          <label key={k} className="gb-report-reason">
            <input
              type="radio"
              name="gb-report"
              value={k}
              checked={reason === k}
              onChange={() => {
                setReason(k)
                setError(null)
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      {error && <p className="gb-error">{error}</p>}
      <div className="gb-actions">
        <button type="button" className="btn" onClick={() => s.setSheet(null)}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={!reason || busy}>
          Report
        </button>
      </div>
    </form>
  )
}

/** Remove my house…'s confirm: Keep it takes focus; the sheet stays while the removal is sent. */
function RemoveSheet(p: { row: GbRow }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const keep = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    keep.current?.focus()
  }, [])
  const s = store.getState()
  const remove = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    const failed = await s.remove()
    if (!failed) {
      toastRemoved()
      return
    }
    setBusy(false)
    setError('Couldn’t remove it. Check your connection and try again.')
  }
  return (
    <div
      className="gb-sheet lg lg-thick lg-sheen lg-lens lg-window"
      role="alertdialog"
      aria-labelledby="gb-remove-title"
      aria-describedby="gb-remove-help"
      onKeyDown={(e) => {
        keepKeys(e)
        if (e.key === 'Escape') {
          e.stopPropagation()
          if (!busy) s.setSheet(null)
        }
      }}
    >
      <h2 id="gb-remove-title" className="gb-remove-title">
        Remove {p.row.name} from the gallery and the lane?
      </h2>
      <p id="gb-remove-help" className="gb-help">
        Your draft stays on this device.
      </p>
      {error && <p className="gb-error">{error}</p>}
      <div className="gb-actions">
        <button ref={keep} type="button" className="btn" disabled={busy} onClick={() => s.setSheet(null)}>
          Keep it
        </button>
        <button type="button" className="btn primary gb-danger" disabled={busy} onClick={() => void remove()}>
          Remove
        </button>
      </div>
    </div>
  )
}

export default function GalleryPanel(p: { ctx: ActivityCtx<unknown> }) {
  const total = useGallery((s) => s.total)
  const selected = useGallery((s) => s.selected)
  const sheet = useGallery((s) => s.sheet)
  const row = useGallery((s) => (s.selected ? (s.rows.find((r) => r.owner === s.selected) ?? null) : null))
  const lane = useLaneOwners()
  const [leaving, setLeaving] = useState(false)
  const panel = useRef<HTMLElement>(null)
  // the card whose detail just closed takes focus back; if its house left the list (your report hid it), the search
  // field does
  const last = useRef<string | null>(null)
  useEffect(() => {
    const was = last.current
    last.current = selected
    if (!was || selected) return
    const box = panel.current
    const card = box?.querySelector<HTMLElement>(`[data-owner="${CSS.escape(was)}"]`)
    const to = card ?? box?.querySelector<HTMLElement>('.gb-gallery-search input')
    to?.focus()
  }, [selected])
  if (leaving) return null
  const show = (r: GbRow) => {
    setLeaving(true)
    showOnLane(r).then(
      (moved) => {
        if (!moved) setLeaving(false)
      },
      (e) => {
        console.error('[codemas] gingerbread gallery: showing the house on the lane failed', e)
        setLeaving(false)
      },
    )
  }
  return (
    <>
      <HudSlot name="panel-right">
        <section
          ref={panel}
          className="gb-gallery lg lg-thick lg-sheen lg-lens lg-panel"
          aria-labelledby="gb-gallery-title"
          onKeyDown={keepKeys}
        >
          <header className="gb-gallery-head">
            <BookGlyph size={20} />
            <div>
              <h2 id="gb-gallery-title">Gingerbread houses</h2>
              <p className="gb-gallery-sub">{subtitle(total)}</p>
            </div>
          </header>
          {row ? <Detail row={row} onLane={lane.has(row.owner)} onShow={() => show(row)} /> : <List ctx={p.ctx} />}
        </section>
      </HudSlot>
      {row && sheet === 'report' && (
        <HudSlot name="panel-center">
          <ReportSheet row={row} />
        </HudSlot>
      )}
      {row && sheet === 'remove' && (
        <HudSlot name="panel-center">
          <RemoveSheet row={row} />
        </HudSlot>
      )}
    </>
  )
}
