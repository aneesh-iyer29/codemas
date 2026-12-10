/**
 * Queued teleports (transitions.ts): a move that a run's `ctx.teleport` queued is dropped when that run exits before
 * the move lands, so the exit's own placement wins (the sled's crash fade midpoint in the same frame gap as the ×
 * stranded the rider at the top of the hill); the framework's own moves are never dropped, and the latest move wins.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { SPAWN_PLAZA } from '../../src/lib/spawnLock.ts'
import { dropTeleportOf, queueTeleport, takeTeleport, teleportQueued } from '../../src/activity/transitions.ts'

/** Feet well inside the spawn plaza, so the pre-launch lock never moves them. */
const at = (dx: number) => new THREE.Vector3(SPAWN_PLAZA.x + dx, 0, SPAWN_PLAZA.z)

test("a run's own move is dropped when that run exits before it lands", () => {
  takeTeleport()
  queueTeleport(at(5), 0, null, true, true, 7)
  assert.equal(dropTeleportOf(7), true)
  assert.equal(teleportQueued(), false)
  assert.equal(takeTeleport(), null)
})

test("another run's move and the framework's own moves are kept", () => {
  takeTeleport()
  queueTeleport(at(5), 0, null, true, true, 8)
  assert.equal(dropTeleportOf(7), false)
  assert.equal(takeTeleport()?.owner, 8)
  // teleportPlayer, a held exit landing, an exit's own placement: owner 0
  queueTeleport(at(-5), 1, null, true)
  assert.equal(dropTeleportOf(0), false)
  assert.equal(dropTeleportOf(7), false)
  const q = takeTeleport()
  assert.equal(q?.owner, 0)
  assert.equal(q?.feet.x, SPAWN_PLAZA.x - 5)
})

test('the latest move wins, its owner with it', () => {
  takeTeleport()
  queueTeleport(at(5), 0, null, true, true, 7)
  // a teleportPlayer after the run's move replaces it, so the run's exit no longer drops anything
  queueTeleport(at(-5), 2, null, true)
  assert.equal(dropTeleportOf(7), false)
  const q = takeTeleport()
  assert.equal(q?.feet.x, SPAWN_PLAZA.x - 5)
  assert.equal(q?.yaw, 2)
})
