/**
 * The mill sector (2 o'clock), "Riverlands Farmstead": a pastoral river valley asleep under snow. Everything in
 * the wedge around the POI, in world coordinates: the patchwork of fields with their hedgerows and dry-stone
 * walls, the frozen river and brook, the farmstead, the windmill on its knoll, the covered and stone bridges,
 * the orchard, the scarecrow field and the downs with their church and hamlet. Layout: ./mill/layout.ts.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { type ColliderDef, FixedColliders, glowMaterial, InstancedProps, PropInstances, propMaterial, propMaterialBare, type Prop } from './scatter'
import { FONT_DISPLAY } from '../places/kit'
import { Asm, type Built, type V3 } from './mill/asm'
import * as P from './mill/props'
import * as LM from './mill/landmarks'
import { buildLayout, FAMILIES, type CShape, type Family, type Layout, type Place } from './mill/layout'
import { decalMaterial, furrowMaterial, iceMaterial, puffGeometry, smokeMaterial, updateSmoke } from './mill/mats'
import { SledCourse } from './mill/course'

export const HOUR = 2

// ---------------------------------------------------------------------------------------------------------
// Prop families

const BUILD: Record<Family, () => Prop> = {
  hedge: () => P.hedge(11),
  hedgeFar: () => P.hedge(12, true),
  wall: () => P.wall(13),
  fence: () => P.fence(14),
  gate: () => P.gate(15),
  stile: () => P.stile(16),
  hurdle: () => P.hurdle(17),
  oakA: () => P.oak(21, false),
  oakB: () => P.oak(22, true),
  oakC: () => P.oak(23, false),
  appleA: () => P.apple(31),
  appleB: () => P.apple(32),
  appleC: () => P.apple(33),
  willowA: () => P.willow(41),
  willowB: () => P.willow(42),
  birchA: () => P.birch(51),
  birchB: () => P.birch(52),
  holly: () => P.bush(61, true),
  hazel: () => P.bush(62, false),
  bale: () => P.bale(71),
  haystack: () => P.haystack(72),
  feeder: () => P.feeder(73),
  cart: () => P.cart(74, false),
  cartBroken: () => P.cart(75, true),
  reedsA: () => P.reeds(81),
  reedsB: () => P.reeds(82),
  tuft: () => P.tuft(83),
  stones: () => P.stones(84),
  stepStone: () => P.steppingStone(85),
  trough: () => P.trough(91),
  churns: () => P.churns(92),
  barrow: () => P.wheelbarrow(93),
  plough: () => P.plough(94),
  signpost: () => P.signpost(95),
  beehive: () => P.beehive(96),
  pumpkins: () => P.pumpkins(97),
  woodpile: () => P.woodpile(98),
  log: () => P.log(99),
  lamp: () => P.lamp(100),
  sacks: () => P.sacks(101),
  drift: () => P.drift(102),
  furrow: () => ({ solid: null, glow: null }),
  crowPerched: () => P.crowPerched(103),
  crowPerchedAir: () => P.crowPerched(104),
  horse: () => P.horseBody(105),
  baleStack: () => P.baleStack(106),
  baleDouble: () => P.baleDouble(107),
}

/** How each family is drawn: shadows only on big silhouettes; only tiny, numerous clutter is culled (in big cells). */
const OPTS: Partial<Record<Family, { shadow?: boolean; cull?: number; cell?: number; snow?: boolean; name?: string }>> = {
  hedge: { shadow: true },
  oakA: { shadow: true },
  oakB: { shadow: true },
  oakC: { shadow: true },
  appleA: { shadow: true, name: 'apple' },
  appleB: { shadow: true, name: 'apple' },
  appleC: { shadow: true, name: 'apple' },
  willowA: { shadow: true, name: 'willow' },
  willowB: { shadow: true, name: 'willow' },
  birchA: { shadow: true, name: 'birch' },
  birchB: { shadow: true, name: 'birch' },
  haystack: { shadow: true },
  bale: { shadow: true },
  baleStack: { name: 'bale-stack' },
  baleDouble: { name: 'bale-fort' },
  tuft: { cull: 230, cell: 280 },
  stones: { cull: 230, cell: 280 },
  reedsA: { cull: 260, cell: 280, name: 'reeds' },
  reedsB: { cull: 260, cell: 280, name: 'reeds' },
  drift: { cull: 260, cell: 280 },
  crowPerchedAir: { name: 'air-crows-perched' },
}

// ---------------------------------------------------------------------------------------------------------
// Materials of our own: decals that sit on the ground mesh, glossy ice, soft smoke

