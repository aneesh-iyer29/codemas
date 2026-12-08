/**
 * The wintery centre: the clearing around the tree (r < 104), its ring path and the 12 sector gateways —
 * a Christmas market with string lights, a carousel and a turning Christmas pyramid, a toy train circling the
 * tree, ice sculptures, a promenade of benches and little scenes, robins, pigeons, a dog and two skaters on
 * the pond. Everything is in world coordinates and nothing goes inside r 30 (the tree, presents, ramp).
 * Layout and geometry live in sectors/center/.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { StaticColliders, glowMaterial, propMaterial, propMaterialBare } from './sectors/scatter'
import { FONT_DISPLAY } from './places/kit'
import { buildCentre } from './sectors/center/layout'
import { DETAIL_LAYERS, LAYERS, groundY, iceMaterial, inSight, pavedLift, pavingMaterial, puffMaterial, twinkleMaterial, twinkleTime, wireMaterial, type Baked, type Layer } from './sectors/center/kit'
import { CAROUSEL } from './sectors/center/market'
import { dogLoop, loopLengths, skatePath, walkLoop } from './sectors/center/critters'

const MAT: Record<Layer, () => THREE.Material> = {
  snow: propMaterial,
  bare: propMaterialBare,
  glow: glowMaterial,
  tw: twinkleMaterial,
  ice: iceMaterial,
  dsnow: propMaterial,
  dbare: propMaterialBare,
}
const CASTS: Layer[] = ['snow', 'bare', 'ice']
const LIT: Layer[] = ['snow', 'bare', 'ice', 'dsnow', 'dbare']
const SUFFIX: Record<Layer, string> = { snow: '', bare: '~bare', glow: '~glow', tw: '~tw', ice: '~ice', dsnow: '~clutter', dbare: '~clutter-bare' }

/** a baked group's meshes: `which` picks the main layers or only the small-clutter ones */
function BakedMeshes({ baked, name, shadow, which = 'main' }: { baked: Baked; name: string; shadow: boolean; which?: 'main' | 'detail' | 'all' }) {
  return (
    <>
      {LAYERS.map((L) => {
        const isDetail = DETAIL_LAYERS.includes(L)
        if ((which === 'main' && isDetail) || (which === 'detail' && !isDetail)) return null
        return (baked[L] ?? []).map((g, k) => (
          <mesh key={`${L}${k}`} name={`${name}${SUFFIX[L]}`} geometry={g} material={MAT[L]()} castShadow={shadow && CASTS.includes(L)} receiveShadow={LIT.includes(L)} />
        ))
      })}
    </>
  )
}

const TRAIN_SPEED = 1.7 / 38 // rad/s round the loop
const ROTOR_SPEED = 0.24 // rad/s
const PUFF_LIFE = 3.2
const STEAM_PER = 3
const TRAIN_PUFFS = 6
/** animate only while the camera is within this distance of the tree (spawn is at r 336) */
const FAR = 380 * 380
/** small clutter is hidden beyond this distance from the tree */
const DETAIL_FAR = 185 * 185

const DOG_SPEED = 1.25 // m/s

const _o = new THREE.Object3D()

/** carousel mounts: round the rotor, bobbing up and down */
function placeMounts(im: THREE.InstancedMesh | null, ids: number[], t: number) {
  if (!im) return
  for (let k = 0; k < ids.length; k++) {
    const i = ids[k]
    const a = (i / CAROUSEL.mounts) * Math.PI * 2
    _o.position.set(Math.cos(a) * CAROUSEL.mountR, CAROUSEL.mountY + 0.22 * Math.sin(t * 1.7 + i * 1.9), Math.sin(a) * CAROUSEL.mountR)
    _o.rotation.set(0, Math.PI / 2 - a, 0.08 * Math.cos(t * 1.7 + i * 1.9))
    _o.scale.setScalar(1)
    _o.updateMatrix()
    im.setMatrixAt(k, _o.matrix)
  }
  im.instanceMatrix.needsUpdate = true
}
/** a steam puff's size over its life u (0..1): small at birth, swelling, then shrinking away */
const puffSize = (u: number) => Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.7 * (0.3 + 0.7 * u)

const _v: [number, number, number] = [0, 0, 0]
const _s: [number, number, number, number] = [0, 0, 0, 0]

