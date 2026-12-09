/**
 * Sector 3 (3 o'clock): "Alpine Ski Slopes". A ski mountain rising behind the lodge: groomed corduroy runs
 * between fir glades, the Pine Peak Express chairlift to the summit station, a T-bar, a gondola and a ridge
 * lift climbing into the hills, a ski jump, a snow park, a ski school, huts, avalanche fences, snow cannons,
 * nets, markers, critters. Everything is in world coordinates (the centre line is the world +X axis).
 *
 * Built from data modules under ./ski/: each hands back a bag of instances by prop key plus colliders, and
 * this component draws each prop key once for the whole wedge and puts every collider in one fixed body.
 */
import { useEffect, useMemo, useRef } from 'react'
import { Text } from '@react-three/drei'
import { BallCollider, CuboidCollider, CylinderCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { FONT_DISPLAY } from '../places/kit'
import { tagCollider } from '../../activity/colliders'
import { glowMaterial, InstancedProps, type Item, type Prop, PropInstances, PropMesh } from './scatter'
import { Animator } from './ski/anim'
import { SkiColliders, type SkiShape } from './ski/colliders'
import { itemColliders, rideColliders } from './ski/solid'
import { mergeBags } from './ski/bag'
import { bake } from './ski/bake'
import { P } from './ski/layout'
import { Groomed } from './ski/Groomed'
import { liftColliders, liftGlow, Lifts } from './ski/Lifts'
import { Nature, natureData } from './ski/nature'
import { hydrantProp, runsData, yardSaleProp } from './ski/runs'
import { distanceLines, judgesProp, jumpData, jumpProp } from './ski/jump'
import { bannerArchProp, blocksProp, fireBarrelProp, funBoxProp, handKickerProp, kickerProp, kinkRailProp, parkData, pipeWallProp, railProp, signBoardProp, sledProp, tubeProp } from './ski/park'
import { aidFlagProp, fondueProp, peakSignProp, placesData, stakeProp, summitCrossProp, summitHutProp, telescopeProp, thermometerProp, umbrellaProp, woodpileProp } from './ski/places'
import { Alive } from './ski/alive'
import { adBoardProp, extrasData, finishArchProp, firePitProp, fortProp, pumpHouseProp, snowballsProp, snowmobileProp } from './ski/extras'
import { depotProp, distBoardProp, fillData } from './ski/fill'
import { akjaProp, avalancheSignProp, benchProp, boardProp, buntingProp, cannonProp, coneProp, crossedSkisProp, gateProp, lampProp, mapBoardProp, markerProp, miniGateProp, mogulProp, netProp, picnicProp, signpostProp, skiRackProp, snowFenceProp, tobogganBoxProp, windsockProp } from './ski/props'
import { bermProp, featherFlagProp, pathsData, snowKitProp } from './ski/paths'
import { SkiTracks, Trails } from './ski/Trails'
import { aidHutProp, archProp, avalancheFenceProp, bleacherProp, groomerProp, hutProp, iglooProp, loungerProp, snowmanProp } from './ski/structures'

export const HOUR = 3

type Def = { prop: () => Prop; cull?: number; cell?: number; shadow?: boolean; name?: string }

/**
 * Every instanced prop type of the sector: key → how to draw it. Small props are cheap enough to draw in a
 * single call for the whole wedge; only the widespread, heavier fillers are culled by distance.
 */
const PROPS: Record<string, Def> = {
  // landmarks and buildings
  jump: { prop: jumpProp, shadow: true, name: 'ski-jump' },
  judges: { prop: judgesProp, shadow: true, name: 'judges-tower' },
  summithut: { prop: summitHutProp, shadow: true, name: 'summit-hut' },
  hut: { prop: hutProp, shadow: true, name: 'huts' },
  aidhut: { prop: aidHutProp, shadow: true, name: 'aid-hut' },
  arch: { prop: archProp, shadow: true, name: 'gateway' },
  groomer: { prop: groomerProp, shadow: true },
  pipewall: { prop: pipeWallProp, name: 'half-pipe' },
  kicker: { prop: kickerProp, name: 'kickers' },
  bannerarch: { prop: bannerArchProp, name: 'park-arch' },
  finisharch: { prop: finishArchProp, name: 'finish-arch' },
  pumphouse: { prop: pumpHouseProp, name: 'pump-house' },
  igloo: { prop: iglooProp },
  avafence: { prop: avalancheFenceProp, name: 'avalanche-fences' },
  thermometer: { prop: thermometerProp },
  peaksign: { prop: peakSignProp, name: 'peak-sign' },
  summitcross: { prop: summitCrossProp, name: 'summit-cross' },
  cannon: { prop: cannonProp, name: 'cannons' },
  bleacher: { prop: bleacherProp, name: 'bleachers' },
  // piste furniture, vignettes and clutter
  marker: { prop: markerProp, name: 'markers' },
  hydrant: { prop: hydrantProp, name: 'hydrants' },
  net: { prop: netProp, name: 'nets' },
  gate: { prop: gateProp, name: 'gates' },
  mogul: { prop: mogulProp, name: 'moguls' },
  yardsale: { prop: yardSaleProp },
  signpost: { prop: signpostProp, name: 'signposts' },
  bunting: { prop: buntingProp },
  adboard: { prop: adBoardProp, name: 'ad-boards' },
  rail: { prop: railProp, name: 'rails' },
  funbox: { prop: funBoxProp },
  kinkrail: { prop: kinkRailProp },
  snowfence: { prop: snowFenceProp, name: 'snow-fences' },
  board: { prop: boardProp, name: 'boards' },
  firebarrel: { prop: fireBarrelProp },
  firepit: { prop: firePitProp },
  bench: { prop: benchProp, name: 'benches' },
  minigate: { prop: miniGateProp, name: 'mini-gates' },
  cone: { prop: coneProp, name: 'cones' },
  snowman: { prop: snowmanProp, name: 'snowmen' },
  skirack: { prop: skiRackProp, name: 'ski-racks' },
  sled: { prop: sledProp, name: 'sleds' },
  tube: { prop: tubeProp },
  signboard: { prop: signBoardProp, name: 'school-sign' },
  blocks: { prop: blocksProp, name: 'snow-blocks' },
  handkicker: { prop: handKickerProp, name: 'hand-kicker' },
  fort: { prop: fortProp, name: 'snow-forts' },
  snowballs: { prop: snowballsProp },
  snowmobile: { prop: snowmobileProp, name: 'snowmobiles' },
  lamp: { prop: lampProp, name: 'lamps' },
  mapboard: { prop: mapBoardProp, name: 'map-boards' },
  picnic: { prop: picnicProp, name: 'picnic' },
  aidflag: { prop: aidFlagProp, name: 'aid-flag' },
  akja: { prop: akjaProp },
  toboggan: { prop: tobogganBoxProp, name: 'toboggan-boxes' },
  woodpile: { prop: woodpileProp, name: 'woodpiles' },
  fondue: { prop: fondueProp },
  lounger: { prop: loungerProp, name: 'loungers' },
  umbrella: { prop: umbrellaProp, name: 'umbrellas' },
  telescope: { prop: telescopeProp },
  windsock: { prop: windsockProp },
  avasign: { prop: avalancheSignProp, name: 'avalanche-signs' },
  stake: { prop: stakeProp, name: 'trail-stakes' },
  distboard: { prop: distBoardProp, name: 'distance-boards' },
  depot: { prop: depotProp, name: 'piste-depot' },
  berm: { prop: bermProp, name: 'berms' },
  featherflag: { prop: featherFlagProp, name: 'feather-flags' },
  crossedskis: { prop: crossedSkisProp, name: 'crossed-skis' },
  snowkit: { prop: snowKitProp, name: 'snowman-build' },
}

function DistanceLines() {
  const d = useMemo(distanceLines, [])
  const m = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }), [])
  return <InstancedProps name="distance-lines" geometry={d.geometry} material={m} items={d.items} />
}

