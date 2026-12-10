/**
 * Plays the lake's pure parts and prints what happened (fishing.md §12.1). Run it with the test loader:
 *   node --import ./tests/setup.mjs scripts/fish-sim.mjs [balance|pile|slots] [--casts=N]
 * - balance: N attempts (default 10k) for each bot profile; landed share, loop time, catch mix, failures, quality, assist.
 * - pile: three players fish for 2 hours at different rates and a newcomer joins at 1 h 45 m; it checks the pile rules.
 * - slots: the 120 slots under the tree, against the trunk, the strut lane and each other.
 * With no section it runs all three. It exits 1 if a target or an assertion fails. tests/lake runs the same checks.
 */
import { balance, pileRun, slotCheck, BALANCE_TARGETS } from '../tests/lake/harness.ts'

const args = process.argv.slice(2)
const casts = Number(args.find((a) => a.startsWith('--casts='))?.slice(8) ?? 10000)
const only = args.filter((a) => !a.startsWith('--'))
const want = (k) => !only.length || only.includes(k)
let ok = true
const pct = (x) => `${(100 * x).toFixed(1)}%`

if (want('balance')) {
  console.log(`balance: ${casts} attempts per profile`)
  for (const name of ['sloppy', 'average', 'sharp']) {
    const r = balance(name, casts, 1)
    console.log(
      `  ${name.padEnd(8)} landed ${pct(r.landedShare)} of attempts (${pct(r.landedPerBite)} of bites), loop ${r.loop.toFixed(1)} s` +
        ` | gift ${pct(r.mix[0])} boot ${pct(r.mix[1])} fish ${pct(r.mix[2])}` +
        ` | early ${pct(r.fail.early)} late ${pct(r.fail.late)} snap ${pct(r.fail.snap)} escape ${pct(r.fail.escape)}` +
        ` | perfect ${pct(r.quality[2])} great ${pct(r.quality[1])} ok ${pct(r.quality[0])} | assist ${pct(r.assistShare)} of the time` +
        ` | depth ${r.depth.toFixed(1)} m, reel ${r.reel.toFixed(1)} s`,
    )
    for (const miss of BALANCE_TARGETS(name, r)) {
      ok = false
      console.log(`    MISSED: ${miss}`)
    }
  }
}

if (want('pile')) {
  const r = pileRun(2)
  console.log(`pile: ${r.catches} catches in 2 h, ${r.replaced} replaced, final count ${r.count}, golden ${r.golden}`)
  for (const [who, n] of Object.entries(r.byPlayer)) console.log(`  ${who.padEnd(10)} ${n} under the tree`)
  for (const e of r.errors) {
    ok = false
    console.log(`  FAILED: ${e}`)
  }
}

if (want('slots')) {
  const r = slotCheck()
  console.log(`slots: ${r.count} slots, radius ${r.rMin.toFixed(2)}–${r.rMax.toFixed(2)} m, strut clearance ${r.lane.toFixed(2)} m, worst overlap ${(r.overlap * 100).toFixed(1)} cm`)
  for (const e of r.errors) {
    ok = false
    console.log(`  FAILED: ${e}`)
  }
}

process.exit(ok ? 0 : 1)
