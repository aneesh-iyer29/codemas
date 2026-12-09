/**
 * No key binding uses Ctrl or Meta (FEATURES.md §2.4): those combinations belong to the browser and the OS (close tab,
 * reload, quit), and on a Mac Ctrl+click is a right click. Scans every source file under src/, so a feature's
 * `ActivityDef.keys`, its own handlers and the shell are all covered.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

function* sources(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* sources(p)
    else if (/\.(ts|tsx)$/.test(name)) yield p
  }
}
/** Each code line of each source file, with comment lines left out. */
function* lines(): Generator<{ file: string; n: number; text: string }> {
  for (const file of sources(join(ROOT, 'src'))) {
    const all = readFileSync(file, 'utf8').split('\n')
    for (let i = 0; i < all.length; i++) {
      const t = all[i].trim()
      if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue
      yield { file: relative(ROOT, file), n: i + 1, text: all[i] }
    }
  }
}

test('no source binds a Ctrl, Meta or OS key', () => {
  // KeyboardEvent.code (ControlLeft, MetaRight, OSLeft…) and .key ('Control', 'Meta', 'OS') values, as string literals
  const MODIFIER = /['"`](Control|Meta|OS)(Left|Right)?['"`]/
  const hits = [...lines()].filter((l) => MODIFIER.test(l.text) || /getModifierState\(/.test(l.text))
  assert.deepEqual(
    hits.map((l) => `${l.file}:${l.n}: ${l.text.trim()}`),
    [],
  )
})

/**
 * The one way a line may read ctrlKey or metaKey: the whole line is an `if` whose condition is only modifier reads
 * joined by `||`, and whose body is a bare `return` (the handler ignores the event).
 */
const MOD_READ = String.raw`(?:[\w$.?]+\.)?(?:ctrlKey|metaKey|altKey)`
const IGNORE = new RegExp(String.raw`^\s*if\s*\(\s*${MOD_READ}(?:\s*\|\|\s*${MOD_READ})*\s*\)\s*return\s*;?\s*$`)

test('the ignore idiom is the only exemption', () => {
  for (const ok of ['    if (e.ctrlKey || e.metaKey) return', 'if (e.altKey || e.ctrlKey || e.metaKey) return;', 'if (ev?.metaKey) return'])
    assert.ok(IGNORE.test(ok), ok)
  for (const bad of [
    "if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') return e.shiftKey ? redo() : undo()",
    'if (e.ctrlKey) return save()',
    'if (e.metaKey) { undo(); return }',
    "if (e.ctrlKey && e.code === 'KeyS') return",
    'const undoing = e.ctrlKey || e.metaKey // return',
  ])
    assert.ok(!IGNORE.test(bad), bad)
})

test('ctrlKey and metaKey are read only to ignore the event', () => {
  const hits = [...lines()].filter((l) => /\b(ctrlKey|metaKey)\b/.test(l.text) && !IGNORE.test(l.text))
  assert.deepEqual(
    hits.map((l) => `${l.file}:${l.n}: ${l.text.trim()}`),
    [],
  )
})

test('the bound key codes are letters, digits, arrows and plain keys', (t) => {
  const codes = new Set<string>()
  const CODE = /['"`](Key[A-Z]|Digit\d|Numpad\w+|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Alt(Left|Right)|Control(Left|Right)|Meta(Left|Right)|Escape|Enter|Space|Tab|Backspace|Equal|Minus|Slash|Backquote|Comma|Period|Semicolon|Quote|Bracket(Left|Right))['"`]/g
  for (const l of lines()) for (const m of l.text.matchAll(CODE)) codes.add(m[1])
  t.diagnostic(`bound: ${[...codes].sort().join(' ')}`)
  assert.ok(codes.has('KeyW') && codes.has('KeyE') && codes.has('Escape'), 'the scan finds the walking and prompt keys')
  assert.deepEqual(
    [...codes].filter((c) => /^(Control|Meta)/.test(c)),
    [],
  )
})
