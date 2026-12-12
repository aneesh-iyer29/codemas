/**
 * The `fish` activity's lazy module (fishing.md §1–3, build-lake.md change 4): seated at a hole, drop, wait, strike and
 * reel with `input.primary` (Space, the touch button, or the left button while the pointer is locked). A landed gift goes
 * to the pile the moment it leaves the water; the reveal card follows.
 */
import * as THREE from 'three'
import { aim, forEachRemote, kernel, loadProgress, prefersReducedMotion, saveProgress, worldNow } from '../../activity'
import type { ActivityCtx, ActivityInput, ActivityModule, ActPresence, CameraOut, HudPatch, PoseOut } from '../../activity'
import { useGame } from '../../lib/store'
import { DEFAULT_AVATAR } from '../../lib/types'
import { createFish, EV, KIND, nextCast, PH, stepFish, TUNING, type FishState } from './sim'
import { botStep, createBot, PROFILES } from './bot'
import { fishingHoles, holeById, type FishHole } from './holes'
import { CATCH_GAP_MS, lakeApi } from './api'
import { applyChange, isMine, pileLine, usePile } from './pileStore'
import { pickWrap, REVEAL_CODE, wrapName } from './lakePile'
import { currentAvoid } from './avoid'
import { callout, run, useFishUi, type Card } from './run'
import type { CatchResult } from './types'
import { FishingHud } from './FishingHud'
import { FishingRig } from './rig'
import { pileSlots } from './avoid'
import { cutBlockers, cutShot } from './cutaway'
import { pileLand, pileView } from './pileView'

type Params = { hole?: string }
/**
 * The lake's saved progress. `owed`: the first gift's cutaway was put off (its answer came late: see endReveal), so the
 * next gift has it, on this device or another, after a reload too.
 */
type Progress = { v: 1; gifts: number; boots: number; fish: number; owed?: true }

const DEG = Math.PI / 180
const PITCH0 = -32 * DEG
const YAW_RANGE = 60 * DEG
const PITCH_MIN = -70 * DEG
const PITCH_MAX = 10 * DEG
const IDLE = 90
const GRACE = 0.6
/** The pitch a seated fisher reports: the 'fish' remote view's. */
const SEAT_PITCH = -0.4
const FISH_NAMES: [string, string][] = [
  ['A little arctic char.', 'You let it go.'],
  ['A speckled trout.', 'You let it go.'],
  ['A tiny perch.', 'You let it go.'],
]

/** The first-catch cutaway (fishing.md §3, §7): how long it lasts (s), its caption, how long the gift waits to land. */
const CUT_SECONDS = 2
const CUT_CAPTION = 'Your gift is under the tree'
const CUT_LAND = 0.45
/**
 * Seconds into the cutaway (-1: none), whether this reveal has the first-gift cutaway (your first gift ever, or the next
 * gift when that one put it off), and where the cutaway looks.
 */
let cut = -1
let firstGift = false
/**
 * The progress load (`progGen`) the first gift was decided under: only that load's progress gets or spends its cutaway,
 * not one loaded before its card ends for another player signing in (another tab), or the same one out and back in.
 */
let firstGen = 0
/**
 * While the first-gift cutaway is owed, the first gifts that went without it: `putOff`, those whose cards ended with no
 * answer yet (endReveal); `owedEarned`, whether one has landed, or it was owed when the progress was read. Once every
 * one in `putOff` is refused and none has landed, nothing was owed after all, as no refused first gift owes it. Both
 * are forgotten when it's spent, and with the progress (loadProg).
 */
const putOff = new Set<number>()
let owedEarned = false
const cutEye = new THREE.Vector3()
const cutTarget = new THREE.Vector3()
const cutBlock: number[] = []

