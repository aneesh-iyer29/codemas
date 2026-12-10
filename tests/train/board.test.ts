// Codemas Central's departure board (src/features/train/board.ts): which train it shows, its status and blink, the
// calling-at times and the next departures (train.md §7.3).
import test from 'node:test'
import assert from 'node:assert/strict'
import { boardBlinkOff, boardContent, boardKey, BLINK_SEC, DEPARTED_SEC, shownTrain } from '../../src/features/train/board.ts'
import { HEADWAY, PERIOD, STOPS, TRAINS } from '../../src/world/rail/timetable.ts'
import { TRAIN_NAMES } from '../../src/features/train/rules.ts'

/** UTC h:mm, so the test doesn't depend on the machine's time zone (EPOCH_MS is 00:00 UTC). */
const utc = (ms: number) => new Date(ms).toISOString().slice(11, 16)

test("the plan's example: at 00:05:30 the 00:06 train is boarding, and it calls at every stop back to Central", () => {
  const c = boardContent(5 * 60 + 30, utc)
  assert.equal(c.time, '00:06')
  assert.equal(c.status, 'Boarding')
  assert.equal(c.train, TRAIN_NAMES[3])
  assert.equal(c.clock, '00:05')
  assert.deepEqual(c.then, ['00:08', '00:10', '00:12'])
  assert.equal(c.calling.length, STOPS.length)
  assert.equal(c.calling[0].name, 'Hollyberry Village')
  assert.equal(c.calling[0].time, '00:06')
  assert.equal(c.calling[STOPS.length - 1].name, 'Codemas Central')
  assert.equal(c.calling[STOPS.length - 1].time, '00:13')
  // arrival times never go backwards around the loop
  const mins = c.calling.map((r) => Number(r.time.slice(3)))
  for (let i = 1; i < mins.length; i++) assert.ok(mins[i] >= mins[i - 1], `${c.calling[i].name} before ${c.calling[i - 1].name}`)
})

test('at 00:04:30 the board already shows the 00:06 train: the 00:04 has left', () => {
  const c = boardContent(4 * 60 + 30, utc)
  assert.equal(c.time, '00:06')
  assert.equal(c.status, 'On time')
})

test('status: on time, then boarding for the 39 s dwell, then departed for 3 s, then the next train', () => {
  for (let k = 0; k < TRAINS; k++) {
    const dep = PERIOD * 3 + HEADWAY * k
    const at = (dt: number) => boardContent(dep + dt, utc)
    assert.equal(at(-40).status, 'On time')
    assert.equal(at(-40).k, k)
    assert.equal(at(-38).status, 'Boarding')
    assert.equal(at(-0.5).status, 'Boarding')
    assert.equal(at(0).status, 'Departed')
    assert.equal(at(0).k, k)
    assert.equal(at(DEPARTED_SEC - 0.1).status, 'Departed')
    assert.equal(at(DEPARTED_SEC + 0.1).k, (k + 1) % TRAINS)
    assert.equal(at(DEPARTED_SEC + 0.1).status, 'On time')
  }
})

test('"Boarding" blinks at 1 Hz in its last 10 s only, and the blink never redraws the canvas', () => {
  const dep = PERIOD * 5 + HEADWAY * 2
  let offs = 0
  for (let dt = -60; dt < 5; dt += 0.25) {
    const off = boardBlinkOff(dep + dt)
    if (off) {
      offs++
      assert.ok(dt > -BLINK_SEC && dt < 0, `blink off at ${dt}`)
    }
  }
  assert.equal(offs, BLINK_SEC * 2, 'half of each of the last 10 seconds')
  assert.equal(boardKey(boardContent(dep - 4.6, utc)), boardKey(boardContent(dep - 4.1, utc)))
  assert.equal(shownTrain(dep - 1).k, 2)
})

test('the board redraws once a minute while a train waits, not every second', () => {
  const t0 = PERIOD * 7 + 1
  const keys = new Set<string>()
  for (let s = 0; s < 60; s++) keys.add(boardKey(boardContent(t0 + s, utc)))
  assert.ok(keys.size <= 4, `${keys.size} different boards in a minute`)
})

test('the rows that flip: each band holds its text and no rule, and a band changes only when its values do', async () => {
  const { boardContent, boardRows, ROW_BANDS, BOARD_LAYOUT, BOARD_H } = await import('../../src/features/train/board.ts')
  const fmt = (ms: number) => new Date(ms).toISOString().slice(11, 16)
  assert.equal(ROW_BANDS.length, BOARD_LAYOUT.baselines.length)
  ROW_BANDS.forEach((b, i) => {
    assert.ok(b.y0 >= 0 && b.y1 <= BOARD_H && b.y0 < b.y1)
    if (i) assert.ok(b.y0 >= ROW_BANDS[i - 1].y1, 'bands do not overlap')
    const px = BOARD_LAYOUT.px[i]
    // Courier Prime's ascent and descent are about 0.75 and 0.25 of its size
    for (const y of BOARD_LAYOUT.baselines[i]) assert.ok(y - 0.75 * px >= b.y0 && y + 0.25 * px <= b.y1, `band ${i} holds the text on baseline ${y}`)
    for (const [r0, r1] of BOARD_LAYOUT.rules) assert.ok(r1 <= b.y0 || r0 >= b.y1, `band ${i} leaves the rule at ${r0} alone`)
  })
  // over an hour, sampled each second: the clock row changes once a minute, the others only with the train or status
  const base = Date.UTC(2026, 11, 14, 0, 0, 0) / 1000 - Date.UTC(2026, 11, 1) / 1000
  let prev = boardRows(boardContent(base, fmt)), changes = [0, 0, 0, 0]
  for (let t = base + 1; t <= base + 3600; t++) {
    const c = boardContent(t, fmt), rows = boardRows(c)
    rows.forEach((r, i) => {
      if (r !== prev[i]) changes[i]++
    })
    prev = rows
  }
  assert.equal(changes[0], 60)
  // per two-minute train: On time → Boarding → Departed → the next train's On time
  assert.equal(changes[1], 90)
  assert.equal(changes[2], 30)
  assert.equal(changes[3], 30)
})

