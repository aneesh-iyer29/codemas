/**
 * The brass spyglass on the lighthouse gallery (skyview.md §5): a cast-iron pedestal, a yoke that turns on the collar
 * and the tube that tips in it. Three draws (pedestal, yoke, tube) within 140 m, one cylinder collider on the column.
 *
 * The head follows whoever is looking: this player (the lookout writes `spy`), else a remote in the lookout (its
 * `act.n` aim, read at 4 Hz; with two, the one it's following until they stop, then the lowest id), else it rests aimed
 * at the tree, 1° down.
 */
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { forEachRemote, type Remote } from '../../activity'
import { buildProp, FixedColliders, propMaterialBare, type ColliderDef, type Part } from '../../world/sectors/scatter'
import { useTick } from './frame'
import { DEG, wrap } from './rig'
import { spy } from './skyState'
import { LOOKOUT_GEO, PIVOT_UP, yawToward } from './stations'

const RANGE = 140
const CYL = new THREE.CylinderGeometry(1, 1, 1, 12)
const OCT = new THREE.CylinderGeometry(0.09, 0.13, 1, 8)
const BOX = new THREE.BoxGeometry(1, 1, 1)

const IRON = '#2e3238'
const IRON_HI = '#4a5058'
const BRASS = '#c9a23a'
const BAND = '#8a6a22'

/** Along the tube (its axis is Z: −Z is the objective, +Z the eyepiece). */
const zCyl = (r: number, len: number, z: number, color: string): Part => ({ geo: CYL, color, pos: [0, 0, z], rot: [Math.PI / 2, 0, 0], scale: [r, len, r] })

function buildPedestal() {
  const parts: Part[] = [
    { geo: CYL, color: IRON, pos: [0, 0.025, 0], scale: [0.36, 0.05, 0.36] },
    { geo: CYL, color: IRON_HI, pos: [0, 0.056, 0], scale: [0.3, 0.012, 0.3] },
    { geo: OCT, color: '#3a3f47', pos: [0, 0.05 + 0.525, 0], scale: [1, 1.05, 1] },
    // the compass rose facing the gallery
    { geo: BOX, color: BRASS, pos: [0, 0.82, -0.112], scale: [0.12, 0.014, 0.006] },
    { geo: BOX, color: BRASS, pos: [0, 0.82, -0.112], scale: [0.014, 0.12, 0.006] },
    { geo: CYL, color: BRASS, pos: [0, 1.13, 0], scale: [0.11, 0.06, 0.11] },
  ]
  for (const [x, z] of [[0.24, 0], [-0.24, 0], [0, 0.24], [0, -0.24]]) parts.push({ geo: CYL, color: IRON_HI, pos: [x, 0.062, z], scale: [0.025, 0.02, 0.025] })
  return buildProp(parts)
}

/** The yoke, around the pivot (y 0 here is the pivot, 1.32 above the deck). */
function buildYoke() {
  return buildProp([
    { geo: CYL, color: BRASS, pos: [0, -0.137, 0], scale: [0.035, 0.05, 0.035] },
    { geo: BOX, color: BRASS, pos: [0, -0.115, 0], scale: [0.21, 0.03, 0.06] },
    { geo: BOX, color: BRASS, pos: [0.09, -0.02, 0], scale: [0.03, 0.22, 0.12] },
    { geo: BOX, color: BRASS, pos: [-0.09, -0.02, 0], scale: [0.03, 0.22, 0.12] },
  ])
}

/** The tube: 1.15 m, 0.80 m ahead of the pivot and 0.35 m behind it, in three draw sections. */
function buildTube() {
  return buildProp([
    zCyl(0.075, 0.55, -0.525, BRASS),
    zCyl(0.062, 0.35, -0.075, BRASS),
    zCyl(0.066, 0.18, -0.08, '#6b3e26'),
    zCyl(0.05, 0.22, 0.21, BRASS),
    zCyl(0.08, 0.025, -0.27, BAND),
    zCyl(0.067, 0.02, 0.1, BAND),
    zCyl(0.088, 0.06, -0.8, BAND),
    zCyl(0.07, 0.006, -0.832, '#1a2230'),
    zCyl(0.035, 0.04, 0.34, '#15171b'),
    // the trunnion pin across the yoke
    { geo: CYL, color: BAND, pos: [0, 0, 0], rot: [0, 0, Math.PI / 2], scale: [0.025, 0.2, 0.025] },
  ])
}

