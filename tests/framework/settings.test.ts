/**
 * Per-device settings (FEATURES.md §2.15, src/lib/settings.ts): a write storage refuses holds for this page, and
 * another tab's write of the same setting (the storage event) replaces it and reaches that setting's subscribers.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

// settings.ts listens for storage events on window when it loads: a bare EventTarget stands in for it
const win = new EventTarget()
Object.defineProperty(globalThis, 'window', { value: win, configurable: true, writable: true })
const { getSetting, setSetting, onSetting } = await import('../../src/lib/settings.ts')

const storageEvent = (key: string | null) => Object.assign(new Event('storage'), { key })

test('a refused write holds for this page until another tab stores the setting', () => {
  const store = globalThis.localStorage
  const setItem = store.setItem
  store.setItem = () => {
    throw new Error('QuotaExceededError')
  }
  try {
    setSetting('volume', 0.3)
  } finally {
    store.setItem = setItem
  }
  assert.equal(getSetting('volume', 1), 0.3, 'held in memory for this page')
  let heard = 0
  const off = onSetting('volume', () => heard++)
  // another tab stores its own value: that wins over the one held here
  store.setItem('codemas:set:volume', '0.8')
  win.dispatchEvent(storageEvent('codemas:set:volume'))
  assert.equal(getSetting('volume', 1), 0.8)
  assert.equal(heard, 1)
  // another key changes nothing here; clearing storage tells every subscriber
  win.dispatchEvent(storageEvent('codemas:set:other'))
  win.dispatchEvent(storageEvent('codemas:user'))
  assert.equal(heard, 1)
  win.dispatchEvent(storageEvent(null))
  assert.equal(heard, 2)
  off()
  win.dispatchEvent(storageEvent('codemas:set:volume'))
  assert.equal(heard, 2, 'unsubscribed')
})
