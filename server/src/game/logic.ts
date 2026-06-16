import type { Player, Session } from './types'

export function pickSituation(
  used: string[],
  all: string[],
  rng: () => number = Math.random,
): { situation: string; used: string[] } {
  const remaining = all.filter((s) => !used.includes(s))
  if (remaining.length === 0) {
    const situation = all[Math.floor(rng() * all.length)]
    return { situation, used: [situation] }
  }
  const situation = remaining[Math.floor(rng() * remaining.length)]
  return { situation, used: [...used, situation] }
}

export function createSession(
  roomId: string,
  all: string[],
  rng: () => number = Math.random,
): Session {
  const { situation, used } = pickSituation([], all, rng)
  return {
    roomId,
    currentSituation: situation,
    currentRound: 1,
    votes: [],
    stopGameVotes: [],
    usedSituations: used,
    players: {},
  }
}

function newPlayer(username: string, deck: string[]): Player {
  return { username, points: 0, deck, selectedMeme: null, connected: true, active: true, disconnectedAt: null }
}

export function joinPlayer(session: Session, username: string, deck: string[]): Session {
  const existing = session.players[username]
  const player: Player = existing
    ? { ...existing, connected: true, active: true, disconnectedAt: null, deck: existing.deck.length ? existing.deck : deck }
    : newPlayer(username, deck)
  return { ...session, players: { ...session.players, [username]: player } }
}

export function setDeck(session: Session, username: string, deck: string[]): Session {
  const p = session.players[username]
  if (!p) return session
  return { ...session, players: { ...session.players, [username]: { ...p, deck } } }
}

export function selectMeme(session: Session, username: string, meme: string): Session {
  const p = session.players[username]
  if (!p || p.selectedMeme) return session
  return { ...session, players: { ...session.players, [username]: { ...p, selectedMeme: meme } } }
}

export function activePlayers(session: Session): Player[] {
  return Object.values(session.players).filter((p) => p.active)
}
