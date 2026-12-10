/**
 * Everything that moves in the lake sector, driven by ONE useFrame and a handful of instanced meshes:
 * arctic foxes trotting their trails round the small ponds, mallards paddling (and up-ending) in the open
 * water under the icefall, otters belly-sliding on Long Lake, dark fish drifting under the clear-ice window,
 * a V of geese on a long narrow loop over the sector, and soft chimney smoke from every shanty, the boathouse and
 * the cabin (two puffs a chimney).
 * Matrices are only rewritten for things within reach of the camera; nothing is allocated per frame.
 */
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { lakeById, lakePoint } from '../biomes/lake'
import { groundHeight } from '../../shape'
import { buildProp, type Part, propMaterialBare } from '../scatter'
import { at, box, cone, sph, smokeMaterial, stick, type V3 } from './kit'
import { FISH_WINDOW, iceUnder, iceY, lakeUV, OPEN_WATER } from './ice'
import { FOX_TRAILS, OTTER_LANES } from './layout'
import { LINE_CLEAR, pointClear } from './corridor'

const P = Math.PI

// ---------------------------------------------------------------------------------------------------------
// bodies (all face +Z)

/** An arctic fox in its winter coat: off-white (so it still reads against the snow), grey-brown legs and tail
 * tip, dark ear backs, black nose and eyes. Vertex-coloured; the per-instance colour tints it (the grey fox). */
function foxGeo() {
  const W = '#efe7da', G = '#8f8580', D = '#5b5354', K = '#141418'
  const parts: Part[] = [
    { geo: sph(0.2, 8, 6), color: W, pos: [0, 0.37, 0], scale: [0.82, 0.82, 1.75] },
    { geo: sph(0.15, 8, 6), color: W, pos: [0, 0.42, 0.24] },
    { geo: sph(0.13, 8, 6), color: W, pos: [0, 0.53, 0.43] },
    { geo: cone(0.06, 0.17, 5).rotateX(P / 2), color: W, pos: [0, 0.5, 0.59] },
    { geo: sph(0.028, 4, 3), color: K, pos: [0, 0.5, 0.675] },
    { geo: cone(0.05, 0.12, 4), color: D, pos: [-0.07, 0.66, 0.41] },
    { geo: cone(0.05, 0.12, 4), color: D, pos: [0.07, 0.66, 0.41] },
    { geo: sph(0.022, 4, 3), color: K, pos: [-0.055, 0.56, 0.53] },
    { geo: sph(0.022, 4, 3), color: K, pos: [0.055, 0.56, 0.53] },
    { geo: sph(0.11, 7, 5), color: W, pos: [0, 0.44, -0.46], scale: [1, 1, 2.4], rot: [-0.35, 0, 0] },
    { geo: sph(0.085, 6, 4), color: G, pos: [0, 0.3, -0.78], scale: [1, 1, 1.6], rot: [-0.5, 0, 0] },
    stick([-0.07, 0.32, 0.22], [-0.07, 0.14, 0.31], 0.032, 0.028, W, 4),
    stick([-0.07, 0.14, 0.31], [-0.07, 0, 0.37], 0.028, 0.026, G, 4),
    stick([0.07, 0.32, 0.22], [0.07, 0.14, 0.15], 0.032, 0.028, W, 4),
    stick([0.07, 0.14, 0.15], [0.07, 0, 0.1], 0.028, 0.026, G, 4),
    stick([-0.07, 0.32, -0.22], [-0.07, 0.14, -0.15], 0.034, 0.028, W, 4),
    stick([-0.07, 0.14, -0.15], [-0.07, 0, -0.1], 0.028, 0.026, G, 4),
    stick([0.07, 0.32, -0.22], [0.07, 0.14, -0.31], 0.034, 0.028, W, 4),
    stick([0.07, 0.14, -0.31], [0.07, 0, -0.38], 0.028, 0.026, G, 4),
  ]
  return buildProp(parts).solid!
}

