/**
 * Build mode's edits as the keys and the HUD make them (buildActions.ts over the game editor; gingerbread.md §2, §7):
 * undo and redo say what they did, Delete names the piece, a tile picks the kind, a refused turn says why, a shell
 * change counts what came off, and a bake's answer goes to the sheet or a toast. Also table.ts, the station the
 * table is at.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { useGame } from '../../src/lib/store.ts'
import { gameEditor } from '../../src/features/gingerbread/editor.ts'
import { K, S, starter, type HouseBody, type PieceV1 } from '../../src/features/gingerbread/format.ts'
import * as A from '../../src/features/gingerbread/buildActions.ts'
import { useBuildUi } from '../../src/features/gingerbread/buildState.ts'
import { hasHouse, onTableStation, setTableStation, tableStation } from '../../src/features/gingerbread/table.ts'

const live = () => useBuildUi.getState().live.text
const toasts: { title: string; body?: string; tone?: string }[] = []
useGame.setState({ toast: (t: { title: string; body?: string; tone?: string }) => void toasts.push(t) } as never)
const ed = gameEditor()
const real = { ...ed.getState() }
/** The game editor with `h` on the table, nothing to undo, no sheet; the toasts and the live region cleared. */
function fresh(h: HouseBody = starter('cottage')) {
  ed.setState({ ...real, house: h, undo: [], redo: [], selected: null, sheet: null, loading: false, failed: false })
  toasts.length = 0
  useBuildUi.setState({ live: { text: '', n: 0 } })
}
const gum: PieceV1 = [K.gumdrop, S.board, 0, -20, 0, 0, 1]
const pep: PieceV1 = [K.peppermint, S.board, 8, -20, 0, 0]

test('undo and redo do the editor op and say it; with nothing to undo or redo nothing is said', () => {
  fresh()
  const h = ed.getState().house
  ed.setState({ house: { ...h, pieces: [...h.pieces, [...gum]] }, undo: [{ t: 'add', i: h.pieces.length, p: [...gum] }] })
  A.undo()
  assert.equal(ed.getState().house.pieces.length, h.pieces.length)
  assert.equal(live(), 'Undid placing gumdrop.')
  A.redo()
  assert.equal(ed.getState().house.pieces.length, h.pieces.length + 1)
  assert.equal(live(), 'Redid placing gumdrop.')
  fresh()
  A.undo()
  A.redo()
  assert.equal(live(), '')
})

test('undo takes back the latest op, and redo brings back the latest undone one', () => {
  fresh()
  const h = ed.getState().house
  ed.setState({
    house: { ...h, pieces: [...h.pieces, [...gum], [...pep]] },
    undo: [
      { t: 'add', i: h.pieces.length, p: [...gum] },
      { t: 'add', i: h.pieces.length + 1, p: [...pep] },
    ],
  })
  A.undo()
  assert.equal(live(), 'Undid placing peppermint.')
  A.undo()
  assert.equal(live(), 'Undid placing gumdrop.')
  A.redo()
  assert.equal(live(), 'Redid placing gumdrop.')
  assert.equal(ed.getState().house.pieces.at(-1)?.[0], K.gumdrop)
})

test('Delete takes the selected piece off and names it; with nothing selected it does nothing', () => {
  fresh()
  const h = ed.getState().house
  // the cottage's last window, so the piece after it is another kind (or none)
  const i = h.pieces.findLastIndex((p) => p[0] === K.window)
  assert.ok(i >= 0)
  assert.notEqual(h.pieces[i + 1]?.[0], K.window)
  A.removeSelected()
  assert.equal(ed.getState().house.pieces.length, h.pieces.length)
  assert.equal(live(), '')
  ed.setState({ selected: i })
  A.removeSelected()
  assert.equal(ed.getState().house.pieces.length, h.pieces.length - 1)
  assert.equal(ed.getState().selected, null)
  assert.equal(live(), 'Removed window.')
  assert.equal(ed.getState().undo.at(-1)?.t, 'remove')
})

test('a tile picks the kind for new pieces: the place tool, nothing selected; a missing tile changes nothing', () => {
  fresh()
  ed.setState({ tool: 'erase', selected: 0, kind: K.door, extra: 0 })
  A.pickTile(3, 2)
  let s = ed.getState()
  assert.deepEqual([s.tool, s.selected, s.kind, s.extra], ['place', null, K.gumdrop, 2])
  ed.setState({ selected: 1, tool: 'erase' })
  A.pickTile(0, 0)
  A.pickTile(3, 99)
  A.pickTile(9, 0)
  s = ed.getState()
  assert.deepEqual([s.tool, s.selected, s.kind, s.extra], ['erase', 1, K.gumdrop, 2], 'no such tile')
  A.pickTile(1, 0)
  s = ed.getState()
  assert.deepEqual([s.tool, s.selected, s.kind, s.extra], ['place', null, K.piping, 4])
})