export function Center() {
  const data = useMemo(buildCentre, [])
  const loop = useMemo(() => {
    const pts = dogLoop()
    return { pts, L: loopLengths(pts) }
  }, [])
  const puffGeo = useMemo(() => new THREE.IcosahedronGeometry(1, 1), [])
  const nPuffs = data.steam.length * STEAM_PER + TRAIN_PUFFS
  const deerAt = useMemo(() => Array.from({ length: CAROUSEL.mounts }, (_, i) => i).filter((i) => i % 3 === 2), [])
  const horseAt = useMemo(() => Array.from({ length: CAROUSEL.mounts }, (_, i) => i).filter((i) => i % 3 !== 2), [])
  // pigeons: where they are now (they flutter away from the dog)
  const flap = useMemo(() => new Float32Array(data.pigeons.length), [data])

  const rotor = useRef<THREE.Group>(null)
  const train = useRef<THREE.Group>(null)
  const horses = useRef<THREE.InstancedMesh>(null)
  const deer = useRef<THREE.InstancedMesh>(null)
  const deerGlow = useRef<THREE.InstancedMesh>(null)
  const robins = useRef<THREE.InstancedMesh>(null)
  const pigeons = useRef<THREE.InstancedMesh>(null)
  const dog = useRef<THREE.Group>(null)
  const tail = useRef<THREE.Group>(null)
  const puffs = useRef<THREE.InstancedMesh>(null)
  const signs = useRef<THREE.Group>(null)
  const wires = useRef<THREE.LineSegments>(null)
  const detail = useRef<THREE.Group>(null)
  const pyramid = useRef<THREE.Group>(null)
  const skaters = useRef<(THREE.Group | null)[]>([])
  // everything instanced is placed at least once, wherever the camera starts (spawn is outside FAR's reach
  // on some screens), so nothing waits at the origin
  const placed = useRef(false)

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    twinkleTime.value = t
    const cam = state.camera.position
    const d2 = cam.x * cam.x + cam.y * cam.y + cam.z * cam.z
    if (signs.current) signs.current.visible = d2 < 150 * 150
    if (wires.current) wires.current.visible = d2 < 125 * 125
    if (detail.current) detail.current.visible = d2 < DETAIL_FAR
    if (d2 > FAR && placed.current) return
    placed.current = true
    // carousel
    if (rotor.current) rotor.current.rotation.y = t * ROTOR_SPEED
    if (pyramid.current) pyramid.current.rotation.y = -t * 0.32
    placeMounts(horses.current, horseAt, t)
    placeMounts(deer.current, deerAt, t)
    placeMounts(deerGlow.current, deerAt, t)
    // train
    if (train.current) train.current.rotation.y = -t * TRAIN_SPEED
    // dog
    walkLoop(loop.pts, loop.L, t * DOG_SPEED, _v)
    const dx = _v[0], dz = _v[2]
    if (dog.current) {
      dog.current.position.set(dx, groundY(dx, dz) + pavedLift(dx, dz) + Math.abs(Math.sin(t * 7.5)) * 0.04, dz)
      dog.current.rotation.y = _v[1]
    }
    if (tail.current) tail.current.rotation.y = Math.sin(t * 11) * 0.55
    // pigeons peck, and flutter up out of the dog's way
    const pg = pigeons.current
    if (pg) {
      const ps = data.pigeons
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i]
        const near = Math.hypot(p[0] - dx, p[2] - dz) < 2.6 ? 1 : 0
        flap[i] += (near - flap[i]) * Math.min(1, dt * (near ? 5 : 0.8))
        const f = flap[i]
        const ph = t * (0.9 + (i % 5) * 0.13) + i * 2.3
        const peck = Math.max(0, Math.sin(ph * 2.1)) ** 6
        const wander = 0.35 * Math.sin(ph * 0.21 + i)
        const ax = p[0] - dx, az = p[2] - dz, al = Math.hypot(ax, az) || 1
        _o.position.set(p[0] + Math.cos(i * 1.7) * wander + (ax / al) * f * 1.6, p[1] + f * 0.65, p[2] + Math.sin(i * 1.7) * wander + (az / al) * f * 1.6)
        _o.rotation.set(peck * 0.65 * (1 - f) - f * 0.3, i * 2.1 + Math.floor(ph * 0.25) * 1.3, 0)
        _o.scale.setScalar(1.1)
        _o.updateMatrix()
        pg.setMatrixAt(i, _o.matrix)
      }
      pg.instanceMatrix.needsUpdate = true
    }
    // robins bob, hop and look about
    const rb = robins.current
    if (rb) {
      const ps = data.perches
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i]
        const ph = t * (1.1 + (i % 4) * 0.17) + i * 1.37
        const hop = Math.max(0, Math.sin(ph * 1.6)) ** 10 * 0.09
        _o.position.set(p[0], p[1] + hop, p[2])
        _o.rotation.set(-0.15 + Math.max(0, Math.sin(ph * 0.9 + 1)) ** 4 * 0.45, p[3] + Math.sin(Math.floor(ph * 0.35) * 2.4) * 0.9, 0)
        _o.scale.setScalar(1.55)
        _o.updateMatrix()
        rb.setMatrixAt(i, _o.matrix)
      }
      rb.instanceMatrix.needsUpdate = true
    }
    // two skaters glide figure-eights on the pond, leaning into the turns
    const sk = skaters.current
    for (let i = 0; i < sk.length; i++) {
      const g = sk[i]
      if (!g) continue
      skatePath(i, t, _s)
      g.position.set(_s[0], 0, _s[1])
      g.rotation.set(0, _s[2], _s[3] + Math.sin(t * 2.3 + i * 1.7) * 0.05)
    }
    // steam and smoke puffs: small at birth, swelling and drifting as they rise, shrinking away at the top
    const pf = puffs.current
    if (pf) {
      let k = 0
      const st = data.steam
      _o.rotation.set(0, 0, 0)
      for (let ei = 0; ei < st.length; ei++) {
        const e = st[ei]
        for (let j = 0; j < STEAM_PER; j++) {
          const u = ((t / PUFF_LIFE + j / STEAM_PER + ei * 0.37) % 1 + 1) % 1
          const s = 0.3 * puffSize(u) * e[3]
          _o.position.set(e[0] + Math.sin(u * 5 + ei) * 0.12 + u * 0.35, e[1] + u * 1.4, e[2] + Math.cos(u * 4 + ei) * 0.12)
          _o.scale.set(s, s * 0.72, s)
          _o.updateMatrix()
          pf.setMatrixAt(k++, _o.matrix)
        }
      }
      const c = data.train.chimney
      for (let j = 0; j < TRAIN_PUFFS; j++) {
        const u = ((t / 2.2 + j / TRAIN_PUFFS) % 1 + 1) % 1
        const a = -(t - u * 2.2) * TRAIN_SPEED
        const x = c[0] * Math.cos(a) + c[2] * Math.sin(a), z = -c[0] * Math.sin(a) + c[2] * Math.cos(a)
        const s = inSight(x, z, 2) ? 0 : 0.2 * puffSize(u)
        _o.position.set(x, c[1] + u * 1.1, z)
        _o.scale.set(s, s * 0.75, s)
        _o.updateMatrix()
        pf.setMatrixAt(k++, _o.matrix)
      }
      pf.instanceMatrix.needsUpdate = true
    }
  })

  const c = data.carousel
  return (
    <group>
      {data.groups.map((g) => (
        <BakedMeshes key={g.name} baked={g.baked} name={g.name} shadow={g.shadow} />
      ))}
      <group ref={detail} name="clutter">
        {data.groups.map((g) => (
          <BakedMeshes key={g.name} baked={g.baked} name={g.name} shadow={false} which="detail" />
        ))}
      </group>
      <mesh name="paving" geometry={data.paving} material={pavingMaterial()} receiveShadow />
      <lineSegments ref={wires} name="air-lights-wire" geometry={data.wires} material={wireMaterial()} />
      <group position={data.pyramid.pos} rotation-y={data.pyramid.yaw}>
        <group ref={pyramid} name="pyramid">
          <BakedMeshes baked={data.pyramid.rotor} name="pyramid" shadow which="all" />
        </group>
      </group>

      <group position={c.pos} rotation-y={c.yaw}>
        <group ref={rotor} name="carousel">
          <BakedMeshes baked={c.rotor} name="carousel" shadow which="all" />
          {c.horse.bare && <instancedMesh ref={horses} name="carousel-horses" args={[c.horse.bare[0], propMaterialBare(), horseAt.length]} castShadow frustumCulled={false} />}
          {c.deer.bare && <instancedMesh ref={deer} name="carousel-reindeer" args={[c.deer.bare[0], propMaterialBare(), deerAt.length]} castShadow frustumCulled={false} />}
          {c.deer.glow && <instancedMesh ref={deerGlow} name="carousel-reindeer~glow" args={[c.deer.glow[0], glowMaterial(), deerAt.length]} frustumCulled={false} />}
        </group>
      </group>

      <group position={data.skaters.pos} rotation-y={data.skaters.yaw} name="skaters">
        {data.skaters.figures.map((f, i) => (
          <group key={i} ref={(el) => void (skaters.current[i] = el)}>
            <BakedMeshes baked={f} name="skater" shadow which="all" />
          </group>
        ))}
      </group>

      <group ref={train} name="toy-train">
        <BakedMeshes baked={data.train.baked} name="toy-train" shadow which="all" />
      </group>

      {data.critters.robin.bare && <instancedMesh ref={robins} name="air-robins" args={[data.critters.robin.bare[0], propMaterialBare(), data.perches.length]} frustumCulled={false} />}
      {data.critters.pigeon.bare && <instancedMesh ref={pigeons} name="pigeons" args={[data.critters.pigeon.bare[0], propMaterialBare(), data.pigeons.length]} castShadow frustumCulled={false} />}
      <group ref={dog} name="dog">
        {data.critters.dog.bare && <mesh geometry={data.critters.dog.bare[0]} material={propMaterialBare()} castShadow />}
        <group ref={tail} position={[0, 0.52, -0.33]}>
          {data.critters.tail.bare && <mesh geometry={data.critters.tail.bare[0]} material={propMaterialBare()} />}
        </group>
      </group>
      <instancedMesh ref={puffs} name="air-puffs" args={[puffGeo, puffMaterial(), nPuffs]} frustumCulled={false} />

      <group ref={signs} name="signs">
        {data.texts.map((s, i) => (
          <Text key={i} font={FONT_DISPLAY} fontSize={s.size} color={s.color} anchorX="center" anchorY="middle" position={s.pos} rotation-y={s.yaw} maxWidth={s.maxWidth} textAlign="center" lineHeight={1.05}>
            {s.text}
          </Text>
        ))}
      </group>

      <StaticColliders shapes={data.shapes} />
    </group>
  )
}
