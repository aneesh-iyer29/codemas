import { useEffect, useRef, useState } from 'react'
import { backend, scoreFor } from '../lib/backend'
import { chime } from '../lib/audio'
import { formatCountdown, useClock } from '../lib/clock'
import { DAYS, dayDateLabel, POIS, REFERENCE_PDF, releaseAt } from '../lib/config'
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
  NOT_FOUND: 'Find this day’s envelope out in the world first.',
}

/** Opens a clean, printable page of the question, for days without an uploaded PDF ("Save as PDF" works too). */
function printQuestion(q: Question) {
  const w = window.open('', '_blank', 'width=820,height=1000')
  if (!w) return
  const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)
  w.document.write(`<!doctype html><html><head><title>Codemas · Day ${q.day}</title>
<style>
  @page { margin: 22mm; }
  body { font: 15px/1.6 'Courier Prime', 'Courier New', monospace; color: #111; max-width: 680px; margin: 40px auto; padding: 0 24px; }
  h1 { font: 700 26px/1.2 system-ui, sans-serif; margin: 0 0 4px; }
  p.meta { font: 13px system-ui, sans-serif; color: #555; margin: 0 0 28px; }
  pre { font: inherit; font-size: 17px; letter-spacing: 0.08em; white-space: pre-wrap; word-break: break-word; line-height: 2.1; }
  .work { margin-top: 36px; border-top: 1px solid #bbb; padding-top: 8px; font: 12px system-ui, sans-serif; color: #888; height: 300px; }
</style></head><body>
<h1>${esc(q.title)}</h1>
<p class="meta">Codemas · Day ${q.day} · ${esc(dayDateLabel(q.day))}</p>
<pre>${esc(q.prompt)}</pre>
<div class="work">Work space</div>
<script>window.onload = () => setTimeout(() => window.print(), 150)</script>
</body></html>`)
  w.document.close()
}

/** The present under the tree: just the clue, plus a way back to the question once it's been found. */
function PresentModal({ day }: { day: number }) {
  const close = useGame((s) => s.closeModal)
  const open = useGame((s) => s.openModal)
  const meta = useGame((s) => s.questions.find((q) => q.day === day))
  const found = useGame((s) => s.finds.includes(day))
  const solve = useGame((s) => s.solves[day])

  return (
    <Modal title={meta?.title ?? `Day ${day}`} eyebrow={`Day ${day} · ${dayDateLabel(day)}`} onClose={close}>
      <div className="clue-card">
        <div className="hint-label">Inside the present, a note</div>
        <p className="clue-text">{meta?.clue ?? 'This present is still being wrapped.'}</p>
      </div>
      {solve ? (
        <div className="solved-banner">
          <strong>Solved</strong>
          <span>{solve.score.toLocaleString()} points</span>
        </div>
      ) : found ? (
        <p className="muted">You’ve found this one. The clock is running.</p>
      ) : (
        <p className="muted">The question is hidden somewhere out in the world. Follow the note to find it.</p>
      )}
      {(found || solve) && (
        <footer className="modal-foot">
          <span />
          <button className="btn primary" onClick={() => open({ kind: 'question', day })} data-autofocus>
            Open the question
          </button>
        </footer>
      )}
    </Modal>
  )
}

/** The question itself, once its envelope has been found: the cipher, a printable copy, and the answer box. */
function QuestionModal({ day }: { day: number }) {
  const close = useGame((s) => s.closeModal)
  const solve = useGame((s) => s.solves[day])
  const recordSolve = useGame((s) => s.recordSolve)
  const toast = useGame((s) => s.toast)
  const date = useClock(1)
  const [question, setQuestion] = useState<Question | null>(null)
  const [guess, setGuess] = useState('')
  const [status, setStatus] = useState<'idle' | 'checking' | 'wrong' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [shake, setShake] = useState(0)

  useEffect(() => {
    backend
      .getQuestion(day)
      .then(setQuestion)
      .catch((e: Error) =>
        setMessage(e.message === 'NOT_FOUND' ? 'Find this day’s envelope out in the world first.' : 'Couldn’t open the question. Try again in a moment.'),
      )
  }, [day])

  const elapsed = date.getTime() - releaseAt(day).getTime()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!guess.trim() || status === 'checking') return
    setStatus('checking')
    try {
      const r = await backend.submitAnswer(day, guess)
      if (r.correct) {
        chime('solve')
        toast({ title: `Day ${day} solved`, body: `+${(r.score ?? 0).toLocaleString()} points${day <= 11 ? ', and a branch is growing' : ''}`, tone: 'gold' })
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
    <Modal title={question?.title ?? `Day ${day}`} eyebrow={`Day ${day} question`} onClose={close} wide>
      {question ? (
        <>
          <div className="question-tools">
            {question.pdf ? (
              <a className="btn" href={question.pdf} target="_blank" rel="noreferrer">
                <PrintIcon /> Download the PDF
              </a>
            ) : (
              <button className="btn" onClick={() => printQuestion(question)}>
                <PrintIcon /> Print or save as PDF
              </button>
            )}
            <a href={REFERENCE_PDF} target="_blank" rel="noreferrer" className="btn ghost">
              Reference sheet
            </a>
          </div>
          <pre className="cipher">{question.prompt}</pre>
        </>
      ) : (
        !message && <div className="loading-line">Opening the envelope…</div>
      )}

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
      {!solve && elapsed > 0 && question && (
        <footer className="modal-foot">
          <span className="timer">
            Released <span className="mono">{formatCountdown(elapsed)}</span> ago. Worth{' '}
            <span className="mono">{scoreFor(releaseAt(day), date).toLocaleString()}</span> points now, 1 less every 3 minutes.
          </span>
        </footer>
      )}
    </Modal>
  )
}

function PrintIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z" />
    </svg>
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
                  <td key={d} className={`num day-col ${r.scores[d] !== undefined ? '' : 'empty'}`}>
                    {r.scores[d] !== undefined ? r.scores[d].toLocaleString() : '·'}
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
        Each day’s cipher is worth 1,000 points at the noon release and loses 1 point every 3 minutes until you solve it, down to 0 after 50 hours.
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
  if (modal.kind === 'question') return <QuestionModal day={modal.day} />
  if (modal.kind === 'leaderboard') return <LeaderboardModal />
  if (modal.kind === 'board') return <BoardModal />
  if (modal.kind === 'profile') return <ProfileModal />
  return null
}
