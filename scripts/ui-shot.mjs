#!/usr/bin/env node
/**
 * Headless screenshots of the game's UI (menus, panels, modals, prompts, the loader), for reviewing UI work
 * without a browser window. Loads the full app as a local test player, then puts the UI into each state.
 *
 *   node scripts/ui-shot.mjs                        every state below, saved as PNGs
 *   node scripts/ui-shot.mjs --states menu,map      only these
 *   node scripts/ui-shot.mjs --js "useGame.getState().openModal({ kind: 'board' })" --states none
 *                                                   your own state (an expression run in the page; `useGame`
 *                                                   is the store), saved as custom.png; whatever it returns
 *                                                   (if not null) is printed
 *
 * States: hud (idle, mouse free), playing (mouse captured), prompt, toast, menu (clicks [data-qa="menu"]),
 * map, leaderboard, board, profile, present, question, solved, cinematic, landing, onboarding, loading,
 * desktop-only.
 * In --js scripts, __qaKey('Enter') / __qaKey('Tab', { shift: true }), __qaClick(x, y) and __qaMove(x, y) send real
 * key presses, clicks and pointer moves through the browser (not synthetic events), so default actions like Tab and
 * button activation happen, and hover styles paint. With --touch, __qaTouch('start' | 'move' | 'end' | 'cancel',
 * [[x, y, id], …]) sends real touches (the points still down; 'end' and 'cancel' take none and lift them all).
 * `await __qaShot('name')` saves a picture mid-script as name.png (letters, digits, - and _).
 * Other flags: --base http://localhost:5199, --out <dir>, --size 1440x900, --asof 2026-12-16T18:00:00Z
 * (the pretend time: Day 3, an hour after release), --query "touch=1&k=v" (extra URL parameters), --timeout 180 (s),
 * --touch (a phone: touch events, and pointer: coarse / hover: none for media queries), --keep.
 *
 * It first prints the dev server's root folder and git HEAD (`__codemas.build()`). If the page reloads while it
 * captures (another builder saved a file and Vite reloaded), it says `reloaded mid-capture` and starts over once; a
 * second reload is a real failure.
 *
 * Needs a dev server and Google Chrome. At most 1 of these browsers runs at a time (CODEMAS_UI_SLOTS).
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

const ALL = ['hud', 'playing', 'prompt', 'toast', 'menu', 'map', 'leaderboard', 'board', 'profile', 'present', 'question', 'solved', 'cinematic', 'landing', 'onboarding', 'loading', 'desktop-only']
const stateArg = opt('states', ALL.join(','))
const states = stateArg === 'none' ? [] : stateArg.split(',').map((s) => s.trim()).filter(Boolean)
const unknown = states.filter((s) => !ALL.includes(s))
if (unknown.length) {
  console.error(`unknown state(s): ${unknown.join(', ')}\nknown: ${ALL.join(', ')}`)
  process.exit(2)
}
const customJs = opt('js', '')
const TOUCH = flag('touch')
const [W, H] = opt('size', '1440x900').split('x').map(Number)
const BASE = opt('base', 'http://localhost:5199')
const EXTRA = opt('query', '').replace(/^[?&]+/, '')
const ASOF = opt('asof', '2026-12-16T18:00:00Z')
const TIMEOUT = Number(opt('timeout', '180')) * 1000
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-')
const OUT = path.resolve(opt('out', path.join(os.tmpdir(), 'codemas-ui-shots', stamp)))
const SLOTS = Number(process.env.CODEMAS_UI_SLOTS || 1)
const LOCKDIR = process.env.CODEMAS_UI_LOCKDIR || path.join(os.tmpdir(), 'codemas-ui-shoot')
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PLAYER = 'uiqa'

fs.mkdirSync(LOCKDIR, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- a machine-wide queue ----------------------------------------------------------------------------------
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
  for (let waited = 0; ; waited++) {
    for (let i = 0; i < SLOTS; i++) {
      const dir = path.join(LOCKDIR, `slot-${i}`)
      try {
        fs.mkdirSync(dir)
        fs.writeFileSync(path.join(dir, 'pid'), String(process.pid))
        return { dir, i }
      } catch {
        try {
          const pid = Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8'))
          const age = Date.now() - fs.statSync(dir).mtimeMs
          if (!alive(pid) || age > 12 * 60_000) fs.rmSync(dir, { recursive: true, force: true })
        } catch {
          /* raced with its owner; try again */
        }
      }
    }
    if (waited % 20 === 0) console.log(`waiting for a free browser slot (${SLOTS} in use)…`)
    await sleep(1500)
  }
}
function release() {
  if (slotDir) fs.rmSync(slotDir, { recursive: true, force: true })
  slotDir = null
}

