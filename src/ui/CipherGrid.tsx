/**
 * A typing grid under the ciphertext, the way the Codebusters practice frontends lay it out: one box under each
 * cipher letter, pair or number. It only helps the player write; nothing here knows the answer, which the server
 * checks. A question asks for one with a first line of its prompt, which never reaches the player:
 *   #grid aristocrat | checkerboard | hill | nihilist   [keywords]
 * `keywords`: the answer is something else (the keywords), so the grid doesn't fill the answer box.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { parsePrompt, type GridKind } from './prompt'

export { parsePrompt }

type Cell = { label: string; key: string | null }
type Group = Cell[]

/** Groups of cells to draw. Aristocrat: words of letters (keyed by letter, so a letter's boxes move together). */
function layout(kind: GridKind, cipher: string): Group[] {
  if (kind === 'aristocrat') {
    return cipher
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => [...w].map((c) => ({ label: c, key: /[A-Za-z]/.test(c) ? c.toUpperCase() : null })))
  }
  let n = 0
  const groups = cipher
    .split(/\n+|\s{2,}/)
    .map((g) => g.trim())
    .filter(Boolean)
  if (kind === 'hill') {
    // a pair of letters per group, one box per letter
    return groups.flatMap((g) => g.split(/\s+/)).map((pair) => [...pair].map((c) => ({ label: c, key: String(n++) })))
  }
  return groups.map((g) => g.split(/\s+/).map((t) => ({ label: t, key: String(n++) })))
}

const drafts = new Map<number, { values: Record<string, string>; keyword: string }>()

/** What the boxes spell, blanks as "_". Aristocrat keeps word breaks and punctuation. */
function spell(kind: GridKind, groups: Group[], values: Record<string, string>): string {
  const cell = (c: Cell) => (c.key === null ? c.label : values[c.key] || '_')
  if (kind === 'aristocrat') return groups.map((g) => g.map(cell).join('')).join(' ')
  return groups.map((g) => g.map(cell).join('')).join('')
}

export function CipherGrid({
  day,
  kind,
  cipher,
  keywords,
  onText,
  answerBox = true,
}: {
  day: number
  kind: GridKind
  cipher: string
  keywords: boolean
  onText: (text: string) => void
  /** False where there's no answer box under the grid (the plain page, signed out): the hint then says so. */
  answerBox?: boolean
}) {
  const groups = useMemo(() => layout(kind, cipher), [kind, cipher])
  const [values, setValues] = useState<Record<string, string>>(() => drafts.get(day)?.values ?? {})
  const [keyword, setKeyword] = useState(() => drafts.get(day)?.keyword ?? '')
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const typed = useRef(false)

  useEffect(() => {
    drafts.set(day, { values, keyword })
    // only once the player has typed in the grid: opening it never overwrites what's in the answer box
    if (typed.current && !keywords) onText(spell(kind, groups, values))
  }, [day, values, keyword, keywords, kind, groups, onText])

  const set = (key: string, v: string) => {
    typed.current = true
    setValues((old) => ({ ...old, [key]: v }))
  }
  const move = (i: number, d: number) => inputs.current[i + d]?.focus()

  const freq = useMemo(() => {
    if (kind !== 'aristocrat') return null
    const f: Record<string, number> = {}
    for (const c of cipher.toUpperCase()) if (c >= 'A' && c <= 'Z') f[c] = (f[c] ?? 0) + 1
    return f
  }, [kind, cipher])

  let idx = 0
  return (
    <div className={`cgrid cgrid-${kind}`}>
      <div className="cgrid-text" role="group" aria-label="Ciphertext with a box under each symbol">
        {groups.map((g, gi) => (
          <span className="cgrid-group" key={gi}>
            {g.map((c, ci) => {
              if (c.key === null)
                return (
                  <span className="cgrid-cell punct" key={ci} aria-hidden="true">
                    <span className="cgrid-label">{c.label}</span>
                  </span>
                )
              const i = idx++
              const key = c.key
              return (
                <label className={`cgrid-cell${focusKey === key && kind === 'aristocrat' ? ' same' : ''}`} key={ci}>
                  <span className="cgrid-label">{c.label}</span>
                  <input
                    ref={(el) => {
                      inputs.current[i] = el
                    }}
                    value={values[key] ?? ''}
                    aria-label={`Box ${i + 1}, cipher ${c.label}`}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    inputMode="text"
                    onFocus={(e) => {
                      setFocusKey(key)
                      e.currentTarget.select()
                    }}
                    onBlur={() => setFocusKey((k) => (k === key ? null : k))}
                    onChange={(e) => {
                      const ch = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-1)
                      set(key, ch)
                      if (ch) move(i, 1)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !values[key]) {
                        e.preventDefault()
                        move(i, -1)
                      } else if (e.key === 'ArrowRight') move(i, 1)
                      else if (e.key === 'ArrowLeft') move(i, -1)
                    }}
                  />
                </label>
              )
            })}
          </span>
        ))}
      </div>

      {freq && (
        <div className="cgrid-table-wrap">
          <table className="cgrid-table">
            <tbody>
              <tr>
                <th scope="row">Cipher</th>
                {[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((L) => (
                  <td key={L}>{L}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">Frequency</th>
                {[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((L) => (
                  <td key={L} className="num">
                    {freq[L] ?? ''}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Replacement</th>
                {[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((L) => (
                  <td key={L}>
                    {freq[L] ? (
                      <input
                        value={values[L] ?? ''}
                        aria-label={`Replacement for ${L}`}
                        autoComplete="off"
                        spellCheck={false}
                        onFocus={(e) => {
                          setFocusKey(L)
                          e.currentTarget.select()
                        }}
                        onBlur={() => setFocusKey((k) => (k === L ? null : k))}
                        onChange={(e) => set(L, e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1))}
                      />
                    ) : null}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {kind !== 'aristocrat' && (
        <label className="cgrid-key">
          <span>Key notes</span>
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder={kind === 'hill' ? 'Your key matrix, as you work it out' : 'Keywords you find'}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
      )}
      <p className="cgrid-hint">
        {!answerBox
          ? 'The boxes are for your working.'
          : keywords
          ? 'The boxes are for your working. Type both keywords in the answer box below.'
          : 'What you type here fills the answer box below. You can still edit it there before you submit.'}
      </p>
    </div>
  )
}

/** The question's words and ciphertext: a typing grid where the prompt asks for one, else the plain block. */
export function QuestionBody({
  day,
  prompt,
  onGridText,
  answerBox = true,
}: {
  day: number
  prompt: string
  onGridText: (t: string) => void
  answerBox?: boolean
}) {
  const p = useMemo(() => parsePrompt(prompt), [prompt])
  if (!p.grid) return <pre className="cipher">{p.text}</pre>
  return (
    <Fragment>
      <p className="question-intro">{p.intro}</p>
      <CipherGrid day={day} kind={p.grid.kind} cipher={p.cipher} keywords={p.grid.keywords} onText={onGridText} answerBox={answerBox} />
    </Fragment>
  )
}
