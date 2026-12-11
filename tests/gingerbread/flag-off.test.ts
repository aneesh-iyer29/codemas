/**
 * The bakery POI with the gingerbread flag off. The live sites build with every flag off, and gingerbread stays off
 * until the owner turns it on, so with it off the plaza fence, the big candies and the little candies round the pad are
 * as they were before the Decorating Tent (main at 9fbdc62), byte for byte. Only with it on does the fence's third arc
 * stop at 38° for the side gate, the purple lollipop step aside and the little candies keep off the tent's patch.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import type * as THREE from 'three'
import { featureOn } from '../../src/features/flags'
import { TENT_CLEAR } from '../../src/features/gingerbread/plots'
import { candyTrim, colliders, garden, PLAZA, TENT_GATE } from '../../src/world/sectors/bakery/poi'

/** digest() of the POI at 9fbdc62, before the tent (taken from that commit's poi.ts). */
const BEFORE = '9b62bcf7fe57b890'

/** A sha256 of every vertex attribute and index that candyTrim() and garden() build, and of colliders()'s shapes. */
function digest(): string {
  const h = createHash('sha256')
  const geo = (g: THREE.BufferGeometry | null) => {
    if (!g) return void h.update('-')
    for (const k of Object.keys(g.attributes).sort()) {
      const a = g.attributes[k].array
      h.update(k).update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
    }
    const ix = g.index?.array
    if (ix) h.update('index').update(new Uint8Array(ix.buffer, ix.byteOffset, ix.byteLength))
  }
  const trim = candyTrim(), g = garden()
  for (const p of [trim, g.candy, g.soft]) {
    geo(p.solid)
    geo(p.glow)
  }
  h.update(JSON.stringify(colliders()))
  return h.digest('hex').slice(0, 16)
}

test('with the gingerbread flag off the bakery POI is the one from before the tent, byte for byte', () => {
  assert.equal(featureOn('gingerbread'), false, 'the test loader builds as the live sites do, with every flag off')
  TENT_GATE.on = null // follows the flag
  assert.equal(digest(), BEFORE)
  TENT_GATE.on = false
  assert.equal(digest(), BEFORE)
  TENT_GATE.on = true
  assert.notEqual(digest(), BEFORE, 'with it on the POI makes room for the tent')
  TENT_GATE.on = null
  assert.equal(digest(), BEFORE, 'the flag is read each time the POI is built')
})

test('only with it on does the fence leave the side gate, the lollipop step aside and the candies keep off', () => {
  const { x0, x1, z0, z1 } = TENT_CLEAR
  const inPatch = (x: number, z: number) => x > x0 && x < x1 && z > z0 && z < z1
  const deg = (s: { x: number; z: number }) => (Math.atan2(s.z - PLAZA.z, s.x - PLAZA.x) * 180) / Math.PI
  for (const on of [false, true]) {
    TENT_GATE.on = on
    const flag = `with the flag ${on ? 'on' : 'off'}`
    const shapes = colliders()
    // the fence's third arc, from -20° at 11.2 m: where its last box stands
    const r = (s: { x: number; z: number }) => Math.hypot(s.x - PLAZA.x, s.z - PLAZA.z)
    const arc = shapes.filter((s) => s.kind === 'box' && Math.abs(r(s) - 11.2) < 0.6)
    const last = Math.max(...arc.map(deg).filter((d) => d > -25 && d < 100))
    assert.ok(on ? last < 38 : last > 60 && last < 72, `${flag} the arc's last box is at ${last.toFixed(1)}°`)
    // the purple lollipop: in the tent's patch with the flag off, beside it with the flag on
    const at = (s: { x: number; z: number }, x: number, z: number) => s.x === x && s.z === z
    const lolly = shapes.filter((s) => s.kind === 'cyl' && (at(s, 16.5, 21) || at(s, 21.5, 25)))
    assert.deepEqual(lolly.map((s) => [s.x, s.z]), [on ? [21.5, 25] : [16.5, 21]], `${flag}, the purple lollipop`)
    assert.equal(inPatch(lolly[0].x, lolly[0].z), !on)
    // the little candies (garden()'s only vertices in the patch: the fence keeps to 11.2 m, short of it)
    const g = garden()
    let n = 0
    for (const prop of [g.candy, g.soft])
      for (const geo of [prop.solid, prop.glow]) {
        if (!geo) continue
        const p = geo.getAttribute('position')
        for (let i = 0; i < p.count; i++) if (inPatch(p.getX(i), p.getZ(i))) n++
      }
    assert.ok(on ? n === 0 : n > 0, `${flag}, ${n} garden vertices in the tent's patch`)
  }
  TENT_GATE.on = null
})
