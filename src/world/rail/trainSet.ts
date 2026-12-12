/**
 * The trains on screen (build-rail.md P0, changes 4 and 11; train.md §5.5): the four running trains and the two parked
 * at Central, drawn from the timetable's car poses every frame. Built only with `featureOn('rail')`.
 *
 * **Draws:** one instanced mesh per car type for all six trains, solid and glow (engine, tender, the middle coaches,
 * the last coach), the tenders' name plates, the steam, and the far shapes: 10 in all. A train within NEAR of the
 * camera and in its view gets its full cars (instances packed from 0, so `count` is what's drawn); one further out but
 * in view becomes five plain boxes in its colours. Each frame costs 30 car matrices (consistMatrices), a sphere test per
 * train, and a few puffs.
 *
 * **Livery:** a solid car's vertices carry `liv` (cars.ts): 1 takes the train's body colour (`instanceColor`), 2 its
 * lining (`lining`, per instance), 0 keeps its own colour. The engine's `spin` vertices move with the distance run
 * (`travel`, per instance: the nose's arc position, which turns the drivers and works the rods); the shader is
 * `liveryMaterial`'s.
 *
 * **Steam:** a ring of puffs per train, each left where the chimney was when it puffed, so a running train trails a
 * plume and a standing one simmers. Puffs fade by age in the shader; the CPU only hands out new ones.
 *
 * **Moving blockers:** every car within 15 m of the player is a box the walker is pushed out of (`fill`); the trains
 * have no colliders.
 */
import * as THREE from 'three'
import type { MovingBlocker } from '../../activity'
import { player } from '../../lib/runtime'
import { glowMaterial } from '../sectors/scatter'
import { railAtlas, tenderCell } from './boards'
import { CHIMNEY, MOTION, coachGeometry, enginePart, joinCars, plateGeometry, tenderGeometry, type CarGeometry } from './cars'
import { CAR, CARS, LIVERIES, consistMatrices } from './rollingStock'
import { PARKED, TRAINS, trainState, type TrainState } from './timetable'

/** Trains drawn in full within this distance (m, camera to the middle coach). */
export const NEAR = 220
/** A train's bounding sphere about its middle coach (m): 46.8 m long, with its steam. */
const TRAIN_R = 27
/** Puffs per train (every train puffs wherever it is, so its plume is there when the camera comes): enough that a puff
 * outlives its slot only at the end of its life (`puff`: life / interval ≤ PUFFS). */
const PUFFS = 16
/** Moving blockers: cars within this distance of the player (m). */
const BLOCK_NEAR = 15

const N = TRAINS + PARKED
const TURN = 2 * Math.PI * MOTION.wheelR

// ---- materials -------------------------------------------------------------------------------------------------------
const f = (x: number) => x.toFixed(5)
const LIVERY_PARS = /* glsl */ `
attribute float liv;
attribute vec3 lining;
#ifdef CAR_SPIN
attribute vec4 spin;
attribute float travel;
#define RAIL_WHEEL_R ${f(MOTION.wheelR)}
#define RAIL_CRANK_R ${f(MOTION.crankR)}
#define RAIL_ROD_L ${f(MOTION.rodL)}
#define RAIL_CROSS_Y ${f(MOTION.crossY)}
#endif
`
const LIVERY_COLOR = /* glsl */ `
#if defined( USE_COLOR )
  vColor = vec4( 1.0 );
  vColor.rgb *= color;
  #ifdef USE_INSTANCING_COLOR
    vColor.rgb *= liv > 1.5 ? lining : ( liv > 0.5 ? instanceColor.rgb : vec3( 1.0 ) );
  #endif
#endif
`
/** The engine's motion, at rest in the geometry: 1 a driver's parts (turn about the axle), 2 the coupling rod (carried
 * with the crank pins), 3 the connecting rod (turns about its pin as it follows the crosshead), 4 the crosshead. */
