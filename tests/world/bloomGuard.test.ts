/**
 * The bloom guard (src/world/bloomGuard.ts) patches postprocessing's luminance shader by its text. If a postprocessing
 * update changes that line, the patch quietly stops applying and one NaN pixel greys out the whole frame again (the
 * map's flash): this fails first.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BloomEffect } from 'postprocessing'
import { guardBloomInput } from '../../src/world/bloomGuard'

test('guardBloomInput patches the bloom luminance shader, and only once', () => {
  const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.9, luminanceSmoothing: 0.25 })
  guardBloomInput(bloom)
  const patched = bloom.luminanceMaterial.fragmentShader
  assert.match(patched, /vec4 texel=texture2D\(inputBuffer,vUv\);if\(any\(equal\(floatBitsToUint\(texel\)/)
  guardBloomInput(bloom)
  assert.equal(bloom.luminanceMaterial.fragmentShader, patched)
  guardBloomInput(null)
})
