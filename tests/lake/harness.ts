/**
 * The lake's simulations, shared by scripts/fish-sim.mjs (which prints them) and tests/lake (which asserts on them).
 * Pure: the sim, the bot, the pile rules and the slots, with the real tree geometry for the slots.
 */
import { createFish, stepFish, nextCast, EV, PH, KIND } from '../../src/features/lake/sim'
import { createBot, botStep, PROFILES } from '../../src/features/lake/bot'
import { chooseSlot, rollGolden, pickWrap, rng, emptyPile, pileCount, GOLDEN_CAP, GOLDEN_PER_PLAYER, PILE_CAP, seedPile, fakeDelay } from '../../src/features/lake/lakePile'
import { buildSlots, radialSpan, overlap, laneDistance, LANE, R_IN, R_OUT } from '../../src/features/lake/slots'
import type { LakeGift, Pile } from '../../src/features/lake/types'
import { groundHeight, rampPoint, RAMP } from '../../src/world/shape'

export type Balance = {
  landedShare: number
  landedPerBite: number
  loop: number
  mix: number[]
  fail: { early: number; late: number; snap: number; escape: number }
  quality: number[]
  assistShare: number
  depth: number
  reel: number
}

/** `attempts` outcomes (a landing or a failure) for a bot profile; the reveal takes 0.6 + 2.8 s and isn't skipped. */
export function balance(name: keyof typeof PROFILES, attempts: number, seed: number): Balance {
  const R = rng(seed * 7919 + name.length * 31)
  const s = createFish({}, R)
  const b = createBot(PROFILES[name])
  const dt = 1 / 60
  let time = 0
  let done = 0
  let landed = 0
  let bites = 0
  let reveal = 0
  let assistT = 0
  let depthSum = 0
  let sets = 0
  let reelSum = 0
  let reelStart = 0
  const mix = [0, 0, 0]
  const quality = [0, 0, 0]
  const fail = { early: 0, late: 0, snap: 0, escape: 0 }
  while (done < attempts) {
    time += dt
    if (s.assist) assistT += dt
    if (s.phase === PH.LANDED) {
      reveal -= dt
      if (reveal <= 0) nextCast(s, R)
      continue
    }
    botStep(b, s, dt, R)
    stepFish(s, b.hold, b.pressed, dt, R)
    const e = s.events
    if (e & EV.SET) {
      depthSum += s.depth
      sets++
    }
    if (e & EV.BITE) bites++
    if (e & EV.HOOKED) reelStart = time
    if (e & EV.LANDED) {
      landed++
      done++
      mix[s.kind]++
      quality[s.quality]++
      reveal = 0.6 + 2.8
      reelSum += time - reelStart
    }
    if (e & EV.EARLY) (fail.early++, done++)
    if (e & EV.LATE) (fail.late++, done++)
    if (e & EV.SNAP) (fail.snap++, done++)
    if (e & EV.ESCAPE) (fail.escape++, done++)
  }
  return {
    landedShare: landed / done,
    landedPerBite: landed / Math.max(1, bites),
    loop: time / Math.max(1, landed),
    mix: mix.map((n) => n / Math.max(1, landed)),
    fail: { early: fail.early / done, late: fail.late / done, snap: fail.snap / done, escape: fail.escape / done },
    quality: quality.map((n) => n / Math.max(1, landed)),
    assistShare: assistT / time,
    depth: depthSum / Math.max(1, sets),
    reel: reelSum / Math.max(1, landed),
  }
}

/** fishing.md §12's targets for a profile's run: the ones it misses. */
export function BALANCE_TARGETS(name: string, r: Balance): string[] {
  const out: string[] = []
  const pct = (x: number) => `${(100 * x).toFixed(1)}%`
  if (name === 'average') {
    if (r.landedShare < 0.8 || r.landedShare > 0.9) out.push(`lands ${pct(r.landedShare)}, wanted 80–90%`)
    if (r.loop < 13 || r.loop > 18) out.push(`loop ${r.loop.toFixed(1)} s, wanted 13–18 s`)
    if (r.mix[KIND.GIFT] < 0.78 || r.mix[KIND.GIFT] > 0.84) out.push(`gifts ${pct(r.mix[KIND.GIFT])} of catches, wanted 78–84%`)
  }
  if (name === 'sloppy' && r.landedShare < 0.55) out.push(`lands ${pct(r.landedShare)}, wanted at least 55%`)
  if (name === 'sharp') {
    if (r.landedShare < 0.95) out.push(`lands ${pct(r.landedShare)}, wanted at least 95%`)
    if (r.quality[2] < 0.5 || r.quality[2] > 0.7) out.push(`perfect ${pct(r.quality[2])} of landings, wanted about 60%`)
  }
  return out
}

/**
 * Three players fish for `hours` at different rates and a newcomer joins 15 minutes before the end, through the pure
 * rules (the server's `catch_gift` mirrors them). Three slots stay avoided throughout, like slots near an unsolved hide.
 */