const SPIN_NORMAL = /* glsl */ `
#ifdef CAR_SPIN
  mat2 spinR = mat2( 1.0 );
  vec2 spinC = spin.yz;
  vec2 spinT = vec2( 0.0 );
  if ( spin.x > 0.5 && spin.x < 1.5 ) {
    float a = -travel / RAIL_WHEEL_R;
    spinR = mat2( cos( a ), sin( a ), -sin( a ), cos( a ) );
  } else if ( spin.x > 1.5 ) {
    float a = spin.w - travel / RAIL_WHEEL_R;
    vec2 pin = spin.yz + RAIL_CRANK_R * vec2( cos( a ), sin( a ) );
    vec2 pin0 = spin.yz + RAIL_CRANK_R * vec2( cos( spin.w ), sin( spin.w ) );
    spinC = pin0;
    spinT = pin - pin0;
    if ( spin.x > 2.5 ) {
      float dy = RAIL_CROSS_Y - pin.y, dy0 = RAIL_CROSS_Y - pin0.y;
      float dx = sqrt( max( RAIL_ROD_L * RAIL_ROD_L - dy * dy, 0.0 ) );
      float dx0 = sqrt( max( RAIL_ROD_L * RAIL_ROD_L - dy0 * dy0, 0.0 ) );
      if ( spin.x < 3.5 ) {
        float b = atan( dy, dx ) - atan( dy0, dx0 );
        spinR = mat2( cos( b ), sin( b ), -sin( b ), cos( b ) );
      } else {
        spinT = vec2( pin.x + dx - pin0.x - dx0, 0.0 );
      }
    }
  }
  objectNormal.xy = spinR * objectNormal.xy;
#endif
`
const SPIN_POS = /* glsl */ `
#ifdef CAR_SPIN
  transformed.xy = spinC + spinR * ( transformed.xy - spinC ) + spinT;
#endif
`

/** The cars' lit material: vertex colours, the livery from the instance, and (with `spin`) the engine's motion. */
function liveryMaterial(spin: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05 })
  if (spin) m.defines = { CAR_SPIN: '' }
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${LIVERY_PARS}`)
      .replace('#include <color_vertex>', LIVERY_COLOR)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${SPIN_NORMAL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SPIN_POS}`)
  }
  m.customProgramCacheKey = () => (spin ? 'rail-livery-spin' : 'rail-livery')
  return m
}

/** The name plates: the rail atlas, each instance's cell from `plateUv` (u0, v0, du, dv); the blank cell is cut away. */
function plateMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: railAtlas().texture, alphaTest: 0.5, roughness: 0.45, metalness: 0.1 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 plateUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = plateUv.xy + vMapUv * plateUv.zw;\n#endif')
  }
  m.customProgramCacheKey = () => 'rail-plate'
  return m
}

