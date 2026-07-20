import { memes } from '../memes'

type MyMemesProps = {
  deck: string[]
  onUseCard: (meme: string) => void      // selectMeme (throw on the shared table)
  onSwapCard: (newDeck: string[]) => void // replace the clicked card with a fresh one
}

export default function MyMemes({ deck, onUseCard, onSwapCard }: MyMemesProps) {
  const changeCard = (index: number) => {
    const used = deck[index]
    let rand = Math.floor(Math.random() * memes.length)
    while (deck.includes(memes[rand])) {
      rand = Math.floor(Math.random() * memes.length)
    }
    const newDeck = deck.map((m, i) => (i === index ? memes[rand] : m))
    // First click of the round commits the selection (server ignores later ones);
    // every click also swaps the clicked card out for a new one.
    onUseCard(used)
    onSwapCard(newDeck)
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
