/**
 * The rail feature's World (build-rail changes 6 and 11; train.md §5): the ring's track, halts, crossings and bridges,
 * always mounted (permanent world, even with the feature switched off), and what runs on it.
 *
 * Nothing heavy happens at mount: once the world is ready, the 12 track chunks (each with its crossings, bridges and
 * halts), the halts' name boards and the shared lamps are built in idle-time slices of at most 4 ms, nearest chunk
 * first, then warmed and shown together; the colliders mount last. `featuresReady()` is held from mount until then,
 * so shots and census wait for the line.
 *
 * `featureOn('rail')` gates only what moves: with the switch off the line stands quiet (dials dark, arms down, signals
 * at danger, no trains). With it on, the trains (trainSet.ts) are built in the same idle slices, one car type a job,
 * and their cars near the player push the walker out (`registerMovingBlockers`). Per frame, far away, the work is the
 * timetable sample, a distance check per halt and crossing, and the trains' 30 car matrices. While an activity hides the
 * world (env `hideWorld`, as tesseract's pocket does), the line follows the overworld group: hidden, with no frame work.
 *
 * Dev: `?trainat=<stop>` stands the player on that stop's platform by a coach door, facing the line; `?trainspeed=<x>`
 * runs this page's rail clock x times as fast (from where it was at load; never the shared clock);
 * `__codemas.rail.runFrom(phase, speed = 1)` runs it on from that phase of the period (for shots of running trains;
 * `__codemas.train.run()` hands it back to the world clock).
 */
import { useEffect, useRef, useState } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { featureOn, holdFeaturesReady, registerMovingBlockers, teleportPlayer, useFeatureFrame, warmPrograms } from '../../activity'
import { useGame } from '../../lib/store'
import { FixedColliders, propMaterialBare, type ColliderDef } from '../sectors/scatter'
import { boardMesh } from './boards'
import { bridgeColliders } from './bridges'
import { CrossingFx, crossingColliders } from './crossings'
import { ChunkLod, farRibbon } from './farLod'
import { HaltFx, haltColliders } from './halts'
import { Geo, newTrackAt, trackAt } from './kit'
import { LampPool } from './lamps'
import { trackCoords } from './route'
import { PERIOD, railNow, setRailClock, STOPS } from './timetable'
import { CHUNKS, chunkRange, chunkTasks } from './trackMesh'
import { trainJobs, type TrainSet } from './trainSet'

/** The most one idle slice spends (a job already started runs to its end; jobs are a few ms at most). */
const SLICE_MS = 4
/** What a slice plans to: the margin covers a job dearer than its kind's last and the timer's 0.1 ms grain. */
const SLICE_PLAN = 3.6

type Abort = { aborted: boolean }

/** What the idle build did (dev: `__codemas.rail.build`). Times in ms; `at` from the build's start. */
export type BuildStats = { jobs: number; slices: number; work: number; longestJob: number; longestLabel: string; longestSlice: number; startedAt: number; doneAt: number; draws: number; tris: number }

/**
 * Runs `jobs` in idle-time slices, starting no job that would end past SLICE_PLAN by its kind's costliest run so far (a
 * kind is its label without the numbers: 'chunk 3' is a 'chunk #'), or by the costliest job so far for a kind not yet
 * run; the first job of a slice always runs. Resolves once all have run, or as soon as `abort` is set.
 */
function runIdle(jobs: readonly (() => void)[], labels: readonly string[], abort: Abort, stats: BuildStats): Promise<void> {
  return new Promise((resolve, reject) => {
    const idle: (cb: (d: { timeRemaining(): number; didTimeout: boolean }) => void) => void =
      typeof requestIdleCallback === 'function'
        ? (cb) => requestIdleCallback(cb, { timeout: 250 })
        : (cb) => setTimeout(() => cb({ timeRemaining: () => SLICE_MS, didTimeout: true }), 16)
    let i = 0
    const costliest = new Map<string, number>()
    const kind = (label: string) => label.replace(/\d+/g, '#')
    const slice = (d: { timeRemaining(): number; didTimeout: boolean }) => {
      if (abort.aborted) return resolve()
      const t0 = performance.now()
      try {
        while (i < jobs.length) {
          const t = performance.now() - t0
          const k = kind(labels[i])
          const guess = costliest.get(k) ?? stats.longestJob
          if (t > 0 && (t + guess > SLICE_PLAN || (!d.didTimeout && d.timeRemaining() < guess))) break
          const j0 = performance.now()
          jobs[i++]()
          const took = performance.now() - j0
          costliest.set(k, Math.max(costliest.get(k) ?? 0, took))
          stats.work += took
          if (took > stats.longestJob) {
            stats.longestJob = took
            stats.longestLabel = labels[i - 1]
          }
        }
      } catch (e) {
        return reject(e instanceof Error ? e : new Error(String(e)))
      }
      stats.slices++
      stats.longestSlice = Math.max(stats.longestSlice, performance.now() - t0)
      if (i < jobs.length) idle(slice)
      else resolve()
    }
    idle(slice)
  })
}

