import type { Session } from '../game/types'

export interface SessionStore {
  get(roomId: string): Promise<Session | null>
  save(session: Session): Promise<void>
  delete(roomId: string): Promise<void>
}
