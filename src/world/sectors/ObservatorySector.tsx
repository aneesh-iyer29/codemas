/**
 * The observatory sector (9 o'clock): the Starfall Highlands, everything in the wedge around the POI, in world
 * coordinates. The plan lives in observatory/layout.ts, the prop families in observatory/props.ts and the
 * landmarks in observatory/landmarks.ts; this file draws it all (each family one instanced draw), lays the
 * trodden spoke path and the trails (one decal, observatory/paths.ts) and the frozen pools, and runs the one
 * animation loop: the big dish turning, the armillary's rings, the anemometer and vane, the campfire, the fallen
 * star's pulse, the star-motes over the crater, and the creatures (hares, owls, grouse, sheep, ravens), each
 * group only while the camera is within 250 m of it.
 */
import { type RefObject, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { FONT_BODY, FONT_DISPLAY } from '../fonts'
import { groundHeight } from '../shape'
import { CRATER, METEOR, POOLS } from './biomes/observatory'
import { buildProp, glowMaterial, groundDisc, InstancedProps, type Item, type Prop, PropInstances, PropMesh, propMaterial, propMaterialBare, type Shape, StaticColliders } from './scatter'
import { OCTA, withVC } from './observatory/geo'
import * as LM from './observatory/landmarks'
import { buildLayout, CHAIR, FOLD, NOTEBOOK, STAR_MAP, TRAILS, YARD_TRACK } from './observatory/layout'
import { pathGeometry } from './observatory/paths'
import { PROPS } from './observatory/props'
import { foldFurniture, treadGeometry } from './observatory/vignettes'

export const HOUR = 9

// ---- materials of our own ------------------------------------------------------------------------------------
let mats: ReturnType<typeof makeMats> | null = null
function makeMats() {
  return {
    /** the fallen star's crystals and the motes: unlit HDR, pulsed each frame */
    pulse: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    brass: (() => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.32 })
      return m
    })(),
    // the trodden ways: vertex colour with alpha (soft edges), drawn over the ground without writing depth
    path: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    ice: new THREE.MeshStandardMaterial({ color: '#b6c9ea', roughness: 0.16, metalness: 0.12 }),
    pool: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  }
}
const M = () => (mats ??= makeMats())

