import { memes } from './memes'

/**
 * A small pool of meme images that have already been downloaded, so swapping a
 * card in your hand costs a repaint instead of a network round trip.
 *
 * Why this exists
 * ---------------
 * Clicking a card used to pick a random meme out of the catalog and render it
 * on the spot. Nothing had ever fetched that file, so the browser had to go and
 * get it before it could paint anything. Measured against production:
 *
 *     cold file          0.64 - 0.92 s end to end   (TTFB alone ~0.55 s)
 *     warm Cloudflare    ~0.20 s
 *
 * That is the half-second gap. It used to feel instant only because the catalog
 * was smaller: with 100 files the browser cache filled up after a game or two
 * and a fresh card was usually already on disk. At 376 files it almost never is,
 * so the wait became the normal case rather than the exception.
 *
 * The fix is to fetch the next few cards while the player is still looking at
 * the current hand. We warm the HTTP cache rather than holding decoded bitmaps:
 * the network is the half-second, the decode is ~20 ms, and keeping megabytes of
 * decoded RGBA alive per card would cost a phone far more than it saves.
 *
 * The pool is a convenience, never a dependency. If it is empty - first click,
 * offline, a slow link, jsdom - `take` still returns a valid card. The swap is
 * then as slow as it used to be, which is the correct way to degrade.
 */

export type Preloader = (src: string) => Promise<unknown>

export type MemePool = {
  /** A card not in `exclude`, preferring one already downloaded. Synchronous. */
  take(exclude: readonly string[]): string
  /** Top the pool up to `size`, skipping anything in `exclude`. */
  warm(exclude: readonly string[]): Promise<void>
  /** The cards currently downloaded and ready. Exposed for tests. */
  ready(): readonly string[]
}

export type MemePoolOptions = {
  catalog?: readonly string[]
  size?: number
  preload?: Preloader
  random?: () => number
}

const preloadIntoCache: Preloader = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image()
    // The closure holds the element until the bytes land, so an in-flight
    // request is never collected. Afterwards we let it go: the HTTP cache is
    // what removes the wait, and retaining the decoded bitmap is not worth the
    // memory on a phone.
    img.onload = () => resolve(src)
    img.onerror = () => reject(new Error(`could not preload ${src}`))
    img.src = src
  })

export function createMemePool(options: MemePoolOptions = {}): MemePool {
  const {
    catalog = memes,
    // Nine cards in hand, one swapped per click: a handful of spares is plenty
    // to stay ahead of a player, and costs ~6 x 61 KB of cache.
    size = 6,
    preload = preloadIntoCache,
    random = Math.random,
  } = options

  const downloaded: string[] = []
  const inFlight = new Set<string>()
  const broken = new Set<string>()

  /**
   * Random probing keeps hands varied; the linear scan afterwards is what
   * guarantees termination when few candidates are left. The old code looped
   * `while (deck.includes(...))` on an unbounded random draw, which only
   * terminated because the catalog is much larger than a hand.
   */
  const pick = (rejected: (src: string) => boolean): string | null => {
    for (let i = 0; i < 24; i++) {
      const candidate = catalog[Math.floor(random() * catalog.length)]
      if (candidate !== undefined && !rejected(candidate)) return candidate
    }
    return catalog.find((candidate) => !rejected(candidate)) ?? null
  }

  const warm: MemePool['warm'] = async (exclude) => {
    const jobs: Promise<void>[] = []

    while (downloaded.length + inFlight.size < size) {
      const candidate = pick(
        (src) =>
          exclude.includes(src) ||
          downloaded.includes(src) ||
          inFlight.has(src) ||
          broken.has(src),
      )
      if (candidate === null) break

      inFlight.add(candidate)
      jobs.push(
        Promise.resolve(preload(candidate)).then(
          () => {
            inFlight.delete(candidate)
            if (!downloaded.includes(candidate)) downloaded.push(candidate)
          },
          () => {
            // A meme that 404s must not be handed to a player, and retrying it
            // every warm would waste a slot on every click.
            inFlight.delete(candidate)
            broken.add(candidate)
          },
        ),
      )
    }

    await Promise.all(jobs)
  }

  const take: MemePool['take'] = (exclude) => {
    const index = downloaded.findIndex((src) => !exclude.includes(src))
    if (index !== -1) return downloaded.splice(index, 1)[0]

    // Nothing ready: fall back to the old behaviour rather than to nothing.
    return (
      pick((src) => exclude.includes(src) || broken.has(src)) ??
      pick((src) => exclude.includes(src)) ??
      catalog[0]
    )
  }

  return { take, warm, ready: () => downloaded }
}
