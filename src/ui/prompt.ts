/**
 * A question's prompt may start with a line asking for a typing grid (CipherGrid.tsx), which never reaches the
 * player:  #grid aristocrat | checkerboard | hill | nihilist   [keywords]
 */
export type GridKind = 'aristocrat' | 'checkerboard' | 'hill' | 'nihilist'
const KINDS: GridKind[] = ['aristocrat', 'checkerboard', 'hill', 'nihilist']

export type ParsedPrompt = {
  /** The prompt without its directive: what the PDF-less print and the plain view show. */
  text: string
  grid: { kind: GridKind; keywords: boolean } | null
  /** With a grid: the words before the ciphertext, and the ciphertext (the part after the first blank line). */
  intro: string
  cipher: string
}

export function parsePrompt(prompt: string): ParsedPrompt {
  const lines = prompt.split('\n')
  const m = /^#grid\s+(\w+)(.*)$/.exec(lines[0]?.trim() ?? '')
  if (!m) return { text: prompt, grid: null, intro: prompt, cipher: '' }
  const text = lines.slice(1).join('\n')
  const kind = m[1].toLowerCase() as GridKind
  const cut = text.indexOf('\n\n')
  if (!KINDS.includes(kind) || cut < 0) return { text, grid: null, intro: text, cipher: '' }
  return {
    text,
    grid: { kind, keywords: /\bkeywords\b/.test(m[2]) },
    intro: text.slice(0, cut).trim(),
    cipher: text.slice(cut + 2).trim(),
  }
}
