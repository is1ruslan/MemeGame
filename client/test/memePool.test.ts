import { describe, it, expect } from 'vitest'
import { createMemePool } from '../src/memePool'

const catalog = ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg', 'f.jpg', 'g.jpg', 'h.jpg']

/** A preloader that records what it was asked to fetch and always succeeds. */
function recorder() {
  const loaded: string[] = []
  return { loaded, preload: async (src: string) => { loaded.push(src) } }
}

describe('createMemePool', () => {
  it('fetches cards ahead of time and only hands out fetched ones', async () => {
    const { loaded, preload } = recorder()
    const pool = createMemePool({ catalog, size: 3, preload })

    await pool.warm([])

    expect(loaded).toHaveLength(3)
    expect(pool.ready()).toHaveLength(3)
    // The whole point: the card the player gets is one already in the browser
    // cache, so showing it costs a repaint instead of a round trip.
    expect(loaded).toContain(pool.take([]))
  })

  it('never hands out a card that is already in the hand', async () => {
    const hand = ['a.jpg', 'b.jpg', 'c.jpg']
    const { preload } = recorder()
    const pool = createMemePool({ catalog, size: 4, preload })

    await pool.warm(hand)

    for (let i = 0; i < 4; i++) {
      expect(hand).not.toContain(pool.take(hand))
    }
  })

  it('does not fetch a card that is already in the hand', async () => {
    const hand = ['a.jpg', 'b.jpg', 'c.jpg']
    const { loaded, preload } = recorder()
    const pool = createMemePool({ catalog, size: 3, preload })

    await pool.warm(hand)

    expect(loaded).toHaveLength(3)
    hand.forEach((card) => expect(loaded).not.toContain(card))
  })

  it('tops itself back up after a card is taken', async () => {
    const { loaded, preload } = recorder()
    const pool = createMemePool({ catalog, size: 2, preload })

    await pool.warm([])
    const taken = pool.take([])
    expect(pool.ready()).toHaveLength(1)

    await pool.warm([taken])

    expect(pool.ready()).toHaveLength(2)
    expect(loaded).toHaveLength(3)
  })

  it('does not re-fetch cards it already holds', async () => {
    const { loaded, preload } = recorder()
    const pool = createMemePool({ catalog, size: 3, preload })

    await pool.warm([])
    await pool.warm([])
    await pool.warm([])

    expect(loaded).toHaveLength(3)
  })

  it('still returns a usable card when nothing has been fetched yet', () => {
    // First click before warming finished, or offline. Degrading to the old
    // behaviour (a card the browser must go and fetch) is fine; returning
    // nothing is not.
    const pool = createMemePool({ catalog, size: 3, preload: () => new Promise(() => {}) })

    const card = pool.take(['a.jpg'])

    expect(catalog).toContain(card)
    expect(card).not.toBe('a.jpg')
  })

  it('drops a card that fails to download instead of handing it out', async () => {
    const twoCards = ['broken.jpg', 'good.jpg']
    const pool = createMemePool({
      catalog: twoCards,
      size: 2,
      preload: (src) => (src === 'broken.jpg' ? Promise.reject(new Error('404')) : Promise.resolve()),
    })

    await pool.warm([])

    expect(pool.ready()).toEqual(['good.jpg'])
    expect(pool.take([])).toBe('good.jpg')
  })

  it('does not retry a card that already failed', async () => {
    const attempts: string[] = []
    const pool = createMemePool({
      catalog: ['broken.jpg', 'good.jpg'],
      size: 2,
      preload: (src) => {
        attempts.push(src)
        return src === 'broken.jpg' ? Promise.reject(new Error('404')) : Promise.resolve()
      },
    })

    await pool.warm([])
    await pool.warm([])

    expect(attempts.filter((s) => s === 'broken.jpg')).toHaveLength(1)
  })

  it('terminates when the catalog is smaller than the pool', async () => {
    const { preload } = recorder()
    const pool = createMemePool({ catalog: ['only.jpg'], size: 5, preload })

    await pool.warm([])

    expect(pool.ready()).toEqual(['only.jpg'])
  })

  it('terminates when every card in a tiny catalog is in the hand', async () => {
    const { loaded, preload } = recorder()
    const pool = createMemePool({ catalog: ['a.jpg', 'b.jpg'], size: 3, preload })

    await pool.warm(['a.jpg', 'b.jpg'])

    expect(loaded).toHaveLength(0)
    // Nothing valid is left, but it must still answer rather than hang or throw.
    expect(typeof pool.take(['a.jpg', 'b.jpg'])).toBe('string')
  })
})
