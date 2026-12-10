/**
 * Trodden trails as one ground-hugging decal (one draw call), and the ski tracks as one instanced mesh.
 * Foot trails lead off the path to the igloo, the snowball meadow, the park, the school, the first-aid hut
 * and round the snowshoe loop (blue-grey trodden snow, boot prints near the camera); boot prints also run
 * along the main path; and the grooves skiers left in the powder and on the corduroy wind down the slopes.
 *
 * Every vertex takes its height, normal and colour from the ground mesh's own 4 m grid and triangulation
 * (interpolated exactly as the GPU does), so a strip lies on the visible surface and its edges vanish.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { biomeColor } from '../../Ground'
import { groundHeight, pathMask } from '../../shape'
import { snowNormal } from '../../textures'
import type { Item } from '../scatter'
import { frameAt } from './layout'

const SIZE = 1760 // the ground plane (Ground.tsx: 2 * (PLAY_RADIUS + 320)), 440 segments of 4 m
const STEP = 4
const HALF = SIZE / 2
const TRODDEN = new THREE.Color('#c9c6dc')

/** A foot trail: world [x, z] points, full width, how much it darkens the snow, boot prints (0..1). */
export type Trail = { pts: [number, number][]; w: number; tint: number; boots: number }

// ---------------------------------------------------------------------------------------------------------
// The ground mesh, reproduced: grid heights, vertex colours and vertex normals

const heights = new Map<number, number>()
const verts = new Map<number, { h: number; r: number; g: number; b: number; nx: number; ny: number; nz: number }>()
const key = (ix: number, iz: number) => ix * 8192 + iz
function hAt(ix: number, iz: number) {
  const k = key(ix, iz)
  let h = heights.get(k)
  if (h === undefined) heights.set(k, (h = groundHeight(ix * STEP - HALF, iz * STEP - HALF)))
  return h
}
const _c = new THREE.Color()
function vertex(ix: number, iz: number) {
  const k = key(ix, iz)
  let v = verts.get(k)
  if (v) return v
  const x = ix * STEP - HALF, z = iz * STEP - HALF
  biomeColor(x, z, _c)
  _c.lerp(TRODDEN, pathMask(x, z) * 0.7)
  // computeVertexNormals on the plane: the area-weighted normals of the six triangles round the vertex
  // (cell (cx, cz) has corners a (cx, cz), b (cx, cz+1), c (cx+1, cz+1), d (cx+1, cz) and triangles abd, bcd)
  let nx = 0, ny = 0, nz = 0
  const abd = (cx: number, cz: number) => {
    const ha = hAt(cx, cz)
    nx += 4 * (ha - hAt(cx + 1, cz))
    ny += 16
    nz += 4 * (ha - hAt(cx, cz + 1))
  }
  const bcd = (cx: number, cz: number) => {
    const hc = hAt(cx + 1, cz + 1)
    nx += 4 * (hAt(cx, cz + 1) - hc)
    ny += 16
    nz += 4 * (hAt(cx + 1, cz) - hc)
  }
  abd(ix, iz)
  abd(ix, iz - 1), bcd(ix, iz - 1)
  bcd(ix - 1, iz - 1)
  abd(ix - 1, iz), bcd(ix - 1, iz)
  const l = Math.hypot(nx, ny, nz)
  v = { h: hAt(ix, iz), r: _c.r, g: _c.g, b: _c.b, nx: nx / l, ny: ny / l, nz: nz / l }
  verts.set(k, v)
  return v
}
/** The ground mesh's surface at (x, z): writes colour and normal, returns the height. */
function surface(x: number, z: number, col: THREE.Color, n: THREE.Vector3) {
  const fx = (x + HALF) / STEP, fz = (z + HALF) / STEP
  const ix = Math.floor(fx), iz = Math.floor(fz)
  const u = fx - ix, v = fz - iz
  const a = vertex(ix, iz), b = vertex(ix, iz + 1), c = vertex(ix + 1, iz + 1), d = vertex(ix + 1, iz)
  let wa = 0, wb = 0, wc = 0, wd = 0
  if (u + v <= 1) (wa = 1 - u - v), (wd = u), (wb = v)
  else (wc = u + v - 1), (wb = 1 - u), (wd = 1 - v)
  col.setRGB(a.r * wa + b.r * wb + c.r * wc + d.r * wd, a.g * wa + b.g * wb + c.g * wc + d.g * wd, a.b * wa + b.b * wb + c.b * wc + d.b * wd)
  n.set(a.nx * wa + b.nx * wb + c.nx * wc + d.nx * wd, a.ny * wa + b.ny * wb + c.ny * wc + d.ny * wd, a.nz * wa + b.nz * wb + c.nz * wc + d.nz * wd).normalize()
  return a.h * wa + b.h * wb + c.h * wc + d.h * wd
}

