/**
 * The fishing sim (fishing.md §3): a pure, import-free state machine stepped with (hold, pressed, dt, rand). It
 * allocates nothing per step and raises one-shot EV bits that the view and the HUD react to. Every number is in TUNING;
 * `node scripts/fish-sim.mjs` plays it with bots and prints the balance.
 */

export const TUNING = {
  /** Sink speed while holding in DROP (m/s), and under assist. */
  sink: 3.0,
  sinkAssist: 2.2,
  /** The line can't go deeper; from `bottom` down counts as the bottom. */
  maxDepth: 12,
  bottom: 11,
  /** Letting go with less line out than this doesn't set the depth (a tap does nothing). */
  minSet: 0.5,
  /** The glint band's height (m) and the range its centre is drawn from, re-rolled each cast. */
  band: 2.0,
  bandAssist: 3.0,
  bandMin: 4.5,
  bandMax: 10.5,
  /** "Near" the band: within this of it. */
  near: 1.5,
  /** Waits before the bite (s): in the band, near it, elsewhere. */
  waitIn: [1.2, 2.6],
  waitNear: [2.5, 4.5],
  waitFar: [4, 7],
  /** After an early or late strike, or an escape: wait again at the same depth. */
  rewait: [1.5, 3],
  /** Nibbles before the bite: 0, 1, 2 with these odds; each a dip of `nibbleLen`, starts `nibbleGap` + len apart. */
  nibbleOdds: [0.35, 0.45, 0.2],
  nibbleLen: 0.25,
  nibbleGap: 0.6,
  /** The last nibble ends at least this long before the bite; the first starts no sooner than `nibbleFrom`. */
  nibbleLead: 0.5,
  nibbleFrom: 0.35,
  /** The strike window (s): normal, first catch ever, assist. */
  strike: 0.9,
  strikeFirst: 2.0,
  strikeAssist: 1.4,
  /** Catch odds at the bite as [gift, boot] (fish is the rest): in the band, near, elsewhere, at the bottom. */
  oddsIn: [0.88, 0.06],
  oddsNear: [0.8, 0.1],
  oddsFar: [0.72, 0.16],
  oddsBottom: [0.5, 0.35],
  /** Reel speed while holding (m/s), slower for a boot. 2.2, not the design's 2.0: with reaction-time bots 2.0 gave the average player 18.6 s loops (target 13–18). */
  reel: 2.2,
  reelBoot: 1.2,
  /** Line paid out while released (m/s): during a tug, otherwise. */
  payTug: 0.9,
  payIdle: 0.3,
  /** The catch escapes once the line is this much longer than the set depth. */
  escape: 3,
  /** Tension follows dT/dt = k·(target − T): k rising, falling. */
  kUp: 3.0,
  kDown: 4.0,
  /** Tension targets: holding, holding in a tug (× strength), released in a tug (× strength), released. */
  tHold: 0.5,
  tHoldTug: 1.2,
  tFreeTug: 0.55,
  tFree: 0.08,
  /** Red starts here; the line snaps after this long in the red without a break (assist: longer). */
  red: 0.9,
  snap: 0.45,
  snapAssist: 0.8,
  /** Gift tugs: gap and length ranges (s), telegraphed this long ahead (assist: longer); the first not before tugFirst. */
  tugGap: [1.1, 2.4],
  tugLen: [0.6, 1.0],
  tugWarn: 0.45,
  tugWarnAssist: 0.7,
  tugFirst: 0.8,
  /** Fish tugs: gap and length scaled, and their strength. */
  fishGap: 0.6,
  fishLen: 0.6,
  fishStrength: 0.9,
  /** Quality: perfect never red, great under this long in the red in total, ok otherwise. */
  great: 0.2,
  /** Assist turns on after this many failures in a row, and off after landing anything. */
  assistAfter: 2,
} as const

export const PH = { DROP: 0, WAIT: 1, BITE: 2, REEL: 3, LANDED: 4 } as const
export const KIND = { GIFT: 0, BOOT: 1, FISH: 2 } as const
export const EV = {
  SET: 1,
  NIBBLE: 2,
  BITE: 4,
  HOOKED: 8,
  EARLY: 16,
  LATE: 32,
  WARN: 64,
  TUG: 128,
  SNAP: 256,
  ESCAPE: 512,
  LANDED: 1024,
} as const
/** The failures (each counts toward assist). */
export const EV_FAIL = EV.EARLY | EV.LATE | EV.SNAP | EV.ESCAPE

