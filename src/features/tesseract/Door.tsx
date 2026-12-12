/**
 * The secret door in the library's back bookcase (tesseract.md §4 and §5). The library draws it (places/Library.tsx,
 * inside its 110 m Detail), so everything here is in the POI's local frame:
 * - the leaf (the library's own bookcase, built round its hinge) and the red lever book on its top shelf;
 * - while it's shut, a hairline of gold light round the leaf;
 * - once it opens, the glowing gap, five threads of light reaching into the room, and dust motes drifting out.
 *
 * Within 7 m of the gap inside the hall the lever book tips (0.25 s) and the leaf swings open (0.9 s); past 9 m it
 * swings shut. Walking into the open gap, or E within 2.6 m, starts `float`. Shut, the gap has its collider; open, the
 * leaf has one, so you walk round its edge (it swings into the right half of the gap). While the feature is off (in
 * production for now, or switched off after a failure) the leaf stays shut and nothing glows.
 *
 * Five draws, all on the library's shared materials, so the overworld gains no shader program. One frame hook, idle
 * beyond 40 m and while you float.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { activeId, featureOn, registerInteractable, startActivity, useFeatureFrame } from '../../activity'
import { player } from '../../lib/runtime'
import { type ColliderDef, FixedColliders, glowMaterial, propMaterialBare } from '../../world/sectors/scatter'
import { Asm, type V3 } from '../../world/sectors/library/asm'
import type { SecretDoor } from '../../world/sectors/library/poi'
import { DOOR, ROOM, toLocal, toWorld } from './constants'
import { door as st } from './state'
import type { FloatParams } from './entry'

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const easeOut = (x: number) => 1 - (1 - x) ** 3
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)

// ---- geometry (built once) ----------------------------------------------------------------------------------------
const Z_SEAM = DOOR.front + 0.028 // just proud of the uprights' front faces
/**
 * The five threads, from inside the gap to points in the room. The design's island and gallery-rail threads, and its
 * floor thread at x 0.4, would pass through the open leaf (it swings into the right half of the gap) or the gallery
 * deck, so those three end at the desk's back corner, the gallery's front edge and the floor at x −0.4 instead.
 */
const THREADS: [V3, V3][] = [
  [[-0.5, 1.0, -13.0], [-2.3, 0.9, -11.6]], // the green armchair's back
  [[-0.3, 0.35, -13.2], [-1.0, 0.1, -6.1]], // a reading-table leg
  [[-0.75, 1.4, -13.2], [2.5, 1.12, -4.45]], // the circulation desk's back corner
  [[-0.4, 2.5, -12.86], [-1.5, 4.4, -12.25]], // the gallery's front edge
  [[-0.1, 0.1, -13.2], [-0.4, 0.0, -9.5]], // the floor
]

/** The hairline (first, `hair` vertices) and the threads (the rest), in one glow geometry drawn by ranges. */
function glowGeometry() {
  const hair = new Asm(), threads = new Asm()
  const o = { glow: true, intensity: 1.4 }, w = 0.012, h = DOOR.h - 0.06
  for (const s of [-1, 1]) hair.box(w, h, 0.01, '#ffc77a', [s * DOOR.half, 0.06 + h / 2, Z_SEAM], 0, o)
  hair.box(DOOR.half * 2, w, 0.03, '#ffc77a', [0, DOOR.h + 0.046, DOOR.front + 0.04], 0, o)
  hair.box(DOOR.half * 2, 0.006, w, '#ffc77a', [0, 0.064, DOOR.front + w / 2], 0, o)
  for (const [a, b] of THREADS) threads.beam(a, b, 0.006, '#ffcf86', 4, { glow: true, intensity: 1.3 })
  const hg = hair.build().prop.glow!, tg = threads.build().prop.glow!
  const g = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'color'] as const) {
    const a = hg.getAttribute(name), b = tg.getAttribute(name)
    if (!a || !b) continue
    const arr = new Float32Array(a.array.length + b.array.length)
    arr.set(a.array as Float32Array, 0)
    arr.set(b.array as Float32Array, a.array.length)
    g.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize))
  }
  g.computeBoundingSphere()
  const hairN = hg.getAttribute('position').count
  g.setDrawRange(0, hairN)
  return { geo: g, hair: hairN, threads: tg.getAttribute('position').count }
}

/**
 * The glowing gap: a 1.5 × 2.5 m plane with a radial gradient in its vertex colours, centred on its middle, 2 cm in
 * front of the back wall's dado (whose face stands 7 cm off the wall).
 */
