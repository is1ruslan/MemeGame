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

  it('concurrent selectMeme and changeDeck do not lose the selection', async () => {
    const store = new InMemoryStore()
    await handleMessage(store, { type: 'join', roomId: 'r', username: 'a', deck: ['A', 'B', 'C'] }, 0, rng)
    // The client fires selectMeme and changeDeck back-to-back; the server must
    // not let the second read a stale snapshot and clobber selectedMeme.
    await Promise.all([
      handleMessage(store, { type: 'selectMeme', roomId: 'r', username: 'a', meme: 'A' }, 0, rng),
      handleMessage(store, { type: 'changeDeck', roomId: 'r', username: 'a', deck: ['X', 'B', 'C'] }, 0, rng),
    ])
    const s = await store.get('r')
    expect(s!.players.a.selectedMeme).toBe('A')
    expect(s!.players.a.deck).toEqual(['X', 'B', 'C'])
  })

  it('concurrent votes from two players both count', async () => {
    const store = new InMemoryStore()
    await handleMessage(store, { type: 'join', roomId: 'r', username: 'a', deck: ['A'] }, 0, rng)
    await handleMessage(store, { type: 'join', roomId: 'r', username: 'b', deck: ['B'] }, 0, rng)
    await handleMessage(store, { type: 'join', roomId: 'r', username: 'c', deck: ['C'] }, 0, rng)
    await handleMessage(store, { type: 'selectMeme', roomId: 'r', username: 'c', meme: 'C' }, 0, rng)
    // Two voters vote at the same time; both votes must be recorded.
    await Promise.all([
      handleMessage(store, { type: 'voteForMeme', roomId: 'r', voter: 'a', voteFor: 'c' }, 0, rng),
      handleMessage(store, { type: 'voteForMeme', roomId: 'r', voter: 'b', voteFor: 'c' }, 0, rng),
    ])
    const s = await store.get('r')
    expect(s!.votes.sort()).toEqual(['a', 'b'])
    expect(s!.players.c.points).toBe(2)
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
