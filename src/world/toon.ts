import * as THREE from 'three'

/**
 * Painterly cel shading for every lit material in the scene, by patching three.js's standard lighting once at
 * startup (import this before anything renders). Patching the shared shader code, rather than swapping
 * materials, keeps every material ref and animation working.
 *
 *  - Light falls off in two soft bands instead of a smooth gradient.
 *  - Shadowed sides take the cool hemisphere colour (blue-violet), never grey.
 *  - A soft warm rim outlines upright shapes (trees, people, rocks) against the sky.
 *  - Specular highlights are tamed to small soft glints.
 */
const RAMP = /* glsl */ `
float toonRamp( float x ) {
  // a wide lit band, a soft step into a half-lit band, then the shadow side
  return smoothstep( -0.04, 0.10, x ) * 0.62 + smoothstep( 0.30, 0.48, x ) * 0.38;
}
`

const RIM = /* glsl */ `
  {
    // rim light on upright surfaces, strongest at the silhouette
    vec3 toonView = normalize( vViewPosition );
    float rimF = 1.0 - saturate( dot( normal, toonView ) );
    rimF = smoothstep( 0.55, 0.85, rimF );
    vec3 worldN = inverseTransformDirection( normal, viewMatrix );
    rimF *= 1.0 - smoothstep( 0.55, 0.9, worldN.y );
    reflectedLight.indirectDiffuse += vec3( 1.0, 0.86, 0.72 ) * rimF * 0.42 * material.diffuseColor;
  }
`

const chunk = THREE.ShaderChunk as unknown as Record<string, string>

if (!chunk.lights_physical_pars_fragment.includes('toonRamp(')) {
  chunk.lights_physical_pars_fragment = chunk.lights_physical_pars_fragment
    .replace('void RE_Direct_Physical(', RAMP + '\nvoid RE_Direct_Physical(')
    // the built bundle and the source differ in blank lines, so match the line itself
    .replace(
      /float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);(\s*vec3 irradiance = dotNL \* directLight\.color;)/,
      'float dotNL = toonRamp( dot( geometryNormal, directLight.direction ) );$1',
    )
    .replace(
      'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;',
      'reflectedLight.directSpecular += irradiance * min( specularBRDF, vec3( 1.5 ) ) * 0.6 * material.multiScatteringCompensation;',
    )
  chunk.lights_fragment_end = chunk.lights_fragment_end + RIM

  // Fail loudly in development if a three.js upgrade changes the code these patches look for.
  if (import.meta.env.DEV) {
    if (!chunk.lights_physical_pars_fragment.includes('toonRamp( dot(')) console.warn('[toon] direct lighting patch did not apply')
    if (!chunk.lights_physical_pars_fragment.includes('min( specularBRDF')) console.warn('[toon] specular patch did not apply')
  }
}
