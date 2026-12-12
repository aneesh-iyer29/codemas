/**
 * The Cozy Library: a storybook library in the Lantern Woods, with a round reading tower, a glowing bay window,
 * outdoor shelves under the eaves of an arcade, a double-height reading room round a crackling fire, a hedged
 * reading garden, a gazebo, a frozen pond under a stone bridge, a story circle and a bookbinder's cottage.
 * The geometry is built once (sectors/library/poi.ts) into a handful of merged meshes; this draws them, lights
 * the hearth and animates the flames and the chimney smoke.
 */
import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { Detail, FONT_BODY, FONT_DISPLAY, type HidingSpot } from './kit'
import { type ColliderDef, FixedColliders, glowMaterial, propMaterial, propMaterialBare } from '../sectors/scatter'
import { canopyMaterial } from '../sectors/library/mats'
import { lumpGeo } from '../sectors/library/asm'
import { LIBRARY_SPOTS, libraryParts, type PCol, type SecretDoor } from '../sectors/library/poi'
import { Safe } from '../Safe'
import { TesseractDoor } from '../../features/tesseract/Door'

const r3 = (v: number) => Math.round(v * 1000) / 1000
const at = (id: string, label: string, p: [number, number, number]): HidingSpot => ({ id, label, x: r3(p[0]), y: r3(p[1]), z: r3(p[2]) })

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  at('shelf', 'In the gap on the low bookshelf', LIBRARY_SPOTS.shelf),
  at('armchair', 'On the armchair by the fire', LIBRARY_SPOTS.armchair),
  at('book-return', 'Beside the book-return box', LIBRARY_SPOTS.bookReturn),
]

// ---------------------------------------------------------------------------------------------------------
// Materials (made once)

let _mats: ReturnType<typeof makeMats> | null = null
function makeMats() {
  return {
    ground: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    ice: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    smoke: new THREE.MeshStandardMaterial({ color: '#e4e7ee', roughness: 1, transparent: true, opacity: 0.5, depthWrite: false }),
  }
}
const useLibMats = () => useMemo(() => (_mats ??= makeMats()), [])

const _o = new THREE.Object3D()

/** A POI shape as collider props: a box's rotation is the Euler [rx, ry, 0] (order XYZ). */
function poiDef(s: PCol): ColliderDef {
  if (s.kind === 'box') return { shape: 'cuboid', args: [s.hx, s.hy, s.hz], position: [s.x, s.y, s.z], rotation: [s.rx ?? 0, s.ry ?? 0, 0] }
  return { shape: 'cylinder', args: [s.hh, s.r], position: [s.x, s.y, s.z] }
}

/** All the POI's colliders in one fixed body. */
function Colliders({ shapes }: { shapes: PCol[] }) {
  const defs = useMemo(() => shapes.map(poiDef), [shapes])
  return <FixedColliders colliders={defs} />
}

/**
 * The secret door in the back bookcase: the tesseract feature draws and swings it (and closes its gap while the
 * feature is off). If that ever fails, the leaf stands shut here with its gap's collider in.
 */
function SecretDoorSlot({ door, fill }: { door: SecretDoor; fill: PCol }) {
  const [failed, setFailed] = useState(false)
  const fillDefs = useMemo(() => [poiDef(fill)], [fill])
  if (failed)
    return (
      <group name="tesseract-door">
        <group position={door.hinge}>
          {door.leaf.solid && <mesh name="tesseract-door-leaf" geometry={door.leaf.solid} material={propMaterialBare()} receiveShadow />}
          <mesh name="tesseract-door-lever" geometry={door.lever.geo} material={propMaterialBare()} position={door.lever.at} rotation-x={door.lever.tilt} receiveShadow />
        </group>
        <FixedColliders colliders={fillDefs} />
      </group>
    )
  return (
    <Safe name="tesseract door" onError={() => setFailed(true)}>
      <TesseractDoor door={door} fill={fillDefs} />
    </Safe>
  )
}

