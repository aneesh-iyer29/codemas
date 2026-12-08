/**
 * What moves in the ski sector (all driven by the sector's single frame loop, see anim.tsx): ibex bobbing
 * their heads on the ridge rocks, ravens wheeling over the mountain, the St. Bernard wagging its tail by the
 * first-aid hut, a snow hare darting around a knoll, spray plumes from the snow cannons and chimney smoke.
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { groundHeight } from '../../shape'
import { buildProp, type Part, propMaterial, PropInstances, PropMesh } from '../scatter'
import { useTick } from './anim'
import { ball, box, C, cone, cyl, rod } from './parts'
import { CANNON_MOUTH } from './props'
import { gloveProp, placesData } from './places'
import { runsData } from './runs'
import { P } from './layout'
import { flakeMaterial, puffGeometry, SMOKE_PUFFS, softPuffMaterial, WIND, writeSmoke } from './puff'

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}

// ---------------------------------------------------------------------------------------------------------
// Critter props

const IBEX = '#8b7457', IBEX_DARK = '#5c4a36', HORN = '#4a3f33'
const ibexBodyProp = lazy(() =>
  buildProp([
    ball([0.3, 0.32, 0.55], IBEX, [0, 0.86, 0]),
    ball([0.24, 0.2, 0.4], '#d9cdb8', [0, 0.72, 0.02]),
    ...[
      [0.15, 0.36],
      [-0.15, 0.36],
      [0.15, -0.38],
      [-0.15, -0.38],
    ].map(([x, z]) => box([0.09, 0.78, 0.1], IBEX_DARK, [x, 0.38, z])),
    rod([0, 1.0, 0.36], [0, 1.32, 0.56], 0.11, IBEX, 6),
    ball([0.06, 0.08, 0.06], IBEX_DARK, [0, 0.98, -0.52]),
  ]),
)
/** Ibex head, pivoting at the top of its neck (the origin), muzzle toward +Z. */
const ibexHeadProp = lazy(() => {
  const parts: Part[] = [ball([0.12, 0.13, 0.22], IBEX, [0, 0.03, 0.14]), ball([0.07, 0.06, 0.07], IBEX_DARK, [0, -0.02, 0.32]), cone(0.04, 0.14, IBEX_DARK, [0, -0.13, 0.22], [Math.PI, 0, 0], 4)]
  for (const s of [-1, 1]) {
    const pts: [number, number, number][] = [
      [s * 0.06, 0.12, 0.08],
      [s * 0.09, 0.36, -0.02],
      [s * 0.11, 0.5, -0.24],
      [s * 0.11, 0.44, -0.46],
    ]
    for (let i = 0; i < pts.length - 1; i++) parts.push(rod(pts[i], pts[i + 1], 0.045 - i * 0.01, HORN, 5))
    parts.push(box([0.12, 0.04, 0.06], IBEX, [s * 0.13, 0.1, 0.05], [0, 0, s * 0.5]))
  }
  return buildProp(parts)
})
const ravenProp = lazy(() =>
  buildProp([
    ball([0.13, 0.11, 0.32], '#1b1c22', [0, 0, 0]),
    ball(0.1, '#1b1c22', [0, 0.05, 0.3]),
    cone(0.04, 0.14, '#3a3a40', [0, 0.04, 0.44], [Math.PI / 2, 0, 0], 4),
    box([0.62, 0.03, 0.26], '#22232a', [0.34, 0.06, 0], [0, 0, 0.32]),
    box([0.62, 0.03, 0.26], '#22232a', [-0.34, 0.06, 0], [0, 0, -0.32]),
    box([0.18, 0.03, 0.22], '#22232a', [0, 0, -0.38]),
  ]),
)
const DOG_W = '#f4efe6', DOG_B = '#8a4b25', DOG_D = '#3b2416'
const dogProp = lazy(() =>
  buildProp([
    ball([0.3, 0.3, 0.55], DOG_W, [0, 0.62, 0]),
    ball([0.26, 0.2, 0.36], DOG_B, [0, 0.8, -0.1]),
    ...[
      [0.16, 0.34],
      [-0.16, 0.34],
      [0.16, -0.34],
      [-0.16, -0.34],
    ].map(([x, z]) => cyl(0.07, 0.48, DOG_W, [x, 0.24, z], [0, 0, 0], 6)),
    ball(0.21, DOG_W, [0, 0.98, 0.58]),
    ball([0.17, 0.13, 0.14], DOG_B, [0, 1.06, 0.55]),
    box([0.17, 0.13, 0.18], DOG_W, [0, 0.9, 0.78]),
    ball(0.045, DOG_D, [0, 0.95, 0.88]),
    box([0.08, 0.2, 0.12], DOG_B, [0.19, 0.95, 0.55], [0, 0, 0.3]),
    box([0.08, 0.2, 0.12], DOG_B, [-0.19, 0.95, 0.55], [0, 0, -0.3]),
    cyl(0.085, 0.2, DOG_B, [0, 0.7, 0.72], [0, 0, Math.PI / 2], 8),
    cyl(0.088, 0.03, C.steelLight, [0.06, 0.7, 0.72], [0, 0, Math.PI / 2], 8),
    cyl(0.088, 0.03, C.steelLight, [-0.06, 0.7, 0.72], [0, 0, Math.PI / 2], 8),
    box([0.3, 0.05, 0.05], C.red, [0, 0.8, 0.62]),
  ]),
)
const dogTailProp = lazy(() => buildProp([rod([0, 0, 0], [0, 0.22, -0.32], 0.05, DOG_B, 5), ball(0.06, DOG_W, [0, 0.24, -0.35])]))
const hareProp = lazy(() =>
  buildProp([
    ball([0.15, 0.14, 0.24], '#f7f9fd', [0, 0.17, 0]),
    ball(0.1, '#f7f9fd', [0, 0.28, 0.19]),
    box([0.035, 0.2, 0.07], '#f2f4f8', [0.04, 0.45, 0.15], [-0.2, 0, 0.12]),
    box([0.035, 0.2, 0.07], '#f2f4f8', [-0.04, 0.45, 0.15], [-0.2, 0, -0.12]),
    box([0.036, 0.05, 0.072], C.black, [0.045, 0.56, 0.13], [-0.2, 0, 0.12]),
    box([0.036, 0.05, 0.072], C.black, [-0.045, 0.56, 0.13], [-0.2, 0, -0.12]),
    ball(0.025, C.black, [0, 0.29, 0.29]),
  ]),
)

