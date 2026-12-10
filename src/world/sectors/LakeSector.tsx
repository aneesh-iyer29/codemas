/**
 * The lake sector (1 o'clock): "Glacier Lakelands". Everything in the wedge around the Frozen Lake POI, in
 * world coordinates. The terrain (lake basins, moraines, the esker, the glacier) is the biome
 * (biomes/lake.ts); the pieces live in sectors/lake/: the ice sheets and their marks (ice.tsx), the icefall
 * and glacier (glacier.tsx), where everything goes (layout.ts), the prop library (props.ts), the landmarks
 * (landmarks.tsx), the tracks in the snow (tracks.ts) and the animals and smoke (critters.tsx, the sector's one
 * useFrame).
 */
import { useMemo } from 'react'
import { Text } from '@react-three/drei'
import type * as THREE from 'three'
import { type Prop, StaticColliders } from './scatter'
import { FONT_BODY, FONT_DISPLAY } from '../places/kit'
import { Ice } from './lake/ice'
import { Glacier, icefallColliders } from './lake/glacier'
import { buildLayout } from './lake/layout'
import { clearCorridor, clearTracks } from './lake/corridor'
import { Landmarks } from './lake/landmarks'
import { Critters } from './lake/critters'
import { trackGeometry, trackMaterial } from './lake/tracks'
import { decalMaterial, iceMaterial, Props } from './lake/kit'
import * as K from './lake/props'

export const HOUR = 1

type Family = { make: () => Prop; cull?: number; shadow?: boolean; snow?: boolean; mat?: () => THREE.Material }

/** Every instanced family: one PropInstances each (small ones culled in 200 m chunks). */
const FAMILIES: Record<string, Family> = {
  birch: { make: () => K.makeBirch(3), shadow: true },
  'birch-clump': { make: () => K.makeBirchClump(5), shadow: true },
  willow: { make: () => K.makeWillow(7), cull: 240 },
  reeds: { make: () => K.makeReeds(11), cull: 210 },
  cattails: { make: () => K.makeCattails(13), cull: 210 },
  grass: { make: () => K.makeGrass(17), cull: 180 },
  erratics: { make: () => K.makeErratic(1, 7) },
  'erratics-big': { make: () => K.makeErratic(2, 11), shadow: true },
  granite: { make: K.makeGranite },
  stones: { make: () => K.makeStones(19), cull: 190 },
  cairns: { make: K.makeCairn, cull: 260 },
  drifts: { make: K.makeDrift, cull: 300 },
  logs: { make: () => K.makeLog(23), cull: 230 },
  'ice-slabs': { make: K.makeSlab, shadow: true, mat: iceMaterial },
  'ice-jumble': { make: () => K.makeIceJumble(29), cull: 260, mat: iceMaterial },
  'ice-blocks': { make: () => K.makeIceBlocks(31), mat: iceMaterial },
  holes: { make: K.makeHole, cull: 220, mat: decalMaterial },
  tipups: { make: K.makeTipup, cull: 200, snow: false },
  shanties: { make: K.makeShanty, shadow: true },
  'fire-camps': { make: K.makeFireCamp },
  sleds: { make: () => K.makeSled(false) },
  'ice-sleds': { make: () => K.makeSled(true) },
  benches: { make: K.makeBench },
  lanterns: { make: K.makeLantern },
  racks: { make: K.makeRack },
  buoys: { make: K.makeBuoy },
  'ring-posts': { make: K.makeRingPost },
  signs: { make: K.makeSign },
  lodges: { make: () => K.makeLodge(37), snow: false },
  docks: { make: K.makeDock, cull: 280 },
  // the camps' fishing stations: one chunk (no cull), so solid + glow stay 2 draws
  'fish-stations': { make: K.makeFishStation },
  'pier-posts': { make: K.makePost },
  cracks: { make: () => K.makeCrack(41), cull: 230, mat: decalMaterial },
  bubbles: { make: () => K.makeBubbles(43), cull: 190, mat: decalMaterial },
  wisps: { make: K.makeWisp, cull: 240 },
  'fox-sitting': { make: K.makeSittingFox, snow: false },
  heron: { make: K.makeHeron, snow: false },
  deer: { make: () => K.makeDeer(false), snow: false },
  'deer-grazing': { make: () => K.makeDeer(true), snow: false },
  fences: { make: K.makeFence, cull: 260 },
  signposts: { make: K.makeSignpost },
}

export function LakeSector() {
  const { layout, props, colliders, tracks } = useMemo(() => {
    const built = buildLayout()
    const props: Record<string, Prop> = {}
    for (const name of Object.keys(built.items)) if (FAMILIES[name]) props[name] = FAMILIES[name].make()
    // the rail corridor, taken out of the finished layout (lake/corridor.ts)
    const clear = clearCorridor(built.items, props, [...built.colliders, ...icefallColliders()])
    const layout = { ...built, items: clear.items }
    return { layout, props, colliders: clear.colliders, tracks: trackGeometry(clearTracks(built.tracks)) }
  }, [])
  return (
    <group name="lake">
      <Ice />
      <Glacier />
      {Object.entries(layout.items).map(([name, items]) => {
        const f = FAMILIES[name]
        if (!f || !props[name]) return null
        return <Props key={name} name={name} prop={props[name]} items={items} cull={f.cull} cell={200} castShadow={f.shadow} snow={f.snow ?? true} material={f.mat?.()} />
      })}
      <mesh name="snow-tracks" geometry={tracks} material={trackMaterial()} receiveShadow />
      <Landmarks marks={layout.marks} />
      {/* lettering on sign boards stands up off the ground by design: 'air' keeps it out of the ground check */}
      <group name="air-labels">
        {layout.labels.map((l, i) => (
          <Text key={i} font={l.size > 0.3 ? FONT_DISPLAY : FONT_BODY} fontSize={l.size} color={l.color} position={l.pos} rotation={[0, l.ry, 0]} anchorX="center" anchorY="middle" outlineWidth={l.size > 0.3 ? 0.018 : 0} outlineColor="#1d3a48">
            {l.text}
          </Text>
        ))}
      </group>
      <Critters smoke={layout.smoke} />
      <StaticColliders shapes={colliders} />
    </group>
  )
}
