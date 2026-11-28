import { useEffect, useRef } from 'react'
import { createMemePool, type MemePool } from '../memePool'

type MyMemesProps = {
  deck: string[]
  onUseCard: (meme: string) => void      // selectMeme (throw on the shared table)
  onSwapCard: (newDeck: string[]) => void // replace the clicked card with a fresh one
}

export default function MyMemes({ deck, onUseCard, onSwapCard }: MyMemesProps) {
  const poolRef = useRef<MemePool | null>(null)
  if (!poolRef.current) poolRef.current = createMemePool()
  const pool = poolRef.current

  // Download the next few cards while the player is still looking at this hand.
  // Without this the replacement is only chosen on click, so the browser has to
  // fetch it before it can paint - 0.2s on a warm CDN hit, up to 0.9s cold.
  useEffect(() => {
    void pool.warm(deck)
  }, [pool, deck])

  const changeCard = (index: number) => {
    const used = deck[index]
    const replacement = pool.take(deck)
    const newDeck = deck.map((m, i) => (i === index ? replacement : m))
    // First click of the round commits the selection (server ignores later ones);
    // every click also swaps the clicked card out for a new one.
    onUseCard(used)
    onSwapCard(newDeck)
    // Refill in the background so the next click is just as cheap.
    void pool.warm(newDeck)
  }

  return (
    <div className="container-ms">
      <ul className="memes-list">
        {deck.map((meme, index) => (
          <li key={index}>
            <button className="mem" onClick={() => changeCard(index)}>
              <img className="rounded mymemes" src={meme} alt="meme" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
