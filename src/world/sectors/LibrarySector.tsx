/**
 * Sector 4 (4 o'clock): the Lantern Woods, an ancient enchanted reading forest. Colossal gnarled trees
 * with lanterns in their boughs, moss and ferns through thin snow, glowing toadstool rings, cipher stones,
 * the ruined Scriptorium, giant book stacks, a book bridge over a frozen ravine, the Great Tree with a
 * hollow you can step into, a hollow-log tunnel, reading nooks and owls.
 *
 * Geometry is built once (library/*), placed by library/layout.ts (deterministic, world coordinates) and
 * drawn as one instanced draw per prop family. One useFrame animates the critters (owl heads, grazing
 * deer, squirrels, gliding owls) and drives the shader time for flickering and swaying lanterns, drifting
 * glow motes and the cipher glyphs' slow pulse.
 */
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { glowMaterial, InstancedProps, type Item, type Prop, propMaterial, propMaterialBare, StaticColliders } from './scatter'
import { FONT_DISPLAY } from '../places/kit'
import { groundHeight } from '../shape'
import { SITES } from './biomes/library'
import { bareProp, type Built } from './library/asm'
import { bareTree, birchClump, fairyRing, farGiant, fern, giantTree, holly, leafPile, mossBoulder, mossyLog, mushrooms, snowberry, stump, youngTree } from './library/flora'
import {
  bookPile,
  chessStump,
  farLanternCluster,
  fenceRun,
  FINGER_BOARDS,
  fingerpost,
  foxStump,
  freeLibrary,
  giantStack,
  hangingLantern,
  ivyPillar,
  lanternPost,
  lostUmbrella,
  owlBox,
  pages,
  readingNook,
  signpost,
  snailMail,
  stakeLantern,
  stoneBench,
  teaStump,
  telescopePerch,
  waystone,
} from './library/kit'
import { deerBody, deerHead, moteGeo, owlBody, owlGlide, owlHead, squirrel } from './library/fauna'
import { greatTree } from './library/greattree'
import { bookBridge, cipherStones, hollowLog, type Landmark, lanternGate, scriptorium, wishingWell } from './library/landmarks'
import { makeLayout, type Placed, RIDGE_SCALE, worldCols, worldPoint } from './library/layout'
import { canopyMaterial } from './library/mats'

export const HOUR = 4

const Y = new THREE.Vector3(0, 1, 0)

// ---------------------------------------------------------------------------------------------------------
// Materials: lantern flicker and sway, drifting motes and the glyph pulse are done in the vertex shader

const uTime = { value: 0 }
const PHASE = `
#ifdef USE_INSTANCING
  float lwPh = dot(instanceMatrix[3].xz, vec2(0.37, 0.61));
#else
  float lwPh = 0.0;
#endif
`
const FLICKER = 'vLw = 0.84 + 0.1 * sin(uTime * 6.1 + lwPh) + 0.06 * sin(uTime * 14.3 + lwPh * 2.7);\n'
/** A hanging lantern swings gently about the top of its chain (local y 0.9). */
const SWAY = `
{
  float a1 = 0.09 * sin(uTime * 1.15 + lwPh);
  float a2 = 0.07 * sin(uTime * 0.87 + lwPh * 1.9);
  vec3 q = transformed - vec3(0.0, 0.9, 0.0);
  float c1 = cos(a1), s1 = sin(a1);
  q = vec3(q.x, q.y * c1 - q.z * s1, q.y * s1 + q.z * c1);
  float c2 = cos(a2), s2 = sin(a2);
  q = vec3(q.x * c2 - q.y * s2, q.x * s2 + q.y * c2, q.z);
  transformed = q + vec3(0.0, 0.9, 0.0);
}
`
const MOTE = `
float tw = 0.55 + 0.45 * sin(uTime * 1.7 + lwPh * 3.1);
transformed *= tw;
transformed += vec3(sin(uTime * 0.31 + lwPh) * 1.4, sin(uTime * 0.53 + lwPh * 1.3) * 0.7, cos(uTime * 0.27 + lwPh * 0.7) * 1.4);
vLw = 0.45 + 0.75 * tw;
`

