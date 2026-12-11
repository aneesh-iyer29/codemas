/**
 * House names (gingerbread.md §3.9, build-gingerbread.md change 4): instant feedback in the name sheet.
 * save_gingerbread (0007_gingerbread.sql) makes the same checks in the same order, with the same patterns written the
 * same way (tests/gingerbread/db.sql runs a corpus of names through both and compares), so a name this allows is one
 * the server takes:
 * 1. at most 256 characters as sent, then 1 to 32 after cleanName (NFKC, so fancy and full-width letters are the plain
 *    letters they look like);
 * 2. nothing like a link;
 * 3. only Latin letters, digits, spaces and ' - . , ! & ?, and at least one letter;
 * 4. no word that begins with a term of public.banned_terms (terms.ts holds the seed's list), matched as the server
 *    matches it.
 * This file's obscenity matcher (src/lib/moderation.ts doesn't export its own) also catches words that list leaves out.
 *
 * Words, here and on the server: the name folded (accents off, lower case) and split on everything but letters and
 * digits; each run of one- and two-letter words joined, so spaced-out letters ('f u c k', 'fu ck') make one word again;
 * and each word or run also joined with the next, so a letter split off ('f uck', 'fuc k') or a word cut in two comes
 * back; and each run of the split's pieces is joined too ('g rin c hy'). A letter that reads two ways is read both ways,
 * one reading at a time: ß as ss and as b, þ as t and as p, æ as a and as ae, and ! as a space and as i after a letter
 * or digit. Digits read as leetspeak (normalize_handle's, with 9 and 6 as g), and come off a word's start too, with
 * ALLOW's words in leetspeak ('D1ckens1'). A word or pair is refused when it begins with a term, each letter as often
 * as you like ('fuuuck', 'fuckers'), once a run of ALLOW's innocent words ('Dickens', 'Penistone') is taken off its
 * start, or when a term begins inside that run and runs past it; a run of pieces only when it is a term, with an ending
 * or not ('B Itc Hed' is refused, 'A T Watson' and 'A T Water' pass). Only the start counts: a term inside a word
 * ('Scunthorpe', 'Essex', 'therapist') never does.
 */
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity'
import { LIMITS, cleanName } from './format'
import { BANNED } from './terms'

const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers })

/** A Latin letter: ASCII and the accented letters of Latin-1 and Latin Extended-A. */
const L = 'A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u017F'
/**
 * Letters, digits, spaces and ' - . , ! & ? (gingerbread.md §3.9). The letters are Latin only: the word checks read
 * only Latin letters, and the plates' fonts draw them. The server allows the same characters (sql.test.ts).
 */
export const ALLOWED = new RegExp(`^[${L}0-9 '\\-.,!&?]+$`)
/** At least one letter: a name of only digits and marks reads as nothing on a plate. */
export const LETTER = new RegExp(`[${L}]`)
/** Domain endings for the spaced-out forms ('example . com', 'example dot com'). */
const TLD = 'com|net|org|io|gg|xyz|co|me|tv|app|dev|site|club|ru|ly|uk|us|info|biz|link|shop|store|online|live|xxx'
/** No letter, digit or underscore after or before: JavaScript's \b, written out because Postgres's \M and \y count
 * accented letters as word characters ('evil. comé' would pass there). */
const END = '(?![A-Za-z0-9_])'
const START = '(?<![A-Za-z0-9_])'
/**
 * Anything like a link or an address: a dot between a letter or digit and a letter ('t.me', 'bit.ly', 'example.c0m'),
 * a dot after a space ('example .com'), a dot and a space before a domain ending ('example. com'), 'dot com', an @,
 * 'http:' and 'www.'. Spaces are plain ones: cleanName has made every other space one, or left a character that
 * ALLOWED refuses.
 */
export const LINK = new RegExp(`https?:|www\\.|@|[${L}0-9]\\.[${L}]|(^| )\\. *[${L}]|\\. +(${TLD})${END}|${START}dot *(${TLD})${END}`, 'i')

