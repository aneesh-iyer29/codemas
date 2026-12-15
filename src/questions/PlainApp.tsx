/**
 * Codemas without the 3D world (/questions), for computers that can't run it: every released puzzle, the answer box,
 * the leaderboard and how to play. It is the same game underneath: the same accounts, the same database and the same
 * rules, so a day solved here is solved in the 3D world too, and the other way round. Answering here counts as
 * finding the day's gift (there's no world to search), so the game's own find_question and submit_answer take it.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { FIRST_SOLVE_POINTS, IS_LOCALHOST, backend, scoreFor } from '../lib/backend'
import { formatCountdown, now, useClock } from '../lib/clock'
import { DAYS, DATES_LABEL, EDITION, REFERENCE_PDF, SCHOOL_TIP, SIGNIN_LINE, currentDay, dayDateLabel, nextRelease, releaseAt } from '../lib/config'
import type { AuthUser, Profile } from '../lib/types'
import { parsePrompt, QuestionBody } from '../ui/CipherGrid'
import { CheckGlyph, DocGlyph, GoogleG, PrintGlyph } from '../ui/icons'
import { Legal } from '../ui/Legal'
import { BeforeYouStart, LeaderboardTable, ScoringNote } from '../ui/Shared'
import { loadPuzzles, syncClock, type Puzzle } from './data'
import { SetupForm } from './SetupForm'

/** Sign-in returns to the site's root (the address the auth server allows); index.html sends it back here. */
const AFTER_SIGN_IN = 'codemas:after-sign-in'
/** How long after a release the page keeps asking for the new day. */
const RELEASE_WINDOW = 10 * 60_000

type Tab = 'puzzles' | 'how' | 'leaderboard'
type View = { tab: Tab; day: number | null }

function readHash(): View {
  const h = location.hash.slice(1)
  const m = /^day-(\d{1,2})$/.exec(h)
  if (m) return { tab: 'puzzles', day: Number(m[1]) }
  if (h === 'how' || h === 'leaderboard') return { tab: h, day: null }
  return { tab: 'puzzles', day: null }
}

const SUBMIT_ERRORS: Record<string, string> = {
  RATE_LIMITED: 'Too many guesses in a minute. Take a breath and try again shortly.',
  NOT_RELEASED: 'This day isn’t out yet.',
  NO_ANSWER_SET: 'This puzzle isn’t ready yet. Check back soon.',
  NO_PROFILE: 'Pick a username first.',
  NOT_SIGNED_IN: 'Sign in again to answer.',
  NOT_INVITED: 'This beta is invite-only. Play at codemas.aneeshiyer.com.',
}

