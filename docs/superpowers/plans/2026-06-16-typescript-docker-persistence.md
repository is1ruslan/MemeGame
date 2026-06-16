# Memezis TypeScript + Docker Refactor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refactor the Memezis meme game (React client + Express WebSocket server) to TypeScript, containerize it with Docker + Redis, and add session persistence so players keep their name, deck, and score across disconnects within a room.

**Architecture:** A TypeScript Express + `express-ws` server keeps durable game state in Redis behind a `SessionStore` interface, with all game rules expressed as **pure functions** (easy to TDD). An in-memory connection registry tracks live sockets per room, detects `close`, and applies a grace period before a disconnected player is deactivated (hidden from others, excluded from vote math) while their record is kept for restore. A Vite + React + TypeScript client drives identity via `localStorage` (`roomId → nickname`) to offer "continue as old nickname" vs "join as new player", reports its deck to the server, and renders the server-authoritative session state.

**Tech Stack:** Server — Node 20, TypeScript, Express 4, `express-ws`, `redis` (node-redis v4), Vitest. Client — Vite, React 18, TypeScript, react-router v6, react-bootstrap, react-confetti, Vitest + Testing Library. Infra — Docker, docker-compose, nginx (static client), Redis 7.

---

## File Structure

### Server (`server/`)
```
server/
  package.json            # TS deps + scripts (rewritten)
  tsconfig.json           # strict TS config
  vitest.config.ts        # test runner
  Dockerfile              # multi-stage build -> node dist
  .dockerignore
  src/
    index.ts              # bootstrap express-ws, redis, wire handlers
    config.ts             # PORT, REDIS_URL, GRACE_MS, SESSION_TTL_SECONDS
    protocol.ts           # ClientMessage / ServerMessage discriminated unions
    game/
      types.ts            # Session, Player
      situations.ts       # typed situations list (migrated from situationsList.js)
      logic.ts            # PURE game functions (TDD target)
    store/
      sessionStore.ts     # SessionStore interface
      inMemoryStore.ts    # InMemoryStore (tests + fallback)
      redisStore.ts       # RedisStore
    ws/
      registry.ts         # roomId -> live sockets, broadcast
      graceTimers.ts      # schedule/cancel per-player grace timers
      connection.ts       # message dispatch + close handling
  test/
    logic.test.ts
    inMemoryStore.test.ts
    connection.test.ts
```

### Client (`client/`)
```
client/
  package.json            # Vite + React + TS (rewritten from root package.json)
  tsconfig.json
  tsconfig.node.json
  vite.config.ts
  index.html              # moved from public/index.html, Vite-style
  Dockerfile              # build -> nginx
  nginx.conf
  .dockerignore
  .env.example            # VITE_WS_URL
  src/
    main.tsx              # entry (was src/index.js)
    index.css             # moved as-is
    protocol.ts           # shared message + Session types (mirrors server)
    config.ts             # reads import.meta.env.VITE_WS_URL
    storage.ts            # localStorage helpers (roomId -> nickname)
    memes.ts              # meme URL list (migrated from memes/selected2.js)
    hooks/useGameSocket.ts   # WS connection + state + actions
    components/
      App.tsx
      GameField.tsx
      EntryModal.tsx      # NEW: nickname / resume flow
      Start.tsx
      Header.tsx
      Footer.tsx
      Players.tsx
      Situations.tsx
      MyMemes.tsx
    assets/               # icons/ + memes images moved here
  test/
    storage.test.ts
    useGameSocket.test.ts (optional smoke)
```

### Root
```
docker-compose.yml
README.md (updated run instructions)
```

---

## Phase 0 — Server scaffold

### Task 0: Initialize the TypeScript server project

**Files:**
- Modify: `server/package.json`
- Create: `server/tsconfig.json`, `server/vitest.config.ts`, `server/.dockerignore`

- [ ] **Step 1: Rewrite `server/package.json`**

```json
{
  "name": "memezis-server",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "main": "dist/index.js",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc -p tsconfig.json",
    "start": "node dist/index.js",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "express": "^4.18.2",
    "express-ws": "^5.0.2",
    "redis": "^4.6.13"
  },
  "devDependencies": {
    "@types/express": "^4.17.21",
    "@types/express-ws": "^3.0.4",
    "@types/node": "^20.11.0",
    "@types/ws": "^8.5.10",
    "tsx": "^4.7.0",
    "typescript": "^5.4.0",
    "vitest": "^1.4.0"
  }
}
```

- [ ] **Step 2: Create `server/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": false,
    "sourceMap": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist", "test"]
}
```

- [ ] **Step 3: Create `server/vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
})
```

- [ ] **Step 4: Create `server/.dockerignore`**

```
node_modules
dist
test
*.log
```

- [ ] **Step 5: Install and verify**

