/**
 * A corpus of house names for the parity check between moderation.ts and save_gingerbread: db.sql sends each to the
 * server with a body it refuses and compares the answer with serverNameCode's (BAD_HOUSE when the name passes), and
 * sql.test.ts checks db.sql holds what this makes now. Run while db.sql has added MADE_UP to public.banned_terms.
 */
import { BANNED } from '../../src/features/gingerbread/terms.ts'
import { serverNameCode, termPattern } from '../../src/features/gingerbread/moderation.ts'
import { SAMPLES } from '../../src/features/gingerbread/demo.ts'

/** Two made-up words db.sql adds to public.banned_terms for the corpus, so most word cases spell nothing rude. */
export const MADE_UP = ['grinchy', 'bossy'] as const
const TERMS = [...BANNED, ...MADE_UP].map(termPattern)

const ch = (...cps: number[]) => String.fromCodePoint(...cps)

/** Code points tried one at a time between two letters, 'A' + c + 'B'. */
export const RANGES: readonly (readonly [number, number])[] = [
  [0x1, 0x31ff],
  [0xff00, 0xffef],
  [0x1d400, 0x1d7ff],
  [0x1f100, 0x1f1ff],
  [0xe0000, 0xe007f],
]

const letter = (c: ReturnType<typeof serverNameCode>) => (c === null ? 'n' : c === 'BAD_NAME' ? 'b' : 'x')

/** The server's answers for RANGES in order, run-length coded: n (takes it), b (BAD_NAME), x (NAME_NOT_ALLOWED). */
export function rangeCodes(): string {
  let out = ''
  let prev = ''
  let n = 0
  for (const [a, b] of RANGES) {
    for (let cp = a; cp <= b; cp++) {
      const c = letter(serverNameCode('A' + ch(cp) + 'B', TERMS))
      if (c === prev) n++
      else {
        if (n) out += prev + n
        prev = c
        n = 1
      }
    }
  }
  return out + prev + n
}

export const rot13 = (s: string) =>
  s.replace(/[A-Za-z]/g, (c) => {
    const base = c <= 'Z' ? 65 : 97
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base)
  })

