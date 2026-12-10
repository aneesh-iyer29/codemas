/**
 * The sled run in the scene (sled.md §5, build-sled.md 15). The ribbon (the run as the fields see it, 1 draw) and the
 * walkers' colliders mount with the mill sector. The rest waits behind a NearLatch along the run, which warms its
 * shaders before it shows, and is drawn only within SHOW m of the run: the treeline and young firs (Forest's
 * CulledInstances: near, mid and far models, the near ones casting the one added shadow), the obstacles, posts, start
 * scene and arch merged by material (snowy solid and glow, 2 draws), the start ribbon (1) and the start sign's Text (1).
 * Geometry: ./courseArt.ts. One frame loop: the distance gate and the start ribbon's drop (the door and the P1 notes and
 * memory rider will share it).
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { NearLatch, type NearPoint } from '../../../activity'
import { CulledInstances, makeFarPineGeometry, makePineGeometry, type Level } from '../../Forest'
import { FONT_DISPLAY } from '../../fonts'
import { pineAtlas } from '../../textures'
import { BIOME } from '../biomes/mill'
import { FixedColliders, glowMaterial, propMaterial, propMaterialBare } from '../scatter'
import { buildArt, buildColliders, buildFirs, buildRibbon, signText, startPosts } from './courseArt'
import { courseFx } from './courseFx'
import { frameAt, RUN_LEN, type RunFrame } from './run'

/** Points every 25 m down the centreline: the latch's anchors and the distance gate's. */
const ANCHORS: NearPoint[] = (() => {
  const f: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }
  const out: NearPoint[] = []
  for (let s = 0; s <= RUN_LEN; s += 25) {
    frameAt(s, f)
    out.push({ x: f.x, z: f.z })
  }
  return out
})()
/** The art mounts once the player comes within this of the run (the red sled at the house is ~45 m from its end). */
const LATCH = 150
/** …and is drawn while the camera is within this of it (the ribbon alone reads the run from further out). */
const SHOW = 380

let ribbonMat: THREE.Material | null = null
/** The ribbon's material: lit, vertex-coloured, drawn just in front of the ground it lies on. */
function ribbonMaterial() {
  return (ribbonMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }))
}

/** The run: mounted by MillSector. */
export function SledCourse() {
  const ribbon = useMemo(buildRibbon, [])
  const colliders = useMemo(buildColliders, [])
  useEffect(() => () => ribbon.dispose(), [ribbon])
  return (
    <group name="sled-course">
      <mesh name="sled-ribbon" geometry={ribbon} material={ribbonMaterial()} receiveShadow />
      <FixedColliders colliders={colliders} />
      <NearLatch name="sled-course-art" anchors={ANCHORS} r={LATCH}>
        <CourseArt />
      </NearLatch>
    </group>
  )
}

const RED = new THREE.Color('#c8322d')

/** The start ribbon: a sagging red tape between the two start posts, in the left post's frame (it drops from there). */
function startRibbon() {
  const [a, b] = startPosts()
  const top = 1.0
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= 6; i++) {
    const t = i / 6
    pts.push(new THREE.Vector3((b[0] - a[0]) * t, (b[1] - a[1]) * t - 0.16 * Math.sin(Math.PI * t), (b[2] - a[2]) * t))
  }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.025, 5, false)
  const n = geo.attributes.position.count, col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) col.set([RED.r, RED.g, RED.b], i * 3)
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return { geo, pos: [a[0], a[1] + top, a[2]] as [number, number, number] }
}

function CourseArt() {
  const gate = useRef<THREE.Group>(null)
  const tape = useRef<THREE.Group>(null)
  const drop = useRef(0)
  const firs = useMemo(() => {
    const near = makePineGeometry(3)
    near.computeBoundingSphere()
    const b = near.boundingSphere!
    // near 35 m (the activity's forestLod widens it), mid 220 m, then the far pine; only the near ones cast shadows
    const levels: Level[] = [
      { geometries: [near], until: 35, shadow: true },
      { geometries: [makePineGeometry(5, true)], until: 220, shadow: false },
      { geometries: [makeFarPineGeometry()], until: Infinity, shadow: false },
    ]
    return { levels, ...buildFirs({ cy: b.center.y, r: b.radius }, BIOME.pineTint ?? '#ffffff') }
  }, [])
  const art = useMemo(() => buildArt(firs.birches), [firs])
  const pineMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, map: pineAtlas(), roughness: 0.92 }), [])
  const sign = useMemo(signText, [])
  const start = useMemo(startRibbon, [])
  useEffect(
    () => () => {
      for (const l of firs.levels) for (const g of l.geometries) g.dispose()
      art.solid?.dispose()
      art.glow?.dispose()
      start.geo.dispose()
      pineMat.dispose()
    },
    [firs, art, start, pineMat],
  )

  useFrame(({ camera }, dt) => {
    const g = gate.current
    if (g) {
      let near = false
      for (const a of ANCHORS) {
        const dx = camera.position.x - a.x, dz = camera.position.z - a.z
        if (dx * dx + dz * dz < SHOW * SHOW) {
          near = true
          break
        }
      }
      g.visible = near
      if (!near) return
    }
    // the tape falls to the snow over 0.4 s at the push-off, and is back up at once for the next run
    const want = courseFx.ribbonDown
    drop.current = want > drop.current ? Math.min(want, drop.current + dt / 0.4) : want
    const t = tape.current
    if (t) t.position.y = start.pos[1] - 0.92 * drop.current * drop.current
  })

  return (
    <group ref={gate}>
      <CulledInstances name="sled-firs" material={pineMat} levels={firs.levels} matrices={firs.matrices} spheres={firs.spheres} colors={firs.colors} envLod />
      {art.solid && <mesh name="sled-art" geometry={art.solid} material={propMaterial()} receiveShadow />}
      {art.glow && <mesh name="sled-art~glow" geometry={art.glow} material={glowMaterial()} />}
      <group ref={tape} position={start.pos}>
        <mesh name="air-sled-start-tape" geometry={start.geo} material={propMaterialBare()} />
      </group>
      <Text
        name="air-sled-sign"
        font={FONT_DISPLAY}
        fontSize={0.3}
        letterSpacing={0.04}
        color="#2e2119"
        anchorX="center"
        anchorY="middle"
        position={sign.pos}
        rotation={[0, sign.yaw, 0]}
      >
        Elsewhere
      </Text>
    </group>
  )
}