/** ß, þ and æ: the letters that read two ways (READINGS). The fold keeps them, and makes Þ and Æ the small ones. */
const SZ = String.fromCharCode(0xdf)
const TH = String.fromCharCode(0xfe)
const AE = String.fromCharCode(0xe6)
/** Accented letters that NFKD leaves whole, and the plain letters they're read as (Þ and Æ as þ and æ, for READINGS). */
export const FOLD_FROM = String.fromCharCode(
  // Æ Ð Ø Þ ð ø Đ đ Ħ ħ ı ĸ Ł ł Ŋ ŋ Œ œ Ŧ ŧ
  0xc6, 0xd0, 0xd8, 0xde, 0xf0, 0xf8, 0x110, 0x111, 0x126, 0x127, 0x131, 0x138, 0x141, 0x142, 0x14a, 0x14b, 0x152, 0x153,
  0x166, 0x167,
)
export const FOLD_TO = `${AE}do${TH}doddhhikllnnoott`
/** Each way ß, þ and æ read, in the server's order: every choice of one for each makes a reading. */
export const READINGS: readonly (readonly [string, readonly string[]])[] = [
  [SZ, ['ss', 'b']],
  [TH, ['t', 'p']],
  [AE, ['a', 'ae']],
]
/** The combining marks NFKD splits accents into, U+0300 to U+036F. */
const MARKS = new RegExp(`[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`, 'g')
/** normalize_handle's leetspeak for digits (0001), with 9 and 6 as g: any other digit is dropped. */
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '6': 'g' }

/** A name as the word checks read it: NFKC, accents off, lower case, with ß, þ and æ kept for READINGS. */
export function foldName(name: string): string {
  const s = name.normalize('NFKC').normalize('NFKD')
  let out = ''
  for (const ch of s) {
    const i = FOLD_FROM.indexOf(ch)
    out += i >= 0 ? FOLD_TO[i] : ch
  }
  return out.replace(MARKS, '').toLowerCase()
}

/** A ! read as i: after a letter or digit ('b!tch', 'naz!'). Each reading is also read with ! as a space. */
export const BANG = /([a-z0-9])!/g

/** A folded name read every way: each choice for ß, þ and æ, each with ! as a space and as i after a letter or digit. */
export function nameReadings(folded: string): string[] {
  let out = [folded]
  for (const [ch, ways] of READINGS) out = out.flatMap((r) => ways.map((w) => r.replaceAll(ch, w)))
  return [...new Set(out.flatMap((r) => [r, r.replace(BANG, '$1i')]))]
}

/** A reading's words: each word, and each run of one- and two-character words joined, in order; no empty ones. */
function readingWords(reading: string): string[] {
  const out: string[] = []
  let run = ''
  for (const tok of [...reading.split(/[^a-z0-9]+/), '']) {
    if (tok.length >= 1 && tok.length <= 2) {
      run += tok
      continue
    }
    // a longer word (or the end) closes the run of short ones
    if (run) out.push(run)
    if (tok) out.push(tok)
    run = ''
  }
  return out
}

/** A word as the terms meet it: its digits read as leetspeak. */
const leet = (w: string) => w.replace(/[0-9]/g, (d) => LEET[d] ?? '')

/**
 * What the checks test, as written, over every reading of the name, each with a letter: `words`, each word and run of
 * short ones; `pairs`, each joined with the next in the same reading ('f uck', 'fuc k'); `runs`, each run of the
 * reading's pieces joined, one piece or more in order ('g rin c hy', 'ye gr in ch y inn').
 */
