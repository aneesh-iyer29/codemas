/**
 * The pile's look (fishing.md §5, build-lake.md change 10b): five gift shapes, each a paper mesh and a ribbon mesh
 * (10 instanced draws). Paper is patterned in the shader from a per-instance `aWrap` (paper × 4 + pattern; 48 golden
 * foil) under a pale frost with a little sparkle, so fished gifts read apart from the presents and recovered gifts. The
 * ribbon takes the catcher's coat colour (instance colour) and carries a small gold fish charm from the bow (`aCharm`).
 * Geometry is built at footprint 1 m with each shape's proportions; instances scale uniformly.
 */
import * as THREE from 'three'
import { PAPERS } from './lakePile'

/** Each shape's size along its long axis, height and depth at footprint 1 (slots.ts's dims divided by F). */
export const SHAPE_DIMS: readonly [number, number, number][] = [
  [1, 0.86, 0.92],
  [0.72, 1.18, 0.72],
  [1, 0.42, 0.8],
  [0.9, 0.62, 0.9],
  [1.1, 0.45, 0.5],
]

function paperGeometry(shape: number): THREE.BufferGeometry {
  const [w, h, d] = SHAPE_DIMS[shape]
  const g = shape === 3 ? new THREE.CylinderGeometry(w / 2, w / 2, h, 14, 1) : new THREE.BoxGeometry(w, h, d)
  return g.translate(0, h / 2, 0)
}

/** Bands round the box, a bow on top, and the fish charm on a cord (aCharm 1). About 140 triangles. */
function ribbonGeometry(shape: number): THREE.BufferGeometry {
  const [w, h, d] = SHAPE_DIMS[shape]
  const band = Math.min(w, d) * 0.16
  const parts: { g: THREE.BufferGeometry; charm: number }[] = []
  if (shape === 3) {
    parts.push({ g: new THREE.CylinderGeometry(w / 2 + 0.008, w / 2 + 0.008, band * 0.8, 14, 1, true).translate(0, h * 0.5, 0), charm: 0 })
    parts.push({ g: new THREE.BoxGeometry(band, 0.01, w + 0.01).translate(0, h + 0.004, 0), charm: 0 })
    parts.push({ g: new THREE.BoxGeometry(w + 0.01, 0.01, band).translate(0, h + 0.004, 0), charm: 0 })
  } else {
    parts.push({ g: new THREE.BoxGeometry(w + 0.012, h + 0.012, band).translate(0, h / 2, 0), charm: 0 })
    parts.push({ g: new THREE.BoxGeometry(band, h + 0.012, d + 0.012).translate(0, h / 2, 0), charm: 0 })
  }
  const r = Math.min(w, d) * 0.13
  parts.push({ g: new THREE.TorusGeometry(r, r * 0.32, 3, 6).rotateY(0.7).translate(r * 0.7, h + r * 0.55, 0), charm: 0 })
  parts.push({ g: new THREE.TorusGeometry(r, r * 0.32, 3, 6).rotateY(-0.7).translate(-r * 0.7, h + r * 0.55, 0), charm: 0 })
  // the charm hangs over the front face from the bow
  const fx = Math.min(w, d) * 0.18
  const fz = (shape === 3 ? w / 2 : d / 2) + 0.012
  parts.push({ g: new THREE.CylinderGeometry(0.004, 0.004, h * 0.32, 3).translate(fx, h * 0.86, fz), charm: 1 })
  parts.push({ g: new THREE.OctahedronGeometry(0.045, 0).scale(1.7, 0.8, 0.35).translate(fx, h * 0.66, fz + 0.01), charm: 1 })
  parts.push({ g: new THREE.ConeGeometry(0.028, 0.04, 3).rotateZ(Math.PI / 2).scale(1, 1, 0.35).translate(fx + 0.085, h * 0.66, fz + 0.01), charm: 1 })
  const pos: number[] = []
  const nor: number[] = []
  const charm: number[] = []
  for (const { g, charm: c } of parts) {
    const n = g.index ? g.toNonIndexed() : g
    n.computeVertexNormals()
    const p = n.attributes.position as THREE.BufferAttribute
    const q = n.attributes.normal as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i))
      nor.push(q.getX(i), q.getY(i), q.getZ(i))
      charm.push(c)
    }
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  out.setAttribute('aCharm', new THREE.Float32BufferAttribute(charm, 1))
  return out
}