// ---------------------------------------------------------------------------------------------------------
// Landmarks: each group merged into a mesh or three (snowy solid, bare, glow), colliders placed in the world

/** A landmark collider (its own frame) moved into the world at a placement. */
function toWorld(s: LM.LShape, m: Place, scale = 1): CShape {
  const c = Math.cos(m.yaw), sn = Math.sin(m.yaw)
  const x = m.x + (s.x * c + s.z * sn) * scale, z = m.z + (-s.x * sn + s.z * c) * scale, y = m.y + s.y * scale
  if (s.kind === 'cyl') return { kind: 'cyl', x, y, z, r: s.r * scale, hh: s.hh * scale }
  return { kind: 'box', x, y, z, hx: s.hx * scale, hy: s.hy * scale, hz: s.hz * scale, ry: m.yaw + (s.ry ?? 0), rx: s.rx }
}

type Marks = {
  groups: Record<string, Built>
  sails: { prop: Prop; hub: V3; yaw: number; scale: number }[]
  smoke: V3[]
  cols: CShape[]
  board: { pos: V3; yaw: number }
}

function buildMarks(L: Layout): Marks {
  const cols: CShape[] = []
  const smoke: V3[] = []
  const M = L.marks
  const local = (m: Place, p: V3, scale = 1): V3 => {
    const c = Math.cos(m.yaw), s = Math.sin(m.yaw)
    return [m.x + (p[0] * c + p[2] * s) * scale, m.y + p[1] * scale, m.z + (-p[0] * s + p[2] * c) * scale]
  }
  const put = <T,>(a: Asm, m: Place, fn: () => T, scale = 1) => {
    a.push([m.x, m.y, m.z], m.yaw, scale)
    const r = fn()
    a.pop()
    return r
  }
  const keep = (m: Place, list: LM.LShape[], scale = 1) => {
    for (const s of list) cols.push(toWorld(s, m, scale))
  }

  // the farmstead
  const farm = new Asm(201)
  keep(M.barn, put(farm, M.barn, () => LM.barn(farm)))
  keep(M.silo, put(farm, M.silo, () => LM.silo(farm)))
  const fh = put(farm, M.farmhouse, () => LM.farmhouse(farm))
  keep(M.farmhouse, fh.cols)
  smoke.push(local(M.farmhouse, fh.chimney))
  keep(M.coop, put(farm, M.coop, () => LM.coop(farm)))
  keep(M.well, put(farm, M.well, () => LM.well(farm)))
  keep(M.tractor, put(farm, M.tractor, () => LM.tractor(farm)))

  // the windmill
  const mill = new Asm(202)
  const wt = put(mill, M.windmill, () => LM.windmillTower(mill))
  const sails = [{ prop: LM.windmillSails(203), hub: local(M.windmill, wt.hub), yaw: M.windmill.yaw, scale: 1 }]

  // bridges and the gateway
  const cb = new Asm(204)
  keep(M.coveredBridge, put(cb, M.coveredBridge, () => LM.coveredBridge(cb, L.coveredBridge.len, L.coveredBridge.drop)))
  keep(M.plankBridge, put(cb, M.plankBridge, () => LM.plankBridge(cb, L.plankBridge.len, L.plankBridge.drop)))
  const sb = new Asm(205)
  const S = L.stoneBridge
  keep(M.stoneBridge, put(sb, M.stoneBridge, () => LM.stoneBridge(sb, S.len, S.rise, S.span, S.archH, S.spring)))
  const gw = new Asm(206)
  const arch = put(gw, M.arch, () => LM.entryArch(gw))
  keep(M.arch, arch.cols)

  // little scenes
  const vg = new Asm(207)
  keep(M.scarecrow, put(vg, M.scarecrow, () => LM.scarecrow(vg)))
  put(vg, M.fishing, () => LM.fishingSpot(vg))
  keep(M.woodcutter, put(vg, M.woodcutter, () => LM.woodcutter(vg)))
  for (const b of L.benches) put(vg, b, () => LM.bench(vg))
  put(vg, M.ladder, () => LM.orchardLadder(vg))
  put(vg, M.fortFlag, () => LM.fortFlag(vg))
  put(vg, M.brokenFence, () => LM.brokenFence(vg))
  put(vg, M.fold, () => LM.foldRing(vg, 7))
  {
    // the fold's wall as a ring of colliders, open on the gap side
    for (let i = 2; i < 22; i += 2) {
      const t = ((i + 1) / 22) * Math.PI * 2
      const p = local(M.fold, [Math.cos(t) * 7, 0.55, Math.sin(t) * 7])
      cols.push({ kind: 'box', x: p[0], y: p[1], z: p[2], hx: 0.45, hy: 0.6, hz: 2.1, ry: M.fold.yaw - t })
    }
  }

  // the downs: church, hamlet, field barns, the second windmill
  const dn = new Asm(208)
  put(dn, M.church, () => LM.church(dn))
  L.cottages.forEach((c, i) => {
    const ch = put(dn, c, () => LM.cottage(dn, c.v))
    if (i % 3 === 0) smoke.push(local(c, ch)) // two smoking chimneys, one each side of the church
  })
  for (const k of ['fieldBarn0', 'fieldBarn1', 'fieldBarn2']) put(dn, M[k], () => LM.fieldBarn(dn))
  smoke.push(local(M.hut, put(dn, M.hut, () => LM.shepherdHut(dn))))
  cols.push(toWorld({ kind: 'box', x: 0, y: 1.3, z: 0, hx: 2.0, hy: 1.3, hz: 1.2 }, M.hut))
  const w2 = put(dn, M.windmill2, () => LM.windmillTower(dn), 0.8)
  sails.push({ prop: LM.windmillSails(209, 10.5), hub: local(M.windmill2, w2.hub, 0.8), yaw: M.windmill2.yaw, scale: 0.8 })

  return {
    groups: { farmstead: farm.build(), windmill: mill.build(), 'covered-bridge': cb.build(), 'stone-bridge': sb.build(), gateway: gw.build(), vignettes: vg.build(), downs: dn.build() },
    sails,
    smoke,
    cols,
    board: { pos: local(M.arch, arch.board), yaw: M.arch.yaw },
  }
}

