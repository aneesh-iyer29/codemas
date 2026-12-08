/**
 * The Train Station POI: Rail Valley's station, with two platforms, a booking hall under a clock tower, a
 * glass-and-iron canopy, a lattice footbridge, the North Pole Express standing in steam, a signal gantry, a
 * level crossing with its keeper's cottage and a forecourt with a big Christmas tree and a horse and sleigh.
 *
 * Everything is built once (sectors/station/poi.ts) as a few merged vertex-coloured meshes in the station's
 * own frame (x along track 1, z across the tracks), which is posed here so the platforms meet the rails the
 * sector lays. Only the steam and the clock hands move (and only while the camera is within 250 m).
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { makePineGeometry } from '../Forest'
import { pineAtlas } from '../textures'
import { glowMaterial, propMaterial, propMaterialBare } from '../sectors/scatter'
import { PUFF } from '../sectors/station/critters'
import { buildStationPoi, S_FRAME, SPOT_CAB, SPOT_CART, type StationPoi } from '../sectors/station/poi'
import { Detail, FONT_BODY, FONT_DISPLAY, type HidingSpot, NameSign } from './kit'

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'luggage-cart', label: 'Among the trunks on the luggage cart', x: SPOT_CART[0], y: SPOT_CART[1], z: SPOT_CART[2] },
  { id: 'cab', label: 'On the floor of the locomotive cab', x: SPOT_CAB[0], y: SPOT_CAB[1], z: SPOT_CAB[2] },
]

let built: StationPoi | null = null
let steamMat: THREE.Material | null = null
let handMat: THREE.Material | null = null
let handGeo: THREE.BufferGeometry | null = null
let pineGeo: THREE.BufferGeometry | null = null
let pineMat: THREE.Material | null = null
function station() {
  built ??= buildStationPoi()
  steamMat ??= new THREE.MeshStandardMaterial({ color: '#f4f4f6', roughness: 1 })
  handMat ??= new THREE.MeshStandardMaterial({ color: '#221a14', roughness: 0.6, metalness: 0.2 })
  // a unit hand: pivot at the origin, pointing up (+y), lying in the face's plane
  handGeo ??= new THREE.BoxGeometry(1, 1, 1).translate(0, 0.38, 0)
  pineGeo ??= makePineGeometry(11)
  pineMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, map: pineAtlas(), roughness: 0.92 })
  return { poi: built, steamMat, handMat, handGeo, pineGeo, pineMat }
}

const _v = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4()
const ZAXIS = new THREE.Vector3(0, 0, 1)
const YAXIS = new THREE.Vector3(0, 1, 0)
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** local time zone offset in ms, read once (the clocks show the player's local time) */
const TZ_MS = -new Date().getTimezoneOffset() * 60000

const frac = (x: number) => x - Math.floor(x)
/** the steam and the hands only move while the camera is this close to the station (horizontal) */
const MOVE_RANGE = 250

/** the express's steam, the chimneys' smoke and the clock hands */
function Moving({ poi }: { poi: StationPoi }) {
  const { steamMat, handMat, handGeo } = station()
  const puffRef = useRef<THREE.InstancedMesh>(null)
  const handRef = useRef<THREE.InstancedMesh>(null)
  const anchor = useRef<THREE.Group>(null)
  // the station's world position, read once its group is placed (the POI never moves)
  const where = useMemo(() => ({ known: false, x: 0, z: 0, v: new THREE.Vector3() }), [])
  const nPuffs = poi.steam.reduce((a, s) => a + s.n, 0)
  const nHands = poi.clocks.length * 2
  const update = (t: number) => {
    const pm = puffRef.current
    if (pm) {
      let i = 0
      for (let si = 0; si < poi.steam.length; si++) {
        const src = poi.steam[si]
        for (let k = 0; k < src.n; k++, i++) {
          const jit = frac(i * 0.618) * 0.14
          const ph = frac(t * src.speed + (k + jit) / src.n + src.x * 0.017)
          // puffs leave slowly and speed up, so the small young ones overlap and the big old ones spread out
          const rise = src.rise * ph * (0.4 + 0.6 * ph)
          // the plume bends over in the breeze as it climbs, and wanders in proportion to its size
          const lean = rise * (0.55 + 1.1 * ph)
          const wob = src.size * 0.45 * ph
          const size = src.size * (0.84 + frac(i * 0.37) * 0.32)
          const sc = size * (0.72 + ph * 1.45) * smooth(0, 0.12, ph) * (1 - smooth(0.66, 1, ph))
          _v.set(src.x + lean * src.dx + Math.sin(t * 0.7 + i) * wob, src.y + rise, src.z + lean * src.dz + Math.cos(t * 0.6 + i * 1.3) * wob)
          _q.setFromEuler(_e.set((i % 3) * 0.1, i * 2.4 + t * 0.12, 0))
          // lumpy, turned and a little squashed: the young puffs overlap into one leaning ribbon
          _m.compose(_v, _q, _s.set(sc * 1.25, sc * 0.9, sc * 1.15))
          pm.setMatrixAt(i, _m)
        }
      }
      pm.instanceMatrix.needsUpdate = true
    }
    const hm = handRef.current
    if (hm) {
      const mins = ((Date.now() + TZ_MS) / 60000) % 720
      const hourA = (mins / 720) * Math.PI * 2, minA = ((mins % 60) / 60) * Math.PI * 2
      for (let i = 0; i < poi.clocks.length; i++) {
        const c = poi.clocks[i]
        for (let h = 0; h < 2; h++) {
          const len = c.r * (h ? 0.8 : 0.55), w = c.r * (h ? 0.06 : 0.1)
          _q.setFromEuler(_e.set(0, c.ry, 0))
          _q2.setFromAxisAngle(ZAXIS, -(h ? minA : hourA))
          _q.multiply(_q2)
          // the minute hand sits a touch proud of the hour hand
          _v.set(0, 0, h * 0.012).applyQuaternion(_q).add(_s.set(c.pos[0], c.pos[1], c.pos[2]))
          _m.compose(_v, _q, _s.set(w, len, 0.018))
          hm.setMatrixAt(i * 2 + h, _m)
        }
      }
      hm.instanceMatrix.needsUpdate = true
    }
  }
  useLayoutEffect(() => {
    update(3)
    for (const m of [puffRef.current, handRef.current]) {
      if (!m) continue
      m.computeBoundingSphere()
      if (m.boundingSphere) m.boundingSphere.radius += 12
    }
  })
  useFrame(({ camera, clock }) => {
    if (!where.known && anchor.current) {
      anchor.current.getWorldPosition(where.v)
      where.x = where.v.x
      where.z = where.v.z
      where.known = true
    }
    if (where.known && (camera.position.x - where.x) ** 2 + (camera.position.z - where.z) ** 2 > MOVE_RANGE * MOVE_RANGE) return
    update(clock.elapsedTime)
  })
  return (
    <group ref={anchor}>
      <instancedMesh name="air-steam" ref={puffRef} args={[PUFF, steamMat, nPuffs]} />
      <instancedMesh name="air-clock-hands" ref={handRef} args={[handGeo, handMat, nHands]} />
    </group>
  )
}

