import type { SessionStore } from '../store/sessionStore.js'
import type { ClientMessage } from '../protocol.js'
import { situations } from '../game/situations.js'
import {
  createSession, joinPlayer, selectMeme, setDeck, voteForMeme,
  voteForStopGame, startNewGame, deactivatePlayer, hasLivingPlayers,
} from '../game/logic.js'
import type { Session } from '../game/types.js'
import { withLock } from './lock.js'

/** Apply a client message to the store. Returns the affected session (for broadcast) or null. */
export function handleMessage(
  store: SessionStore,
  msg: ClientMessage,
  now: number,
  rng: () => number = Math.random,
): Promise<Session | null> {
  // Serialize per room so concurrent messages (e.g. selectMeme + changeDeck, or
  // two simultaneous votes) can't read a stale session and clobber each other.
  return withLock(msg.roomId, () => applyMessage(store, msg, now, rng))
}

async function applyMessage(
  store: SessionStore,
  msg: ClientMessage,
  now: number,
  rng: () => number,
): Promise<Session | null> {
  let session = await store.get(msg.roomId)
  if (!session) {
    // peek and join bootstrap a room; other messages on a missing room are ignored
    if (msg.type !== 'peek' && msg.type !== 'join') return null
    session = createSession(msg.roomId, situations, rng)
  }

  switch (msg.type) {
    case 'peek':
      break
    case 'join':
      session = joinPlayer(session, msg.username, msg.deck)
      break
    case 'selectMeme':
      session = selectMeme(session, msg.username, msg.meme)
      break
    case 'changeDeck':
      session = setDeck(session, msg.username, msg.deck)
      break
    case 'voteForMeme':
      session = voteForMeme(session, msg.voter, msg.voteFor, situations, rng)
      break
    case 'voteForStopGame':
      session = voteForStopGame(session, msg.voter)
      break
    case 'startNewGame':
      session = startNewGame(session, situations, rng)
      break
    case 'leave':
      session = deactivatePlayer(session, msg.username, situations, rng)
      break
  }

  await store.save(session)
  return session
}

/** Grace-expired (or explicit leave) deactivation. Deletes the room if no one remains. */
export function handleDisconnect(
  store: SessionStore,
  roomId: string,
  username: string,
  all: string[] = situations,
  rng: () => number = Math.random,
): Promise<Session | null> {
  return withLock(roomId, async () => {
    const session = await store.get(roomId)
    if (!session) return null
    const next = deactivatePlayer(session, username, all, rng)
    if (!hasLivingPlayers(next)) {
      await store.delete(roomId)
      return null
    }
    await store.save(next)
    return next
  })
}
