/**
 * Build mode's HUD (gingerbread.md §7 "Build HUD", "Name sheet", "Draft card"), in the activity shell's slots:
 * - rail: Place, Erase, Undo, Redo, Rotate and Start over;
 * - dock: the tray's tabs (House, Icing, Windows and doors, Candy, Yard), its tiles or the house's controls, the piece
 *   colours, the sugar meter and Bake;
 * - panel-center: the name sheet, the draft card, the start-over question, and a failed load's Try again;
 * - layer: the mini bar over the selected piece (Rotate, Colour, Delete; the module's late() places it), the reason
 *   chip by the pointer, and the live region.
 * The title capsule's status word goes through ctx.setHud from build.ts.
 *
 * - above the tray, the first visit's three coach marks.
 *
 * The framework hands Enter and Space to a running activity, never to a focused HUD button. This HUD is a toolbox
 * worked from the keyboard too, so on its own buttons those two keys stay with the button (`keepKeys`). A mouse
 * press never focuses its buttons, so after a click Enter still places at the reticle.
 *
 * The sheets and cards are modal dialogs (`useDialog`): each takes focus, keeps Tab inside, and gives focus back to
 * what had it (the Bake button, for one opened from the keyboard) when it closes.
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  CandyGlyph,
  DiceGlyph,
  EraserGlyph,
  HouseGlyph,
  HudSlot,
  RedoGlyph,
  RotateGlyph,
  UndoGlyph,
  kernel,
} from '../../activity'
import { bake, pickTile, redo, removeSelected, rotate, setShell, undo } from './buildActions'
import { layout, mini, noteInput, say, useBuildUi, view } from './buildState'
import { gameEditor, type EditorState } from './editor'
import {
  BOARD_COLORS,
  BOARD_NAMES,
  CANDY,
  CANDY_NAMES,
  GINGER,
  GINGER_NAMES,
  LIMITS,
  RECT_ROOFS,
  ROOF,
  ROOF_NAMES,
  ROUND_ROOFS,
  RPS,
  TRIMS,
  WPS,
  isLine,
  sugarOf,
  type ShellV1,
} from './format'
import { houseNameProblem } from './moderation'
import { suggestName } from './names'
import { SUGAR_FULL, TABS, sugarLabel, sugarText, tileLabel } from './tray'
import './gingerbread.css'

const ed = gameEditor()
const useEd = <T,>(f: (s: EditorState) => T): T => ed(f)

/** Enter and Space on this HUD's buttons work the button, not the activity (see the header). */
function keepKeys(e: KeyboardEvent) {
  if ((e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement).closest('button')) e.stopPropagation()
}

/** A mouse press on a button leaves the focus where it was (the canvas, or the name field). */
function keepFocus(e: MouseEvent) {
  if ((e.target as HTMLElement).closest('button')) e.preventDefault()
}

/** What Tab moves through in a dialog. */
const TABBABLE = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * A dialog's focus: `open` puts it inside when the dialog appears; when it closes, focus goes back to what had it
 * before (if focus would otherwise be lost). Returns the dialog's keydown: Tab and Shift+Tab wrap round inside it.
 */
function useDialog(box: RefObject<HTMLElement | null>, open: () => void) {
  // what had focus, read while the dialog first renders: the commit that shows it takes the rail and the dock away
  // (useCovered), and with them the button that opened it
  const [back] = useState(() => (typeof document === 'undefined' ? null : document.activeElement))
  const opener = useRef(open)
  useLayoutEffect(() => {
    const el = box.current
    opener.current()
    return () => {
      const now = document.activeElement
      if (now && now !== document.body && !el?.contains(now)) return
      if (!(back instanceof HTMLElement) || back === document.body) return
      if (back.isConnected) {
        back.focus()
        return
      }
      // the rail and the dock come back as the dialog goes: the opener's new self (same data-refocus) takes focus
      const name = back.dataset.refocus
      if (!name) return
      setTimeout(() => {
        const a = document.activeElement
        if (a && a !== document.body) return
        document.querySelector<HTMLElement>(`[data-refocus="${CSS.escape(name)}"]`)?.focus()
      }, 0)
    }
  }, [box, back])
  return (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab') return
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>(TABBABLE)]
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    const at = document.activeElement
    if (e.shiftKey && (at === first || !e.currentTarget.contains(at))) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (at === last || !e.currentTarget.contains(at))) {
      e.preventDefault()
      first.focus()
    }
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const ROOF_WORDS: Record<string, string> = {
  gable: 'Gable',
  steep: 'Steep',
  hip: 'Hip',
  flat: 'Flat',
  cone: 'Cone',
  dome: 'Dome',
}
const WALL_WORDS: Record<string, string> = {
  plain: 'Plain',
  bricks: 'Piped bricks',
  timber: 'Timber',
  dots: 'Icing dots',
}
const ROOFP_WORDS: Record<string, string> = {
  smooth: 'Smooth icing',
  shingles: 'Shingles',
  wafers: 'Wafers',
  buttons: 'Candy buttons',
}
const TRIM_WORDS: Record<string, string> = { drips: 'Drips', scallops: 'Scallops', beads: 'Beads', none: 'None' }

