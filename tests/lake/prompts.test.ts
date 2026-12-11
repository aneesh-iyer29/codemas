/**
 * The lake's prompts beside the lake's hiding spots. Central's prompt audit (2026-12-10) found poi-1's "Fish for gifts"
 * 2.09 m from the fishing-hole spot. With the lake on, an unfound gift hidden at any of the lake's spots shows "Pick up
 * the locked gift" from every place it showed with the lake off: no lake prompt outranks it (the holes' priority is 0,
 * the gift's 10), and the colliders the lake adds stand clear of its reach.
 *
 * Real here: the lake's prompts as its boot registers them (every hole; their `when` is the switch, on in this file
 * through the load hook), the prompt scan, and the spots' world positions (HiddenGifts' hideWorld). The gift's prompt is
 * registered here with the numbers read from HiddenGifts.tsx's source (today unfound: priority 10, a 3.4 m sphere around
 * the spot + 0.6 m; found: −1 and 1.5 m), because HiddenGifts registers it from a React effect. With the lake off the
 * holes' prompts drop out
 * (their when() is false), so the picture before the lake's boot is the lake-off picture.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true }
    const out = nextLoad(url, context)
    if (url.endsWith('/src/features/flags.ts') && out.source != null) {
      const text = typeof out.source === 'string' ? out.source : new TextDecoder().decode(out.source)
      return { ...out, source: text.replace('import.meta.env ??= {};', 'import.meta.env ??= {VITE_FEATURES: "lake"};') }
    }
    return out
  },
})
const noop = () => {}
const g = globalThis as Record<string, unknown>
g.window ??= {
  setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
  clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  addEventListener: noop,
  removeEventListener: noop,
  navigator: globalThis.navigator,
  location: { search: '', href: 'http://localhost/', hostname: 'localhost' },
  matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
  requestAnimationFrame: (f: (t: number) => void) => setTimeout(() => f(performance.now()), 16),
  cancelAnimationFrame: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  devicePixelRatio: 1,
}
g.document ??= {
  querySelector: () => null,
  pointerLockElement: null,
  activeElement: null,
  documentElement: { hasAttribute: () => false },
  addEventListener: noop,
  removeEventListener: noop,
  visibilityState: 'visible',
}

const THREE = await import('three')
const { useGame } = await import('../../src/lib/store')
const { player, registerInteractable } = await import('../../src/lib/runtime')
const { resolvePrompt } = await import('../../src/activity/prompts')
const { CAPSULE_R } = await import('../../src/activity/standSpot')
const { featureOn } = await import('../../src/features/flags')
const { entry } = await import('../../src/features/lake/entry')
const { CHALK, POI_STATIONS, fishingHoles } = await import('../../src/features/lake/holes')
const { hideWorld } = await import('../../src/world/HiddenGifts')
const { SPOTS } = await import('../../src/world/places/Lake')

type Hide = Parameters<typeof hideWorld>[0]
useGame.setState({ mode: 'play', modal: null, phase: 'ready', prompt: null })

/**
 * HiddenGifts.tsx's gift prompt, its numbers read from the source rather than copied, so a change there is checked here:
 * today unfound, priority 10 within a 3.4 m sphere; found, −1 within 1.5 m; centred 0.6 m above the spot. Its reach must
 * be a sphere's: `reachAcross` below measures one.
 */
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
  assert.equal(read(/reach: '(\w+)',/, 'reach')[1], 'sphere', "HiddenGifts.tsx: the gift prompt's reach is no longer the sphere this test measures")
  return {
    unfound: { radius: Number(radius[2]), priority: Number(priority[2]) },
    found: { radius: Number(radius[1]), priority: Number(priority[1]) },
    lift: Number(pos[1] ?? 0),
  }
})()
/** How far the gift's sphere reaches across the ice, for feet at the spot's height (the eye is 1.6 m up). */
const reachAcross = (radius: number) => Math.sqrt(radius ** 2 - (1.6 - GIFT.lift) ** 2)

/** The gift's prompt at a spot, registered the way HiddenGifts registers it. */
function hideGift(at: InstanceType<typeof THREE.Vector3>, found: boolean) {
  const k = found ? GIFT.found : GIFT.unfound
  return registerInteractable({
    id: 'gift-1',
    pos: at.clone().add(new THREE.Vector3(0, GIFT.lift, 0)),
    reach: 'sphere',
    radius: k.radius,
    priority: k.priority,
    label: () => (found ? 'Reopen the Day 1 question' : 'Pick up the locked gift'),
    action: noop,
  })
}

/** The prompt on every 10 cm of the ice within 4.5 m of `at`, feet at its height: one id (or '') per point. */
function sweep(at: InstanceType<typeof THREE.Vector3>): string[] {
  const out: string[] = []
  for (let i = -45; i <= 45; i++)
    for (let j = -45; j <= 45; j++) {
      player.pos.set(at.x + i / 10, at.y + 1.6, at.z + j / 10) // player.pos is the eye
      resolvePrompt()
      out.push(useGame.getState().prompt?.id ?? '')
    }
  return out
}
const count = (pts: string[], id: string) => pts.filter((p) => p === id).length

