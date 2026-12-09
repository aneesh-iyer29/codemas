#!/usr/bin/env node
/**
 * Headless screenshots and stats of one part of the world, for reviewing a build without a browser window.
 *
 *   node scripts/shoot.mjs --part 7                       sector 7 + its POI: default views, saved as JPEGs
 *   node scripts/shoot.mjs --part 7 --views poi,left      only these views (see VIEWS in src/world/dev.ts)
 *   node scripts/shoot.mjs --part 7 --cam "200,-5,3>260,0,2"   your own camera: r,offDeg,height > r,offDeg,height
 *                                                         [,fov[,fog]] in that sector (repeatable)
 *   node scripts/shoot.mjs --part 7 --census --terrain --calls --views none   numbers only, no pictures
 *   node scripts/shoot.mjs --part center | frontier       the clearing, or the hills and backdrop
 *
 * --spots puts a magenta gift-sized marker on each of the POI's hiding spots and photographs it from 6 m.
 * Other flags: --with 6,8 (also render these parts), --out <dir>, --size 1280x720, --hour <h> (for --cam on
 * center/frontier), --base http://localhost:5199, --timeout 180 (s), --keep (leave the browser running),
 * --query "k=v&k2=v2" (extra URL parameters, e.g. lod=2 to draw every tree at one level of detail; play=1 signs in a
 * local player and puts it on the ground, hud=1 adds the HUD, fps=30 steps the game at exactly 30 frames a second).
 *
 *   --js "<expr>"     run this in the page once the world is ready (awaited; `useGame` is in scope, and the dev API is
 *                     `__codemas`); whatever it returns is printed. Views and numbers come after it.
 *   --wait <ms>       wait this long after the world is ready (and after --js) before the views
 *   --cam live        photograph the game's own camera as it is (the player's eyes with play=1), not a pinned one
 *   --perf <s>        frame times over s seconds from the live camera, after --js and --wait (average, 95th percentile,
 *                     worst), with renderer.info.programs before and after, and every shader warm-up so far (each
 *                     feature latch: programs before and after)
 *
 * After the world is ready it waits for every mounted feature to finish its shader warm-up
 * (`__codemas.featuresReady()`) and prints what mounted, before --js. The census reports each mounted feature-<key>
 * and activity-<id> group as its own part.
 * It first prints the dev server's root folder and git HEAD (`__codemas.build()`). If the page reloads during a
 * capture (Vite reloading after someone saved a file), it says `reloaded mid-capture` and starts over once.
 *
 * Needs the dev server (`npm run dev -- --port 5199`) and Google Chrome. At most 2 browsers run at once
 * across every caller on this machine (CODEMAS_SHOOT_SLOTS); others wait their turn. Each one renders the whole
 * world, so more than that runs a 16 GB machine into swap.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const argv = process.argv.slice(2)
const flag = (name) => argv.includes(`--${name}`)
const opt = (name, dflt) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : dflt
}
const opts = (name) => argv.flatMap((a, i) => (a === `--${name}` && i + 1 < argv.length ? [argv[i + 1]] : []))

const part = opt('part')
if (!part) {
  console.error('usage: node scripts/shoot.mjs --part <1..12|center|frontier> [--views a,b] [--cam spec] [--census] [--terrain] [--calls]')
  process.exit(2)
}
const isSector = /^\d+$/.test(part)
const hour = Number(opt('hour', isSector ? part : '6'))
const DEFAULT_VIEWS = isSector ? 'aerial,enter,poi,left,right,outer,drone' : part === 'center' ? 'c-high,c-ring,c-plaza,c-gate,c-drone' : 'f-orbit,f-edge,f-skyline,f-high'
const viewArg = opt('views', DEFAULT_VIEWS)
const views = viewArg === 'none' ? [] : viewArg.split(',').map((s) => s.trim()).filter(Boolean)
const cams = opts('cam')
const withParts = (opt('with', '') || '').split(',').map((s) => s.trim()).filter(Boolean)
const parts = [part, ...withParts]
const [W, H] = opt('size', '1280x720').split('x').map(Number)
const BASE = opt('base', 'http://localhost:5199')
const TIMEOUT = Number(opt('timeout', '180')) * 1000
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-')
const OUT = path.resolve(opt('out', path.join(os.tmpdir(), 'codemas-shots', `${part}-${stamp}`)))
const SLOTS = Number(process.env.CODEMAS_SHOOT_SLOTS || 2)
const LOCKDIR = process.env.CODEMAS_SHOOT_LOCKDIR || path.join(os.tmpdir(), 'codemas-shoot')
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

fs.mkdirSync(LOCKDIR, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- a machine-wide queue: SLOTS browsers at most ----------------------------------------------------------
let slotDir = null
function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
async function acquire() {
  const t0 = Date.now()
  let told = false
  for (;;) {
    for (let i = 0; i < SLOTS; i++) {
      const dir = path.join(LOCKDIR, `slot-${i}`)
      try {
        fs.mkdirSync(dir)
        fs.writeFileSync(path.join(dir, 'pid'), String(process.pid))
        return { dir, i }
      } catch {
        // taken: steal it if its owner is gone or it has been held for over 12 minutes
        try {
          const pid = Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8'))
          const age = Date.now() - fs.statSync(dir).mtimeMs
          if ((pid && !alive(pid)) || age > 12 * 60_000) fs.rmSync(dir, { recursive: true, force: true })
        } catch {
          /* raced with its owner; try again */
        }
      }
    }
    if (!told) {
      console.log(`waiting for a free browser slot (${SLOTS} in use)…`)
      told = true
    }
    if (Date.now() - t0 > 25 * 60_000) throw new Error('gave up waiting for a browser slot after 25 minutes')
    await sleep(1500)
  }
}
function release() {
  if (slotDir) fs.rmSync(slotDir, { recursive: true, force: true })
  slotDir = null
}

