/**
 * Dev only: the framework's own 'test' activity, `__codemas.activity`, `__codemas.env`, `__codemas.time`,
 * `__codemas.build()`, `__codemas.simTime()`, `__codemas.onTick(cb)`, `__codemas.featuresReady()`,
 * `__codemas.features()`, `__codemas.latchLog()`, `__codemas.perf()`, `__codemas.perfSample(s)`, `__codemas.kernel`,
 * `__codemas.progress`, `__codemas.signOut()`, the test feature
 * (`?feat=+test`, and `?testentry=` for its variants), `?perf=1` and `?activity=<id>` (every other query key goes to
 * params as a string). Nothing here ships: the whole module body sits behind import.meta.env.DEV.
 */
import { createElement, lazy, useEffect, useRef } from 'react'
import { addAfterEffect } from '@react-three/fiber'
import * as THREE from 'three'
import { BUILD, PERF } from '../lib/devflags'
import { player } from '../lib/runtime'
import { useGame } from '../lib/store'
import { HudSlot } from '../ui/activity/HudSlot'
import { aim } from './camera'
import { onTick, playerBound } from './driver'
import { canvasGestures } from './gestures'
import { input, scriptInput, scriptState } from './input'
import { promptAudit } from './prompts'
import { activityDefs, registerActivity } from './registry'
import { findStandSpot } from './standSpot'
import { endActivity, startActivity, useActivity } from './store'
import { fadeTeleport, warmPrograms } from './transitions'
import { forEachRemote, injectRemote, presenceStats, registerPresenceView, remoteList, removeRemote, ACT_FADE } from './presence'
import { backend, encodeState, kernel } from '../lib/backend'
import { flushProgress, loadProgress, saveProgress } from '../lib/progress'
import { onWorldClockJump, setWorldDev, worldNow, worldSec, worldSkew } from '../lib/worldTime'
import { envNow, envStack, popEnv, pushEnv, registerSnowShelter, type EnvPatch, type SnowShelter } from './env'
import { railNow } from '../world/rail/timetable'
import { makePartMatrices, makeRig, partAnchors, solveAvatar } from '../world/Avatar'
import { DEFAULT_AVATAR, type Avatar, type PlayerState } from '../lib/types'
import type { ActivityDef, ActivityId, ActivityInput, ActivityModule, AvatarPose, ExitReason, FeatureKey, TouchLayout } from './types'
import { featuresReady, holdFeaturesReady, latchLog, NearLatch, useFeatureFrame } from './hooks'
import { addDevEntry, featureStates } from '../features/registry'
import { groundHeight } from '../world/shape'

/** The test's remote view: `act.ph` picks a pose by index, `act.n` = [lean, crouch, headYaw], `act.s` 1 hides the hat. */
const TEST_POSES: AvatarPose[] = ['stand', 'walk', 'sit', 'ski', 'sled', 'float', 'soak', 'feet', 'ride', 'glide', 'fold', 'lean', 'recline']

/** The test's own Hud: one card through HudSlot, so the slot hosts and the module Hud path get exercised. */
const TestHud = () =>
  createElement(HudSlot, {
    name: 'card',
    children: createElement('div', { className: 'lg lg-thick lg-sheen lg-capsule', 'data-qa': 'act-test-card', style: { padding: '10px 16px', textAlign: 'center' } }, 'HudSlot card'),
  })

