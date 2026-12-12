/**
 * The springs' one-off landmarks, each merged into one or two meshes: the geyser (with its eruption), the red
 * arched bridge, the little shrine, the bathhouse, the hill-top gazebo and the vignettes (eggs boiling over a
 * vent, a picnic cooked in steam, a pool closed for cleaning).
 */
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { worldSec } from '../../../lib/worldTime'
import { buildProp, glowMaterial, type Part, type Prop, PropMesh, propMaterial, propMaterialBare, type Shape } from '../scatter'
import { type AnimSet, useAnim } from './anim'
import { box, C, cone, cyl, gableGeo, ico, rod, sph, SPRING_TIME, waterMaterial } from './kit'
import { blankGeyserState, geyserState, geyserT } from './schedule'
import type { SteamSource } from './steam'

type V3 = [number, number, number]
export type Place = { x: number; y: number; z: number; ry: number }

/**
 * A one-off landmark as 1–2 meshes, like PropMesh, but with the glowing part labelled `<name>~glow` (the census
 * judges a prop by its solid part, and an unlabelled glow window halfway up a wall would read as floating).
 */
export function Landmark({ prop, name, position = [0, 0, 0], rotation = [0, 0, 0], castShadow = true, snow = true }: { prop: Prop; name: string; position?: V3; rotation?: V3; castShadow?: boolean; snow?: boolean }) {
  return (
    <group position={position} rotation={rotation}>
      {prop.solid && <mesh name={name} geometry={prop.solid} material={snow ? propMaterial() : propMaterialBare()} castShadow={castShadow} receiveShadow />}
      {prop.glow && <mesh name={`${name}~glow`} geometry={prop.glow} material={glowMaterial()} />}
    </group>
  )
}

/** World position of a point given in a landmark's local frame (local +Z = its front). */
export function localToWorld(p: Place, lx: number, ly: number, lz: number): V3 {
  const c = Math.cos(p.ry), s = Math.sin(p.ry)
  return [p.x + lx * c + lz * s, p.y + ly, p.z - lx * s + lz * c]
}
/** A box collider in a landmark's local frame. */
export function localBox(p: Place, lx: number, ly: number, lz: number, hx: number, hy: number, hz: number, ry = 0): Shape {
  const [x, y, z] = localToWorld(p, lx, ly, lz)
  return { kind: 'box', x, y, z, hx, hy, hz, ry: p.ry + ry }
}

// ---------------------------------------------------------------------------------------------------------
// The geyser

/** The way the steam leans (world x, z), the same drift as the steam puffs. */
const WIND_X = 0.88, WIND_Z = 0.47

