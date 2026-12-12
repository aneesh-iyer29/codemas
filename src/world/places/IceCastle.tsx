/**
 * The Ice Castle — the Frost Kingdom's point of interest: an ice palace of faceted aqua crystal. A forecourt walled
 * in crystal plates (wall walk, gatehouse, the great frozen fountain, ice knights, lanterns and blue-flame
 * braziers) leads up a grand ice staircase into the great hall: a 30 × 19 m vault with a snowflake inlaid in its
 * floor, a fallen chandelier, a line of snow pillars from 1 to 6 m ending at a snow pile with a child-shaped hole,
 * and the ice throne. Slender spires rise from every tower and the roof (the tallest 46 m, its crystal tip glowing
 * from within); a frozen moat with three ships iced into it rings the whole, with ice spikes bursting from the west
 * wall and a lost tiara in the snow by the path.
 *
 * The geometry is modelled once in sectors/castle/fortress.ts and merged by material into a handful of meshes
 * (palace ice, cloth, glow, see-through shell, pulsing core, floor sheet, snow, the ships, close-up clutter); this
 * component draws them, adds the colliders, the pennants that sway on the spires (only while near enough to see),
 * the braziers' flames and the hall's one light.
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Detail, NameSign, type HidingSpot } from './kit'
import { type ColliderDef, FixedColliders, glowMaterial, InstancedProps, type Item, propMaterial, propMaterialBare, type Prop } from '../sectors/scatter'
import { ALCOVE, buildFortress, FOUNTAIN, HALL_LIGHT, THRONE } from '../sectors/castle/fortress'
import { flameMat, iceMat, palaceMat, pulseMat, sheetIceMat, shellMat } from '../sectors/castle/mats'
import { crystalsA, crystalsC, drift, flame, flowers, lantern, shards3 } from '../sectors/castle/props'

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'throne', label: 'Under the ice throne', x: THRONE.x, y: THRONE.y, z: THRONE.z },
  { id: 'fountain', label: 'In the frozen fountain basin', x: 1.75, y: FOUNTAIN.water, z: FOUNTAIN.z },
  { id: 'gate', label: 'In the alcove beside the gate', x: ALCOVE.x, y: ALCOVE.sill, z: ALCOVE.z },
]

let built: ReturnType<typeof buildFortress> | null = null
const fortress = () => (built ??= buildFortress())

let colliderDefs: ColliderDef[] | null = null
/**
 * Every collider of the castle, for its one fixed body (scatter.tsx FixedColliders), as collider props. A box turns
 * about Y, then leans about its own X (Euler order YXZ): the snow pile's face turns to the tallest pillar and leans back.
 * The pile's face is boxes and convex hulls; its body is one triangle mesh.
 */
const castleColliders = () =>
  (colliderDefs ??= fortress().colliders.map(
    (c): ColliderDef =>
      c.kind === 'box'
        ? { shape: 'cuboid', args: [c.hx, c.hy, c.hz], position: [c.x, c.y, c.z], rotation: [c.rx ?? 0, c.ry ?? 0, 0, 'YXZ'] }
        : c.kind === 'cyl'
          ? { shape: 'cylinder', args: [c.hh, c.r], position: [c.x, c.y, c.z] }
          : c.kind === 'hull'
            ? { shape: 'convexHull', args: [c.points], position: [c.x, c.y, c.z], rotation: [c.rx ?? 0, c.ry, 0, 'YXZ'] }
            : { shape: 'trimesh', args: [c.points, c.index], position: [c.x, c.y, c.z], rotation: [0, c.ry, 0] },
  ))

let pennantGeo: THREE.BufferGeometry | null = null
let pennantMat: THREE.Material | null = null
/** A swallow-tailed pennant flying from its pole (pole at x = 0, top edge at y = 0). */
function pennant() {
  if (!pennantGeo) {
    const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.8, -0.18), new THREE.Vector2(1.25, -0.42), new THREE.Vector2(1.8, -0.66), new THREE.Vector2(0, -0.82)])
    pennantGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false })
    pennantGeo.translate(0, 0, -0.015)
    pennantMat = new THREE.MeshStandardMaterial({ color: '#2c56c4', roughness: 0.75, emissive: '#10245a', emissiveIntensity: 0.35 })
  }
  return { geo: pennantGeo, mat: pennantMat! }
}

const _o = new THREE.Object3D()
const _here = new THREE.Vector3()
/** pennants stop swaying beyond this distance (they are a few pixels there) */
const PENNANT_RANGE = 250
/** the castle's small glassy parts (chandeliers, icicles, reeds, flowers, benches): plain ice, no tracery */
const clutterIce = () => iceMat({ self: 0.3, rough: 0.25 })