const spots = SPOTS.map((s) => ({ id: s.id, local: s, at: hideWorld({ poi: 'lake', spot: s.id } as Hide).pos }))

// the lake-off picture: the gift's prompt alone, at each spot, unfound and found
const before = spots.map((s) => {
  const pick = (found: boolean) => {
    const off = hideGift(s.at, found)
    const pts = sweep(s.at)
    off()
    return pts
  }
  return { unfound: pick(false), found: pick(true) }
})

// then the lake's boot registers its prompts, and the switch is on here
const stopLake = entry.boot?.()

test('with the lake on, an unfound gift at any lake spot shows its prompt from every place it showed before, and only there', () => {
  assert.equal(featureOn('lake'), true)
  const holes = fishingHoles()
  assert.ok(holes.length > 3, `the lake's prompts are up (${holes.length} holes)`)
  spots.forEach((s, k) => {
    const off = hideGift(s.at, false)
    const after = sweep(s.at)
    off()
    const was = before[k].unfound
    const n = count(was, 'gift-1')
    // the reach is a sphere: across the ice, a disc of about π·3.25² m², 100 points to the m²
    assert.ok(Math.abs(n - Math.PI * reachAcross(GIFT.unfound.radius) ** 2 * 100) < 120, `${s.id}: the gift's disc (${n} points)`)
    const lost = was.flatMap((p, i) => (p === 'gift-1' && after[i] !== 'gift-1' ? [after[i]] : []))
    assert.deepEqual(lost, [], `${s.id}: places where a lake prompt took the gift's`)
    assert.equal(count(after, 'gift-1'), n, `${s.id}: the gift's prompt shows in the same places`)
  })
})

test("poi-1's \"Fish for gifts\" still shows beside an unfound gift at the fishing hole, from beyond the gift's reach", () => {
  const s = spots.find((x) => x.id === 'fishing-hole')!
  const off = hideGift(s.at, false)
  const after = sweep(s.at)
  off()
  const fish = count(after, 'fish-poi-1')
  assert.ok(fish > 100, `"Fish for gifts" at poi-1 on ${fish} points`)
})

test('a found gift steps back as HiddenGifts means it to: "Fish for gifts" takes part of its Reopen disc, the rest still shows it', () => {
  spots.forEach((s, k) => {
    const off = hideGift(s.at, true)
    const after = sweep(s.at)
    off()
    const was = before[k].found
    const n = count(was, 'gift-1')
    const kept = count(after, 'gift-1')
    assert.ok(n > 300, `${s.id}: the Reopen disc (${n} points)`)
    // at the fishing hole, poi-1's prompt (priority 0 to Reopen's −1) takes the half toward its seat
    assert.ok(kept > n / 4, `${s.id}: Reopen still shows on ${kept} of its ${n} points`)
    if (s.id === 'fishing-hole') {
      const fish = was.filter((p, i) => p === 'gift-1' && after[i] === 'fish-poi-1').length
      assert.ok(fish > n / 4, `fishing-hole: "Fish for gifts" takes ${fish} of the Reopen disc's ${n} points (a found gift steps back for it)`)
    }
    // only a lake hole's prompt ever takes a Reopen point
    assert.deepEqual([...new Set(was.flatMap((p, i) => (p === 'gift-1' && after[i] !== 'gift-1' ? [after[i]] : [])))].filter((id) => !id.startsWith('fish-')), [])
  })
})

test('the colliders the lake adds (the bucket seats and the chalkboard, Lake.tsx) stand clear of every spot\'s reach', () => {
  // Lake.tsx's colliders() adds, with the lake on, a 0.22 m cylinder at each bucket seat and the chalkboard's
  // 1.24 × 0.2 m box: the player's capsule can't come within their size + CAPSULE_R of them
  const added = [
    ...POI_STATIONS.filter((st) => st.bucket).map((st) => ({ what: `${st.id}'s bucket`, x: st.seat[0], z: st.seat[1], r: 0.22 })),
    { what: 'the chalkboard', x: CHALK.x, z: CHALK.z, r: Math.hypot(0.62, 0.1) },
  ]
  assert.equal(added.length, 3)
  const reach = reachAcross(GIFT.unfound.radius)
  for (const s of spots)
    for (const c of added) {
      const clear = Math.hypot(c.x - s.local.x, c.z - s.local.z) - c.r - CAPSULE_R
      assert.ok(clear > reach, `${c.what} blocks ${clear.toFixed(2)} m from ${s.id}, inside its ${reach.toFixed(2)} m reach`)
    }
  // and the camps' huts are in another part of the world
  const camps = fishingHoles().filter((h) => h.cluster !== 'poi')
  for (const s of spots) for (const h of camps) assert.ok(Math.hypot(h.x - s.at.x, h.z - s.at.z) > 30, `${h.id} near ${s.id}`)
})

test.after(() => stopLake?.())
