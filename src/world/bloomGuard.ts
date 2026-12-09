import type { BloomEffect } from 'postprocessing'

/** The first line of the bloom luminance pass's main() (postprocessing's LuminanceMaterial): its one read of the scene. */
const READ = 'vec4 texel=texture2D(inputBuffer,vUv);'
/** Any channel NaN or ±Inf (all exponent bits set), as a bit test: ANGLE compiles to Metal with fast maths, where
 *  isnan() and x != x can be folded to false. */
const GUARD = 'if(any(equal(floatBitsToUint(texel)&0x7f800000u,uvec4(0x7f800000u))))texel=vec4(0.0);'

/**
 * Keeps one bad pixel from turning the whole frame light grey. Seen from far off (the map's 1350 m), a triangle
 * smaller than a pixel now and then shades to NaN: the mill's faded furrows did, and so can any zero-area triangle
 * with a zero normal (the bakery plaza has 16, and ten other meshes have some) when rounding lets it cover a sample.
 * The bloom's mip blur spreads that one pixel over the screen, and the grade's min() reads the NaN as 1.0, which ACES
 * maps to (226, 226, 226) for a frame. Here the luminance pass, the bloom's first read of the scene, drops a NaN or
 * infinite texel instead, so a bad pixel stays one pixel. The cost is a bit test per texel at the bloom's half
 * resolution.
 * Pass it as `<Bloom ref={guardBloomInput} />`; it patches each BloomEffect once.
 */
export function guardBloomInput(bloom: BloomEffect | null) {
  const m = bloom?.luminanceMaterial
  if (!m || m.fragmentShader.includes(GUARD)) return
  if (!m.fragmentShader.includes(READ)) {
    if (import.meta.env.DEV) console.warn('guardBloomInput: the bloom luminance shader has changed, so one NaN pixel can grey out the frame again')
    return
  }
  m.fragmentShader = m.fragmentShader.replace(READ, READ + GUARD)
  m.needsUpdate = true
}