// ---- a tiny Chrome DevTools Protocol client ------------------------------------------------------------------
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
  }
}

let chrome = null
process.on('exit', () => {
  if (chrome && !flag('keep')) {
    try {
      chrome.kill('SIGKILL')
    } catch {
      /* already gone */
    }
  }
  release()
})
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130))

// Each state: a page expression (run with `useGame` in scope) that puts the UI into it, and how long to let it settle.
const SETUP = {
  hud: ['', 400],
  playing: ['useGame.setState({ locked: true })', 400],
  // the player loop clears the prompt every frame unless something is in reach, so hold it with a stand-in setPrompt
  prompt: [
    "(() => { window.__qaSetPrompt ??= useGame.getState().setPrompt; useGame.setState({ setPrompt: () => {}, locked: true, prompt: { id: 'qa', label: 'Open the Day 3 present' } }); return null })()",
    500,
  ],
  toast: ["useGame.getState().toast({ title: 'Found the Day 3 question', body: 'Solve it any time from its present, too.', tone: 'gold' })", 700],
  // opened as a mouse user would (a real click, then the pointer resting on a row), not with a synthetic click, which
  // the menu takes for a keyboard press and so hands focus back to its button afterwards
  menu: [
    `(async () => { const b = document.querySelector('[data-qa="menu"]'); if (!b) return 'no [data-qa="menu"] element on the page'; const k = b.getBoundingClientRect(); __qaClick(k.left + k.width / 2, k.top + k.height / 2); await new Promise((r) => setTimeout(r, 450)); const row = document.querySelectorAll('.menu-item')[1]; if (row) { const r = row.getBoundingClientRect(); __qaMove(r.left + 48, r.top + r.height / 2) } return null })()`,
    600,
  ],
  map: ["useGame.getState().setMode('map')", 2200],
  leaderboard: ["useGame.getState().openModal({ kind: 'leaderboard' })", 900],
  board: ["useGame.getState().openModal({ kind: 'board' })", 600],
  profile: ["useGame.getState().openModal({ kind: 'profile' })", 900],
  present: ["useGame.getState().openModal({ kind: 'present', day: 3 })", 600],
  question: ['(async () => { await useGame.getState().find(3); return null })()', 1100],
  solved: [
    "(() => { const s = useGame.getState(); useGame.setState({ solves: { ...s.solves, 2: { day: 2, score: 912, solved_at: new Date().toISOString() } } }); s.openModal({ kind: 'present', day: 2 }); return null })()",
    600,
  ],
  // with a start time, as the game sets it: without one the camera's path is NaN and it draws only fog, into the next
  // state too, until its blend to the new view completes
  cinematic: ["useGame.setState({ mode: 'cinematic', recovering: { day: 2, start: performance.now() } })", 900],
  landing: ["useGame.setState({ phase: 'signed-out' })", 700],
  onboarding: ["useGame.setState({ phase: 'onboarding' })", 900],
}
const RESET =
  "(() => { __qaMove(1, 1); if (window.__qaSetPrompt) { useGame.setState({ setPrompt: window.__qaSetPrompt }); window.__qaSetPrompt = undefined } window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); const s = useGame.getState(); useGame.setState({ modal: null, mode: 'play', prompt: null, toasts: [], locked: false, recovering: null, phase: 'ready', profile: s.profile }); return null })()"

