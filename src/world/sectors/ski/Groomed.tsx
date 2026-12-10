/**
 * Groomed corduroy: a decal of the ground mesh over every groomed cell of the sector (runs, roads, the Glide home
 * lane, apron, ski-jump out-run, snow park, bunny hill, summit shelf). It uses the ground's own 4 m grid,
 * triangulation, heights, normals, colours and snow normal map, lifted a few centimetres, so its edges are
 * invisible; a shader adds the corduroy lines along the fall line and the groomer's pass seams, fading with distance.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { biomeColor } from '../../Ground'
import { groundHeight } from '../../shape'
import { snowNormal } from '../../textures'
import { groomAt } from '../biomes/ski'
import { railClear } from '../../rail/clear'

const SIZE = 1760 // the ground plane (Ground.tsx: 2 * (PLAY_RADIUS + 320)), 440 segments of 4 m
const STEP = 4
const HALF = SIZE / 2
const DEG = Math.PI / 180

function buildGeometry() {
  // the grid cells (ix, iz) of the wedge whose corners are groomed
  const ix0 = Math.floor((96 + HALF) / STEP), ix1 = Math.ceil((566 + HALF) / STEP)
  const iz0 = Math.floor((-150 + HALF) / STEP), iz1 = Math.ceil((150 + HALF) / STEP)
  const W = ix1 - ix0 + 4
  const groom = new Map<number, number>()
  const key = (ix: number, iz: number) => (iz - iz0 + 1) * W + (ix - ix0 + 1)
  const g = (ix: number, iz: number) => {
    const k = key(ix, iz)
    let v = groom.get(k)
    if (v === undefined) {
      const x = ix * STEP - HALF, z = iz * STEP - HALF
      const r = Math.hypot(x, z), off = Math.atan2(z, x)
      v = r < 100 || r > 562 || Math.abs(off) > 14.6 * DEG ? 0 : groomAt(x, z, r, off)
      groom.set(k, v)
    }
    return v
  }
  const cells = new Set<number>()
  for (let iz = iz0; iz < iz1; iz++)
    for (let ix = ix0; ix < ix1; ix++) {
      if (Math.max(g(ix, iz), g(ix + 1, iz), g(ix, iz + 1), g(ix + 1, iz + 1)) <= 0.02) continue
      // none on the railway's bed: the corduroy stops 6 m either side of the line (its deck takes the crossing)
      if (!railClear(ix * STEP - HALF + STEP / 2, iz * STEP - HALF + STEP / 2, STEP / 2)) continue
      cells.add(key(ix, iz))
    }
  // a one-cell ring around them so edge vertices get the same normals as the ground
  const ring = new Set<number>(cells)
  for (const k of cells) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) ring.add(k + a * W + b)

  const index = new Map<number, number>()
  const pos: number[] = [], uv: number[] = [], col: number[] = [], cord: number[] = []
  const c = new THREE.Color()
  const vert = (ix: number, iz: number) => {
    const k = key(ix, iz)
    let i = index.get(k)
    if (i !== undefined) return i
    const x = ix * STEP - HALF, z = iz * STEP - HALF
    pos.push(x, groundHeight(x, z), z)
    uv.push((x + HALF) / SIZE, (HALF - z) / SIZE)
    biomeColor(x, z, c)
    col.push(c.r, c.g, c.b)
    const r = Math.hypot(x, z)
    cord.push(r * Math.atan2(z, x), g(ix, iz))
    i = pos.length / 3 - 1
    index.set(k, i)
    return i
  }
  const tri = (k: number, out: number[]) => {
    const iz = Math.floor(k / W) + iz0 - 1, ix = (k % W) + ix0 - 1
    const a = vert(ix, iz), b = vert(ix, iz + 1), cc = vert(ix + 1, iz + 1), d = vert(ix + 1, iz)
    out.push(a, b, d, b, cc, d)
  }
  const all: number[] = []
  for (const k of ring) tri(k, all)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(all)
  geo.computeVertexNormals()
  const keep: number[] = []
  for (const k of cells) tri(k, keep)
  geo.setIndex(keep)
  const p = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.05)
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setAttribute('cord', new THREE.Float32BufferAttribute(cord, 2))
  compact(geo)
  geo.computeBoundingSphere()
  return geo
}

/** Drops the vertices only the normals' ring used, so the buffer holds just what's drawn (the railway's survey reads every vertex). */
function compact(geo: THREE.BufferGeometry) {
  const idx = geo.index!.array
  const n0 = geo.attributes.position.count
  const map = new Int32Array(n0).fill(-1)
  const next = new Uint32Array(idx.length)
  let n = 0
  for (let i = 0; i < idx.length; i++) {
    let m = map[idx[i]]
    if (m < 0) m = map[idx[i]] = n++
    next[i] = m
  }
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name] as THREE.BufferAttribute
    const k = a.itemSize
    const out = new Float32Array(n * k)
    for (let v = 0; v < n0; v++) {
      const m = map[v]
      if (m < 0) continue
      for (let c = 0; c < k; c++) out[m * k + c] = a.array[v * k + c]
    }
    geo.setAttribute(name, new THREE.Float32BufferAttribute(out, k))
  }
  geo.setIndex(new THREE.BufferAttribute(next, 1))
}

function makeMaterial() {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0,
    normalMap: snowNormal(),
    normalScale: new THREE.Vector2(0.55, 0.55),
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
  })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 cord;\nvarying vec2 vCord;\nvarying vec3 vWorldPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCord = cord;\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCord;\nvarying vec3 vWorldPos;\nfloat h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float s = vCord.x / 0.62;
          float aa = clamp(1.5 - fwidth(s) * 1.8, 0.0, 1.0);
          float stripe = 0.5 + 0.5 * cos(6.2831853 * s);
          float p = fract(vCord.x / 4.3);
          float seam = 1.0 - smoothstep(0.0, 0.06, p) * smoothstep(1.0, 0.94, p);
          float aa2 = clamp(1.3 - fwidth(vCord.x / 4.3) * 10.0, 0.0, 1.0);
          float k = smoothstep(0.05, 0.6, vCord.y);
          float dark = k * (0.1 * mix(0.45, stripe, aa) + 0.07 * seam * aa2);
          diffuseColor.rgb *= vec3(1.0 - dark * 1.15, 1.0 - dark * 0.9, 1.0 - dark * 0.5);
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 cell = floor(vWorldPos * 6.0);
        float sparkle = step(0.9965, h3(cell));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float glint = pow(max(0.0, sin(dot(viewDir, vec3(h3(cell+1.0), h3(cell+2.0), h3(cell+3.0)) * 40.0))), 24.0);
        float fade = 1.0 - smoothstep(10.0, 45.0, length(cameraPosition - vWorldPos));
        totalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * sparkle * glint * fade * 2.5;`,
      )
  }
  return m
}

export function Groomed() {
  const geometry = useMemo(buildGeometry, [])
  const material = useMemo(makeMaterial, [])
  return <mesh name="groomed" geometry={geometry} material={material} receiveShadow />
}
