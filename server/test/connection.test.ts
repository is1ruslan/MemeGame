import { describe, it, expect } from 'vitest'
import { InMemoryStore } from '../src/store/inMemoryStore'
import { handleMessage, handleDisconnect } from '../src/ws/connection'
import { situations } from '../src/game/situations'

const rng = () => 0

describe('handleMessage', () => {
  it('peek creates the room if missing', async () => {
    const store = new InMemoryStore()
    await handleMessage(store, { type: 'peek', roomId: 'r' }, 0, rng)
    const s = await store.get('r')
    expect(s).not.toBeNull()
    expect(Object.keys(s!.players)).toHaveLength(0)
  })

  it('join creates a player with a deck', async () => {
    const store = new InMemoryStore()
    await handleMessage(store, { type: 'join', roomId: 'r', username: 'a', deck: ['x'] }, 0, rng)
    const s = await store.get('r')
    expect(s!.players.a.deck).toEqual(['x'])
    expect(s!.players.a.active).toBe(true)
  })

  it('rejoin after disconnect restores points', async () => {
    const store = new InMemoryStore()
    await handleMessage(store, { type: 'join', roomId: 'r', username: 'a', deck: ['x'] }, 0, rng)
    await handleMessage(store, { type: 'join', roomId: 'r', username: 'b', deck: ['y'] }, 0, rng)
    await handleMessage(store, { type: 'selectMeme', roomId: 'r', username: 'a', meme: 'x' }, 0, rng)
    await handleMessage(store, { type: 'selectMeme', roomId: 'r', username: 'b', meme: 'y' }, 0, rng)
    await handleMessage(store, { type: 'voteForMeme', roomId: 'r', voter: 'a', voteFor: 'b' }, 0, rng)
    // b now has a point; deactivate then rejoin
    await handleDisconnectImmediate(store, 'r', 'b', rng)
    await handleMessage(store, { type: 'join', roomId: 'r', username: 'b', deck: ['ignored'] }, 0, rng)
    const s = await store.get('r')
    expect(s!.players.b.points).toBe(1)
    expect(s!.players.b.active).toBe(true)
    expect(s!.players.b.deck).toEqual(['y'])
  })
})

// helper that runs the deactivation path directly (no timers)
async function handleDisconnectImmediate(store: InMemoryStore, roomId: string, username: string, rng: () => number) {
  await handleDisconnect(store, roomId, username, situations, rng)
}
