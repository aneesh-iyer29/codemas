import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { meshH } from '../../src/world/sectors/ski/layout.ts'
import { MOGULS } from '../../src/world/sectors/ski/moguls.ts'
import { mogulProp } from '../../src/world/sectors/ski/props.ts'
import { runsData } from '../../src/world/sectors/ski/runs.ts'

/** The mogul dome's rim, its base ring at y 0, in prop space. */
function rim(): THREE.Vector3[] {
  const P = mogulProp().solid.attributes.position
  const out: THREE.Vector3[] = []
  const seen = new Set<string>()
  for (let i = 0; i < P.count; i++) {
    if (Math.abs(P.getY(i)) > 1e-6) continue
    const k = `${P.getX(i).toFixed(5)},${P.getZ(i).toFixed(5)}`
    if (seen.has(k)) continue
    seen.add(k)
    out.push(new THREE.Vector3(P.getX(i), 0, P.getZ(i)))
  }
  return out
}

/**
 * Measured against the ground mesh (meshH, its own facets), which is what Ground.tsx draws. Where the corduroy decal is
 * drawn too, 5 cm over the mesh, the dome stands that much less out of it. Until runs.ts seated the domes on the mesh,
 * a top-row dome at (523.64, 103.04) floated 0.37 m where the roads' faded ends lowered the drawn snow under it.
 */
test('every mogul dome sits in the snow you see: no point of its rim is more than 10 cm above the drawn ground', () => {
  const items = runsData().bag.get('mogul') ?? []
  assert.equal(items.length, MOGULS.length, 'one dome per mogul')
  const ring = rim()
  assert.ok(ring.length >= 8, `the dome's rim has ${ring.length} points`)
  const o = new THREE.Object3D()
  const w = new THREE.Vector3()
  let worst = -Infinity
  let at = ''
  for (const it of items) {
    // as scatter.tsx's writeInstances places an instance
    o.position.set(it.x, it.y, it.z)
    o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
    const s = it.s ?? 1
    o.scale.set(it.sx ?? s, it.sy ?? s, it.sz ?? s)
    o.updateMatrix()
    for (const p of ring) {
      w.copy(p).applyMatrix4(o.matrix)
      const gap = w.y - meshH(w.x, w.z)
      if (gap > worst) {
        worst = gap
        at = `(${it.x.toFixed(2)}, ${it.z.toFixed(2)})`
      }
    }
  }
  assert.ok(worst <= 0.1, `the dome at ${at}: its rim floats ${worst.toFixed(3)} m above the drawn snow`)
})