function duckGeo() {
  return buildProp([
    { geo: sph(0.17, 8, 6), color: '#8c8478', pos: [0, 0.07, 0], scale: [0.85, 0.62, 1.4] },
    { geo: sph(0.085, 7, 5), color: '#2f6b45', pos: [0, 0.25, 0.17] },
    { geo: cone(0.032, 0.1, 4).rotateX(P / 2), color: '#e0b030', pos: [0, 0.23, 0.28] },
    { geo: cone(0.055, 0.12, 4).rotateX(-P / 2 - 0.4), color: '#2b2b30', pos: [0, 0.12, -0.25] },
    { geo: box(0.02, 0.05, 0.12), color: '#3b5fae', pos: [0.13, 0.1, -0.02] },
    { geo: box(0.02, 0.05, 0.12), color: '#3b5fae', pos: [-0.13, 0.1, -0.02] },
    { geo: sph(0.09, 6, 4), color: '#f2f0ea', pos: [0, 0.17, 0.1], scale: [0.9, 0.3, 0.9] },
  ]).solid!
}

function otterGeo() {
  const Bn = '#5a4232'
  return buildProp([
    { geo: sph(0.14, 8, 6), color: Bn, pos: [0, 0.11, 0], scale: [1, 0.72, 3.1] },
    { geo: sph(0.11, 8, 6), color: '#a08060', pos: [0, 0.09, 0.3], scale: [0.9, 0.6, 1.4] },
    { geo: sph(0.1, 8, 6), color: Bn, pos: [0, 0.14, 0.5], scale: [1, 0.85, 1.2] },
    { geo: sph(0.025, 4, 3), color: '#1a1a1e', pos: [0, 0.14, 0.62] },
    { geo: sph(0.03, 4, 3), color: Bn, pos: [-0.07, 0.22, 0.46] },
    { geo: sph(0.03, 4, 3), color: Bn, pos: [0.07, 0.22, 0.46] },
    { geo: cone(0.07, 0.5, 5).rotateX(-P / 2), color: Bn, pos: [0, 0.08, -0.68] },
    stick([-0.11, 0.08, 0.25], [-0.14, 0.03, -0.05], 0.03, 0.025, Bn, 4),
    stick([0.11, 0.08, 0.25], [0.14, 0.03, -0.05], 0.03, 0.025, Bn, 4),
  ]).solid!
}

function fishGeo() {
  const tail = new THREE.BufferGeometry()
  tail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.28, -0.14, 0, -0.5, 0.14, 0, -0.5], 3))
  return buildProp([
    { geo: sph(0.1, 8, 3), color: '#0a1d25', scale: [0.85, 0.1, 3.0] },
    { geo: tail, color: '#0a1d25' },
  ]).solid!
}

function gooseGeo() {
  return buildProp([
    { geo: sph(0.25, 8, 6), color: '#8a8070', scale: [0.85, 0.72, 1.9] },
    { geo: sph(0.2, 7, 5), color: '#d8d0c4', pos: [0, -0.06, 0.1], scale: [0.8, 0.5, 1.5] },
    stick([0, 0.06, 0.38], [0, 0.13, 0.86], 0.05, 0.04, '#1e1e22', 5),
    { geo: sph(0.08, 6, 5), color: '#1e1e22', pos: [0, 0.14, 0.93], scale: [0.9, 0.9, 1.3] },
    { geo: box(0.15, 0.05, 0.08), color: '#f4f2ec', pos: [0, 0.12, 0.9] },
    { geo: cone(0.03, 0.08, 4).rotateX(P / 2), color: '#1e1e22', pos: [0, 0.13, 1.04] },
    { geo: cone(0.12, 0.2, 5).rotateX(-P / 2), color: '#f4f2ec', pos: [0, 0.02, -0.52] },
  ]).solid!
}

/** Both wings as one geometry; scaling it in y between −1 and 1 flaps them (double-sided quads). */
function wingsGeo() {
  const pos: number[] = []
  for (const s of [-1, 1]) {
    const a = [s * 0.15, 0, 0.18], b = [s * 1.15, 0.55, -0.12], c = [s * 0.9, 0.45, -0.42], d = [s * 0.15, 0, -0.26]
    pos.push(...a, ...b, ...c, ...a, ...c, ...d)
    pos.push(...a, ...c, ...b, ...a, ...d, ...c)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  return buildProp([{ geo: g, color: '#6e665c' }]).solid!
}

// ---------------------------------------------------------------------------------------------------------

let _fishMat: THREE.MeshStandardMaterial | null = null
function fishMaterial() {
  if (!_fishMat) {
    _fishMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 })
    _fishMat.polygonOffset = true
    _fishMat.polygonOffsetFactor = -6
    _fishMat.polygonOffsetUnits = -18
  }
  return _fishMat
}

