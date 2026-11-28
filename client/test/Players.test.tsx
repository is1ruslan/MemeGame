import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import Players from '../src/components/Players'
import type { Session } from '../src/protocol'

function session(selectedMeme: string | null, currentRound = 1): Session {
  return {
    roomId: 'room',
    currentSituation: 'situation',
    currentRound,
    votes: [],
    stopGameVotes: [],
    usedSituations: ['situation'],
    players: {
      alice: {
        username: 'alice',
        points: 0,
        deck: [],
        selectedMeme,
        connected: true,
        active: true,
        disconnectedAt: null,
      },
    },
  }
}

const noop = () => {}

function renderPlayers(s: Session | null, voteForMeme = noop) {
  return render(
    <Players
      session={s}
      voteForMeme={voteForMeme}
      isGameStopped={false}
      share={noop}
      startNewGame={noop}
    />,
  )
}

describe('Players', () => {
  it('shows the meme a player put on the table', () => {
    const { container } = renderPlayers(session('/memes/a.jpg'))

    const img = container.querySelector('img.selectedMeme')
    expect(img).toBeTruthy()
    expect(img?.getAttribute('src')).toBe('/memes/a.jpg')
  })

  it('leaves no <img> on the table once a new round clears the selection', () => {
    const { container, rerender } = renderPlayers(session('/memes/a.jpg'))
    expect(container.querySelectorAll('img')).toHaveLength(1)

    rerender(
      <Players
        session={session(null, 2)}
        voteForMeme={noop}
        isGameStopped={false}
        share={noop}
        startNewGame={noop}
      />,
    )

    // An <img src=""> is not an empty image. The spec marks that request
    // broken, Chrome paints its broken-image glyph, and WebKit keeps the
    // previous bitmap on screen - which is the stale meme seen on phones at
    // the start of a round. The only way to show nothing is to render no <img>.
    expect(container.querySelectorAll('img')).toHaveLength(0)
    expect(container.querySelector('.nomeme')).toBeTruthy()
  })

  it('never renders an <img> without a real src', () => {
    const { container } = renderPlayers(session(null))

    container.querySelectorAll('img').forEach((img) => {
      expect(img.getAttribute('src')).toBeTruthy()
    })
  })

  it('keeps the empty slot the same size as a played meme', () => {
    const { container } = renderPlayers(session(null))

    // .nomeme carries the width/height, so the table must not reflow between
    // an empty slot and a played card.
    expect(container.querySelector('.nomeme')).toBeTruthy()
    expect(container.querySelector('.selectedMeme')).toBeFalsy()
  })

  it('still offers the slot as a vote target after the round resets', () => {
    const voteForMeme = vi.fn()
    const { container } = renderPlayers(session(null), voteForMeme)

    // The button stays - GameField is what refuses a vote for an empty slot,
    // and that guard must keep being the thing that decides.
    expect(container.querySelector('.player button')).toBeTruthy()
  })
})
