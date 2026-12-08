/**
 * Materials for Sugarplum Hollow. In this sector the snow is frosting: upward faces gather a pink-white icing
 * instead of the world's blue-white snow. Created once and shared by the sector and the bakery POI.
 *  - frost():   matte bakery things (gingerbread, cookies, wafers, cupcake wrappers), heavy icing on top
 *  - candy():   glossy hard candy (canes, lollipops, gumdrops, mints) with a light sugar dusting and glints
 *  - choco():   glossy frozen chocolate (river, pond, falls basin), no icing
 *  - crystal(): rock-candy crystals, glassy pastel with a soft inner glow
 *  - pour():    the chocolate falls: unlit-ish glossy brown with streaks that flow down (animated by uTime)
 *  - puff():    soft transparent puffs (chimney smoke, oven smoke)
 */
import * as THREE from 'three'

type Shader = Parameters<NonNullable<THREE.Material['onBeforeCompile']>>[0]

const ICING = 'vec3(1.0, 0.93, 0.95)'

/**
 * Accent colours: a vertex coloured pure magenta-ish (g = 0, b > 0) takes the instance colour (scaled by b);
 * every other vertex keeps its own colour. So one cane geometry comes in red, green or pink stripes while its
 * white stays white. Only instanced meshes with per-instance colours use it.
 */
const ACCENT_VERTEX = `
#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
  vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR
  vColor.rgb = color;
#endif
#ifdef USE_INSTANCING_COLOR
  #ifdef USE_COLOR
    float bkM = step(color.g, 0.002) * step(0.002, color.b);
    vColor.rgb = mix(vColor.rgb, instanceColor.rgb * color.b, bkM);
  #else
    vColor.rgb *= instanceColor.rgb;
  #endif
#endif
`

function addIcing(m: THREE.MeshStandardMaterial, threshold: number, amount: number, sparkle: number, selfLit = 0) {
  m.onBeforeCompile = (shader: Shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBkWorld;')
      .replace('#include <color_vertex>', ACCENT_VERTEX)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vec4 bkW = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        bkW = instanceMatrix * bkW;
      #endif
      vBkWorld = (modelMatrix * bkW).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBkWorld;\nfloat bkH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 bkN = inverseTransformDirection(normal, viewMatrix);
        float bkIce = smoothstep(${threshold.toFixed(2)}, ${(threshold + 0.16).toFixed(2)}, bkN.y) * ${amount.toFixed(2)};
        vec3 bkBase = diffuseColor.rgb;
        diffuseColor.rgb = mix(diffuseColor.rgb, ${ICING}, bkIce);`,
      )
    let emit = ''
    if (selfLit > 0) emit += `totalEmissiveRadiance += bkBase * ${selfLit.toFixed(2)};\n`
    if (sparkle > 0)
      emit += `
        vec3 bkCell = floor(vBkWorld * 9.0);
        float bkSp = step(0.985, bkH(bkCell));
        vec3 bkView = normalize(cameraPosition - vBkWorld);
        float bkGl = pow(max(0.0, sin(dot(bkView, vec3(bkH(bkCell + 1.0), bkH(bkCell + 2.0), bkH(bkCell + 3.0)) * 30.0))), 18.0);
        float bkFade = 1.0 - smoothstep(8.0, 40.0, length(cameraPosition - vBkWorld));
        totalEmissiveRadiance += vec3(1.0, 0.95, 0.97) * bkSp * bkGl * bkFade * ${sparkle.toFixed(2)};`
    if (emit) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emit}`)
  }
  m.customProgramCacheKey = () => `bk-icing-${threshold}-${amount}-${sparkle}-${selfLit}`
}

let _frost: THREE.MeshStandardMaterial | null = null
let _candy: THREE.MeshStandardMaterial | null = null
let _choco: THREE.MeshStandardMaterial | null = null
let _crystal: THREE.MeshStandardMaterial | null = null
let _pour: THREE.MeshStandardMaterial | null = null
let _puff: THREE.MeshStandardMaterial | null = null
let _plain: THREE.MeshStandardMaterial | null = null

/** Matte baked goods: thick pink-white icing on every upward face. */
export function frost() {
  if (!_frost) {
    _frost = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })
    addIcing(_frost, 0.6, 1, 0)
  }
  return _frost
}
/** Glossy hard candy: sugar dusting only on near-flat tops, little glints up close. */
export function candy() {
  if (!_candy) {
    _candy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.04 })
    addIcing(_candy, 0.82, 0.7, 2.2)
  }
  return _candy
}
/** Plain lit vertex colours with no icing (interiors, critters, faces that must keep their colour). */
export function plain() {
  if (!_plain) {
    _plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })
    addIcing(_plain, 2, 0, 0)
  }
  return _plain
}
/** Frozen chocolate: dark, glossy, no icing. */
export function choco() {
  if (!_choco) {
    _choco = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.18 })
    addIcing(_choco, 2, 0, 1.2)
  }
  return _choco
}
/** Rock-candy crystals: glassy pastel, self-lit in their own colour so they glow softly at golden hour. */
export function crystal() {
  if (!_crystal) {
    _crystal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14, metalness: 0.08 })
    addIcing(_crystal, 0.92, 0.45, 3, 0.42)
  }
  return _crystal
}
/** Flowing chocolate (falls, the stream above them): streaks slide down/along v at uTime. */
export const pourTime = { value: 0 }
function makePour(roughness: number, metalness: number, key: string) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness, metalness, side: THREE.DoubleSide })
  m.onBeforeCompile = (shader: Shader) => {
    shader.uniforms.uTime = pourTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBkUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvBkUv = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec2 vBkUv;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
          float bkS = sin(vBkUv.x * 38.0 + sin(vBkUv.x * 7.0) * 2.0) * 0.5 + 0.5;
          float bkF = sin((vBkUv.y * 9.0 - uTime * 1.6) + vBkUv.x * 13.0) * 0.5 + 0.5;
          float bkStreak = smoothstep(0.55, 0.95, bkS * bkF);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.9 + vec3(0.05, 0.03, 0.02), bkStreak * 0.55);`,
      )
  }
  m.customProgramCacheKey = () => key
  return m
}
let _pourMatte: THREE.MeshStandardMaterial | null = null
export function pour() {
  return (_pour ??= makePour(0.18, 0.2, 'bk-pour'))
}
/** The same flowing chocolate, matte (the plunge pool: no tan specular sheen from low sun angles). */
export function pourMatte() {
  return (_pourMatte ??= makePour(0.62, 0, 'bk-pour-matte'))
}
/** Soft smoke puffs (transparent; keep the count small). */
export function puff() {
  if (!_puff) {
    const m = new THREE.MeshStandardMaterial({ color: '#fbf3f6', emissive: '#e6dade', emissiveIntensity: 0.5, roughness: 1, transparent: true, opacity: 0.62, depthWrite: false })
    // soft edges: fade toward the silhouette, so a puff reads as smoke rather than a glassy ball
    m.onBeforeCompile = (sh: Shader) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
  gl_FragColor.a *= pow(clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 1.5);`,
      )
    }
    _puff = m
  }
  return _puff
}
