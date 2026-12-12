/**
 * The build HUD's words and tiles (gingerbread.md §7): every kind has a tile and a name, each sized kind a tile per
 * size, tiles are named with their cost, and the status word, the live region and the bake toasts say what §7 says.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EXTRA_MAX, K, KINDS, S, starter, type PieceV1 } from '../../src/features/gingerbread/format.ts'
import type { Op } from '../../src/features/gingerbread/editor.ts'
import {
  DRAFT_SAVED,
  SUGAR_FULL,
  TABS,
  bakeToast,
  costWords,
  droppedToast,
  pieceWord,
  placedText,
  removedText,
  statusWord,
  sugarLabel,
  sugarText,
  surfaceWord,
  tileFor,
  tileLabel,
  undoText,
} from '../../src/features/gingerbread/tray.ts'

test('every kind has a tile and a name; a sized kind has a tile for each size, in order', () => {
  assert.deepEqual(
    TABS.map((t) => t.label),
    ['House', 'Icing', 'Windows and doors', 'Candy', 'Yard'],
  )
  const tiles = TABS.flatMap((t) => t.tiles)
  for (const name of KINDS) {
    const kind = K[name]
    const mine = tiles.filter((x) => x.kind === kind)
    assert.ok(mine.length > 0, `${name} has a tile`)
    assert.notEqual(pieceWord(kind), 'piece', `${name} has a name`)
    // lines pick a length by the drag; other kinds with sizes or styles get one tile each, 0 up
    if (kind === K.piping || kind === K.licorice) assert.deepEqual(mine.map((x) => x.extra), [4])
    else if (EXTRA_MAX[kind] < 0) assert.deepEqual(mine.map((x) => x.extra), [0])
    else assert.deepEqual(mine.map((x) => x.extra), Array.from({ length: EXTRA_MAX[kind] + 1 }, (_, i) => i), name)
  }
  assert.equal(new Set(tiles.map((x) => `${x.kind}:${x.extra}`)).size, tiles.length, 'no tile twice')
  assert.equal(TABS[0].tiles.length, 0, 'the House tab holds the shell controls')
  // a kind's tiles are its sizes (one name, size words small to large) or its styles (a name each, no size word)
  const sized: string[] = []
  for (const name of KINDS) {
    const mine = tiles.filter((x) => x.kind === K[name])
    const isSized = mine.length > 1 && new Set(mine.map((x) => x.label)).size === 1
    if (isSized) sized.push(name)
    const want = !isSized ? mine.map(() => undefined) : mine.length === 3 ? ['small', 'medium', 'large'] : ['small', 'large']
    assert.deepEqual(mine.map((x) => x.size), want, name)
  }
  assert.deepEqual(sized, ['gumdrop', 'lollipop', 'drift', 'tree'])
})

test('each kind is named in a sentence by its own name', () => {
  const names: Record<(typeof KINDS)[number], string> = {
    door: 'door',
    window: 'window',
    chimney: 'chimney',
    gumdrop: 'gumdrop',
    peppermint: 'peppermint',
    cane: 'candy cane',
    lollipop: 'lollipop',
    piping: 'piping',
    licorice: 'licorice',
    sprinkles: 'sprinkles',
    hearts: 'candy hearts',
    buttons: 'candy buttons',
    friend: 'gingerbread friend',
    drift: 'snowdrift',
    tree: 'little tree',
    wreath: 'wreath',
    lamp: 'candy lamp',
    snowman: 'snowman',
  }
  for (const name of KINDS) assert.equal(pieceWord(K[name]), names[name], name)
  assert.equal(pieceWord(KINDS.length), 'piece')
})

test('a tile is named with its size and its cost, and tileFor finds it', () => {
  const tile = (kind: number, extra: number) => {
    const at = tileFor(kind, extra)!
    return TABS[at.tab].tiles[at.index]
  }
  assert.equal(tileLabel(tile(K.gumdrop, 1)), 'Gumdrop, medium, 1 sugar')
  assert.equal(tileLabel(tile(K.lollipop, 1)), 'Lollipop, large, 2 sugar')
  assert.equal(tileLabel(tile(K.door, 0)), 'Arched door, no sugar')
  assert.equal(tileLabel(tile(K.piping, 4)), 'Piping, 1 sugar a metre')
  assert.equal(costWords(K.licorice), '1 sugar a metre')
  // a line of any length is the same tile
  assert.deepEqual(tileFor(K.piping, 11), tileFor(K.piping, 4))
  assert.deepEqual(tileFor(K.window, 3), { tab: 2, index: 6 })
  assert.equal(tileFor(K.window, 9), null)
  assert.equal(tileFor(99, 0), null)
})

test('the live region names the piece, where it went and the sugar; undo and redo say what they did', () => {
  const gum: PieceV1 = [K.gumdrop, S.roofA, 0, 8, 0, 0, 1]
  assert.equal(placedText(gum, 64), 'Placed gumdrop on the roof. Sugar 64 of 120.')
  assert.equal(placedText([K.window, S.left, 0, 8, 0, 0, 1], 3), 'Placed window on the wall. Sugar 3 of 120.')
  assert.equal(placedText([K.cane, S.board, 0, 8, 0, 0], 3), 'Placed candy cane on the board. Sugar 3 of 120.')
  assert.equal(surfaceWord(S.top), 'the roof')
  assert.equal(removedText([K.peppermint, S.front, 0, 8, 0, 0]), 'Removed peppermint.')
  assert.equal(sugarText(7), 'Sugar 7 of 120')
  assert.equal(sugarLabel(7), '7 of 120 sugar used')
  assert.match(SUGAR_FULL, /^Out of sugar\./)
  const sh = starter('cottage').shell
  const ops: [Op, string, string][] = [
    [{ t: 'add', i: 0, p: gum }, 'Undid placing gumdrop.', 'Redid placing gumdrop.'],
    [{ t: 'remove', i: 0, p: gum }, 'Undid removing gumdrop.', 'Redid removing gumdrop.'],
    [{ t: 'set', i: 0, before: gum, after: gum }, 'Undid changing gumdrop.', 'Redid changing gumdrop.'],
    // a change names the piece as it is after it
    [
      { t: 'set', i: 0, before: gum, after: [K.peppermint, S.roofA, 0, 8, 0, 0] },
      'Undid changing peppermint.',
      'Redid changing peppermint.',
    ],
    [
      { t: 'shell', before: sh, after: sh, prev: [], next: [], removed: [] },
      'Undid the house change.',
      'Redid the house change.',
    ],
    [
      { t: 'replace', before: starter('blank'), after: starter('tower') },
      'Undid the new house.',
      'Redid the new house.',
    ],
  ]
  for (const [op, undid, redid] of ops) {
    assert.equal(undoText(op, false), undid)
    assert.equal(undoText(op, true), redid)
  }
})

test('the status word, and the toasts a bake, a shell change and leaving end with', () => {
  assert.equal(statusWord('new', false), 'Not baked yet')
  assert.equal(statusWord('draft', false), 'Draft saved')
  assert.equal(statusWord('baking', false), 'Baking…')
  assert.equal(statusWord('baked', false), 'Baked')
  assert.equal(statusWord('baked', true), null, 'nothing while the house loads')
  const ok = { ok: true as const, rev: 2, hidden: false }
  assert.deepEqual(bakeToast(ok, 'Mint Nook', true), {
    title: 'Baked',
    body: 'Walk down Gingerbread Lane to see Mint Nook full size.',
    tone: 'gold',
  })
  assert.deepEqual(bakeToast(ok, 'Mint Nook', false), {
    title: 'Baked',
    body: 'Mint Nook is on Gingerbread Lane.',
    tone: 'gold',
  })
  assert.equal(bakeToast({ ...ok, hidden: true }, 'Mint Nook', true)?.title, 'Your house is hidden for now')
  assert.equal(bakeToast({ ...ok, hidden: true }, 'Mint Nook', true)?.tone, undefined)
  assert.deepEqual(bakeToast({ ...ok, hidden: true }, 'Mint Nook', false), {
    title: 'Your house is hidden for now',
    body: "We're checking a report. Only you can see it.",
  })
  const err = (error: string) => bakeToast({ ok: false, error }, 'Mint Nook', false)
  // the sheet shows a refused name under its field, and a second press while one bakes says nothing
  for (const e of ['BAD_NAME', 'NAME_NOT_ALLOWED', 'BUSY']) assert.equal(err(e), null, e)
  assert.equal(err('RATE_LIMITED')?.title, 'You just baked')
  assert.equal(err('NOT_RELEASED')?.title, 'Baking opens on Day 1')
  assert.equal(err('NOT_SIGNED_IN')?.title, 'Sign in to bake')
  assert.equal(err('NO_PROFILE')?.title, 'Sign in to bake')
  assert.match(err('PLAYER_CHANGED')!.body!, /account changed/)
  assert.match(err('NOT_LOADED')!.body!, /hasn't loaded/)
  assert.match(err('BAD_HOUSE')!.body!, /won't save/)
  assert.deepEqual(err('Failed to fetch'), {
    title: "Couldn't bake that",
    body: 'Check your connection and try again. Your draft is safe.',
  })
  for (const e of ['RATE_LIMITED', 'NOT_LOADED', 'Failed to fetch']) assert.equal(err(e)?.tone, undefined, e)
  assert.equal(DRAFT_SAVED.title, 'Draft saved')
  assert.deepEqual(droppedToast(3), { title: "3 pieces didn't fit, so they came off.", body: 'Undo puts them back.' })
  assert.deepEqual(droppedToast(1), { title: "1 piece didn't fit, so it came off.", body: 'Undo puts it back.' })
})
