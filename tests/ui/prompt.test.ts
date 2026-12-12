import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parsePrompt } from '../../src/ui/prompt'

test('a prompt without a directive is shown as it is', () => {
  const p = parsePrompt('Solve this.\n\nABC DEF')
  assert.equal(p.grid, null)
  assert.equal(p.text, 'Solve this.\n\nABC DEF')
})

test('the directive line never reaches the player, and splits the words from the ciphertext', () => {
  const p = parsePrompt('#grid aristocrat\nSolve this standard Aristocrat.\n\nQZVMKR, WPLTO\nJNSB WPYC.')
  assert.deepEqual(p.grid, { kind: 'aristocrat', keywords: false })
  assert.ok(!p.text.includes('#grid'))
  assert.equal(p.intro, 'Solve this standard Aristocrat.')
  assert.equal(p.cipher, 'QZVMKR, WPLTO\nJNSB WPYC.')
})

test('keywords: the grid is for working only', () => {
  assert.deepEqual(parsePrompt('#grid aristocrat keywords\nFind the keywords.\n\nRNZ').grid, { kind: 'aristocrat', keywords: true })
})

test('an unknown kind, or no ciphertext block, falls back to the plain view without the directive', () => {
  for (const prompt of ['#grid playfair\nWords.\n\nABC', '#grid hill\nNo blank line here']) {
    const p = parsePrompt(prompt)
    assert.equal(p.grid, null)
    assert.ok(!p.text.includes('#grid'))
  }
})
