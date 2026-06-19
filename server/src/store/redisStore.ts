import type { RedisClientType } from 'redis'
import type { Session } from '../game/types.js'
import type { SessionStore } from './sessionStore.js'

export class RedisStore implements SessionStore {
  constructor(
    private client: RedisClientType,
    private ttlSeconds: number,
  ) {}

  private key(roomId: string): string {
    return `memezis:session:${roomId}`
  }

  async get(roomId: string): Promise<Session | null> {
    const raw = await this.client.get(this.key(roomId))
    return raw ? (JSON.parse(raw) as Session) : null
  }

  async save(session: Session): Promise<void> {
    await this.client.set(this.key(session.roomId), JSON.stringify(session), { EX: this.ttlSeconds })
  }

  async delete(roomId: string): Promise<void> {
    await this.client.del(this.key(roomId))
  }
}
