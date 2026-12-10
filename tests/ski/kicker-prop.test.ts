/**
 * The drawn kicker (park.ts kickerProp) is the snow skis ride (kickers.ts kickerProfile, surface.ts): rays straight
 * down onto its top meet it at the profile's height all along it and across it, so a skier's skis neither sink into
 * the drawn ramp nor float over it.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { kickerProp } from '../../src/world/sectors/ski/park.ts'
import { KICKER, kickerProfile } from '../../src/world/sectors/ski/kickers.ts'

test('rays down onto the drawn kicker meet the profile skis ride (within 8 mm: the ramp is drawn in chords)', () => {
  const geo = kickerProp().solid!
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  mesh.updateMatrixWorld()
  const ray = new THREE.Raycaster()
  const down = new THREE.Vector3(0, -1, 0)
  let worst = 0, n = 0
  for (let w = KICKER.start + 0.05; w <= KICKER.end - 0.05; w += 0.1) {
    // the painted lines across the top at the lip and the table's end stand 5 cm proud: step over them
    if (Math.abs(w - KICKER.lipZ) < 0.12 || Math.abs(w - KICKER.tableEnd) < 0.12) continue
    for (let u = -KICKER.half + 0.15; u <= KICKER.half - 0.15; u += 0.45) {
      ray.set(new THREE.Vector3(u, 5, w), down)
      const hit = ray.intersectObject(mesh, false)[0]
      assert.ok(hit, `a hit at u ${u.toFixed(2)}, w ${w.toFixed(2)}`)
      const d = hit.point.y - kickerProfile(w)
      worst = Math.max(worst, Math.abs(d))
      assert.ok(Math.abs(d) < 0.008, `at w ${w.toFixed(2)} the drawn top is ${hit.point.y.toFixed(3)}, the profile ${kickerProfile(w).toFixed(3)}`)
      n++
    }
  }
  assert.ok(n > 1500 && worst > 0, `${n} rays, worst ${worst.toFixed(4)} m`)
  // and nothing drawn past its ends or its sides
  for (const [u, w] of [[0, KICKER.start - 0.3], [0, KICKER.end + 0.3], [KICKER.half + 0.15, 0], [-KICKER.half - 0.15, -4]]) {
    ray.set(new THREE.Vector3(u, 5, w), down)
    assert.equal(ray.intersectObject(mesh, false).length, 0, `nothing at u ${u}, w ${w}`)
  }
})