// ---------------------------------------------------------------------------------------------------------

/** One instanced mesh whose matrices a tick rewrites. */
function useInstanced() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const o = useMemo(() => {
    const ob = new THREE.Object3D()
    ob.rotation.order = 'YXZ'
    return ob
  }, [])
  return { ref, o }
}

function Ibex() {
  const { ibex } = placesData()
  const { ref, o } = useInstanced()
  const body = useMemo(() => ibex.map((p) => ({ x: p.x, y: p.y - 0.05, z: p.z, ry: p.yaw })), [ibex])
  const head = ibexHeadProp()
  useTick((t, _dt, cam) => {
    const m = ref.current
    if (!m) return
    let near = false
    for (let i = 0; i < ibex.length; i++) if ((cam.x - ibex[i].x) ** 2 + (cam.z - ibex[i].z) ** 2 < 260 * 260) near = true
    if (!near && m.userData.done) return
    for (let i = 0; i < ibex.length; i++) {
      const p = ibex[i]
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
      o.position.set(p.x + 0.56 * s, p.y - 0.05 + 1.32, p.z + 0.56 * c)
      const bob = Math.max(0, Math.sin(t * 0.7 + i * 2.1)) ** 3
      o.rotation.set(0.15 + bob * 0.9 + 0.05 * Math.sin(t * 3 + i), p.yaw + 0.3 * Math.sin(t * 0.33 + i * 1.7), 0)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    if (!m.userData.done) {
      m.computeBoundingSphere()
      m.userData.done = true
    }
  })
  return (
    <group name="ibex">
      <PropInstances name="ibex-body" prop={ibexBodyProp()} items={body} />
      <instancedMesh name="air-ibex-heads" ref={ref} args={[head.solid!, propMaterial(), ibex.length]} frustumCulled={false} />
    </group>
  )
}

const RAVENS = [
  { c: P(500, -30), h: 46, rad: 38, sp: 0.21, ph: 0 },
  { c: P(500, -30), h: 52, rad: 30, sp: 0.24, ph: 2.1 },
  { c: P(520, 60), h: 44, rad: 42, sp: -0.18, ph: 4.0 },
  { c: P(210, -10), h: 26, rad: 26, sp: 0.26, ph: 1.0 },
  { c: P(214, -6), h: 30, rad: 20, sp: -0.3, ph: 3.3 },
]
function Ravens() {
  const { ref, o } = useInstanced()
  const prop = ravenProp()
  useTick((t, _dt, cam) => {
    const m = ref.current
    if (!m) return
    for (let i = 0; i < RAVENS.length; i++) {
      const b = RAVENS[i]
      const far = (cam.x - b.c.x) ** 2 + (cam.z - b.c.z) ** 2 > 420 * 420
      if (far && m.userData.done) continue
      const a = t * b.sp + b.ph
      const x = b.c.x + Math.cos(a) * b.rad, z = b.c.z + Math.sin(a) * b.rad
      o.position.set(x, b.c.y + b.h + 2.5 * Math.sin(t * 0.5 + i), z)
      const dir = b.sp > 0 ? 1 : -1
      o.rotation.set(0, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), -0.35 * dir)
      const flap = 1 + 0.55 * Math.sin(t * (6 + i) + i) * (Math.sin(t * 0.4 + i) > 0.2 ? 1 : 0.15)
      o.scale.set(1.7, 1.7 * flap, 1.7)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    if (!m.userData.done) {
      m.computeBoundingSphere()
      m.userData.done = true
    }
  })
  return <instancedMesh name="air-ravens" ref={ref} args={[prop.solid!, propMaterial(), RAVENS.length]} frustumCulled={false} />
}

function Dog() {
  const { dog } = placesData()
  const tail = useRef<THREE.Mesh>(null)
  const tp = dogTailProp()
  useTick((t, _dt, cam) => {
    if (!tail.current || (cam.x - dog.x) ** 2 + (cam.z - dog.z) ** 2 > 200 * 200) return
    tail.current.rotation.y = Math.sin(t * 9) * 0.6
  })
  const c = Math.cos(dog.yaw), s = Math.sin(dog.yaw)
  return (
    <group name="dog">
      <PropMesh name="st-bernard" prop={dogProp()} position={[dog.x, dog.y - 0.04, dog.z]} rotation={[0, dog.yaw, 0]} castShadow={false} />
      <group position={[dog.x - 0.55 * s, dog.y - 0.04 + 0.74, dog.z - 0.55 * c]} rotation={[0, dog.yaw, 0]}>
        <mesh name="air-dog-tail" ref={tail} geometry={tp.solid!} material={propMaterial()} />
      </group>
    </group>
  )
}

function Hare() {
  const ref = useRef<THREE.Mesh>(null)
  const prop = hareProp()
  const c = useMemo(() => P(300, 68), [])
  useTick((t, _dt, cam) => {
    const m = ref.current
    if (!m || (cam.x - c.x) ** 2 + (cam.z - c.z) ** 2 > 220 * 220) return
    // dash, pause, dash: progress along an oval around the knoll
    const cyc = t * 0.16
    const k = Math.floor(cyc), f = cyc - k
    const prog = k + (f < 0.55 ? 0.5 - 0.5 * Math.cos((f / 0.55) * Math.PI) : 1)
    const a = prog * 1.9
    const x = c.x + Math.cos(a) * 9, z = c.z + Math.sin(a) * 6
    const moving = f < 0.55
    const hop = moving ? Math.abs(Math.sin(t * 11)) * 0.35 : 0
    m.position.set(x, groundHeight(x, z) + hop - 0.02, z)
    m.rotation.y = Math.atan2(-Math.sin(a) * 9, Math.cos(a) * 6) + (moving ? 0 : 0.6 * Math.sin(t * 2))
  })
  return <mesh name="air-hare" ref={ref} geometry={prop.solid!} material={propMaterial()} scale={1.25} position={[c.x, c.y, c.z]} />
}

/** Per-flake random numbers in [0, 1), the same on every load. */
const seed = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

const FLAKES = 120, MIST = 3
const smooth01 = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/**
 * Snow-cannon jets: an arc of opaque round flakes per cannon (one Points draw), dense at the nozzle and
 * fanning out as it falls, with soft mist round the nozzle; and the huts' chimney smoke. The mist and the
 * smoke share one instanced mesh with per-instance colour and alpha.
 */
function Puffs() {
  const { cannons } = runsData()
  const { chimneys } = placesData()
  const sprays = useMemo(() => {
    const v = new THREE.Vector3()
    return cannons.slice(0, 6).map((cn) => {
      const e = new THREE.Euler(0, cn.yaw, 0)
      const mouth = v.set(...CANNON_MOUTH).applyEuler(e)
      const dir = new THREE.Vector3(0, Math.sin(0.42), Math.cos(0.42)).applyEuler(e)
      return { x: cn.x + mouth.x, y: cn.y + mouth.y, z: cn.z + mouth.z, dx: dir.x, dy: dir.y, dz: dir.z, sx: Math.cos(cn.yaw), sz: -Math.sin(cn.yaw), yaw: cn.yaw }
    })
  }, [cannons])
  const nMist = sprays.length * MIST
  const nPuff = Math.max(1, nMist + chimneys.length * SMOKE_PUFFS)
  const geo = useMemo(() => puffGeometry(nPuff), [nPuff])
  const mat = useMemo(() => softPuffMaterial('#ffffff', 0.85), [])
  const flakeMat = useMemo(() => flakeMaterial('#f7f9ff', 0.17), [])
  const flakeGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.max(1, sprays.length * FLAKES) * 3), 3).setUsage(THREE.DynamicDrawUsage))
    return g
  }, [sprays])
  const seeds = useMemo(() => Float32Array.from({ length: sprays.length * FLAKES * 3 }, (_, i) => seed(i)), [sprays])
  const puffs = useRef<THREE.InstancedMesh>(null)
  const state = useMemo(() => ({ hidden: false }), [])
  const o = useMemo(() => {
    const ob = new THREE.Object3D()
    ob.rotation.order = 'YXZ'
    return ob
  }, [])
  useLayoutEffect(() => {
    const m = puffs.current
    if (!m) return
    const mist = new THREE.Color('#f6f9ff'), smoke = new THREE.Color('#b9bdc8')
    for (let i = 0; i < nPuff; i++) m.setColorAt(i, i < nMist ? mist : smoke)
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [nMist, nPuff])
  useTick((t, _dt, cam) => {
    const m = puffs.current
    if (!m) return
    // nobody near any cannon or chimney: collapse everything once, then skip the work entirely
    let near = false
    for (let j = 0; j < sprays.length && !near; j++) near = (cam.x - sprays[j].x) ** 2 + (cam.z - sprays[j].z) ** 2 < 300 * 300
    for (let j = 0; j < chimneys.length && !near; j++) near = (cam.x - chimneys[j].x) ** 2 + (cam.z - chimneys[j].z) ** 2 < 320 * 320
    if (!near && state.hidden) return
    state.hidden = !near
    const alpha = geo.attributes.aAlpha as THREE.InstancedBufferAttribute
    const al = alpha.array as Float32Array
    const pos = flakeGeo.attributes.position as THREE.BufferAttribute
    const arr = pos.array as Float32Array
    for (let j = 0; j < sprays.length; j++) {
      const s = sprays[j]
      const far = (cam.x - s.x) ** 2 + (cam.z - s.z) ** 2 > 300 * 300
      for (let k = 0; k < FLAKES; k++) {
        const q = (j * FLAKES + k) * 3
        if (far) {
          arr[q + 1] = -1000
          continue
        }
        // f^1.5 packs the flakes into the first few metres; the jet starts as a tight core and fans out
        const f = (t * 0.5 + seeds[q]) % 1
        const d = 0.25 + Math.pow(f, 1.5) * (8.5 + 4 * seeds[q + 1])
        const fan = 0.1 + 2.8 * Math.pow(f, 1.3)
        const lat = (seeds[q + 1] - 0.5) * fan + Math.sin(t * 3 + k) * 0.12 * f
        const up = (seeds[q + 2] - 0.5) * 0.6 * fan - 5 * f * f
        arr[q] = s.x + s.dx * d + s.sx * lat
        arr[q + 1] = s.y + s.dy * d + up
        arr[q + 2] = s.z + s.dz * d + s.sz * lat
      }
      for (let k = 0; k < MIST; k++) {
        const i = j * MIST + k
        const f = (t * 0.7 + k / MIST + j * 0.13) % 1
        const d = 0.5 + f * 5
        const r = far ? 0 : (0.3 + 0.7 * f) * (1 - f * f * f)
        o.position.set(s.x + s.dx * d + Math.sin(i * 7 + t) * 0.2 * f, s.y + s.dy * d - 0.8 * f * f, s.z + s.dz * d + Math.cos(i * 5 + t) * 0.2 * f)
        o.rotation.set(-0.42 * (1 - f), s.yaw, 0)
        o.scale.set(r, r * 0.85, r * 1.5)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
        al[i] = far ? 0 : smooth01(0, 0.12, f) * (1 - smooth01(0.45, 1, f))
      }
    }
    for (let j = 0; j < chimneys.length; j++) {
      const c = chimneys[j]
      const far = (cam.x - c.x) ** 2 + (cam.z - c.z) ** 2 > 320 * 320
      writeSmoke(m, al, nMist + j * SMOKE_PUFFS, c.x, c.y, c.z, WIND.x, WIND.z, t, j * 3.7 + 1, far, o)
    }
    m.instanceMatrix.needsUpdate = true
    alpha.needsUpdate = true
    pos.needsUpdate = true
  })
  return (
    <group name="air-puffs">
      <instancedMesh ref={puffs} args={[geo, mat, nPuff]} frustumCulled={false} />
      <points name="air-spray" geometry={flakeGeo} material={flakeMat} frustumCulled={false} />
    </group>
  )
}

function Glove() {
  const { glove } = placesData()
  return <PropMesh name="air-glove" prop={gloveProp()} position={[glove.x, glove.y, glove.z]} rotation={[0.2, 0.8, 0.3]} castShadow={false} />
}

export function Alive() {
  return (
    <group name="alive">
      <Ibex />
      <Ravens />
      <Dog />
      <Hare />
      <Puffs />
      <Glove />
    </group>
  )
}
