/**
 * The lodge's first ski rack stands 0.9 m from the Ski Lodge's `ski-rack` hiding spot (build-ski change 17). With
 * skiing on, an unfound gift there still wins the prompt everywhere it did without the rack (priority 10 against the
 * rack's 0). A found gift's Reopen (priority −1, 1.5 m) gives way to "Put on skis" wherever the rack reaches, as
 * HiddenGifts.tsx and entry.ts intend; here that is all of its reach (the day's card still opens the question). The
 * gift's numbers are read from HiddenGifts.tsx's source (as tests/lake/prompts.test.ts reads them), since it registers
 * its prompt from a React effect: a change there is checked here.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { player, registerInteractable } from '../../src/lib/runtime.ts'
import { useGame } from '../../src/lib/store.ts'
import { resolvePrompt } from '../../src/activity/prompts.ts'
import { hideWorld } from '../../src/world/HiddenGifts.tsx'
import { groundHeight } from '../../src/world/shape.ts'
import { rackPrompts } from '../../src/features/ski/entry.ts'

/** The prompt shown with the player standing at (x, z); its id, or null. */
function at(x: number, z: number) {
  player.pos.set(x, groundHeight(x, z) + 1.6, z) // player.pos is the eye
  resolvePrompt()
  return useGame.getState().prompt?.id ?? null
}

useGame.setState({ mode: 'play', modal: null, phase: 'ready', prompt: null })

/** HiddenGifts.tsx's gift prompt: today unfound, priority 10 within a 3.4 m sphere; found, −1 within 1.5 m; 0.6 m up. */
const GIFT = (() => {
  const src = readFileSync(new URL('../../src/world/HiddenGifts.tsx', import.meta.url), 'utf8')
  const read = (re: RegExp, what: string) => {
    const m = re.exec(src)
    assert.ok(m, `HiddenGifts.tsx: no gift prompt ${what} this test can read`)
    return m
  }
  const radius = read(/radius: found \? ([\d.]+) : ([\d.]+),/, 'radius')
  const priority = read(/priority: found \? (-?[\d.]+) : (-?[\d.]+),/, 'priority')
  const pos = read(/pos: hidePos\.clone\(\)(?:\.add\(new THREE\.Vector3\(0, (-?[\d.]+), 0\)\))?,/, 'position')
  return {
    unfound: { radius: Number(radius[2]), priority: Number(priority[2]) },
    found: { radius: Number(radius[1]), priority: Number(priority[1]) },
    lift: Number(pos[1] ?? 0),
  }
})()

test('an unfound gift behind the lodge rack wins the prompt wherever it did before the rack', () => {
  const spot = hideWorld({ poi: 'ski', spot: 'ski-rack' }).pos
  // the gift as HiddenGifts registers it (with no wall test: the POI registers its own only when drawn)
  const gift = (found: boolean) =>
    registerInteractable({
      id: 'gift-9',
      pos: spot.clone().add(new THREE.Vector3(0, GIFT.lift, 0)),
      reach: 'sphere',
      radius: (found ? GIFT.found : GIFT.unfound).radius,
      priority: (found ? GIFT.found : GIFT.unfound).priority,
      label: () => (found ? 'Reopen' : 'Pick up the locked gift'),
      action: () => {},
    })
  // the racks as entry.ts registers them, with skiing on (featureOn is off under test, so their gate is forced open)
  const racks = () => rackPrompts().map((it) => registerInteractable({ ...it, when: () => true }))
  const rack = rackPrompts().find((it) => it.id === 'ski-lodge-rack')!
  assert.ok(Math.hypot(rack.pos.x - spot.x, rack.pos.z - spot.z) < 1, 'the rack stands within a metre of the spot')
  const inRack = (x: number, z: number) => Math.hypot(x - rack.pos.x, z - rack.pos.z) <= rack.radius

  // the rack alone shows its prompt
  let offs = racks()
  assert.equal(at(rack.pos.x, rack.pos.z), rack.id)
  for (const o of offs) o()

  // a grid round the spot, every 0.25 m
  const cells: [number, number][] = []
  for (let x = spot.x - 4; x <= spot.x + 4; x += 0.25) for (let z = spot.z - 4; z <= spot.z + 4; z += 0.25) cells.push([x, z])

  for (const found of [false, true]) {
    // where the gift's prompt shows without the racks
    const off = gift(found)
    const before = cells.filter(([x, z]) => at(x, z) === 'gift-9')
    assert.ok(before.length > 40, `the gift reaches ${before.length} cells`)
    offs = racks()
    for (const [x, z] of before) {
      const id = at(x, z)
      const want = found && inRack(x, z) ? rack.id : 'gift-9'
      assert.equal(id, want, `${found ? 'found' : 'unfound'}: at (${x.toFixed(2)}, ${z.toFixed(2)}) the prompt is ${id}`)
    }
    for (const o of offs) o()
    off()
  }
})
