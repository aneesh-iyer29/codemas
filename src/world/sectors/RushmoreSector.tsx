/**
 * The Rushmore sector (12 o'clock): the Granite Badlands. Warm granite and ochre under the snow, sage and golden
 * grass, orange-barked ponderosa pines; a dry wash with a frozen trickle, forded by the path on a plank bridge and
 * spanned by a natural arch; a working quarry with a swinging derrick; the sculptors' camp below the monument; a
 * mine in the foot of a butte; the Needles (granite spires, an eagle's nest on the tallest); a ramp to the top of
 * the View Butte; and a fire lookout on the ridge behind, among granite fins and domes. Bighorn sheep, a pack mule,
 * prairie dogs, ravens on the snags and circling eagles.
 *
 * Placement lives in rushmore/layout.ts, prop families in rushmore/props.ts, one-off builds in landmarks.ts.
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { groundHeight } from '../shape'
import { FONT_DISPLAY } from '../places/kit'
import { glowMaterial, type Item, type Prop, PropInstances, propMaterial, propMaterialBare, type Shape, StaticColliders } from './scatter'
import type { Built } from './rushmore/asm'
import * as P from './rushmore/props'
import * as LM from './rushmore/landmarks'
import { buildDecals, buildPonds, buildRails, CLIFF_ANCHOR, L, type Placed, SITES, toWorld, worldCols } from './rushmore/layout'

export const HOUR = 12

type V3 = [number, number, number]
type Land = { name: string; b: Built; cols: LM.LShape[]; at: Placed; shadow: boolean }
const land = (name: string, r: { built: Built; cols?: LM.LShape[] }, at: Placed, shadow: boolean): Land => ({ name, b: r.built, cols: r.cols ?? [], at, shadow })

/** One geometry (world space) from many landmark parts, each placed by its landmark's frame. */
function mergeWorld(parts: { g: THREE.BufferGeometry; at: Placed }[]) {
  if (!parts.length) return null
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const list = parts.map(({ g, at }) => {
    const c = g.clone()
    c.applyMatrix4(m.compose(new THREE.Vector3(at.x, at.y, at.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), at.yaw), new THREE.Vector3(1, 1, 1)))
    return c
  })
  const g = mergeGeometries(list, false)
  g.computeBoundingSphere()
  return g
}

/** A cliff-face prop re-anchored so its origin is CLIFF_ANCHOR of the way up (see layout). */
function anchored(b: Built): Prop {
  const s = b.prop.solid!.clone().translate(0, -CLIFF_ANCHOR, 0)
  s.computeBoundingSphere()
  return { solid: s, glow: null }
}

/** A built prop's bare parts folded into its solid ones (small things where a dusting of snow is fine). */
function folded(b: Built): Prop {
  if (!b.bare.solid) return b.prop
  if (!b.prop.solid) return { solid: b.bare.solid, glow: b.prop.glow }
  const g = mergeGeometries([b.prop.solid, b.bare.solid], false)
  g.computeBoundingSphere()
  return { solid: g, glow: b.prop.glow }
}

