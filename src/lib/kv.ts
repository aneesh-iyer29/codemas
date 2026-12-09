/**
 * Local storage for the local backend and the features' local halves (FEATURES.md §2.12): JSON under `codemas:<key>`
 * in localStorage, shared by every tab on this device. Keys are device-wide: per-player data puts the player's id in
 * the key (`progress:<userId>:<feature>`).
 *
 * Reads never throw: a missing, unreadable or unparsable value gives the default. A write that storage refuses
 * (private mode, a full quota) is kept in memory for this page instead. Pure module: no React, no DOM beyond the
 * guarded `localStorage`, `navigator.locks` and `storage` event, so tests can build one over fakes with `createKV`.
 */

/** The storage a KV reads and writes (localStorage, or a fake in tests). */
export type KVStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}
/** The part of the Web Locks API a KV uses (`navigator.locks`, or a fake in tests). */
export type KVLocks = { request<R>(name: string, cb: () => R | Promise<R>): Promise<R> }

export interface LocalKV {
  /** The stored value, or `dflt` when there is none (or it can't be read). */
  read<T>(key: string, dflt: T): T
  /** Stores `v` as JSON (`undefined` removes the key) and tells this tab's subscribers at once. */
  write(key: string, v: unknown): void
  /**
   * Read, change and write as one step, then resolve with the value written. Updates to one key run one at a time in
   * this tab, and under the Web Lock `codemas:<key>` across tabs where the browser has `navigator.locks`. `f` must be
   * synchronous and must not mutate its argument; if it throws, nothing is written and the promise rejects (later
   * updates still run). Across tabs this is best effort: a browser may hand a tab another tab's last write a moment late.
   */
  update<T>(key: string, dflt: T, f: (v: T) => T): Promise<T>
  /** Calls `cb` after every write to `key`, from this tab (at once) or another (its `storage` event). Returns the unsubscribe. */
  subscribe(key: string, cb: () => void): () => void
}

export type KVOptions = {
  /** Where values live. Default: `localStorage` when the page has one. */
  storage?: () => KVStorage | null
  /** Cross-tab locks. Default: `navigator.locks` when the browser has it. */
  locks?: () => KVLocks | null
  /** Changes from other tabs: call `cb` with the full storage key (or null for a clear). Default: the `storage` event. */
  listen?: (cb: (fullKey: string | null) => void) => () => void
  /** Default `'codemas:'`. */
  prefix?: string
}

const browserStorage = (): KVStorage | null => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null // a sandboxed frame throws on the getter
  }
}
const browserLocks = (): KVLocks | null =>
  typeof navigator !== 'undefined' && (navigator as { locks?: KVLocks }).locks ? (navigator as unknown as { locks: KVLocks }).locks : null
const browserListen = (cb: (fullKey: string | null) => void): (() => void) => {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return () => {}
  const on = (e: StorageEvent) => {
    if (e.storageArea && typeof localStorage !== 'undefined' && e.storageArea !== localStorage) return
    cb(e.key)
  }
  window.addEventListener('storage', on)
  return () => window.removeEventListener('storage', on)
}

/** A LocalKV over the given storage, locks and change feed (all default to the browser's). */
export function createKV(o: KVOptions = {}): LocalKV {
  const storage = o.storage ?? browserStorage
  const locks = o.locks ?? browserLocks
  const listen = o.listen ?? browserListen
  const prefix = o.prefix ?? 'codemas:'
  /** Values storage refused, kept for this page. A later successful write clears the key's entry. */
  const mem = new Map<string, string>()
  const subs = new Map<string, Set<() => void>>()
  /** The tail of each key's in-tab update queue. */
  const queues = new Map<string, Promise<unknown>>()
  let unlisten: (() => void) | null = null

  const notify = (key: string) => {
    const set = subs.get(key)
    if (!set) return
    for (const cb of [...set]) {
      try {
        cb()
      } catch (e) {
        console.error('[codemas] kv subscriber failed', e)
      }
    }
  }
  const raw = (key: string): string | null => {
    const m = mem.get(key)
    if (m !== undefined) return m
    try {
      return storage()?.getItem(prefix + key) ?? null
    } catch {
      return null
    }
  }
  const read = <T,>(key: string, dflt: T): T => {
    const s = raw(key)
    if (s === null) return dflt
    try {
      return JSON.parse(s) as T
    } catch {
      return dflt
    }
  }
  const write = (key: string, v: unknown) => {
    const st = storage()
    if (v === undefined) {
      mem.delete(key)
      try {
        st?.removeItem(prefix + key)
      } catch {
        /* nothing stored to remove */
      }
    } else {
      const s = JSON.stringify(v)
      try {
        if (!st) throw new Error('no storage')
        st.setItem(prefix + key, s)
        mem.delete(key)
      } catch {
        mem.set(key, s)
      }
    }
    notify(key)
  }
  const update = <T,>(key: string, dflt: T, f: (v: T) => T): Promise<T> => {
    const step = () => {
      const v = f(read(key, dflt))
      write(key, v)
      return v
    }
    const run = (): Promise<T> => {
      const l = locks()
      return l ? l.request(prefix + key, step) : Promise.resolve().then(step)
    }
    const prev = queues.get(key) ?? Promise.resolve()
    const p = prev.then(run, run)
    const tail = p.then(
      () => {},
      () => {},
    )
    queues.set(key, tail)
    void tail.then(() => {
      if (queues.get(key) === tail) queues.delete(key)
    })
    return p
  }
  const subscribe = (key: string, cb: () => void): (() => void) => {
    let set = subs.get(key)
    if (!set) subs.set(key, (set = new Set()))
    set.add(cb)
    if (!unlisten) {
      unlisten = listen((full) => {
        if (full === null) {
          for (const k of [...subs.keys()]) notify(k)
        } else if (full.startsWith(prefix)) {
          const k = full.slice(prefix.length)
          mem.delete(k) // another tab wrote it: storage has the newer value
          notify(k)
        }
      })
    }
    return () => {
      const s = subs.get(key)
      if (!s) return
      s.delete(cb)
      if (!s.size) subs.delete(key)
      if (!subs.size && unlisten) {
        unlisten()
        unlisten = null
      }
    }
  }
  return { read, write, update, subscribe }
}

/** The page's KV: localStorage under `codemas:`, `navigator.locks`, and other tabs' `storage` events. */
export const kv: LocalKV = createKV()