export type FishState = {
  /** PH */
  phase: number
  /** Seconds in this phase. */
  t: number
  /** The set depth (m); 0 until set. */
  depth: number
  /** Line out (m): the lure's depth. */
  line: number
  /** The glint band: centre (re-rolled each cast) and its current ends (wider under assist). */
  bandC: number
  bandLo: number
  bandHi: number
  /** WAIT: when the bite comes (s into the phase), nibbles still to come, when the next one starts, when the dip ends. */
  waitFor: number
  nibbles: number
  nextNibble: number
  nibbleEnd: number
  /** BITE: the strike window (s). */
  window: number
  /** REEL: line tension 0..~1.2, time in the red without a break, and in total. */
  tension: number
  red: number
  redTotal: number
  /** REEL: the next tug's start and end (s into the phase), whether its telegraph has fired, whether it's on. */
  tugAt: number
  tugEnd: number
  warned: boolean
  tugging: boolean
  strength: number
  /** KIND of what's on the line (set at the bite), and the landed catch's quality (0 ok, 1 great, 2 perfect). */
  kind: number
  quality: 0 | 1 | 2
  assist: boolean
  /** Failures in a row. */
  fails: number
  firstEver: boolean
  /** For the view: how far the bobber is pulled under (0..1), and how hard the rod shakes (0..1). */
  dip: number
  shake: number
  /** The EV bit of the last failure, 0 once something lands. */
  lastFail: number
  /** EV bits raised by the last step. */
  events: number
}

const T = TUNING
const range = (r: readonly [number, number] | readonly number[], u: number) => r[0] + (r[1] - r[0]) * u

function toDrop(s: FishState, rand: () => number) {
  s.phase = PH.DROP
  s.t = 0
  s.depth = 0
  s.line = 0
  s.bandC = range([T.bandMin, T.bandMax], rand())
  s.tension = T.tFree
  s.red = 0
  s.redTotal = 0
  s.tugging = false
  s.warned = false
  s.dip = 0
  s.shake = 0
}

function setBand(s: FishState) {
  const half = (s.assist ? T.bandAssist : T.band) / 2
  s.bandLo = s.bandC - half
  s.bandHi = s.bandC + half
}

/** Where the set depth sits relative to the band: 0 in it, 1 near it, 2 elsewhere. */
export function zone(s: FishState, depth = s.depth): 0 | 1 | 2 {
  if (depth >= s.bandLo && depth <= s.bandHi) return 0
  if (depth >= s.bandLo - T.near && depth <= s.bandHi + T.near) return 1
  return 2
}

function startWait(s: FishState, waitFor: number, rand: () => number) {
  s.phase = PH.WAIT
  s.t = 0
  s.line = s.depth
  s.waitFor = waitFor
  s.tension = T.tFree
  s.red = 0
  s.tugging = false
  s.warned = false
  s.shake = 0
  const r = rand()
  let n = r < T.nibbleOdds[0] ? 0 : r < T.nibbleOdds[0] + T.nibbleOdds[1] ? 1 : 2
  const latest = waitFor - T.nibbleLead - T.nibbleLen
  const step = T.nibbleLen + T.nibbleGap
  if (latest < T.nibbleFrom) n = 0
  else if (n === 2 && latest - T.nibbleFrom < step) n = 1
  s.nibbles = n
  s.nibbleEnd = 0
  const u = rand()
  s.nextNibble = n === 0 ? Infinity : n === 1 ? range([T.nibbleFrom, latest], u) : range([T.nibbleFrom, latest - step], u)
}

function fail(s: FishState, bit: number) {
  s.events |= bit
  s.lastFail = bit
  s.fails++
  if (s.fails >= T.assistAfter) s.assist = true
}

function tugGap(s: FishState, rand: () => number) {
  return range(T.tugGap, rand()) * (s.kind === KIND.FISH ? T.fishGap : 1)
}
function tugLen(s: FishState, rand: () => number) {
  return range(T.tugLen, rand()) * (s.kind === KIND.FISH ? T.fishLen : 1)
}

export function createFish(o: { assist?: boolean; firstEver?: boolean }, rand: () => number): FishState {
  const s: FishState = {
    phase: PH.DROP,
    t: 0,
    depth: 0,
    line: 0,
    bandC: 7.5,
    bandLo: 6.5,
    bandHi: 8.5,
    waitFor: 0,
    nibbles: 0,
    nextNibble: Infinity,
    nibbleEnd: 0,
    window: T.strike,
    tension: T.tFree,
    red: 0,
    redTotal: 0,
    tugAt: Infinity,
    tugEnd: Infinity,
    warned: false,
    tugging: false,
    strength: 1,
    kind: KIND.GIFT,
    quality: 0,
    assist: !!o.assist,
    fails: o.assist ? T.assistAfter : 0,
    firstEver: !!o.firstEver,
    dip: 0,
    shake: 0,
    lastFail: 0,
    events: 0,
  }
  toDrop(s, rand)
  setBand(s)
  return s
}

/** After the reveal (or a reset): back to DROP with a slack line and a new glint. */
export function nextCast(s: FishState, rand: () => number): void {
  toDrop(s, rand)
  setBand(s)
}

/** The catch odds at the bite for a depth zone, as gift and boot shares (fish is the rest). */
function odds(s: FishState): readonly number[] {
  const z = zone(s)
  if (z === 0) return T.oddsIn
  if (s.depth >= T.bottom) return T.oddsBottom
  return z === 1 ? T.oddsNear : T.oddsFar
}

