/**
 * Sector 8 — the Frozen Coast. Granite moorland running down to a frozen sea: wind-bent pines and tors,
 * drystone walls and a croft of upturned-boat sheds inland; a fishing hamlet of red and ochre boathouses in
 * its cove, the lookout promontory with its anchor monument, the lifeboat station on the main beach and the
 * foghorn on its point; out on the ice a wreck, sea stacks and an arch, icebergs, seals and a polar bear;
 * the fjord mouth with its islets and lead-light beyond. Layout in ./lighthouse/layout.ts.
 */
import { useMemo } from 'react'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { FONT_DISPLAY } from '../places/kit'
import { buildProp, glowMaterial, groundDisc, groundStrip, propMaterial, PropInstances, PropMesh, StaticColliders, type Prop } from './scatter'
import { Critters } from './lighthouse/Critters'
import { foghorn, fallenMast, lifeboat, lifeboatHouse, anchorMonument, ruin, seaArch, shipwreck, smokehouse, whaleArch } from './lighthouse/landmarks'
import { layout, type Placed } from './lighthouse/layout'
import * as P from './lighthouse/props'

export const HOUR = 8

type Fam = { prop: () => Prop; cull?: number; cell?: number; shadow?: boolean; snow?: boolean }
const FAMILIES: Record<string, Fam> = {
  'bentpines-a': { prop: P.bentPineA, shadow: true, snow: false },
  'bentpines-b': { prop: P.bentPineB, shadow: true, snow: false },
  boulders: { prop: P.boulder, shadow: true },
  slabs: { prop: P.boulder, snow: false },
  blocks: { prop: P.block },
  stones: { prop: P.boulder, cull: 170, cell: 200 },
  tors: { prop: P.tor, shadow: true },
  cairns: { prop: P.cairn, cull: 240, cell: 200 },
  walls: { prop: P.wallSeg, shadow: true },
  dunegrass: { prop: P.duneGrass, cull: 180, cell: 200 },
  driftwood: { prop: P.driftwood, cull: 200, cell: 200 },
  benches: { prop: P.bench, cull: 200, cell: 200 },
  liferings: { prop: P.lifeRingPost, cull: 220, cell: 200 },
  signposts: { prop: P.signpost, cull: 220, cell: 200 },
  lanterns: { prop: P.lanternPost, cull: 260, cell: 200 },
  fenceposts: { prop: P.fencePost, cull: 220, cell: 200 },
  fenceropes: { prop: P.fenceRope, cull: 200, cell: 200 },
  'boathouses-red': { prop: P.boathouseRed, shadow: true },
  'boathouses-ochre': { prop: P.boathouseOchre, shadow: true },
  potstacks: { prop: P.potStack, cull: 220, cell: 200 },
  'clutter-a': { prop: P.clutterA, cull: 220, cell: 200 },
  'clutter-b': { prop: P.clutterB, cull: 220, cell: 200 },
  barrels: { prop: P.barrel, cull: 200, cell: 200 },
  crates: { prop: P.crate, cull: 200, cell: 200 },
  buoys: { prop: P.buoy, cull: 200, cell: 200 },
  coils: { prop: P.ropeCoil, cull: 180, cell: 200 },
  dories: { prop: P.doryUp, cull: 260, cell: 200 },
  netracks: { prop: P.netRack, cull: 260, cell: 200 },
  fishracks: { prop: P.fishRack, cull: 260, cell: 200 },
  'rowboats-red': { prop: P.rowboatRed, cull: 260, cell: 200 },
  'rowboats-teal': { prop: P.rowboatTeal, cull: 260, cell: 200 },
  piers: { prop: P.pierSeg, shadow: true },
  bollards: { prop: P.bollard, cull: 200, cell: 200 },
  boatsheds: { prop: P.boatShed, shadow: true },
  seastacks: { prop: P.seaStack, shadow: true },
  cliffrocks: { prop: P.cliffRock, shadow: true },
  'bergs-a': { prop: P.bergA, shadow: true },
  'bergs-b': { prop: P.bergB, shadow: true },
  islets: { prop: P.islet },
  iceslabs: { prop: P.iceSlab, cull: 240, cell: 200 },
  'floes-a': { prop: P.floeA },
  'floes-b': { prop: P.floeB },
  'air-gulls-perched': { prop: P.gullSit, cull: 200, cell: 200 },
  rowans: { prop: P.rowan, shadow: true },
  junipers: { prop: P.juniper, cull: 230, cell: 200 },
  heathers: { prop: P.heather, cull: 200, cell: 200 },
}

