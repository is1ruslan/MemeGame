const KEY = 'memezis:rooms'

function readMap(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

function writeMap(map: Record<string, string>): void {
  localStorage.setItem(KEY, JSON.stringify(map))
}

export function getNickname(roomId: string): string | null {
  return readMap()[roomId] ?? null
}

export function setNickname(roomId: string, nickname: string): void {
  const map = readMap()
  map[roomId] = nickname
  writeMap(map)
}

export function clearNickname(roomId: string): void {
  const map = readMap()
  delete map[roomId]
  writeMap(map)
}
