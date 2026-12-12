import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { backend, scoreFor } from '../lib/backend'
import { chime } from '../lib/audio'
import { formatCountdown, useClock } from '../lib/clock'
import { DAYS, dayDateLabel, POIS, REFERENCE_PDF, releaseAt } from '../lib/config'
import { useGame, type Modal as WindowState } from '../lib/store'
import type { LeaderRow, Question } from '../lib/types'
import { CheckGlyph, CloseGlyph, DocGlyph, PrintGlyph, TrophyGlyph } from './icons'
import { ProfileForm } from './ProfileForm'
import { parsePrompt, QuestionBody } from './CipherGrid'
import { usePresence } from './presence'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** True while a window plays its closing animation: by then it has handed focus back and takes no input. */
const Closing = createContext(false)

function Modal({ title, onClose, children, size }: { title: string; onClose: () => void; children: React.ReactNode; size?: 'wide' | 'form' }) {
  const ref = useRef<HTMLDivElement>(null)
  const closing = useContext(Closing)
  // whatever had focus when the window opened gets it back as soon as the window starts to close
  const [returnTo] = useState(() => document.activeElement as HTMLElement | null)
  const handedBack = useRef(false)
  const handBack = useCallback(() => {
    if (handedBack.current) return
    handedBack.current = true
    if (returnTo && returnTo !== document.body && returnTo.isConnected) returnTo.focus({ preventScroll: true })
    else if (ref.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
  }, [returnTo])
  useEffect(() => {
    if (closing) {
      handBack()
      return
    }
    handedBack.current = false
    const dialog = ref.current
    // The first field if there is one, otherwise the window itself, so keys can't reach what's under it. A default
    // button isn't focused (it would open wearing a focus ring): Enter on the window presses it, as in a macOS dialog.
    ;(dialog?.querySelector<HTMLElement>('input, [data-autofocus]') ?? dialog)?.focus({ preventScroll: true })
  }, [closing, handBack])
  useEffect(() => handBack, [handBack])
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.target === ref.current) {
      const press = ref.current.querySelector<HTMLButtonElement>('[data-default]:not(:disabled)')
      if (press) {
        e.preventDefault()
        press.click()
      }
      return
    }
    trapTab(e)
  }
  // Tab and Shift+Tab go round inside the window
  const trapTab = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !ref.current) return
    const all = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
    const first = all[0]
    const last = all[all.length - 1]
    const at = document.activeElement
    if (!first) e.preventDefault()
    else if (e.shiftKey && (at === first || at === ref.current)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && at === last) {
      e.preventDefault()
      first.focus()
    }
  }
  return (
    <div
      className="modal-scrim"
      data-state={closing ? 'closed' : 'open'}
      inert={closing}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className={`modal lg lg-thick lg-sheen lg-lens lg-window ${size ?? ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        tabIndex={-1}
        ref={ref}
        onKeyDown={onKeyDown}
      >
        <header className="modal-head">
          <h2 id="modal-title" className="display">
            {title}
          </h2>
          <button className="close-btn" onClick={onClose} aria-label="Close">
            <CloseGlyph size={18} />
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
  NOT_INVITED: 'This beta is invite-only. Play at codemas.aneeshiyer.com.',
}

/** Opens a clean, printable page of the question, for days without an uploaded PDF ("Save as PDF" works too). */
function printQuestion(q: Question) {
  const w = window.open('', '_blank', 'width=820,height=1000')
  if (!w) return
  const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)
  w.document.write(`<!doctype html><html><head><title>Codemas, Day ${q.day}</title>
<style>
  @page { margin: 22mm; }
  body { font: 15px/1.6 'Courier Prime', 'Courier New', monospace; color: #111; max-width: 680px; margin: 40px auto; padding: 0 24px; }
  h1 { font: 700 26px/1.2 system-ui, sans-serif; margin: 0 0 4px; }
  p.meta { font: 13px system-ui, sans-serif; color: #555; margin: 0 0 28px; }
  pre { font: inherit; font-size: 17px; letter-spacing: 0.08em; white-space: pre-wrap; word-break: break-word; line-height: 2.1; }
  .work { margin-top: 36px; border-top: 1px solid #bbb; padding-top: 8px; font: 12px system-ui, sans-serif; color: #888; height: 300px; }
</style></head><body>
<h1>${esc(q.title)}</h1>
<p class="meta">Codemas, Day ${q.day}, released ${esc(dayDateLabel(q.day))}</p>
<pre>${esc(parsePrompt(q.prompt).text)}</pre>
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
    <Modal title={meta?.title ?? `Day ${day}`} onClose={close}>
      <div className="clue-card">
        <p className="clue-text">{meta?.clue ?? 'This present is still being wrapped.'}</p>
      </div>
      {solve ? (
        <Solved score={solve.score} />
      ) : found ? (
        <p className="status-line">You’ve found this one. The clock is running.</p>
      ) : (
        <p className="status-line">The question is hidden somewhere out in the world. Follow the note to find it.</p>
      )}
      {(found || solve) && (
        <footer className="modal-foot">
          <button className="btn primary" onClick={() => open({ kind: 'question', day })} data-default>
            Open the question
          </button>
        </footer>
      )}
    </Modal>
  )
}

/** Answers typed but not sent yet, by day: closing the window (Escape in the box, say) doesn't throw them away. */
const drafts = new Map<number, string>()

/** The question itself, once its envelope has been found: the cipher, a printable copy, and the answer box. */
function QuestionModal({ day }: { day: number }) {
  const close = useGame((s) => s.closeModal)
  const solve = useGame((s) => s.solves[day])
  const recordSolve = useGame((s) => s.recordSolve)
  const toast = useGame((s) => s.toast)
  const date = useClock(1)
  const [question, setQuestion] = useState<Question | null>(null)
  const [guess, setGuess] = useState(() => drafts.get(day) ?? '')
  const [status, setStatus] = useState<'idle' | 'checking' | 'wrong' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [shake, setShake] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  // the typing grid, where the question has one, writes into the answer box
  const fromGrid = useCallback(
    (t: string) => {
      setGuess(t)
      drafts.set(day, t)
      setStatus((s) => (s === 'checking' ? s : 'idle'))
    },
    [day],
  )

  useEffect(() => {
    backend
      .getQuestion(day)
      .then(setQuestion)
      .catch((e: Error) =>
        setMessage(e.message === 'NOT_FOUND' ? 'Find this day’s envelope out in the world first.' : 'Couldn’t open the question. Try again in a moment.'),
      )
  }, [day])

  // the answer box arrives with the question: it takes focus then, unless the player has already moved it
  useEffect(() => {
    if (!question) return
    const at = document.activeElement
    if (!at || at === document.body || at.getAttribute('role') === 'dialog') inputRef.current?.focus({ preventScroll: true })
  }, [question])
  // a wrong guess remounts the box to replay the shake: keep typing in it
  useEffect(() => {
    if (shake) inputRef.current?.focus({ preventScroll: true })
  }, [shake])

  const elapsed = date.getTime() - releaseAt(day).getTime()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!guess.trim() || status === 'checking') return
    setStatus('checking')
    try {
      const r = await backend.submitAnswer(day, guess)
      if (r.correct) {
        drafts.delete(day)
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
    <Modal title={question?.title ?? `Day ${day}`} onClose={close} size="wide">
      {question ? (
        <>
          <div className="question-tools">
            {question.pdf ? (
              <a className="btn" href={question.pdf} target="_blank" rel="noreferrer">
                <PrintGlyph size={16} /> Download the PDF
              </a>
            ) : (
              <button className="btn" onClick={() => printQuestion(question)}>
                <PrintGlyph size={16} /> Print or save as PDF
              </button>
            )}
            <a href={REFERENCE_PDF} target="_blank" rel="noreferrer" className="btn">
              <DocGlyph size={16} /> Reference sheet
            </a>
          </div>
          <QuestionBody day={day} prompt={question.prompt} onGridText={fromGrid} />
        </>
      ) : (
        !message && <div className="loading-line">Opening the envelope…</div>
      )}

      {solve ? (
        <Solved score={solve.score} />
      ) : (
        question && (
          <form className="answer-row" onSubmit={submit}>
            <label className="sr-only" htmlFor="answer">Your answer</label>
            <input
              id="answer"
              ref={inputRef}
              key={shake}
              className={status === 'wrong' ? 'shake' : ''}
              value={guess}
              onChange={(e) => {
                setGuess(e.target.value)
                drafts.set(day, e.target.value)
                if (status !== 'checking') setStatus('idle')
              }}
              placeholder={question && parsePrompt(question.prompt).grid?.keywords ? 'Type both keywords' : 'Type the plaintext'}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={status === 'wrong'}
              aria-describedby="answer-status"
            />
            <button className="btn primary" type="submit" disabled={status === 'checking' || !guess.trim()}>
              {status === 'checking' ? 'Checking…' : 'Submit'}
            </button>
          </form>
        )
      )}
      {/* One live region, always there, whose text changes: a region inserted along with its text often isn't read out. */}
      <p id="answer-status" role="status" className={`answer-status ${status === 'wrong' ? 'retry' : 'error'}`}>
        {status === 'wrong' || status === 'error' || !question ? message : ''}
      </p>
      {!solve && elapsed > 0 && question && (
        <footer className="modal-foot">
          <span className="timer">
            Released {formatCountdown(elapsed)} ago. {worthNow(scoreFor(releaseAt(day), date))}
          </span>
        </footer>
      )}
    </Modal>
  )
}

/** What a solve is worth right now: 1,000 for solving, plus the speed bonus while any of it is left. */
function worthNow(points: number) {
  return points > 1000
    ? `Worth ${points.toLocaleString()} points now: 1,000 for solving, plus a bonus that drops a point a minute.`
    : `Worth ${points.toLocaleString()} points.`
}

function Solved({ score }: { score: number }) {
  return (
    <div className="solved-banner">
      <span className="solved-mark">
        <CheckGlyph size={16} />
      </span>
      <strong className="display">Solved</strong>
      <span className="pts">{score.toLocaleString()} points</span>
    </div>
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

function LeaderboardTable() {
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

function LeaderboardModal() {
  const close = useGame((s) => s.closeModal)
  return (
    <Modal title="Leaderboard" onClose={close} size="wide">
      <LeaderboardTable />
      <p className="fine">
        Every solve is worth 1,000 points, plus a speed bonus: 1,500 at the noon release, a point less each minute, gone after 25 hours.
      </p>
      <ul className="legend" aria-label="Badges">
        <li>⚡ First to solve a day</li>
        <li>🌅 Solved within an hour</li>
        <li>🧭 Found every site</li>
        <li>🎄 Solved all 12 days</li>
      </ul>
    </Modal>
  )
}

function BoardModal() {
  const close = useGame((s) => s.closeModal)
  const open = useGame((s) => s.openModal)
  return (
    <Modal title="How to play" onClose={close} size="wide">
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
      <div className="board-grid">
        <section>
          <h3>How it works</h3>
          <ol className="steps">
            <li>
              Every day from {dayDateLabel(1)} to {dayDateLabel(DAYS.length)}, a new present appears under the tree at{' '}
              <strong>noon Eastern</strong>.
            </li>
            <li>Open it. It holds either a cipher or a note pointing to where the cipher is hidden. Points start falling the moment it releases.</li>
            <li>Days 1 to 11 stand on their own, so solve them in any order. Day 12 brings them all together.</li>
            <li>Each solve grows a branch on the tree. Grow all 11 and climb to the star for the last present.</li>
            <li>Walk to the sites around the clock to reveal them on your map. Click a place you've been on the map to travel back there.</li>
          </ol>
        </section>
        <section>
          <h3>Controls</h3>
          <dl className="keys">
            <dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dt><dd>Walk</dd>
            <dt><kbd>Shift</kbd></dt><dd>Run</dd>
            <dt><kbd>Space</kbd></dt><dd>Jump</dd>
            <dt><kbd>E</kbd></dt><dd>Interact</dd>
            <dt><kbd>M</kbd></dt><dd>Map</dd>
            <dt><kbd>L</kbd></dt><dd>Leaderboard</dd>
            <dt><kbd>Esc</kbd></dt><dd>Free the mouse, then open the menu</dd>
          </dl>
          <a className="btn" href={REFERENCE_PDF} target="_blank" rel="noreferrer">
            <DocGlyph size={16} /> Open the reference sheet
          </a>
          <button className="btn" onClick={() => open({ kind: 'leaderboard' })}>
            <TrophyGlyph size={16} /> See the leaderboard
          </button>
        </section>
      </div>
    </Modal>
  )
}

function ProfileModal() {
  const close = useGame((s) => s.closeModal)
  return (
    <Modal title="Your codebuster" onClose={close} size="form">
      <ProfileForm submitLabel="Save" onDone={close} />
    </Modal>
  )
}

function windowFor(modal: NonNullable<WindowState>) {
  if (modal.kind === 'present') return <PresentModal key={modal.day} day={modal.day} />
  if (modal.kind === 'question') return <QuestionModal key={modal.day} day={modal.day} />
  if (modal.kind === 'leaderboard') return <LeaderboardModal />
  if (modal.kind === 'board') return <BoardModal />
  return <ProfileModal />
}

export function Modals() {
  const modal = useGame((s) => s.modal)
  const cinematic = useGame((s) => s.mode === 'cinematic')
  // the last window shown stays a moment after it closes, to animate out
  const [last, setLast] = useState(modal)
  if (modal && modal !== last) setLast(modal)
  const rendered = usePresence(!!modal, 140)
  // except into the cinematic (a solve): its contents change as it closes, and the camera takes the screen at once
  const shown = modal ?? (rendered && !cinematic ? last : null)
  if (!shown) return null
  return <Closing.Provider value={!modal}>{windowFor(shown)}</Closing.Provider>
}
