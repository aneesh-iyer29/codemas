/**
 * Enter and Space on a focused sled button (src/features/sled/hudKeys.ts, used by SledHud.tsx). The button takes the
 * key itself (App would hand it to the ride), but never while a paused sheet is up, the framework's or the run's own:
 * there Enter is the sheet's Resume, so it goes on to App untouched (review of review-fixes: with a sheet up, Enter on
 * a focused [Leave] ended the run, and on [Guide me down] switched the guide on). And a held key's auto-repeats are
 * swallowed on the window until its keyup: the press often unmounts the button, and a repeat reaching App was a fresh
 * hold of Space, a push-off. Space's keyup is cancelled on the buttons, where an engine might click one. sled.md §7.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { press, spaceUp } from '../../src/features/sled/hudKeys'
import { setHudView } from '../../src/features/sled/state'

// a window that keeps its listeners by type, capture or not, so the test can dispatch to them (installed after the
// imports: src/lib/progress.ts takes a window to mean a page, with a document)
type L = (e: unknown) => void
const listeners = new Map<string, Set<L>>()
const win = {
  addEventListener(t: string, f: L) {
    let s = listeners.get(t)
    if (!s) listeners.set(t, (s = new Set()))
    s.add(f)
  },
  removeEventListener(t: string, f: L) {
    listeners.get(t)?.delete(f)
  },
}
;(globalThis as unknown as { window: unknown }).window = win
const count = (t: string) => listeners.get(t)?.size ?? 0

/** A keyboard event that records what was done to it. */
function key(k: string, code: string, repeat = false) {
  const e = { key: k, code, repeat, prevented: false, stopped: false, stoppedNow: false }
  return Object.assign(e, {
    preventDefault: () => void (e.prevented = true),
    stopPropagation: () => void (e.stopped = true),
    stopImmediatePropagation: () => void (e.stoppedNow = true),
  })
}
type Ev = ReturnType<typeof key>
const fire = (t: string, e: Ev) => [...(listeners.get(t) ?? [])].forEach((f) => f(e))
const keyup = (code: string) => fire('keyup', key(code === 'Space' ? ' ' : code, code))

const ctx = { paused: false }
let pressed = 0
const handler = press(ctx, () => pressed++)
const onKey = (e: Ev) => handler(e as never)

test('with no sheet up, Enter and Space press the button and go no further; other keys pass', () => {
  pressed = 0
  for (const [k, code] of [['Enter', 'Enter'], [' ', 'Space']]) {
    const e = key(k, code)
    onKey(e)
    assert.ok(e.prevented && e.stopped, `${code} is the button's`)
    keyup(code)
  }
  assert.equal(pressed, 2)
  const a = key('a', 'KeyA')
  onKey(a)
  assert.ok(!a.prevented && !a.stopped)
  assert.equal(pressed, 2)
})

test("with the framework's paused sheet up, Enter goes on to App untouched: no press, no preventDefault, no stop", () => {
  pressed = 0
  ctx.paused = true
  try {
    for (const [k, code] of [['Enter', 'Enter'], [' ', 'Space']]) {
      const e = key(k, code)
      onKey(e)
      assert.ok(!e.prevented && !e.stopped, `${code} reaches App`)
    }
    assert.equal(pressed, 0)
    assert.equal(count('keydown'), 0, 'nothing held')
  } finally {
    ctx.paused = false
  }
})

test("with the run's own paused sheet up (Esc, the window's blur), the same", () => {
  pressed = 0
  setHudView({ sheet: true })
  try {
    const e = key('Enter', 'Enter')
    onKey(e)
    assert.ok(!e.prevented && !e.stopped)
    assert.equal(pressed, 0)
  } finally {
    setHudView({ sheet: false })
  }
  const e = key('Enter', 'Enter')
  onKey(e)
  assert.equal(pressed, 1, 'and once it is down, the button takes Enter again')
  keyup('Enter')
})

test("a held key's repeats are swallowed until its keyup, on the button and after it has gone", () => {
  pressed = 0
  const first = key(' ', 'Space')
  onKey(first)
  assert.equal(pressed, 1)
  assert.equal(count('keydown'), 1, 'the window listens while Space is held')
  // on the button still: the repeat is stopped there too, and presses nothing
  const onButton = key(' ', 'Space', true)
  onKey(onButton)
  assert.ok(onButton.prevented && onButton.stopped)
  assert.equal(pressed, 1)
  // the button unmounted, focus on the page: the window stops the repeat before App sees it
  const rep = key(' ', 'Space', true)
  fire('keydown', rep)
  assert.ok(rep.prevented && rep.stoppedNow, 'a repeat of the held key stops on the window')
  // anything else goes by: another key's repeat, and a fresh press of the same key
  const other = key('ArrowLeft', 'ArrowLeft', true)
  fire('keydown', other)
  assert.ok(!other.prevented && !other.stoppedNow)
  const fresh = key(' ', 'Space')
  fire('keydown', fresh)
  assert.ok(!fresh.prevented && !fresh.stoppedNow)
  // another key's keyup changes nothing; Space's ends it
  keyup('ArrowLeft')
  assert.equal(count('keydown'), 1)
  keyup('Space')
  assert.equal(count('keydown'), 0)
  assert.equal(count('keyup'), 0)
  assert.equal(count('blur'), 0)
  const late = key(' ', 'Space', true)
  fire('keydown', late)
  assert.ok(!late.prevented && !late.stoppedNow, 'after the keyup nothing is swallowed')
})

test('a keyup lost to another window: the blur lets go', () => {
  onKey(key('Enter', 'Enter'))
  assert.equal(count('keydown'), 1)
  fire('blur', key('', ''))
  assert.equal(count('keydown'), 0)
  assert.equal(count('keyup'), 0)
  assert.equal(count('blur'), 0)
})

test("Space's keyup, where an engine would click the focused button, is cancelled; other keyups are left alone", () => {
  const up = key(' ', 'Space')
  spaceUp(up as never)
  assert.ok(up.prevented && !up.stopped, 'cancelled, and still on its way to App (it lets go of the held key)')
  const enter = key('Enter', 'Enter')
  spaceUp(enter as never)
  assert.ok(!enter.prevented)
})