/** A merged landmark group: snowy solid, bare (interiors, hay under roofs, ice) and glow, each one draw. */
function Group({ name, b, shadow, bareName }: { name: string; b: Built; shadow: boolean; bareName?: string }) {
  return (
    <group name={name}>
      {b.prop.solid && <mesh geometry={b.prop.solid} material={propMaterial()} castShadow={shadow} receiveShadow />}
      {b.bare.solid && <mesh name={bareName} geometry={b.bare.solid} material={propMaterialBare()} receiveShadow />}
      {b.prop.glow && <mesh name={`${name}~glow`} geometry={b.prop.glow} material={glowMaterial()} />}
    </group>
  )
}

/** A mill shape as collider props: a box turns about Y, then tilts about its own X (Euler order YXZ). */
function millDef(s: CShape): ColliderDef {
  if (s.kind === 'box') return { shape: 'cuboid', args: [s.hx, s.hy, s.hz], position: [s.x, s.y, s.z], rotation: [s.rx ?? 0, s.ry ?? 0, 0, 'YXZ'] }
  if (s.kind === 'cyl') return { shape: 'cylinder', args: [s.hh, s.r], position: [s.x, s.y, s.z] }
  return { shape: 'ball', args: [s.r], position: [s.x, s.y, s.z] }
}

/** All the sector's colliders in one fixed body (boxes may tilt about their own X, for the stone bridge's hump). */
function Colliders({ shapes }: { shapes: CShape[] }) {
  const defs = useMemo(() => shapes.map(millDef), [shapes])
  return <FixedColliders colliders={defs} />
}

// ---------------------------------------------------------------------------------------------------------
// The sector

const _o = new THREE.Object3D()
const _c = new THREE.Color()
// 4 chimneys x 7 puffs here + 2 x 6 at the POI = 40 transparent puffs for the whole part (budget: <= 40)
const PUFFS = 7