function makeAssets() {
  const S = SITES
  // the arch's feet stand on the rims; the wash floor lies this far below them
  const archUnder = S.arch.y - groundHeight(S.arch.x, S.arch.z)
  const derrick = LM.derrickBase()
  const lands: Land[] = [
    land('trail-gate', LM.gate(), S.gate, true),
    land('covered-wagon', LM.wagon(false), S.wagon, true),
    land('footbridge', LM.plankBridge(10), S.footbridge, true),
    land('natural-arch', LM.naturalArch(20.8, 10, archUnder), S.arch, true),
    land('balanced-rock', LM.balancedRock(), S.balanced, true),
    land('quarry', LM.quarryRock(), S.quarry, true),
    land('derrick', derrick, S.derrick, true),
    land('quarry-shed', LM.toolShed(), S.toolShed, false),
    land('sculptors-camp', LM.sculptorsCamp(), S.sculptors, true),
    land('picnic-rock', LM.picnic(), S.picnic, false),
    land('broken-wagon', LM.wagon(true), S.brokenWagon, true),
    land('test-pit', LM.testPit(), S.testPit, false),
    land('miners-camp', LM.minersCamp(), S.minersCamp, true),
    land('blast-site', LM.blastSite(), S.blast, false),
    land('mine-portal', LM.minePortal(), S.portal, true),
    land('tipple', LM.tipple(), S.tipple, true),
    land('water-tower', LM.waterTower(), S.waterTower, true),
    land('summit-lookout', LM.viewSummit(), S.summit, false),
    land('fire-lookout', LM.lookoutTower(), S.lookout, false),
  ]
  const cols: Shape[] = [...L.colliders]
  for (const l of lands) cols.push(...worldCols(l.at, l.cols))
  const mule = S.mule
  cols.push({ kind: 'box', x: mule.x, y: mule.y + 0.9, z: mule.z, hx: 0.45, hy: 0.9, hz: 1.0, ry: mule.yaw })
  // every landmark's glowing parts in one mesh, and its bare (snowless) parts in another
  const glow = mergeWorld(lands.filter((l) => l.b.prop.glow).map((l) => ({ g: l.b.prop.glow!, at: l.at })))
  const bare = mergeWorld(lands.filter((l) => l.b.bare.solid).map((l) => ({ g: l.b.bare.solid!, at: l.at })))
  return {
    lands,
    glow,
    bare,
    cols,
    boom: LM.derrickBoom(derrick.top),
    boomTop: derrick.top,
    nest: LM.eagleNest().built,
    f: {
      pine: [P.ponderosa(11), P.ponderosa(12)],
      young: P.ponderosaYoung(13),
      snag: P.snag(14),
      juniper: [P.juniper(15), P.juniper(16)],
      sage: P.sage(17),
      yucca: P.yucca(36),
      pear: P.pricklyPear(37),
      skull: P.skull(),
      grass: P.grass(18),
      tumble: P.tumbleweed(),
      stump: folded(P.stump()),
      logs: folded(P.logPile()),
      spire: [P.spire(21, 'point'), P.spire(22, 'broken'), P.spire(19, 'chunky')],
      fin: P.fin(51),
      dome: P.dome(52),
      hoodoo: P.hoodoo(23),
      boulder: [P.boulder(24), P.boulder(25)],
      slab: P.slab(26),
      cliffs: [anchored(P.cliffFace(27)), anchored(P.cliffFace(28))],
      fallen: folded(P.fallenLog(35)),
      scree: P.scree(),
      cairn: P.cairn(29),
      fence: P.fence(),
      crate: P.crate(),
      tnt: P.tnt(),
      barrel: P.barrel(),
      lantern: P.lanternPost(),
      sign: P.signpost(31),
      block: P.block(),
      stack2: P.blockStack(2, 41),
      stack3: P.blockStack(3, 42),
      cart: P.oreCart(),
      flatcar: P.flatcar(),
      sleeper: P.sleeper(),
      hitch: P.hitchingPost(),
      bucket: P.bucket(),
      rope: P.ropeCoil(),
      burrow: P.burrow(),
      shards: LM.iceShards(33),
      far: P.ponderosaFar(34),
    },
    critters: {
      eagle: P.eagle().bare.solid!,
      sheepBody: P.bighornBody().bare,
      sheepHead: P.bighornHead().bare.solid!,
      dog: P.prairieDog().bare.solid!,
      muleBody: P.muleBody().bare.solid!,
      muleHead: P.muleHead().bare.solid!,
      puff: P.puff().bare.solid!,
      raven: P.raven().bare,
    },
    decals: buildDecals(),
    rails: buildRails(),
    ponds: buildPonds(),
  }
}

let ASSETS: ReturnType<typeof makeAssets> | null = null
/** Everything is generated once, the first time the sector renders. */
const assets = () => (ASSETS ??= makeAssets())

const even = <T,>(a: T[]) => a.filter((_, i) => i % 2 === 0)
const odd = <T,>(a: T[]) => a.filter((_, i) => i % 2 === 1)
/** Whether (x, z) is within r m of the camera (ground plane). */
const near = (cam: THREE.Vector3, x: number, z: number, r = 260) => (cam.x - x) ** 2 + (cam.z - z) ** 2 < r * r

// ---------------------------------------------------------------------------------------------------------
// Critters and smoke: one useFrame drives them all (eagles, sheep heads, prairie dogs, the mule, the derrick
// boom, smoke from the camp fire and the stovepipes). Only what is within ~260 m of the camera is updated.

const _o = new THREE.Object3D()
const _e = new THREE.Euler(0, 0, 0, 'YXZ')

type Eagle = { cx: number; cy: number; cz: number; R: number; w: number; ph: number }
const PUFFS = 6, SMOKE_LIFE = 8.5
type Smoke = { x: number; y: number; z: number }