/** The presence's `n`, reused: [v] (fishing.md §6). */
const PRESENCE_N = [0]
/** What came up, as the others read it: the wrap 0–47, or golden, a boot, a fish. */
const catchCode = () => (run.kind === KIND.BOOT ? REVEAL_CODE.BOOT : run.kind === KIND.FISH ? REVEAL_CODE.FISH : run.golden ? REVEAL_CODE.GOLDEN : run.wrap)
let ctx: ActivityCtx<Params> | null = null
let hole: FishHole = fishingHoles()[0]
let holeIndex = 0
/** Whether the action and E (leave) take presses yet: each waits until it's let go after you sit down or skip. */
let armed = false
let backArmed = false
let seated = 0
let idle = 0
let casts = 0
let lastPhase = -1
let sitT0 = 0
let raceCheck = 0
let lastCatchAt = -Infinity
let result: CatchResult | null = null
let failed = false

type Refusal = { card: string; tone: 'plain' | 'error'; callout: string }
/**
 * What the card says when the tree refuses a catch, by its code: NOT_SIGNED_IN from either pile, NOT_RELEASED (before
 * Day 1) and DAILY_LIMIT from 0008's catch_gift.
 */
const REFUSAL = {
  signIn: { card: 'Sign in to put your gifts under the tree.', tone: 'plain', callout: 'Sign in to put gifts under the tree' },
  day1: { card: 'The tree takes gifts from Day 1. Keep fishing!', tone: 'plain', callout: 'The tree takes gifts from Day 1' },
  daily: { card: "That's all the tree can take from you today. Keep fishing!", tone: 'plain', callout: "That's all the tree can take from you today" },
  other: { card: "The tree couldn't take it just now. Keep fishing.", tone: 'error', callout: "The tree couldn't take it just now" },
} as const satisfies Record<string, Refusal>
export const refusalFor = (e: unknown): Refusal => {
  const code = e instanceof Error ? e.message : ''
  return code === 'NOT_SIGNED_IN' ? REFUSAL.signIn : code === 'NOT_RELEASED' ? REFUSAL.day1 : code === 'DAILY_LIMIT' ? REFUSAL.daily : REFUSAL.other
}
/** Why the tree refused the current catch (read only while `failed`). */
let refusal: Refusal = REFUSAL.other
let prog: Progress = { v: 1, gifts: 0, boots: 0, fish: 0 }
let progLoaded = false
const rand = Math.random
const tmpEye = new THREE.Vector3()
/** Dev: a bot plays (`__codemas.fish.auto(true)`), for soak tests and end-to-end checks. */
let auto = false
const bot = createBot(PROFILES.sharp)
/** Dev: freeze the sim at a state for screenshots (`__codemas.fish.set({...})`). */
let frozen = false
const tmpTarget = new THREE.Vector3()

/** Bumped by every load, so a load for an earlier user that answers late is dropped. */
let progGen = 0
/**
 * Reads this player's counts. Until they're read nothing is saved and no gift counts as a first. If the read fails it
 * stays that way: never save a default over progress that couldn't be read (FEATURES.md §2.12).
 */
function loadProg() {
  const gen = ++progGen
  prog = { v: 1, gifts: 0, boots: 0, fish: 0 }
  progLoaded = false
  putOff.clear()
  owedEarned = false
  loadProgress<Progress>('lake', prog)
    .then((p) => {
      if (gen !== progGen) return
      if (p && p.v === 1) prog = { v: 1, gifts: p.gifts | 0, boots: p.boots | 0, fish: p.fish | 0, ...(p.owed === true ? { owed: true as const } : {}) }
      // owed when read: no refusal heard on this page takes it back
      owedEarned = !!prog.owed
      progLoaded = true
    })
    .catch(() => {})
}
loadProg()
kernel.onUser(() => loadProg())

/**
 * Puts the first-gift cutaway off to the next gift, or spends it: saved with the progress, so a reload keeps it.
 * Spending it forgets which gifts counted toward it (`putOff`, `owedEarned`).
 */
