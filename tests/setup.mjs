/**
 * The test loader and runner (FEATURES.md §2.16).
 *
 * Run as a script, it is the runner. `npm test` (`node tests/setup.mjs`) runs every `*.test.ts` under `tests/`, and
 * `npm test -- tests/<key>/` runs only that folder's (a folder argument becomes the `*.test.ts` files at any depth
 * under it; files and quoted globs pass as they are; give flags in `--flag=value` form, for example
 * `npm test -- --test-name-pattern=lift tests/ski/`).
 * It runs `node --test --import tests/setup.mjs <globs>` and exits with its status.
 *
 * Imported with `--import`, it is the loader (also for simulations: `node --import ./tests/setup.mjs scripts/x.mjs`):
 * - Specifiers resolve the way Vite resolves them: an extensionless or folder specifier that Node can't find tries
 *   `<specifier>.ts`, `.tsx`, then `<specifier>/index.ts`, `/index.tsx`.
 * - Every module under `src/` gets `import.meta.env ??= {};` in front of its first line (no line added), so
 *   `import.meta.env.DEV` reads `undefined` (a production-like build with no `VITE_` variables) instead of throwing.
 * - `.tsx` under `src/` is compiled with rolldown's transform (Vite's own; JSX to `react/jsx-runtime`), so
 *   `src/activity/index.ts`, the feature API, loads here with all its exports. Node strips the types of `.ts` itself
 *   (erasable syntax only, which tsconfig.app.json enforces).
 * - `localStorage` and `sessionStorage` are in-memory, one pair per test file. Node 25 defines `localStorage` but
 *   leaves it unusable without `--localstorage-file`, and src/lib/store.ts reads it at load.
 *
 * Importing a module is not rendering it: there is no DOM and no WebGL, so test logic, not components.
 */
import { createRequire, registerHooks } from 'node:module'
import { readFileSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// ---- the runner ----------------------------------------------------------------------------------------------------
if (import.meta.main) {
  const flags = []
  const targets = []
  for (const a of process.argv.slice(2)) {
    if (a.startsWith('-')) flags.push(a)
    else if (isDir(a)) targets.push(`${a.replace(/[\\/]+$/, '')}/**/*.test.ts`)
    else targets.push(a)
  }
  if (!targets.length) targets.push('tests/**/*.test.ts')
  const r = spawnSync(process.execPath, ['--test', '--import', fileURLToPath(import.meta.url), ...flags, ...targets], { stdio: 'inherit' })
  process.exit(r.status ?? 1)
}
function isDir(p) {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

// ---- the loader ----------------------------------------------------------------------------------------------------

const SRC = new URL('../src/', import.meta.url).href
const ENV = 'import.meta.env ??= {};'
const require = createRequire(import.meta.url)
/** rolldown's transform, loaded on the first `.tsx` (it comes with Vite). */
let rolldown = null

/** A Web Storage stand-in backed by a Map. */
function memoryStorage() {
  const m = new Map()
  return {
    get length() {
      return m.size
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
    setItem: (k, v) => void m.set(String(k), String(v)),
    removeItem: (k) => void m.delete(String(k)),
    clear: () => m.clear(),
  }
}
for (const name of ['localStorage', 'sessionStorage']) {
  Object.defineProperty(globalThis, name, { value: memoryStorage(), configurable: true, writable: true, enumerable: true })
}

function isFile(url) {
  try {
    return statSync(fileURLToPath(url)).isFile()
  } catch {
    return false
  }
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context)
    } catch (err) {
      const local = /^(\.{1,2}\/|\/|file:)/.test(specifier)
      if (!local || !context.parentURL) throw err
      const base = new URL(specifier, context.parentURL).href.replace(/\/$/, '')
      for (const tail of ['.ts', '.tsx', '/index.ts', '/index.tsx']) {
        const url = base + tail
        if (isFile(new URL(url))) return nextResolve(url, context)
      }
      throw err
    }
  },
  load(url, context, nextLoad) {
    if (url.startsWith(SRC) && /\.tsx$/.test(new URL(url).pathname)) {
      // Node won't load .tsx: strip the types and compile the JSX the way Vite does
      rolldown ??= require('rolldown/experimental')
      const path = fileURLToPath(url)
      const r = rolldown.transformSync(path, readFileSync(path, 'utf8'), { lang: 'tsx', jsx: { runtime: 'automatic' } })
      if (r.errors?.length) throw new Error(`${path}: ${r.errors.map((e) => e.message ?? String(e)).join('; ')}`)
      return { format: 'module', source: ENV + r.code, shortCircuit: true }
    }
    const out = nextLoad(url, context)
    if (!url.startsWith(SRC) || out.source == null) return out
    if (out.format !== 'module' && out.format !== 'module-typescript') return out
    const text = typeof out.source === 'string' ? out.source : new TextDecoder().decode(out.source)
    return { ...out, source: ENV + text }
  },
})