test("the board's words fit: none overlap on a line and all stay inside the margins, at the widest times", async () => {
  const { boardContent, drawBoard, BOARD_W, BOARD_H } = await import('../../src/features/train/board.ts')
  type T = { s: string; x0: number; x1: number; y: number }
  const texts: T[] = []
  let font = '', align = 'left'
  // a context that records each word's box, sized as Courier Prime sets it (every glyph 0.6 em wide)
  const g = {
    fillStyle: '',
    textBaseline: '',
    set font(v: string) {
      font = v
    },
    get font() {
      return font
    },
    set textAlign(v: string) {
      align = v
    },
    get textAlign() {
      return align
    },
    fillRect() {},
    fillText(s: string, x: number, y: number) {
      const px = Number(/(\d+)px/.exec(font)![1]), w = s.length * 0.6 * px
      const x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x
      texts.push({ s, x0, x1: x0 + w, y })
    },
  }
  const widest = () => '12:58'
  const base = Date.UTC(2026, 11, 14) / 1000 - Date.UTC(2026, 11, 1) / 1000
  // every train, before and while boarding and just after it leaves
  for (let t = base; t < base + 480; t += 20) {
    texts.length = 0
    drawBoard(g as unknown as CanvasRenderingContext2D, boardContent(t, widest), 'mono')
    for (const a of texts) {
      assert.ok(a.x0 >= 47 && a.x1 <= BOARD_W - 47, `"${a.s}" stays inside the margins (${a.x0.toFixed(0)}–${a.x1.toFixed(0)})`)
      assert.ok(a.y > 0 && a.y < BOARD_H)
      for (const b of texts) if (a !== b && Math.abs(a.y - b.y) < 1) assert.ok(a.x1 + 12 <= b.x0 || b.x1 + 12 <= a.x0, `"${a.s}" and "${b.s}" overlap on the line at ${a.y}`)
    }
  }
})

test('the redraw rules: once a second at most, only near and in view, only on a change, and the flips', async () => {
  const { BoardDriver, FLIP_SEC } = await import('../../src/features/train/board.ts')
  const fmt = (ms: number) => new Date(ms).toISOString().slice(11, 16)
  const yes = () => true, no = () => false
  // 00:00:20 on Dec 14: train 0 left at 00:00:00, train 1 leaves at 00:02:00
  const t0 = Date.UTC(2026, 11, 14) / 1000 - Date.UTC(2026, 11, 1) / 1000 + 20
  const d = new BoardDriver(fmt)
  let looked = 0
  const view = () => (looked++, true)
  // far away: nothing, not even the view test
  assert.equal(d.tick(t0, 0, false, view, no), null)
  assert.equal(looked, 0)
  // out of view: nothing drawn, and the view is tested once in that second
  assert.equal(d.tick(t0 + 1, 0, true, () => (looked++, false), no), null)
  assert.equal(d.tick(t0 + 1.5, 0, true, view, no), null)
  assert.equal(looked, 1)
  assert.equal(d.drawn, false)
  // in view: the first draw, with no flip
  const first = d.tick(t0 + 2, 10, true, yes, no)
  assert.ok(first && first.train && d.drawn)
  for (let i = 0; i < 4; i++) assert.equal(d.flip(i, 10), 0)
  // the same text a second later: no redraw
  assert.equal(d.tick(t0 + 3, 11, true, yes, no), null)
  // the minute turns (00:01:00): a redraw that flips the clock's row only
  assert.ok(d.tick(t0 + 40, 12, true, yes, no))
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9
  assert.ok(near(d.flip(0, 12), 1))
  assert.ok(near(d.flip(0, 12 + FLIP_SEC / 2), 0.5))
  assert.equal(d.flip(0, 12 + FLIP_SEC), 0)
  for (let i = 1; i < 4; i++) assert.equal(d.flip(i, 12), 0)
  // boarding starts 39 s before 00:02:00: the next train's row flips
  assert.ok(d.tick(t0 + 61.5, 20, true, yes, no))
  assert.ok(near(d.flip(1, 20), 1))
  // the font arrives: a redraw with no flip
  d.fontsReady()
  assert.ok(d.tick(t0 + 62, 30, true, yes, no))
  for (let i = 0; i < 4; i++) assert.equal(d.flip(i, 30), 0)
  // under reduced motion a change redraws but never flips
  assert.ok(d.tick(t0 + 100.5, 40, true, yes, yes))
  for (let i = 0; i < 4; i++) assert.equal(d.flip(i, 40), 0)
})