function Carpet() {
  const c = parkData().carpet
  return <PropMesh name="magic-carpet" prop={c.prop} position={[c.x, c.y, c.z]} castShadow={false} />
}

/** The sector's painted signs (each sits on a board of its own colour, so no outline: one draw call each). */
function Signs() {
  const texts = useMemo(() => [...placesData().texts, ...parkData().texts], [])
  return (
    <group name="air-sign-texts">
      {texts.map((t, i) => (
        <Text key={i} font={FONT_DISPLAY} fontSize={t.size} color={t.color} position={[t.x + Math.sin(t.yaw) * 0.02, t.y, t.z + Math.cos(t.yaw) * 0.02]} rotation={[0, t.yaw, 0]} anchorX="center" anchorY="middle" maxWidth={t.maxWidth} textAlign="center" lineHeight={1.05}>
          {t.text}
        </Text>
      ))}
    </group>
  )
}

/**
 * Districts: clusters whose few-off props are baked into one mesh each (centre r, lat, radius, casts a
 * shadow). Anything of a non-culled prop type within a district's radius is baked there.
 */
const DISTRICTS: [string, number, number, number, boolean][] = [
  ['summit-hut', 553.2, -11.9, 14, true],
  ['summit-signs', 536.4, -15.5, 11, false],
  ['summit-north', 544.5, 19.5, 13, false],
  ['alm', 466, 66, 12, true],
  ['aid', 350, 76, 11, true],
  ['patrol', 359, 61, 6, false],
  ['finish', 386, -24.5, 14, true],
  ['pump', 392, 30, 6, true],
  ['forts', 197, -26, 10, false],
  ['igloo', 176, -21, 6, true],
  ['school-hut', 264, -56, 8, true],
  ['hangout', 200, 50, 7, false],
  ['bleachers', 356, -51, 9, true],
  ['snowmen', 276, 22, 5, false],
]
/**
 * Colliders the sector may hold, rideable ones included (sector caps are 1,100; the ski sector was planned at about
 * 800, and the crags' fitted balls take it to about 884 with every fir trunk kept).
 */