const STEAM_VERT = /* glsl */ `
uniform float uTime;
attribute vec4 aPuff; // birth (s), life (s), size (m), rise (m)
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec3 c = vec3( instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2] );
  float age = uTime - aPuff.x;
  float p = clamp( age / aPuff.y, 0.0, 1.0 );
  float seed = fract( aPuff.x * 0.731 + aPuff.z * 3.17 );
  float size = aPuff.z * ( 0.6 + 0.8 * sqrt( p ) );
  c.y += aPuff.w * ( 1.0 - ( 1.0 - p ) * ( 1.0 - p ) );
  c.x += sin( seed * 31.0 + uTime * 0.4 ) * 0.3 * p + p * 1.1;
  c.z += cos( seed * 17.0 + uTime * 0.3 ) * 0.3 * p - p * 0.5;
  vec4 mvPosition = modelViewMatrix * vec4( c, 1.0 );
  mvPosition.xy += position.xy * size * vec2( 1.0, 1.1 + 0.4 * p );
  gl_Position = projectionMatrix * mvPosition;
  vSeed = seed * 37.0;
  float alive = age >= 0.0 && age < aPuff.y ? 1.0 : 0.0;
  vAlpha = alive * smoothstep( 0.0, 0.06, p ) * ( 1.0 - smoothstep( 0.35, 1.0, p ) ) * smoothstep( 1.0, 4.0, -mvPosition.z );
  #include <fog_vertex>
}`
const STEAM_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
#include <fog_pars_fragment>
float h21( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float vn( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h21( i ), h21( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h21( i + vec2( 0.0, 1.0 ) ), h21( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
void main() {
  if ( vAlpha <= 0.0 ) discard;
  vec2 q = vUv - 0.5;
  vec2 nq = q * 3.2 + vec2( vSeed, vSeed * 0.7 - uTime * 0.25 );
  float n = vn( nq ) * 0.62 + vn( nq * 2.3 + 5.1 ) * 0.38;
  float d = length( q * vec2( 1.0, 0.92 ) ) * 2.0 + ( n - 0.5 ) * 0.7;
  float a = smoothstep( 1.0, 0.2, d ) * ( 0.7 + 0.3 * n );
  gl_FragColor = vec4( uColor, a * vAlpha * uOpacity );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

function steamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uColor: { value: new THREE.Color('#e4e2df') }, uOpacity: { value: 0.88 } }]),
    vertexShader: STEAM_VERT,
    fragmentShader: STEAM_FRAG,
    transparent: true,
    depthWrite: false,
    fog: true,
  })
}

// ---- the set ---------------------------------------------------------------------------------------------------------
const _pm = new THREE.Matrix4()
const _frustum = new THREE.Frustum()
const _sphere = new THREE.Sphere()
const _col = new THREE.Color()
const _st: TrainState = { k: 0, frontS: 0, speed: 0, stop: 0, nextStop: 0, etaNext: 0, dwellLeft: 0 }
const noRaycast = () => {}

/** Far shapes: each car a box this tall (m, from 0.3 over the rail top), in its body colour (the engine dark). */
const FAR_H = [3.3, 2.3, 3.9, 3.9, 3.9]

type Pair = { solid: THREE.InstancedMesh; glow: THREE.InstancedMesh | null }

export class TrainSet {
  readonly group = new THREE.Group()
  /** Each train's car matrices this frame (consistMatrices), nose to tail. */
  readonly mats: Float32Array[] = Array.from({ length: N }, () => new Float32Array(16 * CARS))
  /** How many trains were drawn in full, and as far shapes, last frame (dev). */
  near = 0
  far = 0
  private readonly owned: { dispose(): void }[] = []
  private readonly engine: Pair
  private readonly tender: Pair
  private readonly coach: Pair
  private readonly last: Pair
  private readonly plates: THREE.InstancedMesh
  private readonly farMesh: THREE.InstancedMesh
  private readonly steam: THREE.InstancedMesh
  private readonly steamMat: THREE.ShaderMaterial
  private readonly body: THREE.Color[] = LIVERIES.map((l) => new THREE.Color(l.body))
  private readonly lining: THREE.Color[] = LIVERIES.map((l) => new THREE.Color(l.lining))
  private readonly cells: Float32Array
  /** Which train each full-car slot showed last frame (−1: none), so colours are only rewritten when it changes. */
  private readonly slotTrain = new Int8Array(N).fill(-1)
  private readonly farTrain = new Int8Array(N).fill(-1)
  private readonly puffNext = new Int32Array(N)
  private readonly puffWait = new Float32Array(N)
  private clock = 0