const PORTAL = { w: 1.5, h: 2.5, y: 1.3, z: DOOR.back + 0.09 }
function portalGeometry() {
  const nx = 12, ny = 20, pos: number[] = [], col: number[] = [], idx: number[] = []
  const stops = [new THREE.Color('#fff6dc'), new THREE.Color('#ffbe6a'), new THREE.Color('#b06a2a')]
  const c = new THREE.Color()
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const x = (i / nx - 0.5) * PORTAL.w, y = (j / ny - 0.5) * PORTAL.h
      pos.push(x, y, 0)
      const r = Math.min(1, Math.hypot(x / (PORTAL.w / 2), y / (PORTAL.h / 2)) / Math.SQRT2 + 0.12)
      if (r < 0.55) c.copy(stops[0]).lerp(stops[1], r / 0.55)
      else c.copy(stops[1]).lerp(stops[2], (r - 0.55) / 0.45)
      col.push(c.r * 1.8, c.g * 1.8, c.b * 1.8)
    }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1
      idx.push(a, b, e, a, e, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

/** Dust motes: tiny glowing octahedra whose corners the frame hook moves. */
const MOTES = 80
const MOTE_AXES: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
function moteGeometry() {
  const pos = new Float32Array(MOTES * 6 * 3), col = new Float32Array(MOTES * 6 * 3), idx: number[] = []
  const c = new THREE.Color('#ffd9a0').multiplyScalar(1.6)
  for (let i = 0; i < MOTES * 6; i++) col.set([c.r, c.g, c.b], i * 3)
  const faces = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]
  for (let m = 0; m < MOTES; m++) for (const f of faces) idx.push(m * 6 + f[0], m * 6 + f[1], m * 6 + f[2])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setIndex(idx)
  // the motes stay within a few metres of the gap
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.3, DOOR.front + 1.2), 4)
  return g
}
/** Each mote's start in the gap and its phase (fixed, from a small hash). */
const MOTE_SEED = Array.from({ length: MOTES }, (_, i) => {
  const h = (k: number) => {
    const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
    return s - Math.floor(s)
  }
  return { x: (h(1) - 0.5) * 1.4, y: 0.2 + h(2) * 2.2, ph: h(3), w: 0.6 + h(4) * 0.8 }
})

/** The open leaf's box: the case (x −2·half…0, z −d…0 from its hinge) turned by DOOR.open about the hinge. */
function openLeafBox(): ColliderDef[] {
  const d = DOOR.front - DOOR.back, c = Math.cos(DOOR.open), s = Math.sin(DOOR.open)
  const x = -DOOR.half, z = -d / 2
  const position: V3 = [DOOR.half + x * c + z * s, DOOR.h / 2, DOOR.front - x * s + z * c]
  return [{ shape: 'cuboid', args: [DOOR.half, DOOR.h / 2, d / 2], position, rotation: [0, DOOR.open, 0] }]
}

// ---- the door -----------------------------------------------------------------------------------------------------
const _l = new THREE.Vector3()