function patch<T extends THREE.Material>(m: T, key: string, vert: string, tint: boolean): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime
    s.vertexShader = 'uniform float uTime;\nvarying float vLw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + PHASE + 'vLw = 1.0;\n' + vert)
    if (tint) s.fragmentShader = 'varying float vLw;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vLw;')
  }
  m.customProgramCacheKey = () => key
  return m
}

function makeMats() {
  const decal = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }
  return {
    flicker: patch(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), 'lw-flicker', FLICKER, true),
    swayGlow: patch(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), 'lw-sway-glow', FLICKER + SWAY, true),
    swaySolid: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.2 }), 'lw-sway-solid', SWAY, false),
    mote: patch(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.7, 1.9, 0.75), toneMapped: false }), 'lw-mote', MOTE, true),
    /** leafy crowns (shared with the Cozy Library) */
    canopy: canopyMaterial(),
    /** cipher glyphs: the colour multiplier breathes slowly (set each frame) */
    pulse: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    /** trails, the glade circle and the Great Tree's apron: vertex RGBA, feathered at the edges */
    trail: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95, ...decal }),
    ice: new THREE.MeshStandardMaterial({ color: '#9ccde3', roughness: 0.14, metalness: 0.12, ...decal }),
    pondIce: new THREE.MeshStandardMaterial({ color: '#b6dded', roughness: 0.1, metalness: 0.1, ...decal }),
    moss: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  }
}
type Mats = ReturnType<typeof makeMats>
let _mats: Mats | null = null
const mats = () => (_mats ??= makeMats())

// ---------------------------------------------------------------------------------------------------------
// Building everything (once)

const _m4 = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler(0, 0, 0, 'YXZ')
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()

/** A built prop moved into the world at a placement, for merging one-offs into a single draw. */
function placed(g: THREE.BufferGeometry | null, at: Placed, scale = 1) {
  if (!g) return null
  _m4.compose(_p.set(at.x, at.y, at.z), _q.setFromAxisAngle(Y, at.yaw), _s.setScalar(scale))
  return g.clone().applyMatrix4(_m4)
}
function mergeAll(list: (THREE.BufferGeometry | null)[]) {
  const l = list.filter((g): g is THREE.BufferGeometry => !!g)
  if (!l.length) return null
  const g = mergeGeometries(l, false)
  g.computeBoundingSphere()
  return g
}

type Critter = { x: number; y: number; z: number; ry: number; s: number; ph: number }

function dynMesh(geo: THREE.BufferGeometry, mat: THREE.Material, list: Critter[], name: string, at: (c: Critter, m: THREE.Matrix4) => void) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length))
  m.name = name
  m.count = list.length
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  m.receiveShadow = true
  list.forEach((c, i) => {
    at(c, _m4)
    m.setMatrixAt(i, _m4)
  })
  m.instanceMatrix.needsUpdate = true
  m.computeBoundingSphere()
  return m
}

/** Is a critter within r of the camera (xz)? */
const nearCam = (c: Critter, cx: number, cz: number, r: number) => (c.x - cx) ** 2 + (c.z - cz) ** 2 < r * r

/** Deer graze: long spells head-down with a little bob, then up to look around. */
function poseDeer(list: Critter[], mesh: THREE.InstancedMesh, t: number) {
  for (let i = 0; i < list.length; i++) {
    const d = list[i]
    const sn = Math.sin(t * 0.21 + d.ph)
    const down = sn < -0.25 ? 0 : sn > 0.35 ? 1 : (sn + 0.25) / 0.6
    const dd = down * down * (3 - 2 * down)
    const pitch = 0.1 + 1.75 * dd + dd * 0.06 * Math.sin(t * 4.3 + d.ph)
    const look = (1 - dd) * 0.45 * Math.sin(t * 0.5 + d.ph)
    _e.set(pitch, d.ry + look, 0)
    _m4.compose(_p.set(d.x + Math.sin(d.ry) * 0.5 * d.s, d.y + 1.05 * d.s, d.z + Math.cos(d.ry) * 0.5 * d.s), _q.setFromEuler(_e), _s.setScalar(d.s))
    mesh.setMatrixAt(i, _m4)
  }
  mesh.instanceMatrix.needsUpdate = true
}

