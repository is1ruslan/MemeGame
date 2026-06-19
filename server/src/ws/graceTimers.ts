const timers = new Map<string, ReturnType<typeof setTimeout>>()

function key(roomId: string, username: string): string {
  return `${roomId}::${username}`
}

export function scheduleGrace(roomId: string, username: string, ms: number, onExpire: () => void): void {
  cancelGrace(roomId, username)
  timers.set(key(roomId, username), setTimeout(() => {
    timers.delete(key(roomId, username))
    onExpire()
  }, ms))
}

export function cancelGrace(roomId: string, username: string): void {
  const existing = timers.get(key(roomId, username))
  if (existing) {
    clearTimeout(existing)
    timers.delete(key(roomId, username))
  }
}