// ---- everything built once ---------------------------------------------------------------------------------
type Built = ReturnType<typeof make>
let built: Built | null = null
function make() {
  const L = buildLayout()
  const P = PROPS()
  const colliders: Shape[] = [...L.colliders]

  // landmarks
  const gate = LM.gate()
  const arm = LM.armillary()
  const dishes = LM.dishArray()
  const circle = LM.stoneCircle()
  const tower = LM.towerRuin()
  const weather = LM.weatherStation()
  const lens = LM.giantLens()
  const star = LM.fallenStar()
  const camp = LM.camp()
  const meteor = LM.meteorite()
  // small vignettes beside the bigger places
  const tw = tower.f
  const [btx, btz] = tw.xz(-7.5, 3.5)
  const [smx, smz] = STAR_MAP
  const map = LM.starMapRock(smx, smz, 0.4)
  // the lone chair faces out over the edge of the world, away from the tree
  const [chx, chz] = CHAIR
  const [nbx, nbz] = NOTEBOOK
  const vignettes = buildProp([
    ...LM.brokenTelescope(btx, btz, tw.yaw + 0.9),
    ...map.parts,
    ...map.glow,
    ...LM.loneChair(chx, chz, Math.atan2(chx, chz)),
    ...LM.notebookBench(nbx, nbz, arm.f.yaw + Math.PI),
    ...foldFurniture(FOLD.xz[0], FOLD.xz[1], 0.4),
  ])

  const landmarks: { name: string; prop: Prop; shadow: boolean }[] = [
    { name: 'gate', prop: buildProp(gate.parts), shadow: true },
    { name: 'armillary-plinth', prop: buildProp([...arm.plinth]), shadow: true },
    { name: 'dish-array', prop: buildProp([...dishes.parts, ...dishes.glow]), shadow: true },
    { name: 'stone-circle', prop: withVC(buildProp([...circle.parts, ...circle.glow]), circle.vc), shadow: true },
    { name: 'tower-ruin', prop: buildProp([...tower.parts, ...tower.glow]), shadow: true },
    { name: 'weather-station', prop: buildProp([...weather.parts, ...weather.glow]), shadow: true },
    { name: 'giant-lens', prop: buildProp([...lens.parts, ...lens.glow]), shadow: true },
    { name: 'camp', prop: buildProp([...camp.parts, ...camp.glow]), shadow: true },
    { name: 'meteorite', prop: buildProp(meteor.parts), shadow: false },
    { name: 'vignettes', prop: vignettes, shadow: false },
    { name: 'dish-yard', prop: buildProp(L.yard.parts), shadow: true },
  ]
  const armBrass = buildProp(arm.brass)
  const armInner = buildProp([...arm.inner, ...arm.sun])
  const dishHead = buildProp(LM.dishHeadParts(dishes.heads[0].R))
  const anemo = buildProp(LM.anemometerParts())
  const vane = buildProp(LM.vaneParts())
  const starSolid = buildProp(star.solid)
  const pulsing = buildProp([...star.glow, ...meteor.glow])
  const flames = buildProp([
    { geo: new THREE.ConeGeometry(1, 1, 6), color: '#ffc04a', glow: true, intensity: 3.2, pos: [0, 0.42, 0], scale: [0.16, 0.6, 0.16] },
    { geo: new THREE.ConeGeometry(1, 1, 6), color: '#ff7a2a', glow: true, intensity: 3.0, pos: [0.1, 0.32, 0.05], scale: [0.1, 0.42, 0.1], rot: [0, 0, 0.2] },
    { geo: new THREE.ConeGeometry(1, 1, 6), color: '#ff7a2a', glow: true, intensity: 3.0, pos: [-0.1, 0.3, -0.04], scale: [0.1, 0.38, 0.1], rot: [0, 0, -0.25] },
  ])

  // landmark colliders
  const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0) => colliders.push({ kind: 'box', x, y, z, hx, hy, hz, ry })
  const cyl = (x: number, y: number, z: number, r: number, hh: number) => colliders.push({ kind: 'cyl', x, y, z, r, hh })
  {
    const f = gate.frame
    for (const sx of [-4.4, 4.4]) {
      const [x, z] = f.xz(sx, 0)
      box(x, groundHeight(x, z) + 3, z, 0.75, 3, 0.55, f.yaw)
    }
  }
  cyl(arm.center[0], arm.f.base + 1.4, arm.center[1], 1.95, 1.4)
  for (const h of dishes.heads) {
    const ph = LM.DISH_PEDESTAL_H * (h.R / 9)
    // the column is an eight-sided taper whose flats stand 0.26 R out at its foot
    cyl(h.x, h.y - LM.dishAxisY(h.R) + ph / 2, h.z, 0.25 * h.R, ph / 2)
  }
  {
    const f = dishes.hut
    box(f.cx, f.base + 1.6, f.cz, 3.2, 1.75, 2.2, f.yaw)
    const [lx, lz] = dishes.lectern
    cyl(lx, groundHeight(lx, lz) + 0.6, lz, 0.35, 0.6)
  }
  // the stone circle: every megalith (the leaning ones where they lean), the fallen one, altar, sun-stone, tent,
  // bench and lectern
  colliders.push(...circle.col)
  {
    const f = tower.f
    for (let i = 1; i < tower.N; i++) {
      const a = (i / tower.N) * Math.PI * 2
      // the door's two jambs stop 0.2 m short of it, so the doorway has room for the player's shoulders
      const trim = i === 1 ? 0.2 : i === tower.N - 1 ? -0.2 : 0
      const [x, z] = f.xz(Math.sin(a) * tower.RAD + (Math.cos(a) * trim) / 2, Math.cos(a) * tower.RAD - (Math.sin(a) * trim) / 2)
      const h = tower.tops[i] * 0.78
      box(x, f.base + h / 2, z, (tower.chord - Math.abs(trim)) / 2, h / 2, 0.5, f.yaw + a)
    }
    const [nx, nz] = f.xz(0, 0)
    cyl(nx, f.base + 2.2, nz, 0.4, 2.2)
    const [sx, sz] = tower.sundial
    cyl(sx, groundHeight(sx, sz) + 0.65, sz, 0.5, 0.65)
    for (let k = 0; k < 8; k++) {
      const a = 0.6 + k * 0.52
      const [x, z] = f.xz(Math.sin(a) * 1.9, Math.cos(a) * 1.9)
      box(x, f.base + 0.25 + k * 0.42, z, 1.7, 0.11, 0.42, f.yaw + a + Math.PI / 2)
    }
  }
  {
    const f = weather.f
    cyl(weather.anemo[0], f.base + 3.3, weather.anemo[2], 0.45, 3.3)
    const S = 3.4
    for (const [ax, az, bx, bz] of [[-S, -S, S, -S], [S, -S, S, S], [-S, S, -S, -S], [-S, S, -1.0, S], [1.0, S, S, S]] as [number, number, number, number][]) {
      const [x0, z0] = f.xz(ax, az), [x1, z1] = f.xz(bx, bz)
      const len = Math.hypot(x1 - x0, z1 - z0)
      box((x0 + x1) / 2, groundHeight((x0 + x1) / 2, (z0 + z1) / 2) + 0.5, (z0 + z1) / 2, len / 2, 0.5, 0.06, Math.atan2(-(z1 - z0), x1 - x0))
    }
  }
  {
    const [x, z] = lens.f.xz(0, 0)
    cyl(x, lens.f.base + 2, z, 1.7, 2)
  }
  cyl(CRATER.x, star.y + 3.5, CRATER.z, 1.4, 3.5)
  colliders.push({ kind: 'ball', x: CRATER.x, y: star.y + 0.2, z: CRATER.z, r: 3.2 })
  {
    const f = camp.f
    for (const [lx, lz] of [[-3.6, -1.8], [3.2, -2.6]] as [number, number][]) {
      const [x, z] = f.xz(lx, lz)
      cyl(x, f.gy(lx, lz) + 0.75, z, 1.25, 0.75)
    }
    for (const [lx, lz] of [[-1.9, 2.6], [1.8, 3.0], [-0.8, -2.8]] as [number, number][]) {
      const [x, z] = f.xz(lx, lz)
      cyl(x, f.gy(lx, lz) + 0.3, z, 0.7, 0.3)
    }
    const [tx, tz] = camp.telescope
    cyl(tx, groundHeight(tx, tz) + 0.75, tz, 0.42, 0.75)
  }
  {
    // the rope ring keeps people off the meteorite
    const ps = meteor.posts
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i], b = ps[(i + 1) % ps.length]
      const len = Math.hypot(b[0] - a[0], b[2] - a[2])
      box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.5, (a[2] + b[2]) / 2, len / 2 + 0.05, 0.5, 0.08, Math.atan2(-(b[2] - a[2]), b[0] - a[0]))
    }
  }
  box(btx, groundHeight(btx, btz) + 0.3, btz, 1.6, 0.3, 0.35, tw.yaw + 0.9)
  box(smx, groundHeight(smx, smz) + 0.35, smz, 2.2, 0.35, 1.5, 0.4)
  cyl(chx, groundHeight(chx, chz) + 0.6, chz, 0.45, 0.6)
  box(nbx, groundHeight(nbx, nbz) + 0.45, nbz, 1.0, 0.45, 0.35, arm.f.yaw + Math.PI)

  // ---- ground decals: the spoke path and trails, frozen pools, the glow under the fallen star ---------------
  const pathGeo = pathGeometry(TRAILS, [LM.CIRCLE_WALK])
  const trackGeo = treadGeometry(YARD_TRACK)
  const iceGeo = mergeGeometries(
    POOLS.map((p, i) => {
      const g = groundDisc(p.x, p.z, p.rad, { seg: 30, rings: 3, wobble: 0.22, seed: i * 3 + 1, flatY: groundHeight(p.x, p.z) + 0.24, lift: 0 })
      g.deleteAttribute('uv')
      return g
    }),
    false,
  )!
  const glowDisc = (cx: number, cz: number, radius: number, color: THREE.Color, rings: number) => {
    const g = groundDisc(cx, cz, radius, { seg: 28, rings, lift: 0.12 })
    const pos = g.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const d = Math.hypot(pos.getX(i) - cx, pos.getZ(i) - cz) / radius
      const k = Math.max(0, 1 - d) ** 1.6
      col.set([color.r * k, color.g * k, color.b * k], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return g
  }
  const glowPoolGeo = mergeGeometries([glowDisc(CRATER.x, CRATER.z, 17, new THREE.Color(0.22, 0.42, 0.62), 7), glowDisc(METEOR.x, METEOR.z, 4.2, new THREE.Color(0.25, 0.35, 0.6), 4)], false)!

  // ---- critters --------------------------------------------------------------------------------------------
  // owls perch on the highest point of a tor
  const topOf = (g: THREE.BufferGeometry) => {
    const p = g.attributes.position as THREE.BufferAttribute
    let best = 0
    for (let i = 1; i < p.count; i++) if (p.getY(i) > p.getY(best)) best = i
    return new THREE.Vector3(p.getX(best), p.getY(best), p.getZ(best))
  }
  const tops = P.tors.map((t) => topOf(t.solid!))
  const owls = L.owlTors.map((t) => {
    const v = tops[t.kind].clone().multiplyScalar(t.s).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.ry)
    return { x: t.x + v.x, y: t.y + v.y - 0.06, z: t.z + v.z, ry: t.ry + 1.3 }
  })
  const hares = L.hareHomes.map((h, i) => ({ x: h.x, z: h.z, rad: 3.5 + (i % 3) * 1.6, rate: 0.32 + (i % 4) * 0.07, phase: i * 1.7, dir: i % 2 ? 1 : -1 }))
  const birds = [
    { cx: L.tors[2].x, cz: L.tors[2].z, h: L.tors[2].y + 26, rad: 22, w: 0.22 },
    { cx: L.tors[9].x, cz: L.tors[9].z, h: L.tors[9].y + 32, rad: 30, w: -0.17 },
  ]
  const R = (s: number) => {
    const v = Math.sin(s * 12.9898) * 43758.5453
    return v - Math.floor(v)
  }
  const motes = Array.from({ length: 46 }, (_, i) => ({ a: R(i + 1) * Math.PI * 2, d: 2 + R(i + 7) * 20, ph: R(i + 13), sp: 0.03 + R(i + 19) * 0.04, s: 0.08 + R(i + 23) * 0.1 }))
  // a bounding sphere round everywhere each creature group can get to (for culling, and for the 250 m gate)
  const around = (ps: { x: number; y: number; z: number }[], pad: number) => {
    const c = new THREE.Vector3()
    for (const p of ps) c.add(new THREE.Vector3(p.x, p.y, p.z))
    c.divideScalar(Math.max(1, ps.length))
    let r = 0
    for (const p of ps) r = Math.max(r, c.distanceTo(new THREE.Vector3(p.x, p.y, p.z)))
    return new THREE.Sphere(c, r + pad)
  }
  const spheres = {
    hares: around(hares.map((h) => ({ x: h.x, y: groundHeight(h.x, h.z), z: h.z })), 8),
    owls: around(owls, 1.5),
    grouse: around(L.grouse, 1.5),
    sheep: around(L.sheep, 2),
    birds: around(birds.map((b) => ({ x: b.cx, y: b.h, z: b.cz })), 34),
    motes: new THREE.Sphere(new THREE.Vector3(CRATER.x, star.y + 11, CRATER.z), 26),
  }

  const torItems: Item[][] = [0, 1, 2].map((k) => [...L.tors, ...L.crags].filter((t) => t.kind === k))
  return { L, P, torItems, colliders, gate, arm, dishes, weather, camp, meteor, landmarks, armBrass, armInner, dishHead, anemo, vane, starSolid, pulsing, flames, pathGeo, trackGeo, iceGeo, glowPoolGeo, owls, hares, birds, motes, spheres, starY: star.y }
}
const get = () => (built ??= make())
/** The sector's built plan, props and colliders (also read by offline layout checks). */
export const sectorBuild = get