function smokeSources(): Smoke[] {
  const S = SITES
  const out: Smoke[] = []
  const at = (p: Placed, lx: number, ly: number, lz: number) => {
    const [x, z] = toWorld(lx, lz, p.x, p.z, p.yaw)
    out.push({ x, y: p.y + ly, z })
  }
  at(S.minersCamp, 0, 0.5, 3.6)
  at(S.sculptors, 2.6, 5.9, -7.8)
  // the engine house's stovepipe (house at (5.5, 5.5) turned −0.7 in the derrick's frame)
  const [hx, hz] = toWorld(1.2, -0.6, 5.5, 5.5, -0.7)
  at(S.derrick, hx, 4.5, hz)
  return out
}

function Critters({ boom }: { boom: React.RefObject<THREE.Group | null> }) {
  const A = assets()
  const C = A.critters
  const eagles = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const dogs = useRef<THREE.InstancedMesh>(null)
  const smoke = useRef<THREE.InstancedMesh>(null)
  const muleHead = useRef<THREE.Group>(null)

  const sheep = L.sheep
  const flock: Eagle[] = useMemo(() => {
    const n = L.nest
    return [
      { cx: n.x, cy: n.y + 24, cz: n.z, R: 34, w: 0.16, ph: 0 },
      { cx: n.x + 6, cy: n.y + 34, cz: n.z - 8, R: 48, w: -0.12, ph: 2.1 },
      { cx: SITES.quarry.x, cy: 58, cz: SITES.quarry.z - 10, R: 40, w: 0.14, ph: 4.0 },
      { cx: 10, cy: 78, cz: -360, R: 62, w: -0.1, ph: 1.0 },
      { cx: SITES.arch.x, cy: 46, cz: SITES.arch.z, R: 28, w: 0.19, ph: 3.2 },
    ]
  }, [])
  const smokes = useMemo(smokeSources, [])
  const smokeMat = useMemo(() => new THREE.MeshLambertMaterial({ color: '#efe9e1', transparent: true, opacity: 0.27, depthWrite: false, flatShading: true }), [])
  const muleAt = SITES.mule

  useLayoutEffect(() => {
    const d = dogs.current
    if (d) {
      L.dogs.forEach((p, i) => {
        _o.position.set(p.x, p.y, p.z)
        _o.rotation.set(0, p.yaw, 0)
        _o.scale.setScalar(1)
        _o.updateMatrix()
        d.setMatrixAt(i, _o.matrix)
      })
      d.instanceMatrix.needsUpdate = true
    }
  }, [])

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    const cam = camera.position
    // eagles soar everywhere (seen from afar)
    const e = eagles.current
    if (e) {
      for (let i = 0; i < flock.length; i++) {
        const b = flock[i]
        const a = b.ph + t * b.w
        const x = b.cx + Math.cos(a) * b.R, z = b.cz + Math.sin(a) * b.R
        const vx = -Math.sin(a) * b.w, vz = Math.cos(a) * b.w
        _e.set(0, Math.atan2(vx, vz), (b.w > 0 ? -1 : 1) * 0.32)
        _o.position.set(x, b.cy + Math.sin(t * 0.3 + i) * 3, z)
        _o.quaternion.setFromEuler(_e)
        _o.scale.setScalar(1.25)
        _o.updateMatrix()
        e.setMatrixAt(i, _o.matrix)
      }
      e.instanceMatrix.needsUpdate = true
    }
    // sheep heads: graze, look up, look about
    const h = heads.current
    if (h && sheep.length && near(cam, sheep[0].x, sheep[0].z, 400)) {
      for (let i = 0; i < sheep.length; i++) {
        const s = sheep[i]
        const ph = i * 1.7
        const graze = Math.max(0, Math.sin(t * 0.35 + ph)) // 0 head up .. 1 head down
        const look = Math.sin(t * 0.5 + ph * 2.3) * 0.6 * (1 - graze)
        const c = Math.cos(s.yaw), sn = Math.sin(s.yaw)
        const nx = 0, ny = 1.18 * s.s, nz = 0.55 * s.s
        _o.position.set(s.x + nx * c + nz * sn, s.y + ny, s.z - nx * sn + nz * c)
        _e.set(0.15 + graze * 0.95 + Math.sin(t * 2.2 + ph) * 0.04 * graze, s.yaw + look, 0)
        _o.quaternion.setFromEuler(_e)
        _o.scale.setScalar(s.s)
        _o.updateMatrix()
        h.setMatrixAt(i, _o.matrix)
      }
      h.instanceMatrix.needsUpdate = true
    }
    // prairie dogs pop up, look around, duck down
    const d = dogs.current
    if (d && near(cam, SITES.prairie.x, SITES.prairie.z)) {
      for (let i = 0; i < L.dogs.length; i++) {
        const p = L.dogs[i]
        const k = Math.min(1, Math.max(0, Math.sin(t * 0.6 + i * 2.39) * 2.2 + 0.6))
        _o.position.set(p.x, p.y - 0.5 * (1 - k), p.z)
        _o.rotation.set(0, p.yaw + Math.sin(t * 0.9 + i) * 0.7 * k, 0)
        _o.scale.setScalar(0.9 + (i % 3) * 0.1)
        _o.updateMatrix()
        d.setMatrixAt(i, _o.matrix)
      }
      d.instanceMatrix.needsUpdate = true
    }
    // the mule nods and flicks its head
    if (muleHead.current && near(cam, muleAt.x, muleAt.z)) {
      muleHead.current.rotation.x = 0.25 + Math.sin(t * 0.7) * 0.22
      muleHead.current.rotation.y = Math.sin(t * 0.31) * 0.35
    }
    // the derrick swings its boom slowly back and forth
    if (boom.current && near(cam, SITES.derrick.x, SITES.derrick.z, 320)) boom.current.rotation.y = SITES.derrick.yaw + 0.9 + Math.sin(t * 0.12) * 0.75
    // smoke: faceted puffs swell in, rise, drift downwind, tumble and thin out
    const m = smoke.current
    if (m) {
      for (let si = 0; si < smokes.length; si++) {
        const s = smokes[si]
        const live = near(cam, s.x, s.z)
        for (let k = 0; k < PUFFS; k++) {
          const age = (t + (k * SMOKE_LIFE) / PUFFS + si * 1.3) % SMOKE_LIFE
          const f = age / SMOKE_LIFE
          const sc = live ? (0.28 + f * 1.7) * Math.min(1, f / 0.1) * Math.min(1, (1 - f) / 0.3) : 0.0001
          const sway = Math.sin(t * 0.6 + k * 1.9 + si) * 0.5 * f
          _o.position.set(s.x + age * 0.5 + sway, s.y + age * 0.7 - age * age * 0.012, s.z - age * 0.3 + sway * 0.6)
          _o.rotation.set(k * 0.7 + age * 0.12, k * 1.3 + age * 0.21, k * 0.4)
          _o.scale.set(sc * (1 + 0.25 * Math.sin(k * 2.1)), sc * (0.78 + 0.16 * Math.cos(k * 1.3)), sc * (1 + 0.2 * Math.cos(k * 2.7)))
          _o.updateMatrix()
          m.setMatrixAt(si * PUFFS + k, _o.matrix)
        }
      }
      m.instanceMatrix.needsUpdate = true
    }
  })

  const ground = sheep.filter((s) => !s.ledge)
  const ledge = sheep.filter((s) => s.ledge)
  const asItems = (list: typeof sheep): Item[] => list.map((s) => ({ x: s.x, y: s.y, z: s.z, s: s.s, ry: s.yaw }))
  const [mhx, mhz] = toWorld(0, 0.75, muleAt.x, muleAt.z, muleAt.yaw)
  return (
    <group name="critters">
      <instancedMesh ref={eagles} name="air-eagles" args={[C.eagle, propMaterialBare(), flock.length]} frustumCulled={false} />
      <PropInstances name="bighorns" prop={C.sheepBody} items={asItems(ground)} snow={false} />
      {/* two rams stand on the quarry's cut ledges (a mesh, not the terrain) */}
      <PropInstances name="air-ledge-bighorns" prop={C.sheepBody} items={asItems(ledge)} snow={false} />
      <instancedMesh ref={heads} name="air-bighorn-heads" args={[C.sheepHead, propMaterialBare(), sheep.length]} frustumCulled={false} />
      <instancedMesh ref={dogs} name="prairie-dogs" args={[C.dog, propMaterialBare(), L.dogs.length]} frustumCulled={false} />
      <group name="pack-mule" position={[muleAt.x, muleAt.y, muleAt.z]} rotation={[0, muleAt.yaw, 0]}>
        <mesh geometry={C.muleBody} material={propMaterialBare()} castShadow={false} />
      </group>
      <group name="air-mule-head" position={[mhx, muleAt.y + 1.65, mhz]} rotation={[0, muleAt.yaw, 0]}>
        <group ref={muleHead}>
          <mesh geometry={C.muleHead} material={propMaterialBare()} />
        </group>
      </group>
      <instancedMesh ref={smoke} name="air-smoke" args={[C.puff, smokeMat, smokes.length * PUFFS]} frustumCulled={false} />
    </group>
  )
}

