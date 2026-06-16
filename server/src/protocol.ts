import type { Session } from './game/types.js'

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
