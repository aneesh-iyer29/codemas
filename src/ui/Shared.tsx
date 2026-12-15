/**
 * What the 3D game's windows and the plain page (/questions) both show, one copy of each: the leaderboard, how
 * scoring works, and the author's notes before you start.
 */
import { useEffect, useState } from 'react'
import { backend } from '../lib/backend'
import { DAYS, POIS } from '../lib/config'
import type { LeaderRow } from '../lib/types'

function Badges({ r }: { r: LeaderRow }) {
  const out: { icon: string; label: string }[] = []
  if (r.solved >= 12) out.push({ icon: '🎄', label: 'Solved all 12 days' })
  if (r.first_solves.length) out.push({ icon: '⚡', label: `First to solve day ${r.first_solves.join(', ')}` })
  if (r.early) out.push({ icon: '🌅', label: `Solved ${r.early} within an hour of release` })
  if (r.visits >= POIS.length) out.push({ icon: '🧭', label: 'Discovered every site' })
  return (
    <span className="badges">
      {out.map((b) => (
        <span key={b.icon} title={b.label} aria-label={b.label} role="img">
          {b.icon}
        </span>
      ))}
    </span>
  )
}

/** Everyone's scores by day, the signed-in player's own row marked. */
export function LeaderboardTable({ me }: { me?: string | null }) {
  const [rows, setRows] = useState<LeaderRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    backend.leaderboard().then(setRows).catch(() => setFailed(true))
  }, [])
  if (failed) return <p className="error">Couldn’t load the leaderboard.</p>
  if (!rows) return <div className="loading-line">Loading scores…</div>
  if (!rows.length) return <p className="muted">No solves yet. The first name on the board could be yours.</p>
  return (
    <div className="table-wrap">
      <table className="leaderboard">
        <thead>
          <tr>
            <th className="num">#</th>
            <th>Codebuster</th>
            {DAYS.map((d) => (
              <th key={d} className="num day-col">
                {d}
              </th>
            ))}
            <th className="num total-col">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.user_id ?? r.username} className={r.user_id && r.user_id === me ? 'me' : ''}>
              <td className="num rank">{i + 1}</td>
              <td>
                <span className="who">
                  <span className="coat-dot" style={{ background: r.avatar.coat }} />
                  {r.username}
                  <Badges r={r} />
                </span>
              </td>
              {DAYS.map((d) =>
                r.scores[d] !== undefined ? (
                  // a day is worth at most four digits: without the separator, twelve of them fit across
                  <td key={d} className="num day-col">
                    {r.scores[d]}
                  </td>
                ) : (
                  <td key={d} className="num day-col empty">
                    <span aria-hidden>–</span>
                    <span className="sr-only">not solved</span>
                  </td>
                ),
              )}
              <td className="num total">{r.total.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ScoringNote() {
  return (
    <>
      <p className="fine">
        Every solve is worth 1,000 points, plus a speed bonus: 1,500 at the noon release, a point less each minute, gone after 25 hours.
        The first player to solve each day gets 500 more.
      </p>
      <ul className="legend" aria-label="Badges">
        <li>⚡ First to solve a day (+500)</li>
        <li>🌅 Solved within an hour</li>
        <li>🧭 Found every site</li>
        <li>🎄 Solved all 12 days</li>
      </ul>
    </>
  )
}

/** The author's notes before you start. */
export function BeforeYouStart() {
  return (
    <section className="board-first">
      <h3>Before you start</h3>
      <ul>
        <li>
          These questions are non-standard and don't necessarily follow the Science Olympiad rules. I wrote them for
          fun, so they aren't meant as test practice.
        </li>
        <li>Each one may take a long time to solve. They're puzzles in themselves, not test questions.</li>
        <li>
          Try to solve them yourself or with your partners, with as little online help as you can. Most frontier AI
          models can solve these, but the fun comes from solving them yourself. At the end of the day, you get no
          benefit from using AI.
        </li>
        <li>
          If you're really stuck, message me on Discord at <strong>savage9274</strong> for a small hint.
        </li>
      </ul>
      <p className="board-sign">Written by Aneesh Iyer</p>
    </section>
  )
}