// ---- a tiny Chrome DevTools Protocol client --------------------------------------------------------------
async function connect(url) {
  const ws = new WebSocket(url)
  await new Promise((res, rej) => {
    ws.onopen = res
    ws.onerror = () => rej(new Error(`could not connect to ${url}`))
  })
  let id = 0
  const pending = new Map()
  const listeners = []
  ws.onmessage = (ev) => {
    const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString())
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) p.reject(new Error(msg.error.message))
      else p.resolve(msg.result)
    } else if (msg.method) for (const l of listeners) l(msg)
  }
  return {
    send: (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        const i = ++id
        pending.set(i, { resolve, reject })
        ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }))
      }),
    on: (f) => listeners.push(f),
    close: () => ws.close(),
  }
}

let chrome = null
function cleanup() {
  if (chrome && !flag('keep')) {
    try {
      chrome.kill('SIGKILL')
    } catch {
      /* already gone */
    }
  }
  release()
}
process.on('exit', cleanup)
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130))

async function main() {
  const slot = await acquire()
  slotDir = slot.dir
  const profile = path.join(LOCKDIR, `profile-${slot.i}`)
  fs.mkdirSync(profile, { recursive: true })
  fs.rmSync(path.join(profile, 'DevToolsActivePort'), { force: true })
  chrome = spawn(
    CHROME,
    [
      '--headless=new',
      `--user-data-dir=${profile}`,
      '--remote-debugging-port=0',
      `--window-size=${W},${H}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--mute-audio',
      '--hide-scrollbars',
      '--ignore-gpu-blocklist',
      '--enable-gpu',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      'about:blank',
    ],
    { stdio: 'ignore' },
  )
  let port = null
  for (let i = 0; i < 100 && !port; i++) {
    await sleep(150)
    try {
      const [p, wsPath] = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')
      if (p && wsPath) port = { p, wsPath }
    } catch {
      /* not yet */
    }
  }
  if (!port) throw new Error('Chrome did not start (no DevToolsActivePort)')
  const cdp = await connect(`ws://127.0.0.1:${port.p}${port.wsPath}`)
  const { targetInfos } = await cdp.send('Target.getTargets')
  const page = targetInfos.find((t) => t.type === 'page')
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: page.targetId, flatten: true })
  const send = (m, p) => cdp.send(m, p, sessionId)

  const errors = []
  cdp.on((msg) => {
    if (msg.sessionId !== sessionId) return
    if (msg.method === 'Runtime.consoleAPICalled' && (msg.params.type === 'error' || msg.params.type === 'warning')) {
      const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')
      if (!/THREE\.WebGLRenderer: .*extension|GPU stall|PerformanceMonitor|DevTools|React DevTools|Download the React/.test(text)) errors.push(`${msg.params.type}: ${text}`.slice(0, 900))
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails
      errors.push(`exception: ${(d.exception?.description ?? d.text ?? '').slice(0, 900)}`)
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(`log: ${msg.params.entry.text} ${msg.params.entry.url ?? ''}`.slice(0, 400))
  })
  await send('Runtime.enable')
  await send('Log.enable')
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false })

  // A reload nobody asked for (Vite reloading the page after someone saved a file) spoils the capture: notice it (a
  // main-frame navigation we did not start, or the page's context vanishing under an evaluate) and start over once.
  let navExpected = true
  let reloaded = false
  cdp.on((msg) => {
    if (msg.sessionId !== sessionId) return
    if (msg.method === 'Page.frameNavigated' && !msg.params.frame.parentId && !navExpected) reloaded = true
  })
  const GONE = /Execution context was destroyed|Cannot find context with specified id|Inspected target navigated or closed/
  const evaluate = async (expr) => {
    let r
    try {
      r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
    } catch (e) {
      if (GONE.test(e.message) && !navExpected) reloaded = true
      throw e
    }
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const checkReload = () => {
    if (reloaded) throw new Error('RELOADED')
  }

  const extra = opt('query', '').replace(/^[?&]+/, '')
  const js = opt('js', '')
  const waitMs = Number(opt('wait', '0')) || 0
  const url = `${BASE}/?shot=1&focus=${encodeURIComponent(parts.join(','))}${extra ? `&${extra}` : ''}`
  const overlayJs = `(() => { const o = document.querySelector('vite-error-overlay'); if (!o) return null; const r = o.shadowRoot; if (!r) return 'vite error overlay'; return [r.querySelector('.message')?.textContent, r.querySelector('.file')?.textContent].filter(Boolean).join('\\n  at ') })()`

  /** One whole capture: load, wait for the world, then the script, views and numbers. Returns false when it stopped early. */
  const capture = async () => {
    const t0 = Date.now()
    navExpected = true
    await send('Page.navigate', { url })
    let ready = false
    while (Date.now() - t0 < TIMEOUT) {
      await sleep(700)
      let overlay = null
      try {
        overlay = await evaluate(overlayJs)
      } catch {
        /* page still navigating */
      }
      if (overlay) {
        console.log(`COMPILE ERROR (the page did not build — usually a syntax error in a .ts/.tsx file):\n  ${overlay.slice(0, 1500)}`)
        process.exitCode = 3
        return false
      }
      try {
        ready = await evaluate(`!!window.__codemas?.ready?.(${JSON.stringify(parts)})`)
      } catch {
        ready = false
      }
      if (ready) break
    }
    if (!ready) {
      console.log(`TIMEOUT: the world did not become ready within ${TIMEOUT / 1000}s.`)
      if (errors.length) console.log(`console errors:\n  ${[...new Set(errors)].slice(0, 15).join('\n  ')}`)
      process.exitCode = 4
      return false
    }
    navExpected = false
    const build = await evaluate('(() => { const b = window.__codemas?.build?.(); return b ? JSON.stringify(b) : null })()').catch(() => null)
    console.log(`build ${build ?? '(no __codemas.build in this page)'}`)
    await evaluate('window.__codemas.frames(40)')
    await sleep(1500) // fonts and textures
    checkReload()
    const gpu = await evaluate(`(() => { const gl = window.__codemas.gl.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown' })()`)
    console.log(`ready in ${((Date.now() - t0) / 1000).toFixed(1)}s (${url}, gpu: ${gpu})`)
    // every mounted feature World and latched group warmed and drawn, so nothing below races a feature's load
    const fr = await evaluate('window.__codemas.featuresReady ? window.__codemas.featuresReady(30000) : null').catch(() => null)
    checkReload()
    if (fr) {
      const list = (a) => (a.length ? a.join(', ') : 'none')
      console.log(
        `features ready in ${fr.ms} ms${fr.ok ? '' : ' (TIMED OUT)'}: mounted ${list(fr.mounted)}${fr.pending.length ? `; pending ${list(fr.pending)}` : ''}${fr.failed.length ? `; failed ${list(fr.failed)}` : ''}`,
      )
    }

    if (js) {
      try {
        const value = await evaluate(`(async () => { const useGame = window.__codemas?.useGame; return await (${js}) })()`)
        checkReload()
        if (value !== null && value !== undefined) console.log(`\nJS RESULT\n${typeof value === 'string' ? value : JSON.stringify(value, null, 2)}`)
        else console.log('\nJS RESULT (none)')
      } catch (e) {
        if (reloaded) throw new Error('RELOADED')
        console.log(`\nJS FAILED: ${e.message.split('\n').slice(0, 6).join('\n  ')}`)
        process.exitCode = 1
      }
    }
    if (waitMs > 0) {
      await sleep(waitMs)
      checkReload()
    }
    const perfSecs = Number(opt('perf', '0')) || 0
    if (perfSecs > 0) {
      const r = await evaluate(`window.__codemas.perfSample(${perfSecs})`)
      checkReload()
      console.log(
        `\nPERF ${perfSecs} s: avg ${r.avg} ms, p95 ${r.p95} ms, max ${r.max} ms, ${r.frames} frames; renderer.info.programs ${r.programsBefore} → ${r.programsAfter}`,
      )
      const latches = (await evaluate('window.__codemas.latchLog ? window.__codemas.latchLog() : []')) ?? []
      if (latches.length) {
        console.log('  shader warm-ups (programs before → after, ms):')
        for (const l of latches) console.log(`    ${l.name.padEnd(28)} ${l.programsBefore} → ${l.programsAfter}  ${l.ms} ms  (at ${(l.at / 1000).toFixed(1)} s)`)
      } else console.log('  shader warm-ups: none (no feature latched)')
    }

    const shots = []
    const all = [
      ...views.map((v) => ({ label: v, spec: JSON.stringify(v) })),
      ...cams.map((c, i) => ({ label: c === 'live' ? `live${cams.length > 1 ? i + 1 : ''}` : `cam${i + 1}`, spec: c === 'live' ? null : camSpec(c) })),
    ]
    if (all.length) fs.mkdirSync(OUT, { recursive: true })
    for (const v of all) {
      try {
        let cam = null
        if (v.spec === null) await evaluate('window.__codemas.land()')
        else cam = await evaluate(`window.__codemas.view(${hour}, ${v.spec})`)
        await evaluate('window.__codemas.frames(14)')
        checkReload()
        if (v.spec === null) {
          cam = await evaluate(`(() => { const c = window.__codemas.camera; if (!c) return null; const d = c.getWorldDirection(new c.position.constructor()); return { pos: c.position.toArray(), look: c.position.clone().addScaledVector(d, 10).toArray() } })()`)
        }
        const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 })
        checkReload()
        const file = path.join(OUT, `${v.label}.jpg`)
        fs.writeFileSync(file, Buffer.from(shot.data, 'base64'))
        let line = cam ? `${file}   camera ${cam.pos.map((n) => n.toFixed(0)).join(',')} → ${cam.look.map((n) => n.toFixed(0)).join(',')}` : file
        if (flag('calls')) {
          const dc = await evaluate(`window.__codemas.drawCalls(${JSON.stringify(part)})`)
          if (dc) {
            const parts = Object.entries(dc.groups).map(([k, g]) => `${k} ${g.calls} calls / ${(g.triangles / 1000).toFixed(0)}k tris`).join(', ')
            line += `\n      whole frame ${dc.total.calls} draw calls, ${(dc.total.triangles / 1e6).toFixed(2)}M tris (main + shadow pass); of which ${parts}`
          }
          await evaluate('window.__codemas.frames(3)')
        }
        shots.push(line)
      } catch (e) {
        if (reloaded) throw new Error('RELOADED')
        shots.push(`${v.label}: FAILED ${e.message}`)
      }
    }
    if (flag('spots') && isSector) {
      // a magenta gift-sized marker on every hiding spot of this part's POI, each framed from 6 m toward the tree
      const spots = await evaluate(`window.__codemas.markSpots(${hour})`)
      fs.mkdirSync(OUT, { recursive: true })
      for (const s of spots ?? []) {
        await evaluate(`window.__codemas.view(null, ${JSON.stringify(s.cam)})`)
        await evaluate('window.__codemas.frames(14)')
        checkReload()
        const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 })
        const file = path.join(OUT, `spot-${s.id}.jpg`)
        fs.writeFileSync(file, Buffer.from(shot.data, 'base64'))
        shots.push(`${file}   hiding spot "${s.id}" (${s.label}) at ${s.pos.map((n) => n.toFixed(1)).join(',')}`)
      }
      if (!spots?.length) shots.push('no hiding spots found for this part')
    }
    if (shots.length) console.log(`\nSHOTS\n${shots.join('\n')}`)

    if (flag('census')) {
      const c = await evaluate(`window.__codemas.census(${JSON.stringify(part)})`)
      checkReload()
      printCensus(c)
    }
    if (flag('terrain') && isSector) {
      const t = await evaluate(`window.__codemas.terrain(${hour})`)
      checkReload()
      console.log(`\nTERRAIN (sector ${hour})\n${JSON.stringify(t, null, 1)}`)
    }
    return true
  }

  try {
    await capture()
  } catch (e) {
    if (e.message !== 'RELOADED') throw e
    console.log('\nreloaded mid-capture\n')
    reloaded = false
    errors.length = 0
    try {
      await capture()
    } catch (e2) {
      if (e2.message === 'RELOADED') {
        console.log('RELOADED AGAIN: the page reloaded twice mid-capture (someone keeps saving files); try again')
        process.exitCode = 5
        return
      }
      throw e2
    }
  }
  const uniq = [...new Set(errors)]
  if (uniq.length) console.log(`\nCONSOLE ERRORS/WARNINGS (${uniq.length})\n  ${uniq.slice(0, 25).join('\n  ')}`)
  else console.log('\nno console errors')
  try {
    await cdp.send('Browser.close')
  } catch {
    /* closing */
  }
  cdp.close()
}