// ---- the sector ------------------------------------------------------------------------------------------------
export function ObservatorySector() {
  const B = useMemo(get, [])
  const m = M()
  const { L, P } = B
  return (
    <group>
      {/* granite */}
      {P.tors.map((prop, k) => (
        <PropInstances key={k} name={`tors-${k}`} prop={prop} items={B.torItems[k]} castShadow />
      ))}
      <PropInstances name="boulders-big" prop={P.boulders[0]} items={L.bigBoulders} castShadow />
      <PropInstances name="boulders" prop={P.boulders[2]} items={L.boulders} />
      <PropInstances name="cairns" prop={P.cairn} items={L.cairns} />
      <PropInstances name="cairns-tall" prop={P.cairnTall} items={L.cairnsTall} />
      <PropInstances name="walls" prop={P.wall} items={L.walls} />
      <PropInstances name="snow-fences" prop={P.snowFence} items={L.fences} />

      {/* plants */}
      <PropInstances name="heather" prop={P.heather[0]} items={L.heather[0]} snow={false} cull={190} cell={200} />
      <PropInstances name="heather-wide" prop={P.heather[1]} items={L.heather[1]} snow={false} cull={190} cell={200} />
      <PropInstances name="junipers" prop={P.junipers[0]} items={L.junipers[0]} castShadow />
      <PropInstances name="junipers-low" prop={P.junipers[1]} items={L.junipers[1]} />
      <PropInstances name="rowans" prop={P.rowan} items={L.rowans} castShadow />
      <PropInstances name="moor-grass" prop={P.moorGrass[0]} items={L.grass[0]} snow={false} cull={170} cell={200} />
      <PropInstances name="moor-grass-b" prop={P.moorGrass[1]} items={L.grass[1]} snow={false} cull={170} cell={200} />
      <PropInstances name="bracken" prop={P.bracken} items={L.bracken} snow={false} cull={190} cell={200} />
      <PropInstances name="snags" prop={P.snag} items={L.snags} />
      <PropInstances name="standing-stones" prop={P.standingStone} items={L.stones} />
      <PropInstances name="dune-grass" prop={P.duneGrass} items={L.dune} snow={false} />
      <PropInstances name="cotton-grass" prop={P.cottonGrass} items={L.cotton} snow={false} />

      {/* crystals (the crater ones pulse with the fallen star) */}
      {P.crystals.map((prop, k) => (
        <group key={k}>
          <InstancedProps name={`crystals-${k}`} geometry={prop.solid!} material={propMaterial()} items={L.crystals[k]} />
          <InstancedProps name={`crystals-${k}~glow`} geometry={prop.glow!} material={m.pulse} items={L.crystals[k]} receiveShadow={false} />
        </group>
      ))}
      <PropInstances name="sugar-crystals" prop={P.sugar} items={L.sugar} />

      {/* sky instruments and furniture */}
      <PropInstances name="lamps" prop={P.lamp} items={L.lamps} />
      <PropInstances name="signposts" prop={P.signpost} items={L.signposts} />
      <PropInstances name="benches" prop={P.bench} items={L.benches} />
      <PropInstances name="lecterns" prop={P.lectern} items={L.lecterns} />
      <PropInstances name="sundials" prop={P.sundial} items={L.sundials} />
      <PropInstances name="telescopes" prop={P.telescope} items={L.telescopes} />
      <PropInstances name="dome-huts" prop={P.domeHut} items={L.domeHuts} castShadow />

      {/* landmarks */}
      {B.landmarks.map((l) => (
        <group key={l.name}>
          {l.prop.solid && <mesh name={l.name} geometry={l.prop.solid} material={propMaterial()} castShadow={l.shadow} receiveShadow />}
          {l.prop.glow && <mesh name={`${l.name}~glow`} geometry={l.prop.glow} material={glowMaterial()} />}
        </group>
      ))}
      <mesh name="armillary-brass" geometry={B.armBrass.solid!} material={m.brass} castShadow />
      <mesh name="fallen-star" geometry={B.starSolid.solid!} material={propMaterial()} castShadow receiveShadow />
      <mesh name="fallen-star~glow" geometry={B.pulsing.glow!} material={m.pulse} />

      {/* ground decals */}
      <mesh name="paths" geometry={B.pathGeo} material={m.path} receiveShadow />
      <mesh name="yard-tracks" geometry={B.trackGeo} material={propMaterialBare()} receiveShadow />
      <mesh name="frozen-pools" geometry={B.iceGeo} material={m.ice} receiveShadow />
      <mesh name="star-glow-pools~glow" geometry={B.glowPoolGeo} material={m.pool} renderOrder={2} />

      {/* signs */}
      <Text name="air-gate-sign" font={FONT_DISPLAY} fontSize={0.58} color="#f6e7c2" outlineWidth={0.035} outlineColor="#2a2440" position={B.gate.text.pos} rotation={[0, B.gate.text.rotY, 0]} anchorX="center" anchorY="middle" letterSpacing={0.06}>
        STARFALL HIGHLANDS
      </Text>
      <Text name="air-meteor-sign" font={FONT_BODY} fontSize={0.2} color="#b42a24" position={B.meteor.text.pos} rotation={[0, B.meteor.text.rotY, 0]} anchorX="center" anchorY="middle" letterSpacing={0.04}>
        DO NOT TOUCH
      </Text>

      <Life B={B} />
      <StaticColliders shapes={B.colliders} />
    </group>
  )
}