export function PlainApp() {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined)
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [solves, setSolves] = useState<Record<number, number>>({})
  const [puzzles, setPuzzles] = useState<Puzzle[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [signInError, setSignInError] = useState<string | null>(null)
  const [view, setView] = useState<View>(readHash)

  useEffect(() => {
    const on = () => setView(readHash())
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])

  // who's here: the backend's session, which a return from Google sets up from the address's ?code=
  useEffect(() => {
    let live = true
    backend.getUser().then((u) => {
      if (!live) return
      setUser(u)
      const q = new URLSearchParams(location.search)
      if (q.has('error')) {
        setSignInError(
          q.get('error') === 'access_denied' && !q.get('error_code')
            ? 'Google sign-in was cancelled. Press the button to try again.'
            : 'Sign-in didn’t finish. Try again, or use a personal Google account.',
        )
      } else if (q.has('code') && !u) {
        setSignInError('Sign-in didn’t finish. Try again, or use a personal Google account.')
      }
      if (q.has('code') || q.has('error')) history.replaceState(history.state, '', location.pathname + location.hash)
    })
    const off = backend.onAuthChange((u) => setUser(u))
    return () => {
      live = false
      off()
    }
  }, [])

  // their profile and solves, shared with the 3D game
  const userId = user?.id ?? null
  useEffect(() => {
    if (user === undefined) return
    if (!userId) {
      setProfile(null)
      setSolves({})
      return
    }
    let live = true
    setProfile(undefined)
    backend
      .getProfile()
      .then((p) => live && setProfile(p))
      .catch(() => live && setProfile(null))
    backend
      .mySolves()
      .then((s) => live && setSolves(Object.fromEntries(s.map((x) => [x.day, x.score]))))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [user, userId])

  // the puzzles: on load, when the reader changes (the beta shows its testers more), and when a day is released
  const load = useCallback(async () => {
    try {
      setPuzzles(await loadPuzzles())
      setLoadFailed(false)
    } catch {
      setLoadFailed(true)
    }
  }, [])
  useEffect(() => {
    void syncClock().then(load)
  }, [load, userId])

  const date = useClock(1)
  const day = currentDay(date)
  const have = puzzles?.length ? puzzles[puzzles.length - 1].day : 0
  // a day the clock says is out but the list doesn't have yet: ask again every few seconds until the server agrees,
  // for the first minutes after its release only (a reader the edition keeps out, a beta outsider, never gets it)
  const waiting = puzzles !== null && day > have && day <= DAYS.length && date.getTime() - releaseAt(day).getTime() < RELEASE_WINDOW
  // the beta shows its puzzles to its testers only (0012): anyone else gets an empty list once days are out
  const inviteOnly = EDITION === 'beta' && puzzles !== null && puzzles.length === 0 && day >= 1
  useEffect(() => {
    if (!waiting) return
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [waiting, load])

  const signedIn = !!user
  const elevenSolved = DAYS.filter((d) => d <= 11).every((d) => solves[d] !== undefined)
  const open = (d: number) => !!puzzles?.some((p) => p.day === d) && (d < 12 || (signedIn && elevenSolved))
  const latestOpen = [...DAYS].reverse().find(open) ?? null
  const selected = view.tab === 'puzzles' ? (view.day && view.day >= 1 && view.day <= DAYS.length ? view.day : latestOpen) : null

  async function signIn(name?: string) {
    setSignInError(null)
    if (backend.mode === 'supabase') sessionStorage.setItem(AFTER_SIGN_IN, JSON.stringify({ to: '/questions', at: Date.now() }))
    await backend.signIn(name)
  }

  return (
    <div className="plain">
      <header className="plain-head">
        <a className="plain-title" href="#">
          <h1 className="display">Codemas</h1>
          <p>Twelve Days of Codebusters, without the 3D world</p>
        </a>
        {user && profile && (
          <div className="plain-me">
            <span>
              Signed in as <strong>{profile.username}</strong>
            </span>
            <button type="button" className="link" onClick={() => void backend.signOut()}>
              Sign out
            </button>
          </div>
        )}
      </header>

      <nav className="plain-nav" aria-label="Sections">
        <a href={selected ? `#day-${selected}` : '#'} aria-current={view.tab === 'puzzles' ? 'page' : undefined}>
          Puzzles
        </a>
        <a href="#how" aria-current={view.tab === 'how' ? 'page' : undefined}>
          How to play
        </a>
        <a href="#leaderboard" aria-current={view.tab === 'leaderboard' ? 'page' : undefined}>
          Leaderboard
        </a>
      </nav>

      <main className="plain-card">
        {user && profile === null && (
          <section className="plain-setup" aria-labelledby="setup-title">
            <h2 id="setup-title" className="display">
              Pick a username
            </h2>
            <p className="muted">It goes on the leaderboard. You can choose your codebuster’s look later in the 3D world.</p>
            <SetupForm user={user} onSaved={setProfile} />
            {backend.mode === 'supabase' && (
              <p className="landing-legal">
                Signed in with the wrong account?{' '}
                <button type="button" className="link" onClick={() => void backend.signOut()}>
                  Use a different Google account
                </button>
              </p>
            )}
          </section>
        )}

        {view.tab === 'puzzles' && (
          <PuzzlesTab
            date={date}
            puzzles={puzzles}
            loadFailed={loadFailed}
            waiting={waiting}
            inviteOnly={inviteOnly}
            selected={selected}
            open={open}
            solves={solves}
            signedIn={signedIn}
            canAnswer={!!user && !!profile}
            elevenSolved={elevenSolved}
            onSolved={(d, score) => setSolves((s) => ({ ...s, [d]: score }))}
            signInSlot={
              user === null ? <SignIn onSignIn={signIn} error={signInError} /> : user && profile === undefined ? <div className="loading-line">Loading your progress…</div> : null
            }
          />
        )}
        {view.tab === 'how' && <HowTo />}
        {view.tab === 'leaderboard' && (
          <section aria-labelledby="board-title">
            <h2 id="board-title" className="display plain-h2">
              Leaderboard
            </h2>
            <p className="muted plain-lede">The same board as the 3D world, with solves from both.</p>
            <LeaderboardTable me={profile?.id} />
            <ScoringNote />
          </section>
        )}
      </main>

      <footer className="plain-foot">
        <p>
          Your computer can run 3D? <a href="/">Play Codemas in the snowy world</a>, where your solves carry over.
        </p>
        <Legal className="landing-legal" />
      </footer>
    </div>
  )
}

function PuzzlesTab({
  date,
  puzzles,
  loadFailed,
  waiting,
  inviteOnly,
  selected,
  open,
  solves,
  signedIn,
  canAnswer,
  elevenSolved,
  onSolved,
  signInSlot,
}: {
  date: Date
  puzzles: Puzzle[] | null
  loadFailed: boolean
  waiting: boolean
  inviteOnly: boolean
  selected: number | null
  open: (d: number) => boolean
  solves: Record<number, number>
  signedIn: boolean
  canAnswer: boolean
  elevenSolved: boolean
  onSolved: (day: number, score: number) => void
  signInSlot: React.ReactNode
}) {
  const next = nextRelease(date)
  const puzzle = selected ? (puzzles?.find((p) => p.day === selected) ?? null) : null
  return (
    <section aria-label="Puzzles">
      <ol className="day-strip" aria-label="Days">
        {DAYS.map((d) => {
          const released = releaseAt(d) <= date
          const solved = solves[d] !== undefined
          const label = `Day ${d}, ${dayDateLabel(d)}${solved ? ', solved' : open(d) ? '' : released ? ', locked' : ', not out yet'}`
          return (
            <li key={d}>
              {open(d) || (d === 12 && released) ? (
                <a href={`#day-${d}`} className={`day-tile ${solved ? 'solved' : ''}`} aria-current={d === selected ? 'page' : undefined} aria-label={label}>
                  <span className="n">{d}</span>
                  <span className="date">{solved ? <CheckGlyph size={13} strokeWidth={2.4} /> : dayDateLabel(d)}</span>
                </a>
              ) : (
                <span className="day-tile locked" aria-label={label}>
                  <span className="n">{d}</span>
                  <span className="date">{dayDateLabel(d)}</span>
                </span>
              )}
            </li>
          )
        })}
      </ol>
      {next && (
        <p className="next-line">
          Day {next.day} comes out {dayDateLabel(next.day)} at noon Eastern, in{' '}
          <span className="tnum">{formatCountdown(next.at.getTime() - date.getTime())}</span>.
        </p>
      )}

      {loadFailed && !puzzles ? (
        <p className="error">Couldn’t load the puzzles. Check your connection and reload the page.</p>
      ) : !puzzles ? (
        <div className="loading-line">Loading the puzzles…</div>
      ) : inviteOnly ? (
        <div className="plain-empty">
          <h2 className="display plain-h2">This beta is invite-only</h2>
          <p>
            Its puzzles are for testers. {signedIn ? 'This account isn’t on the list.' : 'Sign in with a tester account to see them.'} Everyone
            can play the real event at <a href="https://codemas.aneeshiyer.com/questions">codemas.aneeshiyer.com</a>.
          </p>
        </div>
      ) : selected === 12 && !open(12) && releaseAt(12) <= date ? (
        <div className="plain-empty">
          <h2 className="display plain-h2">Day 12</h2>
          <p>
            Day 12 brings the other eleven together. It opens once you’ve solved Days 1 to 11
            {signedIn ? (elevenSolved ? '.' : `: ${11 - DAYS.filter((d) => d <= 11 && solves[d] !== undefined).length} to go.`) : ', so sign in to play it.'}
          </p>
        </div>
      ) : puzzle ? (
        <Question key={puzzle.day} puzzle={puzzle} date={date} score={solves[puzzle.day]} canAnswer={canAnswer} onSolved={onSolved} />
      ) : selected && releaseAt(selected) <= date && selected < 12 ? (
        waiting ? (
          <div className="loading-line">Opening Day {selected}…</div>
        ) : (
          <p className="error">Couldn’t open Day {selected}. Reload the page in a moment.</p>
        )
      ) : selected && releaseAt(selected) > date ? (
        <div className="plain-empty">
          <h2 className="display plain-h2">Day {selected}</h2>
          <p>
            It comes out {dayDateLabel(selected)} at noon Eastern, the same moment it opens in the 3D world. This page shows it then,
            no reload needed.
          </p>
        </div>
      ) : (
        <div className="plain-empty">
          <h2 className="display plain-h2">The first cipher is on its way</h2>
          <p>
            A new Codebusters cipher comes out every day at noon Eastern, {DATES_LABEL}, 2026. Each one appears here the
            moment it opens in the 3D world, no reload needed.
          </p>
        </div>
      )}
      {signInSlot}
    </section>
  )
}

/** Answers typed but not sent yet, by day, so switching days doesn't throw them away. */
const drafts = new Map<number, string>()

function Question({
  puzzle,
  date,
  score,
  canAnswer,
  onSolved,
}: {
  puzzle: Puzzle
  date: Date
  score: number | undefined
  canAnswer: boolean
  onSolved: (day: number, score: number) => void
}) {
  const { day } = puzzle
  const [guess, setGuess] = useState(() => drafts.get(day) ?? '')
  const [status, setStatus] = useState<'idle' | 'checking' | 'wrong' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [shake, setShake] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const keywords = !!parsePrompt(puzzle.prompt).grid?.keywords
  const fromGrid = useCallback(
    (t: string) => {
      setGuess(t)
      drafts.set(day, t)
      setStatus((s) => (s === 'checking' ? s : 'idle'))
    },
    [day],
  )
  useEffect(() => {
    if (shake) inputRef.current?.focus({ preventScroll: true })
  }, [shake])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!guess.trim() || status === 'checking') return
    setStatus('checking')
    try {
      // no world to search here: answering counts as finding the gift, so the game's rules take the answer as-is
      await backend.findQuestion(day)
      const r = await backend.submitAnswer(day, guess)
      if (r.correct) {
        drafts.delete(day)
        setStatus('idle')
        setMessage(
          r.first
            ? `Solved, and you're the first! +${(r.score ?? 0).toLocaleString()} points, with ${FIRST_SOLVE_POINTS} for solving it first.`
            : `Solved! +${(r.score ?? 0).toLocaleString()} points.`,
        )
        onSolved(day, r.score ?? 0)
      } else {
        setStatus('wrong')
        setMessage('Not quite. Keep going.')
        setShake((n) => n + 1)
      }
    } catch (err) {
      setStatus('error')
      setMessage(SUBMIT_ERRORS[(err as Error).message] ?? 'Couldn’t check that. Try again.')
    }
  }

  const elapsed = date.getTime() - releaseAt(day).getTime()
  const worth = scoreFor(releaseAt(day), now())
  return (
    <article className="plain-question" aria-labelledby="q-title">
      <h2 id="q-title" className="display plain-h2">
        {puzzle.title}
      </h2>
      <div className="question-tools">
        {puzzle.pdf ? (
          <a className="btn" href={puzzle.pdf} target="_blank" rel="noreferrer">
            <PrintGlyph size={16} /> Open the PDF
          </a>
        ) : (
          <button className="btn" onClick={() => print()}>
            <PrintGlyph size={16} /> Print this page
          </button>
        )}
        <a href={REFERENCE_PDF} target="_blank" rel="noreferrer" className="btn">
          <DocGlyph size={16} /> Reference sheet
        </a>
      </div>
      <QuestionBody day={day} prompt={puzzle.prompt} onGridText={fromGrid} answerBox={canAnswer && score === undefined} />

      {score !== undefined ? (
        <div className="solved-banner">
          <span className="solved-mark">
            <CheckGlyph size={16} />
          </span>
          <strong className="display">Solved</strong>
          <span className="pts">{score.toLocaleString()} points</span>
        </div>
      ) : (
        canAnswer && (
          <form className="answer-row" onSubmit={submit}>
            <label className="sr-only" htmlFor="answer">
              Your answer
            </label>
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
              placeholder={keywords ? 'Type both keywords' : 'Type the plaintext'}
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
      {/* one live region, always there, whose text changes */}
      <p id="answer-status" role="status" className={`answer-status ${status === 'wrong' ? 'retry' : status === 'error' ? 'error' : ''}`}>
        {message}
      </p>
      {score === undefined && elapsed > 0 && (
        <p className="timer-line">
          Out for {formatCountdown(elapsed)}.{' '}
          {worth > 1000 ? `Worth ${worth.toLocaleString()} points now: 1,000 for solving, plus a bonus that drops a point a minute.` : 'Worth 1,000 points.'}
        </p>
      )}
    </article>
  )
}

function SignIn({ onSignIn, error }: { onSignIn: (name?: string) => Promise<void>; error: string | null }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [name, setName] = useState('tester')
  // back from Google through the back/forward cache: the button would still say it's opening Google
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(false)
    }
    addEventListener('pageshow', onShow)
    return () => removeEventListener('pageshow', onShow)
  }, [])
  const go = async (n?: string) => {
    setBusy(true)
    setErr(null)
    try {
      await onSignIn(n)
    } catch {
      setErr('Sign-in didn’t work. Try again.')
      setBusy(false)
    }
  }
  const localLogin = backend.mode === 'local' && IS_LOCALHOST
  return (
    <section className="plain-signin" aria-labelledby="signin-title">
      <h2 id="signin-title" className="plain-h3">
        Sign in to answer
      </h2>
      <p>Your solves and score are shared with the 3D world, under the same Google account.</p>
      {localLogin ? (
        <form
          className="local-login"
          onSubmit={(e) => {
            e.preventDefault()
            void go(name)
          }}
        >
          <label className="field">
            <span>Test player</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoComplete="off" spellCheck={false} />
          </label>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Logging in…' : 'Log in'}
          </button>
        </form>
      ) : (
        <button className="btn google" disabled={busy} onClick={() => void go()}>
          {backend.mode !== 'local' && <GoogleG />}
          {busy ? 'Opening Google…' : backend.mode === 'local' ? 'Enter the demo' : 'Sign in with Google'}
        </button>
      )}
      {(err ?? error) && (
        <p className="error" role="alert">
          {err ?? error}
        </p>
      )}
      {!localLogin && <p className="landing-legal">{`${SIGNIN_LINE} ${SCHOOL_TIP}`}</p>}
    </section>
  )
}