  constructor(geo: { engine: CarGeometry; tender: CarGeometry; coach: CarGeometry; last: CarGeometry }) {
    this.group.name = 'rail-trains'
    const spin = liveryMaterial(true), plain = liveryMaterial(false)
    this.owned.push(spin, plain)
    this.engine = this.pair('train-engine', geo.engine, spin, N, true)
    this.tender = this.pair('train-tender', geo.tender, plain, N, false)
    this.coach = this.pair('train-coach', geo.coach, plain, 2 * N, false)
    this.last = this.pair('train-last-coach', geo.last, plain, N, false)

    // the plates ride on the tenders' matrices
    const pg = plateGeometry()
    this.cells = new Float32Array(N * 4)
    pg.setAttribute('plateUv', new THREE.InstancedBufferAttribute(this.cells, 4))
    const pm = plateMaterial()
    this.plates = new THREE.InstancedMesh(pg, pm, N)
    this.plates.instanceMatrix = this.tender.solid.instanceMatrix
    this.setup(this.plates, 'train-plates', false)
    this.owned.push(pg, pm)

    // far shapes: a unit box standing on y 0, scaled per car
    const fg = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    const fm = new THREE.MeshStandardMaterial({ roughness: 0.7 })
    this.farMesh = new THREE.InstancedMesh(fg, fm, N * CARS)
    this.farMesh.setColorAt(0, _col.set('#ffffff'))
    this.setup(this.farMesh, 'train-far', false)
    this.owned.push(fg, fm)

    // steam: puffs as camera-facing quads, each where it was left
    const sg = new THREE.PlaneGeometry(1, 1)
    const puffs = new Float32Array(N * PUFFS * 4)
    for (let i = 0; i < N * PUFFS; i++) puffs.set([-1e4, 1, 0, 0], i * 4)
    sg.setAttribute('aPuff', new THREE.InstancedBufferAttribute(puffs, 4))
    this.steamMat = steamMaterial()
    this.steam = new THREE.InstancedMesh(sg, this.steamMat, N * PUFFS)
    this.steam.name = 'train-steam'
    this.steam.frustumCulled = false
    this.steam.raycast = noRaycast
    this.steam.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.group.add(this.steam)
    this.owned.push(sg, this.steamMat)
  }

  private setup(m: THREE.InstancedMesh, name: string, shadow: boolean) {
    m.name = name
    m.count = 0
    m.visible = false
    m.frustumCulled = false
    m.castShadow = shadow
    m.receiveShadow = true
    m.raycast = noRaycast
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.group.add(m)
  }