export function nameWords(name: string): { words: string[]; pairs: string[]; runs: string[] } {
  const words = new Set<string>()
  const pairs = new Set<string>()
  const runs = new Set<string>()
  for (const r of nameReadings(foldName(name))) {
    const ws = readingWords(r)
    ws.forEach((w, i) => {
      if (/[a-z]/.test(w)) words.add(w)
      const pair = i > 0 ? ws[i - 1] + w : ''
      if (/[a-z]/.test(pair)) pairs.add(pair)
    })
    const toks = r.split(/[^a-z0-9]+/).filter(Boolean)
    for (let i = 0; i < toks.length; i++)
      for (let j = i + 1; j <= toks.length; j++) {
        const run = toks.slice(i, j).join('')
        if (/[a-z]/.test(run)) runs.add(run)
      }
  }
  return { words: [...words], pairs: [...pairs], runs: [...runs] }
}

/**
 * What a term's letter also matches as, in termPattern (save_gingerbread's same table, sql.test.ts): rn for m, vv for w.
 * Not ph for f or q for g ('Phuket', 'Niqab'), l for i, s for z or a last -i, -ey or -ee for y ('hello', 'nasi',
 * 'horning').
 */
export const SWAPS: Readonly<Record<string, string>> = { m: '(m|rn)', w: '(w|vv)' }
/**
 * The server's test of a word against a term (save_gingerbread): the word begins with it, each letter repeated or not
 * and as SWAPS has it, and a last y may be ie ('-ies', '-ier').
 */
export const termPattern = (term: string) =>
  new RegExp(`^${[...term].map((c) => `${SWAPS[c] ?? c}+`).join('').replace(/y\+$/, '(y+|ie)')}`)
const TERMS = BANNED.map(termPattern)
/**
 * The terms as save_gingerbread compiles them, from termPattern's: `start`, one pattern a word or pair may not begin
 * with; `whole`, one a run of pieces may not be: a term, with an ending or not (WHOLE_ENDINGS), or a term with an
 * ending after its last letter written once (ONCE_ENDINGS). 'G Rin Chys', 'B Itc Hed', 'B Itc Hies' and 'T Watt' are
 * refused; 'A T Watts', 'A T Watson' and 'A T Water' pass.
 */
/** Endings a run of pieces may not have after a term. Not er, so 'A T Water' and 'J S Hitter' pass. */
export const WHOLE_ENDINGS = 'ing|ed|ers|head|heads|y'
/** Endings a run of pieces may not have after a term written with its last letter once: plurals, and y's forms. */
export const ONCE_ENDINGS = 's|es|ies|ied'
const PATTERNS = new WeakMap<readonly RegExp[], { start: RegExp; whole: RegExp }>()
export function namePatterns(terms: readonly RegExp[]): { start: RegExp; whole: RegExp } {
  let out = PATTERNS.get(terms)
  if (!out) {
    const all = terms.map((re) => re.source.slice(1))
    const once = all.map((t) => t.replace(/\(y\+\|ie\)$/, 'y+').replace(/\+$/, '').replace(/y$/, '(y|ie)'))
    // (no terms: nothing is refused, as the server's patterns are null then)
    out = terms.length
      ? {
          start: new RegExp(`^(${all.join('|')})`),
          whole: new RegExp(`^((${all.join('|')})(${WHOLE_ENDINGS})?|(${once.join('|')})(${ONCE_ENDINGS}))$`),
        }
      : { start: /(?!)/, whole: /(?!)/ }
    PATTERNS.set(terms, out)
  }
  return out
}
/**
 * Innocent words that begin with a term, which a house may well be named after: a run of these at the start of a word
 * is taken off before the terms meet it, so 'Dickens' passes and a term glued on after it doesn't (nor one begun inside
 * the run: meetsWord). Negroni, Heiligabend and Booberry are refused like any word that begins with a term. The server
 * holds the same pattern (sql.test.ts).
 */
export const ALLOW = /^(beanery|chinking|dickens|dickins|dickory|penistone|shiitake|shitake)+/
/** Each letter's leetspeak digits, LEET backwards ('g': '69'). */
const LEET_OF: Record<string, string> = {}
for (const [d, c] of Object.entries(LEET)) LEET_OF[c] = (LEET_OF[c] ?? '') + d
/**
 * ALLOW's words and digits, in any mix, taken off the start of a word as written ('Dickens1' + a term, '1' + a term),
 * each of the words' letters also as its leetspeak digit ('D1ckens1' + a term).
 */
