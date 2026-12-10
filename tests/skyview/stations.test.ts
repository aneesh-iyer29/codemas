/**
 * The gallery deck (skyview.md §3.1): the spyglass's prompt and the long beam's mount both ask `onDeck`, so it holds on
 * the deck all round (standing or mid-jump), and not inside the watch room, on the stair under the deck, high over it,
 * past the railing, or at the deck's height anywhere else.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LOOKOUT_GEO, onDeck } from '../../src/features/skyview/stations.ts'

const g = LOOKOUT_GEO
/** Feet at radius r from the tower's axis, bearing th, dy over the deck. */
const at = (r: number, th: number, dy = 0): [number, number, number] => [g.axis.x + Math.sin(th) * r, g.deckY + dy, g.axis.z + Math.cos(th) * r]

test('the spyglass, its stand and the side steps are on the deck, and so is the deck all round', () => {
  for (const p of [g.foot, g.standRoot, ...g.sides]) assert.ok(onDeck(p.x, p.y, p.z), p.toArray().join(', '))
  for (let k = 0; k < 12; k++) {
    const th = (k * Math.PI) / 6
    assert.ok(onDeck(...at(3.2, th)), `standing at ${k * 30}°`)
    assert.ok(onDeck(...at(3.2, th, 1.5)), `mid-jump at ${k * 30}°`)
  }
})

test('not inside the watch room, on the stair, high over the deck, past the railing, or anywhere else that high', () => {
  assert.equal(onDeck(...at(g.towerR - 0.5, 0)), false, 'inside the watch room')
  assert.equal(onDeck(...at(3.2, 0, -1)), false, 'on the stair under the deck')
  assert.equal(onDeck(...at(3.2, 0, 4)), false, '4 m over the deck')
  assert.equal(onDeck(...at(g.deckR + 0.6, 0)), false, 'past the railing at its widest')
  assert.equal(onDeck(g.axis.x + 50, g.deckY, g.axis.z), false, 'the same height 50 m off')
  assert.equal(onDeck(g.axis.x + 300, g.deckY + 1, g.axis.z - 200), false, 'a hilltop across the world')
})