test('a refused turn says why, naming the selected piece, or else the kind for new pieces', () => {
  fresh()
  const h = ed.getState().house
  const door = h.pieces.findIndex((p) => p[0] === K.door)
  ed.setState({ selected: door, kind: K.gumdrop, rotate: () => ({ ok: false, reason: 'surface' }) } as never)
  A.rotate(1)
  assert.equal(live(), 'Doors go at the bottom of a wall')
  ed.setState({ selected: null, kind: K.chimney })
  A.rotate(-1)
  assert.equal(live(), 'Chimneys go on the roof')
  useBuildUi.setState({ live: { text: '', n: 0 } })
  ed.setState({ rotate: () => ({ ok: true }) } as never)
  A.rotate(1)
  assert.equal(live(), '', 'a turn that worked says nothing here')
  ed.setState({ rotate: real.rotate })
})

test('a shell change toasts how many pieces came off, and nothing when none did', () => {
  fresh()
  ed.setState({ setShell: () => ({ removed: 0 }) } as never)
  A.setShell({})
  assert.equal(toasts.length, 0)
  ed.setState({ setShell: () => ({ removed: 2 }) } as never)
  A.setShell({})
  assert.deepEqual(toasts, [{ title: "2 pieces didn't fit, so they came off.", body: 'Undo puts them back.' }])
  ed.setState({ setShell: real.setShell })
})

test('bake: a refused name comes back for the sheet, which stays; anything else toasts and closes the sheet', async () => {
  fresh()
  ed.setState({ sheet: 'name' })
  // the real editor, with no player in node
  assert.equal(await A.bake('Mint Nook'), null)
  assert.deepEqual(toasts.map((t) => t.title), ['Sign in to bake'])
  assert.equal(live(), '', 'a failed bake is only toasted')
  assert.equal(ed.getState().sheet, null)
  for (const error of ['BAD_NAME', 'NAME_NOT_ALLOWED']) {
    fresh()
    ed.setState({ sheet: 'name', bake: async () => ({ ok: false, error, message: `m ${error}` }) } as never)
    assert.equal(await A.bake('x'), `m ${error}`)
    ed.setState({ bake: async () => ({ ok: false, error }) } as never)
    assert.equal(await A.bake('x'), 'Try a different name.')
    assert.equal(ed.getState().sheet, 'name', error)
    assert.equal(toasts.length, 0, error)
  }
  // the first bake, then a second
  fresh()
  ed.setState({
    sheet: 'name',
    baked: null,
    bake: async (n: string) => {
      ed.setState({ baked: { rev: 1, hash: 'h' }, name: n.trim() })
      return { ok: true, rev: 1, hidden: false }
    },
  } as never)
  assert.equal(await A.bake('  Mint Nook '), null)
  assert.deepEqual(toasts.at(-1), {
    title: 'Baked',
    body: 'Walk down Gingerbread Lane to see Mint Nook full size.',
    tone: 'gold',
  })
  assert.equal(live(), 'Walk down Gingerbread Lane to see Mint Nook full size.')
  assert.equal(ed.getState().sheet, null)
  ed.setState({ sheet: 'name' })
  await A.bake('Mint Nook')
  assert.equal(toasts.at(-1)?.body, 'Mint Nook is on Gingerbread Lane.', 'a second bake')
  // a press while one bakes says nothing, and the draft card that came up meanwhile stays
  ed.setState({ sheet: 'name', bake: async () => (ed.setState({ sheet: 'draft' }), { ok: false, error: 'BUSY' }) } as never)
  const before = toasts.length
  useBuildUi.setState({ live: { text: '', n: 0 } })
  assert.equal(await A.bake('Mint Nook'), null)
  assert.equal(toasts.length, before, 'BUSY says nothing')
  assert.equal(live(), '')
  assert.equal(ed.getState().sheet, 'draft')
  ed.setState({ bake: real.bake })
})

test('table.ts: each change of station is heard once, unsubscribing stops it; with no player there is no house', () => {
  setTableStation(0)
  let n = 0
  const off = onTableStation(() => n++)
  setTableStation(2)
  setTableStation(2)
  assert.equal(tableStation(), 2)
  setTableStation(0)
  assert.equal(n, 2)
  off()
  setTableStation(3)
  assert.equal(n, 2)
  setTableStation(0)
  assert.equal(hasHouse(), false)
})
