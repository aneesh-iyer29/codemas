/**
 * House names (gingerbread.md §3.9): all 400 suggestions pass; rude names, leetspeak, links and @ don't, nor the
 * tricks that got past the first rules; serverNameCode is the server's answer (db.sql checks the server gives it).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allNames, suggestName } from '../../src/features/gingerbread/names.ts'
import {
  ALLOW,
  ONCE_ENDINGS,
  WHOLE_ENDINGS,
  houseNameProblem,
  serverNameCode,
  termPattern,
  NAME_BLOCKED,
  NAME_CHARS,
  NAME_EMPTY,
  NAME_LETTER,
  NAME_LONG,
} from '../../src/features/gingerbread/moderation.ts'
import { BANNED } from '../../src/features/gingerbread/terms.ts'
import { MADE_UP, corpus, rot13 } from './corpus.ts'

const cp = (...xs: number[]) => String.fromCodePoint(...xs)

test('all 400 suggestions pass, and they are distinct', () => {
  const names = allNames()
  assert.equal(names.length, 400)
  assert.equal(new Set(names).size, 400)
  const bad = names.filter((n) => houseNameProblem(n) !== null)
  assert.deepEqual(bad, [])
  assert.equal(suggestName(-3), suggestName(3))
  assert.equal(suggestName(400), suggestName(0))
})

test('empty, long, links, @, emoji and rude names are refused without naming the word', () => {
  assert.equal(houseNameProblem('   '), NAME_EMPTY)
  assert.equal(houseNameProblem('x'.repeat(33)), NAME_LONG)
  assert.equal(houseNameProblem('Peppermint Palace'), null)
  assert.equal(houseNameProblem("Gus's Nook, Too! & More?"), null)
  assert.equal(houseNameProblem('Château Noël'), null)
  assert.equal(houseNameProblem('\u0141\u00f3d\u017a Lodge'), null)
  // Latin letters only: the word checks can't read other scripts
  assert.equal(houseNameProblem('\u0395\u03bb\u03bb\u03b7\u03bd\u03b9\u03ba\u03cc Hall'), NAME_CHARS)
  assert.equal(houseNameProblem('\u0444u\u0441k Hall'), NAME_CHARS)
  for (const n of ['visit www.example.com', 'http://x', 'gingerbread.io', 'me@home', 'cheap.xyz now']) assert.equal(houseNameProblem(n), NAME_BLOCKED, n)
  assert.equal(houseNameProblem('Candy 🍬 House'), NAME_CHARS)
  assert.equal(houseNameProblem('Gumdrop #1'), NAME_CHARS)
  for (const n of ['shit house', 'Sh1t Shack', 'f u c k', 'fvck manor', 'b.i.t.c.h']) assert.equal(houseNameProblem(n), NAME_BLOCKED, n)
})

test('names that got past the first rules: filler letters, fancy letters, spaced, stretched and plural words, links', () => {
  const filler = cp(0x3164) // Hangul filler, which shows as a space
  const fancy = (base: number) => [...'fuck'].map((c) => cp(base + c.charCodeAt(0) - 97)).join('')
  const bad = [
    filler,
    filler + filler,
    `f${filler}u${filler}c${filler}k`,
    cp(0x115f) + ' Hut',
    cp(0x1160) + ' Hut',
    cp(0xffa0) + ' Hut',
    fancy(0x1d586) + ' Hut', // bold fraktur
    fancy(0x1d4ea), // bold script
    fancy(0x1d552), // double-struck
    cp(0xa730, 0x1d1c, 0x1d04, 0x1d0b), // small capitals
    cp(0x29e, 0x254) + 'u' + cp(0x25f), // turned letters
    't.me Hut',
    'bit.ly',
    'roblox.co',
    'mysite.me',
    'my.app',
    'shop.ru',
    'example . com',
    'example.c0m',
    'example .com',
    'example. com',
    'example dot com',
    'Visit evil. comé',
    'f u c k',
    'f.u.c.k',
    'fu ck',
    'Fuuuck Hut',
    'Fucks Hut',
    rot13('S4T Hut'), // a slur, kept ROT13'd here
  ]
  assert.deepEqual(bad.filter((n) => houseNameProblem(n) === null), [])
  const fine = ['Assorted Sweets', 'Cabin 455', 'Cabin 2.0', 'Dickinson Hall', 'Scunthorpe Inn', 'Cumin Cottage', 'Husky Sled Hut']
  fine.push('Funky Sweets', 'Spicy Cottage', 'Peacock Palace', 'Hancock Hall', 'Polka Dot Cottage', "St. Nick's Hut", 'Mr. Ed', 'B & B Inn')
  assert.deepEqual(fine.filter((n) => houseNameProblem(n) !== null), [])
  for (const n of ['!!!', '2024', '- -', '?']) assert.equal(houseNameProblem(n), NAME_LETTER, n)
})

test('a word that begins with a term is refused, read every way, and split words are joined again', () => {
  const terms = [...BANNED, ...MADE_UP].map(termPattern)
  const code = (n: string) => serverNameCode(n, terms)
  // the start of a word, never the inside: inflections are refused, and 'Essex' and 'Scunthorpe' pass
  for (const n of ['Grinchyness', 'Grinchyest Hut', 'Grinchies Hut', 'Bossyboots', 'Grrrinchyyyness']) assert.equal(code(n), 'NAME_NOT_ALLOWED', n)
  for (const n of ['Ungrinchy Hut', 'Embossy', 'Bossa Nova', 'Grinch Hut', 'Bossa Grinch']) assert.equal(code(n), null, n)
  // a letter split off, a word cut in two, and runs, joined with the next word; never across a reading
  for (const n of ['G Rinchy Hut', 'Grinch Y Hut', "Grinch'y", 'Grin Chy', 'Grinc-Hy', 'Gr in chy', 'Bo Ssy', 'Bos Sy']) assert.equal(code(n), 'NAME_NOT_ALLOWED', n)
  assert.equal(code('Grin Chalet, Bossa Nook'), null, 'joined words that spell nothing pass')
  // ! as i after a letter or digit, and as a space; 9 and 6 as g; sharp s as b, thorn as p, ae as ae
  for (const n of ['Gr!nchy', 'Gr!nchy!', 'Gr!nch Y', 'Bo55y', `Bo${cp(0xdf, 0xdf)}y`, `Grinch${cp(0xff)}`]) assert.equal(code(n), 'NAME_NOT_ALLOWED', n)
  for (const n of ['Wow! Hut', 'Hi!Hut', 'Yay! Inn', 'Ho Ho Ho!']) assert.equal(code(n), null, n)
  const b = BANNED.find((t) => t.includes('g') && t.length >= 4)!
  assert.equal(serverNameCode(`${b.replace(/g/g, '9')} Hut`), 'NAME_NOT_ALLOWED', '9 for g')
  assert.equal(serverNameCode(`${b.replace(/g/g, '6')} Hut`), 'NAME_NOT_ALLOWED', '6 for g')
  const p = BANNED.find((t) => t.startsWith('p'))!
  assert.equal(serverNameCode(`${p.replace(/p/g, cp(0xfe))} Hut`), 'NAME_NOT_ALLOWED', 'thorn for p')
  assert.equal(serverNameCode(`${cp(0xde)}${p.slice(1)} Hut`), 'NAME_NOT_ALLOWED', 'capital thorn for P')
  const ae = BANNED.find((t) => t.includes('ae'))!
  assert.equal(serverNameCode(`${ae.replace(/ae/g, cp(0xe6))} Hut`), 'NAME_NOT_ALLOWED', 'ae ligature for ae')
  // the innocent words that begin with a term, and names whose words only join into one
  for (const n of ['Dickens Manor', 'Dickinson Hall', 'Penistone Lodge', 'Shiitake Hut', 'Coffee Beanery', 'Chinking Cabin']) assert.equal(serverNameCode(n), null, n)
  for (const n of ['Pine Grove', 'Essex Cottage', 'Therapist Retreat', 'Scunthorpe Inn', 'Cabin 455', 'Cabin 69', 'Lodge 96']) assert.equal(houseNameProblem(n), null, n)
  // a run of innocent words comes off the start, so a term glued on after it is refused; the split's tails, with and
  // without their leading digits: a short word before the term in pieces, a 1+3+rest split, a digit glued on
  for (const n of ['Dickensgrinchy Hut', 'DickensDickorygrinchy', 'Shiitakebossy Inn', 'Penistonebossy', 'Ye Gr In Ch Y Inn']) assert.equal(code(n), 'NAME_NOT_ALLOWED', n)
  for (const n of ['G Rin Chy Hut', 'B Oss Y Hut', '1Grinchy Lodge', 'Lodge 4Bossy', 'Inn 13grinchy']) assert.equal(code(n), 'NAME_NOT_ALLOWED', n)
  for (const n of ['Dickensian Manor', 'Hickory Dickory Dock', 'Penistone Lodge', 'Shitake Hut', 'Coffee Beanery Inn']) assert.equal(houseNameProblem(n), null, n)
  // the three ALLOW dropped in G7c, whose last letters begin terms, are refused like any word that begins with one
  for (const n of ['Negroni Bar', 'Heiligabend Hut', 'Booberry Barn', 'Booberries Inn']) assert.equal(serverNameCode(n), 'NAME_NOT_ALLOWED', n)
  for (const n of ['Dickensdickory', 'Cabin 8008', '3 Kings Inn', 'Lodge 1 Inn', 'Ho Ho Ho!', 'B & B Inn', 'Mr & Mrs Claus Inn']) assert.equal(houseNameProblem(n), null, n)
  // never q for g (G7c), l for i, s for z or a last -ey for y
  for (const n of ['Qrinchy Hut', 'Qqrinchy', 'The Q-R-I-N-C-H-Y Hut']) assert.equal(code(n), null, n)
  for (const n of ['Hello Hut', 'Helix Manor', 'Nasi Goreng Hut', 'Horning Hall', 'Pizza Palace', 'Phantom Manor', 'Quilt Cottage']) assert.equal(houseNameProblem(n), null, n)
})

test('every seed term is refused glued on after innocent words or a digit, in short pieces after a short word, or split 1+3+rest', () => {
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
  const innocent = ALLOW.source.slice(2, -2).split('|')
  assert.ok(innocent.length >= 8 && innocent.every((w) => /^[a-z]+$/.test(w)))
  let n = 0
  BANNED.forEach((t, i) => {
    const names = [...innocent.map((a) => `${cap(a)}${t} Hut`), `${cap(innocent[i % innocent.length])}${innocent[(i + 1) % innocent.length]}${t}`]
    names.push(`1${t} Lodge`, `Lodge 4${cap(t)}`, `Ye ${t.match(/.{1,2}/g)!.join(' ')} Inn`)
    if (t.length >= 5) names.push(`${t[0].toUpperCase()} ${cap(t.slice(1, 4))} ${cap(t.slice(4))} Hut`)
    // and each m and w written as SWAPS has it
    const swapTo: Record<string, string> = { m: 'rn', w: 'vv' }
    if (/[mw]/.test(t)) names.push(`${cap([...t].map((c) => swapTo[c] ?? c).join(''))} Inn`)
    for (const name of names) {
      assert.equal(serverNameCode(name), 'NAME_NOT_ALLOWED', rot13(name))
      assert.equal(houseNameProblem(name), NAME_BLOCKED, rot13(name))
      n++
    }
  })
  assert.ok(n > 550, `${n} names`)
})

test('a term begun inside the innocent words, or after them and digits, is refused; a run of pieces only as a whole term', () => {
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
  const innocent = ALLOW.source.slice(2, -2).split('|')
  const refused = (name: string) => assert.equal(serverNameCode(name), 'NAME_NOT_ALLOWED', rot13(name))
  // an innocent word's last letters as a term's first: glued, then a word, and spaced ('Dickens' + 'hit')
  let n = 0
  for (const a of [...innocent, 'booberr', 'heiligabend', 'negroni']) {
    for (const t of BANNED) {
      for (let k = 1; k < Math.min(a.length, t.length); k++) {
        if (!a.endsWith(t.slice(0, k))) continue
        for (const name of [`${cap(a)}${t.slice(k)}`, `${cap(a)}${t.slice(k)} Hut`, `${cap(a)} ${cap(t.slice(k))} Hut`]) refused(name)
        n++
      }
    }
  }
  assert.equal(n, 17, 'the overlaps the G7b review found')
  // an innocent word, a digit and a term; each innocent word with 1; innocent words and digits mixed ('Dickens1')
  BANNED.forEach((t, i) => {
    for (const d of '0123456789') refused(`${cap(innocent[i % innocent.length])}${d}${t}`)
    const mixed = `${cap(innocent[(i + 1) % innocent.length])}2${innocent[i % innocent.length]}07${cap(t)}`
    if (mixed.length <= 32) refused(mixed)
  })
  for (const a of innocent) for (const t of BANNED) refused(`${cap(a)}1${t}`)
  for (const name of ['Dickens1 Hut', '1Dickens Lodge', 'Dickens 1 Hut', 'Shiitake 2 Go', 'Penistone2Dickens']) assert.equal(houseNameProblem(name), null, name)
  // a run of pieces is refused as a term, or with s or es after its last letter written once; not with more after it
  for (const t of BANNED) {
    for (const name of [`A ${cap(t[0])} ${t.slice(1)} Hut`, `A ${cap(t[0])} ${t.slice(1)}s Hut`, `Ye ${t.slice(0, 2)} ${t.slice(2)}${t.slice(-1)} Inn`]) refused(name)
  }
  const terms = [...BANNED, ...MADE_UP].map(termPattern)
  const code = (name: string) => serverNameCode(name, terms)
  for (const name of ['G Rin Chys Hut', 'G Rin Chyes Hut', 'G Rin Chies Hut', 'G Rin Chyyy Hut', 'B Oss Ys Hut', 'Inn 1G Rin Chy', 'Dickensg Rin Chy', 'Dickens1gr Inchyness']) {
    assert.equal(code(name), 'NAME_NOT_ALLOWED', name)
  }
  for (const name of ['G Rin Chyness', 'G Rin Chyyys Hut', 'B Oss Yness', 'Ye Gr In Ch Yo Inn']) assert.equal(code(name), null, name)
  // and with an ending after the term, or ies or ied after its last letter written once; not er. The ending is glued
  // on, so no run is the bare term ('Ye F Ucking Inn'); where the term and ending make an innocent word, it passes
  for (const t of BANNED) {
    for (const e of WHOLE_ENDINGS.split('|')) {
      const name = `Ye ${cap(t[0])} ${cap(t.slice(1))}${e} Inn`
      if (ALLOW.test(t + e)) assert.equal(serverNameCode(name), null, rot13(name))
      else refused(name)
    }
    for (const e of ONCE_ENDINGS.split('|')) refused(`A ${cap(t[0])} ${t.slice(1)}${e} Hut`)
  }
  for (const name of ['J B Beanery Lodge', 'J C Chinking Lodge', 'J K Ikey Lodge', 'J B Itching Lodge']) refused(name)
  for (const name of ['J B Itchy Lodge', 'J S Luting Lodge', 'J C Untied Lodge', 'A J Izzy Cottage']) refused(name)
  for (const name of ['B Itc Hed', 'B Itc Hies']) refused(name)
  for (const name of ['A T Water Lodge', 'J T Water Lodge', 'J S Hitter Lodge']) {
    assert.equal(houseNameProblem(name), null, name)
  }
  // an innocent word in leetspeak, one letter or all, then a digit and a term ('D1ckens1' + a term)
  const leet: Record<string, string> = { a: '4', b: '8', e: '3', g: '9', i: '1', o: '0', s: '5', t: '7' }
  for (const a of innocent) {
    const k = [...a].findIndex((c) => leet[c])
    const one = a.slice(0, k) + leet[a[k]] + a.slice(k + 1)
    const all = a.replace(/[abegiost]/g, (c) => leet[c])
    for (const t of BANNED) {
      for (const name of [`${cap(one)}1${t}`, `${all}2${cap(t)} Hut`]) if (name.length <= 32) refused(name)
    }
  }
  for (const name of ['D1ckens Hut', 'P3n1stone Lodge', '5hiitake 7 Inn', 'D1ck3n5 1 Hut', '8eanery 4 Inn']) {
    assert.equal(houseNameProblem(name), null, name)
  }
  // so initials and an apostrophe s before an ordinary word pass, and ph isn't f nor q g
  for (const name of ['A T Watts Cottage', 'J T Watanabe Hearth', 'A T Watkins Lighthouse', "Mole's Teapot Hollow", "Mole's Thicket Cove"]) {
    assert.equal(houseNameProblem(name), null, name)
  }
  for (const name of ['A D Dickens Cottage', 'M H Eileen Cottage', 'C S Lutheran Chapel', 'J S Hitchcock Hall', 'A T Watson Cottage']) {
    assert.equal(houseNameProblem(name), null, name)
  }
  for (const name of ['Phuket Lodge', 'Phukan Hall', 'Phu K Inn', 'Phuc Kitchen', 'Niqab Boutique']) assert.equal(houseNameProblem(name), null, name)
  // a pair's second word is a word of its own: a term begun inside the innocent words counts only glued, or as a run
  for (const name of ['Penistone Grove', 'Dickens Hitchcock Hall', 'Dickens Lutheran Church', 'Dickins Hitch Inn']) assert.equal(houseNameProblem(name), null, name)
  for (const name of ['Penistonegrove', 'Penistone Gro Hut', 'Dickens Hit Hut', 'Dickenshitchcock']) refused(name)
  // with no terms nothing is refused, as the server's patterns are null then
  assert.equal(serverNameCode('G Rin Chy Hut', []), null)
  assert.equal(serverNameCode(`${cap(BANNED[0])} Hut`, []), null)
})

test('the obscenity matcher looks at what follows assort and cumin, not past them', () => {
  for (const name of ['Assorted Sweets', 'Cumin Cottage', 'Cuminseed Hut', 'Assortment Inn']) assert.equal(houseNameProblem(name), null, name)
  // the server only meets the start of a word, so a term after these passes it; the client's matcher still sees most
  const caught = BANNED.filter((t) => serverNameCode(`Cumin${t}`) === null && houseNameProblem(`Cumin${t}`) === NAME_BLOCKED)
  assert.ok(caught.length >= 25, `${caught.length} terms after Cumin`)
})

test('a name over 256 characters as sent is refused before cleanName, however short it cleans', () => {
  const pad = (n: string, k: number) => n + ' '.repeat(k - n.length)
  assert.equal(houseNameProblem(pad('Mint Hut', 256)), null)
  assert.equal(houseNameProblem(pad('Mint Hut', 257)), NAME_LONG)
  assert.equal(serverNameCode(pad('Mint Hut', 257)), 'BAD_NAME')
  assert.equal(serverNameCode(pad('www.x Hut', 256)), 'NAME_NOT_ALLOWED')
  assert.equal(serverNameCode(pad('www.x Hut', 257)), 'BAD_NAME', 'the raw length first')
  // code points, as the server's char_length counts them, not UTF-16 units: four astral letters NFKC reads as 'Mint'
  const astral = cp(0x1d40c, 0x1d422, 0x1d427, 0x1d42d) + ' Hut'
  const k = (n: number) => astral + ' '.repeat(n - [...astral].length)
  assert.ok(k(256).length > 256)
  assert.equal(houseNameProblem(k(256)), null)
  assert.equal(houseNameProblem(k(257)), NAME_LONG)
  assert.equal(serverNameCode(k(256)), null)
})

test('serverNameCode is houseNameProblem without the client’s extra word list, as the server answers', () => {
  const terms = [...BANNED, ...MADE_UP].map(termPattern)
  assert.equal(serverNameCode('Grinchy Hut', terms), 'NAME_NOT_ALLOWED')
  assert.equal(serverNameCode('the GR-IN-CH-Y hut', terms), 'NAME_NOT_ALLOWED')
  assert.equal(serverNameCode('Grinchys Hut', terms), 'NAME_NOT_ALLOWED')
  assert.equal(serverNameCode('Grin Chalet, Bossa Nook', terms), null)
  assert.equal(serverNameCode('Grinchy Hut'), null, 'not on the real list')
  assert.equal(serverNameCode('Visit evil. comé'), 'NAME_NOT_ALLOWED')
  assert.equal(serverNameCode('2024'), 'BAD_NAME')
  assert.equal(serverNameCode('x'.repeat(33)), 'BAD_NAME')
  // over the corpus: the same answer, or the client refuses a word only its extra list has
  const bad = new Set<string | null>([NAME_EMPTY, NAME_LONG, NAME_CHARS, NAME_LETTER])
  const differ: string[] = []
  for (const { name } of corpus()) {
    const server = serverNameCode(name)
    const client = houseNameProblem(name)
    const same =
      server === 'BAD_NAME' ? bad.has(client) : server === 'NAME_NOT_ALLOWED' ? client === NAME_BLOCKED : client === null || client === NAME_BLOCKED
    if (!same) differ.push(`${JSON.stringify(name)}: ${server} but ${client}`)
  }
  assert.deepEqual(differ, [])
})