function testModule(): ActivityModule<Record<string, string>> {
  let tabs = 0
  let taps = 0
  let gestures = 0
  let angle = 0
  let yaw0 = 0
  /** Its own paused sheet is up (Space raised it): it freezes, and Enter (input.confirmPressed) or [Resume] lifts it. */
  let sheet = false
  let off: (() => void) | null = null
  const feet = new THREE.Vector3()
  const eye = new THREE.Vector3()
  const target = new THREE.Vector3()
  let ctxRef: Parameters<ActivityModule['enter']>[0] | null = null
  const chips = () => [
    { id: 'tab', text: `Tab ${tabs}` },
    { id: 'tap', text: `Tap ${taps}`, tone: taps ? ('green' as const) : ('plain' as const) },
    { id: 'gesture', text: `Gesture ${gestures}` },
  ]
  return {
    enter(ctx) {
      ctxRef = ctx
      tabs = taps = gestures = 0
      sheet = false
      feet.copy(player.pos).setY(player.pos.y - 1.6)
      yaw0 = player.yaw
      angle = yaw0
      off = canvasGestures.on(() => {
        gestures++
        ctxRef?.setHud({ chips: chips() })
      })
      ctx.setHud({ detail: 'Framework check', chips: chips(), hint: { text: 'Drag or use the arrows to orbit · Space pauses', key: 'Tab', ring: true }, ring: true })
      // a 1 s fade on enter: out 300, hold 200, in 500
      return ctx.transition({ out: 300, hold: 200, in: 500, color: '#0b0d14' })
    },
    update(ctx, dt, i: Readonly<ActivityInput>) {
      // its own sheet (it keeps updating while that's up): frozen until Enter, [Resume] (pause(false)) or Esc
      if (sheet) {
        if (i.confirmPressed) {
          sheet = false
          ctx.setHud({ paused: null })
        }
        return
      }
      let changed = false
      if (i.pressed.Tab) {
        tabs++
        changed = true
      }
      if (i.tap) {
        taps++
        changed = true
      }
      if (changed) ctx.setHud({ chips: chips() })
      if (i.primaryPressed) {
        sheet = true
        ctx.setHud({ paused: { title: 'Test paused', body: 'The paused sheet, opened by the activity.' } })
        return
      }
      angle -= i.lookDX + dt * 0.15
      ctx.setRing((performance.now() / 4000) % 1)
    },
    pause(paused) {
      // [Resume] on its own sheet clears it and says so here
      if (!paused) sheet = false
    },
    pose(out) {
      out.pos.set(feet.x, feet.y + 1.6, feet.z)
      out.yaw = yaw0
      out.pitch = 0
      out.pose = 'stand'
    },
    camera(out) {
      eye.set(feet.x + Math.sin(angle) * 6, feet.y + 3, feet.z + Math.cos(angle) * 6)
      target.set(feet.x, feet.y + 1.2, feet.z)
      aim(out, eye, target)
      out.showSelf = true
      return true
    },
    exit(reason) {
      off?.()
      off = null
      ctxRef = null
      testExits.push(reason)
      // ?testentry=save: an exit-time save, as a feature makes one (the sign-out check: it must land as this player)
      if (testEntry().has('save')) {
        const status = { reason, uid: kernel.userId(), result: 'pending' }
        testSaves.push(status)
        saveProgress('lake', { exit: reason, at: Date.now() }).then(
          () => (status.result = 'stored'),
          (e: unknown) => (status.result = e instanceof Error ? e.message : String(e)),
        )
      }
    },
    exitPose() {
      // 3 m ahead of where it started, facing the same way
      return { pos: new THREE.Vector3(feet.x - Math.sin(yaw0) * 3, feet.y, feet.z - Math.cos(yaw0) * 3), yaw: yaw0 }
    },
    Hud: TestHud,
  }
}

/** The test activity's exit reasons, and its `?testentry=save` exit-time saves (`__codemas.activity.exits()`). */
const testExits: ExitReason[] = []
const testSaves: { reason: ExitReason; uid: string | null; result: string }[] = []

/** The test def: pointer 'free' (the input-surface checks), or 'lock' to check the lock paths; touch 'look' by default. */
function testDef(pointer: 'free' | 'lock', touch: TouchLayout): ActivityDef<Record<string, string>> {
  return {
    id: 'test',
    feature: 'framework',
    title: 'Test activity',
    exitLabel: 'Leave the test',
    badge: 'Testing',
    movement: 'pose',
    pointer,
    presence: 'event',
    policy: { menu: 'pause', map: 'pause', modal: 'pause', hidden: 'pause', unlock: 'pause' },
    touch,
    touchButtons: [{ id: 'act', label: 'Act' }],
    keys: ['Tab'],
    load: async () => ({ default: testModule() }),
  }
}

/** Where the test feature stands: 75 m from spawn, in sector 6 outside the rail band. */
const TEST_FEATURE_AT = { x: 40, z: 400 }
/**
 * `?testentry=a,b` (dev): variants of the test feature that exercise the registry and the feature helpers.
 * - `always`: the World and Hud mount even while the feature is off (no `?feat=+test`), like rail's track.
 * - `nonear`: no anchor, so it mounts at boot (and in every `?focus=` view).
 * - `latch`: a lazy part in `<NearLatch name="test-latch">` (300 ms chunk); `latchfail`: one whose chunk fails.
 * - `throw`: a `useFeatureFrame` callback throws on its 30th frame.
 * - `hold`: like rail's idle-time build, it holds `featuresReady` for 5 s after mounting (past shoot.mjs's own settling
 *   time, so the shot visibly waits), then builds a group `test-hold` hidden, warms it with `warmPrograms(group)`,
 *   shows it and releases.
 * - `hud`: the Hud draws a small card with a button (`data-qa="feature-test-hud"`).
 * - `save`: the test activity's exit saves `{ exit: reason }` as lake progress (`__codemas.activity.exits()`).
 */
