/**
 * House names (gingerbread.md §3.9, build-gingerbread.md change 4): instant feedback in the name sheet.
 * save_gingerbread (0007_gingerbread.sql) makes the same checks in the same order, with the same patterns written the
 * same way (tests/gingerbread/db.sql runs a corpus of names through both and compares), so a name this allows is one
 * the server takes:
 * 1. the length, after cleanName (NFKC, so fancy and full-width letters are the plain letters they look like);
 * 2. nothing like a link;
 * 3. only Latin letters, digits, spaces and ' - . , ! & ?, and at least one letter;
 * 4. no word of public.banned_terms (terms.ts holds the seed's list), matched as the server matches it.
 * This file's obscenity matcher (src/lib/moderation.ts doesn't export its own) also catches words that list leaves out.
 *
 * Words, here and on the server: the name folded (accents off, lower case) and split on everything but letters and
 * digits; in a word with letters, digits read as leetspeak (normalize_handle's); and each run of one- and two-letter
 * words joined, so spaced-out letters ('f u c k', 'fu ck') make one word again. Whole words only: a word inside
 * another ('Scunthorpe', 'Glass Cottage') never counts, and neither does a word made by joining two ('Pine Grove').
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

/** Accented letters that NFKD leaves whole, and the plain letters they're read as (ß is read as ss before this). */
export const FOLD_FROM = String.fromCharCode(
  // Æ Ð Ø Þ æ ð ø þ Đ đ Ħ ħ ı ĸ Ł ł Ŋ ŋ Œ œ Ŧ ŧ
  0xc6, 0xd0, 0xd8, 0xde, 0xe6, 0xf0, 0xf8, 0xfe, 0x110, 0x111, 0x126, 0x127, 0x131, 0x138, 0x141, 0x142, 0x14a, 0x14b,
  0x152, 0x153, 0x166, 0x167,
)
export const FOLD_TO = 'adotadotddhhikllnnoott'
/** The combining marks NFKD splits accents into, U+0300 to U+036F. */
const MARKS = new RegExp(`[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`, 'g')
/** normalize_handle's leetspeak for digits (0001): any other digit is dropped. */
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b' }

/** A name as the word checks read it: NFKC, ß as ss, accents off, lower case. */
export function foldName(name: string): string {
  const s = name.normalize('NFKC').replace(/ß/g, 'ss').normalize('NFKD')
  let out = ''
  for (const ch of s) {
    const i = FOLD_FROM.indexOf(ch)
    out += i >= 0 ? FOLD_TO[i] : ch
  }
  return out.replace(MARKS, '').toLowerCase()
}

/** The words the checks test, each read with its leetspeak: every word with a letter, and every run of short words. */
export function nameWords(name: string): string[] {
  const out: string[] = []
  const add = (w: string) => {
    if (/[a-z]/.test(w)) out.push(w.replace(/[0-9]/g, (d) => LEET[d] ?? ''))
  }
  let run = ''
  for (const tok of [...foldName(name).split(/[^a-z0-9]+/), '']) {
    if (tok.length >= 1 && tok.length <= 2) {
      run += tok
      continue
    }
    // a longer word (or the end) closes the run of short ones
    add(run)
    add(tok)
    run = ''
  }
  return out
}

/** The server's test of a word against a term (save_gingerbread): the whole word, letters repeated, maybe -s or -es. */
export const termPattern = (term: string) => new RegExp(`^${term.replace(/(.)/g, '$1+')}(e?s)?$`)
const TERMS = BANNED.map(termPattern)
/** Words the obscenity matcher refuses that a house may well be named after. */
const INNOCENT = /^(assort|cumin|dickins)/

export const NAME_EMPTY = 'Give your house a name.'
export const NAME_LONG = `At most ${LIMITS.name} characters.`
export const NAME_BLOCKED = 'Try a different name.'
export const NAME_CHARS = "Use letters, numbers and ' - . , ! & ? only."
export const NAME_LETTER = 'Use at least one letter.'

/** The checks, in the server's order, with `terms` for public.banned_terms and (here only) the obscenity matcher. */
function problem(raw: string, terms: readonly RegExp[], obscene: boolean): string | null {
  const name = cleanName(raw)
  if (!name) return NAME_EMPTY
  if ([...name].length > LIMITS.name) return NAME_LONG
  if (LINK.test(name)) return NAME_BLOCKED
  if (!ALLOWED.test(name)) return NAME_CHARS
  if (!LETTER.test(name)) return NAME_LETTER
  for (const w of nameWords(name)) {
    if (terms.some((re) => re.test(w)) || (obscene && !INNOCENT.test(w) && matcher.hasMatch(w))) return NAME_BLOCKED
  }
  return null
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
