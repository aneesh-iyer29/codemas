/**
 * Build mode's edits as the keys, the HUD and the dev hooks make them: each does the editor's op and says what
 * happened in the live region (and, for a bake, the toast). Shared by build.ts, BuildHud.tsx and dev.ts.
 */
import { kernel } from '../../activity'
import { useGame } from '../../lib/store'
import { say, view } from './buildState'
import { draftKey, gameEditor } from './editor'
import { serializeHouse, type HouseBody, type ShellV1 } from './format'
import { reasonText } from './surfaces'
import { TABS, bakeToast, droppedToast, removedText, undoText, type ToastSpec } from './tray'

export const toast = (t: ToastSpec) => useGame.getState().toast(t)

export function undo() {
  const s = gameEditor().getState()
  const op = s.undo[s.undo.length - 1]
  if (!op) return
  s.undoOp()
  say(undoText(op, false))
}

export function redo() {
  const s = gameEditor().getState()
  const op = s.redo[s.redo.length - 1]
  if (!op) return
  s.redoOp()
  say(undoText(op, true))
}

/** Turns the selected piece (or the next one) by an eighth; a turn the rules refuse says why. */
export function rotate(dir: 1 | -1) {
  const s = gameEditor().getState()
  const r = s.rotate(dir)
  if (!r.ok) say(reasonText(r.reason, s.selected === null ? s.kind : s.house.pieces[s.selected][0]))
}

export function removeSelected() {
  const s = gameEditor().getState()
  if (s.selected === null) return
  const p = s.house.pieces[s.selected]
  s.remove(s.selected)
  if (p) say(removedText(p))
}

/** Picks tile i of tray tab `tab` for new pieces (with the place tool, nothing selected). */
export function pickTile(tab: number, i: number) {
  const tile = TABS[tab]?.tiles[i]
  if (!tile) return
  const s = gameEditor().getState()
  s.setTool('place')
  s.select(null)
  s.setKind(tile.kind, tile.extra)
}

/** A shell change; pieces it takes off are counted in a toast (Undo puts them back). */
export function setShell(patch: Partial<ShellV1>) {
  const r = gameEditor().getState().setShell(patch)
  if (r.removed) toast(droppedToast(r.removed))
}

/**
 * Bakes the house on the table under `name`, and toasts how it went (a bake outlives the HUD: the player may leave
 * while it saves). A name the rules refuse comes back for the sheet to show; the sheet closes on anything else.
 */
export async function bake(name: string): Promise<string | null> {
  const s = gameEditor().getState()
  const first = !s.baked
  const r = await s.bake(name)
  if (!r.ok && (r.error === 'BAD_NAME' || r.error === 'NAME_NOT_ALLOWED')) return r.message ?? 'Try a different name.'
  const t = bakeToast(r, gameEditor().getState().name || name.trim(), first)
  if (t) toast(t)
  if (r.ok) say(t?.body ?? 'Baked.')
  const now = gameEditor().getState()
  if (now.sheet === 'name') now.setSheet(null)
  return null
}

/**
 * Dev: puts `house` on the table at `station` as a draft (with a baked house, the draft card's Keep editing is taken).
 * The table closes first, so an edit's autosave still waiting lands before this house is written, not over it.
 */
export async function loadHouse(house: HouseBody, station = view.station): Promise<boolean> {
  const uid = kernel.userId()
  if (!uid) return false
  gameEditor().getState().close()
  kernel.kv.write(draftKey(uid), { house: JSON.parse(serializeHouse(house)), baseRev: 0 })
  await gameEditor().getState().open(station)
  const s = gameEditor().getState()
  if (s.sheet === 'draft') s.keepDraft()
  return true
}
