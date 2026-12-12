/**
 * The line's idle-time build (Rail.tsx): its jobs run in slices of the browser's idle time, so no frame carries more
 * than a few ms of it.
 *
 * A slice starts no job that would end past SLICE_PLAN, judged by its kind's costliest run so far (a kind is its label
 * without the numbers: 'chunk 3' is a 'chunk #'), or by the costliest job so far for a kind not yet run. The first job
 * of a slice always runs.
 *
 * The clock can be coarse: privacy modes round performance.now() to whole ms or coarser, and then most jobs, and a
 * whole slice, read as 0 ms. A job the clock reads as 0 ms is therefore counted at MIN_JOB, and a slice's time is the
 * larger of what the clock says and its jobs' counted sum. With a clock that never moves, a slice still ends after
 * SLICE_PLAN / MIN_JOB jobs.
 */

/** The most one idle slice spends (a job already started runs to its end; jobs are a few ms at most). */
export const SLICE_MS = 4
/** What a slice plans to: the margin covers a job dearer than its kind's last and the timer's 0.1 ms grain. */
export const SLICE_PLAN = 3.6
/** What a job the clock reads as 0 ms is counted at: about the build's mean job (184 jobs, 0.46 ms on a fast machine). */
export const MIN_JOB = 0.5

export type Abort = { aborted: boolean }

/** What the idle build did (dev: `__codemas.rail.build`). Times in ms. */
export type BuildStats = { jobs: number; slices: number; work: number; longestJob: number; longestLabel: string; longestSlice: number; startedAt: number; doneAt: number; draws: number; tris: number }

export type IdleDeadline = { timeRemaining(): number; didTimeout: boolean }
/** Where runIdle reads the time and asks for idle time: the browser's, or a test's. */
export type IdleClock = { now(): number; idle(cb: (d: IdleDeadline) => void): void }

export const browserClock: IdleClock = {
  now: () => performance.now(),
  idle: (cb) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(cb, { timeout: 250 })
    else setTimeout(() => cb({ timeRemaining: () => SLICE_MS, didTimeout: true }), 16)
  },
}

/** Runs `jobs` in idle-time slices (see the header). Resolves once all have run, or as soon as `abort` is set. */
export function runIdle(jobs: readonly (() => void)[], labels: readonly string[], abort: Abort, stats: BuildStats, clock: IdleClock = browserClock): Promise<void> {
  return new Promise((resolve, reject) => {
    let i = 0
    const costliest = new Map<string, number>()
    const kind = (label: string) => label.replace(/\d+/g, '#')
    const slice = (d: IdleDeadline) => {
      if (abort.aborted) return resolve()
      const t0 = clock.now()
      let ran = 0, counted = 0
      try {
        while (i < jobs.length) {
          const t = Math.max(clock.now() - t0, counted)
          const k = kind(labels[i])
          const guess = (costliest.get(k) ?? stats.longestJob) || MIN_JOB
          if (ran > 0 && (t + guess > SLICE_PLAN || (!d.didTimeout && d.timeRemaining() < guess))) break
          const j0 = clock.now()
          jobs[i++]()
          const took = clock.now() - j0
          ran++
          counted += took > 0 ? took : MIN_JOB
          costliest.set(k, Math.max(costliest.get(k) ?? 0, took))
          stats.work += took
          if (took > stats.longestJob) {
            stats.longestJob = took
            stats.longestLabel = labels[i - 1]
          }
        }
      } catch (e) {
        return reject(e instanceof Error ? e : new Error(String(e)))
      }
      stats.slices++
      stats.longestSlice = Math.max(stats.longestSlice, clock.now() - t0)
      if (i < jobs.length) clock.idle(slice)
      else resolve()
    }
    clock.idle(slice)
  })
}
