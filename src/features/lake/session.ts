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
import { applyChange, pileLine, usePile } from './pileStore'
import { pickWrap, REVEAL_CODE, wrapName } from './lakePile'
import { currentAvoid } from './avoid'
import { callout, run, useFishUi, type Card } from './run'
import type { CatchResult } from './types'
import { FishingHud } from './FishingHud'
import { FishingRig } from './rig'

type Params = { hole?: string }
type Progress = { v: 1; gifts: number; boots: number; fish: number }

const DEG = Math.PI / 180
const PITCH0 = -32 * DEG
const YAW_RANGE = 60 * DEG
const PITCH_MIN = -70 * DEG
const PITCH_MAX = 10 * DEG
const IDLE = 90
const GRACE = 0.6
const FISH_NAMES: [string, string][] = [
  ['A little arctic char.', 'You let it go.'],
  ['A speckled trout.', 'You let it go.'],
  ['A tiny perch.', 'You let it go.'],
]

/** The presence's `n`, reused: [v] (fishing.md §6). */
const PRESENCE_N = [0]
/** What came up, as the others read it: the wrap 0–47, or golden, a boot, a fish. */
const catchCode = () => (run.kind === KIND.BOOT ? REVEAL_CODE.BOOT : run.kind === KIND.FISH ? REVEAL_CODE.FISH : run.golden ? REVEAL_CODE.GOLDEN : run.wrap)
let ctx: ActivityCtx<Params> | null = null
let hole: FishHole = fishingHoles()[0]
let holeIndex = 0
let armed = false
let seated = 0
let idle = 0
let casts = 0
let lastPhase = -1
let lastHint = ''
let sitT0 = 0
let raceCheck = 0
let lastCatchAt = -Infinity
let result: CatchResult | null = null
let failed = false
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

function loadProg() {
  loadProgress<Progress>('lake', prog)
    .then((p) => {
      if (p && p.v === 1) prog = { v: 1, gifts: p.gifts | 0, boots: p.boots | 0, fish: p.fish | 0 }
      progLoaded = true
    })
    .catch(() => {
      progLoaded = true
    })
}
loadProg()
kernel.onUser(() => loadProg())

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

function hintFor(phase: number, touch: boolean): HudPatch['hint'] {
  if (run.reveal) return null
  switch (phase) {
    case PH.DROP:
      return touch ? { text: 'Hold the button to drop the line, let go in the glint', ring: true } : { text: 'Hold the left button or Space to drop the line, let go in the glint', ring: true }
    case PH.WAIT:
      return { text: 'Wait for the bobber to dive', status: true }
    case PH.BITE:
      return touch ? { text: 'Strike now: tap the button' } : { text: 'Strike now: click or press Space' }
    case PH.REEL:
      return touch ? { text: 'Hold the button to reel, let go when it tugs', ring: true } : { text: 'Hold the left button or Space to reel, let go when it tugs', ring: true }
    default:
      return null
  }
}

function syncHud(force = false) {
  const s = run.sim
  if (!ctx || !s) return
  const touch = useFishUi.getState().touch
  const hint = hintFor(s.phase, touch)
  const detail = pileLine()
  const key = `${s.phase}|${run.reveal}|${touch}|${hint?.text ?? ''}|${detail}|${landedHere}`
  if (!force && key === lastHint) return
  lastHint = key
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
        if (id !== run.catchId) return
        result = r
        run.golden = r.gift.golden
      },
      (e) => {
        console.warn('[lake] catch failed', e)
        if (id !== run.catchId || run.reveal === 2) {
          // the card already went up: say so once the session's still on
          if (run.active) callout("The tree couldn't take it just now")
          return
        }
        failed = true
      },
    )
    prog = { ...prog, gifts: prog.gifts + 1 }
    landedHere++
  } else if (s.kind === KIND.BOOT) prog = { ...prog, boots: prog.boots + 1 }
  else prog = { ...prog, fish: prog.fish + 1 }
  void saveProgress('lake', prog).catch(() => {})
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
  } else if (failed) card = { title: `A gift in ${wrapName(run.wrap)}`, body: "The tree couldn't take it just now. Keep fishing.", tone: 'error' }
  else {
    const me = kernel.userId()
    const meta = result?.replaced
      ? result.replaced.userId === me
        ? 'The tree is full, so it takes the place of your oldest gift'
        : 'The tree is full, so it takes the place of an older gift'
      : pileLine(result ? { count: result.count, mine: usePile.getState().mine } : usePile.getState())
    card = run.golden ? { title: 'A golden gift!', body: 'Off to the tree!', meta, tone: 'golden' } : { title: `A gift in ${wrapName(run.wrap)}`, body: 'Off to the tree!', meta, tone: 'gift' }
    run.flyT = 0
  }
  useFishUi.setState({ card })
}

function endReveal() {
  run.reveal = 0
  run.revealT = 0
  useFishUi.setState({ card: null })
  nextCast(run.sim!, rand)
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
    seated = 0
    idle = 0
    casts = 0
    landedHere = 0
    lastPhase = -1
    lastHint = ''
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
    if (input.secondaryPressed) return c.end('done')
    if (seated > GRACE && (Math.abs(input.moveX) > 0.5 || Math.abs(input.moveY) > 0.5)) return c.end('done')
    checkSeatRace(dt)
    if (!ctx) return
    // look around the hole
    run.yaw = Math.max(-YAW_RANGE, Math.min(YAW_RANGE, run.yaw - input.lookDX))
    run.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, run.pitch - input.lookDY))
    // a hold from before you sat down doesn't count: the action needs a new press
    if (!armed && !input.primary) armed = true
    let hold = armed && input.primary
    let pressed = armed && input.primaryPressed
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
    out.pitch = run.pitch
    out.pose = 'sit'
    out.lean = 0
    out.crouch = 0
    out.vel.set(0, 0, 0)
    out.prop = null
  },

  camera(out: CameraOut) {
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
    out.ph = run.reveal ? PH.LANDED : (run.sim?.phase ?? 0)
    out.t0 = sitT0
    // v (fishing.md §6) rides in n[0]: the reel's tension, or during the reveal what came up
    PRESENCE_N[0] = out.ph === PH.LANDED ? catchCode() : out.ph === PH.REEL ? Math.min(1, Math.max(0, run.sim?.tension ?? 0)) : 0
    out.n = PRESENCE_N
  },

  exit() {
    if (!run.active) return
    run.active = false
    run.sim = null
    run.reveal = 0
    run.flyT = -1
    ctx = null
    useFishUi.setState({ phase: -1, callout: null, card: null, tip: null })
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
    state: () => (run.sim ? { ...run.sim, reveal: run.reveal, hole: run.hole?.id, landed: landedHere } : null),
  }
}

export default mod