export function stepFish(s: FishState, hold: boolean, pressed: boolean, dt: number, rand: () => number): void {
  s.events = 0
  s.t += dt
  setBand(s)
  switch (s.phase) {
    case PH.DROP: {
      if (hold) s.line = Math.min(T.maxDepth, s.line + (s.assist ? T.sinkAssist : T.sink) * dt)
      else if (s.line >= T.minSet) {
        s.depth = s.line
        s.events |= EV.SET
        const z = zone(s)
        startWait(s, range(z === 0 ? T.waitIn : z === 1 ? T.waitNear : T.waitFar, rand()), rand)
      }
      break
    }
    case PH.WAIT: {
      if (s.t >= s.nextNibble) {
        s.events |= EV.NIBBLE
        s.nibbleEnd = s.nextNibble + T.nibbleLen
        s.nibbles--
        if (s.nibbles > 0) {
          const lo = s.nextNibble + T.nibbleLen + T.nibbleGap
          const latest = s.waitFor - T.nibbleLead - T.nibbleLen
          s.nextNibble = lo + Math.max(0, latest - lo) * rand()
        } else s.nextNibble = Infinity
      }
      s.dip = s.t < s.nibbleEnd ? 0.35 * Math.sin((Math.PI * (s.t - (s.nibbleEnd - T.nibbleLen))) / T.nibbleLen) : 0
      if (pressed) {
        fail(s, EV.EARLY)
        startWait(s, range(T.rewait, rand()), rand)
        s.dip = 0
        break
      }
      if (s.t >= s.waitFor) {
        s.phase = PH.BITE
        s.t = 0
        s.events |= EV.BITE
        s.window = s.firstEver ? T.strikeFirst : s.assist ? T.strikeAssist : T.strike
        if (s.firstEver) s.kind = KIND.GIFT
        else {
          const o = odds(s)
          const r = rand()
          s.kind = r < o[0] ? KIND.GIFT : r < o[0] + o[1] ? KIND.BOOT : KIND.FISH
        }
      }
      break
    }
    case PH.BITE: {
      s.dip = Math.min(1, s.t / 0.08)
      if (pressed) {
        s.phase = PH.REEL
        s.t = 0
        s.events |= EV.HOOKED
        s.line = s.depth
        s.tension = 0.3
        s.red = 0
        s.redTotal = 0
        s.warned = false
        s.tugging = false
        s.strength = s.kind === KIND.FISH ? T.fishStrength : 1
        if (s.kind === KIND.BOOT) s.tugAt = s.tugEnd = Infinity
        else {
          s.tugAt = Math.max(T.tugFirst, tugGap(s, rand))
          s.tugEnd = s.tugAt + tugLen(s, rand)
        }
      } else if (s.t >= s.window) {
        fail(s, EV.LATE)
        startWait(s, range(T.rewait, rand()), rand)
        s.dip = 0
      }
      break
    }
    case PH.REEL: {
      s.dip = 0.25
      const warn = s.assist ? T.tugWarnAssist : T.tugWarn
      if (!s.warned && s.t >= s.tugAt - warn) {
        s.warned = true
        s.events |= EV.WARN
      }
      if (!s.tugging && s.t >= s.tugAt) {
        s.tugging = true
        s.events |= EV.TUG
      }
      if (s.tugging && s.t >= s.tugEnd) {
        s.tugging = false
        s.warned = false
        s.tugAt = s.tugEnd + tugGap(s, rand)
        s.tugEnd = s.tugAt + tugLen(s, rand)
      }
      s.shake = s.tugging ? 1 : s.warned ? Math.min(1, Math.max(0, 1 - (s.tugAt - s.t) / warn)) : 0
      if (hold) s.line -= (s.kind === KIND.BOOT ? T.reelBoot : T.reel) * dt
      else s.line += (s.tugging ? T.payTug : T.payIdle) * dt
      const target = hold ? (s.tugging ? T.tHoldTug * s.strength : T.tHold) : s.tugging ? T.tFreeTug * s.strength : T.tFree
      const k = target > s.tension ? T.kUp : T.kDown
      s.tension += (target - s.tension) * (1 - Math.exp(-k * dt))
      if (s.tension >= T.red) {
        s.red += dt
        s.redTotal += dt
      } else s.red = 0
      if (s.red >= (s.assist ? T.snapAssist : T.snap)) {
        fail(s, EV.SNAP)
        toDrop(s, rand)
        setBand(s)
        break
      }
      if (s.line > s.depth + T.escape) {
        fail(s, EV.ESCAPE)
        startWait(s, range(T.rewait, rand()), rand)
        s.dip = 0
        break
      }
      if (s.line <= 0) {
        s.phase = PH.LANDED
        s.t = 0
        s.line = 0
        s.events |= EV.LANDED
        s.quality = s.redTotal <= 0 ? 2 : s.redTotal < T.great ? 1 : 0
        s.fails = 0
        s.assist = false
        s.lastFail = 0
        s.tugging = false
        s.warned = false
        s.shake = 0
        s.dip = 0
        s.tension = T.tFree
        if (s.kind === KIND.GIFT) s.firstEver = false
        setBand(s)
      }
      break
    }
    default:
      break
  }
}
