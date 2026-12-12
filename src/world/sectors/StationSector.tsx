/**
 * The station sector (5 o'clock): "Rail Valley". A working railway landscape with an old mining foothill:
 * the main line sweeps from a tunnel portal in the hills, over a stone viaduct across the gully, through the
 * station and into a freight yard with a turntable and roundhouse; a branch climbs to the mine.
 *
 * Everything is in world coordinates. The rail network is defined in biomes/station.ts, the placements in
 * station/layout.ts; this file draws them and runs the sector's single animation loop (turntable, sheave
 * wheel, smoke, crows, hares and foxes, the campfire, and hiding small-prop families when the camera is far
 * from them).
 */
import { type RefObject, useLayoutEffect, useMemo, useRef } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { groundHeight } from '../shape'
import { buildProp, glowMaterial, InstancedProps, type Item, PropInstances, PropMesh, propMaterial, propMaterialBare, StaticColliders } from './scatter'
import { OX, OZ, PX, PZ, STALLS, STATION, TRACKS } from './biomes/station'
import { FONT_DISPLAY } from '../places/kit'
import { ballastGeometry, railGeometry, SLEEPER_H, visibleRuns } from './station/track'
import { CROW_FLY, PUFF, RABBIT } from './station/critters'
import { FOX } from './station/more'
import { groundRibbon, iceTexture, troddenTexture } from './station/strips'
import { turntableBridgeProp, wheelProp, yawUV } from './station/landmarks'
import { CAMP_FIRE, GATE } from './station/extras'
import { buildLayout, type Fam, FAMS, type Layout, type Runner } from './station/layout'
import { familyBoxes, FAMILY_PROP } from './station/families'
import { bigTree, cartParts, HORSE, PHONE_BOX, SLEIGH, STALL } from './station/poi'
import { Central } from '../../features/train/central/Central'
import type { PropSources } from '../../features/train/central/props'

export const HOUR = 5

/** cull: hide the whole family while the camera is farther than this (3D) from every one of its instances;
 * snow: false draws it without snow on its upper faces (birch twigs, coal) */
/** each family's name, shadow, cull distance and snow (its prop: families.ts, whose boxes the layout's pass round Central measures) */
type FamDef = { name: string; shadow?: boolean; cull?: number; snow?: boolean }
const DEFS: Record<Fam, FamDef> = {
  pole: { name: 'telegraph-poles' },
  lamp: { name: 'lamps' },
  fence: { name: 'fences', cull: 320 },
  warn: { name: 'warning-signs', cull: 240 },
  milepost: { name: 'mileposts', cull: 220 },
  churn: { name: 'churns', cull: 200 },
  crate: { name: 'crates', cull: 260 },
  barrel: { name: 'barrels', cull: 260 },
  coal: { name: 'coal', cull: 300, snow: false },
  sleeperStack: { name: 'sleeper-stacks', cull: 280 },
  railStack: { name: 'rail-stacks', cull: 280 },
  logPile: { name: 'log-piles', cull: 300 },
  bench: { name: 'benches', cull: 240 },
  oldSleepers: { name: 'old-sleepers', cull: 240 },
  oreHeap: { name: 'ore-heaps', cull: 280 },
  hayrick: { name: 'hayricks' },
  brazier: { name: 'braziers', cull: 280 },
  stump: { name: 'stumps', cull: 260 },
  tuft: { name: 'tufts', cull: 230 },
  scrub: { name: 'dogwood', cull: 300 },
  scrubDark: { name: 'scrub', cull: 300 },
  birch: { name: 'birches', shadow: true, snow: false },
  birchClump: { name: 'birch-clumps', shadow: true, snow: false },
  holly: { name: 'holly', cull: 300 },
  bracken: { name: 'bracken', cull: 230 },
  stone: { name: 'stones', cull: 300 },
  drift: { name: 'drifts', cull: 260 },
  fallenLog: { name: 'fallen-logs', cull: 280 },
  reeds: { name: 'bulrushes', cull: 220 },
  juniper: { name: 'junipers', cull: 320 },
  snowman: { name: 'snowmen', cull: 300 },
  sledge: { name: 'sledges', cull: 220 },
  stag: { name: 'stag', cull: 300 },
  doe: { name: 'does', cull: 300 },
  sheep: { name: 'sheep', cull: 300 },
  sheepGrazing: { name: 'sheep-grazing', cull: 300 },
  hedge: { name: 'hedgerow' },
  kerb: { name: 'kerb-stones', cull: 260 },
  snowballs: { name: 'snowballs', cull: 200 },
  snowFence: { name: 'snow-fences', cull: 340 },
  snowPole: { name: 'snow-poles', cull: 260 },
  youngFir: { name: 'plantation-firs', cull: 360 },
  crow: { name: 'air-crows', cull: 260 },
  pigeon: { name: 'air-pigeons', cull: 260 },
  rabbit: { name: 'rabbits', cull: 240 },
}
const SLEEPER_CULL = 300
const CROW_FAM = FAMS.indexOf('crow')

