import { describe, it, expect } from 'vitest'
import { InMemoryStore } from '../src/store/inMemoryStore'
import { createSession, joinPlayer } from '../src/game/logic'

const SITS = ['a', 'b']

describe('InMemoryStore', () => {
  it('returns null for an unknown room', async () => {
    const store = new InMemoryStore()
    expect(await store.get('nope')).toBeNull()
  })
  it('saves and returns a deep copy (no shared references)', async () => {
    const store = new InMemoryStore()
    const s = joinPlayer(createSession('r', SITS, () => 0), 'a', ['x'])
    await store.save(s)
    const loaded = await store.get('r')
    expect(loaded).toEqual(s)
    loaded!.players.a.points = 99
    const reloaded = await store.get('r')
    expect(reloaded!.players.a.points).toBe(0) // not mutated by the caller
  })
  it('deletes a room', async () => {
    const store = new InMemoryStore()
    await store.save(createSession('r', SITS, () => 0))
    await store.delete('r')
    expect(await store.get('r')).toBeNull()
  })
})
