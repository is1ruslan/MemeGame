import type { WebSocket } from 'ws'
import type { Session } from '../game/types.js'
import type { ServerMessage } from '../protocol.js'

export type Conn = WebSocket & { roomId?: string; username?: string }

const rooms = new Map<string, Set<Conn>>()

export function addToRoom(roomId: string, conn: Conn): void {
  conn.roomId = roomId
  let set = rooms.get(roomId)
  if (!set) {
    set = new Set()
    rooms.set(roomId, set)
  }
  set.add(conn)
}

export function removeConn(conn: Conn): void {
  if (!conn.roomId) return
  const set = rooms.get(conn.roomId)
  if (!set) return
  set.delete(conn)
  if (set.size === 0) rooms.delete(conn.roomId)
}

export function broadcast(roomId: string, session: Session): void {
  const set = rooms.get(roomId)
  if (!set) return
  const payload: ServerMessage = { type: 'state', session }
  const data = JSON.stringify(payload)
  for (const conn of set) {
    if (conn.readyState === conn.OPEN) conn.send(data)
  }
}

export function connectionsForUser(roomId: string, username: string): Conn[] {
  const set = rooms.get(roomId)
  if (!set) return []
  return [...set].filter((c) => c.username === username)
}