// ---- small parts ----------------------------------------------------------------------------------------------------

type ToolProps = {
  label: string
  keyHint?: string
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}

function Tool(p: ToolProps) {
  return (
    <button
      type="button"
      className="gb-tool"
      data-refocus={p.label}
      aria-label={p.label}
      title={p.keyHint ? `${p.label} (${p.keyHint})` : p.label}
      aria-pressed={p.pressed}
      disabled={p.disabled}
      onClick={p.onClick}
    >
      {p.children}
    </button>
  )
}

function Row(p: { label: string; children: ReactNode }) {
  return (
    <div className="gb-row" role="group" aria-label={p.label || undefined}>
      {p.label && <span className="gb-row-label">{p.label}</span>}
      <div className="gb-row-body">{p.children}</div>
    </div>
  )
}

type SegProps<T> = { options: readonly (readonly [T, string])[]; value: T; onPick: (v: T) => void }

function Seg<T extends string | number>(p: SegProps<T>) {
  return (
    <div className="gb-seg">
      {p.options.map(([v, label]) => (
        <button key={String(v)} type="button" aria-pressed={v === p.value} onClick={() => p.onPick(v)}>
          {label}
        </button>
      ))}
    </div>
  )
}

type SwatchProps = { colours: readonly string[]; names: readonly string[]; value: number; onPick: (i: number) => void }

function Swatches(p: SwatchProps) {
  return (
    <div className="gb-swatches">
      {p.colours.map((c, i) => (
        <button
          key={c + i}
          type="button"
          className="gb-swatch"
          style={{ background: c }}
          aria-label={p.names[i]}
          title={p.names[i]}
          aria-pressed={i === p.value}
          onClick={() => p.onPick(i)}
        />
      ))}
    </div>
  )
}

function Stepper(p: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const metres = `${(p.value / 2).toFixed(1)} m`
  return (
    <div className="gb-stepper">
      <button
        type="button"
        aria-label={`Smaller ${p.label.toLowerCase()}`}
        disabled={p.value <= p.min}
        onClick={() => p.onChange(p.value - 1)}
      >
        −
      </button>
      <span aria-live="polite">{metres}</span>
      <button
        type="button"
        aria-label={`Larger ${p.label.toLowerCase()}`}
        disabled={p.value >= p.max}
        onClick={() => p.onChange(p.value + 1)}
      >
        +
      </button>
    </div>
  )
}

function Toggle(p: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" className="gb-toggle" role="switch" aria-checked={p.on} onClick={() => p.onChange(!p.on)}>
      <span className="gb-toggle-track" aria-hidden="true" />
      {p.label}
    </button>
  )
}

// ---- the rail -------------------------------------------------------------------------------------------------------

/** A sheet or card in the middle (naming, the draft, start over, a failed load) has the stage: no rail, no dock. */
const useCovered = () => useEd((s) => s.sheet === 'name' || s.sheet === 'draft' || s.sheet === 'startOver' || s.failed)

