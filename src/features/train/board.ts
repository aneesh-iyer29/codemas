/**
 * Codemas Central's departure board (train.md §5.4, §7.3): what it says at rail time t, as plain data, and the drawing
 * of that onto its canvas. The board is a pure function of t, so every client shows the same train at the same moment.
 *
 * The next train leaves Central at even minutes (train k at t ≡ 120 k mod 480). Its status reads "On time" until it
 * arrives (39 s before it leaves), then "Boarding", blinking at 1 Hz in the last 10 s, then "Departed" for 3 s before
 * the board moves on to the next. "Calling at" lists every stop with its arrival time, floored to the minute.
 */
import { HEADWAY, PERIOD, STOPS, TRAINS, EPOCH_MS } from '../../world/rail/timetable'
import { TRAIN_NAMES } from './rules'

/** How long "Departed" stays up after a train leaves, in seconds. */
export const DEPARTED_SEC = 3
/** "Boarding" blinks at 1 Hz for this long before the train leaves. */
export const BLINK_SEC = 10
/** Central's dwell: "Boarding" covers it. */
const CENTRAL_DWELL = PERIOD - STOPS[0].arr

export type BoardStatus = 'On time' | 'Boarding' | 'Departed'

export interface BoardContent {
  /** The local clock in the header. */
  clock: string
  /** The train on the board. */
  k: number
  time: string
  train: string
  status: BoardStatus
  /** Every stop it calls at, in order, back to Central. */
  calling: { name: string; time: string }[]
  /** The next three departures after it. */
  then: string[]
}

export const BOARD_TITLE = 'Departures'
export const BOARD_HERITAGE = ['North Pole Express', 'Heritage platform', 'Not in service'] as const

const mod = (a: number, n: number) => ((a % n) + n) % n

/** A local wall-clock time as h:mm on a 12-hour dial, with no am or pm: 12:06, 9:58. */
export function localClock(ms: number): string {
  const d = new Date(ms)
  const h = d.getHours() % 12 || 12
  const m = d.getMinutes()
  return `${h}:${m < 10 ? '0' : ''}${m}`
}

/**
 * The train on the board at t and the seconds until it leaves Central: the next to leave, or one that left under
 * DEPARTED_SEC ago (then `until` is 0 or negative). Allocation-free, for the per-frame blink.
 */
export function shownTrain(t: number, out = { k: 0, until: 0 }): { k: number; until: number } {
  out.until = Infinity
  for (let i = 0; i < TRAINS; i++) {
    let u = mod(HEADWAY * i - t, PERIOD)
    if (u === 0) u = PERIOD
    const shown = u > PERIOD - DEPARTED_SEC ? u - PERIOD : u
    if (shown < out.until) {
      out.until = shown
      out.k = i
    }
  }
  return out
}

/** Whether "Boarding" is on its off beat at t: it blinks at 1 Hz (half a second each way) for its last BLINK_SEC. */
export function boardBlinkOff(t: number, st = shownTrain(t)): boolean {
  return st.until > 0 && st.until <= BLINK_SEC && Math.floor(st.until * 2) % 2 === 1
}

/** The board at rail time t (seconds since EPOCH_MS). `fmt` formats a wall-clock time (local by default). */
export function boardContent(t: number, fmt: (ms: number) => string = localClock): BoardContent {
  const { k, until } = shownTrain(t)
  const dep = t + until
  const at = (sec: number) => fmt(EPOCH_MS + Math.floor(sec) * 1000)
  const status: BoardStatus = until <= 0 ? 'Departed' : until <= CENTRAL_DWELL ? 'Boarding' : 'On time'
  const calling: BoardContent['calling'] = []
  for (let n = 1; n <= STOPS.length; n++) {
    const s = STOPS[n % STOPS.length]
    calling.push({ name: s.name, time: at(dep + s.arr) })
  }
  return {
    clock: at(t),
    k,
    time: at(dep),
    train: TRAIN_NAMES[k],
    status,
    calling,
    then: [1, 2, 3].map((n) => at(dep + HEADWAY * n)),
  }
}

/** Everything the canvas shows (the blink aside): the board redraws only when this changes. */
export function boardKey(c: BoardContent): string {
  return [c.clock, c.time, c.train, c.status, c.then.join(','), c.calling.map((r) => r.time).join(',')].join('|')
}

/**
 * The rows that "flip" for 0.12 s when a value in them changes (train.md §5.4): the clock, the next train, the
 * calling-at times and the trains after. `boardRows` gives each one's text in this order, to compare draw to draw.
 */
export function boardRows(c: BoardContent): string[] {
  return [c.clock, [c.time, c.train, c.status].join('|'), c.calling.map((r) => r.time).join(','), c.then.join(',')]
}
export const FLIP_SEC = 0.12

// ---- drawing ----------------------------------------------------------------------------------------------------------

