/**
 * The ski biome gives the same values whatever was asked first (the lead's 06:57 item, found by rail's forest check).
 *
 * The roads' and the terraces' heights are set up on first use, from inside an evaluate() at whichever point first
 * needs them. That nested evaluate() used to zero the scratch the outer call had already written, so the first point
 * lost its glade, rock and groom values. In node nothing has asked yet when the forest grows, so the shared forest
 * there was not the browser's (3019 pines instead of 3067, most of them moved).
 *
 * Each probe below gave a different value that way. It's asked first in a fresh copy of the module (a query string
 * makes one), then asked again.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

type Biome = typeof import('../../src/world/sectors/biomes/ski.ts')
const HREF = new URL('../../src/world/sectors/biomes/ski.ts', import.meta.url).href
let copies = 0
const fresh = (): Promise<Biome> => import(`${HREF}?fresh=${copies++}`)

type Fn = 'pines' | 'rocks' | 'groom'
function ask(m: Biome, f: Fn, r: number, lat: number) {
  const x = r * Math.cos(lat / r), z = r * Math.sin(lat / r), off = Math.atan2(z, x)
  return f === 'pines' ? m.BIOME.pines(x, z, r, off) : f === 'rocks' ? m.BIOME.rocks!(x, z, r, off) : m.groomAt(x, z, r, off)
}

// [what it sets up, function, r, lat]: the first use near each road, and the first above r 556 (the terraces)
const PROBES: [string, Fn, number, number][] = [
  ['Snowberry', 'groom', 532, -29],
  ['Snowberry', 'rocks', 504, -39],
  ['Ridge Road', 'rocks', 533, -1],
  ['Ridge Road', 'groom', 533, 4],
  ['Ridge Road', 'pines', 541, 115],
  // its far end: a rock asked first there is the one the restore of S.rock keeps (without it, 0.1 for 0.567)
  ['Ridge Road', 'rocks', 529, 120],
  ['the terraces', 'pines', 560, -80],
  ['the terraces', 'rocks', 560, 0],
  ['the terraces', 'groom', 580, -40],
]

test('a point that sets up the roads or the terraces gives the same value asked first as asked again', async () => {
  for (const [what, f, r, lat] of PROBES) {
    const m = await fresh()
    const first = ask(m, f, r, lat)
    assert.equal(first, ask(m, f, r, lat), `${f} at r ${r}, lat ${lat} (sets up ${what})`)
  }
})

test('the whole mountain, swept first in a fresh copy, gives what a second sweep gives', async () => {
  for (const f of ['pines', 'rocks', 'groom'] as const) {
    const m = await fresh()
    const sweep = () => {
      const out: number[] = []
      for (let r = 396; r <= 760; r += 13) for (let lat = -130; lat <= 150; lat += 11) out.push(ask(m, f, r, lat))
      return out
    }
    const first = sweep()
    assert.deepEqual(first, sweep(), f)
  }
})