const COLLIDER_BUDGET = 890
/** Prop types that stay instanced everywhere (fields of many identical things). */
const NEVER_BAKE = new Set(['mogul', 'marker', 'hydrant', 'berm'])

function useSectorData() {
  return useMemo(() => {
    const paths = pathsData()
    const layers = [runsData(), jumpData(), parkData(), placesData(), extrasData(), paths]
    const fill = fillData()
    const bag = mergeBags(layers.map((l) => l.bag))
    const nature = natureData()
    const colliders = [...nature.colliders, ...liftColliders(), ...layers.flatMap((l) => l.colliders), ...fill.colliders, ...itemColliders([bag, fill.bag])]
    // the park rails and the hand kicker, in a body of their own tagged 'rideable'
    const rails = rideColliders([bag, fill.bag])
    // fir trunks fill what is left of the collider budget, most-walked ground first
    colliders.push(...nature.firColliders.slice(0, Math.max(0, COLLIDER_BUDGET - colliders.length - rails.length)))
    // ski tracks are drawn by their own draped mesh, never as props
    const tracks = [...(bag.get('tracks') ?? []), ...(fill.bag.get('tracks') ?? [])]
    const centres = DISTRICTS.map(([name, r, lat, rad, shadow]) => ({ name, rad, shadow, ...P(r, lat), entries: [] as { prop: Prop; item: Item }[] }))
    const rest = new Map<string, Item[]>()
    for (const [key, items] of bag) {
      const d = PROPS[key]
      if (!d) continue
      const keep: Item[] = []
      for (const it of items) {
        let best: (typeof centres)[number] | null = null, bd = 1e9
        if (!d.cull && !NEVER_BAKE.has(key))
          for (const c of centres) {
            const dd = Math.hypot(it.x - c.x, it.z - c.z)
            if (dd < c.rad && dd < bd) (best = c), (bd = dd)
          }
        if (best) best.entries.push({ prop: d.prop(), item: it })
        else keep.push(it)
      }
      if (keep.length) rest.set(key, keep)
    }
    // the fill scenes are never baked: each item stays a placement of its own
    for (const [key, items] of fill.bag) {
      if (!PROPS[key]) continue
      rest.set(key, [...(rest.get(key) ?? []), ...items])
    }
    const districts = centres
      .filter((c) => c.entries.length)
      .map((c) => {
        const prop = bake(c.entries, c.x, c.y, c.z)
        return { name: c.name, shadow: c.shadow, x: c.x, y: c.y, z: c.z, glow: prop.glow, solid: { solid: prop.solid, glow: null } as Prop, items: [{ x: c.x, y: c.y, z: c.z }] as Item[] }
      })
    // every glowing part in the sector (lit windows, lanterns, beacons, fire) goes into ONE unlit mesh;
    // the instanced props and districts keep only their solid parts
    const glow: { prop: Prop; item: Item }[] = []
    const solid = new Map<string, Prop>()
    for (const [key, items] of rest) {
      const p = PROPS[key].prop()
      solid.set(key, { solid: p.solid, glow: null })
      if (p.glow) for (const it of items) glow.push({ prop: { solid: null, glow: p.glow }, item: it })
    }
    for (const d of districts) if (d.glow) glow.push({ prop: { solid: null, glow: d.glow }, item: d.items[0] })
    const lg = liftGlow()
    if (lg) glow.push(lg)
    const glowGeo = bake(glow, 0, 0, 0).glow
    return { rest, solid, districts, colliders, rails, glowGeo, trails: paths.trails, tracks }
  }, [])
}