function build() {
  const M = mats()
  // ---- geometry ----
  const specs = [giantTree(0, 11), giantTree(1, 23), giantTree(2, 37)]
  const lm = { great: greatTree(), ridge: greatTree({ gold: false, interior: false }), gate: lanternGate(), ruins: scriptorium(), cipher: cipherStones(), log: hollowLog(), well: wishingWell() }
  const L = makeLayout(lm, specs)
  const bridge = bookBridge(L.bridge.span, L.bridge.deckY, L.bridge.floorY, L.bridge.groundAt)
  const cols = [...L.cols, ...worldCols(L.bridge.at, bridge.cols)]

  // landmarks: each its own few draws (snowy solid, bare interior, glow)
  const lands: { name: string; b: Built; at: Placed; shadow: boolean; scale?: number; pulse?: boolean; leafy?: boolean }[] = [
    ...L.lands.map((l) => ({ name: l.name, b: l.lm.built, at: l.at, shadow: l.shadow, pulse: l.name === 'cipher-stones', leafy: l.name === 'great-tree' })),
    { name: 'book-bridge', b: bridge.built, at: L.bridge.at, shadow: true },
    { name: 'ridge-tree', b: lm.ridge.built, at: L.ridge, shadow: false, scale: RIDGE_SCALE, leafy: true },
  ]

  // one-off set pieces (vignettes and the two lettered fingerposts), merged into one draw per material
  const vigBuild: Record<string, () => Built> = {
    'reading-nook': readingNook,
    'tea-stump': teaStump,
    'chess-stump': chessStump,
    'fox-stump': foxStump,
    telescope: telescopePerch,
    'lost-umbrella': lostUmbrella,
    'snail-mail': snailMail,
  }
  const pieces: { b: Built; at: Placed }[] = L.vig.map((v) => ({ b: vigBuild[v.name](), at: v.at }))
  const FINGER_DIRS = [
    [1, -1, 1, 0],
    [0, 0, -1, 1],
  ]
  L.finger.forEach((f, i) => pieces.push({ b: fingerpost(FINGER_DIRS[i]), at: f }))
  const setPieces = {
    solid: mergeAll(pieces.map((p) => placed(p.b.prop.solid, p.at))),
    bare: mergeAll(pieces.map((p) => placed(p.b.bare.solid, p.at))),
    glow: mergeAll(pieces.map((p) => placed(p.b.prop.glow, p.at))),
  }

  // hanging lanterns: the chain's top tucks 0.3 m up into the bough above the hook
  const hung: Item[] = L.lanternsHung.map((h) => ({ ...h, y: h.y + 0.3 - 0.9 * (h.s ?? 1) }))

  const P = (b: Built) => b.prop
  const props = {
    giants: specs.map((s) => s.built.prop),
    young: P(youngTree(3)),
    bare: P(bareTree(5)),
    birch: P(birchClump(6)),
    holly: P(holly(4)),
    snowberry: P(snowberry(7)),
    ferns: bareProp(fern(2)),
    toadstools: P(mushrooms(3, false)),
    glowcaps: P(mushrooms(12, true)),
    leaves: P(leafPile(5)),
    fairy: P(fairyRing(4)),
    logs: P(mossyLog(3, 5)),
    stumps: P(stump(6)),
    boulders: P(mossBoulder(7)),
    post: P(lanternPost()),
    stake: P(stakeLantern()),
    hanging: hangingLantern(),
    bench: P(stoneBench()),
    pile: P(bookPile(5)),
    pages: bareProp(pages(3)),
    stacks: [P(giantStack(11, 5)), P(giantStack(17, 7))],
    owlBox: P(owlBox()),
    sign: P(signpost(4)),
    freeLib: P(freeLibrary()),
    pillar: P(ivyPillar(5, 3.6)),
    way: P(waystone(3)),
    fence: P(fenceRun(5)),
    far: [P(farGiant(3, 1)), P(farGiant(9, 0))],
    farLantern: P(farLanternCluster()),
  }

  // ---- critters ----
  const owls: Critter[] = L.owls.map((o, i) => ({ ...o, s: o.y - groundHeight(o.x, o.z) > 5 ? 1.35 : 1.1, ph: i * 2.39 }))
  const owlBodies: Item[] = owls.map((o) => ({ x: o.x, y: o.y, z: o.z, ry: o.ry, s: o.s }))
  const head = owlHead()
  const owlHeadAt = (c: Critter, m: THREE.Matrix4) => m.compose(_p.set(c.x, c.y + 0.47 * c.s, c.z), _q.setFromAxisAngle(Y, c.ry), _s.setScalar(c.s))
  const owlHeads = dynMesh(head.bare.solid!, propMaterialBare(), owls, 'air-owl-heads', owlHeadAt)
  const owlEyes = dynMesh(head.prop.glow!, glowMaterial(), owls, 'air-owl-heads~glow', owlHeadAt)

  const deer: Critter[] = L.deer.map((d, i) => ({ x: d.x, y: d.y, z: d.z, ry: d.ry, s: d.s, ph: i * 1.7 }))
  const deerBodies: Item[] = deer.map((d) => ({ x: d.x, y: d.y, z: d.z, ry: d.ry, s: d.s }))
  const neckAt = (c: Critter, m: THREE.Matrix4) => m.compose(_p.set(c.x + Math.sin(c.ry) * 0.5 * c.s, c.y + 1.05 * c.s, c.z + Math.cos(c.ry) * 0.5 * c.s), _q.setFromAxisAngle(Y, c.ry), _s.setScalar(c.s))
  const does = deer.filter((_, i) => !L.deer[i].stag)
  const stags = deer.filter((_, i) => L.deer[i].stag)
  const doeHeads = dynMesh(deerHead(false).bare.solid!, propMaterialBare(), does, 'air-deer-heads', neckAt)
  const stagHeads = dynMesh(deerHead(true).bare.solid!, propMaterialBare(), stags, 'air-deer-heads', neckAt)

  const squirrels: Critter[] = L.squirrels.map((q, i) => ({ ...q, s: 1.6, ph: i * 1.3 }))
  const sqAt = (c: Critter, m: THREE.Matrix4) => m.compose(_p.set(c.x, c.y, c.z), _q.setFromAxisAngle(Y, c.ry), _s.setScalar(c.s))
  const squirrelMesh = dynMesh(squirrel().bare.solid!, propMaterialBare(), squirrels, 'air-squirrels', sqAt)

  // owls gliding in slow circles over the Great Tree, the glade and the ravine
  const flyers: Critter[] = [
    { x: SITES.great.x, y: groundHeight(SITES.great.x, SITES.great.z) + 56, z: SITES.great.z, ry: 0, s: 36, ph: 0 },
    { x: SITES.glade.x, y: groundHeight(SITES.glade.x, SITES.glade.z) + 27, z: SITES.glade.z, ry: 0, s: 19, ph: 2.1 },
    { x: SITES.bridge.x, y: groundHeight(SITES.bridge.x, SITES.bridge.z) + 24, z: SITES.bridge.z, ry: 0, s: 33, ph: 4.2 },
  ]
  const flyAt = (c: Critter, m: THREE.Matrix4, t = 0) => {
    const w = c.ph === 2.1 ? -0.16 : 0.12
    const a = t * w + c.ph
    const x = c.x + Math.cos(a) * c.s, z = c.z + Math.sin(a) * c.s
    const vx = -Math.sin(a) * Math.sign(w), vz = Math.cos(a) * Math.sign(w)
    _e.set(0.05 * Math.sin(t * 0.7 + c.ph), Math.atan2(vx, vz), -0.32 * Math.sign(w))
    return m.compose(_p.set(x, c.y + 0.9 * Math.sin(t * 0.6 + c.ph), z), _q.setFromEuler(_e), _s.setScalar(1.7))
  }
  const flyMesh = dynMesh(owlGlide().bare.solid!, propMaterialBare(), flyers, 'air-owls-flying', flyAt)
  flyMesh.frustumCulled = false

  const motes = new THREE.InstancedMesh(moteGeo(), M.mote, L.motes.length)
  motes.name = 'air-motes'
  L.motes.forEach((o, i) => motes.setMatrixAt(i, _m4.makeTranslation(o.x, o.y, o.z)))
  motes.instanceMatrix.needsUpdate = true
  motes.computeBoundingSphere()

  return { L, M, cols, lands, setPieces, hung, props, gate: lm.gate, ruins: lm.ruins, owls, owlBodies, owlHeads, owlEyes, owlBody: owlBody(), deer, deerBodies, deerBody: deerBody(), does, stags, doeHeads, stagHeads, squirrels, squirrelMesh, flyers, flyAt, flyMesh, motes }
}

