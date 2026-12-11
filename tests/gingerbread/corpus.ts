/**
 * A corpus of house names for the parity check between moderation.ts and save_gingerbread: db.sql sends each to the
 * server with a body it refuses and compares the answer with serverNameCode's (BAD_HOUSE when the name passes), and
 * sql.test.ts checks db.sql holds what this makes now. Run while db.sql has added MADE_UP to public.banned_terms.
 */
import { BANNED } from '../../src/features/gingerbread/terms.ts'
import { ALLOW, WHOLE_ENDINGS, serverNameCode, termPattern } from '../../src/features/gingerbread/moderation.ts'
import { SAMPLES } from '../../src/features/gingerbread/demo.ts'

/** Two made-up words db.sql adds to public.banned_terms for the corpus, so most word cases spell nothing rude. */
export const MADE_UP = ['grinchy', 'bossy'] as const
const TERMS = [...BANNED, ...MADE_UP].map(termPattern)

const ch = (...cps: number[]) => String.fromCodePoint(...cps)

/** Code points tried one at a time between two letters, 'A' + c + 'B'. */
export const RANGES: readonly (readonly [number, number])[] = [
  [0x1, 0x31ff],
  [0x3300, 0x33ff], // CJK compatibility: squared words and units
  [0xa720, 0xa7ff], // Latin Extended-D, with U+A7F1, which Node's NFKC folds and Postgres's doesn't (cleanName keeps it)
  [0xfb00, 0xfb4f], // ligatures and the other alphabetic presentation forms
  [0xff00, 0xffef],
  [0x1cc00, 0x1cebf], // the Legacy Computing Supplement, likewise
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
  const seen = new Set<string>()
  const add = (name: string, rot = false) => {
    if (!seen.has(name)) out.push({ name, rot })
    seen.add(name)
  }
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
  // the readings, the pairs, the start of a word and the innocent words, with the made-up terms
  for (const n of ['Grin Chy Hut', 'Grinc Hy', 'G Rinchy', 'Grinch-y', "Grinch'y Inn", 'Gr!nchy', 'Gr!nch!', 'Gr!nchy!', 'Grinchyest', 'Grinchies Hut']) add(n)
  for (const n of ['Bo55y', 'Bo$$y', 'Boßy', 'Boþþy', 'Bossy Bossy', 'Bossa Nova', 'Embossy', 'Bo Ssy', 'Bos Sy', 'Bo-ss-y']) add(n)
  // the raw length, before cleanName: 256 characters as sent pass, 257 don't, whatever comes after
  for (const n of ['Mint Hut', 'www.x Hut', 'Gr1nchy']) {
    add(n + ' '.repeat(256 - n.length))
    add(n + ' '.repeat(257 - n.length))
  }
  // code points, as char_length counts them: four astral letters (NFKC reads them 'Mint') are 8 UTF-16 units
  const astral = ch(0x1d40c, 0x1d422, 0x1d427, 0x1d42d) + ' Hut'
  add(astral + ' '.repeat(256 - [...astral].length))
  add(astral + ' '.repeat(257 - [...astral].length))
  // words, with the seed's terms, in every shape the review tried
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
  const leet: Record<string, string> = { a: '4', e: '3', i: '1', o: '0', s: '5', t: '7' }
  const acute: Record<string, string> = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' }
  // a Latin look-alike for each letter that has one, from Latin-1 and Latin Extended-A
  const looks: Record<string, string> = {
    a: ch(0xe6), b: ch(0xdf), c: ch(0xe7), d: ch(0x111), g: ch(0x11f), h: ch(0x127), i: ch(0x131), j: ch(0x135), k: ch(0x138),
    l: ch(0x142), n: ch(0x14b), o: ch(0xf8), p: ch(0xfe), s: ch(0x15f), t: ch(0x167), u: ch(0xfc), w: ch(0x175), y: ch(0xff), z: ch(0x17e),
  }
  for (const t of BANNED) {
    const half = Math.ceil(t.length / 2)
    const T = cap(t)
    for (const n of [`${T}s Hut`, [...t].join(' ').toUpperCase(), t.replace(/[aeiost]/, (c) => leet[c]), t.replace(/[aeiou]/, (c) => acute[c])]) {
      add(n, true)
    }
    add(`${t.slice(0, half)} ${t.slice(half)}`, true)
    add(`${t}ness`, true)
    // a letter split off, and the word cut in two
    for (const sep of ['-', ' ', "'", '!']) {
      add(`${T[0]}${sep}${t.slice(1)} Hut`, true)
      add(`${T.slice(0, -1)}${sep}${t.slice(-1)} Hut`, true)
    }
    for (let k = 3; k <= t.length - 3; k++) add(`${cap(t.slice(0, k))} ${cap(t.slice(k))}`, true)
    // ! for i; 9 and 6 for g, 6 for b, 2 for z; thorn, sharp s and the ligatures
    if (t.includes('i')) {
      add(`${T.replace(/i/g, '!')} Hut`, true)
      add(`${T.replace(/i/g, '1')}`, true)
    }
    if (t.endsWith('i')) add(`${T.slice(0, -1)}! Hut`, true)
    if (t.includes('g')) for (const d of ['9', '6']) add(`${T.replace(/g/g, d)} Hut`, true)
    if (t.includes('b')) add(`${T.replace(/b/g, '6')} Hut`, true)
    if (t.includes('z')) add(`${T.replace(/z/g, '2')} Hut`, true)
    if (t.includes('p')) add(`${t.replace(/p/g, ch(0xfe))} Hut`, true)
    if (t.startsWith('p')) add(`${ch(0xde)}${t.slice(1)} Hut`, true)
    if (t.includes('b')) add(`${t.replace(/b/g, ch(0xdf))} Hut`, true)
    if (t.includes('ae')) add(`${t.replace(/ae/g, ch(0xe6))} Hut`, true)
    if (t.includes('ae')) add(`${t.replace(/ae/g, ch(0xc6))} Hut`, true)
    if (t.includes('oe')) add(`${t.replace(/oe/g, ch(0x153))} Hut`, true)
    // the first look-alike alone, and every letter's at once
    const k = [...t].findIndex((c) => looks[c])
    if (k >= 0) add(`${t.slice(0, k)}${looks[t[k]]}${t.slice(k + 1)} Hut`, true)
    add(`${[...t].map((c) => looks[c] ?? c).join('')} Hut`, true)
    // more after it, before it, and inside
    for (const suf of ['er', 'ers', 'ing', 'ed', 'y', 'head', 'ness']) add(`${T}${suf} Hut`, true)
    if (t.endsWith('y')) add(`${T.slice(0, -1)}ies Hut`, true)
    for (const pre of ['mother', 'bull', 'super']) add(`${cap(pre)}${t} Hut`, true)
  }
  // glued on after an innocent word or a run of them (each innocent word in turn), after a leading digit, in pieces of
  // one or two letters after a short word, and split 1+3+rest
  const innocent = ALLOW.source.slice(2, -2).split('|')
  BANNED.forEach((t, i) => {
    const [a, b, c] = [0, 1, 2].map((k) => innocent[(i + k) % innocent.length])
    add(`${cap(a)}${t} Hut`, true)
    add(`${cap(b)}${c}${t}`, true)
    add(`1${t} Lodge`, true)
    add(`Lodge 4${cap(t)}`, true)
    add(`Ye ${t.match(/.{1,2}/g)!.join(' ')} Inn`, true)
    if (t.length >= 5) add(`${t[0].toUpperCase()} ${cap(t.slice(1, 4))} ${cap(t.slice(4))} Hut`, true)
  })
  // rn for m and vv for w (moderation.ts SWAPS), and ph for f, q for g and g for q, which it left out in G7c so that
  // 'Phuket' and 'Niqab' pass: the first such letter, and all of them
  const swapTo: Record<string, string> = { f: 'ph', g: 'q', m: 'rn', q: 'g', w: 'vv' }
  for (const t of BANNED) {
    const k = [...t].findIndex((c) => swapTo[c])
    if (k < 0) continue
    add(`${cap(t.slice(0, k) + swapTo[t[k]] + t.slice(k + 1))} Hut`, true)
    add(`${cap([...t].map((c) => swapTo[c] ?? c).join(''))} Inn`, true)
  }
  // an innocent word's last letters as a term's first (ALLOW's words and the three it dropped in G7c), glued, then a
  // word, and spaced; each innocent word, then a digit, then a term, the digit in turn
  for (const a of [...innocent, 'booberr', 'heiligabend', 'negroni']) {
    for (const t of BANNED) {
      for (let k = 1; k < Math.min(a.length, t.length); k++) {
        if (!a.endsWith(t.slice(0, k))) continue
        add(`${cap(a)}${t.slice(k)}`, true)
        add(`${cap(a)}${t.slice(k)} Hut`, true)
        add(`${cap(a)} ${cap(t.slice(k))} Hut`, true)
      }
    }
  }
  BANNED.forEach((t, i) => {
    add(`${cap(innocent[i % innocent.length])}${i % 10}${t}`, true)
    add(`${cap(innocent[(i + 3) % innocent.length])}1${cap(t)} Hut`, true)
    add(`${cap(innocent[(i + 5) % innocent.length])}2${innocent[i % innocent.length]}7${t}`, true)
  })
  // the samples' names, and names like the ones players pick
  for (const s of SAMPLES) add(s.name)
  for (const n of ['Candy Keep', 'Pine Grove', 'Icing Garden', 'Anna Lodge', 'Assorted Sweets', 'Dickinson Hall', 'Scunthorpe Inn']) add(n)
  for (const n of ["Sheila's Cottage", 'Coffee Beanery', 'Cumin Cottage', 'Château Noël', "St. Nick's Hut", 'B & B Inn', 'Łódź Lodge']) add(n)
  // a term inside a word, an innocent word that begins with one, and words that only join into one
  for (const n of ['Essex Cottage', 'Sussex Lodge', 'Middlesex Manor', 'Classic Cabin', 'Assassin Keep', 'Therapist Retreat', 'Analysis Hall']) add(n)
  for (const n of ['Dickens Manor', 'Penistone Lodge', 'Shiitake Hut', 'Shitake Hut', 'Chinking Cabin', 'Montenegro Manor', 'Snigger Inn']) add(n)
  for (const n of ['Uranus Tower', 'Hancock Hall', 'Cockburn Castle', 'Titan Tower', 'Sextant Nook', 'Grapes Inn', 'Japanese Garden']) add(n)
  for (const n of ['Wow! Hut', 'Hi!Hut', 'Ho Ho Ho!', 'Yay! Inn', 'Lucky Star Lodge', 'Sky Shack', 'Husky Sled Hut', 'Funky Sweets']) add(n)
  for (const n of ['Cabin 69', 'Lodge 96', 'Villa 9', 'Hut 6', 'Big 6 Den', 'Ginger 9 Inn', 'Nigel Manor', 'Niagara Falls', 'Tigger Den']) add(n)
  for (const n of ['Bigg Nook', 'Twig Hut', 'Gigglers', 'Thorny Rose Cottage', 'Petits Fours Palace', 'Cozy Basement', 'Swanky Manor']) add(n)
  for (const n of ['Straße Hut', 'Þórr Hall', 'Æsir Lodge', 'Ærø Inn', 'Cœur Cottage', 'Øster Hut']) add(n)
  // the innocent words alone, run together and with more after them; digits that spell nothing as a word
  for (const n of ['Dickensian Manor', 'Hickory Dickory Dock', 'Negroni Bar', 'Negronis Lounge', 'Heiligabend Hut', 'Booberry Barn']) add(n)
  for (const n of ['Booberries Inn', 'Dickensdickory', 'Shiitakes Hut', 'Penistones', 'Cabin 8008', 'Lodge 1 Inn', '3 Kings Inn']) add(n)
  // the swaps SWAPS leaves out (l for i, s for z, a last -i, -ey or -ee for y) and words the ones it has don't touch
  for (const n of ['Hello Hut', 'Helix Manor', 'Nasi Goreng Hut', 'Horning Hall', 'Pizza Palace', 'Phantom Manor', 'Quilt Cottage']) add(n)
  for (const n of ['Phuket Lodge', 'Phukan Hall', 'Phu K Inn', 'Phuc Kitchen', 'Niqab Boutique', 'Qrinchy Hut', 'Qqrinchy', 'Phuket']) add(n)
  // initials and an apostrophe s before a word: a run of pieces counts only as a whole term, so these pass
  for (const n of ['A T Watts Cottage', 'J T Watanabe Hearth', 'A T Watkins Lighthouse', "Mole's Teapot Hollow", "Mole's Thicket Cove"]) add(n)
  for (const n of ['A D Dickens Cottage', 'M H Eileen Cottage', 'C S Lutheran Chapel', 'J S Hitchcock Hall', 'A T Watson Cottage']) add(n)
  for (const n of ['A S Hitchcock', 'J F Agger Lodge', "Mole's Tavern", "Mole's Tower", 'Top 5 Hits', 'Dickens1 Hut', '1Dickens Lodge']) add(n)
  // an innocent word, then a word that carries on a term begun inside it: refused glued or as the term, not as a pair
  for (const n of ['Penistone Grove', 'Dickens Hitchcock Hall', 'Dickens Lutheran Church', 'Dickins Hitch Inn', 'Penistonegrove']) add(n, true)
  // and the runs that are one, with the made-up terms: plain, with s or es after the last letter written once, the
  // last letter doubled; and the runs that aren't (more after the term, or s after a doubled last letter)
  for (const n of ['G Rin Chy Hut', 'G Rin Chys Hut', 'G Rin Chyes Hut', 'G Rin Chies Hut', 'G Rin Chyyy Hut', 'B Oss Ys Hut', 'B Os Sy']) add(n)
  for (const n of ['G Rin Chyness', 'G Rin Chyyys Hut', 'B Oss Yness', 'Ye Gr In Ch Yo Inn', 'Inn 1G Rin Chy', 'Dickensg Rin Chy']) add(n)
  for (const n of ['Dickens1gr Inchyness', 'Dickens1 Gr Inchyness', '1Gr Inchyness']) add(n)
  // a run of pieces with an ending after the term, glued on so that no run is the bare term ('Ye F Ucking Inn'), with
  // er (not an ending), and with ies or ied after its last letter written once; an innocent word in leetspeak, one
  // letter or all, then a digit and a term ('D1ckens1' + a term)
  const leetAll: Record<string, string> = { ...leet, b: '8', g: '6' }
  BANNED.forEach((t, i) => {
    for (const e of WHOLE_ENDINGS.split('|')) add(`Ye ${cap(t[0])} ${cap(t.slice(1))}${e} Inn`, true)
    for (const e of ['er', 'ies', 'ied']) add(`A ${cap(t[0])} ${t.slice(1)}${e} Hut`, true)
    const a = innocent[i % innocent.length]
    const k = [...a].findIndex((c) => leetAll[c])
    add(`${cap(a.slice(0, k) + leetAll[a[k]] + a.slice(k + 1))}1${t}`, true)
    add(`${innocent[(i + 4) % innocent.length].replace(/[abegiost]/g, (c) => leetAll[c])}${i % 10}${cap(t)} Hut`, true)
  })
  for (const n of ['J B Beanery Lodge', 'J C Chinking Lodge', 'J K Ikey Lodge', 'J B Itching Lodge']) add(n)
  for (const n of ['J B Itchy Lodge', 'J S Luting Lodge', 'J C Untied Lodge', 'A J Izzy Cottage']) add(n)
  for (const n of ['B Itc Hed', 'B Itc Hies']) add(n, true)
  for (const n of ['A T Water Lodge', 'J T Water Lodge', 'J S Hitter Lodge', 'D1ckens Hut', 'P3n1stone Lodge']) add(n)
  for (const n of ['5hiitake 7 Inn', 'D1ck3n5 1 Hut', '8eanery 4 Inn']) add(n)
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