/** The corpus. rot: a name with one of the seed's terms in it, kept in db.sql ROT13'd so the file doesn't spell it out. */
export function corpus(): { name: string; rot: boolean }[] {
  const out: { name: string; rot: boolean }[] = []
  const add = (name: string, rot = false) => out.push({ name, rot })
  // links, spelled out every way the rule knows, and the characters after them
  for (const t of ['com', 'xxx', 'COM']) {
    for (const f of [`Shop.${t}`, `Shop .${t}`, `Shop. ${t}`, `Shop . ${t}`, `Shop dot ${t}`, `Shop dot${t}`, `Shopdot ${t}`, `Shop DOT ${t}`]) {
      for (const a of ['', ' Hut', 'e', 'é', '1', '_', '-x']) add(f + a)
    }
  }
  for (const p of ['www.', 'WWW.', 'www', 'http:', 'https:', 'HTTPS:', 'http', 'ftp:', '@', ' @ ']) {
    add(p + 'Hut')
    add('Hut ' + p)
  }
  for (const n of ['A.B', 'a.é', 'é.a', '1.a', 'a.1', 'Mr. Ed', 'Mr.Ed', 'St. Nick', 'Cabin 2.0', '.Hut', '. Hut', 'Hut.', 'Hut .', 'Hut . Inn']) add(n)
  for (const n of ['...', 'Hut...', 'A. B. C.', 'J.R.R. Hut', 'No. 5', 'v.2 Hut', 'Polka Dot Cottage', 'Dot Com Hut', 'Dotcom', 'Sweet dot']) add(n)
  // at least one letter
  for (const n of ['!!!', '2024', '- -', '?', '12 34', "''", '&', '0', '1st Hut', 'Hut 1', '4 2', ' . ', 'Cabin 455']) add(n)
  // lengths, NFKC and spaces
  for (const n of ['é'.repeat(32), 'é'.repeat(33), 'ſ'.repeat(32), 'Ā'.repeat(33), 'Ĳ'.repeat(16), 'Ĳ'.repeat(17), 'x'.repeat(32), 'x'.repeat(33)]) add(n)
  add('e' + ch(0x301).repeat(3))
  add(ch(0x1d400 + 6) + [...'rinchy'].map((c) => ch(0x1d41a + c.charCodeAt(0) - 97)).join('') + ' Hut')
  add(ch(0xff27) + [...'rinchy'].map((c) => ch(0xff41 + c.charCodeAt(0) - 97)).join('') + ' Inn')
  add(ch(0x262, 0x280, 0x26a, 0x274, 0x1d04, 0x29c, 0x28f))
  add(ch(0x3164))
  add(ch(0x3164, 0x3164) + 'Hut')
  for (const sp of [0x9, 0xa, 0xb, 0xc, 0xd, 0x85, 0xa0, 0x1680, 0x2000, 0x200a, 0x200b, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000, 0xfeff, 0x180e]) {
    add(ch(sp) + 'Hut')
    add('Hut' + ch(sp))
    add('Mint' + ch(sp) + 'Hut')
    add(ch(sp, 0x20) + 'Hut' + ch(0x20, sp))
  }
  // words, with the made-up terms
  for (const n of ['Grinchy Hut', 'the GR-IN-CH-Y hut', 'G-R-I-N-C-H-Y Hut', 'G R I N C H Y', 'Grrrinnchyyy', 'Gr1nchy Hut', 'GR1NCHY']) add(n)
  for (const n of ['Gríñçhÿ Hut', 'Grınchy Hut', 'Boßy Hut', 'BØSSY Hut', 'Grinchys Hut', 'Bossyes Nook', 'Bossy-Hut', 'Mint & Grinchy']) add(n)
  for (const n of ['Grinchy!', "Grinchy's", 'grinchy', 'Grin Chalet, Bossa Nook', 'Grinchyness, Grin-Chy Inn', 'Grin Chy Hut']) add(n)
  for (const n of ['Ungrinchy Hut', 'Bossa Grinch', 'Gr in chy', 'Bo ss y', 'Grinchy2', '2Bossy']) add(n)
  // words, with the seed's terms
  for (const t of BANNED) {
    const half = Math.ceil(t.length / 2)
    const T = t[0].toUpperCase() + t.slice(1)
    const leet: Record<string, string> = { a: '4', e: '3', i: '1', o: '0', s: '5', t: '7' }
    const acute: Record<string, string> = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' }
    for (const n of [`${T}s Hut`, [...t].join(' ').toUpperCase(), t.replace(/[aeiost]/, (c) => leet[c]), t.replace(/[aeiou]/, (c) => acute[c])]) {
      add(n, true)
    }
    add(`${t.slice(0, half)} ${t.slice(half)}`, true)
    add(`${t}ness`, true)
  }
  // the samples' names, and names like the ones players pick
  for (const s of SAMPLES) add(s.name)
  for (const n of ['Candy Keep', 'Pine Grove', 'Icing Garden', 'Anna Lodge', 'Assorted Sweets', 'Dickinson Hall', 'Scunthorpe Inn']) add(n)
  for (const n of ["Sheila's Cottage", 'Coffee Beanery', 'Cumin Cottage', 'Château Noël', "St. Nick's Hut", 'B & B Inn', 'Łódź Lodge']) add(n)
  return out
}

/** A name as a SQL literal: as it is where every character shows, else U&'' with the others escaped. */
export function sqlLiteral(s: string): string {
  if ([...s].every((c) => /^[\p{L}\p{N}\p{P}\p{S} ]$/u.test(c))) return `'${s.replace(/'/g, "''")}'`
  let out = ''
  for (const c of s) {
    const cp = c.codePointAt(0)!
    if (cp >= 0x20 && cp < 0x7f) out += c === "'" ? "''" : c === '\\' ? '\\\\' : c
    else out += '\\' + (cp > 0xffff ? '+' + cp.toString(16).padStart(6, '0') : cp.toString(16).padStart(4, '0'))
  }
  return `U&'${out}'`
}

/** db.sql's corpus rows: (name, rot, the code save_gingerbread must answer). */
export function corpusRows(): string {
  return corpus()
    .map(({ name, rot }) => `    (${sqlLiteral(rot ? rot13(name) : name)}, ${rot}, '${serverNameCode(name, TERMS) ?? 'BAD_HOUSE'}')`)
    .join(',\n')
}
