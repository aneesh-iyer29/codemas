/**
 * Feature code runs its per-frame work through `useFeatureFrame` (src/activity/hooks.ts), never R3F's `useFrame`. R3F
 * runs every frame callback in one loop with no try/catch, so one plain `useFrame` that throws cuts every frame short
 * and freezes the game; `useFeatureFrame` stops the callback and hands the error to the feature's boundary instead.
 * Scans every source file under src/features/.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

function* sources(dir: string): Generator<string> {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* sources(p)
    else if (/\.(ts|tsx)$/.test(name)) yield p
  }
}

test('no feature calls useFrame (use useFeatureFrame)', () => {
  const hits: string[] = []
  for (const file of sources(join(ROOT, 'src', 'features'))) {
    const all = readFileSync(file, 'utf8').split('\n')
    for (let i = 0; i < all.length; i++) {
      const t = all[i].trim()
      if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue
      if (/\buseFrame\b/.test(t)) hits.push(`${relative(ROOT, file)}:${i + 1}: ${t}`)
    }
  }
  assert.deepEqual(hits, [])
})