// ---- the one animation loop -------------------------------------------------------------------------------------
const _o = new THREE.Object3D()
/** creatures only move while the camera is this close to them */
const GATE = 250
type CritterRefs = Record<'hares' | 'heads' | 'headGlow' | 'grouse' | 'birds' | 'motes' | 'sheepHeads', RefObject<THREE.InstancedMesh | null>>

/** Is the camera (null: always) within the gate of a group's sphere? */
const near = (s: THREE.Sphere, cam: THREE.Vector3 | null) => !cam || cam.distanceTo(s.center) - s.radius < GATE

function critters(B: Built, r: CritterRefs, t: number, cam: THREE.Vector3 | null) {
  const hm = r.hares.current
  if (hm && near(B.spheres.hares, cam)) {
    for (let i = 0; i < B.hares.length; i++) {
      const h = B.hares[i]
      // (each hare on its own: they are spread over the whole moor)
      if (cam && (cam.x - h.x) ** 2 + (cam.z - h.z) ** 2 > (GATE + h.rad) ** 2) continue
      const u = t * h.rate + h.phase
      const cyc = Math.floor(u), f = u - cyc
      const move = Math.min(1, f / 0.45)
      const tau = cyc + move * move * (3 - 2 * move)
      const a = h.phase + h.dir * tau * 0.9
      const x = h.x + Math.cos(a) * h.rad, z = h.z + Math.sin(a) * h.rad
      const hop = f < 0.45 ? Math.abs(Math.sin(move * Math.PI * 3)) * 0.32 : 0
      _o.position.set(x, groundHeight(x, z) + hop - 0.02, z)
      _o.rotation.set(f < 0.45 ? -Math.cos(move * Math.PI * 6) * 0.15 : 0, Math.atan2(-Math.sin(a) * h.dir, Math.cos(a) * h.dir), 0)
      _o.scale.setScalar(1)
      _o.updateMatrix()
      hm.setMatrixAt(i, _o.matrix)
    }
    hm.instanceMatrix.needsUpdate = true
  }
  const hd = r.heads.current, hg = r.headGlow.current
  if (hd && near(B.spheres.owls, cam)) {
    for (let i = 0; i < B.owls.length; i++) {
      const o = B.owls[i]
      const s = Math.sin(t * 0.37 + i * 2.1)
      const yaw = o.ry + 1.7 * Math.sign(s) * Math.abs(s) ** 0.25
      _o.position.set(o.x, o.y + 0.66, o.z)
      _o.rotation.set(0, yaw, Math.sin(t * 0.9 + i) * 0.06)
      _o.scale.setScalar(1)
      _o.updateMatrix()
      hd.setMatrixAt(i, _o.matrix)
      hg?.setMatrixAt(i, _o.matrix)
    }
    hd.instanceMatrix.needsUpdate = true
    if (hg) hg.instanceMatrix.needsUpdate = true
  }
  const gm = r.grouse.current
  if (gm && near(B.spheres.grouse, cam)) {
    for (let i = 0; i < B.L.grouse.length; i++) {
      const g = B.L.grouse[i]
      const peck = Math.max(0, Math.sin(t * 2.1 + i * 1.3)) ** 6 * 0.55
      _o.position.set(g.x, g.y - 0.02, g.z)
      _o.rotation.set(peck, g.ry + Math.sin(t * 0.3 + i) * 0.6, 0)
      _o.scale.setScalar(g.s)
      _o.updateMatrix()
      gm.setMatrixAt(i, _o.matrix)
    }
    gm.instanceMatrix.needsUpdate = true
  }
  const sm = r.sheepHeads.current
  if (sm && near(B.spheres.sheep, cam)) {
    // heads down grazing most of the time, now and then one looks up, chewing
    for (let i = 0; i < B.L.sheep.length; i++) {
      const q = B.L.sheep[i]
      const c = Math.sin(t * 0.31 + i * 1.9)
      const pitch = (c > -0.35 ? 1.0 : 1.0 + (c + 0.35) * 1.9) + Math.sin(t * 5.5 + i) * 0.05
      const yaw = q.ry + Math.sin(t * 0.21 + i * 2.3) * 0.25
      _o.position.set(q.x + Math.sin(q.ry) * 0.5 * q.s, q.y + 0.78 * q.s, q.z + Math.cos(q.ry) * 0.5 * q.s)
      _o.rotation.set(pitch, yaw, 0, 'YXZ')
      _o.scale.setScalar(q.s)
      _o.updateMatrix()
      _o.rotation.order = 'XYZ'
      sm.setMatrixAt(i, _o.matrix)
    }
    sm.instanceMatrix.needsUpdate = true
  }
  const bm = r.birds.current
  if (bm && near(B.spheres.birds, cam)) {
    let n = 0
    for (let b = 0; b < B.birds.length; b++) {
      const f = B.birds[b]
      for (let j = 0; j < 3; j++) {
        const a = t * f.w + j * 2.094
        _o.position.set(f.cx + Math.cos(a) * f.rad, f.h + Math.sin(t * 0.4 + j) * 2.5, f.cz + Math.sin(a) * f.rad)
        _o.rotation.set(0, Math.atan2(-Math.sin(a) * Math.sign(f.w), Math.cos(a) * Math.sign(f.w)), -0.35 * Math.sign(f.w))
        _o.scale.setScalar(1.6)
        _o.updateMatrix()
        bm.setMatrixAt(n++, _o.matrix)
      }
    }
    bm.instanceMatrix.needsUpdate = true
  }
  const mm = r.motes.current
  if (mm && near(B.spheres.motes, cam)) {
    for (let i = 0; i < B.motes.length; i++) {
      const p = B.motes[i]
      const v = (t * p.sp + p.ph) % 1
      const a = p.a + t * 0.07
      _o.position.set(CRATER.x + Math.cos(a) * p.d, B.starY + 1 + v * 20, CRATER.z + Math.sin(a) * p.d)
      _o.rotation.set(t * 0.7 + i, t * 0.5, 0)
      _o.scale.setScalar(p.s * Math.sin(Math.PI * v) * (0.8 + 0.2 * Math.sin(t * 5 + i)))
      _o.updateMatrix()
      mm.setMatrixAt(i, _o.matrix)
    }
    mm.instanceMatrix.needsUpdate = true
  }
}