export const LEAD = new RegExp(
  ALLOW.source.replace(/[a-z]/g, (c) => (LEET_OF[c] ? `[${c}${LEET_OF[c]}]` : c)).replace(/\)\+$/, '|[0-9])+'),
)
/** Words the obscenity matcher refuses that a house may well be named after (here only): taken off before it looks. */
const INNOCENT = /^(assort|cumin)/
/** The most characters a name may have as sent, before cleanName: longer is refused before any other check. */
export const NAME_RAW_MAX = 256

export const NAME_EMPTY = 'Give your house a name.'
export const NAME_LONG = `At most ${LIMITS.name} characters.`
export const NAME_BLOCKED = 'Try a different name.'
export const NAME_CHARS = "Use letters, numbers and ' - . , ! & ? only."
export const NAME_LETTER = 'Use at least one letter.'

/**
 * Whether a word, pair or run (as written) meets `re`, as save_gingerbread tests it: read with its leetspeak, as it is
 * and again with LEAD taken off first. Neither may meet it once the run of innocent words it begins with (ALLOW) is
 * taken off, nor, with `inside`, where it begins inside that run if no match begun there fits inside it ('Dickens' +
 * 'hit'). A pair goes without: its second word is a word of its own ('Penistone Grove', 'Dickens Hitchcock Hall').
 */
function meetsWord(w: string, re: RegExp, inside = true): boolean {
  for (const h of [leet(w), leet(w.replace(LEAD, ''))]) {
    const run = h.length - h.replace(ALLOW, '').length
    if (re.test(h.slice(run))) return true
    if (inside) for (let p = 0; p < run; p++) if (re.test(h.slice(p)) && !re.test(h.slice(p, run))) return true
  }
  return false
}

/**
 * The checks, in the server's order, with `terms` for public.banned_terms and (here only) the obscenity matcher, which
 * tests each word but never a pair (it would refuse 'Pine Grove'). Words and pairs may not begin with a term, and runs
 * of pieces may not be one, so 'Mole's Tavern' and 'J S Hitchcock' pass and 'Ye Gr In Ch Y Inn' doesn't.
 */
function problem(raw: string, terms: readonly RegExp[], obscene: boolean): string | null {
  if ([...raw].length > NAME_RAW_MAX) return NAME_LONG
  const name = cleanName(raw)
  if (!name) return NAME_EMPTY
  if ([...name].length > LIMITS.name) return NAME_LONG
  if (LINK.test(name)) return NAME_BLOCKED
  if (!ALLOWED.test(name)) return NAME_CHARS
  if (!LETTER.test(name)) return NAME_LETTER
  const { start, whole } = namePatterns(terms)
  const { words, pairs, runs } = nameWords(name)
  for (const w of words) {
    if (meetsWord(w, start)) return NAME_BLOCKED
    const rest = leet(w).replace(ALLOW, '').replace(INNOCENT, '')
    if (obscene && rest !== '' && matcher.hasMatch(rest)) return NAME_BLOCKED
  }
  if (pairs.some((w) => meetsWord(w, start, false))) return NAME_BLOCKED
  return runs.some((w) => meetsWord(w, whole)) ? NAME_BLOCKED : null
}

/** The problem with a house name, or null when it's fine. Never names the word it caught. */
export const houseNameProblem = (raw: string) => problem(raw, TERMS, true)

/**
 * What save_gingerbread answers for a name: these checks without the obscenity matcher, as its codes (null when it
 * takes the name). `terms` stands for public.banned_terms, each through termPattern (the seed's by default).
 */
export function serverNameCode(raw: string, terms: readonly RegExp[] = TERMS): 'BAD_NAME' | 'NAME_NOT_ALLOWED' | null {
  const p = problem(raw, terms, false)
  return p === null ? null : p === NAME_BLOCKED ? 'NAME_NOT_ALLOWED' : 'BAD_NAME'
}