export function TesseractDoor({ door, fill }: { door: SecretDoor; fill: readonly ColliderDef[] }) {
  const [on, setOn] = useState(() => featureOn('tesseract'))
  const onRef = useRef(on)
  const [shut, setShut] = useState(true)
  const shutRef = useRef(true)
  const leafCols = useMemo(() => openLeafBox(), [])
  const leaf = useRef<THREE.Group>(null)
  const lever = useRef<THREE.Group>(null)
  const glowMesh = useRef<THREE.Mesh>(null)
  const portal = useRef<THREE.Mesh>(null)
  const motes = useRef<THREE.Mesh>(null)
  const glow = useMemo(() => glowGeometry(), [])
  const portalGeo = useMemo(() => portalGeometry(), [])
  const moteGeo = useMemo(() => moteGeometry(), [])
  const run = useRef({ armed: true, away: 0, starting: false, range: 0 })

  /** Into the pocket, from the prompt or a walk-in (once: a pending start or a running activity ignores it). */
  const start = useMemo(
    () => () => {
      const r = run.current
      if (r.starting || activeId()) return
      r.starting = true
      r.armed = false
      void startActivity<FloatParams>('float', { from: 'door' }).finally(() => {
        r.starting = false
      })
    },
    [],
  )

  useEffect(() => {
    st.mounted = true
    const off = registerInteractable({
      id: 'tesseract-door',
      pos: toWorld(0, DOOR.prompt.y, DOOR.front, new THREE.Vector3()),
      radius: DOOR.prompt.r,
      priority: 0,
      when: () => featureOn('tesseract') && st.t > 0,
      label: () => 'Step behind the shelves',
      action: start,
    })
    return () => {
      st.mounted = false
      off()
    }
  }, [start])

  useFeatureFrame((state, dt) => {
    const now = featureOn('tesseract')
    if (now !== onRef.current) {
      onRef.current = now
      setOn(now)
    }
    if (activeId() === 'float') return // the walker is in the pocket: the door holds as it was
    const r = run.current
    toLocal(player.pos.x, player.pos.y, player.pos.z, _l)
    const feetY = _l.y - 1.6, dz = _l.z - DOOR.front
    const d = Math.hypot(_l.x, dz)
    const T = DOOR.leverS + DOOR.swingS
    const far = d > 40 || Math.abs(feetY) > 20
    if (far && st.t === 0 && st.force === null) return
    // where the door wants to be: open while the walker is near it inside the hall
    const inHall = Math.abs(_l.x) < ROOM.IN.x + 0.3 && _l.z > ROOM.IN.z0 - 0.3 && _l.z < ROOM.IN.z1 + 0.6 && feetY > -1 && feetY < 7
    const want = st.force ?? (now && inHall && d < (st.t > 0 ? DOOR.closeR : DOOR.openR))
    if (far) st.t = want ? T : 0 // nobody can see it: no swing
    else st.t = Math.min(T, Math.max(0, st.t + (want ? dt : -dt)))
    const tip = easeOut(clamp01(st.t / DOOR.leverS))
    const swing = DOOR.open * easeInOut(clamp01((st.t - DOOR.leverS) / DOOR.swingS))
    st.open = swing > DOOR.open * 0.8
    if ((st.t === 0) !== shutRef.current) {
      shutRef.current = st.t === 0
      setShut(shutRef.current)
    }
    if (leaf.current) leaf.current.rotation.y = swing
    if (lever.current) lever.current.rotation.x = door.lever.tilt + (DOOR.leverTilt - door.lever.tilt) * tip
    // the hairline while shut, the threads once it swings
    const range = swing > 0 ? 1 : 0
    if (range !== r.range) {
      r.range = range
      if (range) glow.geo.setDrawRange(glow.hair, glow.threads)
      else glow.geo.setDrawRange(0, glow.hair)
    }
    const t = state.clock.elapsedTime
    const p = portal.current
    if (p) {
      p.visible = swing > 0
      if (p.visible) p.scale.setScalar(1 + 0.03 * Math.sin((t * Math.PI * 2) / 4))
    }
    const m = motes.current
    if (m) {
      m.visible = swing > 0.3 && d < 25
      if (m.visible) moveMotes(moteGeo, t, swing / DOOR.open)
    }
    // walking in: the body centre in the open gap; it re-arms once you've stood back from it for a moment
    if (!now) return
    if (r.armed && st.open && Math.abs(_l.x) < DOOR.walk.half && _l.z < DOOR.walk.z && feetY > -0.5 && feetY < 1.2) {
      start()
    } else if (!r.armed) {
      if (d > DOOR.rearm.r) {
        r.away += dt
        if (r.away > DOOR.rearm.s) r.armed = true
      } else r.away = 0
    }
  })

  return (
    <group name="tesseract-door">
      <group ref={leaf} position={door.hinge}>
        {door.leaf.solid && <mesh name="tesseract-door-leaf" geometry={door.leaf.solid} material={propMaterialBare()} receiveShadow />}
        {door.leaf.glow && <mesh name="tesseract-door-leaf~glow" geometry={door.leaf.glow} material={glowMaterial()} />}
        <group ref={lever} position={door.lever.at} rotation-x={door.lever.tilt}>
          <mesh name="tesseract-door-lever" geometry={door.lever.geo} material={propMaterialBare()} receiveShadow />
        </group>
      </group>
      {on && (
        <>
          <mesh name="tesseract-door~glow" ref={glowMesh} geometry={glow.geo} material={glowMaterial()} />
          <mesh name="tesseract-door-gap~glow" ref={portal} geometry={portalGeo} material={glowMaterial()} position={[0, PORTAL.y, PORTAL.z]} visible={false} />
          <mesh name="tesseract-door-motes~glow" ref={motes} geometry={moteGeo} material={glowMaterial()} visible={false} />
        </>
      )}
      <FixedColliders colliders={shut ? fill : leafCols} />
    </group>
  )
}

/** The motes drift out of the gap into the room over 8 s each, swaying, swelling and shrinking away. */
function moveMotes(g: THREE.BufferGeometry, t: number, k: number) {
  const a = g.getAttribute('position') as THREE.BufferAttribute
  const arr = a.array as Float32Array
  for (let i = 0; i < MOTES; i++) {
    const s = MOTE_SEED[i]
    const u = (t / 8 + s.ph) % 1
    const x = s.x * (1 + u * 0.8) + 0.18 * Math.sin(t * s.w + i * 7)
    const y = s.y + 0.15 * Math.sin(t * 0.9 * s.w + i * 3) + 0.25 * u
    const z = DOOR.back + 0.15 + u * 3.2
    const r = 0.011 * Math.sin(Math.PI * u) * k
    for (let v = 0; v < 6; v++) {
      const ax = MOTE_AXES[v], o = (i * 6 + v) * 3
      arr[o] = x + ax[0] * r
      arr[o + 1] = y + ax[1] * r
      arr[o + 2] = z + ax[2] * r
    }
  }
  a.needsUpdate = true
}
