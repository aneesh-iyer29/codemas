/**
 * The castle's World (FEATURES.md §2.14, build-castle.md), mounted once the player comes within 70 m of the great
 * hall: one frame hook, asleep farther than 60 m from the hall, that follows the player in the snow pile's frame.
 */
import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import * as THREE from 'three'
import { useFeatureFrame } from '../../activity'
import { player } from '../../lib/runtime'
import { castleToPile, HALL } from '../../world/sectors/castle/hall'
import { worldToCastle } from './place'
import { castle } from './state'

/** The eye convention: player.pos is the feet + 1.6 m. */
const EYE = 1.6
/** The hall's middle (castle-local) and how far from it the hook wakes. */
const MID_Z = -14.1, WAKE = 60
const _v = new THREE.Vector3()
let lastY = NaN

export default function CastleWorld() {
  const rapierCtx = useRapier()
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    let off: (() => void) | undefined
    void import('./dev').then((m) => (off = m.attach(rapierCtx, scene)))
    return () => off?.()
  }, [rapierCtx, scene])

  useFeatureFrame((_, dt) => {
    const p = player.pos
    worldToCastle(p.x, p.y - EYE, p.z, _v)
    const near = _v.x * _v.x + (_v.z - MID_Z) ** 2 < WAKE * WAKE
    castle.near = near
    if (!near) {
      castle.fall = 0
      lastY = NaN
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
  })

  return null
}
