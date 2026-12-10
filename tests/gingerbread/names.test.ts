/**
 * House names (gingerbread.md §3.9): all 400 suggestions pass; rude names, leetspeak, links and @ don't, nor the
 * tricks that got past the first rules; serverNameCode is the server's answer (db.sql checks the server gives it).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allNames, suggestName } from '../../src/features/gingerbread/names.ts'
import {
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

test('serverNameCode is houseNameProblem without the client’s extra word list, as the server answers', () => {
  const terms = [...BANNED, ...MADE_UP].map(termPattern)
  assert.equal(serverNameCode('Grinchy Hut', terms), 'NAME_NOT_ALLOWED')
  assert.equal(serverNameCode('the GR-IN-CH-Y hut', terms), 'NAME_NOT_ALLOWED')
  assert.equal(serverNameCode('Grinchys Hut', terms), 'NAME_NOT_ALLOWED')
  assert.equal(serverNameCode('Grin Chalet, Bossa Nook', terms), null)
  assert.equal(serverNameCode('Grinchyness', terms), null, 'a longer word is another word')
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
