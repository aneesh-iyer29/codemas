/**
 * Queued teleports through the driver (driver.ts makeCtx and applyExit, with transitions.ts and store.ts): a run's
 * ctx.teleport is refused once its exit is queued, a move it queued that hasn't landed is dropped when it exits, and
 * the exit places the player (the sled's crash fade midpoint in the same frame gap as the × stranded the rider 246 m
 * outside the wall). A move exit() itself queues, and the framework's own moves (teleportPlayer), still win.
 *
 * Real driver, store and transitions with a fake physics handle (no colliders, so findStandSpot falls back to the
 * terrain). No feature can be switched on under the test loader (production, no VITE_FEATURES), so this file's own
 * load hook switches 'sled' on in flags.ts for this test process only.
 */
import { registerHooks } from 'node:module'

registerHooks({
  load(url, context, nextLoad) {
    const r = nextLoad(url, context)
    if (!url.endsWith('/src/features/flags.ts')) return r
    const text = typeof r.source === 'string' ? r.source : new TextDecoder().decode(r.source as Uint8Array)
    return { ...r, source: text + "\non.add('sled')\n" }
  },
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'

const g = globalThis as unknown as Record<string, unknown>
g.document = { activeElement: null, pointerLockElement: null, querySelector: () => null, body: {}, exitPointerLock() {} }
g.window ??= globalThis
g.requestAnimationFrame ??= (cb: (t: number) => void) => setTimeout(() => cb(performance.now()), 16)

const { registerActivity } = await import('../../src/activity/registry.ts')
const store = await import('../../src/activity/store.ts')
const driver = await import('../../src/activity/driver.ts')
const tr = await import('../../src/activity/transitions.ts')
const { useGame } = await import('../../src/lib/store.ts')
const { groundHeight } = await import('../../src/world/shape.ts')
const { SPAWN_PLAZA } = await import('../../src/lib/spawnLock.ts')
const { CENTER_UP } = await import('../../src/activity/standSpot.ts')

// ---- a fake body ---------------------------------------------------------------------------------------------------
const body = {
  t: { x: 0, y: 0, z: 0 },
  translation() {
    return { ...this.t }
  },
  setTranslation(v: { x: number; y: number; z: number }) {
    this.t = { ...v }
  },
  setNextKinematicTranslation(v: { x: number; y: number; z: number }) {
    this.t = { ...v }
  },
}
const collider = { enabled: true, setEnabled(b: boolean) { this.enabled = b } }
class Ray {
  origin: { x: number; y: number; z: number }
  dir: unknown
  constructor(o: { x: number; y: number; z: number }, d: unknown) {
    this.origin = { ...o }
    this.dir = d
  }
}
const rapier = { Ray, Capsule: class {}, QueryFilterFlags: { EXCLUDE_SENSORS: 8 } }
const world = { castRayAndGetNormal: () => null, intersectionWithShape: () => null }
driver.bindPlayer({ world, rapier, body, collider, controller: {} } as never)
useGame.setState({ phase: 'ready', worldReady: true, mode: 'play', modal: null, recovering: false, growing: false } as never)

const feet = () => ({ x: +body.t.x.toFixed(2), z: +body.t.z.toFixed(2), y: +(body.t.y - CENTER_UP - 0.05).toFixed(2) })
const ground = (x: number, z: number) => new THREE.Vector3(x, groundHeight(x, z), z)
// points well apart, all inside the spawn plaza (the pre-launch lock is off under the test loader anyway)
const START = ground(SPAWN_PLAZA.x, SPAWN_PLAZA.z)
const EXIT_POSE = ground(SPAWN_PLAZA.x + 10, SPAWN_PLAZA.z)
const FAR = ground(SPAWN_PLAZA.x - 20, SPAWN_PLAZA.z + 10)
const OTHER = ground(SPAWN_PLAZA.x, SPAWN_PLAZA.z + 20)

// ---- the activity ----------------------------------------------------------------------------------------------------
type Ctx = { teleport(p: THREE.Vector3, yaw: number): void; end(r?: string): void }
let ctxRef: Ctx | null = null
const hooks: { update?: (c: Ctx) => void; exit?: (c: Ctx, r: string) => void } = {}
const exits: string[] = []
const mod = {
  enter(c: Ctx) {
    ctxRef = c
  },
  update(c: Ctx) {
    const f = hooks.update
    hooks.update = undefined
    f?.(c)
  },
  pose(out: { pos: THREE.Vector3 }) {
    out.pos.set(START.x, START.y + 1.6, START.z)
  },
  exit(r: string) {
    exits.push(r)
    const f = hooks.exit
    hooks.exit = undefined
    if (ctxRef) f?.(ctxRef, r)
  },
  exitPose() {
    return { pos: EXIT_POSE.clone(), yaw: 0 }
  },
}
const def = (id: string) => ({ id, feature: 'sled', title: id, exitLabel: 'x', badge: 'b', movement: 'pose', pointer: 'free', presence: 'event', policy: {}, touch: 'none', load: async () => ({ default: mod }) })
registerActivity(def('sled') as never)
registerActivity(def('ski') as never)

async function begin(id = 'sled') {
  // stand at START with nothing running
  tr.takeTeleport()
  tr.queueTeleport(START, 0, null, true)
  driver.activityTick(1 / 60)
  assert.equal(await store.startActivity(id as never, {}), true)
  driver.activityTick(1 / 60)
  assert.equal(store.activeId(), id)
}
const tick = () => driver.activityTick(1 / 60)
const at = (p: THREE.Vector3) => ({ x: +p.x.toFixed(2), z: +p.z.toFixed(2), y: +p.y.toFixed(2) })

test('the bug: a run teleport and the exit in one frame gap: the exit placement wins', async () => {
  await begin()
  ctxRef!.teleport(FAR, 0) // a fade midpoint between frames
  store.endActivity('button') // the × in the same gap
  tick()
  assert.equal(store.activeId(), null)
  assert.deepEqual(feet(), at(EXIT_POSE))
  tick()
  assert.deepEqual(feet(), at(EXIT_POSE))
})

test('the other order: the exit first, then the run teleport (refused)', async () => {
  await begin()
  store.endActivity('button')
  ctxRef!.teleport(FAR, 0)
  assert.equal(tr.teleportQueued(), false)
  tick()
  assert.deepEqual(feet(), at(EXIT_POSE))
})

test("a move exit() itself queues still wins", async () => {
  await begin()
  hooks.exit = (c) => c.teleport(OTHER, 0)
  store.endActivity('button')
  tick()
  assert.deepEqual(feet(), at(OTHER))
})

test('teleportPlayer during the activity wins, and a later run teleport in the same gap is refused', async () => {
  await begin()
  assert.equal(tr.teleportPlayer(OTHER, 0), true)
  ctxRef!.teleport(FAR, 0)
  tick()
  assert.equal(exits.at(-1), 'teleport')
  assert.deepEqual(feet(), at(OTHER))
})

test('teleport then end in the same update: the move is dropped (behaviour change)', async () => {
  await begin()
  hooks.update = (c) => {
    c.teleport(FAR, 0)
    c.end('done')
  }
  tick() // update queues both
  tick() // exit applies
  assert.deepEqual(feet(), at(EXIT_POSE))
})

test("'replaced': the old run's move in the same gap as the new start is dropped", async () => {
  await begin('sled')
  ctxRef!.teleport(FAR, 0)
  assert.equal(await store.startActivity('ski' as never, {}), true)
  tick()
  assert.equal(store.activeId(), 'ski')
  assert.deepEqual(feet(), at(EXIT_POSE))
  store.endActivity('button')
  tick()
})

test('held exit: the run move dropped, the placement lands behind the veil (collider back, tp bumped once)', async () => {
  await begin()
  const tp0 = tr.teleportCount()
  ctxRef!.teleport(FAR, 0)
  hooks.exit = (c) => void (c as unknown as { transition(s: object): Promise<void> }).transition({ out: 40, hold: 0, in: 40 })
  store.endActivity('button')
  assert.equal(tick(), driver.TICK_SKIP)
  assert.deepEqual(feet(), at(START)) // held: the body stays put
  await new Promise((r) => setTimeout(r, 60))
  tick()
  assert.deepEqual(feet(), at(EXIT_POSE))
  assert.equal(collider.enabled, true)
  assert.equal(tr.teleportCount(), tp0 + 1)
  await new Promise((r) => setTimeout(r, 120))
})

test("'error': update queues a move and then throws: the move is dropped, the exit places", async () => {
  await begin()
  hooks.update = (c) => {
    c.teleport(FAR, 0)
    throw new Error('boom (expected by this test)')
  }
  const err = console.error
  console.error = () => {}
  try {
    tick()
    tick()
  } finally {
    console.error = err
  }
  assert.equal(exits.at(-1), 'error')
  assert.deepEqual(feet(), at(EXIT_POSE))
})

test('a pose run that teleported earlier (landed) and the exit: parked follows the landed move, exitPose still wins', async () => {
  await begin()
  ctxRef!.teleport(OTHER, 0)
  tick() // lands while running (pose: parked moves to OTHER)
  assert.deepEqual(feet(), at(OTHER))
  store.endActivity('button')
  tick()
  assert.deepEqual(feet(), at(EXIT_POSE))
})
