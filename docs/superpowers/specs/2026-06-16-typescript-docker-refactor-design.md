# Memezis — TypeScript + Docker Refactor with Session Persistence

**Date:** 2026-06-16
**Status:** Approved (design phase)

## Goal

Refactor the entire Memezis meme game (React client + Express WebSocket server)
to TypeScript, containerize it with Docker, and add session persistence so that:

- A player's **name, deck (cards), and score** survive a disconnect **within a session**.
- When a player's socket drops (closed tab, crash, network blip), after a short grace
  period they are **removed from the participant list** for everyone else and stop
  participating in the game.
- When they **rejoin with the same nickname**, they are re-added to the participants
  with **all their progress restored** (points, deck, etc.).
- On rejoining a room, if the browser remembers a **previous nickname** for that room,
  the entry flow offers either to **continue under the old nickname** (resume the
  session from where they left off) or to **enter a new nickname** (join as a new player).

This is a **refactor + feature-add, not a gameplay redesign**: existing rules
(scoring, 9-card hand, stop-game at ≥50% of players, no-repeat situations) are
preserved exactly.

## Decisions (locked during brainstorming)

| Topic | Decision |
|-------|----------|
| Persistence backend | **Redis** (docker service), session state behind an interface |
| Disconnect handling | **Grace period (~20s)** before removing a player from the participant list |
| Frontend tooling | **Migrate CRA → Vite + React + TypeScript**, react-router v5 → v6 |
| Session lifetime | Room lives **until empty**; deleted when last active player's grace expires. Sliding Redis TTL (~6h) as crash safety net |
| Deck handling | **Client reports deck, server stores it**; restored from server on reconnect |
| Identity memory | **localStorage per room** `{ roomId → nickname }` |
| Testing | **TDD the core logic** (session store, reconnect/disconnect, scoring, nickname resume); light/no tests for presentational UI |

## Repo structure

Clean two-service layout (no npm workspaces, so Docker builds stay simple):

```
meme-game/
  client/                  # Vite + React 18 + TypeScript (migrated from src/ + public/)
  server/                  # Express + express-ws + TypeScript
  docker-compose.yml       # client + server + redis
  docs/superpowers/specs/  # this design
  README.md
```

Each service has its own `package.json`, lockfile, and `Dockerfile`.

## Server architecture

Two clearly separated concerns:

- **Connection registry** (in-memory, per process): the live WebSockets, each tagged
  with `{ roomId, username }`. Used for broadcasting and detecting `close`. This is the
  thing the current server is missing — there is **no `ws.on('close')` handler** today.
- **Session store** (Redis): the durable game state, behind an interface so tests use an
  in-memory fake.

```
server/src/
  index.ts             # bootstrap express-ws, wire router
  ws/connection.ts     # parse/dispatch messages, track per-socket {roomId, username}, handle close
  ws/registry.ts       # roomId -> live sockets; broadcast helpers
  game/types.ts        # Session, Player domain types
  game/logic.ts        # PURE functions (no I/O) -> TDD target
  game/situations.ts   # typed situations list
  store/sessionStore.ts    # interface + RedisSessionStore + InMemoryStore (tests)
  protocol.ts          # typed discriminated-union messages (shared shape with client)
```

### Domain types

```ts
type Player = {
  username: string
  points: number
  deck: string[]              // 9-card hand, reported by client, stored
  selectedMeme: string | null
  connected: boolean          // has a live socket right now
  active: boolean             // counts as a participant (shown to others, in vote math)
  disconnectedAt: number | null
}

type Session = {
  roomId: string
  currentSituation: string
  currentRound: number
  votes: string[]
  stopGameVotes: string[]
  usedSituations: string[]    // replaces the unusedSituations Set, persistable
  players: Record<string, Player>
}
```

## Disconnect / reconnect / grace period

Two flags per player — `connected` (live socket) and `active` (visible participant):

