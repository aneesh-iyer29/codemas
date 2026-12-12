/**
 * The line's walkable colliders (build-rail.md P0 "Tests"): the level crossings' decks and ramps carry the walker at
 * the drawn plank height, and the bridges carry the walker from the bed onto the deck and off again with no step it
 * can't take: their approach bands bridge the sag of the 4 m ground cells at each end (bridges.ts APPROACH).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import '../../src/world/shape.ts'
import { drawnGround } from '../../src/world/groundGrid.ts'
import { APPROACH, RAIL_BRIDGES, bridgeColliders } from '../../src/world/rail/bridges.ts'
import { DECKS, DECK_TOP, crossingColliders } from '../../src/world/rail/crossings.ts'
import { newTrackAt, trackAt } from '../../src/world/rail/kit.ts'
import { anyInside, topOver } from './probe.ts'

const t = newTrackAt()
/** The world point at track coordinates (s, d), `y` over the bed there. */
const at = (s: number, d: number, y: number): [number, number, number] => {
  trackAt(s, t)
  return [t.x + t.ox * d, t.bed + y, t.z + t.oz * d]
}

test('every crossing: the deck and both ramps hold the walker at the drawn surface, not above it', () => {
  const { rideable } = crossingColliders()
  // crossings.ts: the planks at DECK_TOP out to |d| 1.3, the ramps falling to the bed at |d| 3.9
  const surface = (d: number) => (Math.abs(d) <= 1.3 ? DECK_TOP : (DECK_TOP * (3.9 - Math.abs(d))) / 2.6)
  for (const k of DECKS)
    for (let u = -(k.len / 2 - 0.25); u <= k.len / 2 - 0.25 + 1e-9; u += (k.len - 0.5) / 6)
      for (const d of [-3.5, -2.6, -1.7, -1.2, -0.6, 0, 0.6, 1.2, 1.7, 2.6, 3.5]) {
        const y = surface(d)
        assert.ok(anyInside(rideable, ...at(k.s + u, d, y - 0.04)), `${k.id}: nothing under the surface at u ${u.toFixed(2)}, d ${d}`)
        assert.ok(!anyInside(rideable, ...at(k.s + u, d, y + 0.04)), `${k.id}: a collider over the surface at u ${u.toFixed(2)}, d ${d}`)
      }
})

test('every bridge: the walker crosses from 8 m short of an approach to 8 m past the other with no step over 0.25 m', () => {
  const { rideable, solid } = bridgeColliders()
  for (const b of RAIL_BRIDGES) {
    const from = b.s - b.half - APPROACH - 8, to = b.s + b.half + APPROACH + 8
    const [cx, , cz] = at(b.s, 0, 0)
    const mine = rideable.filter((c) => {
      const [x, , z] = c.position ?? [0, 0, 0]
      return (x - cx) ** 2 + (z - cz) ** 2 < (b.half + APPROACH + 30) ** 2
    })
    for (const d of [-1.8, -0.9, 0, 0.9, 1.8]) {
      let prev = NaN
      for (let s = from; s <= to; s += 0.1) {
        const [x, , z] = at(s, d, 0)
        // what the walker stands on: the drawn ground (the walkable ground is the same 4 m grid) or a band over it
        const y = Math.max(drawnGround(x, z), topOver(mine, x, z))
        assert.ok(y > t.bed - 0.1, `${b.name}: the surface sinks ${(t.bed - y).toFixed(2)} m under the bed at u ${(s - b.s).toFixed(1)}, d ${d}`)
        assert.ok(!(Math.abs(y - prev) > 0.25), `${b.name}: a ${Math.abs(y - prev).toFixed(2)} m step at u ${(s - b.s).toFixed(1)}, d ${d}`)
        prev = y
      }
    }
    // past the approaches the drawn ground meets the bed, so APPROACH is long enough
    for (const side of [-1, 1])
      for (let u = APPROACH; u <= APPROACH + 10; u += 0.25)
        for (const d of [-2.3, -1.2, 0, 1.2, 2.3]) {
          const [x, , z] = at(b.s + side * (b.half + u), d, 0)
          assert.ok(drawnGround(x, z) > t.bed - 0.05, `${b.name}: the ground sags ${(t.bed - drawnGround(x, z)).toFixed(2)} m ${u} m past the flag end`)
        }
    // the parapets or girders keep the walker on the deck
    for (let u = -b.deck / 2 + 0.25; u <= b.deck / 2 - 0.25; u += 0.5)
      for (const d of [-2.3, 2.3]) assert.ok(anyInside(solid, ...at(b.s + u, d, 0.6)), `${b.name}: no side wall at u ${u.toFixed(2)}, d ${d}`)
  }
})
