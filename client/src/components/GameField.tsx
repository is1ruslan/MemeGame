import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useGameSocket } from '../hooks/useGameSocket'
import { getNickname, setNickname, clearNickname } from '../storage'
import { memes } from '../memes'
import EntryModal from './EntryModal'
import Header from './Header'
import Players from './Players'
import Situations from './Situations'
import MyMemes from './MyMemes'
import Footer from './Footer'
import PhoneBg from '../assets/icons/bg-phone.webp'
import TabletBg from '../assets/icons/bg-tablet.webp'
import PcBg from '../assets/icons/bg-pc.webp'

function generateDeck(): string[] {
  const deck: string[] = []
  while (deck.length < 9) {
    const meme = memes[Math.floor(Math.random() * memes.length)]
    if (!deck.includes(meme)) deck.push(meme)
  }
  return deck
}

export default function GameField() {
  const { id = '' } = useParams()
  const game = useGameSocket(id)
  const [username, setUsername] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(true)
  const [darkMode, setDarkMode] = useState(false)

  const remembered = useMemo(() => getNickname(id), [id])
  const session = game.session
  const me = username ? session?.players[username] : undefined

  /*
    Your hand is your own business. The server stores it and echoes it back, but
    nothing on the server ever reshuffles it - startNewRound only clears
    selectedMeme, and setDeck runs solely in response to our own changeDeck. So
    this client is the authority, and rendering from the echo only meant waiting
    out a round trip (measured 134 ms to production) before a swapped card
    appeared. Seed the hand from the server on join or resume, then keep it here.
  */
  const [deck, setDeck] = useState<string[]>([])
  const serverDeck = me?.deck

  useEffect(() => {
    // Only ever a seed: once we hold a hand, the local copy is ahead of the
    // echo and must not be overwritten by it.
    if (serverDeck?.length && deck.length === 0) setDeck(serverDeck)
  }, [serverDeck, deck.length])

  // dark mode side effect
  useEffect(() => {
    document.body.classList.toggle('dark', darkMode)
  }, [darkMode])

  const joinAs = (name: string, isResume: boolean) => {
    const existingDeck = session?.players[name]?.deck
    const hand = isResume && existingDeck && existingDeck.length ? existingDeck : generateDeck()
    setUsername(name)
    setNickname(id, name)
    setDeck(hand)
    game.join(name, hand)
    setShowModal(false)
  }

  const activeCount = session ? Object.values(session.players).filter((p) => p.active).length : 0
  const isGameStopped = session ? activeCount > 0 && session.stopGameVotes.length / activeCount >= 0.5 : false

  const share = async () => {
    const url = `${window.location.origin}/${id}`
    if (navigator.share) {
      try { await navigator.share({ title: 'Memezis', text: 'Заходи играть', url }) } catch { /* cancelled */ }
    } else if (navigator.clipboard) {
      try { await navigator.clipboard.writeText(url); alert('Ссылка скопирована') } catch { alert('Скопируй ссылку вручную: ' + url) }
    } else {
      alert('Скопируй ссылку вручную: ' + url)
    }
  }

  const leave = () => {
    if (username) {
      game.leave(username)
      clearNickname(id)
    }
    setUsername(null)
    setDeck([])
    setShowModal(true)
  }

  return (
    <div className={`game ${darkMode ? 'dark' : ''}`}>
      <EntryModal
        show={showModal}
        roomId={id}
        rememberedNickname={remembered}
        roomLink={`${window.location.host}/${id}`}
        onShare={share}
        onEnter={(name) => joinAs(name, false)}
        onContinue={(name) => joinAs(name, true)}
      />
      <Header darkMode={darkMode} setDarkMode={setDarkMode} />
      <Players
        session={session}
        voteForMeme={(target) => {
          if (!username || !session) return
          const targetPlayer = session.players[target]
          if (!targetPlayer?.selectedMeme) return
          if (activeCount === 1 || target !== username) game.voteForMeme(username, target)
        }}
        isGameStopped={isGameStopped}
        share={share}
        startNewGame={() => { if (isGameStopped) game.startNewGame() }}
      />
      <Situations session={session} />
      <MyMemes
        deck={deck}
        onUseCard={(meme) => { if (username && !me?.selectedMeme) game.selectMeme(username, meme) }}
        onSwapCard={(newDeck) => {
          setDeck(newDeck)                                  // paints now
          if (username) game.changeDeck(username, newDeck)  // persists for resume
        }}
      />
      <Footer
        session={session}
        onLeave={leave}
        onVoteStop={() => { if (username && session && !session.stopGameVotes.includes(username)) game.voteForStopGame(username) }}
        countUsers={activeCount}
        onShare={share}
      />
      {/*
        One <picture>, not three <img>. CSS `display: none` does not stop a
        browser fetching an <img src>, so the old markup pulled all three
        backgrounds - 4.4 MB - on every visit and then hid two of them.
        <source media> is resolved before the request, so only the matching
        image is ever downloaded. Breakpoints mirror the CSS they replace:
        >900px pc, 700-900px tablet, <700px phone.
      */}
      <div className="emojies-bg">
        <picture>
          <source media="(min-width: 901px)" srcSet={PcBg} />
          <source media="(min-width: 700px)" srcSet={TabletBg} />
          <img src={PhoneBg} alt="" />
        </picture>
      </div>
    </div>
  )
}
