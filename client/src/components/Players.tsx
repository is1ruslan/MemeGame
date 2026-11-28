import { useEffect, useState } from 'react'
import Confetti from 'react-confetti'
import { Modal, Button } from 'react-bootstrap'
import { ReactComponent as ShareIcon } from '../assets/icons/share-apple.svg'
import type { Session } from '../protocol'

type PlayersProps = {
  session: Session | null
  voteForMeme: (username: string) => void
  isGameStopped: boolean
  share: () => void
  startNewGame: () => void
}

export default function Players({ session, voteForMeme, isGameStopped, share, startNewGame }: PlayersProps) {
  const [playerStyles, setPlayerStyles] = useState<Record<string, string>>({})
  const [winners, setWinners] = useState<string[]>([])

  const users = session?.players ?? {}
  const activeNames = Object.keys(users).filter((name) => users[name].active)

  useEffect(() => {
    const playersPoints = activeNames.map((name) => ({ name, points: users[name].points }))
    const sorted = [...playersPoints].sort((a, b) => b.points - a.points)
    const uniquePoints = Array.from(new Set(sorted.map((p) => p.points)))
    const styles: Record<string, string> = {}
    uniquePoints.forEach((points, index) => {
      const style = index === 0 ? 'gold' : index === 1 ? 'silver' : index === 2 ? 'tan' : ''
      sorted.filter((p) => p.points === points).forEach((p) => (styles[p.name] = style))
    })
    setWinners(sorted.filter((p) => p.points === uniquePoints[0]).map((p) => p.name))
    setPlayerStyles(styles)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session])

  const players = activeNames.map((playerName, i) => {
    const playerData = users[playerName]
    const isVoted = session?.votes.includes(playerName) ? '✅' : ''

    return (
      <div key={i} className='player'>
        <h5 style={{ color: playerStyles[playerName] }}>{playerName + isVoted}</h5>
        <h6 style={{ color: playerStyles[playerName] }}>{playerData.points}</h6>
        <button onClick={() => voteForMeme(playerName)}>
          {playerData.selectedMeme ? (
            <img className='rounded selectedMeme' src={playerData.selectedMeme} alt='' />
          ) : (
            /*
              An empty slot is an empty element, not an <img src="">. Giving an
              <img> no usable src does not clear it: the spec marks that request
              broken, Chrome paints its broken-image glyph, and WebKit keeps the
              previously decoded bitmap on screen - which is why a phone still
              showed last round's meme lying on the table. .nomeme carries the
              size, so the table does not reflow.
            */
            <div className='rounded nomeme' aria-hidden='true' />
          )}
        </button>
      </div>
    )
  })

  const showWinners = isGameStopped
    ? winners.map((playerName, i) => <li key={i}><h4>{playerName}</h4></li>)
    : null

  return (
    <>
      <h2 className='round'>Раунд: {session?.currentRound}</h2>
      <div className="players">{players}</div>

      {isGameStopped && (
        <>
          <Confetti numberOfPieces={500} gravity={0.1} />
          <Modal centered className='modal' show={isGameStopped} onHide={() => {}}>
            <Modal.Header className='centered-modal'>
              <Modal.Title>И перед нами победитель🎉</Modal.Title>
            </Modal.Header>
            <Modal.Body className='centered-modal'>
              <ul className='winners'>{showWinners}</ul>
              <div className='few-buttons'>
                <Button className='modal-button' variant="warning" onClick={startNewGame}>
                  Начать новую игру
                </Button>
                <Button className='modal-button share' variant="warning" onClick={share}>
                  Поделиться
                  <div className='icon share-icon share-icon-end'><ShareIcon /></div>
                </Button>
              </div>
            </Modal.Body>
          </Modal>
        </>
      )}
    </>
  )
}
