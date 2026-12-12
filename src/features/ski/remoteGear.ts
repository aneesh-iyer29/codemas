/**
 * Other skiers' skis and poles (build-ski change 14) for RemoteSkis.tsx, placed as your own rig's are (gear.ts), in one
 * instanced draw: for the nearest MAX skiers within FAR m of the camera whose avatars are shown. One who had them last
 * frame ranks as if KEEP times as far, so a skier at the cut doesn't flicker. The skis sit on the snow frame under each
 * avatar (its root less the stance height, so they rise with a jump), and tilt to the snow unless the packet says the
 * skier is airborne and clear of it. Seated chairlift riders get their skis hanging off their boots, as yours do
 * (LiftRide.tsx). No shadow (the rig's own gear casts one; these are small and many).
 */
import * as THREE from 'three'
import { forEachRemote, remoteAnchor, type Remote, type RemotePose } from '../../activity'
import { danglingSkiMatrix, poleMatrix, rootDrop, skiMatrix, SNOW_TO_ROOT } from './gear'
import { meshCell, sampleDrawn, type MeshCell, type SurfaceSample } from './surface'

/** Remote skiers drawn at once (Players' full-detail cap), out to FAR m from the camera. */
const MAX = 48
const FAR = 160
const KEEP = 0.8
/** Instances per skier: two skis, then two poles (squashed to nothing for a seated rider). */
const PER = 4
/** Kinds: on the snow, airborne (the packet's flag), seated on a chair. */
const SNOW = 0, AIR = 1, SEAT = 2

const _m = new THREE.Matrix4()
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
const snow: SurfaceSample = { h: 0, nx: 0, ny: 1, nz: 0 }

// the nearest skiers this frame, nearest first: the ranking key, then x, y, z (the snow frame, or a rider's seat
// point), yaw, lean, crouch and kind for each
const D = 7
const nearKey = new Float64Array(MAX)
const nearDat = new Float64Array(MAX * D)
const nearRef: (Readonly<Remote> | null)[] = Array.from({ length: MAX }, () => null)
let nearN = 0
/** The frame each remote last had skis. */
const drawn = new WeakMap<Readonly<Remote>, number>()
/** Each skier's own cell of the ground's grid, for sampleDrawn: its corners are fetched again only when it leaves it. */
const cells = new WeakMap<Readonly<Remote>, MeshCell>()
let frame = 0
let camX = 0
let camZ = 0

function consider(id: string, pose: Readonly<RemotePose>, r: Readonly<Remote>) {
  const act = r.state.act
  const kind = act?.k === 'ski' ? (typeof act.n?.[2] === 'number' && act.n[2] & 2 ? AIR : SNOW) : act?.k === 'lift' && pose.pose === 'sit' ? SEAT : -1
  if (kind < 0) return
  const a = remoteAnchor(id)
  if (a && !a.visible) return
  const dx = pose.pos.x - camX, dz = pose.pos.z - camZ
  let key = dx * dx + dz * dz
  if (key > FAR * FAR) return
  if (drawn.get(r) === frame - 1) key *= KEEP * KEEP
  let i: number
  if (nearN < MAX) i = nearN++
  else if (key < nearKey[MAX - 1]) i = MAX - 1
  else return
  while (i > 0 && nearKey[i - 1] > key) {
    nearKey[i] = nearKey[i - 1]
    nearDat.copyWithin(i * D, (i - 1) * D, i * D)
    nearRef[i] = nearRef[i - 1]
    i--
  }
  const o = i * D
  nearKey[i] = key
  nearDat[o] = pose.pos.x
  // the snow frame under a skier's root (less its lean's rootDrop, added when drawn); a seated rider's seat is 0.45 m
  // over its root (LiftRide, entry.ts liftView)
  nearDat[o + 1] = pose.pos.y - 1.6 + (kind === SEAT ? 0.45 : -SNOW_TO_ROOT)
  nearDat[o + 2] = pose.pos.z
  nearDat[o + 3] = pose.yaw
  nearDat[o + 4] = pose.lean
  nearDat[o + 5] = pose.crouch
  nearDat[o + 6] = kind
  nearRef[i] = r
}

/** The instanced mesh: room for MAX skiers, each a red pair of skis and a dark pair of poles. */
export function remoteSkisMesh() {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 }), MAX * PER)
  m.name = 'ski-remote'
  const ski = new THREE.Color('#d8323f'), pole = new THREE.Color('#2b2f3a')
  for (let i = 0; i < MAX * PER; i++) m.setColorAt(i, i % PER < 2 ? ski : pole)
  m.count = 0
  m.visible = false
  m.frustumCulled = false
  return m
}

/** One frame: picks the skiers to draw round the camera at (cx, cz) and writes their gear into `mesh`. */
export function placeRemoteSkis(mesh: THREE.InstancedMesh, cx: number, cz: number) {
  frame++
  camX = cx
  camZ = cz
  nearN = 0
  forEachRemote(consider)
  for (let i = 0; i < nearN; i++) {
    const r = nearRef[i]!
    drawn.set(r, frame)
    nearRef[i] = null
    const o = i * D, x = nearDat[o], z = nearDat[o + 2], yaw = nearDat[o + 3], kind = nearDat[o + 6]
    const n = i * PER
    if (kind === SEAT) {
      for (let k = 0; k < 2; k++) mesh.setMatrixAt(n + k, danglingSkiMatrix(_m, k ? 1 : -1, x, nearDat[o + 1], z, yaw))
      mesh.setMatrixAt(n + 2, ZERO)
      mesh.setMatrixAt(n + 3, ZERO)
      continue
    }
    const lean = nearDat[o + 4], crouch = nearDat[o + 5]
    const y = nearDat[o + 1] + rootDrop(lean, crouch)
    // the snow's tilt under the skis (the drawn facet's), level only when airborne and clear of the snow (a late flag
    // just after a landing still tilts them; the mogul bob, up to 0.7 m, doesn't level them)
    let k = cells.get(r)
    if (!k) cells.set(r, (k = meshCell()))
    sampleDrawn(x, z, k, snow)
    const level = kind === AIR && y - snow.h >= 0.35
    for (let k = 0; k < 2; k++) mesh.setMatrixAt(n + k, skiMatrix(_m, k ? 1 : -1, x, y, z, yaw, level ? 0 : snow.nx, level ? 1 : snow.ny, level ? 0 : snow.nz, lean, crouch))
    for (let k = 0; k < 2; k++) mesh.setMatrixAt(n + 2 + k, poleMatrix(_m, k ? 1 : -1, x, y, z, yaw, lean, crouch, level ? 0 : snow.nx, level ? 1 : snow.ny, level ? 0 : snow.nz))
  }
  mesh.count = nearN * PER
  mesh.visible = nearN > 0
  if (nearN > 0) mesh.instanceMatrix.needsUpdate = true
}