// ---------------------------------------------------------------------------------------------------------
// materials (built once)

let railMat: THREE.Material | null = null
let sleeperMat: THREE.Material | null = null
let pathMat: THREE.Material | null = null
let laneMat: THREE.Material | null = null
let iceMat: THREE.Material | null = null
let wireMat: THREE.Material | null = null
let puffMat: THREE.Material | null = null
let critterMat: THREE.Material | null = null
const sleeperGeo = new THREE.BoxGeometry(1, SLEEPER_H, 0.24)

/** a ground ribbon's material: textured, soft-edged, faded in at its ends, drawn over the snow */
const ribbonMat = (map: THREE.Texture) =>
  new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.96, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })

function mats() {
  railMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.38 })
  sleeperMat ??= new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 })
  // the spoke path: trodden lilac-grey snow with two foot-worn ruts; the lane: darker, with cart ruts
  pathMat ??= ribbonMat(troddenTexture([0.7, 0.67, 0.75], 0.17, [0.36, 0.64], 0.075, 3))
  laneMat ??= ribbonMat(troddenTexture([0.74, 0.71, 0.7], 0.25, [0.3, 0.7], 0.065, 7))
  if (!iceMat) {
    const tex = iceTexture(3.0)
    iceMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: '#ffffff',
      emissiveMap: tex,
      emissiveIntensity: 0.35,
      vertexColors: true,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  }
  wireMat ??= new THREE.MeshBasicMaterial({ color: '#29282e', side: THREE.DoubleSide })
  puffMat ??= new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 })
  critterMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })
  return { railMat, sleeperMat, pathMat, laneMat, iceMat, wireMat, puffMat, critterMat }
}

// ---------------------------------------------------------------------------------------------------------

function Tracks({ L, sleeperRef }: { L: Layout; sleeperRef: RefObject<THREE.Group | null> }) {
  const data = useMemo(() => {
    // (laid runs only: the stretches taken up for the ring railway are not drawn, biomes/station.ts MAIN_CUT)
    const tracks = [...TRACKS.flatMap((t) => visibleRuns(t).map((pts) => ({ pts, gauge: t.gauge }))), ...L.stubs.map((pts) => ({ pts, gauge: 1.435 }))]
    const ng = L.narrow.map((pts) => ({ pts, gauge: 0.6 }))
    return {
      ballast: ballastGeometry(tracks.map((t) => t.pts)),
      rails: mergeGeometries([railGeometry(tracks), railGeometry(ng, { w: 0.05, h: 0.09, lift: 0.1 })], false)!,
    }
  }, [L])
  const m = mats()
  return (
    <group name="track">
      <mesh name="ballast" geometry={data.ballast} material={propMaterialBare()} receiveShadow />
      <mesh name="rails" geometry={data.rails} material={m.railMat} receiveShadow />
      <group ref={sleeperRef}>
        <InstancedProps name="sleepers" geometry={sleeperGeo} material={m.sleeperMat} items={L.sleepers} />
      </group>
      <InstancedProps name="air-viaduct-sleepers" geometry={sleeperGeo} material={m.sleeperMat} items={L.bridgeSleepers} />
    </group>
  )
}

function Strips({ L }: { L: Layout }) {
  const geo = useMemo(
    () => ({
      path: mergeGeometries([groundRibbon(L.path, 4.5, { fade: 5 }), ...L.sledgeRuns.map((r) => groundRibbon(r, 1.0, { cols: 3, step: 1, lift: 0.06, tile: 6, fade: 2.5 }))], false)!,
      lane: groundRibbon(L.lane, 4.0, { fade: 6 }),
      stream: groundRibbon(L.stream, 3.0, { lift: 0.06, tile: 12, fade: 9 }),
    }),
    [L],
  )
  const m = mats()
  return (
    <group name="ground-strips">
      <mesh name="spoke-path" geometry={geo.path} material={m.pathMat} receiveShadow />
      <mesh name="lane" geometry={geo.lane} material={m.laneMat} receiveShadow />
      <mesh name="frozen-stream" geometry={geo.stream} material={m.iceMat} receiveShadow />
    </group>
  )
}