const _o = new THREE.Object3D()
function mesh(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, n: number, shadow = false) {
  const m = new THREE.InstancedMesh(geo, mat, n)
  m.name = name
  m.frustumCulled = false
  m.castShadow = shadow
  m.receiveShadow = true
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  return m
}
function put(m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, ry: number, rx = 0, s = 1, sy = s) {
  _o.position.set(x, y, z)
  _o.rotation.set(rx, ry, 0)
  _o.scale.set(s, sy, s)
  _o.updateMatrix()
  m.setMatrixAt(i, _o.matrix)
}

type Trail = { x: Float32Array; y: Float32Array; z: Float32Array; s: Float32Array; len: number; speed: number; s0: number }

const NEAR = 260 * 260
const SMOKE_NEAR = 340 * 340
/** puffs per chimney */
const PUFFS = 2
/** A fox's reach from its origin (nose to tail tip, 0.95 m), added to the corridor's width for its trail. */
const FOX_CLEAR = LINE_CLEAR + 1.0
/** the geese's loop: an ellipse over the sector's centre line, long along it and narrow across it */
const GEESE = { r: 330, radial: 170, lateral: 55, y: 47 }

function near(x: number, z: number, cx: number, cz: number, lim = NEAR) {
  return (x - cx) * (x - cx) + (z - cz) * (z - cz) < lim
}

