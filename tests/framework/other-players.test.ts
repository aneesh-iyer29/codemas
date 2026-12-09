/**
 * Seeing other players is switched by one setting, SHOW_OTHER_PLAYERS in src/lib/config.ts. These checks keep it the
 * only way in: only Players.tsx joins the world, its Multiplayer mounts only behind the setting, and demo players
 * need the setting too. They pin where the switch sits, not which way it is set. Scans every source file under src/.
 * The last check ties the privacy policy to the setting: it describes live sharing exactly while the setting is on.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SHOW_OTHER_PLAYERS } from '../../src/lib/config.ts'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

function* sources(dir: string): Generator<string> {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* sources(p)
    else if (/\.(ts|tsx)$/.test(name)) yield p
  }
}

/** Every code line under src/ that matches `re` (comment lines skipped), as `path:line: text`. */
function lines(re: RegExp): string[] {
  const out: string[] = []
  for (const file of sources(join(ROOT, 'src'))) {
    const all = readFileSync(file, 'utf8').split('\n')
    for (let i = 0; i < all.length; i++) {
      const t = all[i].trim()
      if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue
      if (re.test(t)) out.push(`${relative(ROOT, file)}:${i + 1}: ${t}`)
    }
  }
  return out
}

test('only Players.tsx joins the world', () => {
  // calls only: the two backend implementations and the type are written `joinWorld(` with no dot before them
  const calls = lines(/\.joinWorld\(/)
  assert.ok(calls.length > 0, 'nothing calls joinWorld, so this check is out of date')
  assert.deepEqual(
    calls.filter((c) => !c.startsWith(join('src', 'world', 'Players.tsx') + ':')),
    [],
  )
})

test('Multiplayer mounts only behind SHOW_OTHER_PLAYERS', () => {
  const mounts = lines(/<Multiplayer\b/)
  assert.ok(mounts.length > 0, 'nothing mounts Multiplayer, so this check is out of date')
  assert.deepEqual(
    mounts.filter((m) => !/\bSHOW_OTHER_PLAYERS &&/.test(m)),
    [],
  )
})

test('demo players need SHOW_OTHER_PLAYERS too', () => {
  const src = readFileSync(join(ROOT, 'src', 'activity', 'presence.ts'), 'utf8')
  const start = src.indexOf('export function injectRemote(')
  assert.ok(start >= 0, 'injectRemote is gone, so this check is out of date')
  const body = src.slice(start, src.indexOf('\n}', start))
  assert.match(body, /if \(!SHOW_OTHER_PLAYERS \|\| !demoPlayers\(\)\) return/)
})

test('the privacy policy describes live sharing exactly while other players are on', () => {
  const policy = readFileSync(join(ROOT, 'public', 'privacy.html'), 'utf8')
  assert.equal(
    /<h3>Other signed-in players<\/h3>/.test(policy),
    SHOW_OTHER_PLAYERS,
    SHOW_OTHER_PLAYERS
      ? 'other players are on: put back the privacy policy\'s "Other signed-in players" section'
      : 'other players are off, but the privacy policy still describes live sharing',
  )
})