function Rail() {
  const covered = useCovered()
  const tool = useEd((s) => s.tool)
  const canUndo = useEd((s) => s.undo.length > 0)
  const canRedo = useEd((s) => s.redo.length > 0)
  const busy = useEd((s) => s.loading || s.failed)
  if (covered) return null
  return (
    <div
      className="gb-rail lg lg-thick lg-sheen lg-lens lg-panel"
      role="toolbar"
      aria-label="Tools"
      aria-orientation="vertical"
    >
      <Tool label="Place" pressed={tool === 'place'} onClick={() => ed.getState().setTool('place')}>
        <CandyGlyph />
      </Tool>
      <Tool label="Erase" pressed={tool === 'erase'} onClick={() => ed.getState().setTool('erase')}>
        <EraserGlyph />
      </Tool>
      <span className="gb-rail-gap" />
      <Tool label="Undo" keyHint="Z" disabled={busy || !canUndo} onClick={undo}>
        <UndoGlyph />
      </Tool>
      <Tool label="Redo" keyHint="Shift+Z" disabled={busy || !canRedo} onClick={redo}>
        <RedoGlyph />
      </Tool>
      <Tool label="Rotate" keyHint="R" disabled={busy} onClick={() => rotate(1)}>
        <RotateGlyph />
      </Tool>
      <Tool label="Start over" disabled={busy} onClick={() => ed.getState().setSheet('startOver')}>
        <HouseGlyph />
      </Tool>
    </div>
  )
}

// ---- the dock -------------------------------------------------------------------------------------------------------

function HouseTab() {
  const sh = useEd((s) => s.house.shell)
  const set = (patch: Partial<ShellV1>) => setShell(patch)
  const roofs = sh.plan === 'round' ? ROUND_ROOFS : RECT_ROOFS
  return (
    <div className="gb-controls">
      <Row label="Starters">
        <div className="gb-seg">
          {(['cottage', 'tower', 'chalet'] as const).map((k) => (
            <button key={k} type="button" onClick={() => ed.getState().applyStarter(k)}>
              {cap(k)}
            </button>
          ))}
        </div>
      </Row>
      <Row label="Shape">
        <Seg
          options={[['rect', 'Rectangle'], ['round', 'Round']] as const}
          value={sh.plan}
          onPick={(plan) => set({ plan })}
        />
      </Row>
      <Row label={sh.plan === 'round' ? 'Diameter' : 'Width'}>
        <Stepper
          label={sh.plan === 'round' ? 'Diameter' : 'Width'}
          value={sh.w}
          min={5}
          max={9}
          onChange={(w) => set({ w })}
        />
      </Row>
      {sh.plan === 'rect' && (
        <Row label="Depth">
          <Stepper label="Depth" value={sh.d} min={5} max={9} onChange={(d) => set({ d })} />
        </Row>
      )}
      <Row label="Storeys">
        <Seg options={[[1, 'One'], [2, 'Two']] as const} value={sh.st} onPick={(st) => set({ st })} />
      </Row>
      <Row label="Roof">
        <Seg options={roofs.map((r) => [r, ROOF_WORDS[r]] as const)} value={sh.roof} onPick={(roof) => set({ roof })} />
      </Row>
      {(sh.roof === 'gable' || sh.roof === 'steep') && (
        <Row label="">
          <Toggle label="Turn the roof" on={sh.gf === 1} onChange={(on) => set({ gf: on ? 1 : 0 })} />
        </Row>
      )}
      <Row label="Walls">
        <Swatches colours={GINGER} names={GINGER_NAMES} value={sh.wall} onPick={(wall) => set({ wall })} />
      </Row>
      <Row label="Wall pattern">
        <Seg options={WPS.map((w) => [w, WALL_WORDS[w]] as const)} value={sh.wp} onPick={(wp) => set({ wp })} />
      </Row>
      <Row label="Roof colour">
        <Swatches colours={ROOF} names={ROOF_NAMES} value={sh.rt} onPick={(rt) => set({ rt })} />
      </Row>
      <Row label="Roof pattern">
        <Seg options={RPS.map((r) => [r, ROOFP_WORDS[r]] as const)} value={sh.rp} onPick={(rp) => set({ rp })} />
      </Row>
      <Row label="Board">
        <Seg
          options={[['round', 'Round'], ['square', 'Square']] as const}
          value={sh.board}
          onPick={(board) => set({ board })}
        />
      </Row>
      <Row label="Board colour">
        <Swatches colours={BOARD_COLORS} names={BOARD_NAMES} value={sh.bc} onPick={(bc) => set({ bc })} />
      </Row>
      <Row label="Snow">
        <Seg
          options={[[0, 'None'], [1, 'Light'], [2, 'Deep']] as const}
          value={sh.snow}
          onPick={(snow) => set({ snow })}
        />
      </Row>
      <Row label="">
        <Toggle label="Fairy lights" on={sh.lights === 1} onChange={(on) => set({ lights: on ? 1 : 0 })} />
      </Row>
    </div>
  )
}

