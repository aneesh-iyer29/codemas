/**
 * Codemas Central as the station sector draws it. It is permanent world, not behind a feature flag (with
 * `?feat=-rail` the station stands quiet but whole). The merged meshes use the sector's shared prop materials, with
 * the props merged in (props.ts: the sector hands over their looks); the snow's underside on the shed's glass has the
 * bare look in a mesh of its own that casts no shadow, or it would shade the snow 1 cm above it. The glass is one
 * transparent mesh. The clock hands are one instanced mesh, set on mount and on every minute, so no frame hook. The
 * inscriptions are cells of one text atlas, drawn once. And the colliders.
 *
 * Seven draws (snow, bare, glow, glass, the snow's underside, hands, inscriptions), plus the colliders' body (no draw).
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { type ColliderDef, FixedColliders, glowMaterial, propMaterial, propMaterialBare } from '../../../world/sectors/scatter'
import { TextAtlas } from '../../../lib/textAtlas'
import { buildCentral } from './index'
import { buildProps, join, type PropSources } from './props'
import type { Solid } from './solids'
import { markCentral } from './standing'

let glassMat: THREE.Material | null = null
let handMat: THREE.Material | null = null
let handGeo: THREE.BufferGeometry | null = null
function mats() {
  // double-sided in one pass: every pane is one colour at one opacity, so the order they blend in barely shows, and a
  // transparent double-sided material would otherwise draw twice (back faces, then front)
  glassMat ??= new THREE.MeshStandardMaterial({ color: '#d4e6f2', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })
  handMat ??= new THREE.MeshStandardMaterial({ color: '#221a14', roughness: 0.6, metalness: 0.2 })
  // a unit hand: pivot at the origin, pointing up (+y), lying in the face's plane
  handGeo ??= new THREE.BoxGeometry(1, 1, 1).translate(0, 0.38, 0)
  return { glassMat, handMat, handGeo }
}

/** A collider as FixedColliders takes it. */
export function colliderDef(s: Solid): ColliderDef {
  return s.kind === 'box' ? { shape: 'cuboid', args: s.half, position: s.pos, rotation: s.rot } : { shape: 'cylinder', args: [s.hh, s.r], position: s.pos }
}

/** The player's local time zone offset in ms, read once (the clocks show local time, as the old station's do). */
const TZ_MS = -new Date().getTimezoneOffset() * 60000
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4()
const ZAXIS = new THREE.Vector3(0, 0, 1)

function setHands(mesh: THREE.InstancedMesh, clocks: ReturnType<typeof buildCentral>['clocks'], now: number) {
  const mins = ((now + TZ_MS) / 60000) % 720
  const hourA = (mins / 720) * Math.PI * 2, minA = ((mins % 60) / 60) * Math.PI * 2
  clocks.forEach((c, i) => {
    for (let h = 0; h < 2; h++) {
      const len = c.r * (h ? 0.8 : 0.55), w = c.r * (h ? 0.06 : 0.1)
      _q.setFromEuler(_e.set(0, c.yaw, 0))
      _q2.setFromAxisAngle(ZAXIS, -(h ? minA : hourA))
      _q.multiply(_q2)
      // the minute hand a touch proud of the hour hand
      _v.set(0, 0, h * 0.012).applyQuaternion(_q).add(_s.set(c.pos[0], c.pos[1], c.pos[2]))
      _m.compose(_v, _q, _s.set(w, len, 0.018))
      mesh.setMatrixAt(i * 2 + h, _m)
    }
  })
  mesh.instanceMatrix.needsUpdate = true
  mesh.computeBoundingSphere()
}

function Hands() {
  const c = buildCentral()
  const { handMat, handGeo } = mats()
  const ref = useRef<THREE.InstancedMesh>(null)
  // before the first frame, or the hands would flash at the origin as unit boxes
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    let timer = 0
    const tick = () => {
      setHands(mesh, c.clocks, Date.now())
      timer = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 50)
    }
    tick()
    return () => window.clearTimeout(timer)
  }, [c])
  return <instancedMesh name="central-clock-hands" ref={ref} args={[handGeo, handMat, c.clocks.length * 2]} />
}

let signs: { geo: THREE.BufferGeometry; mat: THREE.Material } | null = null
/** The words on the building (`buildCentral().signs`): one 8:1 atlas cell and one quad each. */
function buildSigns() {
  if (signs) return signs
  const list = buildCentral().signs
  const atlas = new TextAtlas({ width: 2048, height: 128 * Math.ceil(list.length / 2), cellW: 1024, cellH: 128 })
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  list.forEach((s, i) => {
    atlas.set(i, [{ text: s.text, font: 'display', px: 92, color: s.color }])
    const [u0, v0, u1, v1] = atlas.uv(i)
    const base = pos.length / 3
    for (const p of s.pts) pos.push(p[0], p[1], p[2])
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1)
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  // front faces only: each sign's corners run counter-clockwise as read (the tests check it faces its readers), and a
  // transparent double-sided material would draw twice
  const mat = new THREE.MeshStandardMaterial({ map: atlas.texture, transparent: true, alphaTest: 0.35, roughness: 0.55, metalness: 0.35 })
  return (signs = { geo, mat })
}

function Signs() {
  const s = useMemo(buildSigns, [])
  return <mesh name="central-signs" geometry={s.geo} material={s.mat} />
}

/** Codemas Central: drawn by the station sector. */
let dressed: { looks: PropSources; snow: THREE.BufferGeometry | null; bare: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null; colliders: ColliderDef[] } | null = null
/** Central with its props merged in, built once for a given set of looks (the sector passes one module constant). */
function dress(looks: PropSources) {
  if (dressed?.looks === looks) return dressed
  const c = buildCentral()
  const p = buildProps(c.props, looks)
  dressed = { looks, snow: join(c.snow, p.snow), bare: join(c.bare, p.bare), glow: join(c.glow, p.glow), colliders: [...c.solids, ...p.solids].map(colliderDef) }
  return dressed
}
const NO_LOOKS: PropSources = {}

/** `looks`: the props' looks by kind (index.ts `PropKind`), from the station sector; a kind without one is left out. */
export function Central({ looks = NO_LOOKS }: { looks?: PropSources }) {
  const c = buildCentral()
  const d = dress(looks)
  const { glassMat } = mats()
  // standing: the train feature's World hangs the departure board on the panel
  useEffect(() => markCentral(), [])
  return (
    <group name="central">
      {d.snow && <mesh name="central" geometry={d.snow} material={propMaterial()} castShadow receiveShadow />}
      {d.bare && <mesh name="central-bare" geometry={d.bare} material={propMaterialBare()} castShadow receiveShadow />}
      {d.glow && <mesh name="central~glow" geometry={d.glow} material={glowMaterial()} />}
      {c.under && <mesh name="central-under" geometry={c.under} material={propMaterialBare()} receiveShadow />}
      {c.glass && <mesh name="central-glass" geometry={c.glass} material={glassMat} renderOrder={2} />}
      <Hands />
      <Signs />
      <FixedColliders colliders={d.colliders} />
    </group>
  )
}
