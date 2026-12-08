/**
 * Materials for the Frost Kingdom (created once, shared by the sector and the castle POI):
 *  - ice:       glassy vertex-coloured ice that lights itself a little from its own colour, with a cool fresnel
 *               rim (so backlit faces still read as translucent) and frost on its upward faces
 *  - shell:     the same, see-through, for the giant crystals whose glowing cores show inside
 *  - sheetIce:  satin ground ice (lanes, floors, crevasse beds) drawn over the terrain
 *  - palace:    the castle's faceted aqua ice with violet shade, frosted rims and glowing frost tracery
 *  - sheetSnow: matte trodden-snow ribbons (footpaths) drawn over the terrain
 *  - flame:     flickering blue fire (unlit HDR; the flicker is a vertex wobble driven by TIME)
 *  - pulse:     unlit HDR glow that breathes slowly (crystal cores, gems)
 *  - aurora:    additive curtains of light for the sky above the ridge
 * TIME is advanced by the sector's single animation loop (and the castle's), never per material.
 */
import * as THREE from 'three'

export const TIME = { value: 0 }

type IceOpts = { self?: number; rim?: number; frost?: number; rough?: number; transparent?: boolean; opacity?: number }
const cache = new Map<string, THREE.Material>()

function iceInject(self: number, rim: number, frost: number) {
  return (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      vec3 iceW = inverseTransformDirection(normal, viewMatrix);
      float iceFrost = smoothstep(0.6, 0.86, iceW.y) * ${frost.toFixed(3)};
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.96, 1.0), iceFrost);
      float iceFr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.6);
      totalEmissiveRadiance += diffuseColor.rgb * ${self.toFixed(3)} * (1.0 - iceFrost * 0.6) + vec3(0.55, 0.82, 1.0) * iceFr * ${rim.toFixed(3)};`,
    )
  }
}

/** Glassy ice (vertex colours). */
export function iceMat(o: IceOpts = {}) {
  const key = JSON.stringify(o)
  let m = cache.get(key)
  if (!m) {
    const self = o.self ?? 0.3, rim = o.rim ?? 0.55, frost = o.frost ?? 0.42
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: o.rough ?? 0.2,
      metalness: 0.06,
      envMapIntensity: 1.25,
      transparent: o.transparent ?? false,
      opacity: o.opacity ?? 1,
    })
    mat.onBeforeCompile = iceInject(self, rim, frost)
    mat.customProgramCacheKey = () => `castle-ice-${self}-${rim}-${frost}`
    m = mat
    cache.set(key, m)
  }
  return m
}

/** See-through ice for the giant crystals (their glowing cores show inside). */
export const shellMat = () => iceMat({ self: 0.42, rim: 0.9, frost: 0.4, rough: 0.12, transparent: true, opacity: 0.85 })
/** A thinner see-through ice for things frozen inside a block (the sword, the chest): what's inside shows. */
export const clearMat = () => iceMat({ self: 0.3, rim: 1.0, frost: 0.2, rough: 0.1, transparent: true, opacity: 0.5 })

let _sheetIce: THREE.Material | null = null
/** Ice laid over the ground (vertex colours): satin, not a mirror, so it keeps its blue under the bright sky. */
export function sheetIceMat() {
  if (!_sheetIce) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float shFr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * 0.08 + vec3(0.42, 0.74, 1.0) * shFr * 0.1;`,
      ).replace(
        '#include <aomap_fragment>',
        // the low sun's glare off flat ice at a grazing angle burns the lane to white: keep a sheen, lose the glare
        `reflectedLight.directSpecular *= 0.2;
        #include <aomap_fragment>`,
      )
    }
    mat.customProgramCacheKey = () => 'castle-sheet-ice-4'
    _sheetIce = mat
  }
  return _sheetIce
}

let _palace: THREE.Material | null = null
/**
 * The ice palace's faceted walls (vertex colours): frost on the upward faces, a violet cast on the faces turned
 * from the sun, frosted rims, and glowing frost tracery (a warped crystal lattice in blooms) etched into the ice.
 */
