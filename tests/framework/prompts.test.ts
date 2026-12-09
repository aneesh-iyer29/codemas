/**
 * The prompt system (FEATURES.md §2.7): resolution order, band and sphere reach, a found gift's Reopen (priority −1)
 * losing to a feature prompt in range, the store gate, and the audit.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { interactables, player, registerInteractable } from '../../src/lib/runtime.ts'
import { useGame } from '../../src/lib/store.ts'
import { promptAudit, registerSpotReach, resolvePrompt, setSpotSource, spotReach } from '../../src/activity/prompts.ts'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const noop = () => {}
/** The prompt shown with the player's feet at (x, feetY, z); its id, or null. */
function at(x: number, feetY: number, z: number) {
  player.pos.set(x, feetY + 1.6, z) // player.pos is the eye
  resolvePrompt()
  return useGame.getState().prompt?.id ?? null
}

useGame.setState({ mode: 'play', modal: null, phase: 'ready', prompt: null })

test('the highest priority wins, then the nearest; when(), empty labels and other modes drop out', () => {
  const a = registerInteractable({ id: 'a', pos: v(1, 0.5, 0), radius: 3, label: () => 'A', action: noop })
  const b = registerInteractable({ id: 'b', pos: v(2, 0.5, 0), radius: 3, label: () => 'B', action: noop })
  assert.equal(at(0, 0, 0), 'a', 'same priority: the nearest')
  assert.equal(at(3, 0, 0), 'b')
  const c = registerInteractable({ id: 'c', pos: v(2.5, 0.5, 0), radius: 3, priority: 10, label: () => 'C', action: noop })
  assert.equal(at(0, 0, 0), 'c', 'priority beats distance')
  c()
  let open = false
  const d = registerInteractable({ id: 'd', pos: v(0.5, 0.5, 0), radius: 3, when: () => open, label: () => 'D', action: noop })
  assert.equal(at(0, 0, 0), 'a', 'when() false')
  open = true
  assert.equal(at(0, 0, 0), 'd', 'when() true')
  d()
  const e = registerInteractable({ id: 'e', pos: v(0.2, 0.5, 0), radius: 3, label: () => null, action: noop })
  const f = registerInteractable({ id: 'f', pos: v(0.2, 0.5, 0), radius: 3, label: () => ({ text: '' }), action: noop })
  const g = registerInteractable({ id: 'g', pos: v(0.2, 0.5, 0), radius: 3, modes: ['sled'], label: () => 'G', action: noop })
  assert.equal(at(0, 0, 0), 'a', 'a null or empty label, or another mode, never shows')
  e()
  f()
  g()
  a()
  b()
  assert.equal(at(0, 0, 0), null)
})

test('a prompt whose when() or label() throws is dropped, and the scan goes on (it runs in the Player’s frame)', (t) => {
  t.mock.method(console, 'error', () => {})
  const ok = registerInteractable({ id: 'ok', pos: v(2, 0.5, 0), radius: 3, label: () => 'OK', action: noop })
  const offW = registerInteractable({ id: 'bad-when', pos: v(0.5, 0.5, 0), radius: 3, when: () => { throw new Error('when') }, label: () => 'W', action: noop })
  const offL = registerInteractable({ id: 'bad-label', pos: v(0.6, 0.5, 0), radius: 3, label: () => { throw new Error('label') }, action: noop })
  assert.doesNotThrow(() => resolvePrompt())
  assert.equal(at(0, 0, 0), 'ok')
  assert.equal(interactables.has('bad-when') || interactables.has('bad-label'), false, 'both unregistered')
  offW()
  offL()
  ok()
  let calls = 0
  const offBad = registerSpotReach('mill', () => {
    throw new Error('reach')
  })
  assert.equal(spotReach('mill', 'a', v(0, 0, 0)), true, 'a throwing reach test counts as reachable')
  const offGood = registerSpotReach('mill', () => (calls++, false))
  offBad() // the broken one is gone already, so this leaves the new one alone
  assert.equal(spotReach('mill', 'a', v(0, 0, 0)), false)
  assert.equal(calls, 1)
  offGood()
})

test('the label object reaches the store, and an unchanged prompt is not written again', () => {
  const off = registerInteractable({ id: 'rod', pos: v(1, 0.5, 0), radius: 2, label: () => ({ text: 'Cast', key: 'F', ring: true }), action: noop })
  assert.equal(at(0, 0, 0), 'rod')
  const p = useGame.getState().prompt
  assert.deepEqual({ ...p }, { id: 'rod', label: 'Cast', key: 'F', ring: true, disabled: false, pending: false })
  resolvePrompt()
  assert.equal(useGame.getState().prompt, p, 'the same object: no store write')
  off()
  assert.equal(at(0, 0, 0), null)
})

