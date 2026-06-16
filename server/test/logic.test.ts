import { describe, it, expect } from 'vitest'
import { createSession, pickSituation } from '../src/game/logic'
import { joinPlayer, setDeck, selectMeme, activePlayers } from '../src/game/logic'

const SITS = ['a', 'b', 'c']

describe('pickSituation', () => {
  it('picks from unused situations and appends to used', () => {
    const { situation, used } = pickSituation(['a'], SITS, () => 0)
    expect(situation).toBe('b') // remaining = [b, c], index 0
    expect(used).toEqual(['a', 'b'])
  })

  it('resets the pool when all are used', () => {
    const { situation, used } = pickSituation(['a', 'b', 'c'], SITS, () => 0)
    expect(situation).toBe('a')
    expect(used).toEqual(['a']) // pool reset, only the new pick remains
  })
})

describe('createSession', () => {
  it('creates a round-1 session with one used situation and no players', () => {
    const s = createSession('room1', SITS, () => 0)
    expect(s.roomId).toBe('room1')
    expect(s.currentRound).toBe(1)
    expect(s.currentSituation).toBe('a')
    expect(s.usedSituations).toEqual(['a'])
    expect(s.players).toEqual({})
    expect(s.votes).toEqual([])
    expect(s.stopGameVotes).toEqual([])
  })
})

describe('joinPlayer', () => {
  it('creates a fresh active player with the provided deck', () => {
    const s = createSession('r', SITS, () => 0)
    const s2 = joinPlayer(s, 'alice', ['m1', 'm2'])
    expect(s2.players.alice).toEqual({
      username: 'alice', points: 0, deck: ['m1', 'm2'],
      selectedMeme: null, connected: true, active: true, disconnectedAt: null,
    })
  })

  it('restores an existing player keeping points and deck', () => {
    let s = createSession('r', SITS, () => 0)
    s = joinPlayer(s, 'alice', ['m1'])
    s = { ...s, players: { ...s.players, alice: { ...s.players.alice, points: 5, active: false, connected: false, disconnectedAt: 123 } } }
    const s2 = joinPlayer(s, 'alice', ['ignored'])
    expect(s2.players.alice.points).toBe(5)
    expect(s2.players.alice.deck).toEqual(['m1'])
    expect(s2.players.alice.active).toBe(true)
    expect(s2.players.alice.connected).toBe(true)
    expect(s2.players.alice.disconnectedAt).toBeNull()
  })
})

describe('selectMeme', () => {
  it('sets the selected meme', () => {
    let s = joinPlayer(createSession('r', SITS, () => 0), 'a', ['x'])
    s = selectMeme(s, 'a', 'x')
    expect(s.players.a.selectedMeme).toBe('x')
  })
  it('ignores a second selection in the same round', () => {
    let s = joinPlayer(createSession('r', SITS, () => 0), 'a', ['x', 'y'])
    s = selectMeme(s, 'a', 'x')
    s = selectMeme(s, 'a', 'y')
    expect(s.players.a.selectedMeme).toBe('x')
  })
})

describe('setDeck', () => {
  it('replaces the player deck', () => {
    let s = joinPlayer(createSession('r', SITS, () => 0), 'a', ['x'])
    s = setDeck(s, 'a', ['p', 'q'])
    expect(s.players.a.deck).toEqual(['p', 'q'])
  })
})

describe('activePlayers', () => {
  it('returns only active players', () => {
    let s = joinPlayer(joinPlayer(createSession('r', SITS, () => 0), 'a', []), 'b', [])
    s = { ...s, players: { ...s.players, b: { ...s.players.b, active: false } } }
    expect(activePlayers(s).map((p) => p.username)).toEqual(['a'])
  })
})