Run: `cd server && npm install && npx tsc --noEmit`
Expected: install succeeds; `tsc` prints nothing (no `src` files yet is fine — if it errors "No inputs were found", that's expected until Task 1; proceed).

- [ ] **Step 6: Commit**

```bash
git add server/package.json server/tsconfig.json server/vitest.config.ts server/.dockerignore server/package-lock.json
git commit -m "chore(server): scaffold TypeScript project"
```

---

## Phase 1 — Server domain types & data

### Task 1: Domain types

**Files:**
- Create: `server/src/game/types.ts`

- [ ] **Step 1: Create `server/src/game/types.ts`**

```ts
export type Player = {
  username: string
  points: number
  deck: string[]
  selectedMeme: string | null
  connected: boolean
  active: boolean
  disconnectedAt: number | null
}

export type Session = {
  roomId: string
  currentSituation: string
  currentRound: number
  votes: string[]
  stopGameVotes: string[]
  usedSituations: string[]
  players: Record<string, Player>
}
```

- [ ] **Step 2: Verify typecheck**

Run: `cd server && npx tsc --noEmit`
Expected: no output (success).

- [ ] **Step 3: Commit**

```bash
git add server/src/game/types.ts
git commit -m "feat(server): add Session/Player domain types"
```

### Task 2: Migrate situations list to TypeScript

**Files:**
- Create: `server/src/game/situations.ts`
- Reference: `server/situationsList.js` (existing source data)

- [ ] **Step 1: Create `server/src/game/situations.ts`**

Copy the array contents from `server/situationsList.js` (currently `module.exports = [ ... ]`) into a typed export. Preserve every string exactly.

```ts
export const situations: string[] = [
  // ... paste all entries from server/situationsList.js verbatim ...
]
```

- [ ] **Step 2: Verify count matches the original**

Run: `cd server && node -e "console.log(require('./situationsList.js').length)"` to get the original count, then add a temporary assertion or eyeball that the new file has the same number of entries.
Expected: counts match.

- [ ] **Step 3: Commit**

```bash
git add server/src/game/situations.ts
git commit -m "feat(server): migrate situations list to TypeScript"
```

---

## Phase 2 — Pure game logic (TDD)

> All functions in `logic.ts` are pure: they take inputs (including the situations array and an injectable `rng`) and return new values. No I/O, no globals. `rng: () => number` defaults to `Math.random` and is overridden in tests for determinism.

### Task 3: `createSession` and `pickSituation`

**Files:**
- Create: `server/src/game/logic.ts`
- Test: `server/test/logic.test.ts`

- [ ] **Step 1: Write failing tests**

```ts
import { describe, it, expect } from 'vitest'
import { createSession, pickSituation } from '../src/game/logic'

const SITS = ['a', 'b', 'c']

describe('pickSituation', () => {
  it('picks from unused situations and appends to used', () => {
    const { situation, used } = pickSituation(['a'], SITS, () => 0)
    expect(situation).toBe('b') // remaining = [b, c], index 0
    expect(used).toEqual(['a', 'b'])
  })

  it('resets the pool when all are used', () => {
    const { situation, used } = pickSituation(['a', 'b', 'c'], SITS, () => 0)
    expect(situation).toBe('a')
    expect(used).toEqual(['a']) // pool reset, only the new pick remains
  })
})

describe('createSession', () => {
  it('creates a round-1 session with one used situation and no players', () => {
    const s = createSession('room1', SITS, () => 0)
    expect(s.roomId).toBe('room1')
    expect(s.currentRound).toBe(1)
    expect(s.currentSituation).toBe('a')
    expect(s.usedSituations).toEqual(['a'])
    expect(s.players).toEqual({})
    expect(s.votes).toEqual([])
    expect(s.stopGameVotes).toEqual([])
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd server && npx vitest run test/logic.test.ts`
Expected: FAIL — module `../src/game/logic` has no such exports.

- [ ] **Step 3: Implement minimal code**

```ts
import type { Session } from './types'

export function pickSituation(
  used: string[],
  all: string[],
  rng: () => number = Math.random,
): { situation: string; used: string[] } {
  const remaining = all.filter((s) => !used.includes(s))
  if (remaining.length === 0) {
    const situation = all[Math.floor(rng() * all.length)]
    return { situation, used: [situation] }
  }
  const situation = remaining[Math.floor(rng() * remaining.length)]
  return { situation, used: [...used, situation] }
}

export function createSession(
  roomId: string,
  all: string[],
  rng: () => number = Math.random,
): Session {
  const { situation, used } = pickSituation([], all, rng)
  return {
    roomId,
    currentSituation: situation,
    currentRound: 1,
    votes: [],
    stopGameVotes: [],
    usedSituations: used,
    players: {},
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd server && npx vitest run test/logic.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/game/logic.ts server/test/logic.test.ts
git commit -m "feat(server): add createSession and pickSituation (TDD)"
```

### Task 4: Player join/restore, deck, meme selection

**Files:**
- Modify: `server/src/game/logic.ts`
- Test: `server/test/logic.test.ts`

- [ ] **Step 1: Append failing tests**

```ts
import { joinPlayer, setDeck, selectMeme, activePlayers } from '../src/game/logic'

describe('joinPlayer', () => {
  it('creates a fresh active player with the provided deck', () => {
    const s = createSession('r', SITS, () => 0)
    const s2 = joinPlayer(s, 'alice', ['m1', 'm2'])
    expect(s2.players.alice).toEqual({
      username: 'alice', points: 0, deck: ['m1', 'm2'],
      selectedMeme: null, connected: true, active: true, disconnectedAt: null,
    })
  })

  it('restores an existing player keeping points and deck', () => {
    let s = createSession('r', SITS, () => 0)
    s = joinPlayer(s, 'alice', ['m1'])
    s = { ...s, players: { ...s.players, alice: { ...s.players.alice, points: 5, active: false, connected: false, disconnectedAt: 123 } } }
    const s2 = joinPlayer(s, 'alice', ['ignored'])
    expect(s2.players.alice.points).toBe(5)
    expect(s2.players.alice.deck).toEqual(['m1'])
    expect(s2.players.alice.active).toBe(true)
    expect(s2.players.alice.connected).toBe(true)
    expect(s2.players.alice.disconnectedAt).toBeNull()
  })
})

describe('selectMeme', () => {
  it('sets the selected meme', () => {
    let s = joinPlayer(createSession('r', SITS, () => 0), 'a', ['x'])
    s = selectMeme(s, 'a', 'x')
    expect(s.players.a.selectedMeme).toBe('x')
  })
  it('ignores a second selection in the same round', () => {
    let s = joinPlayer(createSession('r', SITS, () => 0), 'a', ['x', 'y'])
    s = selectMeme(s, 'a', 'x')
    s = selectMeme(s, 'a', 'y')
    expect(s.players.a.selectedMeme).toBe('x')
  })
})

describe('setDeck', () => {
  it('replaces the player deck', () => {
    let s = joinPlayer(createSession('r', SITS, () => 0), 'a', ['x'])
    s = setDeck(s, 'a', ['p', 'q'])
    expect(s.players.a.deck).toEqual(['p', 'q'])
  })
})

describe('activePlayers', () => {
  it('returns only active players', () => {
    let s = joinPlayer(joinPlayer(createSession('r', SITS, () => 0), 'a', []), 'b', [])
    s = { ...s, players: { ...s.players, b: { ...s.players.b, active: false } } }
    expect(activePlayers(s).map((p) => p.username)).toEqual(['a'])
  })
})
```

- [ ] **Step 2: Run to verify fail**

Run: `cd server && npx vitest run test/logic.test.ts`
Expected: FAIL — missing exports.

- [ ] **Step 3: Implement**

```ts
import type { Player, Session } from './types'

function newPlayer(username: string, deck: string[]): Player {
  return { username, points: 0, deck, selectedMeme: null, connected: true, active: true, disconnectedAt: null }
}

export function joinPlayer(session: Session, username: string, deck: string[]): Session {
  const existing = session.players[username]
  const player: Player = existing
    ? { ...existing, connected: true, active: true, disconnectedAt: null, deck: existing.deck.length ? existing.deck : deck }
    : newPlayer(username, deck)
  return { ...session, players: { ...session.players, [username]: player } }
}

export function setDeck(session: Session, username: string, deck: string[]): Session {
  const p = session.players[username]
  if (!p) return session
  return { ...session, players: { ...session.players, [username]: { ...p, deck } } }
}

export function selectMeme(session: Session, username: string, meme: string): Session {
  const p = session.players[username]
  if (!p || p.selectedMeme) return session
  return { ...session, players: { ...session.players, [username]: { ...p, selectedMeme: meme } } }
}

export function activePlayers(session: Session): Player[] {
  return Object.values(session.players).filter((p) => p.active)
}
```

(Add `Player` to the existing `import type` line at the top of `logic.ts`.)

- [ ] **Step 4: Run to verify pass**

Run: `cd server && npx vitest run test/logic.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/game/logic.ts server/test/logic.test.ts
git commit -m "feat(server): add join/restore, deck, meme selection (TDD)"
```

### Task 5: Voting, rounds, stop-game, new game

**Files:**
- Modify: `server/src/game/logic.ts`
- Test: `server/test/logic.test.ts`

- [ ] **Step 1: Append failing tests**

```ts
import { voteForMeme, startNewRound, voteForStopGame, isGameStopped, startNewGame } from '../src/game/logic'

function twoPlayers() {
  let s = createSession('r', SITS, () => 0)
  s = joinPlayer(s, 'a', ['x'])
  s = joinPlayer(s, 'b', ['y'])
  s = selectMeme(s, 'a', 'x')
  s = selectMeme(s, 'b', 'y')
  return s
}

describe('voteForMeme', () => {
  it('awards a point and records the voter', () => {
    let s = twoPlayers()
    s = voteForMeme(s, 'a', 'b', SITS, () => 0)
    expect(s.players.b.points).toBe(1)
    expect(s.votes).toContain('a')
  })
  it('ignores a duplicate vote from the same voter', () => {
    let s = twoPlayers()
    s = voteForMeme(s, 'a', 'b', SITS, () => 0)
    s = voteForMeme(s, 'a', 'b', SITS, () => 0)
    expect(s.players.b.points).toBe(1)
  })
  it('starts a new round once all active players have voted', () => {
    let s = twoPlayers()
    s = voteForMeme(s, 'a', 'b', SITS, () => 0)
    s = voteForMeme(s, 'b', 'a', SITS, () => 0)
    expect(s.currentRound).toBe(2)
    expect(s.votes).toEqual([])
    expect(s.players.a.selectedMeme).toBeNull()
    expect(s.players.b.selectedMeme).toBeNull()
  })
})

describe('voteForStopGame / isGameStopped', () => {
  it('stops when >= 50% of active players vote to stop', () => {
    let s = twoPlayers()
    expect(isGameStopped(s)).toBe(false)
    s = voteForStopGame(s, 'a')
    expect(isGameStopped(s)).toBe(true) // 1/2 = 0.5
  })
  it('does not double-count a repeated stop vote', () => {
    let s = twoPlayers()
    s = voteForStopGame(s, 'a')
    s = voteForStopGame(s, 'a')
    expect(s.stopGameVotes).toEqual(['a'])
  })
})

describe('startNewGame', () => {
  it('resets points and round but keeps players and decks', () => {
    let s = twoPlayers()
    s = voteForMeme(s, 'a', 'b', SITS, () => 0) // b has a point
    s = startNewGame(s, SITS, () => 0)
    expect(s.currentRound).toBe(1)
    expect(s.players.b.points).toBe(0)
    expect(s.players.b.deck).toEqual(['y'])
    expect(s.players.b.selectedMeme).toBeNull()
    expect(s.votes).toEqual([])
  })
})
```

- [ ] **Step 2: Run to verify fail**

Run: `cd server && npx vitest run test/logic.test.ts`
Expected: FAIL — missing exports.

- [ ] **Step 3: Implement**

```ts
export function startNewRound(session: Session, all: string[], rng: () => number = Math.random): Session {
  const { situation, used } = pickSituation(session.usedSituations, all, rng)
  const players: Record<string, Player> = {}
  for (const [name, p] of Object.entries(session.players)) {
    players[name] = { ...p, selectedMeme: null }
  }
  return {
    ...session,
    currentSituation: situation,
    usedSituations: used,
    currentRound: session.currentRound + 1,
    votes: [],
    stopGameVotes: [],
    players,
  }
}

export function voteForMeme(session: Session, voter: string, voteFor: string, all: string[], rng: () => number = Math.random): Session {
  if (session.votes.includes(voter)) return session
  const target = session.players[voteFor]
  if (!target) return session
  let next: Session = {
    ...session,
    votes: [...session.votes, voter],
    players: { ...session.players, [voteFor]: { ...target, points: target.points + 1 } },
  }
  if (next.votes.length >= activePlayers(next).length) {
    next = startNewRound(next, all, rng)
  }
  return next
}

export function voteForStopGame(session: Session, voter: string): Session {
  if (session.stopGameVotes.includes(voter)) return session
  return { ...session, stopGameVotes: [...session.stopGameVotes, voter] }
}

export function isGameStopped(session: Session): boolean {
  const active = activePlayers(session).length
  if (active === 0) return false
  return session.stopGameVotes.length / active >= 0.5
}

export function startNewGame(session: Session, all: string[], rng: () => number = Math.random): Session {
  const { situation, used } = pickSituation([], all, rng)
  const players: Record<string, Player> = {}
  for (const [name, p] of Object.entries(session.players)) {
    players[name] = { ...p, points: 0, selectedMeme: null }
  }
  return {
    ...session,
    currentSituation: situation,
    usedSituations: used,
    currentRound: 1,
    votes: [],
    stopGameVotes: [],
    players,
  }
}
```

> **Note (intentional adaptation):** the original `handleStartNewGame` wiped all users to `{}`. That is incompatible with "rejoin restores progress" (a wiped user would be re-restored with stale points). We instead reset points + selectedMeme and keep players/decks. Documented in the spec.

- [ ] **Step 4: Run to verify pass**

Run: `cd server && npx vitest run test/logic.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/game/logic.ts server/test/logic.test.ts
git commit -m "feat(server): add voting, rounds, stop-game, new-game (TDD)"
```

### Task 6: Disconnect, deactivate, reconnect-affecting helpers

**Files:**
- Modify: `server/src/game/logic.ts`
- Test: `server/test/logic.test.ts`

- [ ] **Step 1: Append failing tests**

```ts
import { setConnected, deactivatePlayer, hasLivingPlayers } from '../src/game/logic'

describe('setConnected', () => {
  it('marks disconnected with a timestamp but keeps active', () => {
    let s = joinPlayer(createSession('r', SITS, () => 0), 'a', [])
    s = setConnected(s, 'a', false, 1000)
    expect(s.players.a.connected).toBe(false)
    expect(s.players.a.active).toBe(true)
    expect(s.players.a.disconnectedAt).toBe(1000)
  })
})

describe('deactivatePlayer', () => {
  it('hides the player and clears their votes', () => {
    let s = twoPlayers()
    s = voteForStopGame(s, 'a')
    s = deactivatePlayer(s, 'a', SITS, () => 0)
    expect(s.players.a.active).toBe(false)
    expect(s.players.a.connected).toBe(false)
    expect(s.stopGameVotes).not.toContain('a')
  })
  it('keeps the player record and points for restore', () => {
    let s = twoPlayers()
    s = voteForMeme(s, 'a', 'b', SITS, () => 0) // b: 1 point
    s = deactivatePlayer(s, 'b', SITS, () => 0)
    expect(s.players.b.points).toBe(1)
  })
  it('advances the round when the remaining active player has already voted', () => {
    // a and b active, a voted, b still has not. Deactivating b should complete the round.
    let s = twoPlayers()
    s = voteForMeme(s, 'a', 'b', SITS, () => 0) // votes: [a], round not yet complete (2 active)
    expect(s.currentRound).toBe(1)
    s = deactivatePlayer(s, 'b', SITS, () => 0) // now 1 active (a), a already voted -> round completes
    expect(s.currentRound).toBe(2)
  })
})

describe('hasLivingPlayers', () => {
  it('is false when everyone is inactive and disconnected', () => {
    let s = joinPlayer(createSession('r', SITS, () => 0), 'a', [])
    s = deactivatePlayer(s, 'a', SITS, () => 0)
    expect(hasLivingPlayers(s)).toBe(false)
  })
})
```

- [ ] **Step 2: Run to verify fail**

Run: `cd server && npx vitest run test/logic.test.ts`
Expected: FAIL — missing exports.

- [ ] **Step 3: Implement**

```ts
export function setConnected(session: Session, username: string, connected: boolean, now: number): Session {
  const p = session.players[username]
  if (!p) return session
  return {
    ...session,
    players: { ...session.players, [username]: { ...p, connected, disconnectedAt: connected ? null : now } },
  }
}

export function deactivatePlayer(session: Session, username: string, all: string[], rng: () => number = Math.random): Session {
  const p = session.players[username]
  if (!p) return session
  let next: Session = {
    ...session,
    players: { ...session.players, [username]: { ...p, active: false, connected: false } },
    votes: session.votes.filter((v) => v !== username),
    stopGameVotes: session.stopGameVotes.filter((v) => v !== username),
  }
  const active = activePlayers(next)
  if (active.length > 0 && next.votes.length >= active.length) {
    next = startNewRound(next, all, rng)
  }
  return next
}

export function hasLivingPlayers(session: Session): boolean {
  return Object.values(session.players).some((p) => p.active || p.connected)
}
```

- [ ] **Step 4: Run to verify pass**

Run: `cd server && npx vitest run test/logic.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/game/logic.ts server/test/logic.test.ts
git commit -m "feat(server): add disconnect/deactivate/reconnect helpers (TDD)"
```

---

## Phase 3 — Session store

### Task 7: `SessionStore` interface + `InMemoryStore` (TDD)

**Files:**
- Create: `server/src/store/sessionStore.ts`, `server/src/store/inMemoryStore.ts`
- Test: `server/test/inMemoryStore.test.ts`

- [ ] **Step 1: Write failing test**

```ts
import { describe, it, expect } from 'vitest'
import { InMemoryStore } from '../src/store/inMemoryStore'
import { createSession, joinPlayer } from '../src/game/logic'

const SITS = ['a', 'b']

describe('InMemoryStore', () => {
  it('returns null for an unknown room', async () => {
    const store = new InMemoryStore()
    expect(await store.get('nope')).toBeNull()
  })
  it('saves and returns a deep copy (no shared references)', async () => {
    const store = new InMemoryStore()
    const s = joinPlayer(createSession('r', SITS, () => 0), 'a', ['x'])
    await store.save(s)
    const loaded = await store.get('r')
    expect(loaded).toEqual(s)
    loaded!.players.a.points = 99
    const reloaded = await store.get('r')
    expect(reloaded!.players.a.points).toBe(0) // not mutated by the caller
  })
  it('deletes a room', async () => {
    const store = new InMemoryStore()
    await store.save(createSession('r', SITS, () => 0))
    await store.delete('r')
    expect(await store.get('r')).toBeNull()
  })
})
```

- [ ] **Step 2: Run to verify fail**

Run: `cd server && npx vitest run test/inMemoryStore.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement interface**

`server/src/store/sessionStore.ts`:
```ts
import type { Session } from '../game/types'

export interface SessionStore {
  get(roomId: string): Promise<Session | null>
  save(session: Session): Promise<void>
  delete(roomId: string): Promise<void>
}
```

`server/src/store/inMemoryStore.ts`:
```ts
import type { Session } from '../game/types'
import type { SessionStore } from './sessionStore'

export class InMemoryStore implements SessionStore {
  private map = new Map<string, Session>()

  async get(roomId: string): Promise<Session | null> {
    const s = this.map.get(roomId)
    return s ? structuredClone(s) : null
  }
  async save(session: Session): Promise<void> {
    this.map.set(session.roomId, structuredClone(session))
  }
  async delete(roomId: string): Promise<void> {
    this.map.delete(roomId)
  }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `cd server && npx vitest run test/inMemoryStore.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/store/sessionStore.ts server/src/store/inMemoryStore.ts server/test/inMemoryStore.test.ts
git commit -m "feat(server): add SessionStore interface and InMemoryStore (TDD)"
```

### Task 8: `RedisStore`

**Files:**
- Create: `server/src/store/redisStore.ts`

> Not unit-tested against a live Redis here (that needs a running server; covered by manual/integration verification in Phase 6). It implements the same interface as `InMemoryStore`, which IS tested.

- [ ] **Step 1: Implement `server/src/store/redisStore.ts`**

```ts
import type { RedisClientType } from 'redis'
import type { Session } from '../game/types'
import type { SessionStore } from './sessionStore'

export class RedisStore implements SessionStore {
  constructor(
    private client: RedisClientType,
    private ttlSeconds: number,
  ) {}

  private key(roomId: string): string {
    return `memezis:session:${roomId}`
  }

  async get(roomId: string): Promise<Session | null> {
    const raw = await this.client.get(this.key(roomId))
    return raw ? (JSON.parse(raw) as Session) : null
  }

  async save(session: Session): Promise<void> {
    await this.client.set(this.key(session.roomId), JSON.stringify(session), { EX: this.ttlSeconds })
  }

  async delete(roomId: string): Promise<void> {
    await this.client.del(this.key(roomId))
  }
}
```

- [ ] **Step 2: Verify typecheck**

Run: `cd server && npx tsc --noEmit`
Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add server/src/store/redisStore.ts
git commit -m "feat(server): add RedisStore with sliding TTL"
```

---

## Phase 4 — Protocol & config

### Task 9: Message protocol and config

**Files:**
- Create: `server/src/protocol.ts`, `server/src/config.ts`

- [ ] **Step 1: Create `server/src/protocol.ts`**

```ts
import type { Session } from './game/types'

export type ClientMessage =
  | { type: 'peek'; roomId: string }
  | { type: 'join'; roomId: string; username: string; deck: string[] }
  | { type: 'selectMeme'; roomId: string; username: string; meme: string }
  | { type: 'changeDeck'; roomId: string; username: string; deck: string[] }
  | { type: 'voteForMeme'; roomId: string; voter: string; voteFor: string }
  | { type: 'voteForStopGame'; roomId: string; voter: string }
  | { type: 'startNewGame'; roomId: string }
  | { type: 'leave'; roomId: string; username: string }

export type ServerMessage =
  | { type: 'state'; session: Session }
  | { type: 'error'; message: string }
```

- [ ] **Step 2: Create `server/src/config.ts`**

```ts
export const PORT = Number(process.env.PORT ?? 5000)
export const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379'
export const GRACE_MS = Number(process.env.GRACE_MS ?? 20_000)
export const SESSION_TTL_SECONDS = Number(process.env.SESSION_TTL_SECONDS ?? 6 * 60 * 60)
```

- [ ] **Step 3: Verify typecheck and commit**

Run: `cd server && npx tsc --noEmit`
Expected: no output.

```bash
git add server/src/protocol.ts server/src/config.ts
git commit -m "feat(server): add message protocol and config"
```

---

## Phase 5 — WebSocket layer

### Task 10: Connection registry

**Files:**
- Create: `server/src/ws/registry.ts`

- [ ] **Step 1: Implement `server/src/ws/registry.ts`**

```ts
import type { WebSocket } from 'ws'
import type { Session } from '../game/types'
import type { ServerMessage } from '../protocol'

export type Conn = WebSocket & { roomId?: string; username?: string }

const rooms = new Map<string, Set<Conn>>()

export function addToRoom(roomId: string, conn: Conn): void {
  conn.roomId = roomId
  let set = rooms.get(roomId)
  if (!set) {
    set = new Set()
    rooms.set(roomId, set)
  }
  set.add(conn)
}

export function removeConn(conn: Conn): void {
  if (!conn.roomId) return
  const set = rooms.get(conn.roomId)
  if (!set) return
  set.delete(conn)
  if (set.size === 0) rooms.delete(conn.roomId)
}

export function broadcast(roomId: string, session: Session): void {
  const set = rooms.get(roomId)
  if (!set) return
  const payload: ServerMessage = { type: 'state', session }
  const data = JSON.stringify(payload)
  for (const conn of set) {
    if (conn.readyState === conn.OPEN) conn.send(data)
  }
}

export function connectionsForUser(roomId: string, username: string): Conn[] {
  const set = rooms.get(roomId)
  if (!set) return []
  return [...set].filter((c) => c.username === username)
}
```

- [ ] **Step 2: Typecheck and commit**

Run: `cd server && npx tsc --noEmit`
Expected: no output.

```bash
git add server/src/ws/registry.ts
git commit -m "feat(server): add WebSocket connection registry"
```

### Task 11: Grace timers

**Files:**
- Create: `server/src/ws/graceTimers.ts`

- [ ] **Step 1: Implement `server/src/ws/graceTimers.ts`**

```ts
const timers = new Map<string, ReturnType<typeof setTimeout>>()

function key(roomId: string, username: string): string {
  return `${roomId}::${username}`
}

export function scheduleGrace(roomId: string, username: string, ms: number, onExpire: () => void): void {
  cancelGrace(roomId, username)
  timers.set(key(roomId, username), setTimeout(() => {
    timers.delete(key(roomId, username))
    onExpire()
  }, ms))
}

export function cancelGrace(roomId: string, username: string): void {
  const existing = timers.get(key(roomId, username))
  if (existing) {
    clearTimeout(existing)
    timers.delete(key(roomId, username))
  }
}
```

- [ ] **Step 2: Typecheck and commit**

Run: `cd server && npx tsc --noEmit`
Expected: no output.

```bash
git add server/src/ws/graceTimers.ts
git commit -m "feat(server): add per-player grace timers"
```

### Task 12: Connection handler (message dispatch + close)

**Files:**
- Create: `server/src/ws/connection.ts`
- Test: `server/test/connection.test.ts`

> The handler is built around a pure-ish `handleMessage(store, msg, now, rng)` that loads, applies logic, saves, and returns the affected `roomId` so the caller can broadcast. This is what we unit-test (with `InMemoryStore`). The socket/close wiring is thin and verified manually in Phase 6.

- [ ] **Step 1: Write failing test**

```ts
import { describe, it, expect } from 'vitest'
import { InMemoryStore } from '../src/store/inMemoryStore'
import { handleMessage, handleDisconnect } from '../src/ws/connection'
import { situations } from '../src/game/situations'

const rng = () => 0

describe('handleMessage', () => {
  it('peek creates the room if missing', async () => {
    const store = new InMemoryStore()
    await handleMessage(store, { type: 'peek', roomId: 'r' }, 0, rng)
    const s = await store.get('r')
    expect(s).not.toBeNull()
    expect(Object.keys(s!.players)).toHaveLength(0)
  })

  it('join creates a player with a deck', async () => {
    const store = new InMemoryStore()
    await handleMessage(store, { type: 'join', roomId: 'r', username: 'a', deck: ['x'] }, 0, rng)
    const s = await store.get('r')
    expect(s!.players.a.deck).toEqual(['x'])
    expect(s!.players.a.active).toBe(true)
  })

  it('rejoin after disconnect restores points', async () => {
    const store = new InMemoryStore()
    await handleMessage(store, { type: 'join', roomId: 'r', username: 'a', deck: ['x'] }, 0, rng)
    await handleMessage(store, { type: 'join', roomId: 'r', username: 'b', deck: ['y'] }, 0, rng)
    await handleMessage(store, { type: 'selectMeme', roomId: 'r', username: 'a', meme: 'x' }, 0, rng)
    await handleMessage(store, { type: 'selectMeme', roomId: 'r', username: 'b', meme: 'y' }, 0, rng)
    await handleMessage(store, { type: 'voteForMeme', roomId: 'r', voter: 'a', voteFor: 'b' }, 0, rng)
    // b now has a point; deactivate then rejoin
    await handleDisconnectImmediate(store, 'r', 'b', rng)
    await handleMessage(store, { type: 'join', roomId: 'r', username: 'b', deck: ['ignored'] }, 0, rng)
    const s = await store.get('r')
    expect(s!.players.b.points).toBe(1)
    expect(s!.players.b.active).toBe(true)
    expect(s!.players.b.deck).toEqual(['y'])
  })
})

// helper that runs the deactivation path directly (no timers)
async function handleDisconnectImmediate(store: InMemoryStore, roomId: string, username: string, rng: () => number) {
  await handleDisconnect(store, roomId, username, situations, rng)
}
```

- [ ] **Step 2: Run to verify fail**

Run: `cd server && npx vitest run test/connection.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `server/src/ws/connection.ts`**

```ts
import type { SessionStore } from '../store/sessionStore'
import type { ClientMessage } from '../protocol'
import { situations } from '../game/situations'
import {
  createSession, joinPlayer, selectMeme, setDeck, voteForMeme,
  voteForStopGame, startNewGame, deactivatePlayer, hasLivingPlayers,
} from '../game/logic'
import type { Session } from '../game/types'

/** Apply a client message to the store. Returns the affected session (for broadcast) or null. */
export async function handleMessage(
  store: SessionStore,
  msg: ClientMessage,
  now: number,
  rng: () => number = Math.random,
): Promise<Session | null> {
  let session = await store.get(msg.roomId)
  if (!session) {
    // peek and join bootstrap a room; other messages on a missing room are ignored
    if (msg.type !== 'peek' && msg.type !== 'join') return null
    session = createSession(msg.roomId, situations, rng)
  }

  switch (msg.type) {
    case 'peek':
      break
    case 'join':
      session = joinPlayer(session, msg.username, msg.deck)
      break
    case 'selectMeme':
      session = selectMeme(session, msg.username, msg.meme)
      break
    case 'changeDeck':
      session = setDeck(session, msg.username, msg.deck)
      break
    case 'voteForMeme':
      session = voteForMeme(session, msg.voter, msg.voteFor, situations, rng)
      break
    case 'voteForStopGame':
      session = voteForStopGame(session, msg.voter)
      break
    case 'startNewGame':
      session = startNewGame(session, situations, rng)
      break
    case 'leave':
      session = deactivatePlayer(session, msg.username, situations, rng)
      break
  }

  await store.save(session)
  return session
}

/** Grace-expired (or explicit leave) deactivation. Deletes the room if no one remains. */
export async function handleDisconnect(
  store: SessionStore,
  roomId: string,
  username: string,
  all: string[] = situations,
  rng: () => number = Math.random,
): Promise<Session | null> {
  const session = await store.get(roomId)
  if (!session) return null
  const next = deactivatePlayer(session, username, all, rng)
  if (!hasLivingPlayers(next)) {
    await store.delete(roomId)
    return null
  }
  await store.save(next)
  return next
}
```

- [ ] **Step 4: Run to verify pass**

Run: `cd server && npx vitest run test/connection.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/ws/connection.ts server/test/connection.test.ts
git commit -m "feat(server): add message dispatch and disconnect handling (TDD)"
```

### Task 13: Server bootstrap (`index.ts`)

**Files:**
- Create: `server/src/index.ts`
- Delete: `server/index.js`, `server/situationsList.js` (old JS, after parity confirmed)

- [ ] **Step 1: Implement `server/src/index.ts`**

```ts
import express from 'express'
import expressWs from 'express-ws'
import { createClient, type RedisClientType } from 'redis'
import { PORT, REDIS_URL, GRACE_MS, SESSION_TTL_SECONDS } from './config'
import { RedisStore } from './store/redisStore'
import { InMemoryStore } from './store/inMemoryStore'
import type { SessionStore } from './store/sessionStore'
import { situations } from './game/situations'
import { handleMessage, handleDisconnect } from './ws/connection'
import { setConnected } from './game/logic'
import { addToRoom, removeConn, broadcast, type Conn } from './ws/registry'
import { scheduleGrace, cancelGrace } from './ws/graceTimers'
import type { ClientMessage } from './protocol'

async function main() {
  const { app } = expressWs(express())

  let store: SessionStore
  try {
    const client: RedisClientType = createClient({ url: REDIS_URL })
    client.on('error', (e) => console.error('Redis error', e))
    await client.connect()
    store = new RedisStore(client, SESSION_TTL_SECONDS)
    console.log('Using Redis store at', REDIS_URL)
  } catch (e) {
    console.error('Redis unavailable, falling back to in-memory store', e)
    store = new InMemoryStore()
  }

  app.get('/health', (_req, res) => res.json({ ok: true }))

  app.ws('/', (ws: Conn) => {
    ws.on('message', async (raw) => {
      let msg: ClientMessage
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage
      } catch {
        return
      }
      try {
        // Register this socket to its room and remember its identity.
        addToRoom(msg.roomId, ws)
        if (msg.type === 'join') {
          ws.username = msg.username
          cancelGrace(msg.roomId, msg.username) // reconnected within grace
        }

        const session = await handleMessage(store, msg, Date.now())
        if (session) broadcast(msg.roomId, session)

        if (msg.type === 'leave') {
          // leave already deactivated the player; forget identity on this socket
          ws.username = undefined
        }
      } catch (e) {
        console.error('message handling failed', e)
      }
    })

    ws.on('close', async () => {
      const { roomId, username } = ws
      removeConn(ws)
      if (!roomId || !username) return
      // If the player still has another live socket, do nothing.
      // (registry no longer contains this ws; check remaining)
      const stillConnected = await markDisconnected(store, roomId, username)
      if (stillConnected) broadcast(roomId, stillConnected)

      scheduleGrace(roomId, username, GRACE_MS, async () => {
        const next = await handleDisconnect(store, roomId, username, situations)
        if (next) broadcast(roomId, next)
      })
    })
  })

  app.listen(PORT, () => console.log(`Server listening on ${PORT}`))

  async function markDisconnected(store: SessionStore, roomId: string, username: string) {
    const session = await store.get(roomId)
    if (!session || !session.players[username]) return null
    const next = setConnected(session, username, false, Date.now())
    await store.save(next)
    return next
  }
}

main().catch((e) => {
  console.error('fatal', e)
  process.exit(1)
})
```

- [ ] **Step 2: Build to verify it compiles**

Run: `cd server && npm run build`
Expected: `dist/` is produced with no TypeScript errors.

- [ ] **Step 3: Manual smoke test (Redis optional)**

Run: `cd server && REDIS_URL=redis://localhost:6379 npm run dev` (if no local Redis, it should log the fallback and still start). Confirm it logs `Server listening on 5000`. Stop with Ctrl+C.

- [ ] **Step 4: Delete the old JS server files**

```bash
git rm server/index.js server/situationsList.js
```

- [ ] **Step 5: Run the full server test suite**

Run: `cd server && npm test`
Expected: all tests PASS.

- [ ] **Step 6: Commit**

```bash
git add server/src/index.ts
git commit -m "feat(server): add express-ws bootstrap with Redis + grace-period disconnect"
```

---

## Phase 6 — Client scaffold (Vite + TypeScript)

### Task 14: Scaffold the Vite client and move assets

**Files:**
- Create: `client/package.json`, `client/tsconfig.json`, `client/tsconfig.node.json`, `client/vite.config.ts`, `client/index.html`, `client/.env.example`, `client/.dockerignore`
- Move: `src/index.css` → `client/src/index.css`; `src/Components/icons/` → `client/src/assets/icons/`; meme images referenced as URLs stay as URLs (no move needed)

- [ ] **Step 1: Create `client/package.json`**

```json
{
  "name": "memezis-client",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "bootstrap": "^5.3.2",
    "react": "^18.2.0",
    "react-bootstrap": "^2.9.2",
    "react-confetti": "^6.1.0",
    "react-dom": "^18.2.0",
    "react-router-dom": "^6.22.0"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.4.0",
    "@testing-library/react": "^14.2.0",
    "@types/react": "^18.2.0",
    "@types/react-dom": "^18.2.0",
    "@vitejs/plugin-react": "^4.2.0",
    "jsdom": "^24.0.0",
    "typescript": "^5.4.0",
    "vite": "^5.2.0",
    "vitest": "^1.4.0"
  }
}
```

- [ ] **Step 2: Create `client/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": false,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src", "test"],
  "references": [{ "path": "./tsconfig.node.json" }]
}
```

- [ ] **Step 3: Create `client/tsconfig.node.json`**

```json
{
  "compilerOptions": {
    "composite": true,
    "skipLibCheck": true,
    "module": "ESNext",
    "moduleResolution": "bundler",
    "allowSyntheticDefaultImports": true,
    "strict": true
  },
  "include": ["vite.config.ts"]
}
```

- [ ] **Step 4: Create `client/vite.config.ts`**

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 3000 },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['test/**/*.test.{ts,tsx}'],
  },
})
```

- [ ] **Step 5: Create `client/index.html`**

```html
<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" href="/logo.png" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <title>Memezis</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 6: Move static assets**

