import type { Session } from './types'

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
