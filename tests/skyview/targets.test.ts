/**
 * What the spyglass labels (skyview.md §3.2, §7): the twelve targets, the map's naming rule (a name only once
 * visited, the blue badge only on a known place with a found question), distances rounded as the copy shows them,
 * the line the live region reads for a focused label, and what the tree or the land hides.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { LOOKOUT_GEO } from '../../src/features/skyview/stations.ts'
import { TARGETS, distanceText, focusLine, labelView, occlusion, occlusionLine, roundDistance, type Target, type TargetKind } from '../../src/features/skyview/targets.ts'
import type { QuestionMeta } from '../../src/lib/types.ts'
import { groundHeight } from '../../src/world/shape.ts'

const byId = (id: string) => {
  const t = TARGETS.find((x) => x.id === id)
  assert.ok(t, id)
  return t
}
const question = (day: number, poi: string) => ({ day, title: '', clue: '', hide: { poi }, release_at: '' }) as unknown as QuestionMeta

test('twelve targets: every place but the lighthouse, spawn and the tree', () => {
  const ids = TARGETS.map((t) => t.id)
  assert.equal(ids.length, 12)
  assert.equal(new Set(ids).size, 12)
  assert.ok(!ids.includes('lighthouse'))
  for (const id of ['lake', 'mill', 'ski', 'library', 'station', 'springs', 'observatory', 'bakery', 'castle', 'rushmore', 'spawn', 'tree']) assert.ok(ids.includes(id), id)
  assert.equal(byId('tree').hour, null)
  assert.equal(byId('spawn').hour, 6)
  assert.equal(byId('castle').hour, 11)
})

test('labels hang above their places, the tree highest', () => {
  for (const t of TARGETS) assert.ok(t.anchor.y > t.centre.y, t.id)
  const tree = byId('tree')
  for (const t of TARGETS) if (t !== tree) assert.ok(tree.anchor.y - tree.centre.y > t.anchor.y - t.centre.y, t.id)
  // Rushmore's label hangs over the carving, beyond the ring
  const r = byId('rushmore')
  assert.ok(Math.hypot(r.anchor.x, r.anchor.z) > Math.hypot(r.centre.x, r.centre.z) + 10)
})

test("an unvisited place reads ??? and 'Not found yet', with no badge", () => {
  const v = labelView(byId('castle'), [], [question(3, 'castle')], [3])
  assert.deepEqual(v, { text: '???', known: false, hasQ: false, line: 'Not found yet' })
})

test('a visited place reads its name and blurb; the badge needs one of its questions found', () => {
  const castle = byId('castle')
  const plain = labelView(castle, ['castle'], [question(3, 'castle')], [])
  assert.equal(plain.text, castle.name)
  assert.equal(plain.line, castle.blurb)
  assert.equal(plain.known, true)
  assert.equal(plain.hasQ, false)
  assert.equal(labelView(castle, ['castle'], [question(3, 'castle')], [3]).hasQ, true)
  // a found question hidden elsewhere doesn't count
  assert.equal(labelView(castle, ['castle'], [question(3, 'lake')], [3]).hasQ, false)
})

test('spawn and the tree are always named', () => {
  assert.deepEqual(labelView(byId('spawn'), [], [], []), { text: 'Spawn', known: true, hasQ: false, line: 'Where everyone arrives.' })
  assert.deepEqual(labelView(byId('tree'), [], [], []), { text: 'The Tree', known: true, hasQ: false, line: 'One branch grows for every day solved.' })
})

test('distances round to 5 m below 100 and to 10 m above', () => {
  assert.equal(roundDistance(47), 45)
  assert.equal(roundDistance(53), 55)
  assert.equal(roundDistance(467), 470)
  assert.equal(roundDistance(343), 340)
  assert.equal(distanceText(467), '470 m')
})

test('the live region line names the place, or says it is undiscovered', () => {
  const castle = byId('castle')
  assert.equal(focusLine(labelView(castle, ['castle'], [], []), 467), `${castle.name}, 470 metres. ${castle.blurb}`)
  assert.equal(focusLine(labelView(castle, [], [], []), 467), 'An undiscovered place, 470 metres. Not found yet')
  assert.equal(focusLine(labelView(byId('tree'), [], [], []), 341), 'The Tree, 340 metres. One branch grows for every day solved.')
})

test('from the spyglass the tree hides the Old Mill, and no other label', () => {
  const eye = LOOKOUT_GEO.eye
  assert.equal(occlusion(eye, byId('mill')), 'tree')
  for (const t of TARGETS) if (t.id !== 'mill') assert.notEqual(occlusion(eye, t), 'tree', t.id)
  assert.equal(occlusion(eye, byId('castle')), null)
})

test('the tree hides what stands behind it but never its own label; the land hides what is below the skyline', () => {
  const at = (kind: TargetKind, x: number, y: number, z: number): Target => ({ ...byId('castle'), kind, anchor: new THREE.Vector3(x, y, z) })
  const eye = new THREE.Vector3(0, 30, -300)
  assert.equal(occlusion(eye, at('poi', 0, 30, 300)), 'tree')
  assert.notEqual(occlusion(eye, at('tree', 0, 30, 300)), 'tree')
  const low = new THREE.Vector3(300, groundHeight(300, 0) + 0.5, 0)
  assert.equal(occlusion(low, at('poi', 420, groundHeight(420, 0) + 0.5, 0)), 'hill')
})

test('an occluded label says why, on its card and in the live region', () => {
  assert.equal(occlusionLine('tree'), 'Behind the tree from here')
  assert.equal(occlusionLine('hill'), 'Over the hill from here')
  const mill = byId('mill')
  assert.equal(focusLine(labelView(mill, [], [], []), 670, occlusionLine('tree')), 'An undiscovered place, 670 metres. Behind the tree from here')
  assert.equal(focusLine(labelView(mill, ['mill'], [], []), 670, occlusionLine('tree')), `${mill.name}, 670 metres. Behind the tree from here`)
})