  private pair(name: string, g: CarGeometry, material: THREE.Material, n: number, engine: boolean): Pair {
    g.solid.setAttribute('lining', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3))
    if (engine) g.solid.setAttribute('travel', new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage))
    const solid = new THREE.InstancedMesh(g.solid, material, n)
    solid.setColorAt(0, _col.set('#ffffff'))
    this.setup(solid, name, true)
    this.owned.push(g.solid)
    let glow: THREE.InstancedMesh | null = null
    if (g.glow) {
      glow = new THREE.InstancedMesh(g.glow, glowMaterial(), n)
      glow.instanceMatrix = solid.instanceMatrix
      this.setup(glow, `${name}-glow`, false)
      this.owned.push(g.glow)
    }
    return { solid, glow }
  }

  /** Shows what the trains look like at rail time t from `camera` (dt: seconds since the last frame, for the steam). */
  update(t: number, dt: number, camera: THREE.Camera): void {
    this.clock += dt
    this.steamMat.uniforms.uTime.value = this.clock
    camera.updateMatrixWorld()
    _frustum.setFromProjectionMatrix(_pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const e = camera.matrixWorld.elements
    const cx = e[12], cy = e[13], cz = e[14]
    let near = 0, far = 0
    for (let k = 0; k < N; k++) {
      const m = this.mats[k]
      consistMatrices(k, t, m)
      const mx = m[44], my = m[45], mz = m[46] // the middle coach (car 2)
      const d2 = (mx - cx) ** 2 + (my - cy) ** 2 + (mz - cz) ** 2
      trainState(k, t, _st)
      this.puff(k, _st.speed, dt)
      _sphere.center.set(mx, my + 2, mz)
      _sphere.radius = TRAIN_R
      if (!_frustum.intersectsSphere(_sphere)) continue
      if (d2 < NEAR * NEAR) this.putNear(k, near++, _st.frontS)
      else this.putFar(k, far++)
    }
    this.near = near
    this.far = far
    for (const p of [this.engine, this.tender, this.last]) this.show(p, near)
    this.show(this.coach, near * 2)
    this.plates.count = near
    this.plates.visible = near > 0
    this.farMesh.count = far * CARS
    this.farMesh.visible = far > 0
    if (far > 0) {
      this.farMesh.instanceMatrix.needsUpdate = true
      if (this.farMesh.instanceColor) this.farMesh.instanceColor.needsUpdate = true
    }
  }

  private show(p: Pair, n: number) {
    for (const m of [p.solid, p.glow]) {
      if (!m) continue
      m.count = n
      m.visible = n > 0
    }
    if (n > 0) p.solid.instanceMatrix.needsUpdate = true
  }

  private putNear(k: number, j: number, frontS: number) {
    const m = this.mats[k]
    const put = (mesh: THREE.InstancedMesh, car: number, slot: number) => (mesh.instanceMatrix.array as Float32Array).set(m.subarray(car * 16, car * 16 + 16), slot * 16)
    put(this.engine.solid, 0, j)
    put(this.tender.solid, 1, j)
    put(this.coach.solid, 2, 2 * j)
    put(this.coach.solid, 3, 2 * j + 1)
    put(this.last.solid, 4, j)
    const travel = this.engine.solid.geometry.attributes.travel as THREE.InstancedBufferAttribute
    travel.setX(j, ((frontS % TURN) + TURN) % TURN)
    travel.needsUpdate = true
    if (this.slotTrain[j] === k) return
    this.slotTrain[j] = k
    const tint = (mesh: THREE.InstancedMesh, slot: number) => {
      mesh.setColorAt(slot, this.body[k])
      const l = mesh.geometry.attributes.lining as THREE.InstancedBufferAttribute
      l.setXYZ(slot, this.lining[k].r, this.lining[k].g, this.lining[k].b)
      l.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    tint(this.engine.solid, j)
    tint(this.tender.solid, j)
    tint(this.coach.solid, 2 * j)
    tint(this.coach.solid, 2 * j + 1)
    tint(this.last.solid, j)
    const cell = [0, 0, 0, 0]
    railAtlas().uvInto(tenderCell(k), cell)
    this.cells.set([cell[0], cell[1], cell[2] - cell[0], cell[3] - cell[1]], j * 4)
    ;(this.plates.geometry.attributes.plateUv as THREE.InstancedBufferAttribute).needsUpdate = true
  }

  private putFar(k: number, j: number) {
    const m = this.mats[k]
    const out = this.farMesh.instanceMatrix.array as Float32Array
    for (let i = 0; i < CARS; i++) {
      const o = i * 16, q = (j * CARS + i) * 16
      const len = CAR.length[i], h = FAR_H[i], w = 2.7
      for (let r = 0; r < 3; r++) {
        out[q + r] = m[o + r] * len
        out[q + 4 + r] = m[o + 4 + r] * h
        out[q + 8 + r] = m[o + 8 + r] * w
      }
      out[q + 3] = out[q + 7] = out[q + 11] = 0
      // lifted 0.3 along the car's own up
      out[q + 12] = m[o + 12] + m[o + 4] * 0.3
      out[q + 13] = m[o + 13] + m[o + 5] * 0.3
      out[q + 14] = m[o + 14] + m[o + 6] * 0.3
      out[q + 15] = 1
    }
    if (this.farTrain[j] === k) return
    this.farTrain[j] = k
    for (let i = 0; i < CARS; i++) this.farMesh.setColorAt(j * CARS + i, i === 0 ? _col.set('#2a2930') : this.body[k])
  }

  /** Hands out train k's next puff when it's due: quicker and bigger the faster it runs; the parked ones barely simmer. */
  private puff(k: number, speed: number, dt: number) {
    this.puffWait[k] -= dt
    if (this.puffWait[k] > 0) return
    const parked = k >= TRAINS
    const running = speed > 0.5
    this.puffWait[k] = parked ? 1.8 : running ? Math.max(0.2, 0.7 - speed * 0.04) : 0.8
    const life = parked ? 3.8 : running ? 3.0 : 3.6
    const size = parked ? 0.6 : running ? 1.1 + speed * 0.05 : 0.95
    const rise = parked ? 2.2 : running ? 3.4 : 3.0
    const m = this.mats[k]
    const [x, y, z] = CHIMNEY
    const slot = k * PUFFS + (this.puffNext[k]++ % PUFFS)
    const out = this.steam.instanceMatrix.array as Float32Array
    out[slot * 16 + 12] = m[0] * x + m[4] * y + m[8] * z + m[12]
    out[slot * 16 + 13] = m[1] * x + m[5] * y + m[9] * z + m[13]
    out[slot * 16 + 14] = m[2] * x + m[6] * y + m[10] * z + m[14]
    this.steam.instanceMatrix.needsUpdate = true
    const a = this.steam.geometry.attributes.aPuff as THREE.InstancedBufferAttribute
    a.setXYZW(slot, this.clock, life, size, rise)
    a.needsUpdate = true
  }

  /** Whether the cars push the walker: Rail clears it while the line is hidden with the world, its poses frozen. */
  blocking = true

  /**
   * The walker's moving blockers (`registerMovingBlockers`): a box per car within BLOCK_NEAR of the player, from this
   * frame's poses (none while `blocking` is off). Returns how many it wrote.
   */
  readonly fill = (out: MovingBlocker[]): number => {
    if (!this.blocking) return 0
    const px = player.pos.x, pz = player.pos.z
    let n = 0
    for (let k = 0; k < N; k++) {
      const m = this.mats[k]
      for (let i = 0; i < CARS; i++) {
        const o = i * 16
        const half = CAR.length[i] / 2 + 0.25
        const dx = m[o + 12] - px, dz = m[o + 14] - pz
        const reach = BLOCK_NEAR + half
        if (dx * dx + dz * dz > reach * reach) continue
        if (n >= out.length) return n
        const b = out[n++]
        b.x = m[o + 12]
        b.z = m[o + 14]
        b.hx = half
        b.hz = 1.45
        b.yaw = Math.atan2(-m[o + 2], m[o])
      }
    }
    return n
  }

  dispose(): void {
    for (const o of this.owned) o.dispose()
    this.group.removeFromParent()
  }
}

/** The car geometries as idle jobs of a few ms each (the engine in three parts, then joined), then the set. */
export function trainJobs(done: (set: TrainSet) => void): { label: string; run: () => void }[] {
  const geo: Partial<Record<'front' | 'motion' | 'cab' | 'engine' | 'tender' | 'coach' | 'last', CarGeometry>> = {}
  return [
    { label: 'train engine front', run: () => (geo.front = enginePart(0)) },
    { label: 'train engine motion', run: () => (geo.motion = enginePart(1)) },
    { label: 'train engine cab', run: () => (geo.cab = enginePart(2)) },
    {
      label: 'train engine join',
      run: () => {
        const { front, motion, cab } = geo
        if (!front || !motion || !cab) throw new Error('trainSet: a part of the engine is missing')
        geo.engine = joinCars(front, motion, cab)
      },
    },
    { label: 'train tender', run: () => (geo.tender = tenderGeometry()) },
    { label: 'train coach', run: () => (geo.coach = coachGeometry(false)) },
    { label: 'train last coach', run: () => (geo.last = coachGeometry(true)) },
    {
      label: 'train set',
      run: () => {
        const { engine, tender, coach, last } = geo
        if (!engine || !tender || !coach || !last) throw new Error('trainSet: a car is missing')
        done(new TrainSet({ engine, tender, coach, last }))
      },
    },
  ]
}