function setOwed(owed: boolean) {
  if (!owed) {
    putOff.clear()
    owedEarned = false
  }
  if (!!prog.owed === owed || !progLoaded) return
  const next: Progress = { v: 1, gifts: prog.gifts, boots: prog.boots, fish: prog.fish }
  if (owed) next.owed = true
  prog = next
  void saveProgress('lake', prog).catch(() => {})
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
/** Haptics only after a touch (Chrome logs a refusal before any tap; iOS ignores it). */
const vibrate = (ms: number) => {
  if (!useFishUi.getState().touch) return
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* not supported */
  }
}

type Hint = NonNullable<HudPatch['hint']>
/** Each phase's hint, made once (the HUD compares them by reference, so a frame allocates nothing). */
const HINTS: Record<'drop' | 'wait' | 'bite' | 'reel', { mouse: Hint; touch: Hint }> = {
  drop: {
    mouse: { text: 'Hold the left button or Space to drop the line, let go in the glint', ring: true },
    touch: { text: 'Hold the button to drop the line, let go in the glint', ring: true },
  },
  wait: { mouse: { text: 'Wait for the bobber to dive', status: true }, touch: { text: 'Wait for the bobber to dive', status: true } },
  bite: { mouse: { text: 'Strike now: click or press Space' }, touch: { text: 'Strike now: tap the button' } },
  reel: {
    mouse: { text: 'Hold the left button or Space to reel, let go when it tugs', ring: true },
    touch: { text: 'Hold the button to reel, let go when it tugs', ring: true },
  },
}

function hintFor(phase: number, touch: boolean): Hint | null {
  if (run.reveal) return null
  const h = phase === PH.DROP ? HINTS.drop : phase === PH.WAIT ? HINTS.wait : phase === PH.BITE ? HINTS.bite : phase === PH.REEL ? HINTS.reel : null
  return h ? (touch ? h.touch : h.mouse) : null
}

/** The pile's line, made again only when the pile's state changes. */
let pileFor: unknown = null
let pileText = ''
function pileDetail(): string {
  const st = usePile.getState()
  if (st !== pileFor) {
    pileFor = st
    pileText = pileLine(st)
  }
  return pileText
}

/** What the HUD was last given: the hint (by reference), the pile's line and the catches, so a quiet frame returns. */
let lastHint: Hint | null | undefined
let lastDetail = ''
let lastLanded = -1
function syncHud(force = false) {
  const s = run.sim
  if (!ctx || !s) return
  const hint = cut >= 0 ? null : hintFor(s.phase, useFishUi.getState().touch)
  const detail = pileDetail()
  if (!force && hint === lastHint && detail === lastDetail && landedHere === lastLanded) return
  lastHint = hint
  lastDetail = detail
  lastLanded = landedHere
  ctx.setHud({ hint, detail, chips: sessionChips() })
}

/** Whether the page has the framework's touch layer (App.tsx marks the root while it's on). */
const touchLayer = () => typeof document !== 'undefined' && document.documentElement.hasAttribute('data-touch-layer')

/** The HUD and the ring for the sim's state (also while a dev freeze holds the sim still). */
function syncUi(c: ActivityCtx<Params>, s: FishState) {
  if (s.phase !== lastPhase && !run.reveal) {
    lastPhase = s.phase
    useFishUi.setState({ phase: s.phase, tip: tipFor(s.phase) })
  }
  // the hint, and the pile's line as gifts arrive (cheap when nothing changed)
  syncHud()
  if (s.phase === PH.REEL) c.setRing(Math.min(1, s.tension / TUNING.red))
  else if (s.phase === PH.DROP) c.setRing(s.line / TUNING.maxDepth)
  else c.setRing(null)
}

let landedHere = 0
function sessionChips(): HudPatch['chips'] {
  return landedHere ? [{ id: 'caught', text: landedHere === 1 ? '1 gift caught' : `${landedHere} gifts caught`, tone: 'plain' }] : []
}

function tipFor(phase: number): string | null {
  if (casts >= 2 || run.reveal) return null
  if (phase === PH.DROP) return 'The glint is where the gifts are'
  if (phase === PH.REEL) return 'Let go when the rod shakes, or the line snaps'
  return null
}