function IcingControls() {
  const sh = useEd((s) => s.house.shell)
  return (
    <div className="gb-controls">
      <Row label="Trim">
        <Seg options={TRIMS.map((t) => [t, TRIM_WORDS[t]] as const)} value={sh.ic} onPick={(ic) => setShell({ ic })} />
      </Row>
      <Row label="Icing colour">
        <Swatches colours={CANDY} names={CANDY_NAMES} value={sh.icc} onPick={(icc) => setShell({ icc })} />
      </Row>
    </div>
  )
}

function Tiles(p: { tab: number }) {
  const tool = useEd((s) => s.tool)
  const kind = useEd((s) => s.kind)
  const extra = useEd((s) => s.extra)
  const tiles = TABS[p.tab].tiles
  return (
    <div className="gb-tiles">
      {tiles.map((t, i) => {
        const on = tool === 'place' && kind === t.kind && (t.extra === extra || isLine(t.kind))
        return (
          <button
            key={`${t.kind}:${t.extra}`}
            type="button"
            className="gb-tile"
            aria-pressed={on}
            aria-label={tileLabel(t)}
            onClick={() => pickTile(p.tab, i)}
          >
            <span className="gb-tile-name">{t.label}</span>
            {t.size && <span className="gb-tile-size">{cap(t.size)}</span>}
            {i < 9 && (
              <kbd className="gb-tile-key" aria-hidden="true">
                {i + 1}
              </kbd>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** The colour for new pieces, or the selected piece's. */
function PieceColours() {
  const color = useEd((s) => (s.selected !== null ? (s.house.pieces[s.selected]?.[5] ?? s.color) : s.color))
  return (
    <Row label={useEd((s) => s.selected !== null) ? 'Colour of the selected piece' : 'Colour'}>
      <Swatches colours={CANDY} names={CANDY_NAMES} value={color} onPick={(c) => ed.getState().recolor(c)} />
    </Row>
  )
}

function Sugar() {
  const sugar = useEd((s) => sugarOf(s.house))
  const full = sugar >= LIMITS.sugar
  return (
    <div
      className="gb-sugar"
      role="meter"
      aria-label="Sugar"
      aria-valuemin={0}
      aria-valuemax={LIMITS.sugar}
      aria-valuenow={Math.min(sugar, LIMITS.sugar)}
      aria-valuetext={sugarLabel(sugar)}
      data-full={full || undefined}
    >
      <span className="gb-sugar-bar" aria-hidden="true">
        <span style={{ width: `${Math.min(100, (sugar / LIMITS.sugar) * 100)}%` }} />
      </span>
      <span className="gb-sugar-text">{full ? SUGAR_FULL : sugarText(sugar)}</span>
    </div>
  )
}

function BakeButton() {
  const status = useEd((s) => s.status)
  const busy = useEd((s) => s.loading || s.failed)
  const label = status === 'baking' ? 'Baking…' : status === 'baked' ? 'Baked' : 'Bake'
  return (
    <button
      type="button"
      className="btn primary gb-bake"
      data-refocus="bake"
      title="Bake (B)"
      disabled={busy || status === 'baking' || status === 'baked'}
      onClick={() => ed.getState().setSheet('name')}
    >
      {label}
    </button>
  )
}

/** Keeps `layout.pad` (the camera's room above the dock) as the dock's top edge moves. */
function useDockPad(el: HTMLElement | null) {
  useEffect(() => {
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      // a dock that isn't shown keeps the last room, so the house doesn't jump while a sheet is up
      if (r.height > 0) layout.pad = Math.max(0, window.innerHeight - r.top)
    }
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('resize', measure)
    measure()
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [el])
}

function Dock() {
  const covered = useCovered()
  const tab = useBuildUi((s) => s.tab)
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  useDockPad(el)
  // where the strip scrolls (the narrowest phones), the chosen tab comes into view: [ and ] reach the ends too
  useEffect(() => {
    const strip = el?.querySelector<HTMLElement>('.gb-tabs')
    const b = strip?.children[tab]
    if (!strip || !b) return
    const s = strip.getBoundingClientRect()
    const r = b.getBoundingClientRect()
    if (r.left < s.left) strip.scrollLeft -= s.left - r.left + 4
    else if (r.right > s.right) strip.scrollLeft += r.right - s.right + 4
  }, [el, tab])
  if (covered) return null
  const pieces = tab >= 1
  return (
    <div ref={setEl} className="gb-dock lg lg-thick lg-sheen lg-lens lg-panel">
      <div className="gb-tabs" role="tablist" aria-label="Tray">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`gb-tab-${t.id}`}
            aria-selected={i === tab}
            aria-controls="gb-tray"
            onClick={() => useBuildUi.setState({ tab: i })}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="gb-tray" id="gb-tray" role="tabpanel" aria-labelledby={`gb-tab-${TABS[tab].id}`}>
        {tab === 0 && <HouseTab />}
        {tab === 1 && <IcingControls />}
        {tab >= 1 && <Tiles tab={tab} />}
        {pieces && <PieceColours />}
      </div>
      <div className="gb-dock-foot">
        <Sugar />
        <BakeButton />
      </div>
    </div>
  )
}

// ---- coach marks ----------------------------------------------------------------------------------------------------

const COACH_KEY = 'gingerbread:coach'

/** The first visit's three coach marks (§7), one at a time, each with Got it; a device sees them once. */
function Coach() {
  const [step, setStep] = useState(() => (kernel.kv.read<number>(COACH_KEY, 0) >= 3 ? 3 : 0))
  const touch = useBuildUi((s) => s.touch)
  const busy = useEd((s) => s.loading || s.failed || s.sheet !== null)
  if (step >= 3 || busy) return null
  const text = [
    'Pick a piece from the tray.',
    touch
      ? 'Tap the house to stick it on. Drag to turn the table.'
      : 'Click the house to stick it on. Drag to turn the table.',
    'Happy with it? Bake it to put it on Gingerbread Lane.',
  ][step]
  const next = () => {
    const n = step + 1
    if (n >= 3) kernel.kv.write(COACH_KEY, 3)
    setStep(n)
  }
  return (
    <div className="gb-coach lg lg-thick lg-sheen lg-lens lg-panel" role="note" aria-label="Tip">
      <p>
        <span className="gb-coach-step">{step + 1} of 3 </span>
        {text}
      </p>
      <button type="button" className="btn" onClick={next}>
        Got it
      </button>
    </div>
  )
}

// ---- sheets ---------------------------------------------------------------------------------------------------------

let nameSeed = Math.floor(Math.random() * 400)

function NameSheet() {
  const [name, setName] = useState(() => ed.getState().name || suggestName(nameSeed++))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLFormElement>(null)
  const trap = useDialog(box, () => {
    field.current?.focus()
    field.current?.select()
  })
  const close = () => ed.getState().setSheet(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const problem = houseNameProblem(name)
    if (problem) return setError(problem)
    setBusy(true)
    const refused = await bake(name)
    setBusy(false)
    if (refused) setError(refused)
  }
  return (
    <form
      ref={box}
      className="gb-sheet lg lg-thick lg-sheen lg-lens lg-window"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gb-name-title"
      onSubmit={submit}
      onKeyDown={trap}
    >
      <h2 id="gb-name-title">Name your house</h2>
      <label className="gb-field-label" htmlFor="gb-name">
        House name
      </label>
      <div className="gb-name-row">
        <input
          id="gb-name"
          ref={field}
          value={name}
          maxLength={LIMITS.name}
          placeholder="Peppermint Palace"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby="gb-name-help"
          onChange={(e) => {
            setName(e.target.value)
            setError(null)
          }}
          onKeyDown={(e) => {
            // a text field keeps its keys, so Esc closes the sheet from here
            if (e.key === 'Escape') {
              e.stopPropagation()
              close()
            }
          }}
        />
        <button
          type="button"
          className="gb-icon-btn"
          aria-label="Suggest a name"
          title="Suggest a name"
          onClick={() => {
            setName(suggestName(nameSeed++))
            setError(null)
          }}
        >
          <DiceGlyph />
        </button>
      </div>
      <p id="gb-name-help" className={error ? 'gb-error' : 'gb-help'}>
        {error ?? 'Everyone can see this name.'}
      </p>
      <div className="gb-actions">
        <button type="button" className="btn" onClick={close}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? 'Baking…' : 'Bake it'}
        </button>
      </div>
    </form>
  )
}

function Card(p: { title: string; body?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const trap = useDialog(box, () => box.current?.querySelector<HTMLButtonElement>('.btn.primary')?.focus())
  return (
    <div
      ref={box}
      className="gb-sheet lg lg-thick lg-sheen lg-lens lg-window"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gb-card-title"
      onKeyDown={trap}
    >
      <p id="gb-card-title" className="gb-card-title">
        {p.title}
      </p>
      {p.body && <p className="gb-help">{p.body}</p>}
      <div className="gb-actions">{p.children}</div>
    </div>
  )
}

function Sheets() {
  const sheet = useEd((s) => s.sheet)
  const failed = useEd((s) => s.failed && !s.loading)
  if (failed)
    return (
      <Card key="failed" title="Your house didn't load." body="Check your connection and try again.">
        <button type="button" className="btn primary" onClick={() => void ed.getState().open(view.station)}>
          Try again
        </button>
      </Card>
    )
  if (sheet === 'name') return <NameSheet />
  if (sheet === 'draft')
    return (
      <Card key="draft" title="You have unbaked changes from last time.">
        <button type="button" className="btn" onClick={() => ed.getState().dropDraft()}>
          Use my baked house
        </button>
        <button type="button" className="btn primary" onClick={() => ed.getState().keepDraft()}>
          Keep editing
        </button>
      </Card>
    )
  if (sheet === 'startOver')
    return (
      <Card key="startOver" title="Start over with a plain cottage? You can undo this.">
        <button type="button" className="btn" onClick={() => ed.getState().setSheet(null)}>
          Cancel
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            const s = ed.getState()
            s.applyStarter('blank')
            s.setSheet(null)
            say('Started over with a plain cottage.')
          }}
        >
          Start over
        </button>
      </Card>
    )
  return null
}

// ---- the layer: mini bar, chip, live region -------------------------------------------------------------------------

function MiniBar() {
  const sheet = useEd((s) => s.sheet)
  const color = useEd((s) => (s.selected !== null ? (s.house.pieces[s.selected]?.[5] ?? 0) : 0))
  // the popover is the bar's sibling: glass inside glass would blur only the bar
  return (
    <>
      <div className="gb-mini lg lg-thick lg-sheen lg-lens lg-capsule" role="toolbar" aria-label="Selected piece">
        <button type="button" aria-label="Rotate" title="Rotate (R)" onClick={() => rotate(1)}>
          <RotateGlyph />
        </button>
        <button
          type="button"
          aria-label="Colour"
          title="Colour"
          aria-expanded={sheet === 'colour'}
          aria-controls="gb-colours"
          onClick={() => ed.getState().setSheet(sheet === 'colour' ? null : 'colour')}
        >
          <span className="gb-dot" style={{ background: CANDY[color] }} aria-hidden="true" />
        </button>
        <button type="button" aria-label="Delete" title="Delete (Delete)" onClick={removeSelected}>
          <EraserGlyph />
        </button>
      </div>
      {sheet === 'colour' && (
        <div
          id="gb-colours"
          className="gb-colours lg lg-thick lg-sheen lg-lens lg-panel act-hit"
          role="group"
          aria-label="Colour"
        >
          <Swatches colours={CANDY} names={CANDY_NAMES} value={color} onPick={(c) => ed.getState().recolor(c)} />
        </div>
      )}
    </>
  )
}

function Layer() {
  const show = useEd((s) => s.selected !== null && s.tool === 'place' && !s.loading)
  const chip = useBuildUi((s) => s.chip)
  const live = useBuildUi((s) => s.live)
  return (
    <>
      <div
        className="gb-mini-anchor"
        ref={(el) => {
          mini.el = el
        }}
      >
        {show && <MiniBar />}
      </div>
      {chip && (
        <div
          className="gb-chip lg lg-thick lg-capsule"
          style={{ transform: `translate(${chip.x}px, ${chip.y}px)` }}
          aria-hidden="true"
        >
          {chip.text}
        </div>
      )}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {live.text}
        {live.n % 2 ? ' ' : ''}
      </div>
    </>
  )
}

const root = { onKeyDown: keepKeys, onMouseDown: keepFocus, onPointerDown: noteInput }

export default function BuildHud() {
  return (
    <>
      <HudSlot name="rail">
        <div className="gb-slot" {...root}>
          <Rail />
        </div>
      </HudSlot>
      <HudSlot name="dock">
        <div className="gb-slot" {...root}>
          <Coach />
          <Dock />
        </div>
      </HudSlot>
      <HudSlot name="panel-center">
        <div className="gb-slot" {...root}>
          <Sheets />
        </div>
      </HudSlot>
      <HudSlot name="layer">
        <div className="gb-slot" {...root}>
          <Layer />
        </div>
      </HudSlot>
    </>
  )
}
