/**
 * A bot that plays the fishing sim the way a person would: it reacts to what it sees after a reaction time, sometimes
 * strikes at a nibble, sometimes misses a telegraph (and then lets go only once the meter turns red), and sometimes
 * ignores the glint. `scripts/fish-sim.mjs` uses it for balance, the dev hook `__codemas.fish.auto(true)` for soak tests.
 * Pure and allocation-free per step.
 */
import { EV, PH, TUNING, type FishState } from './sim'

export type BotProfile = {
  /** Reaction time (s), mean and spread (one standard deviation). */
  reaction: number
  spread: number
  /** The share of nibbles it strikes at (early). */
  nibbleStrike: number
  /** The share of telegraphs it misses (it lets go once the meter is red instead). */
  missWarn: number
  /** The share of casts it aims for the glint (otherwise any depth from 1 to 12 m). */
  glint: number
}

/** fishing.md §12's three players. The nibble, telegraph and glint shares beyond the sloppy one's are this file's. */
export const PROFILES = {
  sloppy: { reaction: 0.45, spread: 0.15, nibbleStrike: 0.3, missWarn: 0.4, glint: 0.4 },
  average: { reaction: 0.3, spread: 0.08, nibbleStrike: 0.12, missWarn: 0.25, glint: 0.6 },
  sharp: { reaction: 0.2, spread: 0.04, nibbleStrike: 0.03, missWarn: 0.19, glint: 0.95 },
} as const satisfies Record<string, BotProfile>

export type Bot = {
  p: BotProfile
  /** What it's doing with the button this step. */
  hold: boolean
  pressed: boolean
  /** A press coming in this many seconds (−1: none). */
  pressIn: number
  /** A change of `hold` to `flipTo` coming in this many seconds (−1: none). */
  flipIn: number
  flipTo: boolean
  /** DROP: the depth it's going for, and whether it has decided to let go. */
  target: number
  letGo: boolean
  /** REEL: it missed this tug's telegraph; the sim was in a tug last step. */
  missed: boolean
  wasTugging: boolean
  phase: number
}

export function createBot(p: BotProfile): Bot {
  return { p, hold: false, pressed: false, pressIn: -1, flipIn: -1, flipTo: false, target: 0, letGo: false, missed: false, wasTugging: false, phase: -1 }
}

function react(b: Bot, rand: () => number): number {
  // Box–Muller: one normal sample from two uniforms
  const u = Math.max(1e-9, rand())
  const g = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand())
  return Math.max(0.08, b.p.reaction + b.p.spread * g)
}

function flip(b: Bot, to: boolean, rand: () => number) {
  b.flipTo = to
  b.flipIn = react(b, rand)
}

/** Decides this step's input from what the sim showed after the last step. Sets `b.hold` and `b.pressed`. */
export function botStep(b: Bot, s: FishState, dt: number, rand: () => number): void {
  b.pressed = false
  if (b.pressIn >= 0) {
    b.pressIn -= dt
    if (b.pressIn < 0) {
      b.pressed = true
      b.pressIn = -1
    }
  }
  if (b.flipIn >= 0) {
    b.flipIn -= dt
    if (b.flipIn < 0) {
      b.hold = b.flipTo
      b.flipIn = -1
    }
  }
  const entered = s.phase !== b.phase
  b.phase = s.phase
  switch (s.phase) {
    case PH.DROP: {
      if (entered) {
        b.hold = false
        b.pressIn = -1
        b.letGo = false
        b.target = rand() < b.p.glint ? s.bandC : 1 + 11 * rand()
        flip(b, true, rand)
      }
      // it lets go a reaction time after the dot passes the point where letting go would land on target
      const sink = s.assist ? TUNING.sinkAssist : TUNING.sink
      if (b.hold && !b.letGo && s.line >= Math.max(TUNING.minSet, b.target - sink * b.p.reaction)) {
        b.letGo = true
        flip(b, false, rand)
      }
      break
    }
    case PH.WAIT: {
      if (entered) {
        b.hold = false
        b.flipIn = -1
      }
      if (s.events & EV.NIBBLE && b.pressIn < 0 && rand() < b.p.nibbleStrike) b.pressIn = react(b, rand)
      break
    }
    case PH.BITE: {
      if (entered && b.pressIn < 0) b.pressIn = react(b, rand)
      break
    }
    case PH.REEL: {
      if (entered) {
        b.missed = false
        b.wasTugging = false
        b.hold = false
        flip(b, true, rand)
      }
      if (s.events & EV.WARN) {
        if (rand() < b.p.missWarn) b.missed = true
        else flip(b, false, rand)
      }
      // a missed telegraph: it notices the red meter
      if (b.missed && b.hold && b.flipIn < 0 && s.tension >= TUNING.red) {
        b.missed = false
        flip(b, false, rand)
      }
      // the tug is over: hold again
      if (b.wasTugging && !s.tugging) flip(b, true, rand)
      // nothing coming and it isn't holding: hold again
      if (!b.hold && b.flipIn < 0 && !s.tugging && !s.warned) flip(b, true, rand)
      b.wasTugging = s.tugging
      break
    }
    default: {
      b.hold = false
      b.flipIn = -1
      b.pressIn = -1
    }
  }
}