```bash
mkdir -p client/src/assets
git mv src/Components/icons client/src/assets/icons
git mv src/index.css client/src/index.css
mkdir -p client/public
git mv public/logo.png client/public/logo.png
```
(The meme image references in `selected2.js` are absolute imgflip URLs — they need no move.)

- [ ] **Step 7: Create `client/.env.example` and `client/.dockerignore`**

`.env.example`:
```
VITE_WS_URL=ws://localhost:5000
```
`.dockerignore`:
```
node_modules
dist
```

- [ ] **Step 8: Install**

Run: `cd client && npm install`
Expected: install succeeds.

- [ ] **Step 9: Commit**

```bash
git add client/ && git commit -m "chore(client): scaffold Vite + TypeScript project and move assets"
```

### Task 15: Shared types, config, storage, memes (client)

**Files:**
- Create: `client/src/protocol.ts`, `client/src/config.ts`, `client/src/storage.ts`, `client/src/memes.ts`
- Test: `client/test/storage.test.ts`
- Reference for memes data: `src/Components/memes/selected2.js`

- [ ] **Step 1: Create `client/src/protocol.ts`** (mirror of the server protocol)

```ts
export type Player = {
  username: string
  points: number
  deck: string[]
  selectedMeme: string | null
  connected: boolean
  active: boolean
  disconnectedAt: number | null
}

export type Session = {
  roomId: string
  currentSituation: string
  currentRound: number
  votes: string[]
  stopGameVotes: string[]
  usedSituations: string[]
  players: Record<string, Player>
}

export type ClientMessage =
  | { type: 'peek'; roomId: string }
  | { type: 'join'; roomId: string; username: string; deck: string[] }
  | { type: 'selectMeme'; roomId: string; username: string; meme: string }
  | { type: 'changeDeck'; roomId: string; username: string; deck: string[] }
  | { type: 'voteForMeme'; roomId: string; voter: string; voteFor: string }
  | { type: 'voteForStopGame'; roomId: string; voter: string }
  | { type: 'startNewGame'; roomId: string }
  | { type: 'leave'; roomId: string; username: string }

export type ServerMessage =
  | { type: 'state'; session: Session }
  | { type: 'error'; message: string }
```