test('band reach is measured across the floor and stops at the band; sphere reach is 3D from the eye', () => {
  const band = registerInteractable({ id: 'band', pos: v(0, 1, 2), radius: 2.5, label: () => 'Band', action: noop })
  assert.equal(at(0, 0, 0), 'band', '2 m across, 1 m above the feet')
  assert.equal(at(0, -1.3, 0), null, '2.3 m above the feet: through a ceiling')
  assert.equal(at(0, 1.6, 0), null, '0.6 m below the feet: through a floor')
  assert.equal(at(0, 0, -0.6), null, '2.6 m across: out of reach')
  band()
  const deep = registerInteractable({ id: 'deep', pos: v(0, -3, 0), radius: 1, band: [-4, 0], label: () => 'Deep', action: noop })
  assert.equal(at(0, 0, 0), 'deep', 'a custom band')
  deep()
  const sphere = registerInteractable({ id: 'sphere', pos: v(0, 3, 0), reach: 'sphere', radius: 1.5, label: () => 'Sphere', action: noop })
  assert.equal(at(0, 0, 0), 'sphere', '1.4 m straight above the eye')
  assert.equal(at(0, -0.2, 0), null, '1.6 m above the eye')
  assert.equal(at(0.5, 0, 0), 'sphere', '1.49 m')
  assert.equal(at(0.8, 0, 0), null, '1.61 m')
  sphere()
})

test('a found gift’s Reopen (−1) loses to a feature prompt in range; an unfound gift (10) beats it', () => {
  // HiddenGifts' registrations: found → sphere 1.5 m at priority −1; unfound → sphere 3.4 m at priority 10
  const reopen = registerInteractable({ id: 'gift-3', pos: v(0.5, 0.6, 0), reach: 'sphere', radius: 1.5, priority: -1, label: () => 'Reopen the Day 3 question', action: noop })
  assert.equal(at(0, 0, 0), 'gift-3', 'alone, Reopen shows')
  const sled = registerInteractable({ id: 'sled-start', pos: v(-1.8, 0.5, 0), radius: 2, label: () => 'Ride the sled', action: noop })
  assert.equal(at(0, 0, 0), 'sled-start', 'the feature prompt wins, though Reopen is nearer')
  assert.equal(at(0.9, 0, 0), 'gift-3', 'out of the feature’s reach, Reopen comes back')
  reopen()
  const unfound = registerInteractable({ id: 'gift-4', pos: v(2.5, 0.6, 0), reach: 'sphere', radius: 3.4, priority: 10, label: () => 'Pick up the locked gift', action: noop })
  assert.equal(at(0, 0, 0), 'gift-4', 'an unfound gift beats the feature prompt, though farther')
  unfound()
  sled()
})

test('no prompt outside free play', () => {
  const off = registerInteractable({ id: 'here', pos: v(0.5, 0.5, 0), radius: 2, label: () => 'Here', action: noop })
  assert.equal(at(0, 0, 0), 'here')
  for (const patch of [{ mode: 'map' }, { modal: 'menu' }, { phase: 'loading' }] as const) {
    useGame.setState(patch as never)
    assert.equal(at(0, 0, 0), null, JSON.stringify(patch))
    useGame.setState({ mode: 'play', modal: null, phase: 'ready' })
  }
  assert.equal(at(0, 0, 0), 'here')
  off()
})

test('promptAudit lists feature interactables within reach + 1 m of a hiding spot, skipping gifts', () => {
  setSpotSource(() => [{ id: 'library:shelf', pos: v(10, 0, 10) }])
  const offs = [
    registerInteractable({ id: 'book-cart', pos: v(11.5, 0, 10), radius: 1, label: () => 'Read', action: noop }),
    registerInteractable({ id: 'lamp', pos: v(14, 0, 10), radius: 1, label: () => 'Light', action: noop }),
    registerInteractable({ id: 'gift-9', pos: v(10, 0, 10), radius: 3, label: () => 'Gift', action: noop }),
    registerInteractable({ id: 'present-2', pos: v(10, 0, 10), radius: 3, label: () => 'Present', action: noop }),
  ]
  assert.deepEqual(promptAudit(), [{ interactable: 'book-cart', spot: 'library:shelf', distance: 1.5 }])
  offs.forEach((off) => off())
})
