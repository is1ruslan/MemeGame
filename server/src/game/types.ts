export type Player = {
  username: string
  points: number
  deck: string[]
  selectedMeme: string | null
  connected: boolean
  active: boolean
  disconnectedAt: number | null
}

export type Session = {
  roomId: string
  currentSituation: string
  currentRound: number
  votes: string[]
  stopGameVotes: string[]
  usedSituations: string[]
  players: Record<string, Player>
}