// ---------------------------------------------------------------------------------------------------------
// Strips

class Builder {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  uv: number[] = []
  trail: number[] = []
  idx: number[] = []
  private c = new THREE.Color()
  private n = new THREE.Vector3()
  /**
   * A ribbon along `pts` (resampled every `ds` m): `across` lists the vertex offsets (m, + = left) and
   * `k` how strongly each is marked (0 = the ground's own colour). `paint` turns (ground colour, k) into
   * the vertex colour; boots/groove mark the shader's boot prints and ski grooves.
   */
  ribbon(pts: [number, number][], ds: number, across: number[], k: number[], lift: number, paint: (c: THREE.Color, k: number) => void, boots: number, groove: number) {
    // resample the polyline at even spacing
    const samples: [number, number, number][] = []
    let s = 0
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
      const L = Math.hypot(bx - ax, bz - az)
      const n = Math.max(1, Math.ceil(L / ds))
      for (let j = i === 0 ? 0 : 1; j <= n; j++) samples.push([ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n, s + (L * j) / n])
      s += L
    }
    const w = across.length
    const base = this.pos.length / 3
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i], q = samples[Math.max(0, i - 1)], r = samples[Math.min(samples.length - 1, i + 1)]
      let tx = r[0] - q[0], tz = r[1] - q[1]
      const tl = Math.hypot(tx, tz) || 1
      tx /= tl
      tz /= tl
      for (let j = 0; j < w; j++) {
        const x = p[0] - tz * across[j], z = p[1] + tx * across[j]
        const h = surface(x, z, this.c, this.n)
        paint(this.c, k[j])
        this.pos.push(x, h + lift, z)
        this.nor.push(this.n.x, this.n.y, this.n.z)
        this.col.push(this.c.r, this.c.g, this.c.b)
        this.uv.push((x + HALF) / SIZE, (HALF - z) / SIZE)
        this.trail.push(p[2], across[j], boots * k[j], groove * k[j])
      }
    }
    for (let i = 0; i < samples.length - 1; i++)
      for (let j = 0; j < w - 1; j++) {
        const a = base + i * w + j, b = a + 1, c = a + w, d = c + 1
        this.idx.push(a, b, c, b, d, c)
      }
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('trail', new THREE.Float32BufferAttribute(this.trail, 4))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}

const TRAIL = new THREE.Color('#b9c1d8')

function buildGeometry(trails: Trail[]) {
  const B = new Builder()
  for (const t of trails) {
    const h = t.w / 2
    // 0.06 over the snow: above the groomed corduroy decal (0.05, Groomed.tsx), which hid the boot prints near the eye
    B.ribbon(t.pts, 0.7, [-h, -h * 0.55, 0, h * 0.55, h], [0, 0.85, 1, 0.85, 0], 0.06, (c, k) => c.lerp(TRAIL, t.tint * k), t.boots, 0)
  }
  return B.geometry()
}

