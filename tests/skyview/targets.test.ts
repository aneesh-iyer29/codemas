/**
 * What the spyglass labels (skyview.md §3.2, §7): the twelve targets, the map's naming rule (a name only once
 * visited, the blue badge only on a known place with a found question), distances rounded as the copy shows them,
 * the line the live region reads for a focused label, what the tree or the land hides, and where a label lands on screen
 * through a known camera.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { LOOKOUT_GEO } from '../../src/features/skyview/stations.ts'
import { LABEL_FADE_PX, LABEL_RIM_PX, TARGETS, distanceText, eyepieceRadius, focusLine, labelView, occlusion, occlusionLine, projectLabel, roundDistance, type LabelSpot, type Target, type TargetKind } from '../../src/features/skyview/targets.ts'
import { PLAY_RADIUS } from '../../src/lib/config.ts'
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

test('the tree hides what stands behind it, but never its own label', () => {
  const at = (kind: TargetKind, x: number, y: number, z: number): Target => ({ ...byId('castle'), kind, anchor: new THREE.Vector3(x, y, z) })
  const eye = new THREE.Vector3(0, 30, -300)
  assert.equal(occlusion(eye, at('poi', 0, 30, 300)), 'tree')
  assert.notEqual(occlusion(eye, at('tree', 0, 30, 300)), 'tree')
})

test('a real ridge hides a real label from a player standing behind it, and not from above the ridge', () => {
  // a player's eye (1.6 m) on walkable ground at (−340, 430), 548 m out (PLAY_RADIUS is 560), looking at the spawn's
  // label 350 m off: a ridge about a sixth of the way stands far above the sight line, so the 1.5 m clearance at the ends
  // plays no part
  const eye = new THREE.Vector3(-340, groundHeight(-340, 430) + 1.6, 430)
  assert.ok(Math.hypot(eye.x, eye.z) < PLAY_RADIUS, 'the eye is on walkable land')
  const spawn = byId('spawn')
  const b = spawn.anchor
  assert.ok(b.y - groundHeight(b.x, b.z) > 5, 'the label stands well clear of its own ground')
  let peak = -Infinity
  for (let k = 1; k < 400; k++) {
    const u = k / 400
    const x = eye.x + (b.x - eye.x) * u
    const z = eye.z + (b.z - eye.z) * u
    peak = Math.max(peak, groundHeight(x, z) - (eye.y + (b.y - eye.y) * u))
  }
  assert.ok(peak > 12, `the ridge stands ${peak.toFixed(1)} m above the sight line`)
  assert.equal(occlusion(eye, spawn), 'hill')
  assert.equal(occlusion(eye.clone().setY(eye.y + 150), spawn), null)
})

test('a label lands where a pinhole camera puts it, and shows only inside the eyepiece', () => {
  const W = 1280
  const H = 720
  const eye = LOOKOUT_GEO.eye
  const tree = byId('tree').anchor
  const cam = new THREE.PerspectiveCamera(20, W / H, 0.5, 5000)
  cam.position.copy(eye)
  cam.lookAt(tree)
  cam.updateMatrixWorld()
  const fwd = cam.getWorldDirection(new THREE.Vector3())
  const spot: LabelSpot = { x: 0, y: 0, ahead: false, on: false, alpha: 0 }
  // the label it's aimed at sits in the middle, fully shown
  projectLabel(tree, cam, fwd, W, H, spot)
  assert.ok(Math.abs(spot.x - W / 2) < 1e-6 && Math.abs(spot.y - H / 2) < 1e-6, `${spot.x}, ${spot.y}`)
  assert.ok(spot.ahead && spot.on && spot.alpha === 1)
  // every label against the pinhole model: camera axes, then x / (z tan(fov/2) aspect), y / (z tan(fov/2))
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0)
  const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
  const t = Math.tan((20 * Math.PI) / 360)
  const R = eyepieceRadius(W, H)
  assert.equal(R, 0.46 * H)
  for (const target of TARGETS) {
    const d = target.anchor.clone().sub(eye)
    const zc = d.dot(fwd)
    projectLabel(target.anchor, cam, fwd, W, H, spot)
    assert.equal(spot.ahead, zc > 0, target.id)
    if (zc <= 0) {
      assert.equal(spot.on, false, `${target.id} is behind`)
      continue
    }
    const x = W / 2 + (W / 2) * (d.dot(right) / (zc * t * (W / H)))
    const y = H / 2 - (H / 2) * (d.dot(up) / (zc * t))
    assert.ok(Math.abs(spot.x - x) < 1e-3 && Math.abs(spot.y - y) < 1e-3, `${target.id}: ${spot.x}, ${spot.y} vs ${x}, ${y}`)
    const inside = R - LABEL_RIM_PX - Math.hypot(x - W / 2, y - H / 2)
    assert.equal(spot.on, inside > 0, target.id)
    if (spot.on) assert.ok(Math.abs(spot.alpha - Math.min(1, inside / LABEL_FADE_PX)) < 1e-6, target.id)
  }
  // the rim: a point 12 px inside it is just off, 24 px further in fully on, and halfway it is half shown
  const at = (px: number) => new THREE.Vector3((2 * px) / W, 0, 0.5).unproject(cam)
  for (const [px, on, alpha] of [[R - LABEL_RIM_PX + 1, false, 0], [R - LABEL_RIM_PX - 12, true, 0.5], [R - LABEL_RIM_PX - 30, true, 1]] as const) {
    projectLabel(at(px), cam, fwd, W, H, spot)
    assert.equal(spot.on, on, `${px} px from the centre`)
    assert.ok(Math.abs(spot.alpha - alpha) < 1e-6, `${px} px: alpha ${spot.alpha}`)
  }
})

test('an occluded label says why, on its card and in the live region', () => {
  assert.equal(occlusionLine('tree'), 'Behind the tree from here')
  assert.equal(occlusionLine('hill'), 'Over the hill from here')
  const mill = byId('mill')
  assert.equal(focusLine(labelView(mill, [], [], []), 670, occlusionLine('tree')), 'An undiscovered place, 670 metres. Behind the tree from here')
  assert.equal(focusLine(labelView(mill, ['mill'], [], []), 670, occlusionLine('tree')), `${mill.name}, 670 metres. Behind the tree from here`)
})
