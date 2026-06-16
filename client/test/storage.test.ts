import { describe, it, expect, beforeEach } from 'vitest'
import { getNickname, setNickname, clearNickname } from '../src/storage'

describe('storage', () => {
  beforeEach(() => localStorage.clear())

  it('returns null when no nickname is stored for a room', () => {
    expect(getNickname('room1')).toBeNull()
  })
  it('stores and reads a nickname per room', () => {
    setNickname('room1', 'alice')
    setNickname('room2', 'bob')
    expect(getNickname('room1')).toBe('alice')
    expect(getNickname('room2')).toBe('bob')
  })
  it('clears a nickname for one room only', () => {
    setNickname('room1', 'alice')
    setNickname('room2', 'bob')
    clearNickname('room1')
    expect(getNickname('room1')).toBeNull()
    expect(getNickname('room2')).toBe('bob')
  })
})