export function Critters({ smoke }: { smoke: V3[] }) {
  const world = useMemo(() => {
    // fox trails: closed loops round the ponds, resampled by arc length
    const trails: Trail[] = FOX_TRAILS.map((t, k) => {
      const L = lakeById(t.lake)
      const N = 140
      const x = new Float32Array(N + 1), y = new Float32Array(N + 1), z = new Float32Array(N + 1), s = new Float32Array(N + 1)
      for (let i = 0; i <= N; i++) {
        const th = (i / N) * P * 2
        let out = t.out
        let [px, pz] = lakePoint(L, th, out)
        // twinB's trail runs along the railway: on that side the fox keeps to the edge of the ice, clear of the
        // corridor by its own length (lake/corridor.ts)
        while (out > -2 && !pointClear(px, pz, FOX_CLEAR)) [px, pz] = lakePoint(L, th, (out -= 0.1))
        x[i] = px
        z[i] = pz
        // on the snow, or on whichever sheet reaches here: twinB's own ice by the railway, twinA's where twinB's trail
        // crosses it (20 cm lower); off the ice, the ground (the pool's bank dips under its ice level in places)
        y[i] = Math.max(groundHeight(px, pz), iceUnder(px, pz))
        s[i] = i ? s[i - 1] + Math.hypot(px - x[i - 1], pz - z[i - 1]) : 0
      }
      return { x, y, z, s, len: s[N], speed: t.speed, s0: k * 37 }
    })
    const long = lakeById('long'), tarn = lakeById('tarn')
    const otters = OTTER_LANES.map(([a, b, c, d]) => {
      const [x0, z0] = lakeUV(long, a, b)
      const [x1, z1] = lakeUV(long, c, d)
      return { x0, z0, x1, z1, y: iceY(long) }
    })
    const [fx, fz] = lakeUV(long, FISH_WINDOW.u, FISH_WINDOW.v)
    const [ox, oz] = lakeUV(tarn, OPEN_WATER.fu * tarn.a, OPEN_WATER.fv * tarn.b)
    const [gx, gz] = at(GEESE.r, 0)
    const ux = Math.sin(Math.PI / 6), uz = -Math.cos(Math.PI / 6) // outward along the centre line
    const M = {
      foxes: mesh('foxes', foxGeo(), propMaterialBare(), trails.length, true),
      ducks: mesh('ducks', duckGeo(), propMaterialBare(), 6),
      otters: mesh('otters', otterGeo(), propMaterialBare(), otters.length),
      fish: mesh('fish', fishGeo(), fishMaterial(), 5),
      geese: mesh('air-geese', gooseGeo(), propMaterialBare(), 7),
      wings: mesh('air-geese-wings', wingsGeo(), propMaterialBare(), 7),
      puffs: mesh('air-smoke', new THREE.IcosahedronGeometry(1, 2), smokeMaterial(), Math.min(24, smoke.length * PUFFS)),
    }
    M.puffs.renderOrder = 3
    // the geese cross the railway 47 m up, in flight: nothing the corridor survey should count (rail/conflicts.ts)
    M.geese.userData.surveySkip = M.wings.userData.surveySkip = true
    const c = new THREE.Color()
    for (let i = 0; i < trails.length; i++) M.foxes.setColorAt(i, c.set(i === 1 ? '#8a8078' : '#ffffff'))
    for (let i = 0; i < 6; i++) M.ducks.setColorAt(i, c.set(i % 3 === 2 ? '#c9a27e' : '#ffffff'))
    const sources = smoke.slice(0, 12)
    const fish = { x: fx, z: fz, y: iceY(long) + 0.016 }
    const duck = { x: ox, z: oz, y: iceY(tarn) }

    /** Write this frame's matrices; `all` ignores the distance gates (first frame, so everything starts in place). */
    function update(t: number, cx: number, cz: number, all: boolean) {
      // foxes trotting their trails
      let touched = false
      for (let i = 0; i < trails.length; i++) {
        const tr = trails[i]
        if (!all && !near(tr.x[0], tr.z[0], cx, cz)) continue
        let s = (tr.s0 + tr.speed * t) % tr.len
        if (s < 0) s += tr.len
        let lo = 0, hi = tr.s.length - 1
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1
          if (tr.s[mid] <= s) lo = mid
          else hi = mid
        }
        const f = (s - tr.s[lo]) / Math.max(1e-4, tr.s[hi] - tr.s[lo])
        const x = tr.x[lo] + (tr.x[hi] - tr.x[lo]) * f, z = tr.z[lo] + (tr.z[hi] - tr.z[lo]) * f
        const y = tr.y[lo] + (tr.y[hi] - tr.y[lo]) * f
        const dir = tr.speed > 0 ? 1 : -1
        const ry = Math.atan2((tr.x[hi] - tr.x[lo]) * dir, (tr.z[hi] - tr.z[lo]) * dir)
        put(M.foxes, i, x, y - 0.04 + Math.abs(Math.sin(t * 9 + i)) * 0.07, z, ry, Math.sin(t * 18 + i) * 0.04)
        touched = true
      }
      if (touched) M.foxes.instanceMatrix.needsUpdate = true

      // mallards paddling slow circles in the open water; now and then one up-ends to feed
      if (all || near(duck.x, duck.z, cx, cz)) {
        for (let i = 0; i < 6; i++) {
          const sg = i % 3 === 1 ? -1 : 1
          const r = 1.1 + (i % 3) * 1.1 + 0.3 * Math.sin(t * 0.21 + i)
          const a = i * 1.7 + t * (0.13 + (i % 2) * 0.05) * sg
          const x = duck.x + Math.cos(a) * r, z = duck.z + Math.sin(a) * r
          const ry = Math.atan2(-Math.sin(a), Math.cos(a)) + (sg < 0 ? P : 0)
          const dab = Math.max(0, Math.sin(t * 0.37 + i * 2.1) - 0.86) / 0.14
          put(M.ducks, i, x, duck.y + 0.02 + Math.sin(t * 2.1 + i) * 0.015, z, ry, dab * 1.25)
        }
        M.ducks.instanceMatrix.needsUpdate = true
      }

      // otters: belly-slide down the lane, then lope back
      if (all || near(otters[0].x0, otters[0].z0, cx, cz)) {
        for (let i = 0; i < otters.length; i++) {
          const o = otters[i]
          const T = 11 + i * 2.3
          const ph = ((t + i * 4.1) % T) / T
          let f: number, ry: number, y = o.y, rx = 0
          const heading = Math.atan2(o.x1 - o.x0, o.z1 - o.z0)
          if (ph < 0.55) {
            const k = ph / 0.55
            f = 1 - (1 - k) * (1 - k)
            ry = heading
          } else {
            const k = (ph - 0.55) / 0.45
            f = 1 - k
            ry = heading + P
            y += Math.abs(Math.sin(k * P * 9)) * 0.1
            rx = Math.sin(k * P * 18) * 0.12
          }
          put(M.otters, i, o.x0 + (o.x1 - o.x0) * f, y, o.z0 + (o.z1 - o.z0) * f, ry, rx)
        }
        M.otters.instanceMatrix.needsUpdate = true
      }

      // fish drifting under the clear ice
      if (all || near(fish.x, fish.z, cx, cz, 120 * 120)) {
        for (let i = 0; i < 5; i++) {
          const r = 0.6 + (i % 3) * 0.75 + 0.25 * Math.sin(t * 0.23 + i * 1.3)
          const w = (0.12 + i * 0.025) * (i % 2 ? -1 : 1)
          const a = i * 1.3 + t * w
          const x = fish.x + Math.cos(a) * r, z = fish.z + Math.sin(a) * r
          const ry = Math.atan2(-Math.sin(a), Math.cos(a)) + (w < 0 ? P : 0) + Math.sin(t * 2.5 + i) * 0.12
          put(M.fish, i, x, fish.y, z, ry, 0, 0.8 + (i % 3) * 0.25)
        }
        M.fish.instanceMatrix.needsUpdate = true
      }

      // a V of geese on a long, narrow loop over the sector (it never strays into the neighbours)
      {
        const a = t * 0.05
        const ca = Math.cos(a), sa = Math.sin(a)
        // centre + radial·cos + lateral·sin, the lateral axis (−uz, ux) pointing clockwise
        const lx = gx + ux * ca * GEESE.radial - uz * sa * GEESE.lateral, lz = gz + uz * ca * GEESE.radial + ux * sa * GEESE.lateral
        let hx = -ux * sa * GEESE.radial - uz * ca * GEESE.lateral, hz = -uz * sa * GEESE.radial + ux * ca * GEESE.lateral
        const hl = Math.hypot(hx, hz) || 1
        hx /= hl
        hz /= hl
        const ry = Math.atan2(hx, hz)
        for (let i = 0; i < 7; i++) {
          const rank = Math.ceil(i / 2), side = i === 0 ? 0 : i % 2 ? 1 : -1
          const bx = -hz * side * rank * 2.4 - hx * rank * 2.1, bz = hx * side * rank * 2.4 - hz * rank * 2.1
          const flap = Math.sin(t * 5.2 + i * 0.8)
          const y = GEESE.y + rank * 0.4 + flap * 0.12
          put(M.geese, i, lx + bx, y, lz + bz, ry, 0, 1.1)
          put(M.wings, i, lx + bx, y + 0.05, lz + bz, ry, 0, 1.1, 1.1 * flap)
        }
        M.geese.instanceMatrix.needsUpdate = true
        M.wings.instanceMatrix.needsUpdate = true
      }

      // chimney smoke: two soft, flattened puffs per chimney, swelling as they rise and drift downwind, then
      // thinning away
      let k = 0
      let any = false
      for (let j = 0; j < sources.length && k < M.puffs.count; j++) {
        const src = sources[j]
        const show = all || near(src[0], src[2], cx, cz, SMOKE_NEAR)
        for (let p = 0; p < PUFFS && k < M.puffs.count; p++, k++) {
          if (!show) continue
          const ph = (t * 0.17 + p / PUFFS + j * 0.37) % 1
          const sc = (0.4 + ph * 1.25) * (1 - THREE.MathUtils.smoothstep(ph, 0.7, 1))
          put(M.puffs, k, src[0] + ph * 2.8 + Math.sin(t * 0.8 + p + j) * 0.18, src[1] + 0.3 + ph * 4.6, src[2] + ph * 1.3, t * 0.1 + j, 0, sc, sc * 0.7)
          any = true
        }
      }
      if (any) M.puffs.instanceMatrix.needsUpdate = true
    }
    update(0, 0, 0, true)
    return { M, update }
  }, [smoke])

  useFrame(({ clock, camera }) => world.update(clock.elapsedTime, camera.position.x, camera.position.z, false))

  const { M } = world
  return (
    <group name="critters">
      <primitive object={M.foxes} />
      <primitive object={M.ducks} />
      <primitive object={M.otters} />
      <primitive object={M.fish} />
      <primitive object={M.geese} />
      <primitive object={M.wings} />
      <primitive object={M.puffs} />
    </group>
  )
}