- [ ] **Step 2: Create `client/src/config.ts`**

```ts
export const WS_URL: string = import.meta.env.VITE_WS_URL ?? 'ws://localhost:5000'
```

- [ ] **Step 3: Write failing storage test `client/test/storage.test.ts`**

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { getNickname, setNickname, clearNickname } from '../src/storage'

describe('storage', () => {
  beforeEach(() => localStorage.clear())

  it('returns null when no nickname is stored for a room', () => {
    expect(getNickname('room1')).toBeNull()
  })
  it('stores and reads a nickname per room', () => {
    setNickname('room1', 'alice')
    setNickname('room2', 'bob')
    expect(getNickname('room1')).toBe('alice')
    expect(getNickname('room2')).toBe('bob')
  })
  it('clears a nickname for one room only', () => {
    setNickname('room1', 'alice')
    setNickname('room2', 'bob')
    clearNickname('room1')
    expect(getNickname('room1')).toBeNull()
    expect(getNickname('room2')).toBe('bob')
  })
})
```

- [ ] **Step 4: Run to verify fail**

Run: `cd client && npx vitest run test/storage.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 5: Implement `client/src/storage.ts`**

```ts
const KEY = 'memezis:rooms'

function readMap(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

function writeMap(map: Record<string, string>): void {
  localStorage.setItem(KEY, JSON.stringify(map))
}

export function getNickname(roomId: string): string | null {
  return readMap()[roomId] ?? null
}

export function setNickname(roomId: string, nickname: string): void {
  const map = readMap()
  map[roomId] = nickname
  writeMap(map)
}

export function clearNickname(roomId: string): void {
  const map = readMap()
  delete map[roomId]
  writeMap(map)
}
```

