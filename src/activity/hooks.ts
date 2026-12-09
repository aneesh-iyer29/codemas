/** Small shared helpers for activities and features (FEATURES.md §2.8, §2.14, §2.15). */
import { Component, createElement, Suspense, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from 'react'
import { useFrame, useThree, type RootState } from '@react-three/fiber'
import type * as THREE from 'three'
import { WebGLRenderTarget } from 'three'
import { isChunkError, noteNewVersion, useGame } from '../lib/store'
import { player } from '../lib/runtime'
import { SHOT } from '../lib/devflags'
import { Safe } from '../world/Safe'

let reducedQuery: MediaQueryList | null = null
/** Whether the player asked for less motion. Every fade, shake and idle animation checks it. */
export function prefersReducedMotion(): boolean {
  if (typeof matchMedia === 'undefined') return false
  reducedQuery ??= matchMedia('(prefers-reduced-motion: reduce)')
  return reducedQuery.matches
}

type BoundaryProps = { title: string; onError: () => void; children?: ReactNode }

/**
 * Wraps a running activity's Hud and World. An error inside ends the activity (`'error'`) and shows one toast
 * ("{Title} needs a moment" / "Try again in a bit."), instead of taking the whole game down. A chunk that failed to
 * load because a deploy replaced it shows "A new version is ready" instead of the toast.
 */
export class ActivityBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(`[codemas] ${this.props.title} failed`, error, info.componentStack)
    if (isChunkError(error)) noteNewVersion()
    else useGame.getState().toast({ title: `${this.props.title} needs a moment`, body: 'Try again in a bit.' })
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : (this.props.children ?? null)
  }
}

// ---- near the player ---------------------------------------------------------------------------------------------
/** A point in world metres; an anchor's own `r` (a FeatureEntry `near` anchor's) adds to the distance asked for. */
export type NearPoint = { x: number; z: number; r?: number }
type Watcher = { anchors: readonly NearPoint[]; r: number; fire: () => void }
const watchers = new Set<Watcher>()
let pollTimer: ReturnType<typeof setInterval> | null = null

/**
 * Whether the player stands within `r` (plus the anchor's own r) of any anchor. Shot mode counts as near everything.
 * Outside it nothing is near before the world is ready, so no feature chunk loads under the loading screen (FEATURES.md
 * §5.2.3; the player still stands at SPAWN then anyway).
 */