/** "r,off,h>r,off,h[,fov[,fog]]" (polar in the part's hour) or "abs:x,y,z>x,y,z[,fov[,fog]]" (world). */
function camSpec(s) {
  const abs = s.startsWith('abs:')
  const [a, b] = (abs ? s.slice(4) : s).split('>')
  const A = a.split(',').map(Number)
  const B = b.split(',').map(Number)
  const spec = abs ? { pos: A.slice(0, 3), look: B.slice(0, 3) } : { from: A.slice(0, 3), to: B.slice(0, 3) }
  if (B[3]) spec.fov = B[3]
  if (B[4]) spec.fog = B[4]
  return JSON.stringify(spec)
}

function printCensus(c) {
  if (!c) return console.log('\nCENSUS: nothing found (is the part rendered? check console errors)')
  console.log(`\nCENSUS (part ${c.part})`)
  for (const key of Object.keys(c)) {
    const g = c[key]
    if (!g || typeof g !== 'object' || !g.total) continue
    const t = g.total
    console.log(
      `  ${key}: draw calls ${t.draws} (instanced meshes ${t.instancedMeshes}), instances ${t.instances}, triangles ${(t.triangles / 1000).toFixed(0)}k, shadow casters ${t.shadow}, colliders ${t.colliders}, texts ${t.texts}, lights point ${t.pointLights}/spot ${t.spotLights}/other ${t.otherLights}, materials ${t.materials}, geometries ${t.geometries}`,
    )
    console.log(`    by name (draws · instances · triangles · shadow):`)
    for (const b of g.breakdown.slice(0, 40)) console.log(`      ${b.name.padEnd(28)} ${String(b.draws).padStart(3)} · ${String(b.instances).padStart(6)} · ${String(Math.round(b.triangles / 100) / 10).padStart(7)}k · ${b.shadow}`)
    if (g.breakdown.length > 40) console.log(`      … ${g.breakdown.length - 40} more`)
  }
  if (c.float?.length) {
    console.log(`  props off the ground (origin > 0.6 m above or > 2.5 m below; names starting 'air' skipped):`)
    for (const f of c.float) console.log(`    ${f.name}: ${f.floating} floating, ${f.buried} buried   e.g. ${f.examples.join(' | ')}`)
  } else if (c.float) console.log('  props off the ground: none')
  if (c.coverage) {
    const v = c.coverage
    console.log(`\n  COVERAGE: ${v.emptyCells} of ${v.openCells} open cells are empty (--), ${v.treesOnlyCells} hold only trees/rocks; mean variety ${v.meanVariety} types per filled cell`)
    console.log(v.map.split('\n').map((l) => '  ' + l).join('\n'))
  }
}

main()
  .catch((e) => {
    console.error(`shoot failed: ${e.stack || e.message}`)
    process.exitCode = 1
  })
  .finally(() => {
    cleanup()
    setTimeout(() => process.exit(process.exitCode ?? 0), 50)
  })