function HowTo() {
  return (
    <section aria-labelledby="how-title">
      <h2 id="how-title" className="display plain-h2">
        How to play
      </h2>
      <BeforeYouStart />
      <div className="board-grid">
        <section>
          <h3>How it works</h3>
          <ol className="steps">
            <li>
              Every day from {dayDateLabel(1)} to {dayDateLabel(DAYS.length)}, a new cipher comes out at <strong>noon Eastern</strong>,
              here and in the 3D world at the same moment.
            </li>
            <li>
              Pick the day above the puzzle, crack the cipher and type the plaintext (or the keywords, when the puzzle asks for them)
              into the answer box. Capitals, spaces and punctuation don’t matter.
            </li>
            <li>Points start falling the moment a day comes out. Wrong guesses cost nothing, up to 10 a minute.</li>
            <li>Days 1 to 11 stand on their own, so solve them in any order. Day 12 brings them all together and opens once you’ve solved the other eleven.</li>
            <li>
              Most ciphers come with a grid of boxes for your working. What you type there fills the answer box, and you can still
              edit it before you submit.
            </li>
          </ol>
        </section>
        <section>
          <h3>One game, two ways in</h3>
          <p className="plain-p">
            This page is the same game as the 3D world: the same Google sign-in, puzzles, scores and leaderboard. Solve a day
            here and it’s solved there too, so you can switch between them any time.
          </p>
          <p className="plain-p">In the 3D world you track down each day’s gift before you can open it. Here, every released day is ready to read.</p>
          <a className="btn" href={REFERENCE_PDF} target="_blank" rel="noreferrer">
            <DocGlyph size={16} /> Open the reference sheet
          </a>
        </section>
      </div>
    </section>
  )
}