function startReveal() {
  const s = run.sim!
  firstGift = s.kind === KIND.GIFT && progLoaded && (prog.gifts === 0 || !!prog.owed)
  firstGen = progGen
  run.reveal = 1
  run.revealT = 0
  run.kind = s.kind
  run.golden = false
  run.flyT = -1
  run.catchId++
  result = null
  failed = false
  if (s.kind === KIND.GIFT) {
    run.wrap = pickWrap(run.coat, rand(), rand())
    const input = { wrap: run.wrap, quality: s.quality, hole: hole.id, avoid: currentAvoid() }
    const at = performance.now()
    const delay = Math.max(0, lastCatchAt + CATCH_GAP_MS + 250 - at)
    lastCatchAt = at + delay
    const api = lakeApi()
    const id = run.catchId
    ;(async () => {
      if (delay) await wait(delay)
      try {
        return await api.catchGift(input)
      } catch (e) {
        if (e instanceof Error && e.message === 'RATE_LIMITED') {
          await wait(1500)
          return await api.catchGift(input)
        }
        throw e
      }
    })().then(
      (r) => {
        applyChange({ slot: r.gift.slot, gift: r.gift, replaced: r.replaced, source: 'me' })
        // a first gift that went without its cutaway has landed after all: it stays owed, whatever is refused now
        if (putOff.delete(id)) owedEarned = true
        if (id !== run.catchId) return
        result = r
        // golden only while the catch is still under the frost: once the card is up, it and the catch in your hands
        // (and what onlookers see) keep the paper the card names; the pile has the gift as it is
        if (run.reveal === 1) run.golden = r.gift.golden
      },
      (e) => {
        const why = refusalFor(e)
        if (why === REFUSAL.other) console.warn('[lake] catch failed', e)
        // a first gift that went without its cutaway, with no answer then, is refused after all: once every such one
        // is and none has landed, it's owed to nobody, as no refused first gift owes it
        if (putOff.delete(id) && !putOff.size && !owedEarned) setOwed(false)
        // while its reveal lasts: its card says so if it isn't up yet, and it gets no cutaway
        if (id === run.catchId && run.reveal) {
          refusal = why
          failed = true
        }
        // the card already went up ("Off to the tree!"), or has ended: say so once the session's still on
        if ((id !== run.catchId || run.reveal !== 1) && run.active) callout(why.callout)
      },
    )
    prog = { ...prog, gifts: prog.gifts + 1 }
    landedHere++
  } else if (s.kind === KIND.BOOT) prog = { ...prog, boots: prog.boots + 1 }
  else prog = { ...prog, fish: prog.fish + 1 }
  if (progLoaded) void saveProgress('lake', prog).catch(() => {})
  useFishUi.setState({ callout: null, tip: null })
  syncHud(true)
}

function showCard() {
  run.reveal = 2
  run.revealT = 0
  let card: Card
  if (run.kind === KIND.BOOT) card = { title: 'An old boot.', body: 'You toss it back.', tone: 'plain' }
  else if (run.kind === KIND.FISH) {
    const [title, body] = FISH_NAMES[Math.floor(rand() * FISH_NAMES.length)]
    card = { title, body, tone: 'plain' }
  } else if (failed) card = { title: `A gift in ${wrapName(run.wrap)}`, body: refusal.card, tone: refusal.tone }
  else {
    const meta = result?.replaced
      ? isMine(result.replaced)
        ? 'The tree is full, so it takes the place of your oldest gift'
        : 'The tree is full, so it takes the place of an older gift'
      : pileLine(result ? { count: result.count, mine: usePile.getState().mine } : usePile.getState())
    card = run.golden ? { title: 'A golden gift!', body: 'Off to the tree!', meta, tone: 'golden' } : { title: `A gift in ${wrapName(run.wrap)}`, body: 'Off to the tree!', meta, tone: 'gift' }
    run.flyT = 0
  }
  useFishUi.setState({ card })
}

