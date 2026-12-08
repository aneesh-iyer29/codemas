/**
 * The Frost Kingdom's animals: arctic foxes trotting loops, penguins sliding down their hill on their bellies and
 * waddling back up, a white stag with glowing antlers pacing the upper terraces, snowy owls perched on the arch
 * and the banners (and three more wheeling over the court, the labyrinth and the arch), and a flock of snow
 * buntings circling the Crystal Spires. One `update` per frame from the sector's loop; each group sleeps while
 * the camera is more than 250 m away. Matrices only: ~30 per frame.
 */
import { type RefObject, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { glowMaterial, type Item, propMaterialBare, type Prop } from '../scatter'
import { bag, block, box, cone, cyl, octa, sphere } from './geo'
import { meshY } from './util'
import type { Layout } from './layout'

// ---------------------------------------------------------------------------------------------------------
// Bodies (local +Z forward, feet at y = 0)

function foxProp(): Prop {
  const b = bag()
  const fur = '#f4f7fc', shade = '#dbe3ee', ink = '#1d2430'
  b.add(sphere(1, 10, 8), fur, { pos: [0, 0.36, 0], scale: [0.17, 0.17, 0.36], top: '#ffffff' })
  b.add(sphere(1, 10, 8), fur, { pos: [0, 0.4, 0.24], scale: [0.15, 0.17, 0.17] })
  b.add(sphere(1, 10, 8), fur, { pos: [0, 0.54, 0.42], scale: [0.13, 0.12, 0.14] })
  b.add(cone(1, 1, 6), fur, { pos: [0, 0.5, 0.58], rot: [Math.PI / 2, 0, 0], scale: [0.065, 0.17, 0.065] })
  b.add(sphere(0.026, 6, 5), ink, { pos: [0, 0.5, 0.665] })
  for (const x of [-0.07, 0.07]) {
    b.add(cone(0.05, 0.13, 4), fur, { pos: [x, 0.67, 0.39], rot: [0, 0, x * -2.4] })
    b.add(sphere(0.022, 6, 5), ink, { pos: [x * 0.8, 0.57, 0.53] })
  }
  for (const [x, z] of [[-0.08, 0.22], [0.08, 0.22], [-0.08, -0.2], [0.08, -0.2]]) b.add(cyl(0.032, 0.028, 0.32, 5), shade, { pos: [x, 0.16, z] })
  b.add(sphere(1, 10, 8), fur, { pos: [0, 0.42, -0.5], rot: [-0.55, 0, 0], scale: [0.11, 0.11, 0.3], top: '#ffffff' })
  return b.prop()
}

function penguinProp(): Prop {
  const b = bag()
  const ink = '#1f2a3a', belly = '#f6f8fb', gold = '#f2b13c', beak = '#f08a2a'
  b.add(sphere(1, 12, 9), ink, { pos: [0, 0.31, -0.01], scale: [0.2, 0.31, 0.18] })
  b.add(sphere(1, 12, 9), belly, { pos: [0, 0.29, 0.06], scale: [0.17, 0.27, 0.13] })
  b.add(sphere(0.13, 10, 8), ink, { pos: [0, 0.63, 0] })
  for (const x of [-0.075, 0.075]) {
    b.add(sphere(0.045, 6, 5), gold, { pos: [x, 0.6, 0.07], scale: [0.6, 1, 0.6] })
    b.add(sphere(0.018, 5, 4), '#ffffff', { pos: [x * 0.7, 0.67, 0.11] })
    b.add(box(0.03, 0.22, 0.09), ink, { pos: [x * 2.7, 0.37, 0], rot: [0, 0, x * 3.2] })
    b.add(block(0.08, 0.03, 0.12), beak, { pos: [x, 0, 0.06] })
  }
  b.add(cone(0.03, 0.13, 5), beak, { pos: [0, 0.61, 0.15], rot: [Math.PI / 2, 0, 0] })
  return b.prop()
}

function stagProp(): Prop {
  const b = bag()
  const coat = '#f2f5fb', shade = '#d8e0ec', hoof = '#5a6474'
  b.add(sphere(1, 12, 9), coat, { pos: [0, 1.25, 0], scale: [0.32, 0.36, 0.75], top: '#ffffff' })
  b.add(cyl(0.12, 0.19, 0.7, 7), coat, { pos: [0, 1.6, 0.6], rot: [0.62, 0, 0] })
  b.add(sphere(1, 10, 8), coat, { pos: [0, 1.95, 0.86], rot: [0.35, 0, 0], scale: [0.13, 0.14, 0.27] })
  b.add(sphere(0.05, 6, 5), hoof, { pos: [0, 1.88, 1.1] })
  for (const x of [-0.11, 0.11]) {
    b.add(cone(0.05, 0.18, 4), coat, { pos: [x * 1.3, 2.04, 0.76], rot: [0, 0, -x * 9] })
    b.add(sphere(0.022, 5, 4), '#20283a', { pos: [x * 0.95, 2.0, 0.95] })
  }
  for (const [x, z] of [[-0.17, 0.48], [0.17, 0.48], [-0.17, -0.5], [0.17, -0.5]]) {
    b.add(cyl(0.05, 0.075, 1.0, 6), shade, { pos: [x, 0.55, z], top: coat })
    b.add(cyl(0.055, 0.06, 0.08, 6), hoof, { pos: [x, 0.04, z] })
  }
  b.add(sphere(0.09, 6, 5), '#ffffff', { pos: [0, 1.4, -0.74] })
  // antlers of pale glowing ice
  for (const side of [-1, 1]) {
    const x0 = side * 0.09
    b.add(cyl(0.022, 0.034, 0.75, 5), '#bfefff', { pos: [x0 + side * 0.18, 2.36, 0.72], rot: [-0.25, 0, -side * 0.5], glow: true, intensity: 1.5 })
    for (let k = 0; k < 3; k++) b.add(cone(0.022, 0.34, 4), '#d8f7ff', { pos: [x0 + side * (0.12 + k * 0.1), 2.3 + k * 0.17, 0.74 - k * 0.04], rot: [-0.5, 0, -side * (0.1 + k * 0.25)], glow: true, intensity: 1.5 })
  }
  return b.prop()
}

function owlProp(): Prop {
  const b = bag()
  const white = '#f6f8fc', fleck = '#8e98a8'
  b.add(sphere(1, 10, 8), white, { pos: [0, 0.27, 0], scale: [0.19, 0.26, 0.18], top: '#ffffff' })
  b.add(sphere(0.15, 10, 8), white, { pos: [0, 0.6, 0.01] })
  for (let i = 0; i < 6; i++) b.add(octa(0.025), fleck, { pos: [(i % 3 - 1) * 0.08, 0.2 + Math.floor(i / 3) * 0.1, -0.17 + (i % 2) * 0.01] })
  for (const x of [-0.055, 0.055]) b.add(sphere(0.032, 6, 5), '#ffd23a', { pos: [x, 0.63, 0.13], glow: true, intensity: 1.4 })
  b.add(cone(0.02, 0.05, 4), '#3a3f4a', { pos: [0, 0.58, 0.15], rot: [Math.PI / 2 + 0.4, 0, 0] })
  for (const x of [-0.06, 0.06]) b.add(sphere(0.035, 5, 4), '#e6eaf2', { pos: [x, 0.02, 0.05] })
  return b.prop()
}
function owlFlyProp(): Prop {
  const b = bag()
  b.add(sphere(1, 10, 8), '#f6f8fc', { scale: [0.17, 0.15, 0.3], top: '#ffffff' })
  b.add(sphere(0.13, 10, 8), '#f6f8fc', { pos: [0, 0.05, 0.27] })
  b.add(cone(0.1, 0.22, 5), '#eef2f8', { pos: [0, 0, -0.32], rot: [-Math.PI / 2, 0, 0], scale: [1.4, 1, 0.4] })
  for (const x of [-0.05, 0.05]) b.add(sphere(0.028, 6, 5), '#ffd23a', { pos: [x, 0.08, 0.38], glow: true, intensity: 1.4 })
  return b.prop()
}
/** One wing (extends along +X from the shoulder; mirrored by a half turn for the other side). */
function wingProp(): Prop {
  const b = bag()
  b.add(box(0.62, 0.035, 0.3), '#f4f6fb', { pos: [0.31, 0, 0], top: '#ffffff' })
  b.add(box(0.36, 0.03, 0.22), '#e8edf5', { pos: [0.78, 0, -0.03], rot: [0, 0.18, 0] })
  for (let i = 0; i < 3; i++) b.add(box(0.05, 0.03, 0.05), '#8e98a8', { pos: [0.3 + i * 0.22, 0.02, 0.05] })
  return b.prop()
}
function buntingProp(): Prop {
  const b = bag()
  b.add(sphere(1, 8, 6), '#f4f6fa', { scale: [0.07, 0.065, 0.12] })
  b.add(sphere(0.05, 8, 6), '#f4f6fa', { pos: [0, 0.03, 0.1] })
  b.add(cone(0.015, 0.04, 4), '#e2a04a', { pos: [0, 0.03, 0.16], rot: [Math.PI / 2, 0, 0] })
  for (const s of [-1, 1]) {
    b.add(box(0.22, 0.012, 0.08), '#f8f8fa', { pos: [s * 0.13, 0.02, 0], rot: [0, 0, s * 0.35] })
    b.add(box(0.08, 0.012, 0.075), '#2a2f38', { pos: [s * 0.26, 0.06, -0.005], rot: [0, 0, s * 0.35] })
  }
  b.add(box(0.06, 0.012, 0.12), '#2a2f38', { pos: [0, 0, -0.14] })
  return b.prop()
}

// ---------------------------------------------------------------------------------------------------------

type Mesh = THREE.InstancedMesh | null
const _o = new THREE.Object3D()
const _m = new THREE.Matrix4()
const _w = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _v = new THREE.Vector3()
const _s = new THREE.Vector3(1, 1, 1)

// the camera's ground position for this frame (set once at the top of update, read by near())
let _camX = 0
let _camZ = 0
const near = (x: number, z: number, r = 250) => (_camX - x) ** 2 + (_camZ - z) ** 2 < r * r

function setAt(mesh: Mesh, i: number, x: number, y: number, z: number, yaw: number, pitch = 0, roll = 0, s = 1) {
  if (!mesh) return
  _o.position.set(x, y, z)
  _o.rotation.set(pitch, yaw, roll, 'YXZ')
  _o.scale.setScalar(s)
  _o.updateMatrix()
  mesh.setMatrixAt(i, _o.matrix)
}

function Herd({ prop, count, name, refs, shadow = false }: { prop: Prop; count: number; name: string; refs: { solid: RefObject<Mesh>; glow: RefObject<Mesh> }; shadow?: boolean }) {
  return (
    <group name={name}>
      {prop.solid && <instancedMesh ref={refs.solid} args={[prop.solid, propMaterialBare(), count]} castShadow={shadow} receiveShadow />}
      {prop.glow && <instancedMesh ref={refs.glow} args={[prop.glow, glowMaterial(), count]} />}
    </group>
  )
}

const useRefs = () => ({ solid: useRef<Mesh>(null), glow: useRef<Mesh>(null) })

/** The critters and their per-frame update. */
export function useCritters(L: Layout) {
  const props = useMemo(() => ({ fox: foxProp(), penguin: penguinProp(), stag: stagProp(), owl: owlProp(), owlFly: owlFlyProp(), wing: wingProp(), bunting: buntingProp() }), [])
  const fox = useRefs(), penguin = useRefs(), stag = useRefs(), owl = useRefs(), owlFly = useRefs(), wing = useRefs(), bunting = useRefs()
  const N_PENGUIN = 7, N_BUNTING = 9
  const perched: Item[] = useMemo(() => L.perches.map((p) => ({ x: p.x, y: p.y, z: p.z, ry: p.ry })), [L])
  // the penguins' two lanes: down the slide on their bellies, back up beside it on foot
  const lanes = useMemo(() => {
    const { top, end } = L.penguin
    const dx = end[0] - top[0], dz = end[1] - top[1]
    const len = Math.hypot(dx, dz)
    const ux = dx / len, uz = dz / len
    return { top, end, len, ux, uz, px: -uz, pz: ux }
  }, [L])
  const stagLen = useMemo(() => {
    let s = 0
    const seg: number[] = []
    for (let i = 0; i < L.stagPath.length - 1; i++) {
      const [ax, az] = L.stagPath[i], [bx, bz] = L.stagPath[i + 1]
      const d = Math.hypot(bx - ax, bz - az)
      seg.push(d)
      s += d
    }
    return { total: s, seg }
  }, [L])

  const node = (
    <group name="air-critters">
      <Herd name="foxes" prop={props.fox} count={L.foxes.length} refs={fox} />
      <Herd name="penguins" prop={props.penguin} count={N_PENGUIN} refs={penguin} />
      <Herd name="stag" prop={props.stag} count={1} refs={stag} />
      <Herd name="air-owls-flying" prop={props.owlFly} count={L.owlsFlying.length} refs={owlFly} />
      <Herd name="air-owl-wings" prop={props.wing} count={L.owlsFlying.length * 2} refs={wing} />
      <Herd name="air-buntings" prop={props.bunting} count={N_BUNTING} refs={bunting} />
      <PerchedOwls prop={props.owl} items={perched} refs={owl} />
    </group>
  )

  const state = useRef({ ready: false })
  const update = (t: number, cam: THREE.Vector3) => {
    const ready = state.current.ready
    _camX = cam.x
    _camZ = cam.z
    // foxes: trotting loops with a little bounce
    if (fox.solid.current) {
      let any = false
      for (let i = 0; i < L.foxes.length; i++) {
        const f = L.foxes[i]
        if (!near(f.x, f.z) && ready) continue
        any = true
        const a = t * (f.speed / f.R) * 1.6 + i * 2.1
        const wob = Math.sin(a * 2.3 + i) * 0.18
        const x = f.x + Math.cos(a) * f.R * (1 + wob * 0.3), z = f.z + Math.sin(a) * f.R * 0.8
        const yaw = Math.atan2(-Math.sin(a) * f.R, Math.cos(a) * f.R * 0.8)
        const hop = Math.abs(Math.sin(t * 7 + i)) * 0.06
        setAt(fox.solid.current, i, x, meshY(x, z) + hop, z, yaw, Math.sin(t * 7 + i) * 0.05)
      }
      if (any) fox.solid.current.instanceMatrix.needsUpdate = true
    }
    // penguins: 9 s down the slide on their bellies, 16 s back up on foot, each out of step
    if (penguin.solid.current && (near(lanes.top[0], lanes.top[1]) || !ready)) {
      const P = 25
      for (let i = 0; i < N_PENGUIN; i++) {
        const ph = ((t + i * (P / N_PENGUIN)) % P + P) % P
        let x: number, z: number, y: number, yaw: number, pitch = 0, roll = 0
        if (ph < 1.4) {
          // belly flop at the top
          const k = ph / 1.4
          x = lanes.top[0] + lanes.px * 0.6
          z = lanes.top[1] + lanes.pz * 0.6
          yaw = Math.atan2(lanes.ux, lanes.uz)
          pitch = k * Math.PI * 0.5
          y = meshY(x, z) + 0.06 + k * 0.12
        } else if (ph < 7) {
          const k = (ph - 1.4) / 5.6
          const d = k * k * 0.6 + k * 0.4
          x = lanes.top[0] + lanes.ux * lanes.len * d + lanes.px * 0.6
          z = lanes.top[1] + lanes.uz * lanes.len * d + lanes.pz * 0.6
          yaw = Math.atan2(lanes.ux, lanes.uz) + Math.sin(ph * 3 + i) * 0.08
          pitch = Math.PI * 0.5
          y = meshY(x, z) + 0.18
        } else if (ph < 8.4) {
          // stand up at the bottom
          const k = (ph - 7) / 1.4
          x = lanes.end[0] + lanes.px * 0.6
          z = lanes.end[1] + lanes.pz * 0.6
          yaw = Math.atan2(lanes.ux, lanes.uz) + k * Math.PI
          pitch = (1 - k) * Math.PI * 0.5
          y = meshY(x, z) + 0.18 * (1 - k)
        } else {
          // waddle back up beside the slide
          const k = (ph - 8.4) / (P - 8.4)
          x = lanes.end[0] - lanes.ux * lanes.len * k + lanes.px * 3.2
          z = lanes.end[1] - lanes.uz * lanes.len * k + lanes.pz * 3.2
          yaw = Math.atan2(-lanes.ux, -lanes.uz)
          roll = Math.sin(t * 9 + i) * 0.16
          y = meshY(x, z) + Math.abs(Math.sin(t * 9 + i)) * 0.03
        }
        setAt(penguin.solid.current, i, x, y, z, yaw, pitch, roll, 1.05 + (i % 3) * 0.08)
      }
      penguin.solid.current.instanceMatrix.needsUpdate = true
    }
    // the stag: slow there-and-back along the terraces, head nodding
    const sp = L.stagPath
    if (stag.solid.current && (near(sp[12][0], sp[12][1], 300) || !ready)) {
      const speed = 0.75
      let s = (t * speed) % (stagLen.total * 2)
      const back = s > stagLen.total
      if (back) s = stagLen.total * 2 - s
      let i = 0
      while (i < stagLen.seg.length - 1 && s > stagLen.seg[i]) s -= stagLen.seg[i++]
      const k = s / stagLen.seg[i]
      const [ax, az] = sp[i], [bx, bz] = sp[i + 1]
      const x = ax + (bx - ax) * k, z = az + (bz - az) * k
      const yaw = Math.atan2(bx - ax, bz - az) + (back ? Math.PI : 0)
      const y = meshY(x, z) + Math.abs(Math.sin(t * 3.2)) * 0.04
      setAt(stag.solid.current, 0, x, y, z, yaw, Math.sin(t * 1.6) * 0.03, 0, 1)
      if (stag.glow.current) {
        stag.solid.current.getMatrixAt(0, _m)
        stag.glow.current.setMatrixAt(0, _m)
        stag.glow.current.instanceMatrix.needsUpdate = true
      }
      stag.solid.current.instanceMatrix.needsUpdate = true
    }
    // flying owls: wide slow circles, wings beating and gliding
    if (owlFly.solid.current && wing.solid.current) {
      for (let i = 0; i < L.owlsFlying.length; i++) {
        const o = L.owlsFlying[i]
        if (!near(o.x, o.z, 300) && ready) continue
        const a = t * (5.5 / o.R) + i * 2.4
        const x = o.x + Math.cos(a) * o.R, z = o.z + Math.sin(a) * o.R
        const y = meshY(o.x, o.z) + o.y + Math.sin(t * 0.7 + i) * 2
        const yaw = Math.atan2(-Math.sin(a), Math.cos(a))
        const bank = -0.28
        _o.position.set(x, y, z)
        _o.rotation.set(0, yaw, bank, 'YXZ')
        _o.scale.setScalar(1.6)
        _o.updateMatrix()
        owlFly.solid.current!.setMatrixAt(i, _o.matrix)
        owlFly.glow.current?.setMatrixAt(i, _o.matrix)
        const beat = Math.sin(t * 2.4 + i) > 0.2 ? Math.sin(t * 9 + i) * 0.55 : 0.08
        for (let side = 0; side < 2; side++) {
          _q.setFromEuler(_e.set(0, side ? Math.PI : 0, beat, 'YZX'))
          _w.compose(_v.set(side ? -0.12 : 0.12, 0.04, 0), _q, _s)
          _m.multiplyMatrices(_o.matrix, _w)
          wing.solid.current!.setMatrixAt(i * 2 + side, _m)
        }
      }
      owlFly.solid.current.instanceMatrix.needsUpdate = true
      if (owlFly.glow.current) owlFly.glow.current.instanceMatrix.needsUpdate = true
      wing.solid.current.instanceMatrix.needsUpdate = true
    }
    // buntings: a loose flock looping round the spires
    const bd = L.birds
    if (bunting.solid.current && (near(bd.x, bd.z, 300) || !ready)) {
      for (let i = 0; i < N_BUNTING; i++) {
        const a = t * 0.55 + i * 0.7 + Math.sin(t * 0.3 + i) * 0.3
        const R = 16 + (i % 3) * 5 + Math.sin(t * 0.8 + i * 1.7) * 3
        const x = bd.x + Math.cos(a) * R, z = bd.z + Math.sin(a) * R
        const y = bd.y + Math.sin(t * 1.3 + i * 0.9) * 4 - (i % 4) * 3
        const yaw = Math.atan2(-Math.sin(a), Math.cos(a))
        const flap = Math.sin(t * 22 + i * 3) > 0 ? 1 : 0.7
        _o.position.set(x, y, z)
        _o.rotation.set(0, yaw, -0.45, 'YXZ')
        _o.scale.set(2.2, 2.2 * flap, 2.2)
        _o.updateMatrix()
        bunting.solid.current.setMatrixAt(i, _o.matrix)
      }
      bunting.solid.current.instanceMatrix.needsUpdate = true
    }
    if (!ready && fox.solid.current && penguin.solid.current) {
      // fixed bounds over each herd's whole range, so frustum culling never loses a moving animal
      const fx = L.foxes.map((f) => [f.x, f.z, f.R + 4] as const)
      bound([fox], fx, 2)
      bound([penguin], [[L.penguin.hill.x, L.penguin.hill.z, 30]], 6)
      bound([stag], L.stagPath.map(([x, z]) => [x, z, 4] as const), 4)
      bound([owlFly, wing], L.owlsFlying.map((o) => [o.x, o.z, o.R + 6] as const), 50)
      bound([bunting], [[bd.x, bd.z, 40]], 50)
      state.current.ready = true
    }
  }
  return { node, update }
}

const _sp = new THREE.Sphere()
const _bx = new THREE.Box3()
/** Give a herd's meshes one bounding sphere around all of its haunts (x, z, radius), `up` m tall. */
function bound(herds: { solid: RefObject<Mesh>; glow: RefObject<Mesh> }[], spots: readonly (readonly [number, number, number])[], up: number) {
  _bx.makeEmpty()
  for (const [x, z, r] of spots) {
    _bx.expandByPoint(_v.set(x - r, meshY(x, z) - 4, z - r))
    _bx.expandByPoint(_v.set(x + r, meshY(x, z) + up + 40, z + r))
  }
  _bx.getBoundingSphere(_sp)
  for (const h of herds)
    for (const m of [h.solid.current, h.glow.current]) if (m) m.boundingSphere = _sp.clone()
}

function PerchedOwls({ prop, items, refs }: { prop: Prop; items: Item[]; refs: { solid: RefObject<Mesh>; glow: RefObject<Mesh> } }) {
  const write = (m: Mesh) => {
    if (!m) return
    items.forEach((it, i) => {
      _o.position.set(it.x, it.y, it.z)
      _o.rotation.set(0, it.ry ?? 0, 0)
      _o.scale.setScalar(1.25)
      _o.updateMatrix()
      m.setMatrixAt(i, _o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }
  if (!items.length) return null
  return (
    <group name="air-owls">
      {prop.solid && (
        <instancedMesh
          ref={(m: THREE.InstancedMesh | null) => {
            refs.solid.current = m
            write(m)
          }}
          args={[prop.solid, propMaterialBare(), items.length]}
          receiveShadow
        />
      )}
      {prop.glow && (
        <instancedMesh
          ref={(m: THREE.InstancedMesh | null) => {
            refs.glow.current = m
            write(m)
          }}
          args={[prop.glow, glowMaterial(), items.length]}
        />
      )}
    </group>
  )
}
