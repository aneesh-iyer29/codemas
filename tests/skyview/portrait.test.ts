/**
 * The star portrait files and their reader (skyview.md §3.8, build-skyview.md "Tests"): both committed files pass
 * validation and stay under 16 KB gzipped, an unnamed portrait has no caption, the placeholder's caption has no
 * sub-line, a broken file is refused (or loses only a broken wink), and the sky mapping puts the portrait's centre
 * where the brief says, east at 46° up. The wink drops only the lid, straight down the face and past the eye's centre.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import * as THREE from 'three'
import { insidePortrait, portraitCaption, portraitDir, PORTRAIT_CENTER, PORTRAIT_UP, validatePortrait, winkDir, type PortraitJSON } from '../../src/features/skyview/portrait.ts'

const read = (name: string) => readFileSync(new URL(`../../src/features/skyview/${name}`, import.meta.url))
const owner = JSON.parse(read('portrait.json').toString()) as PortraitJSON
const placeholder = JSON.parse(read('portrait.placeholder.json').toString()) as PortraitJSON

test('both committed portraits validate', () => {
  for (const [name, j] of [['portrait.json', owner], ['portrait.placeholder.json', placeholder]] as const) {
    const v = validatePortrait(j)
    assert.ok(v.ok, `${name}: ${v.ok ? '' : v.why}`)
    if (!v.ok) continue
    assert.ok(v.data.stars.length >= 900, `${name}: ${v.data.stars.length} stars`)
    assert.ok(v.data.lines.length >= 40 && v.data.lines.length <= 60, `${name}: ${v.data.lines.length} lines`)
    for (const [a, b] of v.data.lines) assert.ok(a < v.data.stars.length && b < v.data.stars.length)
  }
})

test('each portrait file is under 16 KB gzipped', () => {
  for (const name of ['portrait.json', 'portrait.placeholder.json']) {
    const gz = gzipSync(read(name)).length
    assert.ok(gz <= 16 * 1024, `${name}: ${gz} bytes gzipped`)
  }
})

test('an unnamed portrait has no caption; the placeholder has no sub-line', () => {
  const o = validatePortrait(owner)
  assert.ok(o.ok)
  if (o.ok) assert.equal(portraitCaption({ data: { ...o.data, name: '' }, source: 'owner' }), null)
  const p = validatePortrait(placeholder)
  assert.ok(p.ok)
  if (!p.ok) return
  const cap = portraitCaption({ data: p.data, source: 'placeholder' })
  assert.ok(cap)
  assert.equal(cap.sub, '')
  assert.ok(!/placeholder/i.test(cap.title), 'no in-game copy says placeholder')
  // a named owner portrait keeps its sub-line
  const named = portraitCaption({ data: { ...p.data, name: 'The Puzzlemaker', subtitle: 'A constellation for Codemas' }, source: 'owner' })
  assert.deepEqual(named, { title: 'The Puzzlemaker', sub: 'A constellation for Codemas' })
  assert.equal(portraitCaption(null), null)
})

test('broken files are refused, and a broken wink drops only the wink', () => {
  const base = structuredClone(placeholder)
  assert.equal(validatePortrait({ ...base, version: 2 }).ok, false)
  assert.equal(validatePortrait({ ...base, stars: [] }).ok, false)
  assert.equal(validatePortrait({ ...base, stars: [[0, 0, 2], ...base.stars.slice(1)] }).ok, false)
  assert.equal(validatePortrait({ ...base, lines: [[0, 99999, 0]] }).ok, false)
  assert.equal(validatePortrait({ ...base, lines: [[3, 3, 0]] }).ok, false)
  assert.equal(validatePortrait({ ...base, zr: base.zr.slice(1) }).ok, false)
  assert.equal(validatePortrait(null).ok, false)
  assert.equal(validatePortrait('portrait').ok, false)
  const w = validatePortrait({ ...base, wink: { eye: 'R', lid: [99999, 1], star: 2, drop: 0.1 } })
  assert.ok(w.ok)
  if (w.ok) assert.equal(w.data.wink ?? null, null)
})

test('the portrait centre sits east at 46 degrees up, and its ellipse is where the field thins', () => {
  const c = portraitDir(0, 0, new THREE.Vector3())
  const el = Math.asin(c.y)
  const az = Math.atan2(c.x, -c.z)
  assert.ok(Math.abs(el - PORTRAIT_CENTER.el) < 1e-6)
  assert.ok(Math.abs(az - PORTRAIT_CENTER.az) < 1e-6)
  assert.equal(insidePortrait(c), true)
  assert.equal(insidePortrait(c.clone().negate()), false)
  assert.equal(insidePortrait(new THREE.Vector3(0, 1, 0)), false)
  // image right is south (+Z), image up tips toward the zenith
  const right = portraitDir(0.5, 0, new THREE.Vector3())
  assert.ok(right.z > c.z)
  const up = portraitDir(0, 0.5, new THREE.Vector3())
  assert.ok(up.y > c.y)
})

test('the wink drops only the lid, straight down the face, from above the eye to below it', () => {
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  for (const [name, p] of [['portrait.json', owner], ['portrait.placeholder.json', placeholder]] as const) {
    const w = p.wink
    assert.ok(w, `${name} has a wink`)
    if (!w) continue
    const eyeY = p.stars[w.star][1]
    let moved = 0
    for (let i = 0; i < p.stars.length; i++) {
      portraitDir(p.stars[i][0], p.stars[i][1], a)
      winkDir(p, i, b)
      if (!w.lid.includes(i)) {
        assert.ok(a.distanceTo(b) < 1e-12, `${name}: star ${i} isn't on the lid but moved`)
        continue
      }
      moved++
      const down = b.clone().sub(a).normalize().dot(PORTRAIT_UP)
      assert.ok(down < -0.98, `${name}: lid star ${i} moves ${down.toFixed(3)} along the face's up`)
      const y = p.stars[i][1]
      assert.ok(y > eyeY && y - w.drop < eyeY, `${name}: lid star ${i} at ${y} drops ${w.drop} past the eye at ${eyeY}`)
    }
    assert.equal(moved, w.lid.length)
  }
})