- **Join / reconnect** → `active=true, connected=true`. If the username already exists in
  the session, its **points + deck are restored**; otherwise a new player record is created.
- **Socket closes** → `connected=false, disconnectedAt=now`, start a **~20s grace timer**.
  The player stays `active` during grace, so a refresh or brief blip doesn't visibly drop them.
- **Grace expires, still disconnected** → `active=false`, broadcast. Now they **vanish from
  other players' lists and are excluded from vote/round-completion math** — but the record
  (points, deck) is **kept** for restore. Round-completion is **re-checked on deactivation**
  so an inactive player can't block the round.
- **Reconnect with same nickname** (while the room still exists) → reactivated with full progress.
- **Explicit leave** ("Выйти" button) → **deactivates** the player like a grace-expired
  disconnect (record retained and restorable while the room lives), but **clears this browser's
  saved nickname** for the room so the entry modal won't auto-suggest resuming. Rejoining with
  the same nickname still restores progress.
- **Room cleanup** ("until empty"): when the **last** active player's grace expires with no
  reconnect, the room is deleted. A sliding **Redis TTL** (~6h, refreshed on every write) is
  the crash-safety net.

## Nickname resume flow (localStorage)

- Browser keeps `memezis:rooms → { [roomId]: nickname }` in **localStorage** — the last
  nickname this browser used in that room.
- On opening a room, the client first sends a **`peek`** message (subscribe to state without
  joining) so the entry modal can show the current room.
- Entry modal logic:
  - **Remembered nickname exists** → offer **"Continue as `<oldNick>`"** (resume — restores
    points/deck) **or** **"Use a new nickname"** (input → joins as a brand-new player;
    localStorage updates to the new name).
  - **No remembered nickname** → plain nickname input, as today.
- The server stays simple: join with an **existing** username ⇒ restore; join with a **new**
  username ⇒ create. The "old vs new" choice is pure client UX driven by localStorage.

## Deck handling (client reports, server stores)

- `MyMemes` becomes **server-state driven**: it renders `session.players[me].deck`.
- On **first** join (no deck yet) the client generates the 9-card hand and sends it via
  `join` / `changeDeck`; the server stores it. On card swap the client syncs the new deck.
  On **reconnect**, the deck comes back from the server — the exact same cards are restored.

## Typed message protocol

Client→server: `peek`, `join`, `selectMeme`, `changeDeck`, `voteForMeme`,
`voteForStopGame`, `startNewGame`, `leave`.

Server→client: `state` (broadcast full session), `error`.

All as a discriminated union in `protocol.ts`, with the shared shape reused on the client.

## Docker

`docker-compose.yml` with three services:

- **redis** — official image, the session store.
- **server** — multi-stage TS build → `node dist`, `REDIS_URL=redis://redis:6379`, port 5000.
- **client** — multi-stage: `vite build` → served by nginx on port 3000/80.
  `VITE_WS_URL=ws://localhost:5000` passed as a build arg (browser must reach the server on
  the host, not the docker-internal hostname).

`docker compose up` brings up the whole stack.

## Testing (TDD core logic)

TDD the risky parts:

- Pure `game/logic`: scoring, vote → round-advance, stop-game ≥50%, situation no-repeat.
- Session store: reconnect restores points + deck, vote math ignores inactive players,
  empty-room cleanup, sliding TTL.
- Join branch: existing username restores vs new username creates.

Light / no tests for purely presentational components.

## Out of scope

- Gameplay redesign (rules stay identical).
- Cross-browser / cross-device identity (identity is per-browser via localStorage + nickname).
- Authentication / accounts.
- Production deployment infra beyond the docker-compose stack (no k8s, no CI/CD).

## Resolved questions

- **Explicit "Выйти" vs disconnect** → option (b): pressing "Выйти" **deactivates** the player
  (record kept and restorable while the room lives) and **clears this browser's localStorage
  nickname** for the room so the entry modal won't auto-suggest resuming. Rejoining with the
  same nickname restores progress.
