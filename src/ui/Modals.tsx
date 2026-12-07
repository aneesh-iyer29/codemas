import { useEffect, useRef, useState } from 'react'
import { backend } from '../lib/backend'
import { chime } from '../lib/audio'
import { formatCountdown, useClock } from '../lib/clock'
import { DAYS, dayDateLabel, poiById, POIS, REFERENCE_PDF, releaseAt } from '../lib/config'
import { useGame } from '../lib/store'
import type { LeaderRow, Question } from '../lib/types'
import { ProfileForm } from './ProfileForm'

function Modal({ title, eyebrow, onClose, children, wide }: { title: string; eyebrow?: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('input, button.btn.primary, [data-autofocus]')?.focus()
    return () => prev?.focus?.()
  }, [])
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="modal-title" ref={ref}>
        <header className="modal-head">
          <div>
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            <h2 id="modal-title">{title}</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

const SUBMIT_ERRORS: Record<string, string> = {
  RATE_LIMITED: 'Too many guesses in a minute. Take a breath and try again shortly.',
  NOT_RELEASED: 'This day isn’t out yet.',
  NO_ANSWER_SET: 'This puzzle isn’t ready yet. Check back soon.',
}

function PresentModal({ day }: { day: number }) {
  const close = useGame((s) => s.closeModal)
  const meta = useGame((s) => s.questions.find((q) => q.day === day))
  const solve = useGame((s) => s.solves[day])
  const visited = useGame((s) => s.visited)
  const recordSolve = useGame((s) => s.recordSolve)
  const toast = useGame((s) => s.toast)
  const date = useClock(1)
  const [question, setQuestion] = useState<Question | null>(null)
  const [hidden, setHidden] = useState(false)
  const [guess, setGuess] = useState('')
  const [status, setStatus] = useState<'idle' | 'checking' | 'wrong' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [shake, setShake] = useState(0)

  useEffect(() => {
    backend
      .getQuestion(day)
      .then(setQuestion)
      .catch((e: Error) => {
        if (e.message === 'NOT_VISITED') setHidden(true)
        else setMessage('Couldn’t open this present. Try again in a moment.')
      })
  }, [day, visited])

  const poi = poiById(meta?.poi)
  const elapsed = date.getTime() - releaseAt(day).getTime()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!guess.trim() || status === 'checking') return
    setStatus('checking')
    try {
      const r = await backend.submitAnswer(day, guess)
      if (r.correct) {
        chime('solve')
        toast({ title: `Day ${day} solved`, body: `+${(r.score ?? 0).toLocaleString()} points${day <= 11 ? ' · a branch is growing' : ''}`, tone: 'gold' })
        recordSolve(day, r.score ?? 0)
        if (day > 11) setStatus('idle')
      } else {
        chime('wrong')
        setStatus('wrong')
        setMessage('Not quite. Keep going.')
        setShake((n) => n + 1)
      }
    } catch (err) {
      setStatus('error')
      setMessage(SUBMIT_ERRORS[(err as Error).message] ?? 'Couldn’t check that. Try again.')
    }
  }

  return (
    <Modal title={meta?.title ?? `Day ${day}`} eyebrow={`Day ${day} · ${dayDateLabel(day)}`} onClose={close} wide>
      {meta?.poi && (
        <div className="hint-card">
          <div className="hint-label">The present holds a note</div>
          <p>{meta.present_text}</p>
          {hidden && (
            <p className="muted">
              The cipher itself is hidden out in the world{poi && visited.includes(poi.id) ? ` at ${poi.name}` : ''}. Find it and read it there.
            </p>
          )}
        </div>
      )}
      {question && <pre className="cipher">{question.prompt}</pre>}
      {!question && !hidden && !message && <div className="loading-line">Unwrapping…</div>}

      {solve ? (
        <div className="solved-banner">
          <strong>Solved</strong>
          <span>{solve.score.toLocaleString()} points</span>
        </div>
      ) : (
        question && (
          <form className="answer-row" onSubmit={submit}>
            <label className="sr-only" htmlFor="answer">Your answer</label>
            <input
              id="answer"
              key={shake}
              className={status === 'wrong' ? 'shake' : ''}
              value={guess}
              onChange={(e) => {
                setGuess(e.target.value)
                if (status !== 'checking') setStatus('idle')
              }}
              placeholder="Type the plaintext"
              autoComplete="off"
              spellCheck={false}
            />
            <button className="btn primary" type="submit" disabled={status === 'checking' || !guess.trim()}>
              {status === 'checking' ? 'Checking…' : 'Submit'}
            </button>
          </form>
        )
      )}
      {(status === 'wrong' || status === 'error' || (message && !question)) && (
        <p className={status === 'wrong' ? 'muted' : 'error'} role="status">{message}</p>
      )}
      <footer className="modal-foot">
        {!solve && elapsed > 0 && (
          <span className="timer">
            Released <span className="mono">{formatCountdown(elapsed)}</span> ago · points drop as time passes
          </span>
        )}
        <a href={REFERENCE_PDF} target="_blank" rel="noreferrer" className="link">
          Codebusters reference sheet
        </a>
      </footer>
    </Modal>
  )
}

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