/**
 * The stand's collider: 0.7 m tall, not the design's 1.1 m. The gallery railing's collider stops 2.5 m above the deck
 * so a jump (about 1.56 m) can't clear it; from the top of a 1.1 m post one would (2.66 m), from 0.7 m it can't
 * (2.26 m). Walkers still meet the post, since their capsule touches its lower part first.
 */
const COLLIDERS: readonly ColliderDef[] = [{ shape: 'cylinder', args: [0.35, 0.2], position: [LOOKOUT_GEO.foot.x, LOOKOUT_GEO.foot.y + 0.35, LOOKOUT_GEO.foot.z] }]

/** At rest: toward the tree, 1° down. */
const REST_YAW = yawToward(LOOKOUT_GEO.pivot, 0, 0)
const REST_PITCH = -1 * DEG

/**
 * The 4 Hz scan for remotes in the lookout (aim in act.n, whole degrees). The head stays with the one it follows while
 * they keep looking; otherwise it takes the lowest id, so two lookers can't make it flick between them.
 */
const scan = { follow: '', kept: false, best: '', yaw: 0, pitch: 0, bestYaw: 0, bestPitch: 0 }
const scanRemote = (id: string, _pose: unknown, r: Readonly<Remote>) => {
  const a = r.state.act
  if (a?.k !== 'lookout' || !a.n || a.n.length < 2) return
  if (id === scan.follow) {
    scan.kept = true
    scan.yaw = a.n[0] * DEG
    scan.pitch = a.n[1] * DEG
  } else if (!scan.best || id < scan.best) {
    scan.best = id
    scan.bestYaw = a.n[0] * DEG
    scan.bestPitch = a.n[1] * DEG
  }
}
function scanLookers(): boolean {
  scan.kept = false
  scan.best = ''
  forEachRemote(scanRemote)
  if (!scan.kept) {
    scan.follow = scan.best
    scan.yaw = scan.bestYaw
    scan.pitch = scan.bestPitch
  }
  return scan.follow !== ''
}

export function Spyglass() {
  const parts = useMemo(() => ({ pedestal: buildPedestal(), yoke: buildYoke(), tube: buildTube() }), [])
  const root = useRef<THREE.Group>(null)
  const yoke = useRef<THREE.Group>(null)
  const tube = useRef<THREE.Group>(null)
  const st = useRef({ yaw: REST_YAW, pitch: REST_PITCH, ty: REST_YAW, tp: REST_PITCH, scan: 0 })

  useTick(({ camera }, dt) => {
    const g = root.current
    if (!g) return
    g.visible = camera.position.distanceToSquared(LOOKOUT_GEO.pivot) < RANGE * RANGE
    if (!g.visible) return
    const s = st.current
    if (spy.active) {
      s.ty = spy.yaw
      s.tp = spy.pitch
    } else if ((s.scan -= dt) <= 0) {
      // a remote looking through it: their aim, in degrees
      s.scan = 0.25
      const found = scanLookers()
      s.ty = found ? scan.yaw : REST_YAW
      s.tp = found ? scan.pitch : REST_PITCH
    }
    // the head eases after its target (the looker's view is already smoothed; remotes' aim steps)
    const k = 1 - Math.exp(-dt / (spy.active ? 0.02 : 0.25))
    s.yaw += wrap(s.ty - s.yaw) * k
    s.pitch += (s.tp - s.pitch) * k
    if (yoke.current) {
      yoke.current.rotation.y = s.yaw
      // looking through it, the eye sits at the eyepiece: the tube's far end (1.1 m off, past the 1 m near plane)
      // would fill the view, so this player doesn't draw the head; everyone else still sees it follow their aim
      yoke.current.visible = !spy.active
    }
    if (tube.current) tube.current.rotation.x = s.pitch
  })

  const f = LOOKOUT_GEO.foot
  return (
    <FixedColliders colliders={COLLIDERS} tag="skyview-spyglass">
      <group ref={root} name="skyview-spyglass">
        <group position={[f.x, f.y, f.z]} rotation={[0, LOOKOUT_GEO.yaw, 0]}>
          {parts.pedestal.solid && <mesh geometry={parts.pedestal.solid} material={propMaterialBare()} receiveShadow />}
        </group>
        <group ref={yoke} position={[f.x, f.y + PIVOT_UP, f.z]} rotation={[0, REST_YAW, 0]}>
          {parts.yoke.solid && <mesh geometry={parts.yoke.solid} material={propMaterialBare()} />}
          <group ref={tube} rotation={[REST_PITCH, 0, 0]}>
            {parts.tube.solid && <mesh geometry={parts.tube.solid} material={propMaterialBare()} />}
          </group>
        </group>
      </group>
    </FixedColliders>
  )
}
