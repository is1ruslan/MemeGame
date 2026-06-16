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

export type ClientMessage =
  | { type: 'peek'; roomId: string }
  | { type: 'join'; roomId: string; username: string; deck: string[] }
  | { type: 'selectMeme'; roomId: string; username: string; meme: string }
  | { type: 'changeDeck'; roomId: string; username: string; deck: string[] }
  | { type: 'voteForMeme'; roomId: string; voter: string; voteFor: string }
  | { type: 'voteForStopGame'; roomId: string; voter: string }
  | { type: 'startNewGame'; roomId: string }
  | { type: 'leave'; roomId: string; username: string }

export type ServerMessage =
  | { type: 'state'; session: Session }
  | { type: 'error'; message: string }
