/**
 * The castle's World (FEATURES.md §2.14, build-castle.md), mounted once the player comes within 70 m of the great
 * hall: one frame hook, asleep farther than 60 m from the hall, that follows the player in the snow pile's frame, and
 * the soft landing (P0 6). Entering the slot, or landing on the pile from 2 m up or more, throws a snow puff (at most
 * one every 2 s) with `castle-flump`, and the first fall the pile catches each session shows the toast.
 */
import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import * as THREE from 'three'
import { prefersReducedMotion, registerSfx, sfx, useFeatureFrame } from '../../activity'
import { player } from '../../lib/runtime'
import { useGame } from '../../lib/store'
import { castleToPile, HALL, PILE } from '../../world/sectors/castle/hall'
import { propMaterialBare } from '../../world/sectors/scatter'
import { Extras } from './extras'
import { type Landing, LandingWatch, MIN_DROP } from './landing'
import { castleToWorld, HALL_Y, worldToCastle } from './place'
import { Puff } from './puff'
import { castle } from './state'

/** The eye convention: player.pos is the feet + 1.6 m. */
const EYE = 1.6
/** The hall's middle (castle-local) and how far from it the hook wakes. */
const MID_Z = -14.1, WAKE = 60
/** At most one puff this often (s). */
const PUFF_GAP = 2
/** The toast shows once per session: the tab's sessionStorage, so a reload doesn't repeat it. */
const TOAST_KEY = 'codemas:castle:soft-landing'

// the face's outward normal (the pile's +z) as a world direction: a puff in the hole blows back out of it
const _a = castleToWorld(PILE.x, 0, PILE.z, new THREE.Vector3())
const _b = castleToWorld(PILE.x + Math.sin(PILE.yaw), 0, PILE.z + Math.cos(PILE.yaw), new THREE.Vector3())
const FACE_OUT = { x: _b.x - _a.x, z: _b.z - _a.z }

const _v = new THREE.Vector3()
let lastY = NaN
const watch = new LandingWatch()
let clock = 0, lastPuff = -Infinity, toastedHere = false

// a soft thump of snow: low-passed noise falling away (silent while sound is off, as everything is for launch)
let noise: AudioBuffer | null = null
registerSfx('castle-flump', (ac, out, o) => {
  const t = ac.currentTime
  const k = typeof o?.gain === 'number' ? o.gain : 1
  if (!noise || noise.sampleRate !== ac.sampleRate) {
    noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.5), ac.sampleRate)
    const d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = ac.createBufferSource()
  src.buffer = noise
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(900, t)
  lp.frequency.exponentialRampToValueAtTime(140, t + 0.4)
  const g = ac.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(0.5 * k, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42)
  src.connect(lp).connect(g).connect(out)
  src.start(t)
  src.stop(t + 0.45)
})

/** True the first time this session (sessionStorage; once per page load if storage is off). */
function firstThisSession(): boolean {
  try {
    if (sessionStorage.getItem(TOAST_KEY)) return false
    sessionStorage.setItem(TOAST_KEY, '1')
    return true
  } catch {
    if (toastedHere) return false
    toastedHere = true
    return true
  }
}

function caught(ev: Landing, puff: Puff) {
  castle.caught++
  castle.last = ev
  if (clock - lastPuff >= PUFF_GAP) {
    lastPuff = clock
    const k = THREE.MathUtils.clamp(ev.drop / 4, 0.35, 1)
    const p = player.pos, feet = p.y - EYE
    // in the hole: over the body's outline as it passes the snow round the figure, blowing back out; on the pile: at
    // the feet, all round
    if (ev.kind === 'slot') puff.burst(p.x, feet + 0.9, p.z, { floor: HALL_Y, out: FACE_OUT, spread: { w: 0.45, h: 0.75 }, strength: k, reduced: prefersReducedMotion() })
    else puff.burst(p.x, feet + 0.15, p.z, { floor: feet - 0.05, strength: k, reduced: prefersReducedMotion() })
    castle.puffs++
    sfx('castle-flump', { gain: k })
  }
  if (ev.drop >= MIN_DROP && firstThisSession()) useGame.getState().toast({ title: 'Soft landing', body: 'The snow pile caught you.', tone: 'gold' })
}

export default function CastleWorld() {
  const rapierCtx = useRapier()
  const scene = useThree((s) => s.scene)
  const puff = useMemo(() => new Puff(propMaterialBare()), [])
  useEffect(() => () => puff.dispose(), [puff])
  // P1: the chimes, the frost hint and the peak moment (extras.ts): one more instanced draw, only while it shows
  const extras = useMemo(() => new Extras(), [])
  useEffect(() => () => extras.dispose(), [extras])
  useEffect(() => {
    // dev: the physics world and scene for __codemas.castle's ray and shape checks (dev.ts reads this global)
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __castleDev?: unknown }
    const ctx = { rapier: rapierCtx, scene, extras }
    w.__castleDev = ctx
    return () => {
      if (w.__castleDev === ctx) w.__castleDev = undefined
    }
  }, [rapierCtx, scene, extras])

  useFeatureFrame((_, dt) => {
    clock += dt
    if (!castle.freeze || puff.age < castle.freeze) puff.step(dt)
    const p = player.pos
    worldToCastle(p.x, p.y - EYE, p.z, _v)
    const near = _v.x * _v.x + (_v.z - MID_Z) ** 2 < WAKE * WAKE
    castle.near = near
    if (!near) {
      castle.fall = 0
      lastY = NaN
      watch.reset()
      extras.step(dt, null, false, p)
      return
    }
    const y = _v.y - HALL.F
    castle.feet[0] = _v.x
    castle.feet[1] = y
    castle.feet[2] = _v.z
    castleToPile(_v.x, y, _v.z, castle.pile)
    // a teleport or the first frame is no motion
    const vy = Number.isNaN(lastY) || dt <= 0 ? 0 : (y - lastY) / dt
    castle.vy = Math.abs(vy) < 60 ? vy : 0
    lastY = y
    castle.grounded = player.grounded
    castle.fall = player.grounded ? 0 : Math.max(castle.fall, -castle.vy)
    const ev = watch.step(castle.feet, castle.pile, player.grounded)
    if (ev) caught(ev, puff)
    extras.step(dt, castle.feet, player.grounded, p)
  })

  return (
    <>
      <primitive object={puff.mesh} />
      <primitive object={extras.sparkles.mesh} />
    </>
  )
}