type Fx = { pool: LampPool; halts: HaltFx; crossings: CrossingFx; trains: TrainSet | null; lod: ChunkLod; boards: THREE.Object3D | null }
type Colliders = { solid: ColliderDef[]; rideable: ColliderDef[] }

export default function Rail() {
  const ready = useGame((s) => s.worldReady)
  const getThree = useThree((s) => s.get)
  const root = useRef<THREE.Group>(null)
  const hold = useRef<((failed?: boolean) => void) | null>(null)
  const fx = useRef<Fx | null>(null)
  /** The overworld group, found on the first frame (undefined until then, null if the scene has none). */
  const overworld = useRef<THREE.Object3D | null | undefined>(undefined)
  const [colliders, setColliders] = useState<Colliders | null>(null)
  const [failure, setFailure] = useState<Error | null>(null)
  if (failure) throw failure

  // featuresReady waits for the line from the first frame, not from worldReady, so no shot slips in between
  useEffect(() => {
    const release = holdFeaturesReady('rail')
    hold.current = release
    return () => {
      hold.current = null
      release()
    }
  }, [])

  useEffect(() => {
    const parent = root.current
    if (!ready || !parent) return
    const abort: Abort = { aborted: false }
    const group = new THREE.Group()
    group.name = 'rail-static'
    group.visible = false
    parent.add(group)
    const owned: { dispose(): void }[] = []
    const material = propMaterialBare()

    // the chunks in order of distance from where the camera is at "ready"
    const cam = getThree().camera.getWorldPosition(new THREE.Vector3())
    const t = newTrackAt()
    const order = Array.from({ length: CHUNKS }, (_, c) => c)
    const mid = order.map((c) => {
      const [a, b] = chunkRange(c)
      trackAt((a + b) / 2, t)
      return { x: t.x, z: t.z }
    })
    order.sort((p, q) => (mid[p].x - cam.x) ** 2 + (mid[p].z - cam.z) ** 2 - ((mid[q].x - cam.x) ** 2 + (mid[q].z - cam.z) ** 2))

    const jobs: (() => void)[] = [], labels: string[] = []
    const job = (label: string, fn: () => void) => {
      jobs.push(fn)
      labels.push(label)
    }
    const stats: BuildStats = { jobs: 0, slices: 0, work: 0, longestJob: 0, longestLabel: '', longestSlice: 0, startedAt: performance.now(), doneAt: 0, draws: 0, tris: 0 }
    const lod = new ChunkLod()
    for (const c of order) {
      const g = new Geo(1 << 15)
      chunkTasks(c, g).forEach((fn, k) => job(`chunk ${c} part ${k}`, fn))
      job(`chunk ${c} mesh`, () => {
        const geo = g.build()
        if (!geo) return
        owned.push(geo)
        stats.draws++
        stats.tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3
        const m = new THREE.Mesh(geo, material)
        m.name = `rail-chunk-${c}`
        m.castShadow = true
        m.receiveShadow = true
        m.matrixAutoUpdate = false
        m.updateMatrix()
        group.add(m)
        lod.add(m, c)
      })
    }
    job('far ribbon', () => {
      const ribbon = farRibbon(material, lod)
      group.add(ribbon)
      owned.push(ribbon.geometry, ribbon.material as THREE.Material)
    })
    let built: Fx | null = null
    job('lamps, dials and arms', () => {
      const pool = new LampPool()
      const halts = new HaltFx(pool)
      const crossings = new CrossingFx(pool)
      group.add(pool.build(), halts.arms, crossings.arms)
      owned.push(pool, halts, crossings)
      built = { pool, halts, crossings, trains: null, lod, boards: null }
    })
    let trains: TrainSet | null = null
    let unblock: (() => void) | null = null
    if (featureOn('rail'))
      for (const j of trainJobs((set) => {
        trains = set
        owned.push(set)
        parent.add(set.group)
      }))
        job(j.label, j.run)
    job('boards', () => {
      const boards = boardMesh()
      group.add(boards)
      owned.push(boards.geometry, boards.material as THREE.Material)
      if (built) built.boards = boards
    })
    const solid: ColliderDef[] = [], rideable: ColliderDef[] = []
    job('halt colliders', () => solid.push(...haltColliders()))
    job('crossing colliders', () => {
      const k = crossingColliders()
      solid.push(...k.solid)
      rideable.push(...k.rideable)
    })
    job('bridge colliders', () => {
      const k = bridgeColliders()
      solid.push(...k.solid)
      rideable.push(...k.rideable)
    })

    stats.jobs = jobs.length
    if (import.meta.env.DEV) devRail().build = stats
    runIdle(jobs, labels, abort, stats)
      .then(() => (abort.aborted ? undefined : Promise.all([warmPrograms(group), trains ? warmPrograms(trains.group) : undefined])))
      .then(() => {
        if (abort.aborted) return
        stats.doneAt = performance.now() - stats.startedAt
        group.visible = true
        fx.current = built && { ...built, trains }
        if (trains) unblock = registerMovingBlockers(trains.fill)
        if (import.meta.env.DEV) Object.assign(devRail(), { trains, lod })
        setColliders({ solid, rideable })
        hold.current?.()
      })
      .catch((e: unknown) => {
        if (abort.aborted) return
        hold.current?.(true)
        setFailure(e instanceof Error ? e : new Error(String(e)))
      })

    return () => {
      abort.aborted = true
      fx.current = null
      unblock?.()
      group.removeFromParent()
      for (const o of owned) o.dispose()
    }
  }, [ready, getThree])

  // dev: ?trainat=<stop>, ?trainspeed=<x>, __codemas.rail.runFrom
  useEffect(() => {
    if (!import.meta.env.DEV || !ready) return
    devRail().runFrom = (phase: number, speed = 1) => {
      let w0: number | null = null
      setRailClock((w) => {
        w0 ??= w
        return Math.floor(w0 / PERIOD) * PERIOD + phase + (w - w0) * speed
      })
    }
    const q = new URLSearchParams(location.search)
    const at = q.get('trainat')
    if (at) {
      const stop = STOPS.find((s) => s.id === at || s.name.toLowerCase() === at.toLowerCase())
      if (stop?.stands.length) {
        // the middle coach's front-door stand (3.45 m out on the platform; Central's is inside the line), facing the
        // line square on: the stands face their site, which can lie well off to one side
        const [x, y, z] = stop.stands[Math.min(2, stop.stands.length - 1)]
        const tc = { s: 0, d: 0 }
        trackCoords(x, z, tc)
        const t = trackAt(tc.s, newTrackAt()), k = tc.d > 0 ? -1 : 1
        teleportPlayer(new THREE.Vector3(x, y, z), Math.atan2(-k * t.ox, -k * t.oz), { pitch: 0.05 })
      } else console.warn(`[rail] ?trainat=${at}: no such stop (${STOPS.map((s) => s.id).join(', ')})`)
    }
    const speed = Number(q.get('trainspeed'))
    if (!(speed > 0) || speed === 1) return
    let w0: number | null = null
    setRailClock((w) => {
      w0 ??= w
      return w0 + (w - w0) * speed
    })
    return () => setRailClock(null)
  }, [ready])

  useFeatureFrame((state, dt) => {
    const f = fx.current, r = root.current
    if (!f || !r) return
    // an activity that hides the world (env hideWorld: tesseract's pocket) hides the line with it and stops its frame
    // work; the overworld group's own visibility carries that switch and the map's exception (the map shows it)
    if (overworld.current === undefined) overworld.current = state.scene.getObjectByName('overworld') ?? null
    r.visible = overworld.current?.visible ?? true
    if (!r.visible) return
    const t = railNow()
    const on = featureOn('rail')
    const p = state.camera.position
    f.halts.update(t, dt, p.x, p.z, on)
    f.crossings.update(t, p.x, p.z, on)
    f.pool.flush()
    f.lod.update(p.x, p.y, p.z)
    // past FAR everywhere (no chunk shown) the arms, semaphores and boards are specks: hide their draws too
    const near = f.lod.shown > 0
    f.halts.arms.visible = f.crossings.arms.visible = near
    if (f.boards) f.boards.visible = near
    f.trains?.update(t, dt, state.camera)
  })

  return (
    <group name="rail" ref={root}>
      {colliders && <FixedColliders colliders={colliders.solid} tag="rail" />}
      {colliders && colliders.rideable.length > 0 && <FixedColliders colliders={colliders.rideable} tag="rideable" />}
    </group>
  )
}

/** Dev: `__codemas.rail` (conflicts.ts installs it at boot; Rail adds `build`). */
function devRail(): Record<string, unknown> {
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  const c = (w.__codemas ??= {})
  return (c.rail ??= {}) as Record<string, unknown>
}
