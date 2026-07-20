import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent } from '@testing-library/react'
import MyMemes from '../src/components/MyMemes'

function setup() {
  const onUseCard = vi.fn()
  const onSwapCard = vi.fn()
  const deck = ['A.png', 'B.png', 'C.png']
  const { container } = render(
    <MyMemes deck={deck} onUseCard={onUseCard} onSwapCard={onSwapCard} />,
  )
  const buttons = container.querySelectorAll('button.mem')
  return { onUseCard, onSwapCard, buttons, deck }
}

describe('MyMemes', () => {
  it('clicking a card throws it on the table and replaces it in hand', () => {
    const { onUseCard, onSwapCard, buttons } = setup()
    fireEvent.click(buttons[0])
    // the clicked card is the one sent to the table
    expect(onUseCard).toHaveBeenCalledWith('A.png')
    // and the deck comes back with that slot replaced, others untouched
    expect(onSwapCard).toHaveBeenCalledTimes(1)
    const newDeck = onSwapCard.mock.calls[0][0] as string[]
    expect(newDeck).toHaveLength(3)
    expect(newDeck[0]).not.toBe('A.png')
    expect(newDeck[1]).toBe('B.png')
    expect(newDeck[2]).toBe('C.png')
  })

  it('the replacement card is not already in the deck', () => {
    const { onSwapCard, buttons, deck } = setup()
    fireEvent.click(buttons[2])
    const newDeck = onSwapCard.mock.calls[0][0] as string[]
    expect(deck.includes(newDeck[2])).toBe(false)
  })
})