/** Small props scattered on the castle green (instanced; glow parts breathe unless `steady`). */
function Field({ name, prop, items, mat, steady = false }: { name: string; prop: Prop; items: Item[]; mat: THREE.Material; steady?: boolean }) {
  return (
    <>
      {prop.solid && <InstancedProps name={name} geometry={prop.solid} material={mat} items={items} />}
      {prop.glow && <InstancedProps name={`${name}~glow`} geometry={prop.glow} material={steady ? glowMaterial() : pulseMat()} items={items} receiveShadow={false} />}
    </>
  )
}

function Part({ prop, name, mat, shadow = false, pulse = false }: { prop: Prop; name: string; mat: THREE.Material; shadow?: boolean; pulse?: boolean }) {
  return (
    <>
      {prop.solid && <mesh name={name} geometry={prop.solid} material={mat} castShadow={shadow} receiveShadow />}
      {prop.glow && <mesh name={`${name}~glow`} geometry={prop.glow} material={pulse ? pulseMat() : glowMaterial()} />}
    </>
  )
}

export function IceCastle() {
  const F = useMemo(fortress, [])
  const pen = useMemo(pennant, [])
  const flameGeo = useMemo(() => flame().glow!, [])
  const root = useRef<THREE.Group>(null)
  const flags = useRef<THREE.InstancedMesh>(null)
  const place = (t: number) => {
    const m = flags.current
    if (!m) return
    const list = F.pennants
    for (let i = 0; i < list.length; i++) {
      const p = list[i]
      _o.position.set(p.x, p.y, p.z)
      _o.rotation.set(0, p.ry + Math.sin(t * 1.7 + i * 1.3) * 0.45, Math.sin(t * 2.3 + i) * 0.05)
      _o.updateMatrix()
      m.setMatrixAt(i, _o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  }
  useLayoutEffect(() => {
    place(0)
    flags.current?.computeBoundingSphere()
  })
  useFrame(({ clock, camera }) => {
    const g = root.current
    if (!g) return
    g.getWorldPosition(_here)
    if (_here.distanceToSquared(camera.position) > PENNANT_RANGE * PENNANT_RANGE) return
    place(clock.elapsedTime)
  })

  return (
    <group name="ice-castle" ref={root}>
      <FixedColliders colliders={castleColliders()}>
        <group name="name-sign">
          <NameSign text="Ice Castle" position={[8.4, 0, 41.8]} width={4.2} />
        </group>
      </FixedColliders>

      <Part prop={F.ice} name="castle-ice" mat={palaceMat()} shadow />
      <Part prop={F.cloth} name="castle-cloth" mat={propMaterialBare()} shadow />
      <Part prop={F.snow} name="castle-snow" mat={propMaterialBare()} shadow />
      <Part prop={F.snowy} name="castle-ships" mat={propMaterial()} shadow />
      <Part prop={F.glow} name="castle-glow" mat={glowMaterial()} />
      <Part prop={F.shell} name="air-castle-spire" mat={shellMat()} />
      <Part prop={F.core} name="air-castle-core" mat={pulseMat()} pulse />
      <Part prop={F.floor} name="castle-floor" mat={sheetIceMat()} />
      <Field name="castle-crystal-clumps" prop={crystalsC()} items={F.green.crystalsC} mat={iceMat()} />
      <instancedMesh ref={flags} name="air-pennants" args={[pen.geo, pen.mat, F.pennants.length]} castShadow={false} />
      <InstancedProps name="air-castle-flames" geometry={flameGeo} material={flameMat()} items={F.flames} receiveShadow={false} />
      <Detail range={110}>
        <group name="castle-clutter">
          <Part prop={F.clutter} name="castle-clutter-ice" mat={clutterIce()} />
          <Part prop={F.matte} name="castle-clutter-snow" mat={propMaterial()} />
        </group>
      </Detail>
      <Detail range={170}>
        <group name="castle-green">
          <Field name="green-crystals" prop={crystalsA()} items={F.green.crystalsA} mat={iceMat()} />
          <Field name="green-flowers" prop={flowers()} items={F.green.flowers} mat={iceMat()} />
          <Field name="green-lanterns" prop={lantern()} items={F.green.lantern} mat={iceMat()} steady />
          <Field name="green-shards" prop={shards3()} items={F.green.shards3} mat={iceMat()} />
          <Field name="green-drifts" prop={drift()} items={F.green.drift} mat={propMaterialBare()} />
        </group>
      </Detail>
      <pointLight name="great-hall-light" position={HALL_LIGHT} color="#a6dcff" intensity={60} distance={34} decay={2} />
    </group>
  )
}