/** Trails, the lookout plaza, slipways and the open leads in the ice: one vertex-coloured mesh. */
function groundOverlays(L: ReturnType<typeof layout>) {
  const parts: THREE.BufferGeometry[] = []
  const tint = (g: THREE.BufferGeometry, hex: string) => {
    if (g.attributes.uv) g.deleteAttribute('uv')
    const c = new THREE.Color(hex)
    const n = g.attributes.position.count
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    parts.push(g)
  }
  for (const t of L.trails) tint(groundStrip(t, 2.3, { lift: 0.1, step: 2.5 }), '#cbc1ae')
  for (const p of L.plazas) tint(groundDisc(p.x, p.z, p.r, { lift: 0.11, wobble: 0.22, seed: 3, rings: 4, seg: 22 }), '#c4baa8')
  for (const b of L.boards) tint(groundStrip(b.pts, b.w, { lift: b.lift, step: 2 }), b.w < 0.5 ? '#3c4046' : '#7f6750')
  for (const l of L.leads) {
    tint(groundStrip(l, 6.0, { lift: 0.03, step: 3, flatY: -6 }), '#9cc9da')
    tint(groundStrip(l, 3.0, { lift: 0.05, step: 3, flatY: -6 }), '#1f4256')
  }
  const g = mergeGeometries(parts, false)
  g?.computeBoundingSphere()
  return g
}

let _overlayMat: THREE.Material | null = null
const overlayMat = () => (_overlayMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))

/**
 * A landmark: yaw on the outer group, tilt (pitch/heel) inside it so a heeled hull stays aligned. The glow
 * mesh is named '<name>~glow' (lit windows sit well above the ground; the census skips glow parts).
 */
function Landmark({ name, prop, at, shadow = true }: { name: string; prop: Prop; at: Placed; shadow?: boolean }) {
  return (
    <group name={name} position={[at.x, at.y, at.z]} rotation={[0, at.ry, 0]}>
      <group rotation={[at.rx ?? 0, 0, at.rz ?? 0]} scale={at.s ?? 1}>
        {prop.solid && <mesh geometry={prop.solid} material={propMaterial()} castShadow={shadow} receiveShadow />}
        {prop.glow && <mesh name={`${name}~glow`} geometry={prop.glow} material={glowMaterial()} />}
      </group>
    </group>
  )
}

export function LighthouseSector() {
  const L = useMemo(() => layout(), [])
  const overlay = useMemo(() => groundOverlays(L), [L])
  const vignettes = useMemo(() => buildProp(L.vignettes), [L])
  const lm = L.landmarks
  const sign = useMemo(() => {
    const h = lm.lifeHouse
    const c = Math.cos(h.ry), s = Math.sin(h.ry)
    return { x: h.x + s * 4.66, y: h.y + 5.0, z: h.z + c * 4.66, ry: h.ry }
  }, [lm])
  return (
    <group name="lighthouse-sector">
      {overlay && <mesh name="trails" geometry={overlay} material={overlayMat()} receiveShadow />}
      {Object.entries(L.items).map(([name, items]) => {
        const f = FAMILIES[name]
        if (!f || !items.length) return null
        return <PropInstances key={name} name={name} prop={f.prop()} items={items} castShadow={f.shadow} cull={f.cull} cell={f.cell} snow={f.snow ?? true} />
      })}
      <PropMesh name="vignettes" prop={vignettes} castShadow={false} />
      <Landmark name="shipwreck" prop={shipwreck()} at={lm.wreck} />
      <Landmark name="fallen-mast" prop={fallenMast()} at={lm.mast} shadow={false} />
      <Landmark name="foghorn" prop={foghorn()} at={lm.foghorn} />
      <Landmark name="whale-arch" prop={whaleArch()} at={lm.whaleArch} />
      <Landmark name="anchor" prop={anchorMonument()} at={lm.anchor} />
      <Landmark name="sea-arch" prop={seaArch()} at={lm.seaArch} />
      <Landmark name="lifeboat-house" prop={lifeboatHouse()} at={lm.lifeHouse} />
      <Landmark name="lifeboat" prop={lifeboat()} at={lm.lifeboat} />
      <Landmark name="smokehouse" prop={smokehouse()} at={lm.smokehouse} />
      <Landmark name="ruin" prop={ruin()} at={lm.ruin} />
      <Landmark name="light-islet" prop={P.isletLight()} at={lm.beacon} shadow={false} />
      <Text name="air-sign" font={FONT_DISPLAY} fontSize={0.36} color="#ffffff" anchorX="center" anchorY="middle" position={[sign.x, sign.y, sign.z]} rotation={[0, sign.ry, 0]}>
        LIFEBOAT
      </Text>
      <Critters L={L} />
      <StaticColliders shapes={L.shapes} />
    </group>
  )
}
