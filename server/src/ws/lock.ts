/**
 * Per-key serialization. Runs `fn` only after every previously-queued task for
 * the same key has settled, so read-modify-write sequences on a room's session
 * cannot interleave and lose updates. Single-process only.
 */
const chains = new Map<string, Promise<unknown>>()

export function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = chains.get(key) ?? Promise.resolve()
  const result = prev.then(fn, fn)
  // Keep the chain alive even if a task rejects, and drop the entry once this
  // is the last task and it has settled (prevents unbounded map growth).
  const guard = result.then(
    () => { if (chains.get(key) === guard) chains.delete(key) },
    () => { if (chains.get(key) === guard) chains.delete(key) },
  )
  chains.set(key, guard)
  return result
}