export function pileRun(hours: number, seed = 3) {
  const R = rng(seed)
  const players = [
    { id: 'u-ada', coat: '#c8213a', every: 14, next: 3 },
    { id: 'u-bo', coat: '#2b4f9e', every: 23, next: 9 },
    { id: 'u-cy', coat: '#3c7d3c', every: 41, next: 20 },
    { id: 'u-new', coat: '#7b2d8f', every: 50, next: hours * 3600 - 15 * 60 },
  ]
  const avoid = [5, 17, 33]
  const pile: Pile = emptyPile()
  const errors: string[] = []
  let catches = 0
  let replaced = 0
  let newcomerFirst: LakeGift | null = null
  const end = hours * 3600
  for (let t = 0; t < end; t += 1) {
    for (const p of players) {
      if (t < p.next) continue
      p.next = t + p.every * (0.7 + 0.6 * R())
      const counts = new Map<string, number>()
      for (const g of pile) if (g) counts.set(g.userId, (counts.get(g.userId) ?? 0) + 1)
      const top = Math.max(0, ...counts.values())
      const pick = chooseSlot(pile, avoid)
      if (!pick) {
        errors.push(`no slot at t ${t}`)
        continue
      }
      if (avoid.includes(pick.slot)) errors.push(`a catch landed in avoided slot ${pick.slot}`)
      if (pick.replaced) {
        replaced++
        if ((counts.get(pick.replaced.userId) ?? 0) !== top) errors.push(`replaced ${pick.replaced.userId}'s gift, who isn't the top holder`)
      } else if (pileCount(pile) >= PILE_CAP) errors.push('a new slot past the cap')
      const quality = Math.min(2, Math.floor(R() * 3)) as 0 | 1 | 2
      const gift: LakeGift = {
        slot: pick.slot,
        userId: p.id,
        username: p.id.slice(2),
        coat: p.coat,
        wrap: pickWrap(p.coat, R(), R()),
        golden: rollGolden(pile, p.id, quality, catches % 5 ? 'poi-1' : 'tarn-1', R()),
        hole: 'poi-1',
        caughtAt: t * 1000,
      }
      pile[pick.slot] = gift
      catches++
      if (p.id === 'u-new' && !newcomerFirst) newcomerFirst = gift
      const n = pileCount(pile)
      if (n > PILE_CAP) errors.push(`count ${n} past the cap`)
      let golden = 0
      const goldenBy = new Map<string, number>()
      pile.forEach((g, i) => {
        if (g && g.slot !== i) errors.push(`slot ${i} holds a gift for slot ${g.slot}`)
        if (g?.golden) {
          golden++
          goldenBy.set(g.userId, (goldenBy.get(g.userId) ?? 0) + 1)
        }
      })
      if (golden > GOLDEN_CAP) errors.push(`${golden} golden gifts`)
      for (const [who, k] of goldenBy) if (k > GOLDEN_PER_PLAYER) errors.push(`${who} has ${k} golden gifts`)
    }
  }
  if (!newcomerFirst) errors.push("the newcomer's first gift never landed")
  else if (pile[newcomerFirst.slot] !== newcomerFirst) errors.push("the newcomer's first gift was replaced")
  const byPlayer: Record<string, number> = {}
  for (const g of pile) if (g) byPlayer[g.userId] = (byPlayer[g.userId] ?? 0) + 1
  return { pile, errors, catches, replaced, count: pileCount(pile), golden: pile.filter((g) => g?.golden).length, byPlayer }
}

/** Replays, the seed and the fake delays are deterministic. */
export function determinism(): string[] {
  const errors: string[] = []
  if (JSON.stringify(pileRun(0.5, 7).pile) !== JSON.stringify(pileRun(0.5, 7).pile)) errors.push('pile replays differ')
  const now = Date.UTC(2026, 11, 16, 20)
  const d1 = Date.UTC(2026, 11, 14, 17)
  if (JSON.stringify(seedPile(3, now, d1)) !== JSON.stringify(seedPile(3, now, d1))) errors.push('seedPile differs')
  for (let k = 0; k < 20; k++) if (fakeDelay(k) !== fakeDelay(k)) errors.push(`fakeDelay(${k}) differs`)
  return errors
}

export const strutAngle = (): number => rampPoint(0.5 / RAMP.segments).angle

/** The slots against the trunk, the strut lane and each other. */
export function slotCheck() {
  const strut = strutAngle()
  const slots = buildSlots(groundHeight, strut)
  const errors: string[] = []
  let rMin = Infinity
  let rMax = 0
  let lane = Infinity
  let worst = 0
  if (slots.length !== PILE_CAP) errors.push(`${slots.length} slots`)
  for (const s of slots) {
    if (s.i !== slots.indexOf(s)) errors.push(`slot ${s.i} out of order`)
    const [lo, hi] = radialSpan(s)
    rMin = Math.min(rMin, lo)
    rMax = Math.max(rMax, hi)
    if (lo < R_IN) errors.push(`slot ${s.i} reaches r ${lo.toFixed(2)}, inside the trunk margin`)
    if (hi > R_OUT) errors.push(`slot ${s.i} reaches r ${hi.toFixed(2)}`)
    const ld = laneDistance(s.x, s.z, strut)
    lane = Math.min(lane, ld)
    if (ld < LANE) errors.push(`slot ${s.i} is ${ld.toFixed(2)} m from the strut line`)
    for (const k of s.supports) if (k >= s.i) errors.push(`slot ${s.i} rests on a later slot ${k}`)
  }
  for (let a = 0; a < slots.length; a++)
    for (let b = a + 1; b < slots.length; b++) {
      if (slots[a].layer || slots[b].layer) continue
      const o = overlap(slots[a], slots[b])
      worst = Math.max(worst, o)
      if (o > 0.05) errors.push(`slots ${a} and ${b} overlap by ${(o * 100).toFixed(1)} cm`)
    }
  return { count: slots.length, rMin, rMax, lane, overlap: worst, errors, slots }
}
