/**
 * The springs feature's world (mounted near the geyser and the hot springs): one frame loop for
 * - the launch (springs.md §3.3): standing on the Great Geyser's disc while the schedule's launch strength is up
 *   starts the geyser ride. Someone already on the disc when the burst comes rides from the burst's own moment (`t0`);
 *   stepping into the spray later rides from then, at 85%. After a run the disc rests until you step off it or the
 *   eruption ends.
 * - the countdown prompt's ring (entry.ts registers the prompt): it empties toward the burst while you wait on the vent;
 * - other riders' parasols (two instanced draws, open and furled) in their avatars' right hands, for every rider
 *   Players draws (their anchors visible);
 * - the visiting monkeys and the soakers' towels (Soakers.tsx);
 * - the visitors' book (book.ts): walking 3 m from where its card was opened closes it, and coming toward the shrine
 *   reads it in the background, so the prompt already knows whether you signed.
 * It also measures the vent's floor once, hands the activity Rapier's world, and prefetches the activity's chunk.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useRapier } from '@react-three/rapier'
import { activeId, featureOn, forEachRemote, prefetchActivity, remoteAnchor, setPromptRing, startActivity, useActivity, useFeatureFrame, worldNow, worldSec } from '../../activity'
import { player } from '../../lib/runtime'
import { propMaterialBare } from '../../world/sectors/scatter'
import { parasolClosedProp, parasolOpenProp } from '../../world/sectors/springs/kit'
import { book } from './book'
import type { GeyserParams } from './defs'
import { bindPhys } from './live'
import Soakers from './Soakers'
import { BOOK_SITE, GREAT, onDisc } from './sites'
import { blankGeyserState, geyserState, geyserT, GEYSER } from './tuning'

/** Parasols drawn under other riders at most (Players draws 48 in full and 128 stand-ins). */
const MAX = 48
const EYE = 1.6
const ROLL = 0.14

const gs = blankGeyserState()
/** On the disc through the build-up: the ride starts at the burst's own moment. */
let armed = false
/** From a run until your feet leave the disc sideways or the eruption ends. */
let dead = false
let starting = false

const _p = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler(0, 0, 0, 'YXZ')
const _m = new THREE.Matrix4()
const ONE = new THREE.Vector3(1, 1, 1)

function launchFrame() {
  const st = geyserState(geyserT(worldSec()), gs)
  const x = player.pos.x
  const z = player.pos.z
  const id = activeId()
  // a run, and the fade or glide that brings you down, rests the disc until you step off it sideways or this
  // eruption ends: the × above the vent never drops you back into the same spray
  if (id === 'geyser') dead = true
  if (st.launch <= 0 || Math.hypot(x - GREAT.x, z - GREAT.z) > GREAT.disc) dead = false
  const on = onDisc(x, player.pos.y - EYE, z)
  if (!on) {
    armed = false
    return
  }
  const busy = id !== null || starting || !!useActivity.getState().current
  if (st.launch <= 0) {
    armed = true
    if (!busy) setPromptRing(Math.min(1, Math.max(0, st.untilBurst / (GEYSER.cycle - GEYSER.fullUntil))))
    return
  }
  if (busy || dead || !featureOn('springs')) return
  const now = worldNow()
  const t0 = armed && st.T < GEYSER.strongUntil ? now - st.T * 1000 : now
  armed = false
  starting = true
  void startActivity<GeyserParams>('geyser', { vent: 'great', t0, s: st.launch }).then(
    (ok) => {
      starting = false
      // a refused start (a window opened, say) waits for you to step off and on again
      if (!ok) dead = true
    },
    () => {
      starting = false
      dead = true
    },
  )
}

/** Came within BOOK_SITE.near of the book since last past BOOK_SITE.far. */
let bookNear = false

function bookFrame() {
  const x = player.pos.x
  const z = player.pos.z
  book.away(x, z)
  const d = Math.hypot(x - BOOK_SITE.x, z - BOOK_SITE.z)
  if (d > BOOK_SITE.far) bookNear = false
  else if (!bookNear && d < BOOK_SITE.near) {
    bookNear = true
    book.arrive()
  }
}

function show(mesh: THREE.InstancedMesh, n: number) {
  mesh.count = n
  mesh.visible = n > 0
  if (n > 0) mesh.instanceMatrix.needsUpdate = true
}

export default function SpringsWorld() {
  const { world, rapier } = useRapier()
  useEffect(() => {
    // the activity's rays (the air below, the camera's reach) use this world too
    const release = bindPhys(world, rapier)
    // the vent's floor, measured once
    const ray = new rapier.Ray({ x: GREAT.x, y: GREAT.floor + 6, z: GREAT.z }, { x: 0, y: -1, z: 0 })
    const hit = world.castRay(ray, 12, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC)
    if (hit) {
      const y = GREAT.floor + 6 - hit.timeOfImpact
      if (Math.abs(y - GREAT.floor) < 1.5) GREAT.floor = y
    }
    prefetchActivity('geyser')
    return release
  }, [world, rapier])

  const remote = useMemo(() => {
    const mk = (geo: THREE.BufferGeometry, name: string) => {
      const m = new THREE.InstancedMesh(geo, propMaterialBare(), MAX)
      m.name = name
      m.count = 0
      m.visible = false
      m.frustumCulled = false
      return m
    }
    return { open: mk(parasolOpenProp().solid!, 'geyser-parasols'), closed: mk(parasolClosedProp().solid!, 'geyser-parasols-furled') }
  }, [])
  useEffect(
    () => () => {
      remote.open.dispose()
      remote.closed.dispose()
    },
    [remote],
  )

  useFeatureFrame(() => {
    launchFrame()
    bookFrame()
    let nOpen = 0
    let nClosed = 0
    forEachRemote((id, pose, r) => {
      if (r.state.act?.k !== 'geyser') return
      const a = remoteAnchor(id)
      const hand = a?.children[1]
      if (!a || !a.visible || !hand) return
      const open = pose.pose === 'glide'
      if (open ? nOpen >= MAX : nClosed >= MAX) return
      // the hand, from the anchor's frame (its yaw only) back to the world
      const c = Math.cos(pose.yaw)
      const s = Math.sin(pose.yaw)
      const lx = hand.position.x
      const lz = hand.position.z
      _p.set(a.position.x + lx * c + lz * s, a.position.y + hand.position.y, a.position.z - lx * s + lz * c)
      _e.set(0, pose.yaw, open ? -pose.lean * ROLL : 0)
      _m.compose(_p, _q.setFromEuler(_e), ONE)
      if (open) remote.open.setMatrixAt(nOpen++, _m)
      else remote.closed.setMatrixAt(nClosed++, _m)
    })
    show(remote.open, nOpen)
    show(remote.closed, nClosed)
  })

  return (
    <group name="springs-world">
      <primitive object={remote.open} />
      <primitive object={remote.closed} />
      <Soakers />
    </group>
  )
}
