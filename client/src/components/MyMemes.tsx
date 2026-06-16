import { memes } from '../memes'

type MyMemesProps = {
  deck: string[]
  onUseCard: (meme: string) => void      // selectMeme
  onSwapCard: (newDeck: string[]) => void // changeDeck after swapping the used card
}

export default function MyMemes({ deck, onUseCard, onSwapCard }: MyMemesProps) {
  const changeCard = (index: number) => {
    const used = deck[index]
    let rand = Math.floor(Math.random() * memes.length)
    while (deck.includes(memes[rand])) {
      rand = Math.floor(Math.random() * memes.length)
    }
    const newDeck = deck.map((m, i) => (i === index ? memes[rand] : m))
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