/** Cuts to the tree, clear of the presents round it (`cutaway.ts`), while the gift lands again in its slot. */
function startCut(slot: number) {
  const sl = pileSlots()[slot]
  const heights = pileView.heights
  if (!sl || !heights) return
  cutShot(sl, heights[slot] + sl.h / 2, cutBlockers(cutBlock), cutEye, cutTarget)
  cut = 0
  pileLand.play?.(slot, CUT_LAND)
  useFishUi.setState({ caption: CUT_CAPTION, callout: null, tip: null })
  syncHud(true)
}

function endCut() {
  if (cut < 0) return
  cut = -1
  useFishUi.setState({ caption: null })
  syncHud(true)
}

function endReveal() {
  run.reveal = 0
  run.revealT = 0
  useFishUi.setState({ card: null })
  nextCast(run.sim!, rand)
  // your first gift ever: two seconds at the tree to watch it land. Never under reduced motion; not when it lands in a
  // slot kept clear of an unsolved hide, which a full pile's replacement can do (it isn't drawn there); not when the
  // tree refused it; and not when its answer came late: after the card ended (no slot to look at yet), or after the
  // card went up and made it golden (the card named it plain, and the cut would show it golden, with a halo). A late
  // answer only puts it off, when it's the only reason: your next gift has the cutaway instead (whichever reason stops
  // that one, it stays owed until a cutaway plays). And none of it once the player has changed since the gift came up
  // (another tab signed in, even out and back in): no progress loaded since gets or spends it, and it plays for nobody
  // else
  const mine = firstGift && progGen === firstGen
  const could = mine && !failed && !prefersReducedMotion() && !(result && currentAvoid().includes(result.gift.slot))
  if (could && result && result.gift.golden === run.golden) startCut(result.gift.slot)
  if (mine && cut >= 0) setOwed(false)
  else if (could && (!result || result.gift.golden !== run.golden)) setOwed(true)
  // while it's owed, a first gift that went without it counts toward it: one that has landed keeps it owed for good,
  // and one with no answer yet keeps it owed until the tree refuses it (see the catch's answer and refusal)
  if (mine && prog.owed && !failed) {
    if (result) owedEarned = true
    else putOff.add(run.catchId)
  }
  firstGift = false
  // the press that skipped the card doesn't start the next drop
  armed = false
  casts++
}

function checkSeatRace(dt: number) {
  raceCheck -= dt
  if (raceCheck > 0 || !ctx) return
  raceCheck = 0.5
  let rival: string | null = null
  forEachRemote((_id, _pose, r) => {
    const a = r.state.act
    if (a?.k === 'fish' && a.s === holeIndex && typeof a.t0 === 'number' && (a.t0 < sitT0 || (a.t0 === sitT0 && r.state.id < (kernel.userId() ?? '')))) rival = r.state.username || 'Someone'
  })
  if (rival) {
    useGame.getState().toast({ title: `${rival} just sat down here`, body: 'Try another hole.', tone: 'plain' })
    ctx.end('done')
  }
}