export function MillSector() {
  const L = useMemo(buildLayout, [])
  const props = useMemo(() => Object.fromEntries(FAMILIES.map((f) => [f, BUILD[f]()])) as Record<Family, Prop>, [])
  const marks = useMemo(() => buildMarks(L), [L])
  const strip = useMemo(() => P.ridgeGeometry(), [])
  const critterGeo = useMemo(
    () => ({ sheep: P.sheep(301).solid!, crow: P.crow(302).solid!, duck: P.duck(303).solid!, chicken: P.chicken(304, false).solid!, head: P.horseHead(305).solid!, puff: puffGeometry(marks.smoke.length * PUFFS) }),
    [marks],
  )
  const shapes = useMemo(() => [...L.shapes, ...marks.cols], [L, marks])

  const sheepRef = useRef<THREE.InstancedMesh>(null)
  const crowRef = useRef<THREE.InstancedMesh>(null)
  const duckRef = useRef<THREE.InstancedMesh>(null)
  const henRef = useRef<THREE.InstancedMesh>(null)
  const headRef = useRef<THREE.InstancedMesh>(null)
  const puffRef = useRef<THREE.InstancedMesh>(null)
  const sailRefs = useRef<(THREE.Mesh | null)[]>([])
  const ready = useRef(false)

  // the camera's x/z for the current frame and the tests that read it, made once (no closures per frame)
  const cam = useMemo(() => {
    const c = { x: 0, z: 0, near: (_x: number, _z: number, _d?: number): boolean => false, hideSmoke: (_s: number): boolean => false }
    c.near = (x, z, d = 250) => (x - c.x) ** 2 + (z - c.z) ** 2 < d * d
    c.hideSmoke = (s) => !c.near(marks.smoke[s][0], marks.smoke[s][2], 700)
    return c
  }, [marks])

  // one frame loop for everything that moves (only what's within ~250 m of the camera)
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    cam.x = camera.position.x
    cam.z = camera.position.z
    const near = cam.near
    const first = !ready.current
    ready.current = true
    for (let i = 0; i < marks.sails.length; i++) {
      const m = sailRefs.current[i]
      if (m) m.rotation.z = t * (i ? 0.22 : 0.3) + i * 0.7
    }
    const sheep = sheepRef.current
    if (sheep) {
      let n = 0
      for (let i = 0; i < L.crit.sheep.length; i++) {
        const s = L.crit.sheep[i]
        if (!first && !near(s.x, s.z)) continue
        const graze = 0.5 + 0.5 * Math.sin(t * 0.55 + s.ph)
        _o.position.set(s.x, s.y + 0.025 * Math.sin(t * 2.1 + s.ph), s.z)
        _o.rotation.set(0, s.yaw, -0.12 * graze * graze, 'YXZ')
        _o.scale.setScalar(1)
        _o.updateMatrix()
        sheep.setMatrixAt(i, _o.matrix)
        n++
      }
      if (n) sheep.instanceMatrix.needsUpdate = true
    }
    const crows = crowRef.current
    if (crows) {
      for (let i = 0; i < L.crit.crowsCircle.length; i++) {
        const c = L.crit.crowsCircle[i]
        const a = c.ph + t * c.w
        const dir = c.w > 0 ? 1 : -1
        _o.position.set(c.cx + Math.cos(a) * c.r, c.cy + Math.sin(t * 0.9 + c.ph) * 0.8, c.cz + Math.sin(a) * c.r)
        // heading along the circle's tangent (the crow's beak is its local +X), banked into the turn
        const tx = -Math.sin(a) * dir, tz = Math.cos(a) * dir
        _o.rotation.set(0, Math.atan2(-tz, tx), 0, 'YXZ')
        _o.rotateX(0.35 * dir)
        const flap = 0.62 + 0.38 * Math.abs(Math.sin(t * 7 + c.ph * 3))
        _o.scale.set(1.3, 1.3, 1.3 * flap)
        _o.updateMatrix()
        crows.setMatrixAt(i, _o.matrix)
      }
      crows.instanceMatrix.needsUpdate = true
    }
    const ducks = duckRef.current
    if (ducks && (first || near(L.crit.ducks[0].cx, L.crit.ducks[0].cz))) {
      for (let i = 0; i < L.crit.ducks.length; i++) {
        const d = L.crit.ducks[i]
        const a = d.ph + t * d.w
        const dir = d.w > 0 ? 1 : -1
        _o.position.set(d.cx + Math.cos(a) * d.r, d.cy + 0.012 * Math.sin(t * 2.3 + d.ph), d.cz + Math.sin(a) * d.r)
        _o.rotation.set(0, Math.atan2(-Math.cos(a) * dir, -Math.sin(a) * dir), 0)
        _o.scale.setScalar(1.1)
        _o.updateMatrix()
        ducks.setMatrixAt(i, _o.matrix)
      }
      ducks.instanceMatrix.needsUpdate = true
    }
    const hens = henRef.current
    if (hens && (first || near(L.crit.chickens[0].x, L.crit.chickens[0].z))) {
      for (let i = 0; i < L.crit.chickens.length; i++) {
        const h = L.crit.chickens[i]
        const peck = Math.max(0, Math.sin(t * 2.6 + h.ph)) ** 6
        _o.position.set(h.x, h.y, h.z)
        _o.rotation.set(0, h.yaw + 0.6 * Math.sin(t * 0.37 + h.ph), -0.75 * peck, 'YXZ')
        _o.scale.setScalar(1)
        _o.updateMatrix()
        hens.setMatrixAt(i, _o.matrix)
        if (first) hens.setColorAt(i, _c.set(h.russet ? '#c47a4a' : '#ffffff'))
      }
      hens.instanceMatrix.needsUpdate = true
      if (first && hens.instanceColor) hens.instanceColor.needsUpdate = true
    }
    const heads = headRef.current
    if (heads && (first || near(L.crit.horseHeads[0].x, L.crit.horseHeads[0].z))) {
      for (let i = 0; i < L.crit.horseHeads.length; i++) {
        const h = L.crit.horseHeads[i]
        const nod = 0.5 + 0.5 * Math.sin(t * (0.7 + i * 0.25) + h.ph)
        _o.position.set(h.x, h.y, h.z)
        _o.rotation.set(0, h.yaw, -0.15 - 0.85 * nod * nod * (i ? 0.4 : 1), 'YXZ')
        _o.scale.setScalar(1)
        _o.updateMatrix()
        heads.setMatrixAt(i, _o.matrix)
      }
      heads.instanceMatrix.needsUpdate = true
    }
    const puffs = puffRef.current
    if (puffs) updateSmoke(puffs, marks.smoke, PUFFS, t, cam.hideSmoke)
  })

  return (
    <group name="mill-sector">
      {FAMILIES.map((f) => {
        if (f === 'furrow' || !L.items[f].length) return null
        const o = OPTS[f] ?? {}
        return <PropInstances key={f} name={o.name ?? f} prop={props[f]} items={L.items[f]} castShadow={!!o.shadow} cull={o.cull} cell={o.cell} />
      })}
      <InstancedProps name="furrows" geometry={strip} material={furrowMaterial()} items={L.items.furrow} />
      <mesh name="ice" geometry={L.ice} material={iceMaterial()} receiveShadow />
      <mesh name="ruts" geometry={L.ruts} material={decalMaterial()} receiveShadow />

      {Object.entries(marks.groups).map(([name, b]) => (
        <Group key={name} name={name} b={b} shadow={name !== 'vignettes' && name !== 'downs'} bareName={name === 'covered-bridge' ? 'air-covered-bridge-inner' : undefined} />
      ))}
      {marks.sails.map((s, i) => (
        <group key={i} name="air-sails" position={s.hub} rotation={[-0.12, s.yaw, 0, 'YXZ']} scale={s.scale}>
          <mesh
            ref={(m) => {
              sailRefs.current[i] = m
            }}
            geometry={s.prop.solid!}
            material={propMaterial()}
            castShadow={i === 0}
          />
        </group>
      ))}

      <instancedMesh name="sheep" ref={sheepRef} args={[critterGeo.sheep, propMaterial(), L.crit.sheep.length]} frustumCulled={false} receiveShadow />
      <instancedMesh name="air-crows" ref={crowRef} args={[critterGeo.crow, propMaterialBare(), L.crit.crowsCircle.length]} frustumCulled={false} />
      <instancedMesh name="ducks" ref={duckRef} args={[critterGeo.duck, propMaterialBare(), L.crit.ducks.length]} frustumCulled={false} />
      <instancedMesh name="chickens" ref={henRef} args={[critterGeo.chicken, propMaterialBare(), L.crit.chickens.length]} frustumCulled={false} />
      <instancedMesh name="air-horse-heads" ref={headRef} args={[critterGeo.head, propMaterialBare(), L.crit.horseHeads.length]} frustumCulled={false} />
      <instancedMesh name="air-smoke" ref={puffRef} args={[critterGeo.puff, smokeMaterial(), marks.smoke.length * PUFFS]} frustumCulled={false} />

      {[0, Math.PI].map((turn, i) => (
        <Text
          key={i}
          name="air-gateway-sign"
          font={FONT_DISPLAY}
          fontSize={0.46}
          letterSpacing={0.06}
          color="#f6e7c4"
          outlineWidth={0.012}
          outlineColor="#3a2414"
          anchorX="center"
          anchorY="middle"
          position={[marks.board.pos[0] + Math.sin(marks.board.yaw + turn) * 0.08, marks.board.pos[1], marks.board.pos[2] + Math.cos(marks.board.yaw + turn) * 0.08]}
          rotation={[0, marks.board.yaw + turn, 0]}
        >
          Riverlands
        </Text>
      ))}

      <Colliders shapes={shapes} />
      {/* the sled run down from the hills to Elsewhere (sled.md): its ribbon and colliders now, the rest near it */}
      <SledCourse />
    </group>
  )
}