function Life({ B }: { B: Built }) {
  const m = M()
  const P = B.P
  const dish = useRef<THREE.Group>(null)
  const arm = useRef<THREE.Group>(null)
  const anemo = useRef<THREE.Group>(null)
  const vane = useRef<THREE.Group>(null)
  const flames = useRef<THREE.Group>(null)
  const refs: CritterRefs = {
    hares: useRef<THREE.InstancedMesh>(null),
    heads: useRef<THREE.InstancedMesh>(null),
    headGlow: useRef<THREE.InstancedMesh>(null),
    grouse: useRef<THREE.InstancedMesh>(null),
    birds: useRef<THREE.InstancedMesh>(null),
    motes: useRef<THREE.InstancedMesh>(null),
    sheepHeads: useRef<THREE.InstancedMesh>(null),
  }
  const head0 = B.dishes.heads[0]
  const owlBodies = useMemo<Item[]>(() => B.owls.map((o) => ({ x: o.x, y: o.y, z: o.z, ry: o.ry })), [B])
  const moteGeo = useMemo(() => {
    const g = OCTA.clone()
    const n = g.attributes.position.count
    const c = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.set([0.9 * 2.6, 1.6 * 2.6, 2.0 * 2.6], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    return g
  }, [])
  const birdCount = B.birds.length * 3

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    if (dish.current) dish.current.rotation.y = head0.yaw + Math.sin(t * 0.05) * 1.1
    if (arm.current) arm.current.rotation.y = t * 0.12
    if (anemo.current) anemo.current.rotation.y = -t * 5.2
    if (vane.current) vane.current.rotation.y = 0.6 + Math.sin(t * 0.6) * 0.25 + Math.sin(t * 1.7) * 0.08
    if (flames.current) {
      flames.current.scale.set(1 + Math.sin(t * 9.1) * 0.06, 1 + Math.sin(t * 13.3) * 0.16 + Math.sin(t * 7.7) * 0.1, 1 + Math.cos(t * 8.3) * 0.06)
    }
    const k = 0.84 + 0.2 * Math.sin(t * 1.25) + 0.05 * Math.sin(t * 3.9)
    m.pulse.color.setRGB(k, k, k)
    critters(B, refs, t, camera.position)
  })
  // cull each creature group against a sphere round everywhere it can get to, and place every creature once at
  // mount (so none waits at the origin for the camera to come near)
  useLayoutEffect(() => {
    const cull: [keyof CritterRefs, THREE.Sphere][] = [
      ['hares', B.spheres.hares],
      ['heads', B.spheres.owls],
      ['headGlow', B.spheres.owls],
      ['grouse', B.spheres.grouse],
      ['birds', B.spheres.birds],
      ['motes', B.spheres.motes],
      ['sheepHeads', B.spheres.sheep],
    ]
    for (const [k, sphere] of cull) {
      const mesh = refs[k].current
      if (mesh) mesh.boundingSphere = sphere
    }
    critters(B, refs, 0, null)
    // (refs are stable for the component's life; B is built once)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <group>
      <group name="air-dish-head" ref={dish} position={[head0.x, head0.y, head0.z]} rotation={[0, head0.yaw, 0]}>
        <PropMesh prop={B.dishHead} castShadow />
      </group>
      <group name="air-armillary" position={[B.arm.center[0], B.arm.centerY, B.arm.center[1]]} rotation={[0, B.arm.f.yaw, 0]}>
        <group rotation={[-(Math.PI / 2 - LM.ARMILLARY_POLAR), 0, 0]}>
          <group ref={arm}>
            <mesh geometry={B.armInner.solid!} material={m.brass} castShadow />
            <mesh geometry={B.armInner.glow!} material={m.pulse} />
          </group>
        </group>
      </group>
      <group name="air-anemometer" ref={anemo} position={B.weather.anemo}>
        <PropMesh prop={B.anemo} castShadow={false} />
      </group>
      <group name="air-vane" ref={vane} position={B.weather.vane}>
        <PropMesh prop={B.vane} castShadow={false} />
      </group>
      <group name="campfire-flames" ref={flames} position={B.camp.flames}>
        <mesh geometry={B.flames.glow!} material={m.pulse} />
      </group>
      <instancedMesh name="hares" ref={refs.hares} args={[P.hare.solid!, propMaterial(), B.hares.length]} />
      <PropInstances name="air-owls" prop={P.owlBody} items={owlBodies} />
      <instancedMesh name="air-owl-heads" ref={refs.heads} args={[P.owlHead.solid!, propMaterial(), B.owls.length]} />
      <instancedMesh name="air-owl-heads~glow" ref={refs.headGlow} args={[P.owlHead.glow!, m.pulse, B.owls.length]} />
      <instancedMesh name="grouse" ref={refs.grouse} args={[P.grouse.solid!, propMaterial(), B.L.grouse.length]} />
      <instancedMesh name="air-birds" ref={refs.birds} args={[P.bird.solid!, propMaterial(), birdCount]} />
      <instancedMesh name="air-motes" ref={refs.motes} args={[moteGeo, m.pulse, B.motes.length]} />
      <PropInstances name="sheep" prop={P.sheepBody} items={B.L.sheep} />
      <instancedMesh name="air-sheep-heads" ref={refs.sheepHeads} args={[P.sheepHead.solid!, propMaterial(), B.L.sheep.length]} />
    </group>
  )
}
