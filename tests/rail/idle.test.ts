/**
 * The line's idle-time build (idle.ts): slices stop before SLICE_PLAN by each kind's costliest run, the first job of a
 * slice always runs, a coarse clock that reads 0 ms still ends slices, the browser's deadline is kept, and the build
 * stops on abort and rejects on a throw. Driven by a test clock: time moves only when a job says it took some.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MIN_JOB, SLICE_PLAN, runIdle, type BuildStats, type IdleClock, type IdleDeadline } from '../../src/world/rail/idle.ts'

const stats = (): BuildStats => ({ jobs: 0, slices: 0, work: 0, longestJob: 0, longestLabel: '', longestSlice: 0, startedAt: 0, doneAt: 0, draws: 0, tris: 0 })

/**
 * A clock whose time moves only by `spend`, read through a grain (0: exact; Infinity: a clock that never moves), and
 * whose idle callbacks wait in a queue until `drain`. `perSlice` records how many jobs ran in each slice.
 */
function testClock(grain = 0, deadline: IdleDeadline = { timeRemaining: () => 50, didTimeout: true }) {
  let time = 0, ran = 0
  const queue: ((d: IdleDeadline) => void)[] = []
  const perSlice: number[] = []
  const clock: IdleClock = {
    now: () => (grain === Infinity ? 0 : grain ? Math.floor(time / grain) * grain : time),
    idle: (cb) => queue.push(cb),
  }
  const drain = () => {
    while (queue.length) {
      ran = 0
      queue.shift()!(deadline)
      perSlice.push(ran)
    }
  }
  /** A job that takes `ms`. */
  const job = (ms: number, log?: number[], id?: number) => () => {
    time += ms
    ran++
    if (log && id !== undefined) log.push(id)
  }
  return { clock, drain, job, perSlice }
}

test('a fine clock: each slice stops before SLICE_PLAN, judged by the kind’s costliest run, and every job runs once, in order', async () => {
  const c = testClock()
  const log: number[] = []
  const jobs = Array.from({ length: 40 }, (_, i) => c.job(1, log, i))
  const st = stats()
  const done = runIdle(jobs, jobs.map((_, i) => `chunk ${i}`), { aborted: false }, st, c.clock)
  c.drain()
  await done
  assert.deepEqual(log, jobs.map((_, i) => i))
  // 1 ms jobs: the third ends at 3 ms, and a fourth would end past 3.6
  assert.ok(c.perSlice.every((n) => n <= 3), `slices of ${c.perSlice}`)
  assert.equal(st.slices, Math.ceil(40 / 3))
  assert.equal(st.longestSlice, 3)
  assert.equal(st.work, 40)
  assert.equal(st.longestJob, 1)
  assert.equal(st.longestLabel, 'chunk 0')
})

test('a coarse clock that reads 0 ms: each job counts as MIN_JOB, so slices still end', async () => {
  // never moving, whole ms (a privacy mode's rounding), 100 ms
  for (const grain of [Infinity, 1, 100]) {
    const c = testClock(grain)
    const jobs = Array.from({ length: 100 }, () => c.job(0.3))
    const st = stats()
    const done = runIdle(jobs, jobs.map((_, i) => `chunk ${i}`), { aborted: false }, st, c.clock)
    c.drain()
    await done
    const most = Math.floor(SLICE_PLAN / MIN_JOB) + 1
    assert.ok(c.perSlice.every((n) => n >= 1 && n <= most), `grain ${grain}: slices of ${c.perSlice}`)
    assert.ok(st.slices >= 100 / most, `grain ${grain}: ${st.slices} slices for 100 jobs`)
    assert.equal(c.perSlice.reduce((a, b) => a + b, 0), 100)
  }
})

test('the first job of a slice always runs, however long, and a dear kind waits for a fresh slice', async () => {
  const c = testClock()
  const jobs = [c.job(10), c.job(10), c.job(0.5), c.job(3), c.job(0.5), c.job(3), c.job(0.5)]
  const labels = ['train engine front', 'train engine motion', 'halt 1', 'chunk 1', 'halt 2', 'chunk 2', 'halt 3']
  const st = stats()
  const done = runIdle(jobs, labels, { aborted: false }, st, c.clock)
  c.drain()
  await done
  // the 10 ms parts alone; halt 1 alone (chunk 1's cost not known yet: guessed at the longest job so far, 10 ms, it
  // waits); chunk 1 with halt 2 (3 + 0.5), while chunk 2 waits (3.5 + 3) for the next slice, with halt 3
  assert.deepEqual(c.perSlice, [1, 1, 1, 2, 2])
  assert.equal(st.longestJob, 10)
  assert.equal(st.longestLabel, 'train engine front')
  assert.equal(st.longestSlice, 10)
})

test('the browser’s deadline: with under a job’s worth left, a slice stops after its first job', async () => {
  const c = testClock(0, { timeRemaining: () => 0.8, didTimeout: false })
  const jobs = Array.from({ length: 6 }, () => c.job(1))
  const st = stats()
  const done = runIdle(jobs, jobs.map((_, i) => `chunk ${i}`), { aborted: false }, st, c.clock)
  c.drain()
  await done
  assert.deepEqual(c.perSlice, [1, 1, 1, 1, 1, 1])
  assert.equal(st.slices, 6)
})

test('abort stops the build at the next slice; a throwing job rejects it and runs nothing after', async () => {
  {
    const c = testClock()
    const log: number[] = []
    const abort = { aborted: false }
    const jobs = Array.from({ length: 30 }, (_, i) => () => {
      c.job(1, log, i)()
      if (i === 4) abort.aborted = true
    })
    const done = runIdle(jobs, jobs.map((_, i) => `chunk ${i}`), abort, stats(), c.clock)
    c.drain()
    await done
    assert.deepEqual(log, [0, 1, 2, 3, 4, 5], 'the slice under way finishes; no slice starts after the abort')
  }
  {
    const c = testClock()
    const log: number[] = []
    const jobs = Array.from({ length: 10 }, (_, i) => () => {
      c.job(1, log, i)()
      if (i === 4) throw new Error('job 4 failed')
    })
    const done = runIdle(jobs, jobs.map((_, i) => `chunk ${i}`), { aborted: false }, stats(), c.clock)
    c.drain()
    await assert.rejects(done, /job 4 failed/)
    assert.deepEqual(log, [0, 1, 2, 3, 4])
  }
})