- [ ] **Step 6: Run to verify pass**

Run: `cd client && npx vitest run test/storage.test.ts`
Expected: PASS.

- [ ] **Step 7: Create `client/src/memes.ts`**

Copy the meme URL array from `src/Components/memes/selected2.js` (currently `module.exports`/`export default`) into:
```ts
export const memes: string[] = [
  // ... paste all entries from src/Components/memes/selected2.js verbatim ...
]
```

- [ ] **Step 8: Commit**

```bash
git add client/src/protocol.ts client/src/config.ts client/src/storage.ts client/src/memes.ts client/test/storage.test.ts
git commit -m "feat(client): add protocol types, config, localStorage helpers, memes (TDD)"
```

### Task 16: `useGameSocket` hook

**Files:**
- Create: `client/src/hooks/useGameSocket.ts`

> Owns the WebSocket lifecycle and exposes the current `Session` plus typed action senders. The component layer never touches the raw socket.

- [ ] **Step 1: Implement `client/src/hooks/useGameSocket.ts`**

```ts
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
```

- [ ] **Step 2: Typecheck and commit**

Run: `cd client && npx tsc --noEmit` (expect errors only from not-yet-created components; the hook file itself must be clean — if isolated errors appear elsewhere, that's fine until Task 17).

```bash
git add client/src/hooks/useGameSocket.ts
git commit -m "feat(client): add useGameSocket hook"
```

---

## Phase 7 — Client components (TypeScript migration + new flow)

> Migrate each component from `src/Components/*.js` to `client/src/components/*.tsx`, typing props explicitly. Behavior/markup/classNames stay identical except where noted (entry modal resume flow, deck-from-server). Asset imports change from `./icons/...` to `../assets/icons/...`.

### Task 17: Entry point, App, Start, presentational components

**Files:**
- Create: `client/src/main.tsx`, `client/src/components/App.tsx`, `client/src/components/Start.tsx`, `client/src/components/Header.tsx`, `client/src/components/Footer.tsx`, `client/src/components/Situations.tsx`

- [ ] **Step 1: Create `client/src/main.tsx`**

```tsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './components/App'
import 'bootstrap/dist/css/bootstrap.min.css'
import '../src/index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
```
(Adjust the css import path to `./index.css` — `main.tsx` is in `src/`, css is in `src/`.)

- [ ] **Step 2: Create `client/src/components/App.tsx`** (react-router v6)

```tsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import GameField from './GameField'

function RedirectToRoom() {
  const roomId = (Number(new Date())).toString(16)
  return <Navigate to={`/${roomId}`} replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/:id" element={<GameField />} />
        <Route path="*" element={<RedirectToRoom />} />
      </Routes>
    </BrowserRouter>
  )
}
```
(The old `Start`/`gameStarted` flow is dropped — it only gated a "Start" button that is not part of the room flow. Keep `Start.tsx` migrated for reference only if desired; otherwise omit. **Decision: omit `Start` to reduce dead code.**)

- [ ] **Step 3: Migrate `Header.tsx`, `Footer.tsx`, `Situations.tsx`**

For each, copy the JSX from the corresponding `src/Components/*.js`, convert to `.tsx`, and add prop types. Exact signatures:

`Header.tsx`:
```tsx
import { useState } from 'react'
import { Modal, Button } from 'react-bootstrap'
import Logo from '../assets/icons/logo.png'
import LightOff from '../assets/icons/light-off.png'
import LightOn from '../assets/icons/light-on.png'

type HeaderProps = { darkMode: boolean; setDarkMode: (v: boolean) => void }

export default function Header({ darkMode, setDarkMode }: HeaderProps) {
  const [rules, setRules] = useState(false)
  // ... paste the existing JSX body unchanged ...
}
```

`Situations.tsx`:
```tsx
import type { Session } from '../protocol'

type SituationsProps = { session: Session | null }

export default function Situations({ session }: SituationsProps) {
  return (
    <div className="mx-auto d-flex align-items-center justify-content-center">
      <div className="card text-black bg-warning m-3">
        <div className="situation card-body d-flex align-items-center text-center">
          <p className="card-text">{session?.currentSituation}</p>
        </div>
      </div>
    </div>
  )
}
```

`Footer.tsx`:
```tsx
import { ReactComponent as GitHub } from '../assets/icons/github.svg'
import { ReactComponent as Linkedin } from '../assets/icons/linkedin.svg'
import type { Session } from '../protocol'

type FooterProps = {
  session: Session | null
  onLeave: () => void
  onVoteStop: () => void
  countUsers: number
  onShare: () => void
}

export default function Footer({ session, onLeave, onVoteStop, countUsers, onShare }: FooterProps) {
  // ... paste existing JSX; replace gameState -> session, disConnectHandler -> onLeave,
  //     voteForStopGame -> onVoteStop, share -> onShare ...
}
```

> **SVG import note:** Vite does not support CRA's `ReactComponent` named import out of the box. Add `vite-plugin-svgr` to devDependencies and to `vite.config.ts` plugins (`import svgr from 'vite-plugin-svgr'; plugins: [react(), svgr()]`), OR replace `ReactComponent as X` imports with default URL imports rendered via `<img src={X} />`. **Decision: use `vite-plugin-svgr`** to keep markup identical. Install it: `cd client && npm i -D vite-plugin-svgr` and add a `client/src/vite-env.d.ts` with `/// <reference types="vite-plugin-svgr/client" />` and `/// <reference types="vite/client" />`.

- [ ] **Step 4: Typecheck**

Run: `cd client && npx tsc --noEmit`
Expected: errors only for `GameField`, `Players`, `MyMemes` (created next). Header/Footer/Situations/App clean.

- [ ] **Step 5: Commit**

```bash
git add client/src/main.tsx client/src/components/App.tsx client/src/components/Header.tsx client/src/components/Footer.tsx client/src/components/Situations.tsx client/src/vite-env.d.ts client/vite.config.ts client/package.json
git commit -m "feat(client): migrate entry, App (router v6), Header/Footer/Situations to TSX"
```

### Task 18: `Players.tsx` (active-only rendering)

**Files:**
- Create: `client/src/components/Players.tsx`

- [ ] **Step 1: Implement `client/src/components/Players.tsx`**

Migrate from `src/Components/Players.js` with these typed props and one behavior change: **only render `active` players**.

```tsx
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

  // ... paste the existing JSX rendering `players` and the winners Modal,
  //     but iterate over `activeNames` instead of Object.keys(gameState.users),
  //     and use `session?.currentRound`, `session?.votes`, `users[name]`. ...
}
```

- [ ] **Step 2: Typecheck and commit**

Run: `cd client && npx tsc --noEmit` (Players clean; GameField/MyMemes still pending).

```bash
git add client/src/components/Players.tsx
git commit -m "feat(client): migrate Players to TSX, render active players only"
```

### Task 19: `MyMemes.tsx` (server-authoritative deck)

**Files:**
- Create: `client/src/components/MyMemes.tsx`

> The deck now comes from the server (`session.players[me].deck`). On first join the parent generates a deck (Task 20); `MyMemes` only renders the deck and swaps cards locally, reporting changes up.

- [ ] **Step 1: Implement `client/src/components/MyMemes.tsx`**

```tsx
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
```

- [ ] **Step 2: Typecheck and commit**

Run: `cd client && npx tsc --noEmit` (MyMemes clean; GameField pending).

```bash
git add client/src/components/MyMemes.tsx
git commit -m "feat(client): migrate MyMemes to render server-authoritative deck"
```

### Task 20: `EntryModal.tsx` (nickname / resume flow)

**Files:**
- Create: `client/src/components/EntryModal.tsx`

> Implements the core UX requirement: if a nickname is remembered for this room, offer "continue as `<oldNick>`" or "use a new nickname".

- [ ] **Step 1: Implement `client/src/components/EntryModal.tsx`**

```tsx
import { useRef, useState } from 'react'
import { Modal, Button } from 'react-bootstrap'
import { ReactComponent as ShareIcon } from '../assets/icons/share-apple.svg'

type EntryModalProps = {
  show: boolean
  roomId: string
  rememberedNickname: string | null
  roomLink: string
  onShare: () => void
  onEnter: (nickname: string) => void          // join (new or typed)
  onContinue: (nickname: string) => void        // resume remembered nickname
}

export default function EntryModal({
  show, rememberedNickname, roomLink, onShare, onEnter, onContinue,
}: EntryModalProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [useNew, setUseNew] = useState(rememberedNickname === null)

  const enter = () => {
    const value = inputRef.current?.value?.trim()
    onEnter(value && value.length > 0 ? value : `Anon${Math.round(Math.random() * 1000)}`)
  }

  return (
    <Modal className="modal" centered show={show} onHide={() => {}}>
      <Modal.Header className="centered-modal">
        <Modal.Title>Пиши ник сюда</Modal.Title>
      </Modal.Header>
      <Modal.Body className="centered-modal">
        {rememberedNickname && !useNew ? (
          <>
            <p>Ты уже был тут как <strong>{rememberedNickname}</strong>.</p>
            <Button className="modal-button" variant="warning" onClick={() => onContinue(rememberedNickname)}>
              Продолжить как {rememberedNickname}
            </Button>
            <Button className="modal-button" variant="outline-warning" onClick={() => setUseNew(true)}>
              Войти под новым ником
            </Button>
          </>
        ) : (
          <>
            <input className="modal-input" type="text" ref={inputRef} />
            <Button className="modal-button" variant="warning" onClick={enter}>Войти</Button>
            {rememberedNickname && (
              <Button className="modal-button" variant="outline-warning" onClick={() => setUseNew(false)}>
                Назад
              </Button>
            )}
          </>
        )}
        <h5 className="link-text">Ссылка на комнату</h5>
        <div className="link-block">
          <div className="room-link">
            <p>{roomLink}</p>
            <button className="icon share-icon" onClick={onShare}><ShareIcon /></button>
          </div>
        </div>
      </Modal.Body>
    </Modal>
  )
}
```

- [ ] **Step 2: Typecheck and commit**

Run: `cd client && npx tsc --noEmit` (EntryModal clean; GameField pending).

```bash
git add client/src/components/EntryModal.tsx
git commit -m "feat(client): add EntryModal with nickname resume flow"
```

### Task 21: `GameField.tsx` (wire everything together)

**Files:**
- Create: `client/src/components/GameField.tsx`

> Orchestrates the hook, identity (localStorage), deck generation on first join, and renders the children. Replaces the old hardcoded URLs with `window.location.origin` and config.

- [ ] **Step 1: Implement `client/src/components/GameField.tsx`**

```tsx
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
import PhoneBg from '../assets/icons/bg-phone.png'
import TabletBg from '../assets/icons/bg-tablet.png'
import PcBg from '../assets/icons/bg-pc.png'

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

  // dark mode side effect
  useEffect(() => {
    document.body.classList.toggle('dark', darkMode)
  }, [darkMode])

  const joinAs = (name: string, isResume: boolean) => {
    const existingDeck = session?.players[name]?.deck
    const deck = isResume && existingDeck && existingDeck.length ? existingDeck : generateDeck()
    setUsername(name)
    setNickname(id, name)
    game.join(name, deck)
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
        deck={me?.deck ?? []}
        onUseCard={(meme) => { if (username && !me?.selectedMeme) game.selectMeme(username, meme) }}
        onSwapCard={(newDeck) => { if (username) game.changeDeck(username, newDeck) }}
      />
      <Footer
        session={session}
        onLeave={leave}
        onVoteStop={() => { if (username && session && !session.stopGameVotes.includes(username)) game.voteForStopGame(username) }}
        countUsers={activeCount}
        onShare={share}
      />
      <div className="emojies-bg">
        <img className="pc-bg" src={PcBg} alt="" />
        <img className="phone-bg" src={PhoneBg} alt="" />
        <img className="tablet-bg" src={TabletBg} alt="" />
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Full typecheck and build**

Run: `cd client && npx tsc --noEmit && npm run build`
Expected: no type errors; `dist/` produced.

- [ ] **Step 3: Run client tests**

Run: `cd client && npm test`
Expected: storage tests PASS.

- [ ] **Step 4: Delete the old `src/` tree**

```bash
git rm -r src/Components src/index.js public/index.html
```
(Keep `public/logo.png` already moved; remove any now-empty leftover. Verify `git status`.)

- [ ] **Step 5: Commit**

```bash
git add client/src/components/GameField.tsx
git commit -m "feat(client): wire GameField with identity, deck, reconnect, share via origin"
```

---

## Phase 8 — Docker

### Task 22: Server Dockerfile

**Files:**
- Create: `server/Dockerfile`

- [ ] **Step 1: Create `server/Dockerfile`**

```dockerfile
# build stage
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# runtime stage
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
EXPOSE 5000
CMD ["node", "dist/index.js"]
```

- [ ] **Step 2: Build the image**

Run: `cd server && docker build -t memezis-server .`
Expected: image builds successfully.

- [ ] **Step 3: Commit**

```bash
git add server/Dockerfile
git commit -m "build(server): add multi-stage Dockerfile"
```

### Task 23: Client Dockerfile + nginx

**Files:**
- Create: `client/Dockerfile`, `client/nginx.conf`

- [ ] **Step 1: Create `client/nginx.conf`**

```nginx
server {
  listen 80;
  server_name _;
  root /usr/share/nginx/html;
  index index.html;
  location / {
    try_files $uri /index.html;   # SPA fallback so /:roomId routes work
  }
}
```

- [ ] **Step 2: Create `client/Dockerfile`**

```dockerfile
# build stage
FROM node:20-alpine AS build
WORKDIR /app
ARG VITE_WS_URL=ws://localhost:5000
ENV VITE_WS_URL=$VITE_WS_URL
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# runtime stage
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
```

- [ ] **Step 3: Build the image**

Run: `cd client && docker build --build-arg VITE_WS_URL=ws://localhost:5000 -t memezis-client .`
Expected: image builds successfully.

- [ ] **Step 4: Commit**

```bash
git add client/Dockerfile client/nginx.conf
git commit -m "build(client): add Dockerfile (nginx static) with VITE_WS_URL build arg"
```

### Task 24: docker-compose

**Files:**
- Create: `docker-compose.yml`

- [ ] **Step 1: Create `docker-compose.yml`**

```yaml
services:
  redis:
    image: redis:7-alpine
    restart: unless-stopped
    ports:
      - "6379:6379"

  server:
    build: ./server
    restart: unless-stopped
    environment:
      - PORT=5000
      - REDIS_URL=redis://redis:6379
      - GRACE_MS=20000
      - SESSION_TTL_SECONDS=21600
    depends_on:
      - redis
    ports:
      - "5000:5000"

  client:
    build:
      context: ./client
      args:
        VITE_WS_URL: ws://localhost:5000
    restart: unless-stopped
    depends_on:
      - server
    ports:
      - "3000:80"
```

- [ ] **Step 2: Bring up the whole stack**

Run: `docker compose up --build`
Expected: redis, server (logs `Using Redis store` + `Server listening on 5000`), and client all start.

- [ ] **Step 3: Manual end-to-end verification**

In a browser open `http://localhost:3000` → it redirects to `/<roomId>`. Open the same room URL in a second browser/incognito. Verify:
1. Enter nickname in window A → appears in the player list.
2. Enter nickname in window B → both see each other.
3. Each selects a meme, votes → points update, round advances.
4. Close window B's tab → after ~20s, B disappears from window A's list.
5. Reopen the room URL in window B → modal offers "Продолжить как `<B's nick>`" → continue → B reappears with prior points and the same deck.
6. Change a nickname via "Войти под новым ником" → joins as a fresh player (0 points, new deck).

- [ ] **Step 4: Commit**

```bash
git add docker-compose.yml
git commit -m "build: add docker-compose for client + server + redis"
```

---

## Phase 9 — Docs & cleanup

### Task 25: Update README and root cleanup

**Files:**
- Modify: `README.md`
- Delete: root `package.json`, `package-lock.json`, `ngrok.yml.example`, `.env` (root CRA/turbo config no longer used)

- [ ] **Step 1: Verify nothing references the old root tooling**

Run: `grep -rn "react-scripts\|turbo\|loca.lt\|13.51.160.23" --include=*.ts --include=*.tsx --include=*.json client server` (excluding lockfiles)
Expected: no matches in source. Fix any that appear.

- [ ] **Step 2: Update `README.md`** — replace the "Build with" / run sections with:

```markdown
## Run with Docker

    docker compose up --build

- Client: http://localhost:3000
- Server (WebSocket): ws://localhost:5000
- Redis: localhost:6379

## Local development

Server:  cd server && npm install && npm run dev
Client:  cd client && npm install && cp .env.example .env && npm run dev

## Tech stack
React + TypeScript (Vite) · Node + Express + express-ws (TypeScript) · Redis · Docker
```

- [ ] **Step 3: Remove obsolete root files**

```bash
git rm package.json package-lock.json ngrok.yml.example
git rm --cached .env 2>/dev/null || true
```
(Confirm `.env` is in `.gitignore`; if the root `.env` held only `NODE_ENV`/`API_URL` for the old client, it is safe to remove.)

- [ ] **Step 4: Final full verification**

Run:
```bash
cd server && npm test && npm run build
cd ../client && npm test && npm run build
```
Expected: all tests PASS, both builds succeed.

- [ ] **Step 5: Commit**

```bash
git add README.md .gitignore
git commit -m "docs: update README for TS + Docker; remove obsolete root tooling"
```

---

## Self-review notes (coverage vs spec)

- **TS migration** — server Phases 0-5; client Phases 6-7. ✅
- **Docker + Redis** — Phase 8 (compose: client, server, redis). ✅
- **localStorage (name/deck/score within session)** — `storage.ts` (Task 15) for the name; score+deck live in the server session (Redis) and are restored on rejoin (Tasks 4, 12). ✅
- **Disconnect kicks the player from the list** — `markDisconnected` + grace timer → `handleDisconnect` → `deactivatePlayer`; `Players.tsx` renders active only (Tasks 6, 13, 18). ✅
- **Rejoin restores progress** — `joinPlayer` restore branch + `cancelGrace` (Tasks 4, 13). ✅
- **Nickname-resume flow** — `EntryModal.tsx` + `GameField.tsx` using `getNickname` (Tasks 20, 21). ✅
- **Grace period** — `graceTimers.ts` + `GRACE_MS` config (Tasks 11, 9, 13). ✅
- **Room lives until empty** — `hasLivingPlayers` → `store.delete` (Tasks 6, 12) + Redis TTL safety net (Task 8). ✅
- **Deck reported by client, stored by server** — `join`/`changeDeck` + `setDeck` (Tasks 4, 16, 19, 21). ✅
- **Game rules preserved** — logic tests assert scoring, round advance, stop-at-50% (Task 5). New-game adaptation documented. ✅
```
