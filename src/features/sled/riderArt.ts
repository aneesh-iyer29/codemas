/**
 * The memory rider as drawn (sled.md §5 "Memory rider"): a merged low-poly silhouette, the sled with a figure sitting
 * on it (body, legs and arms as capsules, a head, a scarf with its tail out behind), in a deep amber glow at opacity
 * 0.6, deep enough to read from the fields over sunlit snow. A depth-only pass of the same silhouette goes first, so
 * only its nearest surface blends: no far arm or deck showing through the body, no doubled amber where parts cross.
 * Two draws while it rides or fades out, none while it waits; no shadow and no name tag (it is not a player).
 * World mounts `riderMesh()` and runs `riderFrame` in its one frame loop; the controller is memoryRider.ts.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { activeId } from '../../activity'
import { nearRun, rider, RIDER, stepRider } from './memoryRider'
import { DECK_TOP, SEAT_BACK, sledGeometry } from './sledProp'

const GOLD = '#ff9a1f'
const UP = new THREE.Vector3(0, 1, 0)

type V3 = [number, number, number]

/** A capsule of radius r from a to b (sled-local metres). */
function limb(a: V3, b: V3, r: number): THREE.BufferGeometry {
  const pa = new THREE.Vector3(...a), pb = new THREE.Vector3(...b)
  const g = new THREE.CapsuleGeometry(r, pa.distanceTo(pb), 2, 6)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, pb.clone().sub(pa).normalize()))
  g.translate((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, (pa.z + pb.z) / 2)
  return g
}

let geo: THREE.BufferGeometry | null = null

/**
 * The silhouette, sled-local (as sledGeometry: the snow under its centre at the origin, its nose toward −z), built once
 * and shared. The figure sits on the deck where the ride seats its rider (SEAT_BACK behind the centre), leaning back a
 * little, feet toward the nose and hands on the rope's ends.
 */
export function riderGeometry(): THREE.BufferGeometry {
  if (geo) return geo
  const y0 = DECK_TOP, zb = SEAT_BACK
  const parts: THREE.BufferGeometry[] = [sledGeometry().clone()]
  // body and head
  parts.push(limb([0, y0 + 0.16, zb], [0, y0 + 0.56, zb + 0.07], 0.16))
  parts.push(new THREE.SphereGeometry(0.13, 8, 6).translate(0, y0 + 0.86, zb + 0.1))
  for (const s of [-1, 1]) {
    // thigh, shin (knees up a little, feet on the front of the deck) and arm out to the rope's end
    parts.push(limb([s * 0.09, y0 + 0.1, zb - 0.02], [s * 0.11, y0 + 0.26, zb - 0.42], 0.075))
    parts.push(limb([s * 0.11, y0 + 0.26, zb - 0.42], [s * 0.12, y0 + 0.08, zb - 0.72], 0.065))
    parts.push(limb([s * 0.2, y0 + 0.6, zb + 0.06], [s * 0.38, y0 + 0.5, zb - 0.37], 0.05))
  }
  // the scarf round the neck, and its tail streaming back
  parts.push(new THREE.TorusGeometry(0.12, 0.045, 4, 10).rotateX(Math.PI / 2).translate(0, y0 + 0.73, zb + 0.08))
  parts.push(limb([0.05, y0 + 0.72, zb + 0.2], [0.13, y0 + 0.6, zb + 0.55], 0.035))
  // position and normal only, all unindexed (the sled's own geometry is), so they merge
  const flat = parts.map((p) => {
    p.deleteAttribute('uv')
    p.deleteAttribute('color')
    return p.index ? p.toNonIndexed() : p
  })
  const g = mergeGeometries(flat, false)
  new Set([...parts, ...flat]).forEach((p) => p.dispose())
  if (!g) throw new Error('memory rider geometry')
  g.computeBoundingSphere()
  geo = g
  return g
}

let mat: THREE.MeshBasicMaterial | null = null
let depthMat: THREE.MeshBasicMaterial | null = null

/**
 * The amber glow: unlit (no sun or shade on it; the composer's grade and ACES pass map it like everything else),
 * see-through at RIDER.opacity (times its fade), writing no depth. Shared.
 */
function riderMaterial(): THREE.MeshBasicMaterial {
  return (mat ??= new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: RIDER.opacity, depthWrite: false }))
}

/**
 * The depth-only pass: no colour, the silhouette's nearest depth. In the transparent queue (drawn after everything
 * opaque, so the world behind is there to blend over), just ahead of the glow, which then passes the depth test only
 * on that nearest surface.
 */
function depthMaterial(): THREE.MeshBasicMaterial {
  return (depthMat ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true }))
}

/**
 * The rider's mesh (the glow), hidden until one sets off, with its depth pass as a child: it moves, shows and hides
 * with it, and draws one step earlier (renderOrder −1). Neither casts or receives a shadow.
 */
export function riderMesh(): THREE.Mesh {
  const m = new THREE.Mesh(riderGeometry(), riderMaterial())
  m.name = 'sled-memory-rider'
  m.visible = false
  m.rotation.order = 'YXZ'
  const depth = new THREE.Mesh(riderGeometry(), depthMaterial())
  depth.name = 'sled-memory-rider-depth'
  depth.renderOrder = m.renderOrder - 1
  m.add(depth)
  return m
}

/** One frame: the rider's controller (the local player near the run and on foot or not), then its mesh to match. */
export function riderFrame(m: THREE.Mesh, cam: THREE.Vector3, dt: number): void {
  const shown = stepRider(dt, nearRun(cam.x, cam.z), activeId() === null)
  m.visible = shown
  if (!shown) return
  m.position.set(rider.x, rider.y, rider.z)
  m.rotation.set(rider.pitch, rider.yaw, rider.roll)
  riderMaterial().opacity = RIDER.opacity * rider.alpha
}
