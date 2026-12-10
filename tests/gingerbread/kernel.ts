/**
 * A local-mode kernel for the gingerbread tests: in-memory storage, one signed-in player you can switch, and the demo
 * flag. Several kernels can share one store (two tabs in one browser).
 */
import { createKV } from '../../src/lib/kv.ts'
import type { Kernel } from '../../src/lib/backend.ts'

export type Store = Map<string, string>

export function fakeKernel(o: { demo?: boolean; user?: string | null; store?: Store } = {}) {
  const store = o.store ?? new Map<string, string>()
  const kv = createKV({
    storage: () => ({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) }),
    locks: () => null,
    listen: () => () => {},
  })
  let user = o.user === undefined ? 'local-me' : o.user
  const k: Kernel = {
    mode: 'local',
    demo: !!o.demo,
    sb: null,
    schema: 'public',
    db: null,
    topic: (n) => n,
    rpc: () => Promise.reject(new Error('LOCAL_MODE')),
    userId: () => user,
    username: () => (user ? user.replace(/^local-/, '') : null),
    onUser: () => () => {},
    kv,
    serverTime: () => Promise.resolve(Date.now()),
  }
  return { k, store, setUser: (u: string | null) => (user = u) }
}
