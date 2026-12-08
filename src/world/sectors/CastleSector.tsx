/**
 * Sector 11 — the Frost Kingdom. A glacier land of blue ice and wind-carved snow climbing in terraces toward a
 * glacier's ice front: the Great Ice Arch over the path, the Frozen Court with its fountain frozen mid-spray, a
 * hedge-maze of ice blocks, the Avenue of Pillars with blue-flame braziers, crevasses with arched ice bridges,
 * a skating lane between two little towers, terraces walled with hexagonal ice columns, the giant Crystal Spires
 * glowing from within, little stories (the sword in the ice, a frozen picnic, the queen's sleigh, a sculptor's
 * bench, a crown on a cushion) and arctic animals; behind it all the glacier valley, seracs and an aurora.
 *
 * Everything is planned once in castle/layout.ts; this component only draws it. One animation loop (TIME for
 * the flames, cores and aurora; the critters).
 */
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { glowMaterial, InstancedProps, type Item, type Prop, propMaterial, propMaterialBare, StaticColliders } from './scatter'
import { layout } from './castle/layout'
import { auroraMat, clearMat, flameMat, glacierMat, iceMat, pulseMat, sheetIceMat, sheetSnowMat, shellMat, TIME } from './castle/mats'
import * as P from './castle/props'
import { FAMS, type FamDef, type Mat, serac } from './castle/fams'
import { useCritters } from './castle/critters'

export const HOUR = 11

const material = (m: Mat) => (m === 'ice' ? iceMat() : m === 'clear' ? iceMat({ frost: 0.06, self: 0.2, rough: 0.1 }) : m === 'snow' ? propMaterial() : propMaterialBare())

function Fam({ name, def, items }: { name: string; def: FamDef; items: Item[] }) {
  const prop = def.prop()
  return (
    <>
      {prop.solid && <InstancedProps name={name} geometry={prop.solid} material={material(def.mat)} items={items} castShadow={def.shadow ?? false} cull={def.cull} cell={def.cell} />}
      {prop.glow && <InstancedProps name={`${name}~glow`} geometry={prop.glow} material={def.pulse ? pulseMat() : glowMaterial()} items={items} receiveShadow={false} cull={def.cull} cell={def.cell} />}
    </>
  )
}

export function CastleSector() {
  const L = useMemo(() => layout(), [])
  const critters = useCritters(L)
  const flame = useMemo(() => P.flame().glow!, [])
  useFrame((state, dt) => {
    TIME.value += Math.min(dt, 0.1)
    critters.update(TIME.value, state.camera.position)
  })
  const solid = (p: Prop, name: string, mat: ReturnType<typeof iceMat>, shadow = true) => p.solid && <mesh name={name} geometry={p.solid} material={mat} castShadow={shadow} receiveShadow />
  const glow = (p: Prop, name: string, pulse = false) => p.glow && <mesh name={name} geometry={p.glow} material={pulse ? pulseMat() : glowMaterial()} />
  return (
    <group name="frost-kingdom">
      <StaticColliders shapes={L.shapes} />
      <group name="landmarks">
        {solid(L.landIce, 'land-ice', iceMat())}
        {solid(L.landIceOuter, 'land-ice-outer', iceMat())}
        {solid(L.landSnowy, 'land-snowy', propMaterial())}
        {glow(L.landIce, 'land-ice~glow')}
        {glow(L.landIceOuter, 'land-ice-outer~glow')}
        {glow(L.landSnowy, 'land-snowy~glow')}
        {glow(L.landGlow, 'land-glow', true)}
        {glow(L.cores, 'spire-cores', true)}
        {solid(L.shells, 'spire-shells', shellMat())}
        {solid(L.clear, 'clear-ice', clearMat(), false)}
      </group>
      <group name="ground-ice">
        <mesh name="sheet-ice" geometry={L.sheetsIce} material={sheetIceMat()} receiveShadow />
        <mesh name="footpaths" geometry={L.sheetsSnow} material={sheetSnowMat()} receiveShadow />
      </group>
      {Object.entries(FAMS).map(([name, def]) => (!def.merge && L.items[name]?.length ? <Fam key={name} name={name} def={def} items={L.items[name]} /> : null))}
      <InstancedProps name="air-flames" geometry={flame} material={flameMat()} items={L.flames} receiveShadow={false} />
      <group name="backdrop">
        <mesh name="glacier" geometry={L.glacier} material={glacierMat()} receiveShadow />
        {solid(L.far, 'valley-walls', iceMat(), false)}
        <InstancedProps name="seracs" geometry={serac().solid!} material={iceMat()} items={L.seracs} />
        <mesh name="air-aurora" geometry={L.aurora} material={auroraMat()} renderOrder={-1} />
      </group>
      {critters.node}
    </group>
  )
}