const lin = (hex: string) => new THREE.Color(hex)

let paperMat: THREE.MeshStandardMaterial | null = null
/** One paper material for every shape (the program is shared). */
export function pilePaperMaterial(): THREE.MeshStandardMaterial {
  if (paperMat) return paperMat
  const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 })
  const papers = PAPERS.map((p) => lin(p.hex))
  const inks = PAPERS.map((p) => lin(p.ink))
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPaper = { value: papers }
    sh.uniforms.uInk = { value: inks }
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aWrap;
varying float vWrap;
varying vec3 vLp;
varying vec3 vLn;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vWrap = aWrap;
float lakeS = length(instanceMatrix[0].xyz);
vLp = position * lakeS;
vLn = normal;`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uPaper[12];
uniform vec3 uInk[12];
varying float vWrap;
varying vec3 vLp;
varying vec3 vLn;
float lakeHash(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
bool lakeInked(int pat, vec2 q) {
  if (pat == 0) return fract((q.x + q.y) / 0.12) < 0.42;
  if (pat == 1) { vec2 c = fract(q / 0.15) - 0.5; return dot(c, c) < 0.07; }
  if (pat == 2) return fract(q.x / 0.14) < 0.22 || fract(q.y / 0.14) < 0.22;
  float z = abs(mod(q.x / 0.1, 2.0) - 1.0) * 0.06;
  return fract((q.y - z) / 0.11) < 0.35;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float lakeGold = step(47.5, vWrap);
int lakeW = int(clamp(floor(vWrap + 0.5), 0.0, 47.0));
int lakeP = lakeW / 4;
vec3 an = abs(vLn);
vec2 lakeQ = an.y >= an.x && an.y >= an.z ? vLp.xz : (an.x >= an.z ? vLp.zy : vLp.xy);
vec3 lakeC = lakeInked(lakeW - lakeP * 4, lakeQ) ? uInk[lakeP] : uPaper[lakeP];
// the frost: a pale veil over the paper, with a sparkle here and there
float lakeSpark = step(0.985, lakeHash(vLp * 55.0));
lakeC = mix(lakeC, vec3(0.93, 0.97, 1.0), 0.05 + 0.13 * max(0.0, vLn.y)) + lakeSpark * 0.3;
lakeC = min(lakeC, vec3(0.75));
diffuseColor.rgb = mix(lakeC, vec3(0.913, 0.725, 0.286), lakeGold);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.32, lakeGold);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
metalnessFactor = mix(metalnessFactor, 0.55, lakeGold);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += lakeGold * vec3(1.0, 0.81, 0.42) * 0.18;`,
      )
  }
  m.customProgramCacheKey = () => 'lake-paper-1'
  paperMat = m
  return m
}

let ribbonMat: THREE.MeshStandardMaterial | null = null
/** The ribbon: the instance colour (the catcher's coat), lifted a little; the charm in gold. */
export function pileRibbonMaterial(): THREE.MeshStandardMaterial {
  if (ribbonMat) return ribbonMat
  const m = new THREE.MeshStandardMaterial({ roughness: 0.35, emissive: '#ffffff', emissiveIntensity: 0.06 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aCharm;\nvarying float vCharm;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvCharm = aCharm;`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vCharm;`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.66, 0.25), vCharm);`)
  }
  m.customProgramCacheKey = () => 'lake-ribbon-1'
  ribbonMat = m
  return m
}

export const pileGeometries = (): { paper: THREE.BufferGeometry; ribbon: THREE.BufferGeometry }[] => SHAPE_DIMS.map((_, i) => ({ paper: paperGeometry(i), ribbon: ribbonGeometry(i) }))
