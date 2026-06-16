import { useCallback, useEffect, useRef, useState } from 'react'
import { WS_URL } from '../config'
import type { ClientMessage, ServerMessage, Session } from '../protocol'

export type GameSocket = {
  session: Session | null
  connected: boolean
  peek: () => void
  join: (username: string, deck: string[]) => void
  selectMeme: (username: string, meme: string) => void
  changeDeck: (username: string, deck: string[]) => void
  voteForMeme: (voter: string, voteFor: string) => void
  voteForStopGame: (voter: string) => void
  startNewGame: () => void
  leave: (username: string) => void
}

export function useGameSocket(roomId: string): GameSocket {
  const [session, setSession] = useState<Session | null>(null)
  const [connected, setConnected] = useState(false)
  const socketRef = useRef<WebSocket | null>(null)

  const send = useCallback((msg: ClientMessage) => {
    const ws = socketRef.current
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
  }, [])

  useEffect(() => {
    const ws = new WebSocket(WS_URL)
    socketRef.current = ws
    ws.onopen = () => {
      setConnected(true)
      ws.send(JSON.stringify({ type: 'peek', roomId } satisfies ClientMessage))
    }
    ws.onmessage = (ev) => {
      const data = JSON.parse(ev.data) as ServerMessage
      if (data.type === 'state') setSession(data.session)
    }
    ws.onclose = () => setConnected(false)
    return () => ws.close()
  }, [roomId])

  return {
    session,
    connected,
    peek: () => send({ type: 'peek', roomId }),
    join: (username, deck) => send({ type: 'join', roomId, username, deck }),
    selectMeme: (username, meme) => send({ type: 'selectMeme', roomId, username, meme }),
    changeDeck: (username, deck) => send({ type: 'changeDeck', roomId, username, deck }),
    voteForMeme: (voter, voteFor) => send({ type: 'voteForMeme', roomId, voter, voteFor }),
    voteForStopGame: (voter) => send({ type: 'voteForStopGame', roomId, voter }),
    startNewGame: () => send({ type: 'startNewGame', roomId }),
    leave: (username) => send({ type: 'leave', roomId, username }),
  }
}