function testEntry(): Set<string> {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('testentry') : null
  return new Set((q ?? '').split(',').filter(Boolean))
}
const TestLatchPart = lazy(() =>
  later(() =>
    createElement('mesh', { position: [0, 2.2, 0] }, createElement('octahedronGeometry', { args: [0.6] }), createElement('meshLambertMaterial', { color: '#e0a030' })),
  ),
)
const TestLatchFail = lazy(() => Promise.reject(new Error('test-latch failed to load (?testentry=latchfail)')))
/** The test feature's Hud with `?testentry=hud`: a card with a button, to check the wrapper's hidden and inert states. */
function TestFeatureHud() {
  if (!testEntry().has('hud')) return null
  return createElement(
    'div',
    { 'data-qa': 'feature-test-hud', className: 'lg lg-thick lg-capsule', style: { position: 'fixed', left: 16, bottom: 16, zIndex: 5, padding: '8px 14px' } },
    'Test feature Hud ',
    createElement('button', { type: 'button', 'data-qa': 'feature-test-hud-button' }, 'Press'),
  )
}
/** The test feature's World: two materials no one else uses, so its warm-up compiles programs of its own. */
function TestFeatureWorld() {
  const { x, z } = TEST_FEATURE_AT
  const opts = testEntry()
  const frames = useRef(0)
  const root = useRef<THREE.Group>(null)
  useFeatureFrame(() => {
    if (opts.has('throw') && ++frames.current === 30) throw new Error('test feature: a frame callback threw (?testentry=throw)')
  })
  useEffect(() => {
    if (!testEntry().has('hold')) return
    const release = holdFeaturesReady('test-hold')
    let g: THREE.Group | null = null
    const timer = setTimeout(() => {
      g = new THREE.Group()
      g.name = 'test-hold'
      g.visible = false
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.18, 12, 32), new THREE.MeshToonMaterial({ color: '#3a5fb8' }))
      m.position.set(0, -1.6, 0)
      g.add(m)
      root.current?.add(g)
      void warmPrograms(g).then(() => {
        if (g) g.visible = true
        release()
      })
    }, 5000)
    return () => {
      // unmounted first (a remount, the feature failing): nothing to wait for any more
      clearTimeout(timer)
      g?.removeFromParent()
      release()
    }
  }, [])
  const latched = opts.has('latch') || opts.has('latchfail')
  return createElement(
    'group',
    { name: 'test-feature', ref: root, position: [x, groundHeight(x, z) + 2.5, z] },
    latched && createElement(NearLatch, { name: 'test-latch', anchors: [TEST_FEATURE_AT], r: 8, children: createElement(opts.has('latchfail') ? TestLatchFail : TestLatchPart) }),
    createElement(
      'mesh',
      { position: [-1.5, 0, 0] },
      createElement('torusKnotGeometry', { args: [0.8, 0.25, 96, 12] }),
      createElement('meshPhysicalMaterial', { color: '#c8324a', clearcoat: 1, sheen: 1, iridescence: 1 }),
    ),
    createElement(
      'mesh',
      { position: [1.5, 0, 0] },
      createElement('icosahedronGeometry', { args: [0.9, 1] }),
      createElement('meshStandardMaterial', { color: '#2f8f6f', flatShading: true }),
    ),
  )
}
/** Lazy after a short wait, like a real chunk. */
const later = <T,>(v: T) => new Promise<{ default: T }>((r) => setTimeout(() => r({ default: v }), 300))

/**
 * Frame times over `seconds`: ms of wall time between rendered frames (R3F's after-render hook, so frames stepped by
 * `?fps=N` count, and display refreshes that drew nothing don't), with the renderer's programs before and after.
 * Resolves after `seconds + 5` s at the latest, with what it has, if frames stop coming (a hidden tab).
 */