const airVert = /* glsl */ `
attribute float aA;
varying vec2 vUv;
varying float vRim;
varying float vA;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vA = aA;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vRim = abs(dot(n, normalize(-mvPosition.xyz)));
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`
/** Spray droplets: each one flies out and down a parabola from the crown, over and over (`aArc`: angle, phase, reach, size). */
const sprayVert = /* glsl */ `
uniform float uTime;
uniform float uSpread;
attribute vec4 aArc;
attribute float aA;
varying vec2 vUv;
varying float vRim;
varying float vA;
#include <fog_pars_vertex>
void main() {
  float t = fract(uTime * 0.6 + aArc.y);
  float out1 = 0.9 + aArc.z * uSpread * t;
  vec3 c = vec3(cos(aArc.x) * out1, (2.2 * t - 10.0 * t * t) * uSpread, sin(aArc.x) * out1);
  vec3 p = c + position * aArc.w * (0.6 + 1.1 * t);
  vUv = vec2(0.5, t * 0.98);
  vA = aA;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vRim = abs(dot(n, normalize(-mvPosition.xyz)));
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`
const airFrag = /* glsl */ `
uniform float uTime;
uniform float uFade;
uniform float uAlpha;
uniform float uTop;
varying vec2 vUv;
varying float vRim;
varying float vA;
#include <fog_pars_fragment>
void main() {
  float y = vUv.y;
  float n = sin(vUv.x * 37.0 + y * 9.0 - uTime * 7.0) * 0.5 + sin(vUv.x * 13.0 - y * 21.0 - uTime * 11.0) * 0.5;
  float a = (0.62 + 0.3 * n) * smoothstep(0.0, 0.45, vRim) * (1.0 - smoothstep(uTop, 1.0, y)) * uFade * uAlpha * vA;
  gl_FragColor = vec4(mix(vec3(0.84, 0.94, 0.98), vec3(1.0), clamp(y * 1.5, 0.0, 1.0)), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

function airMaterial(alpha: number, top: number, spray = false) {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uFade: { value: 0 }, uAlpha: { value: alpha }, uTop: { value: top }, uSpread: { value: 1 } }]),
    vertexShader: spray ? sprayVert : airVert,
    fragmentShader: airFrag,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  })
  m.uniforms.uTime = SPRING_TIME
  return m
}

/** The eruption's look now (written into one shared object: no allocation per frame). */
const ERUPTION = { h: 0, fade: 0, foam: 0, billow: 0, drift: 0, dome: 0, steam: 1 }
const GS = blankGeyserState()
/**
 * The eruption on the shared world clock (schedule.ts, springs.md §3.2), so every player sees the same one: the column's
 * height factor `h` and alpha `fade` (the rest's burbles and the build's pre-splashes show faintly), the foam ring's
 * alpha (the vent pool seething through the build), the steam `billow` that builds over the roaring column, then drifts
 * off downwind (`drift`, seconds) and thins out through the rest, so the geyser never looks absent, the vent pool's
 * dome (metres) and the vent's steam factor.
 */
export function eruption(sec = worldSec()) {
  const s = geyserState(geyserT(sec), GS)
  const E = ERUPTION
  const T = s.T
  const tall = THREE.MathUtils.smoothstep(s.h, 0.05, 0.3)
  E.h = s.h
  E.fade = 0.3 + 0.7 * tall
  E.foam = E.fade * Math.max(tall, 0.55 * s.glow)
  if (T < 1) E.billow = 0
  else if (T < 4.5) E.billow = THREE.MathUtils.smoothstep(T, 1, 4.5)
  else if (T < 9) E.billow = 1
  else E.billow = Math.pow(1 - (T - 9) / 15, 1.5)
  E.drift = Math.max(0, T - 1)
  E.dome = s.dome
  E.steam = s.steam
  return E
}

/** An open tube of unit height (y 0..1 within [y0, y1]) with lumpy rings, its own offset and an alpha per vertex. */
function airTube(y0: number, y1: number, radius: (y: number) => number, off: (y: number) => [number, number], alpha: number, seed: number, rings = 10, segs = 22) {
  const pos: number[] = [], uv: number[] = [], aa: number[] = [], idx: number[] = []
  for (let j = 0; j <= rings; j++) {
    const f = j / rings, y = y0 + (y1 - y0) * f
    const [ox, oz] = off(y)
    // stacked segments fade in and out at their inner ends so they melt into each other
    const ends = Math.min(1, y0 > 0 ? f * 4 : 1, y1 < 1 ? (1 - f) * 4 : 1)
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2
      const r = radius(y) * (1 + 0.11 * Math.sin(a * 3 + j * 1.7 + seed) + 0.06 * Math.sin(a * 7 - j * 2.3 + seed * 2))
      pos.push(ox + Math.cos(a) * r, y, oz + Math.sin(a) * r)
      uv.push(i / segs, y)
      aa.push(alpha * ends)
    }
  }
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < segs; i++) {
      const a = j * (segs + 1) + i, b = a + segs + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aA', new THREE.Float32BufferAttribute(aa, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
/** Soft balls (icospheres) with uv.y by height and an alpha attribute, merged. */
function airBalls(balls: [number, number, number, number][], alpha: number, v0: number, v1: number, squash = 1) {
  const list = balls.map(([x, y, z, r], k) => {
    const g = new THREE.IcosahedronGeometry(r, 1)
    g.scale(1, squash, 1)
    g.translate(x, y, z)
    g.deleteAttribute('uv')
    const n = g.attributes.position.count
    const uv = new Float32Array(n * 2), aa = new Float32Array(n).fill(alpha)
    let lo = Infinity, hi = -Infinity
    for (const b of balls) (lo = Math.min(lo, b[1] - b[3])), (hi = Math.max(hi, b[1] + b[3]))
    for (let i = 0; i < n; i++) {
      uv[i * 2] = ((k * 0.37 + i * 0.013) % 1)
      uv[i * 2 + 1] = v0 + (v1 - v0) * THREE.MathUtils.clamp((g.attributes.position.getY(i) - lo) / (hi - lo), 0, 1)
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('aA', new THREE.BufferAttribute(aa, 1))
    return g
  })
  return mergeGeometries(list, false)!
}

/** The vent pool's water level above the geyser's ground (SpringsSector's ventPool). */
const VENT_WATER = 0.32

/**
 * The sinter cone (a wide crusted lathe with a vent pool on top), the water column, its spray, a splash, a billow and
 * the vent pool's dome before a burst. `steam`: the vent's steam source, which steams harder through the build.
 */
export function Geyser({ at, anims, steam }: { at: { x: number; y: number; z: number }; anims: AnimSet; steam?: SteamSource }) {
  const collar = useMemo(() => {
    // the ground dips 0.6 m at the vent and stands ~0.6 m higher 2.6 m out: the cone's profile follows it (outer to
    // inner, so the lathe faces up and out)
    const lathe = (pts: [number, number][], seed: number) => {
      const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 44)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x)
        p.setY(i, p.getY(i) + (0.07 * Math.sin(a * 9 + r * 4 + seed) + 0.04 * Math.sin(a * 17 - r * 6)) * Math.min(1, r - 1.5))
      }
      g.computeVertexNormals()
      return g
    }
    const parts: Part[] = [
      { geo: lathe([[7.4, -0.3], [6.4, 0.08], [5.1, 0.4], [4.0, 0.62], [3.1, 0.8]], 0), color: '#e4d9bf' },
      { geo: lathe([[3.1, 0.8], [2.6, 0.92], [2.25, 0.86], [1.9, 0.52], [1.6, 0.16]], 2), color: '#d8c49a' },
      // the orange bacterial band just above the water and a rusty stain down one side
      { geo: new THREE.TorusGeometry(1.78, 0.12, 5, 30), color: '#c9772f', pos: [0, 0.36, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.5] },
    ]
    // geyserite beads crusting the cone
    for (let k = 0; k < 26; k++) {
      const a = k * 2.399, r = 2.7 + ((k * 0.618) % 1) * 3.8
      const y = r < 3.1 ? 0.85 : r < 4 ? 0.8 - (r - 3.1) * 0.2 : r < 5.1 ? 0.62 - (r - 4) * 0.2 : 0.4 - (r - 5.1) * 0.25
      parts.push({ geo: ico(0.22 + (k % 4) * 0.07, 0), color: k % 4 ? '#ece3cc' : '#d9a35c', pos: [Math.cos(a) * r, y + 0.02, Math.sin(a) * r], scale: [1, 0.5, 1] })
    }
    return buildProp(parts)
  }, [])
  const mats = useMemo(() => ({ col: airMaterial(1, 0.74), spray: airMaterial(0.9, 0.62, true), splash: airMaterial(0.7, 0.95), billow: airMaterial(0.5, 0.97) }), [])
  const geos = useMemo(() => {
    // the column: a dense core inside three stacked, offset sheath segments that flare from ~2.5 m to ~3.7 m across
    // and lean a little downwind at the top
    const lean = (y: number, ax: number, az: number): [number, number] => [ax + WIND_X * Math.max(0, y - 0.6) * 1.6, az + WIND_Z * Math.max(0, y - 0.6) * 1.6]
    const col = mergeGeometries(
      [
        airTube(0, 1, (y) => 0.5 + 0.45 * y, (y) => lean(y, 0.08 * Math.sin(y * 9), 0.07 * Math.cos(y * 7)), 0.95, 0.3, 14),
        airTube(0, 0.42, (y) => 1.2 + 0.36 * y, (y) => lean(y, 0.14, -0.1), 0.55, 1.1),
        airTube(0.34, 0.78, (y) => 1.3 + 0.55 * (y - 0.34), (y) => lean(y, -0.12, 0.15), 0.5, 2.3),
        airTube(0.7, 1, (y) => 1.5 + 1.2 * (y - 0.7), (y) => lean(y, 0.18, 0.06), 0.48, 3.7),
      ],
      false,
    )!
    // spray: droplets on parabolas round the crown, falling out like an umbrella (positions are set by the shader)
    const drops: THREE.BufferGeometry[] = []
    for (let k = 0; k < 96; k++) {
      const g = new THREE.IcosahedronGeometry(1, 0)
      g.deleteAttribute('uv')
      const n = g.attributes.position.count
      const arc = new Float32Array(n * 4), aa = new Float32Array(n).fill(0.85), uv = new Float32Array(n * 2)
      const ang = (k % 16) * (Math.PI / 8) + Math.floor(k / 16) * 0.37
      for (let i = 0; i < n; i++) arc.set([ang, (k * 0.618) % 1, 4.2 + ((k * 0.383) % 1) * 3, 0.16 + ((k * 0.277) % 1) * 0.16], i * 4)
      g.setAttribute('aArc', new THREE.BufferAttribute(arc, 4))
      g.setAttribute('aA', new THREE.BufferAttribute(aa, 1))
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      drops.push(g)
    }
    const spray = mergeGeometries(drops, false)!
    spray.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -3, 0), 12)
    // splash: a ring of foam where the column hits the pool, inside a low open skirt
    const foam: [number, number, number, number][] = []
    for (let k = 0; k < 14; k++) foam.push([Math.cos(k * 0.449) * (2.2 + (k % 3) * 0.35), 0.25, Math.sin(k * 0.449) * (2.2 + (k % 3) * 0.35), 0.75 + (k % 4) * 0.14])
    const skirt = new THREE.CylinderGeometry(3.8, 1.7, 1, 22, 2, true).toNonIndexed()
    skirt.translate(0, 0.5, 0)
    {
      const n = skirt.attributes.position.count
      const uv = skirt.attributes.uv
      for (let i = 0; i < n; i++) uv.setY(i, 0.1 + 0.85 * skirt.attributes.position.getY(i))
      skirt.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(n).fill(0.45), 1))
    }
    const splash = mergeGeometries([airBalls(foam, 0.6, 0.15, 0.5, 0.6), skirt], false)!
    // billow: a leaning cloud of soft balls, longest downwind
    const cloud: [number, number, number, number][] = []
    for (let k = 0; k < 10; k++) {
      const d = k * 0.9
      cloud.push([WIND_X * d + Math.sin(k * 2.1) * 1.4, Math.sin(k * 1.3) * 1.1 + k * 0.25, WIND_Z * d + Math.cos(k * 1.7) * 1.4, 2.2 + (k % 3) * 0.6 - k * 0.05])
    }
    const billow = airBalls(cloud, 0.42, 0.25, 0.7, 0.85)
    // the dome: the vent pool's water bulging up before a burst (a unit-high cap, scaled by the dome's height)
    const dome = new THREE.SphereGeometry(1.45, 22, 5, 0, Math.PI * 2, 0, Math.PI / 2)
    dome.scale(1, 1 / 1.45, 1)
    {
      const p = dome.attributes.position, n = p.count
      const col = new Float32Array(n * 3), top = new THREE.Color('#9fe3df'), rim = new THREE.Color('#3fc1c9'), c = new THREE.Color()
      for (let i = 0; i < n; i++) {
        c.copy(rim).lerp(top, THREE.MathUtils.clamp(p.getY(i), 0, 1))
        col.set([c.r, c.g, c.b], i * 3)
      }
      dome.setAttribute('color', new THREE.BufferAttribute(col, 3))
    }
    return { col, spray, splash, billow, dome }
  }, [])
  const col = useRef<THREE.Mesh>(null)
  const spray = useRef<THREE.Mesh>(null)
  const splash = useRef<THREE.Mesh>(null)
  const billow = useRef<THREE.Mesh>(null)
  const dome = useRef<THREE.Mesh>(null)
  useAnim(
    anims,
    useMemo(
      () => (t: number, _dt: number, cam: THREE.Vector3) => {
        const near = (cam.x - at.x) ** 2 + (cam.z - at.z) ** 2 < 650 * 650
        const e = eruption()
        if (steam) steam.mul = e.steam
        const H = 18.5 * e.h
        mats.col.uniforms.uFade.value = e.fade
        mats.splash.uniforms.uFade.value = e.foam
        const spread = THREE.MathUtils.smoothstep(e.h, 0.45, 0.95)
        mats.spray.uniforms.uFade.value = e.fade * spread
        mats.spray.uniforms.uSpread.value = 0.35 + 0.65 * spread
        mats.billow.uniforms.uFade.value = e.billow
        if (col.current) {
          col.current.visible = near
          col.current.scale.set(1 + 0.2 * (1 - e.h), Math.max(0.01, H), 1 + 0.2 * (1 - e.h))
        }
        if (spray.current) {
          spray.current.visible = near && spread > 0.02
          spray.current.position.set(WIND_X * 0.64, H - 0.9, WIND_Z * 0.64)
        }
        if (splash.current) {
          splash.current.visible = near && e.foam > 0.01
          splash.current.scale.set(0.6 + 0.7 * e.h, 0.5 + 1.8 * e.h, 0.6 + 0.7 * e.h)
        }
        if (billow.current) {
          const k = e.drift
          billow.current.visible = near && e.billow > 0.01
          billow.current.position.set(WIND_X * (1.2 + 0.95 * k), 11.5 + 0.85 * k, WIND_Z * (1.2 + 0.95 * k))
          const sc = 0.55 + 0.085 * k
          billow.current.scale.set(sc, sc * 0.9, sc)
          billow.current.rotation.y = 0.12 * Math.sin(t * 0.13)
        }
        if (dome.current) {
          dome.current.visible = near && e.dome > 0.004
          dome.current.scale.set(1, Math.max(0.004, e.dome), 1)
        }
      },
      [mats, at, steam],
    ),
  )
  return (
    <group position={[at.x, at.y, at.z]} name="geyser">
      <PropMesh prop={collar} name="geyser-collar" snow={false} castShadow={false} />
      <mesh ref={dome} name="geyser-dome" geometry={geos.dome} material={waterMaterial()} position={[0, VENT_WATER - 0.01, 0]} visible={false} />
      <group name="air-geyser" position={[0, 0.35, 0]}>
        <mesh ref={col} geometry={geos.col} material={mats.col} visible={false} renderOrder={2} />
        <mesh ref={spray} geometry={geos.spray} material={mats.spray} visible={false} renderOrder={2} frustumCulled={false} />
        <mesh ref={splash} geometry={geos.splash} material={mats.splash} visible={false} renderOrder={2} />
        <mesh ref={billow} geometry={geos.billow} material={mats.billow} visible={false} renderOrder={3} />
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------------------------------------
// The red arched bridge (taiko-bashi): spans local Z from −5 to +5, deck rising 1.5 m at the middle

const BRIDGE_HALF = 5.2
const BRIDGE_RISE = 1.45
export const bridgeDeckY = (z: number) => 0.35 + BRIDGE_RISE * (1 - (z / BRIDGE_HALF) ** 2)

export function bridgeProp() {
  const parts: Part[] = []
  const red = C.red, deck = '#6e4c36', black = C.black
  const N = 18
  for (let i = 0; i < N; i++) {
    const z0 = -BRIDGE_HALF + (i / N) * BRIDGE_HALF * 2, z1 = -BRIDGE_HALF + ((i + 1) / N) * BRIDGE_HALF * 2
    const y0 = bridgeDeckY(z0), y1 = bridgeDeckY(z1)
    const zm = (z0 + z1) / 2, ym = (y0 + y1) / 2
    const len = Math.hypot(z1 - z0, y1 - y0)
    const pitch = -Math.atan2(y1 - y0, z1 - z0)
    parts.push({ geo: box(2.3, 0.1, len + 0.02), color: i % 2 ? deck : '#7a573e', pos: [0, ym, zm], rot: [pitch, 0, 0] })
    for (const x of [-1.2, 1.2]) {
      parts.push({ geo: box(0.16, 0.26, len + 0.03), color: red, pos: [x, ym - 0.12, zm], rot: [pitch, 0, 0] })
      // top rail and mid rail follow the arch
      parts.push({ geo: box(0.1, 0.1, len + 0.03), color: red, pos: [x, ym + 0.95, zm], rot: [pitch, 0, 0] })
      parts.push({ geo: box(0.07, 0.07, len + 0.03), color: red, pos: [x, ym + 0.5, zm], rot: [pitch, 0, 0] })
    }
  }
  // railing posts with brass caps (giboshi)
  for (let k = 0; k <= 6; k++) {
    const z = -BRIDGE_HALF + (k / 6) * BRIDGE_HALF * 2
    const y = bridgeDeckY(z)
    for (const x of [-1.2, 1.2]) {
      const end = k === 0 || k === 6
      parts.push({ geo: cyl(0.08, 0.09, end ? 1.35 : 1.1, 8), color: red, pos: [x, y + (end ? 0.6 : 0.5), z] })
      if (end) parts.push({ geo: sph(0.12, 8, 6), color: '#c9a23a', pos: [x, y + 1.36, z], scale: [1, 1.3, 1] })
    }
  }
  // piers standing in the stream
  for (const z of [-3.2, 0, 3.2])
    for (const x of [-0.9, 0.9]) parts.push({ geo: cyl(0.14, 0.16, bridgeDeckY(z) + 1.2, 8), color: z === 0 ? black : red, pos: [x, (bridgeDeckY(z) - 1.2) / 2, z] })
  // stone footings at each end
  for (const z of [-BRIDGE_HALF - 0.4, BRIDGE_HALF + 0.4]) parts.push({ geo: box(2.8, 0.5, 0.9), color: C.stone, pos: [0, 0.12, z] })
  return buildProp(parts)
}

/** Walkable steps under the arched deck plus the two railings, in world space. */
export function bridgeColliders(p: Place): Shape[] {
  const out: Shape[] = []
  const N = 8
  for (let i = 0; i < N; i++) {
    const z = -BRIDGE_HALF + ((i + 0.5) / N) * BRIDGE_HALF * 2
    const top = bridgeDeckY(z) + 0.05
    out.push(localBox(p, 0, top / 2 - 0.2, z, 1.1, top / 2 + 0.2, BRIDGE_HALF / N + 0.02))
  }
  for (const x of [-1.25, 1.25]) out.push(localBox(p, x, 1.4, 0, 0.08, 0.7, BRIDGE_HALF))
  return out
}

// ---------------------------------------------------------------------------------------------------------
// The shrine (hokora): stone plinth, a little cedar house, offerings and two fox guardians. Faces +Z.

export function shrineProp() {
  const parts: Part[] = [
    { geo: box(2.6, 0.35, 2.0), color: C.stoneD, pos: [0, 0.17, 0] },
    { geo: box(2.0, 0.3, 1.5), color: C.stone, pos: [0, 0.5, -0.1] },
    { geo: box(1.2, 0.18, 1.0), color: '#4a2e1c', pos: [0, 0.74, -0.2] },
    { geo: box(0.95, 0.95, 0.8), color: C.cedar, pos: [0, 1.3, -0.2] },
    { geo: box(0.7, 0.6, 0.04), glow: true, color: '#ffc27a', intensity: 1.4, pos: [0, 1.32, 0.21] },
    { geo: box(0.08, 0.66, 0.06), color: '#3a2416', pos: [0, 1.32, 0.24] },
    { geo: box(0.72, 0.06, 0.06), color: '#3a2416', pos: [0, 1.32, 0.24] },
    { geo: box(1.5, 0.08, 0.9), color: '#3a3532', pos: [0, 1.99, -0.42], rot: [0.62, 0, 0] },
    { geo: box(1.5, 0.08, 0.9), color: '#3a3532', pos: [0, 1.99, 0.02], rot: [-0.62, 0, 0] },
    { geo: box(1.6, 0.12, 0.14), color: '#2a2624', pos: [0, 2.27, -0.2] },
    // shimenawa rope with paper streamers
    { geo: new THREE.TorusGeometry(0.55, 0.05, 5, 14, Math.PI), color: '#d8c48a', pos: [0, 1.82, 0.24], rot: [0, 0, Math.PI] },
    { geo: box(0.08, 0.22, 0.01), color: '#ffffff', pos: [-0.25, 1.62, 0.26] },
    { geo: box(0.08, 0.22, 0.01), color: '#ffffff', pos: [0.25, 1.62, 0.26] },
    // offerings: oranges, sake, a rice cake
    { geo: sph(0.07, 6, 4), color: '#f08a24', pos: [-0.25, 0.9, 0.38] },
    { geo: sph(0.07, 6, 4), color: '#f08a24', pos: [-0.12, 0.9, 0.42] },
    { geo: cyl(0.05, 0.06, 0.24, 6), color: '#f4f1ea', pos: [0.2, 0.95, 0.38] },
    { geo: cyl(0.05, 0.06, 0.24, 6), color: '#f4f1ea', pos: [0.32, 0.95, 0.4] },
    { geo: cyl(0.09, 0.1, 0.06, 8), color: '#f6f0e0', pos: [0.02, 0.86, 0.45] },
  ]
  // two fox guardians with red bibs
  for (const s of [-1, 1]) {
    const x = s * 1.05
    parts.push(
      { geo: box(0.45, 0.3, 0.45), color: C.stoneD, pos: [x, 0.5, 0.55] },
      { geo: sph(0.17, 8, 6), color: '#d8d4cc', pos: [x, 0.82, 0.55], scale: [0.8, 1.2, 0.9] },
      { geo: sph(0.11, 8, 6), color: '#d8d4cc', pos: [x, 1.1, 0.6] },
      { geo: cone(0.05, 0.14, 4), color: '#d8d4cc', pos: [x - 0.06, 1.24, 0.58] },
      { geo: cone(0.05, 0.14, 4), color: '#d8d4cc', pos: [x + 0.06, 1.24, 0.58] },
      { geo: cone(0.05, 0.15, 5), color: '#d8d4cc', pos: [x, 1.08, 0.73], rot: [Math.PI / 2, 0, 0] },
      { geo: box(0.24, 0.16, 0.03), color: C.red, pos: [x, 0.93, 0.68] },
      { geo: sph(0.12, 6, 4), color: '#d8d4cc', pos: [x - s * 0.18, 0.78, 0.4], scale: [0.7, 1.6, 0.7] },
    )
  }
  return buildProp(parts)
}

// ---------------------------------------------------------------------------------------------------------
// The bathhouse: a cedar building on a stone base with a veranda, glowing shoji, a tiled irimoya-style roof,
// noren banners at the door, red paper lanterns and a boiler chimney. Faces +Z; footprint 12 × 8.4 m.

export function bathhouseProp(): { body: ReturnType<typeof buildProp>; roof: ReturnType<typeof buildProp> } {
  const cedar = C.cedar, post = '#4a2e1c', plaster = '#efe4d2', tile = '#3d4250', stone = C.stone
  // (a small block hidden in the stone base anchors the roof mesh to the ground for the census)
  const roof: Part[] = [{ geo: box(0.2, 0.2, 0.2), color: stone, pos: [0, 0.1, 0] }]
  const parts: Part[] = [
    { geo: box(14.2, 0.7, 10.4), color: stone, pos: [0, 0.2, 0] },
    { geo: box(15.4, 0.16, 11.6), color: '#8b6143', pos: [0, 0.62, 0] },
    { geo: box(12, 3.0, 8.4), color: cedar, pos: [0, 2.2, 0] },
    { geo: box(12.06, 0.7, 8.46), color: plaster, pos: [0, 3.45, 0] },
    { geo: box(12.2, 0.18, 8.6), color: post, pos: [0, 3.82, 0] },
    // steps up to the veranda
    { geo: box(3.2, 0.22, 0.6), color: stone, pos: [0, 0.11, 6.1] },
    { geo: box(3.2, 0.22, 0.5), color: stone, pos: [0, 0.33, 5.75] },
  ]
  // posts round the walls and the veranda edge
  for (const x of [-6, -4, -2, 2, 4, 6]) {
    parts.push({ geo: box(0.24, 3.3, 0.24), color: post, pos: [x, 2.2, 4.22] })
    parts.push({ geo: box(0.24, 3.3, 0.24), color: post, pos: [x, 2.2, -4.22] })
  }
  for (const z of [-2, 0, 2]) {
    parts.push({ geo: box(0.24, 3.3, 0.24), color: post, pos: [6.02, 2.2, z] })
    parts.push({ geo: box(0.24, 3.3, 0.24), color: post, pos: [-6.02, 2.2, z] })
  }
  for (const x of [-7.4, 7.4]) for (const z of [-5.5, 5.5]) parts.push({ geo: box(0.22, 3.4, 0.22), color: post, pos: [x, 2.3, z] })
  // glowing shoji panels on the front (with a lattice) and the sides
  for (const x of [-4.95, -3.05, 3.05, 4.95]) {
    parts.push({ geo: box(1.7, 2.1, 0.05), glow: true, color: '#ffd9a0', intensity: 1.5, pos: [x, 2.05, 4.22] })
    parts.push({ geo: box(0.05, 2.1, 0.05), color: post, pos: [x, 2.05, 4.27] })
    for (const y of [1.35, 2.05, 2.75]) parts.push({ geo: box(1.7, 0.05, 0.05), color: post, pos: [x, y, 4.27] })
  }
  for (const z of [-2.9, 2.9])
    for (const x of [-6.02, 6.02]) {
      parts.push({ geo: box(0.05, 1.5, 1.6), glow: true, color: '#ffd9a0', intensity: 1.3, pos: [x + Math.sign(x) * 0.02, 2.3, z] })
      parts.push({ geo: box(0.06, 0.05, 1.6), color: post, pos: [x + Math.sign(x) * 0.05, 2.3, z] })
    }
  // the doorway with noren banners (indigo and red) hanging from a rod
  parts.push({ geo: box(2.4, 2.5, 0.05), color: '#2a1a12', pos: [0, 1.95, 4.22] })
  parts.push({ geo: cyl(0.04, 0.04, 2.6, 6), color: post, pos: [0, 3.05, 4.4], rot: [0, 0, Math.PI / 2] })
  for (let i = 0; i < 4; i++) parts.push({ geo: box(0.58, 1.05, 0.03), color: i % 3 === 0 ? '#a8282a' : '#2c3e6b', pos: [-0.9 + i * 0.6, 2.5, 4.42] })
  parts.push({ geo: box(0.26, 0.26, 0.031), color: '#f2ead8', pos: [-0.3, 2.55, 4.44] })
  parts.push({ geo: box(0.26, 0.26, 0.031), color: '#f2ead8', pos: [0.3, 2.55, 4.44] })
  // roof: lower skirt (hisashi) all round, then the main gabled roof with a ridge and upturned ends
  const skirt = (w: number, d: number, y: number, pitch: number) => {
    for (const s of [-1, 1]) {
      roof.push({ geo: box(w, 0.22, 2.1), color: tile, pos: [0, y, s * (d / 2 + 0.55)], rot: [s * pitch, 0, 0] })
      roof.push({ geo: box(2.1, 0.22, d + 2.2), color: tile, pos: [s * (w / 2 - 0.5), y, 0], rot: [0, 0, -s * pitch] })
    }
  }
  skirt(14.6, 8.6, 4.1, 0.32)
  for (const s of [-1, 1]) roof.push({ geo: box(12.6, 0.28, 6.2), color: tile, pos: [0, 5.75, s * 2.35], rot: [s * 0.6, 0, 0] })
  parts.push({ geo: box(10.2, 2.6, 0.2), color: plaster, pos: [0, 5.4, 0] })
  roof.push({ geo: box(13.2, 0.42, 0.55), color: '#262a33', pos: [0, 7.45, 0] })
  for (const s of [-1, 1]) roof.push({ geo: box(0.6, 0.7, 0.6), color: '#262a33', pos: [s * 6.6, 7.65, 0], rot: [0, 0, s * 0.2] })
  // gable ends: plaster pentagons on the post band (3.91), just outside the walls, apex under the ridge (the main
  // roof's underside runs y = 7.19 − 0.684·|dz|; the skirt hides the straight shoulders)
  for (const s of [-1, 1]) parts.push({ geo: gableGeo(4.3, 3.2, 0.1, 0.29), color: plaster, pos: [s * 6.12, 3.91, 0], rot: [0, Math.PI / 2, 0] })
  for (const s of [-1, 1]) parts.push({ geo: box(0.06, 0.12, 6.6), color: post, pos: [s * 6.2, 4.75, 0] })
  // boiler chimney at the back
  parts.push({ geo: box(1.1, 6.2, 1.1), color: '#7c6a5c', pos: [4.6, 5.6, -3.6] })
  parts.push({ geo: box(1.3, 0.3, 1.3), color: '#5a4c42', pos: [4.6, 8.8, -3.6] })
  // red paper lanterns at the front corners of the veranda
  for (const x of [-7.4, 7.4]) {
    parts.push({ geo: sph(0.32, 10, 8), glow: true, color: '#ff6a3a', intensity: 2.4, pos: [x, 3.0, 5.5], scale: [1, 1.35, 1] })
    parts.push({ geo: cyl(0.2, 0.2, 0.08, 8), color: C.black, pos: [x, 3.48, 5.5] })
    parts.push({ geo: cyl(0.2, 0.2, 0.08, 8), color: C.black, pos: [x, 2.52, 5.5] })
  }
  return { body: buildProp(parts), roof: buildProp(roof) }
}

export function bathhouseColliders(p: Place): Shape[] {
  return [
    localBox(p, 0, 2.3, 0, 6.1, 2.1, 4.3),
    localBox(p, 0, 0.35, 0, 7.6, 0.35, 5.7),
    localBox(p, 0, 0.12, 6.05, 1.6, 0.12, 0.3),
    localBox(p, 4.6, 5.6, -3.6, 0.55, 3.1, 0.55),
  ]
}

// ---------------------------------------------------------------------------------------------------------
// The gazebo (azumaya) on top of the terrace hill: four posts, a pyramid roof, a bench. Faces +Z.

export function gazeboProp() {
  const post = C.cedarD
  const parts: Part[] = [{ geo: box(4.4, 0.25, 4.4), color: C.stone, pos: [0, 0.05, 0] }]
  for (const x of [-1.8, 1.8]) for (const z of [-1.8, 1.8]) parts.push({ geo: box(0.2, 2.6, 0.2), color: post, pos: [x, 1.4, z] })
  parts.push({ geo: cone(3.6, 1.9, 4), color: '#3d4250', pos: [0, 3.55, 0], rot: [0, Math.PI / 4, 0] })
  parts.push({ geo: sph(0.18, 8, 6), color: '#c9a23a', pos: [0, 4.55, 0] })
  parts.push({ geo: box(3.4, 0.08, 0.5), color: C.cedar, pos: [0, 0.6, -1.4] })
  parts.push({ geo: box(0.1, 0.45, 0.45), color: post, pos: [-1.5, 0.37, -1.4] })
  parts.push({ geo: box(0.1, 0.45, 0.45), color: post, pos: [1.5, 0.37, -1.4] })
  for (const s of [-1, 1]) parts.push({ geo: box(0.08, 0.08, 3.6), color: C.cedar, pos: [s * 1.8, 0.95, 0] })
  parts.push({ geo: box(3.6, 0.08, 0.08), color: C.cedar, pos: [0, 0.95, -1.8] })
  return buildProp(parts)
}

// ---------------------------------------------------------------------------------------------------------
// Vignettes

/** Eggs boiling in a basket on a rope, hung from a bamboo tripod over a vent (vent itself placed separately). */
export function eggsProp() {
  const parts: Part[] = []
  const top: V3 = [0, 2.4, 0]
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.3
    parts.push({ geo: rod([Math.cos(a) * 1.25, 0, Math.sin(a) * 1.25], top, 0.05, 0.04, 5), color: '#a9b45e' })
  }
  parts.push({ geo: rod(top, [0, 1.15, 0], 0.012, 0.012, 3), color: '#c8b48a' })
  parts.push({ geo: cyl(0.26, 0.2, 0.26, 10, true), color: '#b48a52', pos: [0, 1.0, 0] })
  parts.push({ geo: new THREE.TorusGeometry(0.22, 0.02, 4, 10, Math.PI), color: '#b48a52', pos: [0, 1.12, 0] })
  for (let k = 0; k < 5; k++) parts.push({ geo: sph(0.07, 6, 5), color: '#f3ead6', pos: [Math.cos(k * 1.3) * 0.1, 1.06 + (k % 2) * 0.05, Math.sin(k * 1.3) * 0.1], scale: [1, 1.25, 1] })
  // a little crate of eggs waiting their turn
  parts.push({ geo: box(0.6, 0.25, 0.4), color: '#9a6a44', pos: [1.6, 0.12, 0.4] })
  for (let k = 0; k < 6; k++) parts.push({ geo: sph(0.065, 6, 5), color: '#efe2c8', pos: [1.42 + (k % 3) * 0.18, 0.28, 0.32 + Math.floor(k / 3) * 0.16], scale: [1, 1.25, 1] })
  return buildProp(parts)
}

/** Where the picnic's steamer sits over its vent (local), for its steam puff. */
export const PICNIC_STEAMER: V3 = [1.75, 0.75, 0.1]

/**
 * A picnic cooked in steam: a red-and-white checked blanket with two cushions, a tea tray (iron kettle, cups),
 * a bento box with rice balls and a wicker hamper; beside it a stack of bamboo steamers sits on two iron bars
 * over a stone-ringed vent in the ground. (Its red parasol is placed with the sector's parasols.)
 */
export function picnicProp() {
  const parts: Part[] = [{ geo: box(2.0, 0.025, 1.5), color: '#f6f1e6', pos: [0, 0.03, 0] }]
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) parts.push({ geo: box(0.4, 0.03, 0.375), color: '#c8302a', pos: [-0.8 + i * 0.4, 0.035, -0.5625 + j * 0.375] })
  const [vx, , vz] = PICNIC_STEAMER
  parts.push(
    // cushions
    { geo: box(0.5, 0.08, 0.5), color: '#34488a', pos: [-0.55, 0.08, 0.36], rot: [0, 0.15, 0] },
    { geo: box(0.5, 0.08, 0.5), color: '#a8282a', pos: [0.3, 0.08, 0.42], rot: [0, -0.12, 0] },
    // the tea tray: a black lacquer tray, an iron kettle with its spout, lid and handle, three cups
    { geo: box(0.62, 0.035, 0.4), color: '#1f1a18', pos: [-0.2, 0.06, -0.28] },
    { geo: sph(0.12, 10, 7), color: '#2b2927', pos: [-0.36, 0.17, -0.28], scale: [1, 0.82, 1] },
    { geo: cyl(0.05, 0.06, 0.04, 8), color: '#3a3634', pos: [-0.36, 0.27, -0.28] },
    { geo: rod([-0.27, 0.16, -0.28], [-0.17, 0.23, -0.28], 0.022, 0.014, 5), color: '#2b2927' },
    { geo: new THREE.TorusGeometry(0.09, 0.012, 4, 10, Math.PI), color: '#2b2927', pos: [-0.36, 0.27, -0.28] },
    { geo: cyl(0.04, 0.032, 0.06, 8), color: '#efe6d2', pos: [-0.08, 0.11, -0.34] },
    { geo: cyl(0.04, 0.032, 0.06, 8), color: '#efe6d2', pos: [0.02, 0.11, -0.2] },
    { geo: cyl(0.04, 0.032, 0.06, 8), color: '#efe6d2', pos: [0.05, 0.11, -0.36] },
    // a bento box (red lid propped beside it) with rice balls
    { geo: box(0.34, 0.08, 0.24), color: '#1f1a18', pos: [0.5, 0.075, -0.25] },
    { geo: box(0.3, 0.012, 0.2), color: '#b8322a', pos: [0.5, 0.12, -0.25] },
    { geo: box(0.34, 0.03, 0.24), color: '#b8322a', pos: [0.62, 0.05, 0.02], rot: [0, 0.5, 0] },
    { geo: sph(0.07, 7, 5), color: '#fbfbf6', pos: [0.44, 0.17, -0.25], scale: [1, 0.9, 0.75] },
    { geo: sph(0.07, 7, 5), color: '#fbfbf6', pos: [0.57, 0.17, -0.25], scale: [1, 0.9, 0.75] },
    { geo: box(0.08, 0.06, 0.02), color: '#1e2a1e', pos: [0.44, 0.15, -0.2] },
    { geo: box(0.08, 0.06, 0.02), color: '#1e2a1e', pos: [0.57, 0.15, -0.2] },
    // a wicker hamper with its lid up
    { geo: box(0.52, 0.28, 0.36), color: '#b8894f', pos: [-0.78, 0.17, -0.5] },
    { geo: box(0.54, 0.04, 0.38), color: '#9a6d3a', pos: [-0.78, 0.43, -0.66], rot: [-1.1, 0, 0] },
    { geo: new THREE.TorusGeometry(0.16, 0.02, 4, 10, Math.PI), color: '#8a6234', pos: [-0.78, 0.31, -0.5] },
    // the vent: a dark hole crusted with sulfur in a ring of stones, two iron bars across it
    { geo: cyl(0.36, 0.36, 0.02, 12), color: '#2a211c', pos: [vx, 0.02, vz] },
    { geo: cyl(0.5, 0.56, 0.03, 12), color: '#d9c25a', pos: [vx, 0.012, vz] },
    { geo: box(0.05, 0.04, 0.95), color: '#2f2c2c', pos: [vx - 0.14, 0.17, vz] },
    { geo: box(0.05, 0.04, 0.95), color: '#2f2c2c', pos: [vx + 0.14, 0.17, vz] },
  )
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.3
    parts.push({ geo: ico(0.13 + (k % 3) * 0.03, 0), color: k % 2 ? '#5b5652' : '#6e6964', pos: [vx + Math.cos(a) * 0.48, 0.07, vz + Math.sin(a) * 0.48], scale: [1, 0.7, 1] })
  }
  // the steamer stack (seiro): three bamboo tiers with dark bands, and a lid with a knob
  for (let k = 0; k < 3; k++) {
    parts.push({ geo: cyl(0.3, 0.3, 0.12, 14), color: k % 2 ? '#d2b874' : '#c4aa66', pos: [vx, 0.25 + k * 0.125, vz] })
    parts.push({ geo: cyl(0.306, 0.306, 0.025, 14, true), color: '#8a6a3a', pos: [vx, 0.2 + k * 0.125, vz] })
  }
  parts.push({ geo: cyl(0.29, 0.31, 0.06, 14), color: '#b89a58', pos: [vx, 0.6, vz] })
  parts.push({ geo: cyl(0.05, 0.06, 0.05, 8), color: '#8a6a3a', pos: [vx, 0.655, vz] })
  return buildProp(parts)
}

/** The closed pool's props: a rope barrier on three posts, a broom leaning on a post and a bucket. */
export function closedProp() {
  const parts: Part[] = []
  const posts: V3[] = [[-3.6, 0, 3.4], [0, 0, 4.2], [3.6, 0, 3.4]]
  for (const p of posts) parts.push({ geo: cyl(0.06, 0.08, 0.95, 6), color: C.cedarD, pos: [p[0], 0.47, p[2]] })
  for (let i = 0; i < posts.length - 1; i++) parts.push({ geo: rod([posts[i][0], 0.85, posts[i][2]], [posts[i + 1][0], 0.85, posts[i + 1][2]], 0.025, 0.025, 4), color: '#c0392b' })
  parts.push({ geo: rod([3.9, 0, 3.0], [3.65, 1.45, 3.35], 0.03, 0.03, 5), color: '#a07850' })
  parts.push({ geo: cone(0.2, 0.45, 7), color: '#c8a85a', pos: [3.93, 0.2, 2.95], rot: [Math.PI, 0, -0.15] })
  parts.push({ geo: cyl(0.2, 0.17, 0.28, 10), color: C.cedar, pos: [-3.1, 0.14, 3.6] })
  parts.push({ geo: box(0.4, 0.06, 0.3), color: '#f2efe8', pos: [-2.5, 0.03, 3.8] })
  return buildProp(parts)
}

export { BRIDGE_HALF }

// ---------------------------------------------------------------------------------------------------------
// The foot bath (ashiyu): a long stone trough of hot water (a pool, placed separately) under a little gabled
// roof, with a cedar bench along its back so you can sit with your feet in. Faces +Z; 7.6 × 3.6 m.

export function footbathProp() {
  const post = C.cedarD, tile = '#3d4250'
  const parts: Part[] = []
  for (const x of [-3.5, 3.5]) for (const z of [-1.6, 1.4]) parts.push({ geo: box(0.18, 2.5, 0.18), color: post, pos: [x, 1.25, z] })
  for (const z of [-1.6, 1.4]) parts.push({ geo: box(7.3, 0.16, 0.16), color: post, pos: [0, 2.45, z] })
  // tie beams across each end carry the gables
  for (const x of [-3.5, 3.5]) parts.push({ geo: box(0.16, 0.16, 3.16), color: post, pos: [x, 2.45, -0.1] })
  for (const s of [-1, 1]) parts.push({ geo: box(8.2, 0.16, 2.3), color: tile, pos: [0, 2.95, -0.1 + s * 0.98], rot: [s * 0.5, 0, 0] })
  parts.push({ geo: box(8.3, 0.22, 0.3), color: '#262a33', pos: [0, 3.48, -0.1] })
  // gable ends on the tie beams, apex under the ridge (roof underside: y = 3.39 − 0.546·|dz|)
  for (const s of [-1, 1]) parts.push({ geo: gableGeo(1.5, 0.8, 0.08), color: '#efe4d2', pos: [s * 3.5, 2.53, -0.1], rot: [0, Math.PI / 2, 0] })
  // the bench behind the trough, and a step in front
  parts.push({ geo: box(6.8, 0.08, 0.5), color: C.cedar, pos: [0, 0.5, -1.15] })
  for (const x of [-3, -1, 1, 3]) parts.push({ geo: box(0.08, 0.48, 0.42), color: post, pos: [x, 0.24, -1.15] })
  // towels hung on the back rail, a lantern hung from the ridge beam
  for (const x of [-2.4, -1.7, 1.9]) parts.push({ geo: box(0.36, 0.5, 0.04), color: x > 0 ? '#e7a7a3' : '#f3efe6', pos: [x, 2.12, -1.68] })
  parts.push({ geo: cyl(0.02, 0.02, 0.5, 4), color: C.black, pos: [0, 2.9, 1.4] })
  parts.push({ geo: sph(0.24, 10, 8), glow: true, color: '#ff8a4a', intensity: 2.2, pos: [0, 2.45, 1.4], scale: [1, 1.3, 1] })
  return buildProp(parts)
}