// ---------------------------------------------------------------------------------------------------------
// the one animation loop: turntable, sheave wheel, smoke, flying crows (and a perched one that flaps off now
// and then), hopping hares and trotting foxes, the campfire, and family visibility by distance.
// Nothing in it allocates per frame.

const _m = new THREE.Matrix4()
const _m0 = new THREE.Matrix4().makeScale(0, 0, 0)
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _v = new THREE.Vector3()
const _s = new THREE.Vector3()
const _c = new THREE.Color()
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const frac = (x: number) => x - Math.floor(x)
/** the valley's breeze (world x, z per metre of rise): the same lean as the station's chimney smoke */
const BREEZE_X = 0.38 * OX - 0.2 * PX, BREEZE_Z = 0.38 * OZ - 0.2 * PZ
/** turntable programme: stall angles to visit (radians, sector frame), hold 7 s, turn 6 s */
const TT_STOPS = [STATION.phi + Math.PI, STALLS[0], STATION.phi + Math.PI, STALLS[2], STALLS[3], STALLS[2], STALLS[1]]
const ttAngle = (t: number) => {
  const step = 13
  const k = Math.floor(t / step), f = (t - k * step) / step
  const a = TT_STOPS[k % TT_STOPS.length], b = TT_STOPS[(k + 1) % TT_STOPS.length]
  return a + (b - a) * smooth(7 / 13, 1, f)
}
/** ground heights around each runner's loop, sampled once */
const loopHeights = (list: Runner[]) =>
  list.map((h) => {
    const ys = new Float32Array(48)
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2
      ys[i] = groundHeight(h.x + Math.cos(a) * h.r, h.z + Math.sin(a) * h.r)
    }
    return ys
  })

/** animate only what is within this distance of the camera (horizontal) */
const NEAR2 = 250 * 250
let camOn = false, camX = 0, camZ = 0
const near = (x: number, z: number) => !camOn || (x - camX) ** 2 + (z - camZ) ** 2 < NEAR2

function runLoop(mesh: THREE.InstancedMesh | null, list: Runner[], ys: Float32Array[], t: number, hopH: number, hopF: number, scale: number) {
  if (!mesh) return
  let dirty = false
  for (let i = 0; i < list.length; i++) {
    const h = list[i]
    if (!near(h.x, h.z)) continue
    const a = frac((t * h.w + h.ph) / (Math.PI * 2)) * Math.PI * 2
    const fi = (a / (Math.PI * 2)) * 48
    const i0 = Math.floor(fi) % 48, i1 = (i0 + 1) % 48, fr = fi - Math.floor(fi)
    const gy = ys[i][i0] + (ys[i][i1] - ys[i][i0]) * fr
    const hop = Math.abs(Math.sin(t * hopF + h.ph)) * hopH
    const dir = Math.sign(h.w)
    _v.set(h.x + Math.cos(a) * h.r, gy + hop, h.z + Math.sin(a) * h.r)
    _q.setFromEuler(_e.set(0, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), 0))
    _m.compose(_v, _q, _s.set(scale, scale, scale))
    mesh.setMatrixAt(i, _m)
    dirty = true
  }
  if (dirty) mesh.instanceMatrix.needsUpdate = true
}

type Culled = { ref: { current: THREE.Group | null }; box: THREE.Box3; lim2: number }
type Smoke = Layout['smoke'][number]

/** every ~19 s one of the perched crows takes off, circles and lands back on its wire (7.5 s in the air) */
const FLAP_EVERY = 19, FLAP_FOR = 7.5