export function palaceMat() {
  if (!_palace) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.04, envMapIntensity: 0.9 })
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPalW;').replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 palW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          palW = instanceMatrix * palW;
        #endif
        vPalW = (modelMatrix * palW).xyz;`,
      )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vPalW;
          float palHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float palNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(palHash(i), palHash(i + vec2(1.0, 0.0)), u.x), mix(palHash(i + vec2(0.0, 1.0)), palHash(i + vec2(1.0, 1.0)), u.x), u.y);
          }
          float palLines(vec2 p) {
            p += 0.24 * vec2(sin(p.y * 2.1 + sin(p.x * 0.7)), sin(p.x * 1.7 + 0.5));
            float d1 = abs(fract(p.x) - 0.5);
            float d2 = abs(fract(dot(p, vec2(0.5, 0.866))) - 0.5);
            float d3 = abs(fract(dot(p, vec2(-0.5, 0.866))) - 0.5);
            float d = min(d1, min(d2, d3));
            float w = fwidth(d) * 1.4;
            return 1.0 - smoothstep(0.03, 0.05 + w, d);
          }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          vec3 palN = inverseTransformDirection(normal, viewMatrix);
          float palFrost = smoothstep(0.62, 0.9, palN.y) * 0.5;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 1.0), palFrost);
          float palSun = dot(palN, vec3(-0.62, 0.16, -0.77));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.76, 1.06), smoothstep(0.2, -0.6, palSun) * 0.7);
          vec3 palA = abs(palN);
          vec2 palUv = palA.y > max(palA.x, palA.z) ? vPalW.xz : (palA.x > palA.z ? vPalW.zy : vPalW.xy);
          float palBloom = smoothstep(0.42, 0.78, palNoise(palUv * 0.11 + 3.7));
          float palT = palLines(palUv * 0.85) * palBloom * (1.0 - palFrost * 1.6);
          float palFr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.4);
          totalEmissiveRadiance += diffuseColor.rgb * 0.13 + vec3(0.62, 0.9, 1.0) * palFr * 0.42 + vec3(0.5, 0.95, 1.0) * max(palT, 0.0) * 0.75;`,
        )
    }
    mat.customProgramCacheKey = () => 'castle-palace'
    _palace = mat
  }
  return _palace
}

let _glacier: THREE.Material | null = null
/** The glacier's broad surface: satin rather than mirror, so it never blows out to white from above. */
export function glacierMat() {
  if (!_glacier) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, envMapIntensity: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float glFr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * 0.05 + vec3(0.45, 0.7, 1.0) * glFr * 0.12;`,
      )
    }
    mat.customProgramCacheKey = () => 'castle-glacier'
    _glacier = mat
  }
  return _glacier
}

let _sheetSnow: THREE.Material | null = null
/** Matte vertex-coloured snow laid over the ground (trodden footpaths). */
export const sheetSnowMat = () =>
  (_sheetSnow ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }))

const instancePos = `
  #ifdef USE_INSTANCING
    vec3 cIp = vec3(instanceMatrix[3].x, instanceMatrix[3].y, instanceMatrix[3].z);
  #else
    vec3 cIp = vec3(modelMatrix[3].x, modelMatrix[3].y, modelMatrix[3].z);
  #endif
  float cPh = dot(cIp, vec3(0.37, 0.11, 0.61));`

let _flame: THREE.Material | null = null
/** Flickering unlit fire; geometry has its base at y = 0 and is ~1 m tall. */
export function flameMat() {
  if (!_flame) {
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: true })
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = TIME
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${instancePos}
        float fk = clamp(position.y * 1.4, 0.0, 1.0);
        transformed.x += sin(uTime * 9.0 + cPh + position.y * 7.0) * 0.08 * fk;
        transformed.z += cos(uTime * 7.3 + cPh * 1.3 + position.y * 5.0) * 0.08 * fk;
        transformed.y *= 1.0 + 0.2 * sin(uTime * 12.0 + cPh * 2.1) * fk;`,
      )
    }
    mat.customProgramCacheKey = () => 'castle-flame'
    _flame = mat
  }
  return _flame
}

let _pulse: THREE.Material | null = null
/** Unlit glow that breathes slowly, each instance out of step with the next. */
export function pulseMat() {
  if (!_pulse) {
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = TIME
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying float vPulse;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${instancePos}\nvPulse = 0.78 + 0.22 * sin(uTime * 1.4 + cPh);`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vPulse;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vPulse;')
    }
    mat.customProgramCacheKey = () => 'castle-pulse'
    _pulse = mat
  }
  return _pulse
}

let _aurora: THREE.ShaderMaterial | null = null
/** Additive aurora curtains. Geometry: uv.x along the curtain, uv.y up it. */
export function auroraMat() {
  return (_aurora ??= new THREE.ShaderMaterial({
    uniforms: { uTime: TIME },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.x += sin(uv.x * 9.0 + uTime * 0.35) * 6.0 * uv.y;
        p.z += cos(uv.x * 7.0 + uTime * 0.27) * 9.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float bands = 0.55 + 0.45 * sin(vUv.x * 46.0 + uTime * 0.8 + sin(vUv.x * 13.0 - uTime * 0.4) * 2.0);
        float fadeY = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        float fadeX = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
        vec3 green = vec3(0.35, 1.0, 0.68);
        vec3 violet = vec3(0.62, 0.42, 1.0);
        vec3 c = mix(green, violet, smoothstep(0.25, 0.85, vUv.y));
        float a = fadeY * fadeX * bands * 0.42;
        gl_FragColor = vec4(c * a, a);
      }`,
  }))
}