function makeMaterial() {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0,
    normalMap: snowNormal(),
    normalScale: new THREE.Vector2(0.55, 0.55),
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 trail;\nvarying vec4 vTrail;\nvarying vec3 vTrailPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTrail = trail;\nvTrailPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vTrail;\nvarying vec3 vTrailPos;\nfloat th1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          // boot prints: a few walkers side by side, left-right-left, some prints filled in by fresh snow
          float near = 1.0 - smoothstep(16.0, 32.0, length(cameraPosition - vTrailPos));
          if (vTrail.z > 0.01 && near > 0.0) {
            float lane = floor(vTrail.y / 0.9 + 0.5);
            float ss = vTrail.x / 0.74 + lane * 0.41;
            float cell = floor(ss);
            float side = mod(cell, 2.0) * 2.0 - 1.0;
            vec2 q = vec2(fract(ss) - 0.5, vTrail.y - lane * 0.9 - side * 0.15);
            float d = length(q * vec2(2.3, 8.5));
            float keep = step(0.22, th1(vec2(cell, lane)));
            diffuseColor.rgb *= 1.0 - 0.2 * (1.0 - smoothstep(0.65, 1.0, d)) * keep * vTrail.z * near;
          }
        }`,
      )
  }
  m.customProgramCacheKey = () => 'ski-trails'
  return m
}

export function Trails({ trails }: { trails: Trail[] }) {
  const geometry = useMemo(() => buildGeometry(trails), [trails])
  const material = useMemo(makeMaterial, [])
  return <mesh name="trails" geometry={geometry} material={material} receiveShadow />
}

// ---------------------------------------------------------------------------------------------------------
// Ski tracks: one instanced mesh, so each track is a placement of its own. All instances share one index
// buffer; the vertex shader pulls each vertex's draped position, normal and colour from a float texture
// (row 3i, 3i+1, 3i+2 for track i), so every groove follows the ground exactly whatever the slope.

const TRACK_N = 24 // centre-line samples per groove
const TRACK_V = TRACK_N * 4 // two grooves, two edges each

function trackGeometry() {
  const idx: number[] = []
  for (let g = 0; g < 2; g++)
    for (let i = 0; i < TRACK_N - 1; i++) {
      const a = (g * TRACK_N + i) * 2, b = a + 1, c = a + 2, d = a + 3
      idx.push(a, b, c, b, d, c)
    }
  const geo = new THREE.BufferGeometry()
  // placeholders: the shader replaces both (the index and the vertex count are what count)
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRACK_V * 3), 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(TRACK_V * 3), 3))
  geo.setIndex(idx)
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 8)
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(-8, -3, -8), new THREE.Vector3(8, 3, 8))
  return geo
}

function trackData(tracks: Item[]) {
  const W = TRACK_V
  const data = new Float32Array(W * tracks.length * 3 * 4)
  const origins: [number, number, number][] = []
  const c = new THREE.Color(), n = new THREE.Vector3()
  tracks.forEach((it, ti) => {
    const s = it.s ?? 1, f = frameAt(it.x, it.z, it.ry ?? 0)
    const oy = surface(it.x, it.z, c, n)
    origins.push([it.x, oy, it.z])
    for (let g = 0; g < 2; g++) {
      const off = g ? 0.13 : -0.13
      const pts: [number, number][] = []
      for (let i = 0; i < TRACK_N; i++) {
        const t = i / (TRACK_N - 1)
        pts.push(f(Math.sin(t * Math.PI * 2) * 1.1 * s + off, (-4.5 + t * 9) * s))
      }
      for (let i = 0; i < TRACK_N; i++) {
        const q = pts[Math.max(0, i - 1)], r = pts[Math.min(TRACK_N - 1, i + 1)]
        let tx = r[0] - q[0], tz = r[1] - q[1]
        const tl = Math.hypot(tx, tz) || 1
        tx /= tl
        tz /= tl
        for (let k = 0; k < 2; k++) {
          const across = k ? 0.045 : -0.045
          const x = pts[i][0] - tz * across, z = pts[i][1] + tx * across
          const h = surface(x, z, c, n)
          c.multiplyScalar(0.84).lerp(TRAIL, 0.25)
          const j = (g * TRACK_N + i) * 2 + k
          const p0 = ((ti * 3) * W + j) * 4, p1 = p0 + W * 4, p2 = p1 + W * 4
          data[p0] = x - it.x
          data[p0 + 1] = h + 0.07 - oy
          data[p0 + 2] = z - it.z
          data[p1] = n.x
          data[p1 + 1] = n.y
          data[p1 + 2] = n.z
          data[p2] = c.r
          data[p2 + 1] = c.g
          data[p2 + 2] = c.b
        }
      }
    }
  })
  const tex = new THREE.DataTexture(data, W, Math.max(1, tracks.length * 3), THREE.RGBAFormat, THREE.FloatType)
  tex.needsUpdate = true
  return { tex, origins }
}

function trackMaterial(tex: THREE.DataTexture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTracks = { value: tex }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2D uTracks;\nvarying vec3 vTrackColor;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = texelFetch(uTracks, ivec2(gl_VertexID, gl_InstanceID * 3 + 1), 0).xyz;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed = texelFetch(uTracks, ivec2(gl_VertexID, gl_InstanceID * 3), 0).xyz;\nvTrackColor = texelFetch(uTracks, ivec2(gl_VertexID, gl_InstanceID * 3 + 2), 0).rgb;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTrackColor;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTrackColor;')
  }
  m.customProgramCacheKey = () => 'ski-tracks'
  return m
}

/** The grooves skiers left: one S-turn (two grooves 0.26 m apart) per item, laid along the item's yaw. */
export function SkiTracks({ tracks }: { tracks: Item[] }) {
  const mesh = useMemo(() => {
    const { tex, origins } = trackData(tracks)
    const im = new THREE.InstancedMesh(trackGeometry(), trackMaterial(tex), Math.max(1, tracks.length))
    im.count = tracks.length
    const m = new THREE.Matrix4()
    origins.forEach(([x, y, z], i) => im.setMatrixAt(i, m.makeTranslation(x, y, z)))
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
    im.name = 'ski-tracks'
    im.receiveShadow = true
    return im
  }, [tracks])
  return <primitive object={mesh} />
}
