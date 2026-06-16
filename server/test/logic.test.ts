import { describe, it, expect } from 'vitest'
import { createSession, pickSituation } from '../src/game/logic'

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