function isNear(anchors: readonly NearPoint[], r: number): boolean {
  if (SHOT || !anchors.length) return true
  if (!useGame.getState().worldReady) return false
  const px = player.pos.x
  const pz = player.pos.z
  for (const a of anchors) {
    const d = r + (a.r ?? 0)
    const dx = px - a.x
    const dz = pz - a.z
    if (dx * dx + dz * dz <= d * d) return true
  }
  return false
}
function poll() {
  for (const w of [...watchers]) {
    if (watchers.has(w) && isNear(w.anchors, w.r)) {
      watchers.delete(w)
      w.fire()
    }
  }
  if (!watchers.size && pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}
// the moment the world is ready, check at once (not up to 250 ms later), so a latch near the player begins its warm-up
// before featuresReady() can call the world settled
useGame.subscribe((s, p) => {
  if (s.worldReady && !p.worldReady && watchers.size) poll()
})

/**
 * @internal Calls `fire` once, the first time the player is within `r` m of any anchor (checked now, then 4 times a
 * second from a timer, never per frame), counting from when the world is ready. Shot mode and an empty list fire at
 * once. Returns the cancel.
 */
export function watchNear(anchors: readonly NearPoint[], r: number, fire: () => void): () => void {
  if (isNear(anchors, r)) {
    fire()
    return () => {}
  }
  const w: Watcher = { anchors, r, fire }
  watchers.add(w)
  pollTimer ??= setInterval(poll, 250)
  return () => {
    watchers.delete(w)
  }
}

/**
 * Calls `load` once, the first time the player comes within `r` m of any anchor (plus the anchor's own `r`, if it has
 * one), to fetch a chunk before it's needed: `prefetchNear(anchors, 60, () => import('./Pocket'))` or
 * `() => prefetchActivity('build')`. A failed prefetch is only logged (the real load reports its own failure).
 * Checked 4 times a second from when the world is ready, never per frame; at once in shot mode. Returns the cancel.
 */
export function prefetchNear(anchors: readonly NearPoint[], r: number, load: () => unknown): () => void {
  return watchNear(anchors, r, () => {
    try {
      const p = load() as { then?: unknown } | undefined
      if (p && typeof p.then === 'function') (p as Promise<unknown>).then(undefined, (e) => console.warn('[codemas] prefetch failed', e))
    } catch (e) {
      console.warn('[codemas] prefetch failed', e)
    }
  })
}

// ---- shader warm-up and readiness -------------------------------------------------------------------------------
/** One group's warm-up, for `shoot --perf` and `__codemas.latchLog()`. */
export type LatchRecord = { name: string; programsBefore: number; programsAfter: number; ms: number; at: number }
const warming = new Map<number, string>()
const failedWarm = new Set<string>()
const doneWarm = new Set<string>()
const latchRecords: LatchRecord[] = []
let warmSeq = 0

/** @internal Marks something as loading or warming: `featuresReady` waits for it. Returns the token for `endWarm`. */
export function beginWarm(name: string): number {
  const t = ++warmSeq
  warming.set(t, name)
  return t
}
/** @internal Done (`failed`: it won't come; featuresReady reports it). */
export function endWarm(token: number, failed = false): void {
  const name = warming.get(token)
  if (name === undefined) return
  warming.delete(token)
  if (failed) failedWarm.add(name)
  else doneWarm.add(name)
}
/** @internal registry.ts: something that warmed and showed has failed since, so featuresReady lists it as failed. */
export function markWarmFailed(name: string): void {
  doneWarm.delete(name)
  failedWarm.add(name)
}

/**
 * Holds `featuresReady()` (and so shoot.mjs's shots, census and `--js`) until you call the returned release: for a
 * World that keeps building after its first frame, such as rail's track built in idle-time slices. Name it after what
 * it waits for (`'rail-track'`). Release once on every path; `release(true)` reports it as failed. Warm what you build
 * with `warmPrograms(group)` before you show it.
 */
export function holdFeaturesReady(name: string): (failed?: boolean) => void {
  const token = beginWarm(name)
  return (failed = false) => endWarm(token, failed)
}
/** @internal Every warm-up so far (dev and shot tools). */
export function latchLog(): LatchRecord[] {
  return latchRecords.slice()
}

type Renderer = { gl: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera }
let composerLike: WebGLRenderTarget | null = null
/**
 * @internal `gl.compileAsync(obj, camera, scene)`, compiling the programs the frame will use. The scene is always drawn
 * into the post-processing chain's buffer, and three picks a program's output colour space (and tone mapping) by
 * whether a render target is bound: compiled straight for the canvas, every program comes out as a variant the
 * composer never draws with, and the first frame compiles the real ones anyway. So a 1×1 target is bound while
 * three builds the programs (the synchronous part of compileAsync), then the previous target is put back.
 */
export function compileAsDrawn(gl: THREE.WebGLRenderer, obj: THREE.Object3D, camera: THREE.Camera, scene?: THREE.Scene): Promise<unknown> {
  composerLike ??= new WebGLRenderTarget(1, 1)
  const prev = gl.getRenderTarget()
  const face = gl.getActiveCubeFace()
  const level = gl.getActiveMipmapLevel()
  gl.setRenderTarget(composerLike)
  try {
    return gl.compileAsync(obj, camera, scene)
  } finally {
    gl.setRenderTarget(prev, face, level)
  }
}
/**
 * Compiles the shaders of `obj`'s whole subtree (hidden objects too) with the scene's lights and fog, as the frame
 * draws them, so showing it later costs no compile. Never rejects.
 */
export async function warmObject(obj: THREE.Object3D, r: Renderer, name: string): Promise<LatchRecord> {
  const before = r.gl.info.programs?.length ?? 0
  const t0 = performance.now()
  try {
    await compileAsDrawn(r.gl, obj, r.camera, r.scene)
  } catch (e) {
    console.warn(`[codemas] ${name}: shader warm-up failed`, e)
  }
  const rec = { name, programsBefore: before, programsAfter: r.gl.info.programs?.length ?? 0, ms: Math.round(performance.now() - t0), at: Math.round(performance.now()) }
  latchRecords.push(rec)
  if (latchRecords.length > 200) latchRecords.shift()
  return rec
}
/** Two animation frames: the next frame has drawn whatever changed before this call. */
const twoFrames = () => new Promise<void>((res) => requestAnimationFrame(() => requestAnimationFrame(() => res())))

/**
 * @internal Hides `obj` now, warms its shaders, shows it, and resolves once a frame has drawn it (FEATURES.md §2.14).
 * `featuresReady` waits for it.
 */
export function warmAndReveal(obj: THREE.Object3D, r: Renderer, name: string): Promise<void> {
  obj.visible = false
  const token = beginWarm(name)
  return warmObject(obj, r, name)
    .then(() => {
      obj.visible = true
      return twoFrames()
    })
    .finally(() => endWarm(token))
}

/** What `featuresReady` resolves with. */
export type FeaturesStatus = { ok: boolean; ms: number; mounted: string[]; pending: string[]; failed: string[] }
/**
 * Resolves once the world is ready and every mounted feature World and latched group has rendered a frame and finished
 * its shader warm-up (with nothing new started for 100 ms), or after `timeoutMs` with `ok: false` and what is still
 * pending. Never rejects. shoot.mjs awaits it after `ready()`.
 */
export function featuresReady(timeoutMs = 30_000): Promise<FeaturesStatus> {
  const t0 = performance.now()
  return new Promise((resolve) => {
    let quiet = 0
    const status = (ok: boolean): FeaturesStatus => ({
      ok,
      ms: Math.round(performance.now() - t0),
      // a warm-up can still finish after its feature failed: failed wins
      mounted: [...doneWarm].filter((n) => !failedWarm.has(n)).sort(),
      pending: [...new Set(warming.values())].sort(),
      failed: [...failedWarm].sort(),
    })
    const check = () => {
      // features start mounting with the world, so nothing counts as settled before it is ready; three quiet checks
      // 50 ms apart are 100 ms with nothing new started
      quiet = warming.size || !useGame.getState().worldReady ? 0 : quiet + 1
      if (quiet >= 3) return resolve(status(true))
      if (performance.now() - t0 > timeoutMs) return resolve(status(false))
      setTimeout(check, 50)
    }
    check()
  })
}

/**
 * A one-way latch for heavy parts of a feature or sector (FEATURES.md §2.14): `near` turns true, for good, the first
 * time the player comes within `r` m of any anchor (plus the anchor's own `r`, if it has one), counting from when the
 * world is ready; in shot mode at once. Mount the group then and pass it `ref`: the group is hidden as it mounts, its
 * shaders compile (`compileAsync`, with the scene's lights and fog), and it shows once they are ready, so walking up
 * to it never hitches. Shared materials already in use compile nothing.
 *
 *   const latch = useNearLatch(COURSE, 60)
 *   return latch.near ? <group ref={latch.ref}>…</group> : null
 *
 * Don't set `visible` on that group yourself. **A `lazy()` part needs its own `<Suspense fallback={null}>` (and a
 * `Safe`) right around the latched group**, so the group mounts with its content and the warm-up sees all of it.
 * Without one, the nearest Suspense up the tree is the loader's: on walk-up React hides the whole scene until the
 * chunk arrives (and stops every `useFrame` in it), and a failed chunk takes the whole sector down. `<NearLatch>` does
 * all of this for you. Checked 4 times a second from a timer, never per frame. `featuresReady` waits for the warm-up.
 */
export function useNearLatch(anchors: readonly NearPoint[], r: number): { near: boolean; ref: (obj: THREE.Object3D | null) => void } {
  const [near, setNear] = useState(() => isNear(anchors, r))
  const get = useThree((s) => s.get)
  const anchorsRef = useRef(anchors)
  anchorsRef.current = anchors
  useEffect(() => {
    if (near) return
    return watchNear(anchorsRef.current, r, () => setNear(true))
  }, [near, r])
  const self = useRef<{ warmed: WeakSet<THREE.Object3D>; ref: (obj: THREE.Object3D | null) => void } | null>(null)
  if (!self.current) {
    const warmed = new WeakSet<THREE.Object3D>()
    self.current = {
      warmed,
      ref: (obj) => {
        if (!obj || warmed.has(obj)) return
        warmed.add(obj)
        const { gl, scene, camera } = get()
        void warmAndReveal(obj, { gl, scene, camera }, obj.name || 'latched group')
      },
    }
  }
  return { near, ref: self.current.ref }
}

/** Holds `featuresReady` while mounted: a NearLatch's Suspense fallback, so a shot waits for the chunk too. */
function HoldReady({ name }: { name: string }): null {
  useEffect(() => {
    const token = beginWarm(name)
    return () => endWarm(token)
  }, [name])
  return null
}

/**
 * `useNearLatch` in its safe form, for heavy (often `lazy()`) parts of a feature's World or sector:
 *
 *   <NearLatch name="sled-course" anchors={COURSE} r={60}><CourseArt /></NearLatch>
 *
 * Nothing renders until the player is within `r` m of an anchor (counting from when the world is ready; shot mode: at
 * once). Then the children mount inside their own error boundary and `<Suspense>` (drawing nothing while a chunk
 * loads), in a `<group name={name}>` that stays hidden until its shaders are compiled. So a lazy chunk never suspends
 * the scene around it, a broken or missing chunk drops only this part (and logs `name`), and walking up never
 * hitches. `featuresReady` waits for the chunk and the warm-up (and lists `name` as failed if it broke).
 */
export function NearLatch(p: { anchors: readonly NearPoint[]; r: number; name: string; children?: ReactNode }): ReactNode {
  const latch = useNearLatch(p.anchors, p.r)
  if (!latch.near) return null
  return createElement(Safe, {
    name: p.name,
    onError: () => markWarmFailed(p.name),
    children: createElement(
      Suspense,
      { fallback: createElement(HoldReady, { name: p.name }) },
      createElement('group', { name: p.name, ref: latch.ref }, p.children),
    ),
  })
}

/**
 * `useFrame` for feature code, with the same callback and priority (keep the default 0: the composer renders at 1).
 * R3F runs every frame callback in one loop with no try/catch, so a plain `useFrame` that throws cuts every frame
 * short: the hooks after it, the camera's composer pass and the render stop, and the picture freezes. This one stops
 * calling `cb` at its first throw and hands the error to the nearest error boundary: your feature World's (the
 * feature unmounts with its one toast), an activity World's (the activity ends), or a `<NearLatch>`'s. Use it instead
 * of `useFrame` everywhere under `src/features/` (a framework test checks).
 */
export function useFeatureFrame(cb: (state: RootState, dt: number) => void, priority = 0): void {
  const dead = useRef(false)
  const [failed, setFailed] = useState<{ error: unknown } | null>(null)
  if (failed) throw failed.error instanceof Error ? failed.error : new Error(String(failed.error))
  useFrame((state, dt) => {
    if (dead.current) return
    try {
      cb(state, dt)
    } catch (error) {
      // the boundary logs it (and R3F reports it) when the next render throws it
      dead.current = true
      setFailed({ error })
    }
  }, priority)
}