export function LeaderboardTable({ compact }: { compact?: boolean }) {
  const me = useGame((s) => s.profile?.id)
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
            {!compact && DAYS.map((d) => <th key={d} className="num day-col">{d}</th>)}
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.user_id} className={r.user_id === me ? 'me' : ''}>
              <td className="num rank">{i + 1}</td>
              <td>
                <span className="who">
                  <span className="dot" style={{ background: r.avatar.coat }} />
                  {r.username}
                  <Badges r={r} />
                </span>
              </td>
              {!compact &&
                DAYS.map((d) => (
                  <td key={d} className={`num day-col ${r.scores[d] ? '' : 'empty'}`}>
                    {r.scores[d] ? r.scores[d].toLocaleString() : '·'}
                  </td>
                ))}
              <td className="num total">{r.total.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function LeaderboardModal() {
  const close = useGame((s) => s.closeModal)
  return (
    <Modal title="Leaderboard" eyebrow="Codemas 2026" onClose={close} wide>
      <LeaderboardTable />
      <p className="fine">
        Score per day = base points + a time bonus that shrinks the longer you take after the noon release. Late solves still count, for fewer points.
        ⚡ first solver · 🌅 solved within an hour · 🧭 found every site · 🎄 all 12 days
      </p>
    </Modal>
  )
}

function BoardModal() {
  const close = useGame((s) => s.closeModal)
  const open = useGame((s) => s.openModal)
  return (
    <Modal title="Welcome to Codemas" eyebrow="The board" onClose={close} wide>
      <div className="board-grid">
        <section>
          <h3>How it works</h3>
          <ol className="steps">
            <li>Every day from Dec 14 to Dec 25, a new present appears under the tree at <strong>noon Eastern</strong>.</li>
            <li>Open it. It holds either a cipher or a note pointing to where the cipher is hidden. Points start falling the moment it releases.</li>
            <li>Days build on each other: some answers help you crack the next one.</li>
            <li>Each solve grows a branch on the tree. Grow all 11 and climb to the star for the last present.</li>
            <li>Walk to the sites around the clock to reveal them on your map.</li>
          </ol>
        </section>
        <section>
          <h3>Controls</h3>
          <dl className="keys">
            <dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dt><dd>Walk</dd>
            <dt><kbd>Shift</kbd></dt><dd>Run</dd>
            <dt><kbd>Space</kbd></dt><dd>Jump</dd>
            <dt><kbd>E</kbd></dt><dd>Open, read, use</dd>
            <dt><kbd>M</kbd></dt><dd>Map</dd>
            <dt><kbd>L</kbd></dt><dd>Leaderboard</dd>
            <dt><kbd>Esc</kbd></dt><dd>Free the mouse</dd>
          </dl>
          <a className="btn" href={REFERENCE_PDF} target="_blank" rel="noreferrer">
            Open the reference sheet
          </a>
          <button className="btn ghost" onClick={() => open({ kind: 'leaderboard' })}>
            See the full leaderboard
          </button>
        </section>
      </div>
    </Modal>
  )
}

function ProfileModal() {
  const close = useGame((s) => s.closeModal)
  return (
    <Modal title="Your codebuster" eyebrow="Profile" onClose={close} wide>
      <ProfileForm submitLabel="Save" onDone={close} />
      <div className="modal-foot">
        <button className="link danger" onClick={() => void backend.signOut()}>
          Sign out
        </button>
      </div>
    </Modal>
  )
}

export function Modals() {
  const modal = useGame((s) => s.modal)
  if (!modal) return null
  if (modal.kind === 'present') return <PresentModal day={modal.day} />
  if (modal.kind === 'leaderboard') return <LeaderboardModal />
  if (modal.kind === 'board') return <BoardModal />
  if (modal.kind === 'profile') return <ProfileModal />
  return null
}
