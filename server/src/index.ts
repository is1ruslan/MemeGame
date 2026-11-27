import express from 'express'
import expressWs from 'express-ws'
import { createClient, type RedisClientType } from 'redis'
import { PORT, REDIS_URL, GRACE_MS, SESSION_TTL_SECONDS } from './config.js'
import { RedisStore } from './store/redisStore.js'
import { InMemoryStore } from './store/inMemoryStore.js'
import type { SessionStore } from './store/sessionStore.js'
import { situations } from './game/situations.js'
import { handleMessage, handleDisconnect } from './ws/connection.js'
import { setConnected } from './game/logic.js'
import { addToRoom, removeConn, broadcast, connectionsForUser, type Conn } from './ws/registry.js'
import { scheduleGrace, cancelGrace } from './ws/graceTimers.js'
import { withLock } from './ws/lock.js'
import type { ClientMessage } from './protocol.js'

async function main() {
  const { app } = expressWs(express())

  let store: SessionStore
  try {
    const client: RedisClientType = createClient({
      url: REDIS_URL,
      socket: {
        connectTimeout: 3000,
        reconnectStrategy: (retries) =>
          retries > 3 ? new Error('Redis unavailable') : Math.min(retries * 200, 1000),
      },
    })
    client.on('error', (e) => console.error('Redis error', e))
    await client.connect()
    store = new RedisStore(client, SESSION_TTL_SECONDS)
    console.log('Using Redis store at', REDIS_URL)
  } catch (e) {
    console.error('Redis unavailable, falling back to in-memory store', e)
    store = new InMemoryStore()
  }

  app.get('/health', (_req, res) => res.json({ ok: true }))

  // Both paths serve the same socket. '/' keeps local dev (ws://localhost:5000)
  // working unchanged; '/ws' lets a single public hostname put the static client
  // at '/' and the socket at '/ws' behind one reverse proxy.
  const handleConnection = (ws: Conn) => {
    ws.on('message', async (raw) => {
      let msg: ClientMessage
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage
      } catch {
        return
      }
      try {
        // Register this socket to its room and remember its identity.
        addToRoom(msg.roomId, ws)
        if (msg.type === 'join') {
          ws.username = msg.username
          cancelGrace(msg.roomId, msg.username) // reconnected within grace
        }

        const session = await handleMessage(store, msg, Date.now())
        if (session) broadcast(msg.roomId, session)

        if (msg.type === 'leave') {
          // leave already deactivated the player; forget identity on this socket
          ws.username = undefined
        }
      } catch (e) {
        console.error('message handling failed', e)
      }
    })

    ws.on('close', async () => {
      const { roomId, username } = ws
      removeConn(ws)
      if (!roomId || !username) return
      // If the player still has another live socket, do nothing.
      if (connectionsForUser(roomId, username).length > 0) return // another tab still open
      const stillConnected = await markDisconnected(store, roomId, username)
      if (stillConnected) broadcast(roomId, stillConnected)

      scheduleGrace(roomId, username, GRACE_MS, async () => {
        const next = await handleDisconnect(store, roomId, username, situations)
        if (next) broadcast(roomId, next)
      })
    })
  }

  app.ws('/', handleConnection)
  app.ws('/ws', handleConnection)

  app.listen(PORT, () => console.log(`Server listening on ${PORT}`))

  async function markDisconnected(store: SessionStore, roomId: string, username: string) {
    return withLock(roomId, async () => {
      const session = await store.get(roomId)
      if (!session || !session.players[username]) return null
      const next = setConnected(session, username, false, Date.now())
      await store.save(next)
      return next
    })
  }
}

main().catch((e) => {
  console.error('fatal', e)
  process.exit(1)
})