/**
 * The park's rideable shapes (rails, the hand kicker) in a fixed body of their own, every collider tagged
 * 'rideable' (activity/colliders.ts) as StaticColliders tags its own; unlike it, this takes tilted boxes too.
 */
function RideColliders({ shapes }: { shapes: SkiShape[] }) {
  const body = useRef<RapierRigidBody>(null)
  useEffect(() => {
    const b = body.current
    if (!b) return
    const handles: number[] = []
    for (let i = 0; i < b.numColliders(); i++) handles.push(b.collider(i).handle)
    for (const h of handles) tagCollider(h, 'rideable')
    return () => {
      for (const h of handles) tagCollider(h, '')
    }
  }, [shapes])
  return (
    <RigidBody ref={body} type="fixed" colliders={false}>
      {shapes.map((s, i) =>
        s.kind === 'tbox' ? (
          <CuboidCollider key={i} args={[s.hx, s.hy, s.hz]} position={[s.x, s.y, s.z]} quaternion={s.q} />
        ) : s.kind === 'box' ? (
          <CuboidCollider key={i} args={[s.hx, s.hy, s.hz]} position={[s.x, s.y, s.z]} rotation={[0, s.ry ?? 0, 0]} />
        ) : s.kind === 'cyl' ? (
          <CylinderCollider key={i} args={[s.hh, s.r]} position={[s.x, s.y, s.z]} />
        ) : (
          <BallCollider key={i} args={[s.r]} position={[s.x, s.y, s.z]} />
        ),
      )}
    </RigidBody>
  )
}

export function SkiSector() {
  const data = useSectorData()
  return (
    <Animator>
      <group name="ski">
        <Groomed />
        <Trails trails={data.trails} />
        <SkiTracks tracks={data.tracks} />
        <Nature />
        <Lifts />
        {data.districts.map((d) => (
          <PropInstances key={d.name} name={`district-${d.name}`} prop={d.solid} items={d.items} castShadow={d.shadow} />
        ))}
        {Object.entries(PROPS).map(([key, d]) => {
          const items = data.rest.get(key)
          const prop = data.solid.get(key)
          if (!items?.length || !prop?.solid) return null
          return <PropInstances key={key} name={d.name ?? key} prop={prop} items={items} castShadow={d.shadow} cull={d.cull} cell={d.cell} />
        })}
        {data.glowGeo && <mesh name="sector~glow" geometry={data.glowGeo} material={glowMaterial()} />}
        <DistanceLines />
        <Carpet />
        <Signs />
        <Alive />
        <SkiColliders shapes={data.colliders} />
        <RideColliders shapes={data.rails} />
      </group>
    </Animator>
  )
}