/** big pines round the pad (the forest's own model, instanced) */
function Pines({ list }: { list: StationPoi['pines'] }) {
  const { pineGeo, pineMat } = station()
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    list.forEach((t, i) => m.setMatrixAt(i, _m.compose(_v.set(t.x, 0, t.z), _q.setFromAxisAngle(YAXIS, t.ry), _s.set(t.s, t.s, t.s))))
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [list])
  return <instancedMesh name="station-pines" ref={ref} args={[pineGeo, pineMat, list.length]} castShadow receiveShadow />
}

const DEPARTURES = ['North Pole Express   12:00', 'Tree Junction          12:25', 'Cipher Falls             13:10', 'Lighthouse Point      14:40', 'Ice Castle                15:05'].join('\n')

export function Station() {
  const { poi } = station()
  const colliders = useMemo(
    () =>
      poi.colliders.map((c, i) =>
        'box' in c ? <CuboidCollider key={i} args={c.box} position={c.pos} rotation={c.rot} /> : <CylinderCollider key={i} args={c.cyl} position={c.pos} />,
      ),
    [poi],
  )
  const { tickets, timetable, streetBoard, platformBoard } = poi.signs
  return (
    <group>
      <group name="station-frame" position={[S_FRAME.x, 0, S_FRAME.z]} rotation={[0, S_FRAME.ry, 0]}>
        <mesh name="station" geometry={poi.big} material={propMaterial()} castShadow receiveShadow />
        <mesh name="station-coaches" geometry={poi.coaches} material={propMaterial()} castShadow receiveShadow />
        <mesh name="station-bare" geometry={poi.bare} material={propMaterialBare()} castShadow receiveShadow />
        <mesh name="station~glow" geometry={poi.glow} material={glowMaterial()} />
        <Detail range={150}>
          <mesh name="station-detail" geometry={poi.detail} material={propMaterial()} castShadow receiveShadow />
          <mesh name="station-detail~glow" geometry={poi.detailGlow} material={glowMaterial()} />
        </Detail>
        <Moving poi={poi} />
        <Pines list={poi.pines} />
        <RigidBody type="fixed" colliders={false}>
          {colliders}
        </RigidBody>
        <Text font={FONT_DISPLAY} fontSize={0.3} color="#f4d27a" position={tickets} anchorY="middle" outlineWidth={0.01} outlineColor="#1b2a22">
          Tickets
        </Text>
        <Text font={FONT_BODY} fontSize={0.105} color="#f3ead6" position={timetable} anchorX="center" anchorY="middle" lineHeight={1.55} textAlign="left">
          {`DEPARTURES\n${DEPARTURES}`}
        </Text>
        <Text font={FONT_DISPLAY} fontSize={0.5} color="#fff4dc" position={streetBoard} rotation={[0, Math.PI, 0]} anchorY="middle" outlineWidth={0.02} outlineColor="#1b2a22">
          RAIL VALLEY
        </Text>
        <Text font={FONT_DISPLAY} fontSize={0.42} color="#fff4dc" position={platformBoard} rotation={[0, Math.PI, 0]} anchorY="middle" outlineWidth={0.018} outlineColor="#1b2a22">
          RAIL VALLEY
        </Text>
        <pointLight position={poi.light} color="#ffbf80" intensity={16} distance={15} decay={2} />
      </group>
      <group name="station-namesign">
        <RigidBody type="fixed" colliders={false}>
          <NameSign text="Train Station" position={[-5.5, 0, 13.5]} width={4.4} />
        </RigidBody>
      </group>
    </group>
  )
}