function perfSample(seconds = 5): Promise<Record<string, number | null>> {
  const gl = (window as unknown as { __codemas?: { gl?: THREE.WebGLRenderer } }).__codemas?.gl
  const programsBefore = gl?.info.programs?.length ?? null
  return new Promise((resolve) => {
    const dts: number[] = []
    let last = -1
    let end = Infinity
    const finish = () => {
      off()
      clearTimeout(giveUp)
      const sorted = dts.slice().sort((a, b) => a - b)
      const r1 = (v: number) => Math.round(v * 10) / 10
      resolve({
        avg: dts.length ? r1(dts.reduce((a, b) => a + b, 0) / dts.length) : null,
        p95: dts.length ? r1(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]) : null,
        max: dts.length ? r1(sorted[sorted.length - 1]) : null,
        frames: dts.length,
        programsBefore,
        programsAfter: gl?.info.programs?.length ?? null,
      })
    }
    const off = addAfterEffect(() => {
      const t = performance.now()
      if (last >= 0) dts.push(t - last)
      else end = t + seconds * 1000
      last = t
      if (t >= end) finish()
    })
    const giveUp = setTimeout(finish, (seconds + 5) * 1000)
  })
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  // the test feature: a registry entry with a World and a Hud behind a near latch, only with ?feat=+test (or
  // ?testentry=always); ?testentry= picks its variants (testEntry above)
  const variant = testEntry()
  addDevEntry(
    {
      key: 'test' as FeatureKey,
      World: lazy(() => later(TestFeatureWorld)),
      Hud: lazy(() => later(TestFeatureHud)),
      ...(variant.has('nonear') ? {} : { near: [{ ...TEST_FEATURE_AT, r: 8 }] }),
      ...(variant.has('always') ? { always: true as const } : {}),
    },
    'The test feature',
  )
  let testPointerMode: 'free' | 'lock' = 'free'
  let testTouchMode: TouchLayout = 'look'
  let offTest = registerActivity(testDef(testPointerMode, testTouchMode))
  const offView = registerPresenceView('test', {
    pose(r, out) {
      const a = r.state.act
      if (!a) return
      if (a.ph !== undefined) out.pose = TEST_POSES[Math.round(a.ph)] ?? 'stand'
      if (a.n) {
        out.lean = a.n[0] ?? 0
        out.crouch = a.n[1] ?? 0
        out.headYaw = a.n[2] ?? 0
      }
      out.hide = a.s === 1
    },
  })
  const COATS = ['#c8324a', '#2f6b4f', '#3a5fb8', '#e0a030', '#7a3fa0', '#2a8f9a', '#d9643a', '#556070']
  const HATS: Avatar['hatStyle'][] = ['beanie', 'santa', 'earmuffs']
  /** A demo bot's state: `p` is the eye point (feet + 1.6). */
  const bot = (id: string, x: number, y: number, z: number, yaw = 0, extra: Partial<PlayerState> = {}): PlayerState => {
    const n = Number(id.replace(/\D/g, '')) || 0
    return {
      id: id.startsWith('bot:') || id.startsWith('ghost:') ? id : `bot:${id}`,
      username: extra.username ?? `Bot ${n || id}`,
      avatar: { ...DEFAULT_AVATAR, coat: COATS[n % COATS.length], hatStyle: HATS[n % HATS.length] },
      p: [x, y, z],
      yaw,
      moving: false,
      t: worldNow(),
      act: null,
      ...extra,
    }
  }

  const w = window as unknown as { __codemas?: Record<string, unknown> }
  let simT = 0
  const offSim = onTick((dt) => {
    simT += dt
  })
  w.__codemas = {
    ...w.__codemas,
    activity: {
      start: (id: ActivityId, params: unknown = {}) => startActivity(id, params),
      end: (reason: ExitReason = 'dev') => endActivity(reason),
      state: () => {
        const s = useActivity.getState()
        return { current: s.current, hud: s.hud, prompt: useGame.getState().prompt, input: { ...input } }
      },
      list: () => activityDefs().map((d) => d.id),
      /** The test activity's exit reasons so far, and its `?testentry=save` exit-time saves with their outcome. */
      exits: () => ({ reasons: testExits.slice(), saves: testSaves.map((x) => ({ ...x })) }),
      input: (patch?: Partial<ActivityInput> | null) => {
        if (patch === undefined) return scriptState()
        scriptInput(patch)
        return scriptState()
      },
      hud: () => useActivity.getState().hud,
      promptAudit,
      /** Re-registers the test activity with this pointer mode (takes effect on its next start). */
      testPointer: (pointer: 'free' | 'lock') => {
        offTest()
        testPointerMode = pointer
        offTest = registerActivity(testDef(testPointerMode, testTouchMode))
        return pointer
      },
      /** Re-registers the test activity with this touch layout (takes effect on its next start). */
      testTouch: (layout: TouchLayout) => {
        offTest()
        testTouchMode = layout
        offTest = registerActivity(testDef(testPointerMode, testTouchMode))
        return layout
      },
      // framework checks: a stand spot near a point (feet, or null), a validated fade-teleport, the program warm-up
      standSpot: (x: number, y: number, z: number, radius?: number) => findStandSpot(new THREE.Vector3(x, y, z), { radius })?.toArray() ?? null,
      fadeTeleport: (x: number, y: number, z: number, yaw = player.yaw, ms?: number) => fadeTeleport(new THREE.Vector3(x, y, z), yaw, { ms }),
      warm: async () => {
        const gl = (window as unknown as { __codemas?: { gl?: THREE.WebGLRenderer } }).__codemas?.gl
        const before = gl?.info.programs?.length ?? null
        const t = performance.now()
        await warmPrograms()
        return { before, after: gl?.info.programs?.length ?? null, ms: Math.round(performance.now() - t) }
      },
    },
    /** Presence checks: demo bots, the remotes' resolved poses, and what this tab sends. */
    presence: {
      bot,
      inject: (s: PlayerState) => injectRemote(s),
      remove: (id: string) => removeRemote(id),
      /** Removes every bot and ghost. */
      clear: () => {
        const ids: string[] = []
        forEachRemote((id, _p, r) => r.bot && ids.push(id))
        ids.forEach(removeRemote)
        return ids.length
      },
      list: () =>
        remoteList().map((rt) => ({
          id: rt.id,
          pose: rt.pose.pose,
          pos: rt.pose.pos.toArray().map((v) => +v.toFixed(2)),
          yaw: +rt.pose.yaw.toFixed(3),
          fade: +rt.fade.toFixed(3),
          dist: +Math.sqrt(rt.d2).toFixed(1),
          bot: rt.r.bot,
          act: rt.r.state.act?.k ?? null,
          name: rt.r.state.username,
        })),
      /**
       * This tab's presence traffic (default: the last 5 s) and the send planner's view: packets sent and received a
       * second, the current intervals, who's moving, the project estimate against PRESENCE_BUDGET, and the last
       * packet's wire JSON and size.
       */
      stats: (windowMs?: number) => {
        const { last, ...s } = presenceStats(windowMs)
        const wire = last ? JSON.stringify(encodeState(last)) : null
        return { ...s, bytes: wire?.length ?? null, wire }
      },
      /** A packet's JSON and size for a state (default: a walker here with velocity and an activity). */
      encode: (s?: PlayerState) => {
        const st =
          s ??
          bot('bot:00000000-0000-4000-8000-000000000000', player.pos.x, player.pos.y, player.pos.z, player.yaw, {
            id: '8d5a1f3e-1c2b-4f6a-9e7d-2a1b3c4d5e6f',
            pitch: player.pitch,
            vel: [8.73, -0.4, -3.21],
            act: { k: 'train', ph: 2, s: 3, t0: worldNow() },
            tp: 3,
          })
        const wire = JSON.stringify(encodeState(st))
        return { bytes: wire.length, wire }
      },
      fade: ACT_FADE,
    },
    /**
     * The avatar's contact points as the rig solves them (Avatar.tsx's header): per pose (default: all), relative to
     * the root and facing −Z, in metres: the seat, the feet (between the sole middles), the hands and the head's centre.
     */
    avatar: {
      anchors: (pose?: AvatarPose, crouch = 0, lean = 0) => {
        const rig = makeRig()
        const m = makePartMatrices()
        const a = { handL: new THREE.Vector3(), handR: new THREE.Vector3(), feet: new THREE.Vector3(), seat: new THREE.Vector3() }
        const head = new THREE.Vector3()
        const cm = (v: THREE.Vector3) => v.toArray().map((n) => Math.round(n * 100) / 100 || 0)
        const out: Record<string, Record<string, number[]>> = {}
        for (const p of pose ? [pose] : TEST_POSES) {
          rig.pose = p
          rig.crouch = crouch
          rig.lean = lean
          partAnchors(solveAvatar(rig, m), a)
          head.set(0, 0.18, 0).applyMatrix4(m.head)
          out[p] = { seat: cm(a.seat), feet: cm(a.feet), handL: cm(a.handL), handR: cm(a.handR), head: cm(head) }
        }
        return out
      },
    },
    /**
     * The env stack: `push(owner, patch, blendSec?)`, `pop(owner, blendSec?)`, `stack()`, `now()` (the resolved values),
     * `shelter(id, box)` (returns its unregister), `clear()` pops every patch.
     */
    env: {
      push: (owner: string, patch: EnvPatch, blendSec?: number) => pushEnv(owner, patch, blendSec),
      pop: (owner: string, blendSec?: number) => popEnv(owner, blendSec),
      stack: envStack,
      now: () => ({ ...envNow, fogColor: '#' + envNow.fogColor.getHexString(), background: '#' + envNow.background.getHexString() }),
      shelter: (id: string, box: SnowShelter) => registerSnowShelter(id, box),
      clear: () => {
        for (const e of envStack()) popEnv(e.owner)
      },
    },
    /**
     * The world clock: `now()` (epoch ms), `sec()` (since 2026-12-01Z), `rail()` (this frame's rail sample), `skew()`,
     * `set(v, freeze?)` (like ?wt= and &wtfreeze=1: seconds to offset, an ISO date to run on from, null for the real
     * clock; `freeze` holds it there), `jumps(cb)`.
     */
    time: {
      now: worldNow,
      sec: worldSec,
      rail: railNow,
      skew: worldSkew,
      set: (v: string | number | null, freeze = false) => {
        setWorldDev(v, freeze)
        return new Date(worldNow()).toISOString()
      },
      jumps: onWorldClockJump,
    },
    build: () => ({ ...BUILD }),
    /** Seconds of simulated frame time the player's tick has run (exact steps under ?fps=N). */
    simTime: () => simT,
    onTick,
    /** Resolves once every mounted feature World and latched group has warmed and drawn (hooks.ts). */
    featuresReady,
    /** The backend kernel (`kernel.userId()`, `kernel.mode`, `kernel.demo`, `kernel.kv`…). */
    kernel,
    /** Per-player progress: `save(feature, v)`, `load(feature, dflt)`, `flush()` (sends whatever is waiting, now). */
    progress: { save: saveProgress, load: loadProgress, flush: flushProgress },
    /** Signs out as the menu does: the running activity ends ('signout') and unsent progress goes out first. */
    signOut: () => backend.signOut(),
    /** Each feature: switched on, mounted (latched), failed, and what its entry has. */
    features: featureStates,
    /** Every shader warm-up so far: name, programs before and after, ms. */
    latchLog,
    /**
     * The renderer's resident counts (programs, geometries, textures) and the JS heap where the browser tells. For draw
     * calls and triangles use `drawCalls()`: the renderer's own per-frame counters reset at every pass, so read
     * between frames they hold only the post-processing chain's last pass.
     */
    perf: () => {
      const gl = (w.__codemas as { gl?: THREE.WebGLRenderer } | undefined)?.gl
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
      return {
        programs: gl?.info.programs?.length ?? null,
        geometries: gl?.info.memory.geometries ?? null,
        textures: gl?.info.memory.textures ?? null,
        heapMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : null,
      }
    },
    perfSample,
  }

  // ?perf=1: frame times over the 5 s after the world is ready, in the console
  if (PERF) {
    const offPerf = useGame.subscribe((g) => {
      if (!g.worldReady) return
      offPerf()
      void perfSample(5).then((r) => console.log(`PERF avg=${r.avg} p95=${r.p95} max=${r.max} frames=${r.frames} programs=${r.programsBefore}→${r.programsAfter}`))
    })
  }

  // a hot update re-runs this module: drop the old registration and tick hooks first
  let offAuto: (() => void) | null = null
  import.meta.hot?.dispose(() => {
    offTest()
    offView()
    offSim()
    offAuto?.()
  })

  // ?activity=<id>: start once the world is ready and the player exists; other query keys become string params
  const q = new URLSearchParams(location.search)
  const autostart = q.get('activity') as ActivityId | null
  if (autostart) {
    const params: Record<string, string> = {}
    q.forEach((v, k) => {
      if (k !== 'activity') params[k] = v
    })
    let tries = 0
    offAuto = onTick(() => {
      const g = useGame.getState()
      if (!g.worldReady || g.phase !== 'ready' || !playerBound()) return
      // a few frames in, so the first camera pose has settled, and once every mounted feature has warmed up
      if (++tries < 10) return
      offAuto?.()
      offAuto = null
      void featuresReady()
        .then(() => startActivity(autostart, params))
        .then((ok) => {
          if (!ok) console.warn(`[codemas] ?activity=${autostart} did not start`)
        })
    })
  }
}
