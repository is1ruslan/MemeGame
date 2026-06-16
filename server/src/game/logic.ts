import type { Player, Session } from './types.js'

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

export function startNewRound(session: Session, all: string[], rng: () => number = Math.random): Session {
  const { situation, used } = pickSituation(session.usedSituations, all, rng)
  const players: Record<string, Player> = {}
  for (const [name, p] of Object.entries(session.players)) {
    players[name] = { ...p, selectedMeme: null }
  }
  return {
    ...session,
    currentSituation: situation,
    usedSituations: used,
    currentRound: session.currentRound + 1,
    votes: [],
    stopGameVotes: [],
    players,
  }
}

export function setConnected(session: Session, username: string, connected: boolean, now: number): Session {
  const p = session.players[username]
  if (!p) return session
  return {
    ...session,
    players: { ...session.players, [username]: { ...p, connected, disconnectedAt: connected ? null : now } },
  }
}

export function deactivatePlayer(session: Session, username: string, all: string[], rng: () => number = Math.random): Session {
  const p = session.players[username]
  if (!p) return session
  let next: Session = {
    ...session,
    players: { ...session.players, [username]: { ...p, active: false, connected: false } },
    votes: session.votes.filter((v) => v !== username),
    stopGameVotes: session.stopGameVotes.filter((v) => v !== username),
  }
  const active = activePlayers(next)
  if (active.length > 0 && next.votes.length >= active.length) {
    next = startNewRound(next, all, rng)
  }
  return next
}

export function hasLivingPlayers(session: Session): boolean {
  return Object.values(session.players).some((p) => p.active || p.connected)
}

export function voteForMeme(session: Session, voter: string, voteFor: string, all: string[], rng: () => number = Math.random): Session {
  if (session.votes.includes(voter)) return session
  const target = session.players[voteFor]
  if (!target) return session
  let next: Session = {
    ...session,
    votes: [...session.votes, voter],
    players: { ...session.players, [voteFor]: { ...target, points: target.points + 1 } },
  }
  if (next.votes.length >= activePlayers(next).length) {
    next = startNewRound(next, all, rng)
  }
  return next
}

export function voteForStopGame(session: Session, voter: string): Session {
  if (session.stopGameVotes.includes(voter)) return session
  return { ...session, stopGameVotes: [...session.stopGameVotes, voter] }
}

export function isGameStopped(session: Session): boolean {
  const active = activePlayers(session).length
  if (active === 0) return false
  return session.stopGameVotes.length / active >= 0.5
}

export function startNewGame(session: Session, all: string[], rng: () => number = Math.random): Session {
  const { situation, used } = pickSituation([], all, rng)
  const players: Record<string, Player> = {}
  for (const [name, p] of Object.entries(session.players)) {
    players[name] = { ...p, points: 0, selectedMeme: null }
  }
  return {
    ...session,
    currentSituation: situation,
    usedSituations: used,
    currentRound: 1,
    votes: [],
    stopGameVotes: [],
    players,
  }
}
