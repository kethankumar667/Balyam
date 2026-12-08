# AGENTS.md — BHALYAM AI Engineering Operating System & Governance

> **MANDATORY FOR ALL AI AGENTS & CODING ASSISTANTS:**  
> This repository operates under strict engineering governance. All AI agents, contributors, and assistants **MUST** read this file and follow the required engineering standards before proposing requirements, writing code, executing refactors, or generating reviews.

---

## 0. Mandatory Document Loading Order

Before executing any engineering task in BHALYAM, AI agents must read and internalize the repository intelligence documents in this precise sequence:

### Primary Tier: Product & Architectural Intelligence
1. [`docs/ai/bhalyam-domain-knowledge.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/bhalyam-domain-knowledge.md) — What BHALYAM is, target audience, game catalog, and core value propositions.
2. [`docs/ai/bhalyam-product-vision.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/bhalyam-product-vision.md) — 5 Product Tenets, retention loops, anti-feature-creep philosophy.
3. [`docs/ai/bhalyam-platform-rules.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/bhalyam-platform-rules.md) — The 10 Inviolable Platform Laws (zero `any`, server authority, dual layouts).
4. [`docs/ai/bhalyam-design-system.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/bhalyam-design-system.md) — DLS tokens, Standard Buttons, Cards, Modals, Empty/Loading/Error states.
5. [`docs/ai/bhalyam-game-framework.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/bhalyam-game-framework.md) — 12 mandatory game capabilities, state shapes, bot automation.
6. [`docs/ai/bhalyam-decision-log.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/bhalyam-decision-log.md) — Architectural Decision Records (ADRs) explaining *why* decisions were made.