// ---------------------------------------------------------------------------------------------------------
// Drawing helpers

/** One prop family: solid (snowy unless `mat` says otherwise) plus its glow, instanced at every item. */
function Fam({ name, prop, items, shadow = false, cull, cell = 280, mat, glow }: { name: string; prop: Prop; items: Item[]; shadow?: boolean; cull?: number; cell?: number; mat?: THREE.Material; glow?: THREE.Material }) {
  if (!items.length) return null
  return (
    <>
      {prop.solid && <InstancedProps name={name} geometry={prop.solid} material={mat ?? propMaterial()} items={items} castShadow={shadow} cull={cull} cell={cell} />}
      {prop.glow && <InstancedProps name={`${name}~glow`} geometry={prop.glow} material={glow ?? glowMaterial()} items={items} receiveShadow={false} cull={cull} cell={cell} />}
    </>
  )
}

function Land({ name, b, at, shadow, scale = 1, glow, mat }: { name: string; b: Built; at: Placed; shadow: boolean; scale?: number; glow?: THREE.Material; mat?: THREE.Material }) {
  return (
    <group name={name} position={[at.x, at.y, at.z]} rotation={[0, at.yaw, 0]} scale={scale}>
      {b.prop.solid && <mesh geometry={b.prop.solid} material={mat ?? propMaterial()} castShadow={shadow} receiveShadow />}
      {b.bare.solid && <mesh geometry={b.bare.solid} material={propMaterialBare()} receiveShadow />}
      {b.prop.glow && <mesh name={`${name}~glow`} geometry={b.prop.glow} material={glow ?? glowMaterial()} />}
    </group>
  )
}