const mod: ActivityModule<Params> = {
  enter(c) {
    ctx = c
    const id = typeof c.params?.hole === 'string' ? c.params.hole : ''
    const holes = fishingHoles()
    hole = holeById(id) ?? holes[0]
    holeIndex = holes.indexOf(hole)
    run.active = true
    run.hole = hole
    run.sim = createFish({ firstEver: progLoaded && prog.gifts === 0 }, rand)
    run.body = hole.face
    run.yaw = 0
    run.pitch = PITCH0
    run.reveal = 0
    run.flyT = -1
    const coat = useGame.getState().profile?.avatar.coat ?? DEFAULT_AVATAR.coat
    run.coat = /^#[0-9a-fA-F]{6}$/.test(coat) ? coat : DEFAULT_AVATAR.coat
    // the eye: 1.15 m above the ice, 1.3 m from the hole on the seat's side
    const ux = hole.seat[0] - hole.x
    const uz = hole.seat[1] - hole.z
    const l = Math.hypot(ux, uz) || 1
    run.eye.set(hole.x + (ux / l) * 1.3, hole.y + 1.15, hole.z + (uz / l) * 1.3)
    armed = false
    backArmed = false
    seated = 0
    idle = 0
    casts = 0
    landedHere = 0
    lastPhase = -1
    lastHint = undefined
    raceCheck = 0.3
    sitT0 = worldNow()
    result = null
    failed = false
    useFishUi.setState({ phase: PH.DROP, callout: null, card: null, tip: tipFor(PH.DROP), touch: touchLayer() })
    c.setHud({ ring: true })
    syncHud(true)
  },

  update(c, dt, input: Readonly<ActivityInput>) {
    const s = run.sim
    if (!s) return
    seated += dt
    // touch wording and layout on a touch device (the framework's touch layer), or after a touch
    const touch = input.touch || touchLayer()
    if (touch !== useFishUi.getState().touch) {
      useFishUi.setState({ touch })
      syncHud(true)
    }
    const active = input.primary || input.secondary || input.lookDX !== 0 || input.lookDY !== 0 || input.moveX !== 0 || input.moveY !== 0
    idle = active ? 0 : idle + dt
    if (idle > IDLE) return c.end('idle')
    // E leaves only on a new press: the E at "Fish for gifts" is still in the first frame's input, held or not, so a
    // press counts only once E has been seen up since you sat down (read before arming, so that frame never counts)
    const back = backArmed && input.secondaryPressed
    if (!input.secondary) backArmed = true
    if (cut >= 0) {
      cut += dt
      if (cut >= CUT_SECONDS || input.primaryPressed || back || input.confirmPressed) endCut()
      // the press that skipped it doesn't start a drop
      armed = false
      return
    }
    if (back) return c.end('done')
    if (seated > GRACE && (Math.abs(input.moveX) > 0.5 || Math.abs(input.moveY) > 0.5)) return c.end('done')
    checkSeatRace(dt)
    if (!ctx) return
    // look around the hole
    run.yaw = Math.max(-YAW_RANGE, Math.min(YAW_RANGE, run.yaw - input.lookDX))
    run.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, run.pitch - input.lookDY))
    // a hold or a tap from before you sat down (or from the skip) doesn't count: the action needs a new press, read
    // before arming like E's
    const wasArmed = armed
    if (!armed && !input.primary) armed = true
    let hold = armed && input.primary
    let pressed = wasArmed && input.primaryPressed
    if (auto) {
      botStep(bot, s, dt, rand)
      hold = bot.hold
      pressed = bot.pressed || (run.reveal === 2 && run.revealT > 1.2)
      idle = 0
    }
    if (frozen) return syncUi(c, s)
    if (run.flyT >= 0) run.flyT += dt
    if (run.reveal) {
      run.revealT += dt
      if (run.reveal === 1) {
        const ready = run.kind !== KIND.GIFT || !!result || failed
        if ((run.revealT >= 0.6 && ready) || run.revealT >= 2.5) showCard()
      } else if (run.revealT >= 2.8 || (pressed && run.revealT >= 0.8)) endReveal()
      if (!run.reveal) {
        useFishUi.setState({ phase: s.phase, tip: tipFor(s.phase) })
        lastPhase = s.phase
        syncHud(true)
      }
      c.setRing(null)
      syncHud()
      return
    }
    stepFish(s, hold, pressed, dt, rand)
    const e = s.events
    if (e) {
      if (e & EV.BITE) {
        callout('Strike!', true)
        vibrate(25)
      }
      if (e & EV.HOOKED) useFishUi.setState({ callout: null })
      if (e & EV.WARN) vibrate(12)
      if (e & EV.EARLY) callout('Too early, it swam off')
      if (e & EV.LATE) callout('It got away')
      if (e & EV.ESCAPE) callout('It got away')
      if (e & EV.SNAP) callout('The line snapped')
      if (e & EV.SET && casts < 2) useFishUi.setState({ tip: null })
      if (e & EV.LANDED) startReveal()
    }
    syncUi(c, s)
  },

  pose(out: PoseOut) {
    out.pos.set(hole.seat[0], hole.seatY + 1.15, hole.seat[1])
    out.yaw = run.body
    // fixed while seated, so looking round the hole sends nothing (the 'fish' remote view draws this pitch anyway)
    out.pitch = SEAT_PITCH
    out.pose = 'sit'
    out.lean = 0
    out.crouch = 0
    out.vel.set(0, 0, 0)
    out.prop = null
  },

  camera(out: CameraOut) {
    if (cut >= 0) {
      tmpEye.copy(cutEye).lerp(cutTarget, 0.12 * Math.min(1, cut / CUT_SECONDS))
      aim(out, tmpEye, cutTarget)
      out.blend = 0
      out.showSelf = false
      return true
    }
    const yaw = run.body + run.yaw
    const cp = Math.cos(run.pitch)
    tmpEye.copy(run.eye)
    tmpTarget.set(tmpEye.x - Math.sin(yaw) * cp, tmpEye.y + Math.sin(run.pitch), tmpEye.z - Math.cos(yaw) * cp)
    aim(out, tmpEye, tmpTarget)
    out.blend = prefersReducedMotion() ? 0 : 0.6
    out.showSelf = false
    return true
  },

  presence(out: ActPresence) {
    out.s = holeIndex
    // a gift is reported landed once its paper is known (the tree's answer or refusal) or its card is up (showCard
    // waits 2.5 s at most): reporting it earlier would show onlookers a plain gift that turns golden after landing
    out.ph = run.reveal && (run.kind !== KIND.GIFT || result || failed || run.reveal === 2) ? PH.LANDED : run.reveal ? PH.REEL : (run.sim?.phase ?? 0)
    out.t0 = sitT0
    // v (fishing.md §6) rides in n[0]: the reel's tension, or during the reveal what came up
    PRESENCE_N[0] = out.ph === PH.LANDED ? catchCode() : out.ph === PH.REEL ? Math.min(1, Math.max(0, run.sim?.tension ?? 0)) : 0
    out.n = PRESENCE_N
  },

  exit() {
    if (!run.active) return
    // stopped during the first-catch cutaway (Esc, the ×, a lost pointer lock): the camera is at the tree, hundreds of
    // metres from the seat, so leave behind a short veil; the driver holds the cut view until it covers the screen,
    // then places you and snaps the camera, instead of blending across the world. Not when the map stopped it (M):
    // nothing holds a view under the map, so the veil would only darken it
    if (cut >= 0 && ctx && useGame.getState().mode === 'play') void ctx.transition({ out: 250, hold: 150, in: 200 })
    run.active = false
    run.sim = null
    run.reveal = 0
    run.flyT = -1
    cut = -1
    firstGift = false
    ctx = null
    useFishUi.setState({ phase: -1, callout: null, card: null, tip: null, caption: null })
  },

  exitPose() {
    return { pos: new THREE.Vector3(hole.stand[0], hole.y, hole.stand[1]), yaw: hole.face }
  },

  Hud: FishingHud,
  World: FishingRig,
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  w.__codemas ??= {}
  w.__codemas.fish = {
    /** Let a sharp bot play (true), or hand back to the input (false). */
    auto(on = true) {
      auto = !!on
      return auto
    },
    /** Freeze the sim with these fields (phase, depth, line, tension, kind, shake…) for screenshots; null unfreezes. */
    set(patch: Partial<FishState> | null) {
      if (!patch) return (frozen = false)
      if (run.sim) Object.assign(run.sim, patch)
      frozen = true
      return true
    },
    state: () => (run.sim ? { ...run.sim, reveal: run.reveal, hole: run.hole?.id, landed: landedHere, cut } : null),
    /** Counts the next gift as your first ever (in memory only), so the first-catch cutaway plays after its card. */
    fresh() {
      prog = { ...prog, gifts: 0 }
      return true
    },
    /** Plays the first-catch cutaway at pile slot `slot` now (while seated). */
    cut(slot: number) {
      if (!run.active) return false
      startCut(slot)
      return cut >= 0
    },
  }
}

export default mod