function Life({ L, culled, crowGroup }: { L: Layout; culled: Culled[]; crowGroup: { current: THREE.Group | null } }) {
  const bridge = useMemo(() => turntableBridgeProp(), [])
  const wheel = useMemo(() => wheelProp(1.7), [])
  const bridgeRef = useRef<THREE.Group>(null)
  const wheelRef = useRef<THREE.Group>(null)
  const puffRef = useRef<THREE.InstancedMesh>(null)
  const flyRef = useRef<THREE.InstancedMesh>(null)
  const hareRef = useRef<THREE.InstancedMesh>(null)
  const foxRef = useRef<THREE.InstancedMesh>(null)
  const fireRef = useRef<THREE.Group>(null)
  const flapRef = useRef<THREE.Group>(null)
  const yaw0 = yawUV(1, 0)
  const sources = useMemo<Smoke[]>(() => [...L.smoke, { ...L.shunterSmoke }], [L])
  const nPuffs = sources.reduce((a, s) => a + s.n, 0)
  const hareY = useMemo(() => loopHeights(L.hares), [L])
  const foxY = useMemo(() => loopHeights(L.foxes), [L])
  // the perched crow that is away from its wire (index into L.items.crow), and its matrix to put back
  const flap = useMemo(() => ({ idx: -1, saved: new THREE.Matrix4(), mesh: null as THREE.InstancedMesh | null }), [])

  const update = (t: number, cam: THREE.Vector3 | null) => {
    camOn = !!cam
    if (cam) {
      camX = cam.x
      camZ = cam.z
      // small-prop families: hidden while the camera is far from all of them
      for (let i = 0; i < culled.length; i++) {
        const g = culled[i].ref.current
        if (g) g.visible = culled[i].box.distanceToPoint(cam) ** 2 < culled[i].lim2
      }
    }
    // turntable and the little shunter's steam
    const tt = L.turntable
    const ttYaw = yaw0 - ttAngle(t)
    if (bridgeRef.current && near(tt.x, tt.z)) bridgeRef.current.rotation.y = ttYaw
    const sh = sources[sources.length - 1]
    const c = Math.cos(ttYaw), s = Math.sin(ttYaw)
    sh.x = tt.x + L.shunterSmoke.z * s
    sh.z = tt.z + L.shunterSmoke.z * c
    sh.y = tt.y + L.shunterSmoke.y
    // sheave wheel
    if (wheelRef.current && near(L.wheel.x, L.wheel.z)) wheelRef.current.rotation.x = t * 1.1
    // smoke: a few big soft billows per plume that leave slowly, speed up, swell and lean over in the breeze
    const pm = puffRef.current
    if (pm) {
      let i = 0, dirty = false
      for (let si = 0; si < sources.length; si++) {
        const src = sources[si]
        if (!near(src.x, src.z)) {
          i += src.n
          continue
        }
        dirty = true
        for (let k = 0; k < src.n; k++, i++) {
          const jit = frac(i * 0.618) * 0.14
          const ph = frac(t * src.speed + (k + jit) / src.n + src.x * 0.013)
          const rise = src.rise * ph * (0.4 + 0.6 * ph)
          const lean = rise * (0.55 + 1.1 * ph)
          const wob = src.size * 0.45 * ph
          const size = src.size * (0.84 + frac(i * 0.37) * 0.32)
          const sc = size * (0.72 + ph * 1.45) * smooth(0, 0.12, ph) * (1 - smooth(0.66, 1, ph))
          _v.set(src.x + lean * BREEZE_X + Math.sin(t * 0.7 + i) * wob, src.y + rise, src.z + lean * BREEZE_Z + Math.cos(t * 0.6 + i * 1.3) * wob)
          _q.setFromEuler(_e.set((i % 3) * 0.1, i * 2.4 + t * 0.12, 0))
          // lumpy, turned and a little squashed: the young puffs overlap into one leaning ribbon
          _m.compose(_v, _q, _s.set(sc * 1.25, sc * 0.9, sc * 1.15))
          pm.setMatrixAt(i, _m)
        }
      }
      if (dirty) pm.instanceMatrix.needsUpdate = true
    }
    // crows wheeling over the pithead and the yard
    const fm = flyRef.current
    if (fm) {
      let dirty = false
      for (let i = 0; i < L.fly.length; i++) {
        const f = L.fly[i]
        if (!near(f.x, f.z)) continue
        const a = t * f.w + f.ph
        const dir = Math.sign(f.w)
        _v.set(f.x + Math.cos(a) * f.r, f.y + Math.sin(t * 1.3 + f.ph) * 1.1, f.z + Math.sin(a) * f.r)
        _q.setFromEuler(_e.set(Math.sin(t * 8 + f.ph) * 0.12, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), -dir * 0.35, 'YXZ'))
        _m.compose(_v, _q, _s.set(2.2, 2.2, 2.2))
        fm.setMatrixAt(i, _m)
        dirty = true
      }
      if (dirty) fm.instanceMatrix.needsUpdate = true
    }
    // a perched crow flaps off its wire, circles and comes back
    flapCrow(t)
    // hares hopping and foxes trotting in little loops
    runLoop(hareRef.current, L.hares, hareY, t, 0.32, 4.2, 1.3)
    runLoop(foxRef.current, L.foxes, foxY, t, 0.05, 7.5, 1.25)
    // the campfire flickers
    const fr = fireRef.current
    if (fr && near(L.fire[0], L.fire[2])) {
      const k = 1 + Math.sin(t * 13.1) * 0.12 + Math.sin(t * 7.7 + 1) * 0.1
      fr.scale.set(k, 1 + Math.sin(t * 11.3 + 2) * 0.25, k)
    }
  }

  const flapCrow = (t: number) => {
    const g = flapRef.current
    const crows = L.items.crow
    if (!g || !crows.length) return
    if (!flap.mesh) {
      crowGroup.current?.traverse((o) => {
        if (!flap.mesh && (o as THREE.InstancedMesh).isInstancedMesh) flap.mesh = o as THREE.InstancedMesh
      })
      if (!flap.mesh) return
    }
    const mesh = flap.mesh
    const cycle = Math.floor(t / FLAP_EVERY), ph = t - cycle * FLAP_EVERY
    const idx = (cycle * 7 + 3) % crows.length
    const c = crows[idx]
    const flying = ph < FLAP_FOR && near(c.x, c.z)
    // put back the crow that was away, if it isn't the one flying now
    if (flap.idx >= 0 && (flap.idx !== idx || !flying)) {
      mesh.setMatrixAt(flap.idx, flap.saved)
      mesh.instanceMatrix.needsUpdate = true
      flap.idx = -1
    }
    if (!flying) {
      g.visible = false
      return
    }
    if (flap.idx !== idx) {
      mesh.getMatrixAt(idx, flap.saved)
      mesh.setMatrixAt(idx, _m0)
      mesh.instanceMatrix.needsUpdate = true
      flap.idx = idx
    }
    // a loop out from the wire and back: off forward and up, round a 6 m circle, down onto the same spot
    const k = ph / FLAP_FOR
    const a = k * Math.PI * 2
    const yaw = c.ry ?? 0
    const lx = (1 - Math.cos(a)) * 6, lz = Math.sin(a) * 6, ly = Math.sin(Math.PI * k) * 4 + Math.sin(t * 9) * 0.08
    const cy = Math.cos(yaw), sy = Math.sin(yaw)
    g.visible = true
    g.position.set(c.x + lx * cy + lz * sy, c.y + ly, c.z - lx * sy + lz * cy)
    g.rotation.set(0, yaw + a, Math.sin(t * 16) * 0.35)
    const sc = (c.s ?? 1.8) * 1.15
    g.scale.set(sc * (0.82 + 0.18 * Math.abs(Math.sin(t * 16))), sc, sc)
  }

  useLayoutEffect(() => {
    const pm = puffRef.current
    if (pm) {
      let i = 0
      for (const src of sources) for (let k = 0; k < src.n; k++, i++) pm.setColorAt(i, _c.set(src.color).multiplyScalar(0.93 + ((i * 37) % 10) * 0.014))
      if (pm.instanceColor) pm.instanceColor.needsUpdate = true
    }
    update(3, null)
    for (const m of [puffRef.current, flyRef.current, hareRef.current, foxRef.current]) {
      if (!m) continue
      m.computeBoundingSphere()
      if (m.boundingSphere) m.boundingSphere.radius += 30
    }
  })
  useFrame(({ camera, clock }) => update(clock.elapsedTime, camera.position))
  const m = mats()
  return (
    <group name="life">
      <group name="turntable-bridge" ref={bridgeRef} position={[L.turntable.x, L.turntable.y, L.turntable.z]}>
        <mesh geometry={bridge.solid!} material={propMaterial()} castShadow receiveShadow />
        <mesh name="turntable-bridge~glow" geometry={bridge.glow!} material={glowMaterial()} />
      </group>
      <group name="air-sheave" position={[L.wheel.x, L.wheel.y, L.wheel.z]} rotation={[0, L.wheel.ry, 0]}>
        <group ref={wheelRef}>
          <PropMesh prop={wheel} castShadow={false} />
        </group>
      </group>
      <instancedMesh name="air-smoke" ref={puffRef} args={[PUFF, m.puffMat, nPuffs]} frustumCulled={false} />
      <instancedMesh name="air-crows-flying" ref={flyRef} args={[CROW_FLY.solid!, m.critterMat, L.fly.length]} frustumCulled={false} />
      <group name="air-crow-flapping" ref={flapRef} visible={false}>
        <mesh geometry={CROW_FLY.solid!} material={m.critterMat} />
      </group>
      <instancedMesh name="hares" ref={hareRef} args={[RABBIT.solid!, m.critterMat, L.hares.length]} frustumCulled={false} />
      <instancedMesh name="foxes" ref={foxRef} args={[FOX.solid!, m.critterMat, L.foxes.length]} frustumCulled={false} />
      <group name="air-campfire-flame" ref={fireRef} position={L.fire}>
        <PropMesh prop={CAMP_FIRE} castShadow={false} />
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------------------------------------

const bounds = (items: Item[]) => {
  const b = new THREE.Box3()
  for (const it of items) b.expandByPoint(_v.set(it.x, it.y, it.z))
  return b.expandByScalar(4)
}

let looks: PropSources | null = null
/** Codemas Central's props (train.md §5.4): the old station's builders, and the sector's own lamp, bench and snowman */
function centralLooks(): PropSources {
  looks ??= {
    tree: buildProp(bigTree()),
    sleigh: buildProp([...HORSE, ...SLEIGH]),
    lamp: FAMILY_PROP.lamp,
    bench: FAMILY_PROP.bench,
    snowman: FAMILY_PROP.snowman,
    'cart-mail': buildProp(cartParts('mail')),
    'cart-cases': buildProp(cartParts('cases')),
    newsstand: buildProp(STALL),
    phone: buildProp(PHONE_BOX),
  }
  return looks
}

/**
 * Codemas Central stands with the sector, whatever the train feature's switch, but outside the sector's group: its draws
 * and colliders are a part of their own (build-central.md's Central line; the census reports `feature-train-central`).
 */
function CentralPart() {
  const scene = useThree((s) => s.scene)
  return createPortal(
    <group name="feature-train-central">
      <Central looks={centralLooks()} />
    </group>,
    scene,
  )
}

export function StationSector() {
  const L = useMemo(() => buildLayout(familyBoxes()), [])
  const sleeperRef = useRef<THREE.Group>(null)
  const famRefs = useMemo(() => FAMS.map(() => ({ current: null as THREE.Group | null })), [])
  const culled = useMemo<Culled[]>(() => {
    const out: Culled[] = FAMS.flatMap((f, i) => {
      const cull = DEFS[f].cull
      return cull && L.items[f].length ? [{ ref: famRefs[i], box: bounds(L.items[f]), lim2: cull * cull }] : []
    })
    out.push({ ref: sleeperRef, box: bounds(L.sleepers), lim2: SLEEPER_CULL * SLEEPER_CULL })
    return out
  }, [L, famRefs])
  return (
    <group>
      <Tracks L={L} sleeperRef={sleeperRef} />
      <Strips L={L} />
      {FAMS.map((f, i) => {
        const d = DEFS[f]
        const items = L.items[f]
        if (!items.length) return null
        return (
          <group key={f} ref={(g) => void (famRefs[i].current = g)}>
            <PropInstances name={d.name} prop={FAMILY_PROP[f]} items={items} castShadow={d.shadow} snow={d.snow} />
          </group>
        )
      })}
      {L.districts.map((d) => (
        <mesh key={d.name} name={d.name} geometry={d.geo} material={propMaterial()} castShadow={d.shadow} receiveShadow />
      ))}
      {L.glow && <mesh name="district-lights~glow" geometry={L.glow} material={glowMaterial()} />}
      <mesh name="air-wires" geometry={L.wires} material={mats().wireMat} />
      <group name="air-gateway-sign" position={[L.gate.x, L.gate.y, L.gate.z]} rotation={[0, L.gate.ry, 0]}>
        {[1, -1].map((s) => (
          <Text key={s} font={FONT_DISPLAY} fontSize={0.74} color="#f4e9c8" anchorX="center" anchorY="middle" position={[0, GATE.boardY - 0.02, s * (GATE.boardZ + 0.09)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]} maxWidth={GATE.boardW - 0.4}>
            RAIL VALLEY
          </Text>
        ))}
      </group>
      <Life L={L} culled={culled} crowGroup={famRefs[CROW_FAM]} />
      <StaticColliders shapes={L.colliders} />
      <CentralPart />
    </group>
  )
}