export function Library() {
  const P = useMemo(() => libraryParts(), [])
  const M = useLibMats()
  const smokeGeo = useMemo(() => lumpGeo(5, 1, 0.22), [])
  const fires = useRef<(THREE.Mesh | null)[]>([])
  const light = useRef<THREE.PointLight>(null)
  const smoke = useRef<THREE.InstancedMesh>(null)
  const puffs = useMemo(() => P.smoke.reduce((n, c) => n + c.n, 0), [P])
  const root = useRef<THREE.Group>(null)
  const tick = useRef(0)

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    // from beyond 150 m the hearth is out of sight and the smoke only drifts: update it now and then
    const g = root.current
    if (g) {
      const e = g.matrixWorld.elements
      const dx = camera.position.x - e[12], dz = camera.position.z - e[14]
      if (dx * dx + dz * dz > 150 * 150 && (tick.current++ & 7) !== 0) return
    }
    const fl = fires.current
    for (let i = 0; i < fl.length; i++) {
      const f = fl[i]
      if (!f) continue
      const k = 1 + 0.09 * Math.sin(t * 9.1 + i * 2.3) + 0.06 * Math.sin(t * 15.7 + i)
      f.scale.set(1 + 0.05 * Math.sin(t * 7.3 + i), k, 1 + 0.05 * Math.cos(t * 6.1 + i))
    }
    if (light.current) light.current.intensity = 30 + 5 * Math.sin(t * 8.3) + 3 * Math.sin(t * 13.1)
    const s = smoke.current
    if (s) {
      let k = 0
      for (let j = 0; j < P.smoke.length; j++) {
        const c = P.smoke[j], sx = c.at[0], sy = c.at[1], sz = c.at[2]
        for (let i = 0; i < c.n; i++, k++) {
          const u = (t * 0.085 + i / c.n) % 1
          _o.position.set(sx + (Math.sin(t * 0.4 + k * 1.7) * 0.35 - 1.6) * u * c.s, sy + u * 7.5 * c.s, sz + (2.4 + Math.cos(t * 0.3 + k) * 0.3) * u * c.s)
          _o.scale.setScalar((0.35 + u * 1.25 * (1 - u * 0.35)) * c.s)
          _o.rotation.set(k, t * 0.1 + k, 0)
          _o.updateMatrix()
          s.setMatrixAt(k, _o.matrix)
        }
      }
      s.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group name="library" ref={root}>
      <mesh name="library-hall" geometry={P.ext.prop.solid!} material={propMaterial()} castShadow receiveShadow />
      {P.ext.bare.solid && <mesh name="library-hall" geometry={P.ext.bare.solid} material={propMaterialBare()} castShadow receiveShadow />}
      {P.ext.prop.glow && <mesh name="library-hall~glow" geometry={P.ext.prop.glow} material={glowMaterial()} />}
      <mesh name="library-trees" geometry={P.trees} material={canopyMaterial()} castShadow receiveShadow />
      <mesh name="library-grounds" geometry={P.ground} material={M.ground} receiveShadow />
      <mesh name="library-pond" geometry={P.ice} material={M.ice} receiveShadow />
      <instancedMesh name="air-chimney-smoke" ref={smoke} args={[smokeGeo, M.smoke, puffs]} frustumCulled={false} />
      <pointLight ref={light} position={P.light} color="#ff9a4a" intensity={32} distance={16} decay={2} />
      <Detail range={110}>
        {P.near.prop.solid && <mesh name="library-detail" geometry={P.near.prop.solid} material={propMaterial()} castShadow receiveShadow />}
        {P.near.bare.solid && <mesh name="library-detail" geometry={P.near.bare.solid} material={propMaterialBare()} receiveShadow />}
        {P.near.prop.glow && <mesh name="library-detail~glow" geometry={P.near.prop.glow} material={glowMaterial()} />}
        {P.inside.solid && <mesh name="library-reading-room" geometry={P.inside.solid} material={propMaterialBare()} receiveShadow />}
        {P.inside.glow && <mesh name="library-reading-room~glow" geometry={P.inside.glow} material={glowMaterial()} />}
        <SecretDoorSlot door={P.secretDoor} fill={P.secretDoorFill} />

        {P.fires.map((f, i) => (
          <mesh
            key={i}
            name="library-fire~glow"
            ref={(m) => {
              fires.current[i] = m
            }}
            geometry={f.geo}
            material={glowMaterial()}
            position={f.at}
          />
        ))}
        <group name="air-lettering">
          {P.labels.map((l, i) => (
            <Text
              key={i}
              font={l.font === 'display' ? FONT_DISPLAY : FONT_BODY}
              fontSize={l.size}
              color={l.color}
              position={l.pos}
              rotation={[0, l.yaw, 0]}
              anchorX="center"
              anchorY="middle"
              textAlign="center"
              letterSpacing={l.spacing ?? 0}
              lineHeight={l.lineHeight ?? 1.15}
              maxWidth={l.width}
            >
              {l.text}
            </Text>
          ))}
        </group>
      </Detail>
      <Colliders shapes={P.cols} />
    </group>
  )
}