/** Lettering laid on a landmark-local anchor, facing the landmark's +z. */
function Lettering({ at, p, children, size, color = '#fff1d6', outline = '#3a2414', tilt = 0, lineHeight = 1.15, width }: { at: Placed; p: [number, number, number]; children: string; size: number; color?: string; outline?: string | null; tilt?: number; lineHeight?: number; width?: number }) {
  const [x, y, z] = worldPoint(at, p)
  return (
    <group name="air-lettering" position={[x, y, z]} rotation={[0, at.yaw, 0]}>
      <Text
        font={FONT_DISPLAY}
        fontSize={size}
        color={color}
        outlineWidth={outline ? size * 0.06 : 0}
        outlineColor={outline ?? '#000000'}
        rotation={[tilt, 0, 0]}
        anchorX="center"
        anchorY="middle"
        textAlign="center"
        lineHeight={lineHeight}
        maxWidth={width}
      >
        {children}
      </Text>
    </group>
  )
}

function landAnchor(lm: Landmark, k: string): [number, number, number] {
  return lm.anchors?.[k] ?? [0, 0, 0]
}

// ---------------------------------------------------------------------------------------------------------

export function LibrarySector() {
  const A = useMemo(build, [])
  const { L, M, props: P } = A

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    uTime.value = t
    M.pulse.color.setScalar(0.78 + 0.32 * Math.sin(t * 1.25))
    const cx = camera.position.x, cz = camera.position.z
    // owls look slowly about, pausing at each end of the turn
    let dirty = false
    for (let i = 0; i < A.owls.length; i++) {
      const o = A.owls[i]
      if (!nearCam(o, cx, cz, 240)) continue
      const k = Math.sin(t * 0.33 + o.ph)
      const yaw = o.ry + 1.25 * k * k * k + 0.12 * Math.sin(t * 1.9 + o.ph * 3)
      _e.set(0.12 * Math.sin(t * 0.21 + o.ph), yaw, 0.1 * Math.sin(t * 0.5 + o.ph * 1.7))
      _m4.compose(_p.set(o.x, o.y + 0.47 * o.s, o.z), _q.setFromEuler(_e), _s.setScalar(o.s))
      A.owlHeads.setMatrixAt(i, _m4)
      A.owlEyes.setMatrixAt(i, _m4)
      dirty = true
    }
    if (dirty) {
      A.owlHeads.instanceMatrix.needsUpdate = true
      A.owlEyes.instanceMatrix.needsUpdate = true
    }
    // deer graze (only posed when the camera is near the meadow)
    if (nearCam(A.deer[0], cx, cz, 260)) {
      poseDeer(A.does, A.doeHeads, t)
      poseDeer(A.stags, A.stagHeads, t)
    }
    // squirrels hop and turn on their logs
    dirty = false
    for (let i = 0; i < A.squirrels.length; i++) {
      const q = A.squirrels[i]
      if (!nearCam(q, cx, cz, 200)) continue
      const h = Math.max(0, Math.sin(t * 5.2 + q.ph))
      const hop = Math.sin(t * 0.45 + q.ph) > 0.2 ? h * h * 0.14 : 0
      _e.set(0, q.ry + 0.8 * Math.sin(t * 0.37 + q.ph * 2), 0)
      _m4.compose(_p.set(q.x, q.y + hop, q.z), _q.setFromEuler(_e), _s.setScalar(q.s))
      A.squirrelMesh.setMatrixAt(i, _m4)
      dirty = true
    }
    if (dirty) A.squirrelMesh.instanceMatrix.needsUpdate = true
    // owls gliding over the canopy
    for (let i = 0; i < A.flyers.length; i++) A.flyMesh.setMatrixAt(i, A.flyAt(A.flyers[i], _m4, t))
    A.flyMesh.instanceMatrix.needsUpdate = true
  })

  const gate = L.gate
  return (
    <group name="lantern-woods">
      {/* ground: trails, the frozen stream and pond, moss carpets and leaf drifts */}
      <mesh name="trails" geometry={L.trails} material={M.trail} receiveShadow />
      <mesh name="stream" geometry={L.stream} material={M.ice} receiveShadow />
      <mesh name="pond" geometry={L.pond} material={M.pondIce} receiveShadow />
      <mesh name="moss-patches" geometry={L.ground} material={M.moss} receiveShadow />

      {/* landmarks */}
      {A.lands.map((l) => (
        <Land key={l.name} name={l.name} b={l.b} at={l.at} shadow={l.shadow} scale={l.scale} glow={l.pulse ? M.pulse : undefined} mat={l.leafy ? M.canopy : undefined} />
      ))}
      <group name="set-pieces">
        {A.setPieces.solid && <mesh geometry={A.setPieces.solid} material={propMaterial()} receiveShadow />}
        {A.setPieces.bare && <mesh geometry={A.setPieces.bare} material={propMaterialBare()} receiveShadow />}
        {A.setPieces.glow && <mesh name="set-pieces~glow" geometry={A.setPieces.glow} material={glowMaterial()} />}
      </group>

      {/* the forest: giants, young broadleaf, bare winter trees, birch scrub toward the railway */}
      {P.giants.map((g, k) => (
        <Fam key={k} name={['giant-oaks', 'giant-elders', 'giant-twisted'][k]} prop={g} items={L.giants[k]} shadow mat={M.canopy} />
      ))}
      <Fam name="young-trees" prop={P.young} items={L.young} shadow mat={M.canopy} />
      <Fam name="bare-trees" prop={P.bare} items={L.bare} shadow />
      <Fam name="birches" prop={P.birch} items={L.birch} shadow />

      {/* undergrowth */}
      <Fam name="holly" prop={P.holly} items={L.holly} cull={240} />
      <Fam name="snowberry" prop={P.snowberry} items={L.snowberry} cull={210} />
      <Fam name="ferns" prop={P.ferns} items={L.ferns} cull={170} mat={propMaterialBare()} />
      <Fam name="toadstools" prop={P.toadstools} items={L.mushRed} cull={150} />
      <Fam name="glowcaps" prop={P.glowcaps} items={L.mushGlow} cull={230} />
      <Fam name="leaf-litter" prop={P.leaves} items={L.leafPiles} cull={170} />
      <Fam name="fairy-rings" prop={P.fairy} items={L.fairy} />
      <Fam name="mossy-logs" prop={P.logs} items={L.logs} cull={260} cell={420} />
      <Fam name="stumps" prop={P.stumps} items={L.stumps} cull={240} cell={420} />
      <Fam name="boulders" prop={P.boulders} items={L.boulders} />

      {/* lanterns: posts along the path and trails, lanterns hung in the boughs, far lights on the hills */}
      <InstancedProps name="lantern-posts" geometry={P.post.solid!} material={propMaterial()} items={L.posts} />
      <InstancedProps name="lantern-posts~glow" geometry={P.post.glow!} material={M.flicker} items={L.posts} receiveShadow={false} />
      <InstancedProps name="path-lanterns" geometry={P.stake.solid!} material={propMaterial()} items={L.stakes} />
      <InstancedProps name="path-lanterns~glow" geometry={P.stake.glow!} material={M.flicker} items={L.stakes} receiveShadow={false} />
      <InstancedProps name="air-lanterns" geometry={P.hanging.prop.solid!} material={M.swaySolid} items={A.hung} />
      <InstancedProps name="air-lanterns~glow" geometry={P.hanging.prop.glow!} material={M.swayGlow} items={A.hung} receiveShadow={false} />

      {/* reading-forest furniture */}
      <Fam name="benches" prop={P.bench} items={L.benches} cull={240} />
      <Fam name="book-piles" prop={P.pile} items={L.bookPiles} cull={170} />
      <Fam name="pages" prop={P.pages} items={L.pageItems} cull={120} mat={propMaterialBare()} />
      {P.stacks.map((s, k) => (
        <Fam key={k} name="book-stacks" prop={s} items={L.stacks[k]} shadow />
      ))}
      <Fam name="owl-boxes" prop={P.owlBox} items={L.owlBoxes} cull={240} />
      <Fam name="signposts" prop={P.sign} items={L.signs} cull={200} />
      <Fam name="free-libraries" prop={P.freeLib} items={L.freeLibs} cull={220} />
      <Fam name="ivy-pillars" prop={P.pillar} items={L.pillars} />
      <Fam name="waystones" prop={P.way} items={L.waystones} cull={280} glow={M.pulse} />
      <Fam name="fence" prop={P.fence} items={L.fence} cull={300} />

      {/* the backdrop: tiers of canopy up the hills, lantern lights among them */}
      <Fam name="far-giants" prop={P.far[0]} items={L.far[0]} mat={M.canopy} />
      <Fam name="far-giants" prop={P.far[1]} items={L.far[1]} mat={M.canopy} />
      <Fam name="far-lanterns" prop={P.farLantern} items={L.farLanterns} glow={M.flicker} />

      {/* critters */}
      <Fam name="air-owls" prop={bareProp(A.owlBody)} items={A.owlBodies} mat={propMaterialBare()} />
      <primitive object={A.owlHeads} />
      <primitive object={A.owlEyes} />
      <primitive object={A.flyMesh} />
      <Fam name="deer" prop={bareProp(A.deerBody)} items={A.deerBodies} mat={propMaterialBare()} />
      <primitive object={A.doeHeads} />
      <primitive object={A.stagHeads} />
      <primitive object={A.squirrelMesh} />
      <primitive object={A.motes} />

      {/* lettering: the gate's signboard, the two fingerposts, the Scriptorium's tablet */}
      <Lettering at={gate} p={landAnchor(A.gate, 'sign')} size={0.56}>
        Lantern Woods
      </Lettering>
      {L.finger.map((f, i) => (
        <Lettering key={i} at={f} p={[0, (FINGER_BOARDS[0] + FINGER_BOARDS[3]) / 2, 0.11]} size={0.2} lineHeight={(FINGER_BOARDS[0] - FINGER_BOARDS[1]) / 0.2} color="#3a2414" outline={null}>
          {i === 0 ? 'Poetry Glade\nScriptorium\nCipher Stones\nThe Library' : 'The Great Tree\nBook Bridge\nHollow Log\nDeer Meadow'}
        </Lettering>
      ))}
      <Lettering at={L.ruins} p={landAnchor(A.ruins, 'plaque')} size={0.24} color="#46443e" outline={null} tilt={-0.08}>
        SCRIPTORIUM
      </Lettering>

      <StaticColliders shapes={A.cols} />
    </group>
  )
}
