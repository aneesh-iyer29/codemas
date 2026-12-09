/**
 * The local backend outside dev builds (FEATURES.md §2.12; `import.meta.env.DEV` is unset here): one player per tab
 * (`?as=` and sessionStorage), no invented players unless `?demo=1`, no Day 3 clock pin, and no placeholder answers.
 * Each "tab" is a fresh copy of backend.ts (a cache-busting import) over the same localStorage.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { now, setNow } from '../../src/lib/clock.ts'

type Loc = { search: string; hostname: string; origin: string; href: string }
const loc: Loc = { search: '', hostname: 'localhost', origin: 'http://localhost:5199', href: 'http://localhost:5199/' }
Object.defineProperty(globalThis, 'location', { value: loc, configurable: true, writable: true })

let copies = 0
/** Opens backend.ts as a new page load: `search` is the URL query, `fresh` a new tab (its own sessionStorage). */
async function open(search: string, fresh = false) {
  loc.search = search
  if (fresh) sessionStorage.clear()
  const m = await import(`../../src/lib/backend.ts?load=${++copies}`)
  return m as typeof import('../../src/lib/backend.ts')
}
const user = (id: string, name: string) => ({ id, name, email: `${id.slice(6)}@localhost.test` })

test('one player per tab: ?as= signs this tab in and survives its reloads; other tabs keep theirs', async () => {
  const a = await open('?as=Alice', true)
  assert.equal(a.kernel.mode, 'local')
  assert.deepEqual(await a.backend.getUser(), user('local-alice', 'Alice'))
  assert.equal(sessionStorage.getItem('codemas:tab-user'), JSON.stringify(user('local-alice', 'Alice')))
  assert.equal(localStorage.getItem('codemas:lastName'), '"Alice"')
  assert.equal(localStorage.getItem('codemas:user'), null, '?as= leaves the device’s player alone')
  // another tab signs in as bob: that writes the device's player, which this tab no longer reads
  localStorage.setItem('codemas:user', JSON.stringify(user('local-bob', 'bob')))
  assert.deepEqual(await a.backend.getUser(), user('local-alice', 'Alice'))
  // this tab reloads without ?as=: still alice, from its sessionStorage
  const again = await open('')
  assert.deepEqual(await again.backend.getUser(), user('local-alice', 'Alice'))
  // a new tab opens as the device's last player
  const b = await open('', true)
  assert.deepEqual(await b.backend.getUser(), user('local-bob', 'bob'))
  await b.backend.signIn('Carol')
  assert.deepEqual(await b.backend.getUser(), user('local-carol', 'Carol'))
  assert.equal(JSON.parse(localStorage.getItem('codemas:user')!).id, 'local-carol', 'signing in sets the device’s player for new tabs')
  await b.backend.signOut()
  assert.equal(await b.backend.getUser(), null)
  assert.equal(sessionStorage.getItem('codemas:tab-user'), null)
  assert.equal(localStorage.getItem('codemas:user'), 'null')
})

test('outside the demo nobody is invented: no fake board rows, and the counts are this device’s own', async () => {
  const b = await open('?as=Dana', true)
  assert.equal(b.kernel.demo, false)
  assert.ok(Math.abs(now().getTime() - Date.now()) < 5000, 'no Day 3 clock pin outside dev builds')
  assert.deepEqual(await b.backend.leaderboard(), [], 'no profile yet: no rows at all')
  assert.deepEqual(await b.backend.globalProgress(), { solves: 0, solvers: 0, players: 0 })
  await b.backend.saveProfile({ username: 'dana', full_name: 'Dana', avatar: { coat: '#123456', hat: '#654321', scarf: '#abcdef', skin: '#e0b090', hatStyle: 'beanie' } } as never)
  const rows = await b.backend.leaderboard()
  assert.deepEqual(
    rows.map((r) => [r.user_id, r.username, r.total]),
    [['local-dana', 'dana', 0]],
    'your own row, solves or not',
  )
  assert.deepEqual(await b.backend.globalProgress(), { solves: 0, solvers: 0, players: 1 })
})

test('?demo=1 brings the invented players back, with no ids on their rows', async () => {
  const b = await open('?as=Dana&demo=1', true)
  assert.equal(b.kernel.demo, true)
  const rows = await b.backend.leaderboard()
  assert.equal(rows.length, 5)
  assert.deepEqual(rows.filter((r) => r.user_id === null).map((r) => r.username).sort(), ['frostbyte', 'mistletoe_hill', 'patristocrat', 'vigenere_vibes'])
  assert.equal(rows.find((r) => r.username === 'dana')?.user_id, 'local-dana')
  assert.equal((await b.backend.globalProgress()).players, 88)
})

test('a released day with no written answer is NO_ANSWER_SET outside the demo, PLACEHOLDER<day> in it', async () => {
  setNow(new Date('2026-12-20T18:00:00Z'))
  try {
    const plain = await open('?as=Erin', true)
    await plain.backend.findQuestion(5)
    await assert.rejects(plain.backend.submitAnswer(5, 'PLACEHOLDER5'), /NO_ANSWER_SET/)
    const demo = await open('?as=Erin&demo=1')
    assert.deepEqual(
      { ...(await demo.backend.submitAnswer(5, 'placeholder 5')), score: undefined },
      { correct: true, score: undefined },
    )
  } finally {
    setNow(new Date())
  }
})
