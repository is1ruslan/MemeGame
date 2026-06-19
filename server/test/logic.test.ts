import { describe, it, expect } from 'vitest'
import { createSession, pickSituation } from '../src/game/logic'
import { joinPlayer, setDeck, selectMeme, activePlayers } from '../src/game/logic'
import { voteForMeme, startNewRound, voteForStopGame, isGameStopped, startNewGame } from '../src/game/logic'
import { setConnected, deactivatePlayer, hasLivingPlayers } from '../src/game/logic'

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

function twoPlayers() {
  let s = createSession('r', SITS, () => 0)
  s = joinPlayer(s, 'a', ['x'])
  s = joinPlayer(s, 'b', ['y'])
  s = selectMeme(s, 'a', 'x')
  s = selectMeme(s, 'b', 'y')
  return s
}

describe('voteForMeme', () => {
  it('awards a point and records the voter', () => {
    let s = twoPlayers()
    s = voteForMeme(s, 'a', 'b', SITS, () => 0)
    expect(s.players.b.points).toBe(1)
    expect(s.votes).toContain('a')
  })
  it('ignores a duplicate vote from the same voter', () => {
    let s = twoPlayers()
    s = voteForMeme(s, 'a', 'b', SITS, () => 0)
    s = voteForMeme(s, 'a', 'b', SITS, () => 0)
    expect(s.players.b.points).toBe(1)
  })
  it('starts a new round once all active players have voted', () => {
    let s = twoPlayers()
    s = voteForMeme(s, 'a', 'b', SITS, () => 0)
    s = voteForMeme(s, 'b', 'a', SITS, () => 0)
    expect(s.currentRound).toBe(2)
    expect(s.votes).toEqual([])
    expect(s.players.a.selectedMeme).toBeNull()
    expect(s.players.b.selectedMeme).toBeNull()
  })
})

describe('voteForStopGame / isGameStopped', () => {
  it('stops when >= 50% of active players vote to stop', () => {
    let s = twoPlayers()
    expect(isGameStopped(s)).toBe(false)
    s = voteForStopGame(s, 'a')
    expect(isGameStopped(s)).toBe(true) // 1/2 = 0.5
  })
  it('does not double-count a repeated stop vote', () => {
    let s = twoPlayers()
    s = voteForStopGame(s, 'a')
    s = voteForStopGame(s, 'a')
    expect(s.stopGameVotes).toEqual(['a'])
  })
})

describe('startNewGame', () => {
  it('resets points and round but keeps players and decks', () => {
    let s = twoPlayers()
    s = voteForMeme(s, 'a', 'b', SITS, () => 0) // b has a point
    s = startNewGame(s, SITS, () => 0)
    expect(s.currentRound).toBe(1)
    expect(s.players.b.points).toBe(0)
    expect(s.players.b.deck).toEqual(['y'])
    expect(s.players.b.selectedMeme).toBeNull()
    expect(s.votes).toEqual([])
  })
})

describe('setConnected', () => {
  it('marks disconnected with a timestamp but keeps active', () => {
    let s = joinPlayer(createSession('r', SITS, () => 0), 'a', [])
    s = setConnected(s, 'a', false, 1000)
    expect(s.players.a.connected).toBe(false)
    expect(s.players.a.active).toBe(true)
    expect(s.players.a.disconnectedAt).toBe(1000)
  })
})

describe('deactivatePlayer', () => {
  it('hides the player and clears their votes', () => {
    let s = twoPlayers()
    s = voteForStopGame(s, 'a')
    s = deactivatePlayer(s, 'a', SITS, () => 0)
    expect(s.players.a.active).toBe(false)
    expect(s.players.a.connected).toBe(false)
    expect(s.stopGameVotes).not.toContain('a')
  })
  it('keeps the player record and points for restore', () => {
    let s = twoPlayers()
    s = voteForMeme(s, 'a', 'b', SITS, () => 0) // b: 1 point
    s = deactivatePlayer(s, 'b', SITS, () => 0)
    expect(s.players.b.points).toBe(1)
  })
  it('advances the round when the remaining active player has already voted', () => {
    // a and b active, a voted, b still has not. Deactivating b should complete the round.
    let s = twoPlayers()
    s = voteForMeme(s, 'a', 'b', SITS, () => 0) // votes: [a], round not yet complete (2 active)
    expect(s.currentRound).toBe(1)
    s = deactivatePlayer(s, 'b', SITS, () => 0) // now 1 active (a), a already voted -> round completes
    expect(s.currentRound).toBe(2)
  })
})

describe('hasLivingPlayers', () => {
  it('is false when everyone is inactive and disconnected', () => {
    let s = joinPlayer(createSession('r', SITS, () => 0), 'a', [])
    s = deactivatePlayer(s, 'a', SITS, () => 0)
    expect(hasLivingPlayers(s)).toBe(false)
  })
})