// ---------------------------------------------------------------------------------------------------------

function Landmark({ l }: { l: Land }) {
  const { b, at, name, shadow } = l
  if (!b.prop.solid) return null
  return (
    <group name={name} position={[at.x, at.y, at.z]} rotation={[0, at.yaw, 0]}>
      <mesh geometry={b.prop.solid} material={propMaterial()} castShadow={shadow} receiveShadow />
    </group>
  )
}

/** A sign's lettering in a landmark's frame. */
function SignText({ at, pos, rx = 0, size, color, children, width }: { at: Placed; pos: V3; rx?: number; size: number; color: string; children: string; width?: number }) {
  return (
    <group position={[at.x, at.y, at.z]} rotation={[0, at.yaw, 0]}>
      <Text font={FONT_DISPLAY} fontSize={size} color={color} position={pos} rotation={[rx, 0, 0]} anchorX="center" anchorY="middle" textAlign="center" lineHeight={1.05} maxWidth={width} letterSpacing={0.04}>
        {children}
      </Text>
    </group>
  )
}

export function RushmoreSector() {
  const A = assets()
  const F = A.f
  const boom = useRef<THREE.Group>(null)
  const pondMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.05 }), [])
  const ravens = useMemo<Item[]>(() => L.ravens.map((r) => ({ x: r.x, y: r.y, z: r.z, s: 1.15, ry: r.yaw })), [])
  const S = SITES
  return (
    <group name="rushmore-dressing">
      {/* trees */}
      <PropInstances name="ponderosas" prop={F.pine[0].prop} items={even(L.pinesTall)} castShadow />
      <PropInstances name="ponderosas" prop={F.pine[1].prop} items={odd(L.pinesTall)} castShadow />
      <PropInstances name="young-ponderosas" prop={F.young.prop} items={L.pinesYoung} castShadow />
      <PropInstances name="snags" prop={F.snag.prop} items={L.snags} castShadow />
      <PropInstances name="junipers" prop={F.juniper[0].prop} items={even(L.junipers)} />
      <PropInstances name="junipers" prop={F.juniper[1].prop} items={odd(L.junipers)} />
      <PropInstances name="backdrop-pines" prop={F.far.prop} items={L.farPines} />
      <PropInstances name="air-ravens" prop={A.critters.raven} items={ravens} snow={false} />
      <PropInstances name="fallen-logs" prop={F.fallen} items={L.fallen} />
      {/* ground cover (the only families culled by distance: thousands of small things) */}
      <PropInstances name="sagebrush" prop={F.sage.prop} items={L.sage} cull={200} cell={280} snow={false} />
      <PropInstances name="golden-grass" prop={F.grass.prop} items={L.grass} cull={180} cell={280} />
      <PropInstances name="scree" prop={F.scree.prop} items={L.scree} cull={220} cell={280} />
      <PropInstances name="yuccas" prop={F.yucca.prop} items={L.yuccas} cull={170} cell={280} />
      <PropInstances name="prickly-pears" prop={F.pear.prop} items={L.pears} cull={150} cell={280} />
      <PropInstances name="bison-skulls" prop={F.skull.bare} items={L.skulls} snow={false} />
      <PropInstances name="tumbleweeds" prop={F.tumble.prop} items={L.tumbleweeds} />
      <PropInstances name="stumps" prop={F.stump} items={L.stumps} />
      <PropInstances name="log-piles" prop={F.logs} items={L.logs} />
      {/* rock */}
      <PropInstances name="spires" prop={F.spire[0].prop} items={L.spiresA} castShadow />
      <PropInstances name="spires" prop={F.spire[1].prop} items={L.spiresB} castShadow />
      <PropInstances name="spires" prop={F.spire[2].prop} items={L.spiresC} castShadow />
      <PropInstances name="hoodoos" prop={F.hoodoo.prop} items={L.hoodoos} castShadow />
      <PropInstances name="butte-cliffs" prop={F.cliffs[0]} items={even(L.cliffs)} castShadow />
      <PropInstances name="butte-cliffs" prop={F.cliffs[1]} items={odd(L.cliffs)} castShadow />
      <PropInstances name="boulders" prop={F.boulder[0].prop} items={even(L.boulders)} />
      <PropInstances name="boulders" prop={F.boulder[1].prop} items={odd(L.boulders)} />
      <PropInstances name="slabs" prop={F.slab.prop} items={L.slabs} />
      <PropInstances name="cairns" prop={F.cairn.prop} items={L.cairns} />
      <PropInstances name="ice-shards" prop={F.shards.prop} items={L.shards} />
      {/* the backdrop ranges: granite fins and domes among the far pines */}
      <PropInstances name="granite-fins" prop={F.fin.prop} items={L.fins} />
      <PropInstances name="granite-domes" prop={F.dome.prop} items={L.domes} />
      {/* frontier kit (few of each: drawn whole, one call per family) */}
      <PropInstances name="split-rail-fence" prop={F.fence.prop} items={L.fence} />
      <PropInstances name="lantern-posts" prop={F.lantern.prop} items={L.lanterns} />
      <PropInstances name="signposts" prop={F.sign.prop} items={L.signs} />
      <PropInstances name="crates" prop={F.crate.prop} items={L.crates} />
      <PropInstances name="tnt-crates" prop={F.tnt.prop} items={L.tnt} />
      <PropInstances name="barrels" prop={F.barrel.prop} items={L.barrels} />
      <PropInstances name="buckets" prop={F.bucket.prop} items={L.buckets} />
      <PropInstances name="rope-coils" prop={F.rope.prop} items={L.ropes} />
      <PropInstances name="hitching-posts" prop={F.hitch.prop} items={L.hitch} />
      <PropInstances name="cut-blocks" prop={F.block.prop} items={L.blocks} />
      <PropInstances name="block-stacks" prop={F.stack2.prop} items={L.stacks2} />
      <PropInstances name="block-stacks" prop={F.stack3.prop} items={L.stacks3} />
      <PropInstances name="ore-carts" prop={F.cart.prop} items={L.carts} />
      <PropInstances name="flatcars" prop={F.flatcar.prop} items={L.flatcars} />
      <PropInstances name="sleepers" prop={F.sleeper.prop} items={L.sleepers} />
      <PropInstances name="burrows" prop={F.burrow.bare} items={L.burrows} snow={false} />
      {/* ground: trails, yards, rail beds, frozen ponds */}
      <mesh name="trails" geometry={A.decals} material={propMaterialBare()} receiveShadow />
      <mesh name="rails" geometry={A.rails} material={propMaterialBare()} receiveShadow />
      <mesh name="frozen-ponds" geometry={A.ponds} material={pondMat} receiveShadow />
      {/* landmarks */}
      {A.lands.map((l) => (
        <Landmark key={l.name} l={l} />
      ))}
      {A.glow && <mesh name="landmarks~glow" geometry={A.glow} material={glowMaterial()} />}
      {A.bare && <mesh name="landmark-bare-parts" geometry={A.bare} material={propMaterialBare()} castShadow receiveShadow />}
      <group name="air-derrick-boom" position={[S.derrick.x, S.derrick.y, S.derrick.z]}>
        <group ref={boom} rotation={[0, S.derrick.yaw + 0.9, 0]}>
          <mesh geometry={A.boom.prop.solid!} material={propMaterial()} castShadow />
        </group>
      </group>
      <group name="air-eagle-nest" position={[L.nest.x, L.nest.y, L.nest.z]}>
        <mesh geometry={A.nest.prop.solid!} material={propMaterial()} />
        {A.nest.bare.solid && <mesh geometry={A.nest.bare.solid} material={propMaterialBare()} />}
      </group>
      {/* sign lettering (4 Texts) */}
      <group name="air-sign-lettering">
        <SignText at={S.gate} pos={[0, 8.05, 0.1]} size={0.5} color="#4a2f1c" width={5.8}>
          GRANITE BADLANDS
        </SignText>
        <SignText at={S.toolShed} pos={[0, 2.45, 1.8]} size={0.34} color="#3a2a1c">
          GRANITE QUARRY
        </SignText>
        <SignText at={S.portal} pos={[0, 4.55, 0.37]} rx={-0.1} size={0.4} color="#3a2a1c">
          LUCKY STRIKE MINE
        </SignText>
        <SignText at={S.blast} pos={[0, 1.65, 0.12]} size={0.36} color="#b3362c" width={2.4}>
          {'DANGER\nBLASTING'}
        </SignText>
      </group>
      <Critters boom={boom} />
      <StaticColliders shapes={A.cols} />
    </group>
  )
}
