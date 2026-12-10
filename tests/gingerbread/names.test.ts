/** House names (gingerbread.md §3.9): all 400 suggestions pass; rude names, leetspeak, links and @ don't. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allNames, suggestName } from '../../src/features/gingerbread/names.ts'
import { houseNameProblem, NAME_BLOCKED, NAME_CHARS, NAME_EMPTY, NAME_LONG } from '../../src/features/gingerbread/moderation.ts'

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
  for (const n of ['visit www.example.com', 'http://x', 'gingerbread.io', 'me@home', 'cheap.xyz now']) assert.equal(houseNameProblem(n), NAME_BLOCKED, n)
  assert.equal(houseNameProblem('Candy 🍬 House'), NAME_CHARS)
  assert.equal(houseNameProblem('Gumdrop #1'), NAME_CHARS)
  for (const n of ['shit house', 'Sh1t Shack', 'f u c k', 'fvck manor', 'b.i.t.c.h']) assert.equal(houseNameProblem(n), NAME_BLOCKED, n)
})
