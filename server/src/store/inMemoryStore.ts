import type { Session } from '../game/types.js'
import type { SessionStore } from './sessionStore.js'

export class InMemoryStore implements SessionStore {
  private map = new Map<string, Session>()

  async get(roomId: string): Promise<Session | null> {
    const s = this.map.get(roomId)
    return s ? structuredClone(s) : null
  }
  async save(session: Session): Promise<void> {
    this.map.set(session.roomId, structuredClone(session))
  }
  async delete(roomId: string): Promise<void> {
    this.map.delete(roomId)
  }
}