/** The canvas: 3:1 like the board (12 × 4 m). */
export const BOARD_W = 1536
export const BOARD_H = 512
const AMBER = '#ffb53a'
const DIM = '#a8742a'
const PAD = 48
/** Where the status word sits, as fractions of the canvas (u0, v0, u1, v1 with v from the top), for the blink's shutter. */
export const STATUS_BOX = { x0: 1176 / BOARD_W, y0: 92 / BOARD_H, x1: (BOARD_W - PAD + 8) / BOARD_W, y1: 152 / BOARD_H }
/** Each `boardRows` row's band on the canvas, in px from the top: what its flip covers (never a rule). */
export const ROW_BANDS: readonly { y0: number; y1: number }[] = [
  { y0: 22, y1: 78 },
  { y0: 92, y1: 154 },
  { y0: 214, y1: 392 },
  { y0: 400, y1: 444 },
]
/** The text baselines inside each band, and the rules' rows, for the tests. */
export const BOARD_LAYOUT = { baselines: [[64], [140], [246, 290, 334, 378], [430]], px: [46, 44, 32, 34], rules: [[82, 85], [450, 452]] }

/** Draws the board onto a 2D context of BOARD_W × BOARD_H: amber Courier Prime on black, in columns. */
export function drawBoard(g: CanvasRenderingContext2D, c: BoardContent, mono: string): void {
  g.fillStyle = '#0b0906'
  g.fillRect(0, 0, BOARD_W, BOARD_H)
  const text = (s: string, x: number, y: number, px: number, color = AMBER, align: CanvasTextAlign = 'left') => {
    g.font = `700 ${px}px ${mono}`
    g.fillStyle = color
    g.textAlign = align
    g.textBaseline = 'alphabetic'
    g.fillText(s, x, y)
  }
  // header: the title, and the local clock on the right
  text(BOARD_TITLE, PAD, 64, 46)
  text(c.clock, BOARD_W - PAD, 64, 46, AMBER, 'right')
  g.fillStyle = DIM
  g.fillRect(PAD, 82, BOARD_W - 2 * PAD, 3)
  // the next train, in columns: time, train, all stops, track, status
  const y1 = 140
  text(c.time, PAD, y1, 44)
  text(c.train, PAD + 190, y1, 44)
  text('All stops', PAD + 520, y1, 44)
  text('Track 1', PAD + 830, y1, 44)
  text(c.status, BOARD_W - PAD, y1, 44, AMBER, 'right')
  // calling at: twelve stops in three columns of four
  text('Calling at', PAD, 200, 32, DIM)
  const colW = (BOARD_W - 2 * PAD) / 3
  c.calling.forEach((r, i) => {
    const col = Math.floor(i / 4), row = i % 4
    const x = PAD + col * colW, y = 246 + row * 44
    text(r.name, x, y, 32)
    text(r.time, x + colW - 24, y, 32, AMBER, 'right')
  })
  text(`Then ${c.then.join(', ')}`, PAD, 430, 34)
  g.fillStyle = DIM
  g.fillRect(PAD, 450, BOARD_W - 2 * PAD, 2)
  text(BOARD_HERITAGE[0], PAD, 494, 32, DIM)
  text(BOARD_HERITAGE[1], PAD + 520, 494, 32, DIM)
  text(BOARD_HERITAGE[2], BOARD_W - PAD, 494, 32, DIM, 'right')
}

// ---- the redraw rules ------------------------------------------------------------------------------------------------

/**
 * The board's redraw rules (build-central.md change 8), kept pure for the tests: DepartureBoard.tsx calls `tick` each
 * frame. It redraws at most once a rail second, only while the camera is near and the board in view, and only when the
 * text changes (the minute, the status, the next train). A redraw flips each row whose value changed, except the first
 * one, one for the font's arrival, and any under reduced motion.
 */
export class BoardDriver {
  private sec = -1
  private key = ''
  private rows: string[] = []
  private fonts = false
  private readonly until = ROW_BANDS.map(() => 0)
  private readonly fmt: (ms: number) => string
  constructor(fmt: (ms: number) => string = localClock) {
    this.fmt = fmt
  }

  /** The board's font has loaded: the next tick in view redraws, with no flip. */
  fontsReady(): void {
    this.fonts = true
    this.key = ''
    this.sec = -1
    this.rows = []
  }

  /** One frame at rail time `t` and clock `now` (s): the text to draw now, or null. `inView` runs once a second. */
  tick(t: number, now: number, near: boolean, inView: () => boolean, reduced: () => boolean): BoardContent | null {
    if (!near) return null
    const sec = Math.floor(t)
    if (sec === this.sec) return null
    this.sec = sec
    if (!inView()) return null
    const c = boardContent(t, this.fmt)
    const key = boardKey(c) + (this.fonts ? '' : '~')
    if (key === this.key) return null
    this.key = key
    const rows = boardRows(c)
    if (this.rows.length && !reduced()) rows.forEach((r, i) => {
      if (r !== this.rows[i]) this.until[i] = now + FLIP_SEC
    })
    this.rows = rows
    return c
  }

  /** Whether anything has been drawn yet (the blink's shutter waits for it). */
  get drawn(): boolean {
    return this.key !== ''
  }

  /** How much of row `i`'s flip bar is left at `now`: 1 as it starts, 0 once gone. */
  flip(i: number, now: number): number {
    return Math.max(0, Math.min(1, (this.until[i] - now) / FLIP_SEC))
  }
}