### Secondary Tier: Engineering Standards & Quality Protocols
7. [`docs/ai/antigravity.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/antigravity.md) — 11-phase engineering thinking framework, multi-persona cognitive review.
8. [`docs/ai/frontend-standards.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/frontend-standards.md) — React 18, strict TypeScript (0 `any`), Zustand stores, dual layouts.
9. [`docs/ai/architecture-principles.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/architecture-principles.md) — In-memory `RoomManager`, modular `GameEngine`, 10-year maintainability.
10. [`docs/ai/ui-ux-standards.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/ui-ux-standards.md) — DLS tokens, gaming aesthetics, 44x44px touch targets, SkeletonLoader, EmptyState.
11. [`docs/ai/accessibility-standards.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/accessibility-standards.md) — WCAG 2.1 AA, `:focus-visible` golden rings, screen reader announcements.
12. [`docs/ai/performance-standards.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/performance-standards.md) — < 220kB initial bundle, 60fps GPU transforms, lazy-loaded game boards.
13. [`docs/ai/security-standards.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/security-standards.md) — Closed-set payload sanitization, cryptographic HMAC `seatToken`, zero raw HTML.
14. [`docs/ai/testing-standards.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/testing-standards.md) — Vitest coverage, zero-skip policy, deterministic engine tests, mobile matrix.
15. [`docs/ai/code-review-checklist.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/code-review-checklist.md) — Exhaustive pre-merge checklist across all quality dimensions.
16. [`docs/ai/implementation-playbook.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/implementation-playbook.md) — Standardized step-by-step playbooks for new games, features, and fixes.
17. [`docs/ai/prompting-guide.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/prompting-guide.md) — Mandatory **RIC-EFC** structure (Role, Intent, Context, Examples, Format, Constraints).
18. [`docs/ai/new-game-checklist.md`](file:///c:/Users/GontlaKethanKumar/Desktop/copilot_workshop/copilot_training/MultiplayerGames/docs/ai/new-game-checklist.md) — **MANDATORY whenever a game is added or materially changed.** Every place a game must be wired, the security/privacy/economy/accessibility rules, the required tests, and the hand-back report. Where it disagrees with `implementation-playbook.md` (stale engine method names), the checklist wins.

---

## 1. Project Overview

**BHALYAM** is a web-based multiplayer game lounge. Players land on the home page, pick a tile (Hand Cricket, Ludo, Snakes & Ladders, Rummy, RPS, UNO, Word Building, Dots & Boxes, Star Game, Bingo), and either create a 6-character room code or join an existing one. Once in a room they can chat, voice-chat (mesh WebRTC), invite bots, run "pass & play" local seats, and play a server-authoritative round of the chosen game. A room hosts one match: to play again, someone creates a new room and shares its link (in a Gang, on WhatsApp, anywhere).

**High-level architecture**

- **Client** — Vite + React 18 SPA with React Router. Renders the lobby, room shell, and a per-game `<Board>` component. State held in a single Zustand store and in component-local React state. Talks to the server over one persistent Socket.IO connection.
- **Server** — Node 20+ Express server hosting a Socket.IO endpoint plus a `/health` route. Game logic lives behind a `GameEngine` interface; the `RoomManager` owns all room state, turn timers, bot scheduling, and match settlement. Server is the source of truth — clients never compute valid moves locally.
- **Shared** — A single TypeScript module (`shared/types.ts`) exporting every game state shape, socket payload, default-options constant, and the `ClientToServerEvents` / `ServerToClientEvents` socket contract. Imported by both client and server via the `@shared/*` path alias.
- **Voice** — Optional. Peer-to-peer WebRTC mesh with signalling relayed by the server (`webrtc:signal` events). STUN-only by default; TURN is documented as an opt-in if needed.

---

## 2. Tech Stack

Detected from `package.json`, config files, and source imports.

| Layer | Choice |
|---|---|
| Frontend framework | React 18.3 |
| Build tool (client) | Vite 5 (`@vitejs/plugin-react`) |
| Routing | `react-router-dom` v6 (`Routes` / `Route` / `useLocation` / `useParams`) |
| State management | Zustand 4 (single `useRoomStore`) + React local state |
| Networking (client) | `socket.io-client` 4 |
| Animation | `framer-motion` 12, `gsap` 3 (`GsapSplitHeadline.tsx`), CSS keyframes in Tailwind |
| Audio | `howler` 2 (managed by a singleton `AudioManager`) |
| Drag-drop polyfill | `drag-drop-touch` (Rummy hand re-ordering on touch) |
| Backend framework | Express 4 + `http.createServer` |
| Realtime | `socket.io` 4 |
| Language | TypeScript 5 (strict mode, ESM, `module: "ESNext"`, `moduleResolution: "Bundler"`) |
| Backend runtime | Node 20+ ESM (`"type": "module"` in both `package.json`s) |
| Dev runner (server) | `tsx watch src/index.ts` |
| Build (server) | `tsc && tsc-alias` (rewrites `@shared/*` to relative paths in `dist/`) |
| ID generation | `nanoid` (room code generator) |
| Word lists | `an-array-of-english-words`, `popular-english-words` |
| Styling | TailwindCSS 3 (JIT, `darkMode: ["class", '[data-theme="dark"]']`) + a hand-written design-token layer in `client/src/index.css` |
| Accounts SDK | `@supabase/supabase-js` 2 (client only; the server verifies tokens with `node:crypto` and `fetch`, and takes no Supabase dependency) |
| Testing | Vitest 1 (server only — no client test setup detected) |
| Linting / formatting | **Not present in the repository.** No ESLint config, no Prettier config. Code style is established by convention. |
| Database | **Supabase (Postgres), for accounts only — and optional.** One table, `public.profiles` (display name + avatar), created by `supabase/migrations/0001_accounts.sql` and reached from the CLIENT via `@supabase/supabase-js`. Room and game state remain entirely in-memory in `RoomManager`; the server holds no DB connection and needs no `DATABASE_URL`. With `VITE_SUPABASE_*` unset the whole layer no-ops and the app behaves exactly as it did before accounts existed. |
| Auth | **Seats are authenticated. Accounts are verified when Supabase is configured, asserted when it is not.** A seat is identified by a public `playerId` (broadcast in `room:state`) and *owned* via a server-signed `seatToken` (`server/src/lib/seatToken.ts`), issued only in the `room:create` / `room:join` ack and stored per room code under `mpg.seats` — real cryptography, independent of everything below. On top of it sits the guest/member distinction (`client/src/store/authStore.ts`): with Supabase keys set it comes from a real session (email+password or Google, session under `bhalyam.session`) and the client sends `accessToken` on create/join, which `server/src/lib/supabaseAuth.ts` verifies before believing `hostKind`; with no keys it falls back to the old device-local `bhalyam.account` flag, which checks nothing and says so on every screen. `GET /health` reports which mode the server is in under `auth`. See `docs/runbooks/supabase.md`. |
| Permissions | **`shared/permissions.ts` is the single source of truth for who may do what.** `capabilitiesFor(kind)` returns the capability set; every gate in the app reads it rather than testing `isGuest` inline. The product rule is *a guest can play, a guest cannot gather*: solo-vs-bots, Pass & Play, profile editing, voice and accepting an invite are open to everyone; hosting a shareable room, typing a room code, and Party Mode (`/tv/:code`) need an account. Enforced server-side by `Room.sealed` — see §18. |
| Player-supplied values | **Anything a client sends that the server re-broadcasts is an injection point into every other player's page, and must be validated against a closed set on the way in.** Two live examples: reactions (`shared/reactions.ts`, `ALLOWED_REACTIONS`) and avatars (`shared/avatars.ts`, `sanitizeAvatar`) — the latter because `Player.avatar` becomes an `<img src="/Avatars/…">` on everyone's device, so an unchecked string could climb out of the folder or resolve off-site and leak every player's IP. Validate with set membership, never a permissive pattern, and drop silently rather than erroring. |
| Hosting (per README) | Vercel (client), Render (server) |

---

## 3. Project Structure

```
MultiplayerGames/
├── AGENTS.md                  # this file
├── README.md                  # human-facing overview, quick start
├── ROADMAP.md                 # long-range plan (not load-bearing for AI)
├── client/                    # React + Vite SPA
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js     # design tokens + bhalyam.* palette + custom keyframes
│   ├── postcss.config.js
│   ├── tsconfig.json          # references ../shared via "@shared/*" path
│   ├── vite.config.ts         # @shared alias, host: true for LAN testing
│   ├── public/                # static assets served as-is
│   ├── scripts/
│   │   └── extractBoardPositions.mjs   # one-off tool to extract Ludo SVG coords
│   └── src/
│       ├── main.tsx           # React root
│       ├── App.tsx            # routes + global ScrollToTopOnRouteChange
│       ├── index.css          # Tailwind layer + CSS custom properties (design tokens)
│       ├── vite-env.d.ts
│       ├── assets/            # images, audio theme manifests
│       ├── components/        # shared (non-game) UI
│       │   ├── bhalyam/       # branded shell: logo, GameRoomSheet, JoinRoomModal, data.ts (game catalog)
│       │   ├── AudioSettings/ # audio panel
│       │   ├── GlobalSettings/# global settings panel (theme, haptics, etc.)
│       │   ├── Chat.tsx       # in-room chat
│       │   ├── ChatMessageToast.tsx
│       │   ├── CoinColorPicker.tsx
│       │   ├── LudoColorPicker.tsx
│       │   ├── CountUp.tsx
│       │   ├── GameArena.tsx
│       │   ├── GsapSplitHeadline.tsx
│       │   ├── InlineRoomRail.tsx
│       │   ├── PassPhoneGate.tsx          # Pass & Play "hand the phone over" intermission
│       │   ├── PlayerList.tsx
│       │   ├── RevealOnScroll.tsx
│       │   ├── RoomCode.tsx               # compact code chip for header
│       │   ├── RoomCodeShare.tsx          # hero share card (copy + Web Share + WhatsApp)
│       │   ├── TurnTimeWarning.tsx        # shared 10-second pulsing-border warning
│       │   └── VoicePanel.tsx
│       ├── constants/
│       │   └── audio.ts                   # audio key + theme constants
│       ├── context/
│       │   └── AudioContext.tsx
│       ├── games/             # one folder per game; each owns its <…Board /> component
│       │   ├── rps/RpsBoard.tsx
│       │   ├── rummy/         # Card, RummyBoard, RummyBoardDesktop, RummyBoardMobile, TutorialModal, autoArrange, meldCheck, sound
│       │   ├── ludo/          # full SVG board, Dice, Token, polygon-board layout, animations
│       │   ├── snl/SnlBoard.tsx
│       │   ├── handcricket/HandCricketBoard.tsx
│       │   ├── uno/UnoBoard.tsx
│       │   ├── wordbuilding/  # WordBuildingBoard, TutorialModal
│       │   └── dotsboxes/DotsBoxesBoard.tsx
│       ├── hooks/
│       │   ├── useAudio.ts
│       │   └── useHaptics.ts              # useSyncExternalStore over HapticsManager
│       ├── lib/                            # framework-agnostic helpers
│       │   ├── socket.ts                   # singleton AppSocket getter
│       │   ├── webrtc.ts                   # VoiceManager (mesh)
│       │   ├── fullscreen.ts
│       │   ├── motion.ts
│       │   ├── useReveal.ts
│       │   ├── useTheme.ts                 # data-theme attribute toggle
│       │   └── useViewport.ts
│       ├── pages/
│       │   ├── BhalyamHome.tsx             # landing — game tiles + GameRoomSheet
│       │   ├── GamesPage.tsx               # catalog including maintenance tiles
│       │   ├── Room.tsx                    # active match (1000-ish lines)
│       │   ├── PreviewLudo.tsx             # dev preview
│       │   └── NotFound.tsx
│       ├── services/                       # framework-agnostic singletons
│       │   ├── AudioManager.ts             # Howler wrapper + theme switching + localStorage prefs
│       │   └── HapticsManager.ts           # navigator.vibrate wrapper + subscribe pattern
│       └── store/
│           └── roomStore.ts                # Zustand store for everything room/game-level
├── server/                    # Node + Express + Socket.IO
│   ├── package.json
│   ├── tsconfig.json          # rootDir: "..", emits dist/server/src + dist/shared
│   ├── vitest.config.ts       # mirrors the @shared alias for tests
│   └── src/
│       ├── index.ts           # http server, CORS, Socket.IO wiring, signal handlers
│       ├── sockets/
│       │   └── index.ts       # registerSocketHandlers — every socket.on lives here
│       ├── rooms/
│       │   ├── RoomManager.ts # single class owning all room state
│       │   └── codeGenerator.ts # 6-char nanoid alphabet
│       ├── types/
│       │   └── popular-english-words.d.ts # local module-typing shim
│       └── games/
│           ├── GameEngine.ts  # interface every engine implements
│           ├── registry.ts    # createEngine(kind) + getGameLimits(kind)
│           ├── rps/RpsEngine.ts
│           ├── rummy/         # RummyEngine + deck/melds/declare/score/botArrange helpers + __tests__
│           ├── ludo/          # LudoEngine + track.ts + __tests__
│           ├── snl/           # SnlEngine + __tests__
│           ├── handcricket/   # HandCricketEngine + __tests__
│           ├── uno/UnoEngine.ts
│           ├── wordbuilding/  # WordBuildingEngine + dictionary.ts
│           ├── dotsboxes/DotsBoxesEngine.ts
│           ├── stargame/StarGameEngine.ts
│           └── bingo/BingoEngine.ts
└── shared/
    ├── types.ts               # GameKind union, all per-game state types, ClientToServerEvents, ServerToClientEvents, DEFAULT_* options
    └── hc-rosters.ts          # Hand Cricket roster constants
```

---

## 4. Coding Standards

These are observations from the existing codebase, not inventions.

### File naming
- React components: `PascalCase.tsx` (e.g. `RpsBoard.tsx`, `RoomCodeShare.tsx`).
- Hooks: `useCamelCase.ts` (e.g. `useHaptics.ts`).
- Non-component modules and helpers: `camelCase.ts` (e.g. `socket.ts`, `webrtc.ts`, `autoArrange.ts`, `meldCheck.ts`).
- Server engines: `<Game>Engine.ts` inside `server/src/games/<game>/`.
- Tests: `*.test.ts` inside a co-located `__tests__/` folder.

### Component & function naming
- React components are `PascalCase` functions, default-exported when the file is named after the component (`export default function Room()`), named-exported when the file groups multiple small pieces (`function Toast(...)` defined inside `Room.tsx`).
- Hooks always start with `use…`.
- Pure helpers are `camelCase` and exported individually.
- Type names are `PascalCase`. State shapes end in `…State` / `…PublicState`. Options end in `…Options`. Defaults are `DEFAULT_<NAME>_OPTIONS`.

### Constant naming
- `SCREAMING_SNAKE_CASE` for module-level constants (`GRACE_PERIOD_MS`, `STORED_NAME_KEY`, `ICE_SERVERS`, `BOT_NAMES_BY_GAME`).
- Local lookup tables can be `camelCase` when scoped inside a function (`friendlyGameName`).

### Folder organisation
- One folder per game on both sides — engine + helpers on the server, board + game-specific helpers on the client. Cross-game code lives in `components/`, `lib/`, `services/`, `hooks/`, or `shared/`.
- Tests live in `__tests__/` next to the engine they cover.

### Imports
- Server source uses **`.js` extension** in import paths (`from "../rooms/RoomManager.js"`) because Node ESM resolution at runtime requires the extension. The TS files are compiled, not the `.js` ones — this is the correct ESM/TS pattern, do not "fix" by removing the `.js`.
- Both sides import shared types as `from "@shared/types"` (client) / `from "@shared/types.js"` (server) via the `paths` alias.
- React-friendly default exports for page/component files; named exports for helpers and types.

### Comments
- Heavy use of JSDoc-style `/** … */` block comments at the top of types, interfaces, and non-trivial functions, especially when explaining *why* (Pass-and-Play model, ICE/STUN choices, grace period rationale, ESM `.js` imports, etc.). Match this style when the rationale is non-obvious.
- Inline `// …` comments are reserved for short clarifications.

### Iconography & Symbolism (Mandatory)
- **STRICT PROHIBITION:** **NEVER use `Sparkles` from `lucide-react` anywhere in this repository.** Do not use it for auras, boutiques, buttons, celebrations, or empty states.
- For Avatar Auras: Use `Orbit`, `Flame`, or `Zap`.
- For Boutique / Shop: Use `Store` or `ShoppingBag`.
- For Podium / Victory: Use `Crown`, `Award`, `Trophy`, or `Star`.
- For Table Themes: Use `Grid` or `Layers`.
- For Achievements: Use `Medal`, `Trophy`, or `ShieldCheck`.

---

## 5. React Guidelines (observed)

- **React 18** with the `react-jsx` runtime (`tsconfig.json` `"jsx": "react-jsx"`). No need to import `React` for JSX.
- **Functional components only.** No class components in the codebase.
- **Hooks**: `useEffect`, `useMemo`, `useRef`, `useState`, `useSyncExternalStore` (in `useHaptics`).
- **Routing** via `react-router-dom` v6 declarative `<Routes><Route /></Routes>` with `useNavigate` and `useParams`. A single `ScrollToTopOnRouteChange` effect lives in `App.tsx` and disables browser scroll restoration on first run.
- **Global state** is Zustand. Components subscribe via `useRoomStore((s) => …)` selectors. Local UI state stays in `useState`.
- **Side-effect singletons** (`AudioManager`, `HapticsManager`, `VoiceManager`, the Socket.IO connection) live outside React and expose a `subscribe` API; hooks bridge them in via `useSyncExternalStore` or manual effects.
- **Animations** are mostly `framer-motion`'s `motion.*` + `AnimatePresence`. One landing-page headline uses GSAP (`GsapSplitHeadline.tsx`).
- **Pass-and-play** UI uses a `<PassPhoneGate>` wrapper component to gate the visible seat when multiple humans share a device.
- **Per-game boards** are top-level components inside `Room.tsx`'s switch on `state.game`. The Rummy board picks between mobile and desktop variants based on viewport — this is the reference pattern for every new game (see Section 6).

---

## 6. Game Layout Standards (Mandatory)

Every game implemented in BHALYAM **must** ship with two dedicated layouts. A game is not considered complete until both exist and have been verified in a browser. Rummy is the canonical example — see [`RummyBoard.tsx`](client/src/games/rummy/RummyBoard.tsx) selecting between [`RummyBoardMobile.tsx`](client/src/games/rummy/RummyBoardMobile.tsx) and [`RummyBoardDesktop.tsx`](client/src/games/rummy/RummyBoardDesktop.tsx) via `useViewport`.

### 6.1 Mobile Layout (primary)

Optimised for touch devices. This is the layout you design first.

- Mobile-first implementation — write the mobile variant before the desktop one.
- Portrait orientation is the target.
- Must work across screen widths **320px – 768px**.
- Touch targets minimum **44 × 44 px**.
- Spacing comfortable for thumbs; primary controls reachable with one hand.
- Use **bottom sheets and fullscreen dialogs**, not floating windows.
- No hover-only interactions — every state must be reachable via tap.
- Simplify UI density where needed; hide secondary info behind an explicit reveal.
- Minimise in-game scrolling — the active board area should fit the viewport.
- Animations must remain smooth on mid-range Android devices (test `framer-motion` overhead).

### 6.2 Desktop Layout (dedicated, not stretched)

A real desktop experience — not the mobile layout scaled up.

- Optimised for widths **1024 px and above**.
- Use the extra space deliberately: side panels for chat / scoreboards / history, wider boards, persistent action rails.
- Surface more game information without cluttering the play area.
- Support **mouse and keyboard** interactions (hover affordances, keyboard shortcuts where natural).
- Maintain visual and brand consistency with the mobile layout — same palette, typography, motion language.

### 6.3 Responsive Breakpoints

| Range | Tier |
|---|---|
| 320 px – 767 px | Mobile |
| 768 px – 1023 px | Tablet (pick the closer of mobile / desktop and tune) |
| 1024 px+ | Desktop |

Do not rely on CSS scaling alone. Components may be **rearranged or redesigned** between tiers — the goal is the best experience per tier, not the same DOM at every width. Use `client/src/lib/useViewport.ts` to branch in React; use Tailwind's `sm:` / `md:` / `lg:` prefixes for in-component tuning.

### 6.4 Implementation Requirements

Before writing a single line of code for a new game, you must:

1. **Design the mobile layout** (wireframe or written description).
2. **Design the desktop layout.**
3. **Explain the differences** — what moves, what gets added on desktop, what hides on mobile.
4. **Identify reusable sub-components** that both layouts share (cards, tokens, score chips, modals, dialogs).
5. **Minimise duplicated code.** Game logic, state shape, server contracts, and presentational primitives stay shared; **only the layout shell differs**.

The expected folder shape for a new game (`<kind>`) is:

```
client/src/games/<kind>/
├── <Kind>Board.tsx          # picks mobile vs desktop via useViewport
├── <Kind>BoardMobile.tsx    # mobile-only shell
├── <Kind>BoardDesktop.tsx   # desktop-only shell
└── shared sub-components / helpers (Card, Avatar, Tutorial, sound, autoArrange, etc.)
```

### 6.5 AI Development Rule for Layouts

When implementing a new game (or porting an existing single-layout game), you must:

- **Present both the mobile and desktop layouts before coding.**
- **Explain how the two layouts differ** and what stays shared.
- **Implement both layouts** in the same change set.
- **Verify responsive behaviour in a browser** at 375 px, 768 px, 1024 px, and 1440 px before reporting the work as complete. Type-checks and unit tests do not count as verification of layout.

A game implementation is **not complete** until both layouts exist, both have been opened in a browser, and the breakpoint switch has been confirmed visually.

---

## 7. Backend Guidelines

- **Single Express + Socket.IO server.** `server/src/index.ts` builds the http server, sets CORS to `CLIENT_ORIGIN` (defaults to `http://localhost:5173`), exposes a `/health` endpoint, and binds to `0.0.0.0` so LAN devices can connect during development.
- **`RoomManager`** is the only stateful class. It holds every room in an in-memory `Map<code, Room>` and a separate `Map<socketId, code>` index. There is no persistence layer — restarting the server drops all rooms.
- **Game logic** is hidden behind the `GameEngine` interface (`server/src/games/GameEngine.ts`). Adding a new game means:
  1. Add the kind to the `GameKind` union and add a `…PublicState` + options types in `shared/types.ts`.
  2. Implement an engine class in `server/src/games/<kind>/<Game>Engine.ts`.
  3. Register it in `server/src/games/registry.ts` (`createEngine` + `getGameLimits`).
  4. Wire any new options through `CreateRoomPayload`, `RoomManager.createRoom`, and `sockets/index.ts`.
- **Turn timers** are managed in `RoomManager` (one `turnTimer` per room). Bingo reuses it as the number-caller interval rather than a per-player deadline, which is why it is excluded from the idle-takeover strike count.
- **Bots** are first-class players (`isBot: true`). If the engine implements optional `pendingActors()` + `applyAutoMove()`, the RoomManager loops the autoMove for each bot until the bot is no longer pending — allowing engines that need multiple sub-moves per turn (e.g. Ludo: roll, then move).
- **Pass & Play** seats are `isLocal: true` players, owned by the host's socket. The server accepts moves on their behalf only when the host's socket is the caller and the target seat is local to the same room. This is explicitly **not allowed** for games that leak hidden information on a shared device (Rummy, UNO, RPS, Hand Cricket).
- **Disconnect grace** — `GRACE_PERIOD_MS = 90_000`. A disconnected player keeps their seat for 90 seconds; the room emits an `awayUntil` timestamp so the UI can show the countdown.
- **One match per room. There is no rematch.** When a match ends the room is `finished` and takes no new players (`joinRoom` requires the lobby). Anyone who wants another game creates a new room and shares its link. Removed on 2026-10-11 together with the `rematch:*` socket events, `RematchState`, the `rematchTimer`/`rematchStartTimer` and the economy re-commit path (`requestRematchStart`); `bhalyam.auto_start` is retired in `lib/retiredStorage.ts`. Closing a scorecard returns a player to the finished table (`FinishedTableCard`), which says the match is over and offers **Create a new room** (same game: leaves, then opens the create sheet via `state.newRoom`, read once by `AppLayout`) and **Leave**; the settlement banners stay there. **A finished table stays open for as long as any human is at it**: a departing host is replaced like any other and the room is torn down when the last human goes, sending `room:closed` to anyone still attached (the audience). The 2026-09-09 rule that closed it when the host left or too few players remained was dropped on 2026-10-11. See `docs/adr/008-one-match-per-room-and-audience.md`.
- **Graceful shutdown** — `SIGINT` / `SIGTERM` / `SIGHUP` all call a `shutdown()` that closes Socket.IO and the http server, with a 3-second hard-exit fallback.

---

## 8. Styling Rules

- **TailwindCSS** is the only styling system. Stay inside it.
- **Design tokens** live in two places:
  - `client/src/index.css` defines CSS custom properties (`--color-brand-*`, `--surface-*`, `--text-hi/mid/lo/mute`, `--rim-gold`, `--ring`, etc.) and switches them under `[data-theme="dark"]`.
  - `client/tailwind.config.js` exposes those custom properties as Tailwind colors (`brand.500`, `gold.500`, `surface.0`, `ink.hi`, `player.1`, `success`, `warning`, `danger`, `info`).
- **BHALYAM palette** is namespaced under `bhalyam.*` so in-game UI colors are not affected. Anchors: `bhalyam.gold` (`#E4B128`), `bhalyam.wood` (`#6D4323`), `bhalyam.cream` (`#F7E8C4`), `bhalyam.orange` (`#FF8F00`), `bhalyam.maroon`, `bhalyam.ludo.{red,green,blue,yellow}`. Gradient utilities prefixed `bg-bhalyam-*` (`sunset`, `ember`, `festival`, `mint`, `royal`, `gold-leaf`, `parchment`).
- **Font system** (from `tailwind.config.js`): `font-display` = Righteous, `font-sans` / `font-body` = Poppins, `font-script` = Caveat, `font-mono` = JetBrains Mono. All loaded from Google Fonts via the import at the top of `index.css` (also includes Fredoka, Nunito, Noto Sans Telugu).
- **Dark mode** is class-based via the `data-theme="dark"` attribute on the root; managed by `lib/useTheme.ts`. Do not introduce media-query-only dark styles.
- **Custom keyframes** (`cardFlip`, `diceRoll`, `winBurst`, `shake`, `glowPulse`) and animations (`animate-card-flip`, `animate-dice-roll`, `animate-win-burst`, `animate-shake`, `animate-glow-pulse`) are declared in the Tailwind config — prefer those over re-inventing.
- **Inline styles** are used sparingly and only where Tailwind classes can't reach a runtime value (e.g. dynamic SVG positions, computed gradients). Use the `style` prop, not styled-components — there is no CSS-in-JS library installed.
- **No emoji as decorative icons in product chrome.** Emojis *are* deliberately used inside playful in-game UI (RPS choices, reaction overlays, share buttons in `RoomCodeShare.tsx`); leave those alone. For new neutral UI chrome, prefer SVGs in `components/bhalyam/icons.tsx`.

---

## 9. State Management

- **Server is authoritative** for everything that affects gameplay (turn order, hands, scores, dice rolls, valid moves). Clients only emit intents (`game:move`) and re-render whatever state arrives via `game:state` / `room:state`.
- **Client global state** lives in `useRoomStore` (`client/src/store/roomStore.ts`):
  - `playerId`, `playerName` — persisted to `localStorage` under `mpg.playerId` / `mpg.playerName`.
  - `seats` — seat credentials keyed by room code, in `mpg.seats`. `seatFor(code)` / `rememberSeat(...)`. This is what proves a seat is yours on rejoin; never put a `seatToken` anywhere it can be broadcast.
  - `roomState` — last `RoomPublicState` from the server.
  - `gameState` — last per-player game state (typed `unknown`; components narrow with `as`).
  - `messages` — chat log, capped to the last 200 entries.
  - `lastError` — string for the floating toast.
- **Local state** stays inside components (`useState`, `useRef`). Per-game ephemeral UI state (selected card, hovered cell, animation flags) is *not* lifted into the store.
- **Audio + Haptics settings** persist independently:
  - `bhalyam.audio.settings` in `localStorage`, managed by `AudioManager`.
  - Haptics enabled flag via `HapticsManager` (`useHaptics` subscribes via `useSyncExternalStore`).

---

## 10. API Conventions

- **There is no REST API.** The only HTTP endpoint is `GET /health` which returns `{ ok: true, ts: <epoch> }`. Everything else flows over Socket.IO.
- **Service layer** on the client is the `lib/socket.ts` singleton (`getSocket()` / `disconnectSocket()`). Do not create additional socket instances.
- All wire types live in `shared/types.ts`. If you change a server event, update both `ClientToServerEvents` and `ServerToClientEvents`.

---

## 11. Socket.IO Conventions

### Event naming
- Namespaced with `area:action`, lowercase, e.g. `room:create`, `room:join`, `game:move`, `game:state`, `chat:send`, `chat:message`, `webrtc:signal`, `rummy:arrangement`.
- Areas observed: `room`, `chat`, `game`, `webrtc`, and one game-specific area (`rummy`).

### Client → Server
- Mutations and intents. Many use Socket.IO **acknowledgement callbacks** with the shape `{ ok: boolean; …; error?: string }` (`room:create`, `room:join`). Others are fire-and-forget (`room:setReady`, `game:move`, `chat:send`).
- Always typed via `ClientToServerEvents`. Do not introduce un-typed `socket.on("foo", ...)`.

### Server → Client
- Broadcasts and per-socket emits. `room:state` goes to the whole room; `game:state` is sent **per-player** (so hidden information stays hidden — see `engine.getStateFor(playerId)`). `room:error` / `game:error` are string-only and shown via the floating Toast in `Room.tsx`.

### Server responsibilities
- Validate the move on the engine, mutate engine state, emit fresh per-player `game:state` to every member of the room, update timers, schedule bot follow-ups.
- All event registration is centralised in `server/src/sockets/index.ts`. Do not register handlers from other files.

### Client responsibilities
- Hold one connection (`getSocket()`), subscribe to events in `Room.tsx`'s top-level effect, push received state into the Zustand store, emit moves on user input.
- Re-attach state on reconnect: on `room:joined` the server sends the full room state, and the engine re-emits per-player game state so a refresh restores the seat without losing the round.

### Error handling
- Server-side: the `room:create` and `room:join` handlers wrap into ack callbacks with `{ ok: false, error }`. Everything else emits `room:error` / `game:error`.
- Client-side: the toast in `Room.tsx` listens for those errors and surfaces them above the felt.

### Reconnection strategy
- Client uses `socket.io-client`'s default reconnection (no overrides in `lib/socket.ts`).
- Server keeps the seat alive for `GRACE_PERIOD_MS` (90 s) after disconnect. If the same `playerId` re-joins inside that window, the seat is reclaimed. After expiry the player is removed and the room may collapse.
- `playerId` is stored in `localStorage` (`mpg.playerId`) so a hard refresh keeps the same identity.

---

## 12. Performance Guidelines

Based on choices already made:

- **`useMemo` / `useSyncExternalStore`** are used to keep manager-backed values reference-stable across renders (see `useHaptics.ts`). Do the same when a singleton's value crosses the React boundary.
- **Message log is capped** at 200 entries in `roomStore.ts` to prevent unbounded growth.
- **WebRTC is mesh** — fine up to ~6 peers, noted in the README; do not assume scale beyond that without switching to an SFU.
- **Sockets use `transports: ["websocket", "polling"]`** in that order — prefer WS, fall back to long-polling.
- **Big files exist** (`shared/types.ts` ≈ 1100 lines, `RoomManager.ts` ≈ 1200 lines, `Room.tsx` ≈ 780 lines, `index.css` ≈ 1000 lines). When touching them, use the `Read` tool with `offset` / `limit` and `Edit` for targeted changes — full rewrites are not necessary and risky.

---

## 13. Accessibility Standards (observed)

- `aria-label` is used on icon-only buttons (copy room code, share, dismiss toast).
- Keyboard focus styles fall back on Tailwind defaults plus the `--ring` token defined in `index.css`.
- The room-code button is wrapped so it can be tapped to copy *and* contains a `<span id="bhalyam-room-code-text">` for select-fallback when the Clipboard API is blocked.
- Color is rarely the only signal — most game UIs pair color with iconography or text labels.
- Reduced-motion preferences are **not** explicitly handled anywhere yet. New animations that are non-trivial should respect `@media (prefers-reduced-motion: reduce)`.
- No automated a11y tests are present.

---

## 14. Error Handling

- **Server**: `try/catch` around `room:create` returning `{ ok: false, error }` through the ack; engine `applyMove` returns `MoveResult { ok, error?, isOver?, winnerId? }` rather than throwing; the RoomManager translates non-ok results into `game:error` strings.
- **Client**: `lastError` in the store drives the floating Toast. Async helpers (`navigator.clipboard.writeText`, `navigator.share`) are guarded with `try/catch` and fall back to a manual selection (clipboard) or to WhatsApp `wa.me` (share).
- **Defensive guards** in `App.tsx` wrap `window.history.scrollRestoration` access in `try/catch` so non-DOM environments (tests) don't crash on import.
- **Do not** add error handling at boundaries where the server is already authoritative — clients should not "defensively" validate moves before sending them; that branches truth.

---

## 15. Testing

- **Vitest** is configured on the **server only** (`server/vitest.config.ts`, `npm test` from `server/`).
- Tests live next to engines in `__tests__/` folders. Detected suites:
  - `rummy/__tests__/{declare,drop,melds}.test.ts`
  - `ludo/__tests__/engine.test.ts`
  - `snl/__tests__/engine.test.ts`
  - `handcricket/__tests__/engine.test.ts`
- **No client-side test setup exists.** No Jest / Vitest / Playwright config under `client/`. If you add client tests, you will need to introduce a runner and document it in this file.
- Run server tests with `cd server && npm test` (or `npm run test:watch`).

---

## 16. AI Development Rules

These are **mandatory** for any AI working in this repo.

1. **Analyse before writing.** Open the file you plan to edit (`Read`). Skim its imports, exports, and at least the function you intend to change. Use `Grep` / `Glob` to find usages before renaming or moving anything.
2. **Reuse existing utilities.** Before writing a new helper, check `client/src/lib/`, `client/src/hooks/`, `client/src/services/`, `client/src/components/`, and the relevant `games/<kind>/` folder. The codebase already has `useHaptics`, `useTheme`, `useViewport`, `getSocket`, `AudioManager`, `HapticsManager`, `VoiceManager`, `TurnTimeWarning`, `PassPhoneGate`, `RoomCodeShare`, etc.
3. **Prefer extending an existing component** over creating a new one. Per-game variants (`RummyBoardMobile` / `RummyBoardDesktop` driven by `RummyBoard.tsx`) are the model.
4. **No duplicate implementations.** If two games need the same UX (turn timer warning, score modal close behaviour), extract a single component.
5. **Preserve backward compatibility of `localStorage` keys.** `mpg.playerId`, `mpg.playerName`, `bhalyam.audio.settings` are user-visible and must keep their meaning.
6. **Do not modify unrelated files** in the same change.
7. **Use the `GameEngine` interface** when touching server-side game logic. Do not bypass it with bespoke handlers in `sockets/index.ts`.
8. **Use the `@shared/*` alias** — never `../../shared/types`. The Vite alias, the TS path, the server tsconfig, and the vitest config all converge on `@shared`.
9. **Keep `.js` extensions in server imports.** Compiled ESM relies on them. Don't strip them.
10. **Explain the plan before coding** when the change touches more than a couple of files or crosses the client/server boundary.
11. **Keep commits focused.** One concern per commit message. The user copies commit blocks verbatim — always provide a clean message at the end of a code change.
12. **Match the existing comment voice.** Block JSDoc for "why", inline `//` for short clarifications. Don't narrate "what" the code does — names already do that.
13. **Every new game ships with both mobile and desktop layouts** — see Section 6. Present both designs and call out the differences before writing code; verify both in a browser before reporting the work as complete.

---

## 17. Development Workflow (recommended for AI agents)

1. **Analyse.** Read the relevant files. Run `Grep` for symbols. Check `shared/types.ts` for the wire shape if you're touching multiplayer state.
2. **Search for reusable code.** Skim the folders listed in rule 2 above before writing anything new.
3. **Plan and explain.** State the intent: which files will change, what the new wire shape is (if any), how it propagates client ↔ server.
4. **Implement.**
   - Server engine changes: update the engine class + add/extend tests under `__tests__/`.
   - Shared types: edit `shared/types.ts`. Both sides will see it immediately.
   - Client UI changes: edit the per-game `…Board.tsx` or shared component; reuse design tokens from `tailwind.config.js`.
   - New socket events: declare in `ClientToServerEvents` / `ServerToClientEvents`, register in `server/src/sockets/index.ts`, emit from the client via `getSocket()`.
5. **Validate.**
   - `cd server && npm run typecheck` and `npm test`.
   - `cd client && npm run typecheck` and (for UI changes) `npm run build`.
   - For UI changes, **open the dev server in a browser and exercise the feature.** Type-checks alone are not proof a UI works.
   - For a new game (or new board layout), verify at **375 px, 768 px, 1024 px, and 1440 px** — both the mobile and desktop shells must look and behave correctly. See Section 6.
6. **Summarise & close out.** End with a short summary of what changed, then follow the **Task Completion Protocol** (Section 19) — a task-specific verification checklist and a one-line commit message. Mention follow-ups if the change is partial (e.g. server is in place but client board is not yet wired).

---

## 18. Repository-Specific Rules

- **Room snapshot hosting and readiness:** the Render Free blueprint selects
  `ROOM_SNAPSHOT_STORE=supabase`, backed by the service-only `room_snapshots`
  table and probe/purge RPCs (migration `20261109000000`). Apply the migration
  before deploying; both require separate authorization. Snapshots contain
  hidden game state and player data: never expose the table to browser roles.
  The existing per-room ordered/coalesced writes, two-hour expiry and server
  purge remain; stopped hosting delays physical cleanup. This remains a
  single-server architecture and does not guarantee uninterrupted/free-unlimited
  capacity. Privacy notice version 6 declares guest/member recovery storage.
  Production file storage remains supported only with `ROOM_SNAPSHOT_DIR`
  naming an absolute, existing persistent mount (not available on Render Free).
  Development may use local files,
  but they are not reported as durable hosting storage. `/health` is liveness and
  counters; `/ready` checks the selected snapshot store plus progression, economy,
  rewards and reviews, returns 503 on failure/shutdown, and is the deployment
  health check. Never claim these probes prove host-replacement durability or
  eliminate write-behind hard-crash windows. See `docs/runbooks/persistence.md`.

Inferred from the actual code:

- **Personal records are account-based and durable when progression uses Supabase.** `server/src/profile/scorecardPersistence.ts` reads revisioned archives on demand and commits through the service-only `commit_player_scorecard` RPC (migration `20261106000000_account_scorecards.sql`), with durable game/mode/match receipts. Solo HTTP submissions await commit; finished rooms use `ProgressionSync` and retain its pre-flush hard-crash window. Device-only saves are never silently imported. Hand Cricket saves whole played innings, including losses, separately for International/franchise T20/ODI/Test and the three Galli lengths; old format-only modes remain historical, never assigned a guessed category. Rummy saves positive final winning-round points for all three modes through shared `rummyRoundPoints`, never cumulative penalties. Legacy penalty modes remain separate. The dev-only `@electric-sql/pglite` tests execute real PostgreSQL migration/concurrency/reopen/permissions/cascade checks without production access. See `docs/runbooks/persistence.md`; migration and deployment require separate authorization. **A record must never vanish silently (2026-10-24).** A solo result the server could not take is queued in `bhalyam.scorecards.outbox` (`lib/scoreOutbox.ts`, same `matchId`, so the server counts it once) and resent by `scorecardStore.flushPendingScores` before every account read, on `online`, and from My Records; only 400/422 are dropped. Sign-out clears local storage, so a member's sign-out (`useSignOut`) first runs `lib/signOutGuard.ts` and, if anything exists only on the device, asks through `SignOutGuardDialog` (save to the account / sign out and delete / cancel); a guest's sign-out is not wiped and not checked. "Add to my account" (`POST /scorecards/import-device`, `profile/deviceImport.ts`) brings device bests into `archive.deviceImports`, **a field kept apart from `games` on purpose: it is shown in My Records as "Imported from your device" and never feeds a leaderboard, play count or reward**, because a browser's save can be edited. Any new solo game that keeps its own local best must be added to `readDeviceData`/`deviceBestForMode` in `features/myrecords/records.ts` or the guard cannot see it.

- **"You beat your own record" popup (2026-10-30).** One popup in every game, one door each way. A solo game's save (`scorecardStore.recordScore`) and the server's `scorecard:newBest` socket event both call `useNewRecordStore.announce` (`client/src/store/newRecordStore.ts`); `NewRecordHost` (mounted once in `App.tsx`) shows the queue one popup at a time through `PersonalBestOverdriveModal` (built to the owner's mockup: navy-and-gold stadium card, `RecordStage` crowned trophy on a "NEW BEST" podium, handwritten notes, old -> new panel, BHALYAM sign-off; the centre of the wreath is the TILE ART of the game the record was set in (`tileImageForGame` in `features/myrecords/records.ts`, keyed by record id; a game with no art gets a gold star medal, and a test fails if a record game has none); the picture is decorative, drops away on short landscape phones, and its motion is `motion-safe:` only; never use `Sparkles`), with the game name and an unit-aware "Improved by N runs". Rules that are easy to break: only a score that BEAT an earlier one is announced (`isNewPersonalBest` and a `previousBest`; a first score in a mode is not a record); a result is identified by game + mode + `bestScoreMatchId` and shown once per visit, so the solo save and the server cannot double it; the popup lives only in `NewRecordHost` — `ScorecardsPage` no longer mounts it (`lastNewPB` stays, the result chip in `BhalyamResultModal` reads it); memory only, no device storage, so no inventory key or notice bump. Room games are scored on the server in `ProfileService.recordMatchFinished`, which tells a listener (`setNewRecordListener`, wired in `server/src/index.ts`) and `RoomManager.announceNewRecord` emits to THAT player's own socket only (found by `room.socketToPlayer`, seat id or account id, so guests are reached; `user:<id>` rooms are member-only and are not used). The client checks the payload (`lib/newRecord.ts` `parseNewRecord`) before trusting it.
- **My Records lists the games you played most recently first** (2026-10-30, `orderGamesByRecency` in `features/myrecords/records.ts`): the account's `lastPlayedAt` and this device's `RecentlyPlayedManager` are both read, whichever is newer wins, and the rest follow in catalogue order. `Room.tsx` calls `touchRecentlyPlayed(slug)` once a seated player's match is live, so a room joined by link counts. `RECENT_SLUG_TO_RECORD_ID` maps catalogue slugs that differ from record ids (snake -> nokiasnake, tetris -> brickblocks): add to it when a new game's slug and record id differ.
- **Game catalog** lives in `client/src/components/bhalyam/data.ts`. Adding a tile requires a `GameKind` entry **and** an entry there. Games marked `maintenance: true` show but route nowhere.
- **`PLAYABLE_SLUGS`** in `GameRoomSheet` is a runtime allow-list for game tiles that actually launch a room; `BhalyamGameSlug` is wider than `GameKind` to include maintenance-only entries.
- **`MAX_PLAYERS_BY_GAME`** in `client/src/pages/Room.tsx` mirrors `getGameLimits` on the server. Keep them in sync.
- **`BOT_NAMES_BY_GAME`** in `RoomManager.ts` is keyed by `GameKind`; add a name pool whenever a new game is added.
- **`friendlyGameName`** in `RoomCodeShare.tsx` is a `Record<GameKind, string>` and will fail to compile if a new game isn't added.
- **Pass & Play allow-list** (in `RoomManager.ts`): only `ludo`, `snl`, `wordbuilding`, `dotsboxes`. Adding a game to this list requires confirming it does **not** show hidden information that would leak across local seats on a shared device.
- **WebRTC voice** is opt-in per room. Mesh topology, STUN-only by default. A TURN server can be added by editing `ICE_SERVERS` in `client/src/lib/webrtc.ts`.
- **Room codes** are 6 characters generated by `server/src/rooms/codeGenerator.ts`. The code is the room's primary key and also the URL slug under `/room/:code`.
- **Sealed rooms** (`Room.sealed`, mirrored onto `RoomPublicState.sealed`). A room opened by a guest takes no new arrivals — `joinRoom` and `spectateRoom` both refuse with `SEALED_ROOM_ERROR`. Three things are deliberate and easy to break:
  1. The seal check sits **after** the seat-reclaim and idempotency branches, so a sealed room still lets its own host back in on refresh and still honours a seat token. Moving it earlier locks players out of their own game.
  2. Sealing is **one-way** (`sealRoom`, no `unsealRoom`), so a code that was ever refused stays refused.
  3. Host migration prefers a member, then any human, then whatever is left; if a guest inherits the room it is sealed on the way. See `guestSealedRoom.test.ts`, which pins all of this.
- **`hostKind` / `accountKind` default OPEN, not closed.** Only an explicit `"guest"` seals a room or marks a seat. This is the opposite of the usual fail-closed instinct and is justified in `createRoom`'s comment: the failure that matters is a caller which has not been taught the field silently losing the ability to play with anyone. **This applies only in `auth: off` mode, and never in production** (2026-11-30: a production process with verification off, i.e. a deploy that lost its Supabase variables, treats every caller as a `"guest"` and believes no claim; `resolveAccountKind` + `devAssertionsAllowed`). Once `server/src/lib/supabaseAuth.ts` is configured, `resolveAccountKind` runs first and inverts the default: an unverifiable claim of membership becomes `"guest"`. Both handlers in `sockets/index.ts` are `async` for exactly this reason, and `RoomManager` still receives a settled `AccountKind`, which is why its tests need no tokens.
- **Accounts are client-side; the server only checks tokens.** `client/src/lib/supabase/` holds the whole account layer. The server never opens a DB connection, never sees a password, and takes no Supabase dependency — `supabaseAuth.ts` verifies an HS256 JWT with `node:crypto`, or asks `/auth/v1/user` and caches the answer. Three modes (`jwt-secret`, `auth-api`, `off`) reported by `/health`. Do not add `@supabase/supabase-js` to `server/`.
- **The Supabase session key is pinned to `bhalyam.session`.** supabase-js would default to `sb-<projectRef>-auth-token`, whose name changes with the project — and the DPDP inventory (`dataInventory.ts`) has to declare every key by name. If you change `storageKey`, change the inventory in the same commit, and bump `NOTICE_VERSION`.
- **`createRoom`'s parameter list is positional and 24 long.** `avatar` is no longer last — `hostKind` follows it. `avatarSharing.test.ts` derives its padding from `createRoom.length` and now subtracts `PARAMS_AFTER_AVATAR`; bump that constant if anything else is appended, or the test will silently pass a filename into the wrong slot.
- **Every gameplay coin reward goes through `RewardGateway`** (`server/src/rewards/`), never straight to `adminAdjustWallet`. It writes a `reward_ledger` row with a reason code, vests it (24 h; 72 h if RESTRICTED; a signed-in member's daily streak and the faucet skip the hold while the account is NORMAL — a guest's daily streak still waits), then pays once through an idempotent wallet credit. Risk states (`NORMAL`/`WATCHLIST`/`RESTRICTED`/`UNDER_REVIEW`) are reversible and only an operator sets anything past WATCHLIST; a watch is never shown to the player (keep `risk_state` and `RISK_PRACTICE_ONLY` out of anything client-readable). Coin sends are capped per UTC day by trust tier through `TransferPolicy`, on both `transferCoins` and `fundCoinRequest`. No device, browser, IP or location signal is used or to be added without a privacy-notice decision. Operations: `docs/runbooks/reward-gateway.md`.
- **The free-coins faucet** (`shared/faucet.ts`, `server/src/rewards/HourlyFaucetService.ts`): a signed-in player claims 100 coins, then waits 4 hours *from that claim*. A claim is an ordinary `HOURLY_FAUCET` row in `reward_ledger` — no table of its own — and its source id names the previous claim (`after:<id>` / `first`), which is what makes two simultaneous claims pay once. Members only, at any trust tier, paid at once when NORMAL. A guest is refused (`NOT_MEMBER`); in `auth: off` mode no member exists, so it pays nobody — keep it that way. The server's clock decides (`serverNow` rides every answer). It is separate from the daily streak. On a phone the claim is a row in `WalletDrawer` plus a dot on the wallet chip, not a header chip: the 375px header has room for exactly five items.
- **The daily streak is a rolling 24-hour window since 2026-12-01 (it was a UTC calendar day).** A reward opens exactly 24 hours after the player's PREVIOUS CLAIM and a streak lapses 48 hours after it (`CLAIM_INTERVAL_MS` / `STREAK_LAPSE_MS` / `classifyClaim` in `server/src/streak/StreakEngine.ts`, which both the evaluator and the state builder read, so the card cannot disagree with a claim). The owner chose it because the old countdown ran to the next 00:00 UTC and showed anything from 0 to 24 hours ("Next reward in 21:48:07"). Four things are easy to break: (1) the coin payment key is `first` / `after:<previous claim time>`, NEVER a date, so racing requests collapse into one credit even across UTC midnight (the same shape as the faucet's); (2) `DailyStreakState.serverNow` lets the client count on the SERVER's clock (`clockOffsetFor` in `streakStore.ts`) because a phone's clock can be minutes out, and the store refreshes quietly when a countdown hits zero; (3) `nextResetAt` is the moment the state next changes (locked: opens; waiting: the streak lapses), `claimDeadlineAt` is only set while a reward is waiting AND a streak is running, and the UI shows no countdown for a claim with nothing to lose; (4) the new-member first-claim hold (`shared/newMember.ts`) deliberately stayed on the UTC midnight after registration. An older record with no `lastClaimedAt` is read as claimed at the start of its UTC date. The `isClaimableToday` / `todayUtcDate` names are older than the rule.
- **A new member's welcome is paid by a popup, not by the wallet being made, and the two recurring rewards wait for registration to age** (2026-10-12). The first-run order for a signed-in member is one dialog at a time: the privacy choice (`ConsentModal`), then the profile questions (`ProfileCompletionPrompt`: birthday + gender, then avatar), then the welcome (`WelcomeCelebration`: confetti, the member's own name, coins pouring in). `MemberOnboarding` (mounted by `AppLayout`) is the only place that order lives: each step waits for the one before — the privacy answer through `useConsentPending` / `consent.ts`'s `CONSENT_CHANGED_EVENT`, the profile step through its `onFinished`. **The 5,000 is held by the server until the popup's button is pressed**: `economy_configurations.member_welcome_on_claim` (migration `20261030000000`, default off until the migration's last statement turns it on; rollback in `supabase/rollbacks/`) makes `grant_starter_coins` create a MEMBER wallet empty and flag `welcome_pending`; `grant_member_welcome` pays `member_starter_coins` once (ledger key `member-welcome:<id>`); `member_welcome_pending` is the read the popup uses. Wallets that already exist have `welcome_pending = false` and are never offered the popup. The in-memory repository does the same behind `MEMBER_WELCOME_ON_CLAIM=true`. Routes: `GET/POST /api/economy/member/welcome` (members only). **Do not pay the welcome from anywhere else, and do not add a second source for the amount** — the popup shows what the server answers. **New-member waits** (`shared/newMember.ts`, one number — when the server first saw the member, `player_identities.created_at` via `server/src/auth/registration.ts`): the daily streak's first claim is 00:00 UTC the day AFTER registration (`StreakService.firstClaimHold`, state carries `firstClaimAt`, claim answers `NOT_YET`), and the free-coins faucet's first claim opens one hour after registration (`HourlyFaucetService.opensAt`; after that the usual 4-hour wait). Both fail open if the registration time cannot be read — they are pacing, not defence. Guests are never held. **Dropdowns in forms use `ThemedSelect`**, not the browser's `<select>` (a native list is OS-drawn and cannot be themed); the birthday calendar's month and year lists are `ThemedSelect` through react-day-picker's `components.Dropdown`. `SignUpPage` still has a native gender select.
- **Bot profiles** (`shared/bot-profile.ts`, set in `RoomManager.addBot` / `renameBot`): a bot carries `botProfile` (tagline, hometown, play style, simulated record) and a real `cosmetics` loadout, all derived from `(game, name, level)` and picked from FIXED lists — the host's typed bot name only selects from them, it is never echoed. `playStyle` is a real difficulty only where a bot SEAT carries one (bingo); everywhere else `styleIsReal` is false and the UI says "Persona". The record is simulated and labelled so; nothing reads it for ranking, rewards or matchmaking. Bots are never given an earned title (`title_early_bird`). Shown on the lobby seat card, the participant row, the in-game `PlayerList` (style chip plus a separate profile button — the row's own tap is a reaction), a tap-to-open `BotProfileCard`, and on results through `BotResultNote` in the shared `BhalyamResultModal` and the Rummy, UNO, Ludo and Dots & Boxes scorecards. Not yet on the Bingo, RPS or Hand Cricket results (Hand Cricket's are franchise-themed in four broadcast skins), nor in the bespoke in-game rosters some boards draw themselves.
- **A guest's prize is paid into their wallet. There are no vouchers.** Settlement (`settle_match_economy`, `EconomyService.settleMatchEconomy`, `InMemoryEconomyRepository`) credits a guest winner exactly as it credits a member: a `MATCH_PRIZE_CREDIT` ledger row, `payout_status PAID_WALLET`, `total_guest_escrow` always 0. The voucher table, the issue/redeem functions, the `/api/economy/vouchers/*` routes, `VOUCHER_HMAC_SECRET`, the `economy:voucherIssued` socket event and every voucher screen are gone (migrations `20261023000000` and `20261024000000`; the first is the behaviour change, the second the cleanup). Do not bring a bearer-code or "claim after sign-up" step back: a guest's coins are simply in their wallet, and a guest who signs up brings their wallet to the account through `GuestCarryOverService` (`claim_guest_wallet`, migration `20261025000000`): one guest per account and one account per guest, a confirmed email required, paid as a gateway-held `GUEST_CARRYOVER` reward, **The rule (the owner's explicit choice, 2026-10-11): a signed-up guest ends with `max(5,000, guest balance + 2,000)`** — a guest with 3,800 becomes 5,800, one with 100 becomes the ordinary 5,000. The claim empties the guest wallet and `carryOverPayment()` in `shared/carryover.ts` grants only the top-up above the 5,000 a member already gets (one `GUEST_CARRYOVER` reward, no separate bonus, no trust-tier gate, no cap). The farming bound is therefore NOT the carry-over any more: it is that a new guest holds only 100 coins until they have played (next paragraph), and that guests are limited per network. **A new guest wallet is made with only the first-game amount** (`economy_configurations.guest_first_game_coins` = 100, nullable: NULL restores the old behaviour; migration `20261028000000`); the rest of the welcome (`guest_starter_coins`, 2,000) is added once, after the guest has spent coins on a match, by `grant_guest_welcome` / `POST /api/economy/guest/welcome` (`GuestWelcomeCard` on the finished table: "Stay as a guest" or sign in). Consequence worth knowing: a guest table can stake at most 100 per seat until the welcome is taken. A guest nobody touched for 8 days (`IDLE_GUEST_DAYS`) is deleted outright if wallet-less, or **erased** (profile, progress, friends and every other cascading row removed, catalogue-driven; only the identity row, wallet and anonymous ledger remain) if it has a wallet. New guests per network are capped at 5 per 7 days (`server/src/auth/guestNetworkLimiter.ts`, salted HMAC of the IP held in memory only, fail-open; REQUIRES `TRUST_PROXY_HOPS` in production or it stays off) — friction, not a guarantee, because shared networks and VPNs exist. Production also refuses to boot with a `SESSION_SECRET` under 32 characters or still the `.env.example` sample text (`signingKeyWeakness`), because that one secret signs every guest and seat token. See `docs/runbooks/reward-gateway.md`. `lib/retiredStorage.ts` clears the old `bhalyam.pending_voucher*` browser keys on start; add a key there whenever a feature that stored one is deleted. The guest welcome grant is 2,000 coins (`economy_configurations.guest_starter_coins`, migration `20261027000000`; wallets made earlier keep the 3,000 they were given), a member's 5,000. The World Bank still reads `guest_escrow_liability` and `total_voucher_redeemed` and the `VOUCHER_REDEMPTION` / `ESCROWED_VOUCHER` values still exist, only so old rows keep reading the same — nothing writes them any more.
- **A guest is created just in time, never on arrival.** A visitor who only looks around has no identity: no guest id, no database row, no welcome coins. `peekPlayerCredential()` (client `lib/playerIdentity.ts`) reports who someone already is and never creates anyone; `getPlayerCredential()` creates a guest and is for deliberate actions only. `apiFetch` never creates one for a read, and creates one for a write from someone with no identity yet. A first-time visitor's wallet is `status: "none"` (no request, not an error, not a zero). Server side the write that creates the row is capped per minute (`guestProvisioningGate.ts`, `GUEST_PROVISION_PER_MINUTE`; no IP or device signal is used) and idle guests with no wallet are purged daily (`purge_idle_guests`, migration `20261026000000`, `IDLE_GUEST_DAYS`). The wallet ledger is immutable, so a guest with a wallet is never purged. Do not call `getPlayerCredential()` from a page load, a read, or a passive hook. See `docs/runbooks/reward-gateway.md`.
- **A guest has no name of their own, and their identity expires after 7 idle days.** `shared/guestIdentity.ts` is the single source: `GUEST_IDLE_EXPIRY_DAYS` (the guest token lifetime in `server/src/auth/guestToken.ts`, the idle-purge default, and the number the invite popup quotes) and `guestDisplayName(id)` ("Guest 12345678", derived from the guest id — never stored). The expiry **slides**: `playerIdentity.ts` trades a still-valid token for a fresh one (`POST /api/auth/guest/renew`, same id) once half the window is gone, on deliberate actions only; an expired token is final — there is no grace window, the next visit is a new guest, and the old wallet stays in the ledger unreachable from that browser. A guest's **room name** lives on the seat (`SeatCredential.name` in `mpg.seats`), is what `Room.tsx` joins under, survives a refresh, and is dropped by `forgetSeat` on Leave; `useGuestNameHygiene` clears the device-wide `playerName` for a guest when they leave `/room/*` or on startup. `capabilitiesFor(kind).editProfileName` is false for guests, and `PUT /api/profile/:id` ignores a guest's `displayName`. A first-time visitor on a room link sees `GuestInviteNotice` first — the guest is created when they tap Continue, never on arrival — and before even that, `Room.tsx` asks the server `room:probe` (`RoomManager.probeRoom`: `open | not_found | sealed | full | started`, in `joinRoom`'s own order, read-only, no identity needed) so a dead link shows `TableUnavailable` and creates nothing; the probe fails open after 4 s because the join stays authoritative. Display fallbacks for a nameless guest use `peekGuestDisplayName()`. **Names are vetted on the server** (`shared/playerName.ts`, applied in `RoomManager.createRoom`/`joinRoom`): NFKC-normalised, control/zero-width/bidi characters and `<>` removed, whitespace collapsed, capped at 20 code points. A GUEST is additionally refused (`NAME_TAKEN_ERROR` / `NAME_NOT_ALLOWED_ERROR`, which `isNameRefusal` recognises so the client returns them to the name step with the reason) a name already worn at the table (case- and look-alike-insensitive, bots included), a reserved authority word (`admin`, `system`, `host`, …), or any "Guest <digits>" that is not their own `guestDisplayName` — an account's name is cleaned but never refused. A guest's renewal also touches their `player_identities.last_seen_at` (`touchGuestIdentity`), because provisioning writes it once per process and the idle purge (default `GUEST_IDLE_EXPIRY_DAYS + 1` days) would otherwise judge an active wallet-less guest idle.
- **Journey and referrals**: the latest completed game's action is **Play again**, never a claim of a playable save. XP and achievement progress are separate, and every achievement condition must be shown. A referral is deliberately accepted before signup; a new verified account must finish a server-recorded match with another human within 720 hours. Three qualifying accounts grant the Nostalgia Pack atomically through durable `referral_sync`, never XP. Earned items cannot be bought. `bhalyam.referral.intent` and signup metadata carry the signed acceptance across confirmation; processed intents are cleared. **Referrals pay coins since 2026-10-28 (privacy notice version 7 declares it):** every verified member has a random share code `BHALYAM-XXXXX` (`shared/referrals.ts`; five characters from a vowel-free alphabet, **no name, birthday or id in it — keep it that way, it is what keeps the code clear of the DPDP minimisation rule**), shown on `/referrals` (capability `viewReferrals`). A new member adds a code at sign-up (step 3), in the first-run `ReferralCodePrompt`, or by following `/invite/BHALYAM-XXXXX`; the old UUID links still work. The code is held in `bhalyam.referral.code` and in sign-up metadata `referral_code` until applied. When the invitee finishes a match with another non-bot human, `ReferralBonusService` (sweeper, server) pays **2,000 coins to each side through `RewardGateway`** (reward type `REFERRAL`, source `referral:<invitee>:inviter|invitee`, 24 h hold, capped at 10 rewarded friends per rolling 30 days under the inviter's row lock; nothing accepted before migration `20261111000000` is paid). Each side sees the other's display name and whether they have played, never email, birthday or match detail; `describeBonus` never hints at a risk review. Do not pay a referral anywhere but the sweeper, and do not add a second source for the amounts (`referral_campaign`). **Live notices** (`ReferralNotifier` -> socket `referral:update` to `user:<id>` -> `useReferralLive` toast, wallet reload, Referrals page re-read) carry only the other person's display name and coins and are best effort; keep them that way. **The listener is mounted at the app root by `features/referrals/ReferralLiveHost`, not in `AppLayout`**, because `Room` and the party screen do not draw `AppLayout` during a live match; at `/room`, `/watch` and `/tv` the toast carries no "See invitations" link (it would walk the player out of their match). A notice only reaches someone who is online: an offline inviter sees the same facts on `/referrals` and in the wallet when they next open, and nothing is stored for them. `/referrals` offers **Play Together** for a friend who has not played (`features/referrals/playTogether.ts`, the `state.newRoom` hand-off plus the in-memory `lib/inviteFriend.ts`); **its game list is READ from the catalogue, never hand-listed**: every `BHALYAM_GAMES` entry that is not locked, opens a room (`gameLaunch`) and whose `GAME_LIMITS` allow exactly two players, so a new multiplayer game appears by itself and a solo, browser-only or maintenance game never does; the app cannot message the friend itself, it only names them in the share message. **Operators** use `/admin/referrals` (`pages/admin/referrals/`, server `ReferralAdminController`/`ReferralAdminService`, migration `20261113000000`): the funnel, the coins waiting, the pending bonuses and two levers only — bounded campaign settings (`REFERRAL_ADMIN_LIMITS` in `shared/referrals.ts`, a written note required) and withdrawing a bonus still in its hold (a reason required, refused once it is being paid). Every change goes to the append-only `referral_admin_events` log with the actor taken from the verified credential; the page adds no rule of its own. **Invitation promos** (compact `features/referrals/InvitePromo.tsx`, placements `games`, `shop`, `wallet`, `finished` = `FinishedTableCard`; the home page draws the large `InviteShowcase.tsx` — a dark espresso-and-gold panel with the `/gangoffriends.*` photograph, a tilted "Admit two" pass (`InviteTicket.tsx`) holding the code, count-up reward chips and drifting coins that run only under `motion-safe:`; its wide two-column layout starts at `xl`, not `lg`, because the app sidebar leaves only ~680px at 1024; both surfaces obey `useInvitePromoView`): one shared read of the member's own overview (`store/invitePromoStore.ts`, memory only), copy/share through `useInviteActions` (also used by `InviteCodeCard` — do not write a second share path). A member sees their code and their own campaign's amounts; a guest sees a "create an account" pitch with NO coin number and no request (a guest has no campaign to read, and the amount is operator-editable). It renders nothing while loading, on error, or when both bonuses are 0, and "Hide" lasts for the visit only: **nothing is stored on the device, so adding a promo needs no inventory key or notice bump — keep it that way** (a remembered dismissal would need both). Tests that render the shop, wallet or finished card without a router mock `InvitePromo`. School Slate is a personal look drawn in six games (Rummy, Ludo, Goli Jump, Bingo, Star Game, Sudoku; one equipped slot per game, `SCHOOL_SLATE_SCOPES` in `shared/cosmetics.ts`, shared palette `client/src/lib/schoolSlateMaterial.ts`, state `useSchoolSlate`); in Rummy and Ludo it applies to the classic world only and a non-classic host world wins. **`/referrals` is "Crew Quest"** (`features/referrals/crew/`, composed by `pages/ReferralsPage.tsx`): a page that follows the app's light/dark theme (every colour is a light class paired with a `dark:` one; the wrapper sets the matching `--auth-*` set from `useTheme()` for the older pieces `ReferralChip` and `ReferredBySection`; the hero is a dark banner in both; do NOT force `data-theme` on the wrapper, and do not use the `.auth-shell` class, whose dark rule recolours headings with `!important`); the wrapper must stay `shrink-0` or its content spills out of the app shell's flex column and the panels blend over the cream page. Stage and badge rules are in `crew/crewProgress.ts`; a held bonus always says its day, time and countdown (`formatArrivalMoment`), never a bare date. See [the referral runbook](docs/runbooks/referrals.md) for deployment, retention and staging checks. Cross-device playable saves remain a separate milestone.
- **Bot pacing**: bots speak through `pendingActors()` + `applyAutoMove()`. If an engine omits these, it cannot host bots.
- **The Rummy coach is an advisor, not a bot wrapper** (2026-10-24, `server/src/games/rummy/advisor/` + `coach.ts`). `RummyEngine.getHint` builds an `AdvisorTable` from the asker's own hand and the PUBLIC table only (`publicLog`: open pickups with their card, closed draws without, discards, reshuffles) — the type has no field for the closed deck's order or anyone else's hand, so the coach cannot cheat even by mistake; keep it that way. It counts unseen cards (108 − hand − open pile − cut card − cards opponents were seen to take), measures `cardsNeeded` with an exact DP, lists the draw "outs" with their odds, weighs open vs closed, ranks every discard (cards from showing, chance a draw helps, points exposed, whether it feeds an opponent), detects shows with its own exact solver + `validateDeclare` (the engine's `findDeclaration` is a heuristic and can miss real wins), and has first-turn **drop** advice that is OFF by default (`dropUntilTurn: -1`): self-play showed every threshold that fired lost points against the bots, so do not turn it on without a new measurement. `CoachHint` carries a machine-readable `action` and an optional `analysis` (rendered under "Why this move" in `CoachHintButton`). `requestHint` is still ungated in staked rooms — a product decision, not a bug. Constants live in `advisor/tuning.ts`; the drop line was set from `advisor/__tests__/dropCalibration.test.ts` (`RUMMY_CALIBRATE=1`) and strength is measured by `coachTournament.test.ts` (the coach plays whole seeded deals via `engine.getHint` against the bot, seat-rotated, scored zero-sum; `RUMMY_TOURNAMENT_DEALS` / `RUMMY_TOURNAMENT_SEATS` / `RUMMY_TUNING='{"dropUntilTurn":-1}'`). Do not judge a drop rule by "points paid" — a winner collects, so it must be judged zero-sum. `client/src/games/rummy/hintEngine.ts` is dead production code (only its test imports it).
- **Gang was called Mandali until 2026-11-27, and the DATABASE still calls it that.** Users found "Mandali" hard to understand, so every name a person or a developer sees is now Gang: UI text, files and folders (`components/gang`, `pages/gang`, `server/src/gang`, `shared/gang`), identifiers (`GangService`, `gangId`), socket events (`gang:*`), HTTP (`/api/gang`) and the address `/gang` (`/mandali` and `/mandali/:handle` redirect, keeping the query, so shared invite links still work). What was NOT renamed, because production was already running on it and a deployed schema cannot be changed from code: every table, function, parameter and column in `supabase/` (`public.mandalis`, `mandali_memberships`, `send_mandali_message`, `p_mandali_id`, `mandali_id`, …), the JSON key `mandaliId` that `get_mandali_digests` and `resolve_invitation` build, the values the database writes or raises (`'MANDALI'` in the reward-source CHECK constraints, `MANDALI_NOT_FOUND`, `MANDALI_CREATED`, ledger source kind `'mandali'`, the admin section id `'mandali'`), and every migration file name. **Never "tidy" those spellings in code.** They are handled at one boundary: `GangRepository` (`GANGS_TABLE = "mandalis"`; `mandaliId` -> `gangId` for digests and invite lookups) and `InMemoryEconomyRepository` (`sourceKind: "mandali"`), and `server/src/gang/__tests__/gangDatabaseBoundary.test.ts` pins them. The in-memory repository and local development never reach this path, so a slip shows up only in production. Renaming the schema is its own project: a NEW migration that recreates every function with new parameter names, applied to production before the server is deployed (see `docs/runbooks/persistence.md`). The `scripts/gang/verifyGangRpcs.mjs` check (`npm run verify:gang`) applies the real migration chain to an embedded Postgres; at the time of the rename it already failed on an unrelated `account_emails` migration, before and after. The older, unrelated "gang" words stay as they were: `lastGangs` (Rummy's "last played with" memory, a DPDP-declared key), the earned `title_gang_leader`, and the profile notification type `"reunion"` (formerly a second `"gang"` type, renamed so it could not merge with this feature's). **`NOTICE_VERSION` was deliberately NOT bumped for the rename (decided 2026-11-27):** the Privacy Policy, the Terms and the data inventory changed only by replacing the word Mandali with Gang (and the declared layout key `bhalyam.mandali.layout` with `bhalyam.gang.layout`, a purely local panel-fold preference); no data collected, purpose, recipient, retention or right changed, and a bump would send every user back through the consent screen for a rename. Bump it when a notice change is material, never for a name. The Social Hub removal needed no notice change either: none of those pages ever mentioned friends, parties or the Hub. This is an engineering judgement, not legal advice; the owner can still bump it by changing one number in `client/src/lib/privacy/consent.ts`.
- **The Social Hub was removed on 2026-11-27, and part of its data layer was left in place on purpose.** Gone: the `/social` page (now a redirect to `/gang`), `client/src/features/social/`, `/api/social` and `/api/parties` with `FriendsService`, `FriendRequestsService`, `PresenceService` and `PartyService`, `shared/social/`, `shared/party/`, the `viewSocial` capability, its nav item, footer link, SEO entry and the guest "locked" variant. A Gang is now where people who already know each other gather. The database side is migration `20261114000000_drop_social_hub_tables.sql` (rollback in `supabase/rollbacks/`, proved on embedded Postgres by `dropSocialHubTablesSql.test.ts`). **It is written but NOT yet applied to production: deploy the server build first, then apply it** (the old server still read `parties` and `friend_requests` at boot). It drops `friend_requests`, `parties`, `party_members` and `party_invitations` — destroying their rows — and REPLACES `prune_expired_records()`, because that retention job's old body deleted from those tables and, once they were gone, would have failed and rolled back every other retention delete (shown by running it). The matching repository, sync and admin code (`saveParty`, `listFriendRequests`, the admin Friend Requests section, ...) was removed with it. KEPT on purpose: the `friends` table with `addFriend` / `removeFriend` / `listFriends`, because the leaderboard's own friend list (`RecentPlayersService`, `/api/ranking/friends`, `RecentPlayersHub`) still uses them and `hydrateProgression` refills it from the saved rows; the admin Friends section; and the now-unreachable `friend_requests` branch inside the applied `admin_player_records` function (an applied function is not edited to remove a dead branch). The TV Party Mode screens (`pages/party/`, `/tv/:code`) are a different feature and are untouched. The Hub's own reports (`SOCIAL-HUB-REDESIGN-*.md`) were deleted; the `DESIGN-*.md` audits in the repo root list `/social` among many pages and stay as history. Do not restore the Hub on the strength of them. `InMemoryProgressionRepository.ts` contains literal NUL bytes (key separators), so the Edit tool refuses it: change it with a byte-safe script.
- **Tournaments were removed on 2026-11-27, and Seasons were left standing but unfed.** The feature was built but never live: a client page that showed Coming Soon (plus a client-only simulator for super admins), an in-memory single-elimination service whose brackets were never linked to real game rooms, and one persisted table. Gone: `/tournaments` (now a redirect to `/`), `/api/tournaments`, `server/src/tournaments/`, `shared/tournaments/`, `client/src/features/tournaments/`, `TournamentsPage`, the `viewTournaments` capability, the nav item and the keyed nav section, the footer link, SEO/sitemap/robots/`render.yaml` entries, the `FIRST_TOURNAMENT_VIEWED` journey milestone (the starter quests are now three, 125 XP) and four achievements (`first_tournament`, `tournament_champion`, `triple_crown`, `ten_tournament_wins`), `TournamentCTAButton`, the `tournament` Button variant, `TournamentSkeleton`, `TournamentIcons`, `MUSIC_TOURNAMENT` and the three `tournament.wav` files, and the `tournament_records` persistence methods on `ProgressionRepository`. The Terms section is now "Rankings" (a legal-text change; `NOTICE_VERSION` not bumped, nothing collected or retained changed). **Seasons are kept dormant on purpose**: their four routes moved unchanged to `server/src/seasons/SeasonController.ts` (`seasonRouter`, still mounted at `/api/seasons`), but the only caller of `seasonService.recordSeasonMatch` was tournament completion, so nothing feeds a season any more. Decide separately whether to feed it from real matches or remove it; do not assume it is live. Kept because they are deployed schema or unrelated uses of the word: `season_stats.tournament_wins` / `tournamentWins`, the `'TOURNAMENT'` value in the reward-source CHECK constraints, the `tournament_ready` ("High Roller") and `season_champion` achievements, Hand Cricket's disabled "Tournament" tile, Word Building's "tournament" dictionary mode, and bot self-play tests named after tournaments. **Database:** `supabase/migrations/20261115000000_drop_tournament_records.sql` (rollback in `supabase/rollbacks/`, proved on embedded Postgres by `dropTournamentRecordsSql.test.ts`) is written but NOT applied to production: deploy the server build first, then apply it; it destroys the table's rows (only demo-cup data ever existed). Dated reports under `docs/remediation/` still describe the old routes as history; do not restore the feature on the strength of them.
- **The home "Your Journey Continues" section is three cards built on one `JourneyCard` (2026-11-27).** Play (mint), Level progress (blue) and Social quest (lavender) share one anatomy in `pages/home/JourneyCard.tsx`: eyebrow, title, a two-line description, a same-sized visual zone, a compact details zone, and one filled call to action pinned to the bottom with `mt-auto` (no fixed margins). The filled blue and purple buttons use the `--journey-level-action` / `--journey-social-action` tokens next to the existing green one; `journeyPalette.test.ts` requires white text on every one of them at AA in both themes, and bans raw hex or palette-numbered colours in the dashboard, card and Social card sources. **Three columns start at `xl`, not `lg`**: at 1024px the app sidebar leaves the main area about 680px, so three cards are 196px wide and their labels wrap. From `md` it is two columns with the Social card spanning both; below that, one column. The header and details zones only get their minimum heights from `xl`, where the cards sit side by side; keep descriptions to two lines or the visual zones stop lining up. The Social card is a summary only (friend slots, three pack icons, the code with a copy button, one action). What it used to carry lives elsewhere, not deleted: the qualifying rules, the pending count, WhatsApp / copy-link / "See who joined" / refresh are in `InviteSheet` (a `SheetShell` drawer opened by "Invite friends", **portalled to `document.body`** because the section is `isolate`d and an inline drawer would paint under the footer), and wearing the Nostalgia Pack, including the **Admin Pass** equip button and its "not earned ownership" wording, moved to the `/referrals` page (`EquipPackPanel` + `usePackEquip`, under the vault). The home card only shows a quiet link to it for an Admin Pass holder or a member whose pack is unlocked, never a second button. Friend slots are neutral person icons with a check once qualified (the home progress has no friend avatars; do not invent any). **After editing `tailwind.config.js`, restart the client dev server**: it kept serving the old stylesheet and the new filled buttons rendered as pale outlines, which no unit test or geometry check could see; the browser harness now reads each button's painted colours.
- **An audience can watch a friend's live match and cheer, and nothing else.** `RoomManager.getWatchableRoomsByPlayer()` gives a room code only for a match under way in an UNSEALED room; `GangService` turns it into `GangMember.watchCode` (live, never stored, only to co-members). The Gang `WhosAroundStrip` offers **Watch** for it (and **Join** only for OPEN shared rooms, never for someone mid-match) and opens `/watch/:code`, which is `PartyScreen` in `mode="audience"` plus `AudienceBar`. A spectator socket may send only `QUICK_REACTIONS`, never aimed at a player, 3 per 4 s, shown as `fromAudience`; seats, moves and chat stay closed to it by construction, and seated players get a room-chat notice when a viewer arrives during a live match. Watching needs a member account (`capabilitiesFor(kind).spectate`). Known gap: spectators still receive the table's chat events (they share the socket room); the audience UI shows none of it.
- **Hand Cricket rosters** live in `shared/hc-rosters.ts` — both sides import the same data.
- **Table worlds (Ludo and Rummy)** — the look of a whole table, chosen by the HOST, in the lobby or at any time during the match, and seen by everyone at it (a finished table is left as it was). A world is a place (scene, board/felt material, props, capture effect, sound), never a recolour, and is purely visual: no engine reads it, it never changes a seat's colour, and it must not flip the app between light and dark for the players. The list is CLOSED in `shared/worlds.ts` (`classic` default, `neon`, `toy`, `zen`, `reef`, `palace`); the server accepts only a name on it, only from the host, in the lobby or while the match is live (`room:setWorld`, `RoomManager.setWorld`, `RoomPublicState.world`, optional on the wire). Do NOT add it to `createRoom`'s positional list. Worlds are EARNED by winning (1/3/7/15/30 matches, per game, against two or more real people, once per room), counted on the device in `bhalyam.worlds.wins`; accounts with `capabilities.unlockAllFeatures` see every world open, shown and never saved. Each world's art loads lazily so the classic table's bundle does not grow. See `docs/adr/009-table-worlds.md`. Plumbing, the lobby picker and win counting are built. Ludo and Rummy both draw all six worlds, and each world also has its own burst material (`animations/particles/worldBursts.ts`: sparks, confetti, dust, rising bubbles, marigold petals; a Ludo cut and token home, a Rummy winner) and its own sound voice (`lib/worlds/worldVoice.ts`, Goli Jump (formerly Brain Vita)'s voices applied to the cues in `ludo/sound.ts` and `rummy/sound.ts`; the classic table keeps the cues and bursts it always had, and the board entries put the classic voice back on leaving). Ludo (Ludo's old per-player colour themes and the document dark/light sync are gone; a world is `.theme-<id>` CSS variables on the shell plus `LudoWorldScene`, with the tile paint in `LudoWorldDefs`); Rummy: the desktop table is token-driven, so a world is a block of `--rm-*` tokens on `.rm-room` in `games/rummy/rummy-worlds.css`, while the phone table (a hard-coded wooden gradient and gold frame, not tokenised) reads two variables, `--rm-m-table` and `--rm-m-frame`, with the old wooden values as the fallback; a world never touches suit colours, court-card art or card backs, and `RummyWorldScene` draws the room behind. The picker offers only the worlds a game can draw (`client/src/lib/worlds/worldArt.ts`). In the lobby the host uses the `LobbyWorld` card; during the match `TableWorldControl` (Ludo's palette immediately before Chat in the mobile bottom bar and desktop room-action strip, Rummy's desktop header chip and mobile/landscape palette icon immediately before fullscreen) opens the same picker and offers the worlds that host has unlocked (all of them for `unlockAllFeatures` accounts). Ludo's mobile palette is labelled Theme, and its display-settings menu has no duplicate world entry. The Rummy mobile menu has no duplicate world row; without fullscreen support, the palette sits before Menu. The picker closes only once the server confirms a change. Both share `useWorldChoice`.
- **README claims that the server "boots on Render with Node 24"**; the Word Building dictionary integration uses `createRequire` to import JSON in Node ESM specifically to dodge that environment's import-attribute requirement. Don't switch back to a bare `import "...json"` without retesting that target.
- **Memory Match no longer exists.** It was once a server-only engine with no client board. Engine, types, registry entry and RoomManager wiring have all been removed — `GameKind` has ten members and none of them is `memorymatch`. Older docs in this repo still mention it; they are stale. Do not "finish" it on the strength of a stale reference.
- **Carrom no longer exists** (removed 2026-10-15 at the owner's request). The engine, physics, bot strategy, both board layouts, the shared types, the catalog/SEO/academy/leaderboard entries, the tile art and every test for it are deleted, and `GameKind` has no `carrom`. Four things are deliberate:
  1. `shared/retiredGames.ts` names games that saved data can still mention. `RoomManager.hydrateSnapshots` closes a saved *lobby* of one instead of restoring a ghost table (a saved *mid-match* one already goes through `abandonUnresumableMatch`, which refunds the pot), `FavouritesManager` and `RecentlyPlayedManager` drop it from saved lists, and `GET /api/profile/:id/stats` filters it out of `perGame` and `favoriteGame` (lifetime totals are untouched). Add a game there whenever one is deleted.
  2. `RoomManager.createRoom`'s Carrom slot is now `_retiredCarromOptions` and `sockets/index.ts` passes `undefined` there. The parameter list is positional, so deleting the slot would shift every later argument across ~55 test files while still compiling.
  3. `bhalyam.academy.carrom.v2` is in `lib/retiredStorage.ts`, so browsers that held the lesson's progress get it cleared.
  4. `turnPhaseChanged` (the real-time-engine hook in `GameEngine` / `RoomManager.startSimulation`) was built for Carrom and now has no producer. It is kept as part of the real-time engine contract (ADR 007), not as Carrom code.
  Older docs (`ROADMAP.md`, ADR 007, `HANDOFF.md`, the dated reports) still mention Carrom as history. Do not restore or "finish" it on the strength of them.
- **The single-player Cricket app has been removed.** `client/src/games/cricket/` (66 files) and its `/cricket/*` route are gone. It was a local-only interface with no Socket.IO involvement, reachable only by typing the URL — no lobby tile ever linked to it. Hand Cricket (`handcricket`) is a different, fully multiplayer game and is unaffected.

---

## 19. Task Completion Protocol (mandatory)

Whenever a task is **completed**, close it out with these two things, in this
order, at the end of the final message:

### 1. Verification checklist (specific to *that* task)

A short checklist of the checks you **actually ran** to prove the change works,
each with its result. Tailor it to the task — list only what's relevant, and
NEVER claim a check you didn't run.

- `[x] cd client && npm run typecheck` → clean *(any client change)*
- `[x] cd client && npm run build` → clean, N modules *(UI changes)*
- `[x] cd server && npm run typecheck && npm test` → N/N passing *(server changes)*
- `[x]` Browser-exercised the feature on the dev server *(UI changes)* — and for a
  new game or layout, at **375 / 768 / 1024 / 1440 px**, both shells, **0 console errors**
- `[x]` The exact behaviour the task changed, stated as what was *observed*
  (e.g. "drew a card → Draw disabled, turn still live, no lock")

Mark anything not verified as `[ ]` and say why. Type-checks alone are NOT proof a
UI works (see Section 17 step 5).

### 2. One-line commit message

A single Conventional-Commits line the user can copy verbatim:
`type(scope): summary` — imperative mood, ≤ ~72 chars, no body, one concern per
commit (Section 16 rule 11). If the work spanned clearly separate concerns, give
one line per concern.

Examples:
- `feat(uno): real card faces — solid colours, oval, corner indices`
- `fix(uno): gate double-submit on server echo, not a sync no-op`
- `feat(tutorials): shared GameTutorial + per-game how-to decks`
- `feat(chat): add InlineRoomRail to Word Building & Dots & Boxes`

---

## What this file does not know

- **Linting / formatting rules** — none are configured. Imitate the surrounding code.
- **Production environment variables** beyond those in `server/.env.example` (`PORT`, `CLIENT_ORIGIN`, `SESSION_SECRET`, `SUPABASE_JWT_SECRET` / `SUPABASE_URL` + `SUPABASE_ANON_KEY`, `TURN_*`, `KEEPALIVE_URL`) and `client/.env.example` (`VITE_SERVER_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). If others exist on Render/Vercel, they are not declared here.
- **CI configuration** — there is no `.github/workflows` directory inside `MultiplayerGames/` and no other CI manifest. The README mentions CI as a Phase B goal.
- **Match history / durable game results** — not built. `supabase/migrations/` has accounts only; the reasons that is where it stops are in `docs/runbooks/supabase.md`.
- **Analytics / telemetry** — not present.
- **i18n** — not present. Strings are inline English (with a few Telugu-coded names in bot pools and roster data).

When any of those become relevant, update *this* file at the same time you add the capability.