async function main() {
  const slot = await acquire()
  slotDir = slot.dir
  const profileDir = path.join(LOCKDIR, `profile-${slot.i}`)
  fs.rmSync(profileDir, { recursive: true, force: true }) // a fresh browser: no saved player
  fs.mkdirSync(profileDir, { recursive: true })
  chrome = spawn(
    CHROME,
    [
      '--headless=new', `--user-data-dir=${profileDir}`, '--remote-debugging-port=0', `--window-size=${W},${H}`, '--no-first-run',
      '--no-default-browser-check', '--disable-extensions', '--mute-audio', '--hide-scrollbars', '--ignore-gpu-blocklist', '--enable-gpu',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank',
    ],
    { stdio: 'ignore' },
  )
  let port = null
  for (let i = 0; i < 100 && !port; i++) {
    await sleep(150)
    try {
      const [p, wsPath] = fs.readFileSync(path.join(profileDir, 'DevToolsActivePort'), 'utf8').split('\n')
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
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 600))
    if (msg.method === 'Runtime.exceptionThrown') errors.push(`exception: ${(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text ?? '').slice(0, 600)}`)
  })
  await send('Runtime.enable')
  await send('Page.enable')
  // a headless page never has window focus, so :focus and :focus-visible would never paint without this
  await send('Emulation.setFocusEmulationEnabled', { enabled: true })
  const size = async (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false })
  await size(W, H)
  if (TOUCH) {
    // a phone: touch events and touch points, and the media queries a phone answers (pointer: coarse, hover: none)
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    await send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'pointer', value: 'coarse' },
        { name: 'any-pointer', value: 'coarse' },
        { name: 'hover', value: 'none' },
        { name: 'any-hover', value: 'none' },
      ],
    }).catch((e) => console.log(`touch: media emulation refused (${e.message})`))
  }
  // Real (trusted) input for --js scripts: __qaKey('Tab', { shift: true }), __qaClick(x, y) and __qaMove(x, y) send a
  // key press, a click or a pointer move through the browser, default actions and all. They return at once; give the
  // page a moment afterwards.
  const KEYS = { Enter: [13, '\r'], Tab: [9], Escape: [27], ' ': [32, ' ', 'Space'], ArrowDown: [40], ArrowUp: [38], ArrowLeft: [37], ArrowRight: [39], Home: [36], End: [35] }
  await send('Runtime.addBinding', { name: '__qaInput' })
  // Keep the Mac quiet. Chrome hands a key the page leaves unhandled back to macOS, which plays its alert sound,
  // headless and muted or not. So at the very end of each keydown and keypress (a window listener added during the
  // capture phase runs after every page listener), the key is marked handled unless the browser's own default action is
  // wanted: Tab, typing in a field, Enter and Space on a control, and scrolling keys over something that can scroll.
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      const NAV = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' '])
      const CONTROL = 'button, a[href], summary, label, [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="radio"], [role="tab"], [role="menuitem"], [role="option"]'
      const scrollable = (el) => {
        for (let n = el; n; n = n.parentElement) {
          const s = getComputedStyle(n)
          if ((/auto|scroll/.test(s.overflowY) && n.scrollHeight > n.clientHeight) || (/auto|scroll/.test(s.overflowX) && n.scrollWidth > n.clientWidth)) return true
        }
        return false
      }
      const wanted = (e) => {
        if (e.defaultPrevented || e.key === 'Tab') return true
        const t = e.target instanceof Element ? e.target : null
        if (t && t.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return true
        if ((e.key === 'Enter' || e.key === ' ') && t && t.closest(CONTROL)) return true
        return NAV.has(e.key) && !!t && scrollable(t)
      }
      const last = (e) => { if (!wanted(e)) e.preventDefault() }
      for (const type of ['keydown', 'keypress']) addEventListener(type, () => addEventListener(type, last, { once: true }), true)
    })()`,
  })
  cdp.on((msg) => {
    if (msg.sessionId !== sessionId || msg.method !== 'Runtime.bindingCalled' || msg.params.name !== '__qaInput') return
    const a = JSON.parse(msg.params.payload)
    if (a.key) {
      const single = a.key.length === 1 && a.key !== ' '
      const [vk, text, code] = KEYS[a.key] ?? [a.key.toUpperCase().charCodeAt(0), a.key]
      const base = { key: a.key, code: code ?? (single ? `Key${a.key.toUpperCase()}` : a.key), windowsVirtualKeyCode: vk, modifiers: a.shift ? 8 : 0 }
      void send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...base, ...(text ? { text } : {}) }).then(() => send('Input.dispatchKeyEvent', { type: 'keyUp', ...base }))
    } else if (a.click) {
      const [x, y] = a.click
      void send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
        .then(() => send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }))
        .then(() => send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }))
    } else if (a.move) {
      const [x, y] = a.move
      void send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    } else if (a.shot) {
      const name = String(a.shot).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 40)
      void send('Page.captureScreenshot', { format: 'png' })
        .then(({ data }) => {
          fs.mkdirSync(OUT, { recursive: true })
          fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data, 'base64'))
          console.log(`shot ${name.padEnd(14)} ${path.join(OUT, `${name}.png`)}`)
        })
        .catch((e) => console.log(`__qaShot ${name}: ${e.message}`))
        .then(() => send('Runtime.evaluate', { expression: `window.__qaShotWait?.[${JSON.stringify(String(a.token))}]?.()` }))
    } else if (a.touch) {
      const type = `touch${a.touch[0].toUpperCase()}${a.touch.slice(1)}`
      const touchPoints = type === 'touchEnd' || type === 'touchCancel' ? [] : a.points.map(([x, y, id = 0]) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 }))
      void send('Input.dispatchTouchEvent', { type, touchPoints }).catch((e) => console.log(`__qaTouch ${a.touch}: ${e.message}`))
    }
  })
  const INPUT_HELPERS =
    "window.__qaKey = (key, o = {}) => window.__qaInput(JSON.stringify({ key, shift: !!o.shift })); window.__qaClick = (x, y) => window.__qaInput(JSON.stringify({ click: [x, y] })); window.__qaMove = (x, y) => window.__qaInput(JSON.stringify({ move: [x, y] })); window.__qaTouch = (touch, points = []) => window.__qaInput(JSON.stringify({ touch, points })); window.__qaShot = (shot) => new Promise((r) => { const token = String(Math.random()); (window.__qaShotWait ??= {})[token] = () => { delete window.__qaShotWait[token]; r(null) }; window.__qaInput(JSON.stringify({ shot, token })) });"
  // A reload nobody asked for (Vite reloading the page after another builder saved a file) spoils the capture: notice
  // it (a main-frame navigation we did not start, or the page's context vanishing under an evaluate) and start over once.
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
  const inPage = (body) => `(async () => { ${INPUT_HELPERS} const useGame = window.__codemas.useGame; return await (${body || 'null'}) })()`
  const shot = async (name) => {
    // a face first used by this state (the landing's italic, say) is still downloading: wait for it, up to 5 s,
    // so the picture shows the real font rather than the fallback it swaps out
    await evaluate('Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 5000))]).then(() => null)').catch(() => {})
    checkReload()
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    checkReload()
    const file = path.join(OUT, `${name}.png`)
    fs.writeFileSync(file, Buffer.from(data, 'base64'))
    return file
  }
  const navigate = async (url) => {
    navExpected = true
    await send('Page.navigate', { url })
  }
  const load = async (query) => {
    await navigate(`${BASE}/?${query}`)
    const t0 = Date.now()
    while (Date.now() - t0 < TIMEOUT) {
      await sleep(600)
      try {
        const overlay = await evaluate(`(() => { const o = document.querySelector('vite-error-overlay'); return o ? (o.shadowRoot?.querySelector('.message')?.textContent ?? 'vite error overlay') : null })()`)
        if (overlay) throw new Error(`COMPILE ERROR: ${overlay.slice(0, 1200)}`)
        const st = await evaluate(`(() => { const g = window.__codemas?.useGame?.getState(); return g ? g.phase + '|' + g.worldReady : null })()`)
        if (st && !st.startsWith('loading') && st.endsWith('true')) {
          navExpected = false
          return st.split('|')[0]
        }
      } catch (e) {
        if (String(e.message).startsWith('COMPILE ERROR')) throw e
      }
    }
    throw new Error(`TIMEOUT: the app did not finish loading within ${TIMEOUT / 1000}s`)
  }

  fs.mkdirSync(OUT, { recursive: true })
  const query = `as=${PLAYER}&asof=${encodeURIComponent(ASOF)}${EXTRA ? `&${EXTRA}` : ''}`
  const capture = async () => {
    const t0 = Date.now()
    let phase = await load(query)
    const build = await evaluate('(() => { const b = window.__codemas?.build?.(); return b ? JSON.stringify(b) : null })()').catch(() => null)
    console.log(`build ${build ?? '(no __codemas.build in this page)'}`)
    console.log(`loaded in ${((Date.now() - t0) / 1000).toFixed(1)}s (phase ${phase})`)
    // the loader fades out after the world is ready
    await sleep(2200)
    checkReload()
    const results = []
    // a fresh browser has no profile yet, so the app opens on the make-your-codebuster form: photograph it as is
    if (phase === 'onboarding') {
      if (states.includes('onboarding')) results.push(['onboarding', await shot('onboarding')])
      await evaluate(
        inPage(`(async () => { const { DEFAULT_AVATAR } = await import('/src/lib/types.ts'); useGame.getState().setProfile({ id: 'local-${PLAYER}', full_name: 'UI Check', username: '${PLAYER}', avatar: { ...DEFAULT_AVATAR, coat: '#c8324a' } }); return null })()`),
      )
      await sleep(1200)
      checkReload()
      phase = 'ready'
    }
    const inWorld = states.filter((s) => SETUP[s] && !(s === 'onboarding' && results.some((r) => r[0] === 'onboarding')))
    for (const s of inWorld) {
      try {
        await evaluate(inPage(RESET))
        await sleep(350)
        const problem = await evaluate(inPage(SETUP[s][0]))
        await sleep(SETUP[s][1])
        if (typeof problem === 'string' && problem) console.log(`  ${s}: ${problem}`)
        results.push([s, await shot(s)])
      } catch (e) {
        if (reloaded) throw new Error('RELOADED')
        console.log(`  ${s}: failed: ${e.message.split('\n')[0]}`)
      }
    }
    if (customJs) {
      try {
        await evaluate(inPage(RESET))
        await sleep(350)
        const value = await evaluate(inPage(customJs))
        await sleep(900)
        results.push(['custom', await shot('custom')])
        if (value !== null && value !== undefined) console.log(`custom returned:\n${typeof value === 'string' ? value : JSON.stringify(value, null, 2)}`)
      } catch (e) {
        if (reloaded) throw new Error('RELOADED')
        console.log(`  custom: failed: ${e.message.split('\n')[0]}`)
      }
    }
    if (states.includes('loading')) {
      await navigate(`${BASE}/?${query}&holdload`)
      await sleep(3500)
      results.push(['loading', await shot('loading')])
    }
    if (states.includes('desktop-only')) {
      await size(820, 1000)
      await navigate(`${BASE}/?${query}`)
      await sleep(3000)
      results.push(['desktop-only', await shot('desktop-only')])
    }
    return results
  }
  let results
  try {
    results = await capture()
  } catch (e) {
    if (e.message !== 'RELOADED') throw e
    console.log('reloaded mid-capture')
    reloaded = false
    errors.length = 0
    await size(W, H)
    try {
      results = await capture()
    } catch (e2) {
      if (e2.message === 'RELOADED') throw new Error('RELOADED AGAIN: the page reloaded twice mid-capture (someone keeps saving files); try again')
      throw e2
    }
  }
  console.log('\nSHOTS')
  for (const [s, f] of results) console.log(`${s.padEnd(13)} ${f}`)
  const errs = [...new Set(errors)].filter((e) => !/PerformanceMonitor|DevTools|THREE\.WebGLRenderer: .*extension|GPU stall/.test(e))
  if (errs.length) console.log(`\nCONSOLE ERRORS (${errs.length})\n  ${errs.slice(0, 15).join('\n  ')}`)
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((e) => {
    console.log(e.message)
    process.exit(e.message.startsWith('COMPILE') ? 3 : e.message.startsWith('TIMEOUT') ? 4 : e.message.startsWith('RELOADED') ? 5 : 1)
  })
