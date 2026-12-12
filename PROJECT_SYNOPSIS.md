# IPL Live Auction Simulator — Project Synopsis

> **Purpose of this document:** A concise technical & product overview of the **IPL Live Auction Simulator**, written to gather feedback and architecture tips on integrating **LLM-powered AI players** into real-time multiplayer auctions.

---

## 1. High-Level Overview

A real-time web application where cricket fans (and AI agents) simulate IPL player auctions—solo against AI bots or in **10-player multiplayer rooms**—culminating in automated squad grading, custom Playing XII editing, and a full 90-match + Playoff season simulation.

- **Deployment:** Frontend on **Vercel** (`Next.js 15`), backend on **Render free tier** (`Node.js` + `Express` + `Socket.IO`, single instance).
- **Local Dev:** Backend on `http://localhost:4000`, frontend on `http://localhost:3000`.
- **Primary Goal:** High-energy, authentic, zero-signup auction gameplay ahead of the **IPL 2027 Mini Auction (Dec 16, 2026)**.

### Tech Stack
| Layer | Technology |
| :--- | :--- |
| **Frontend (`web/`)** | Next.js 15, React 19, TypeScript, Tailwind CSS v4, `socket.io-client`, `lucide-react`, HTML5 Canvas (PNG export), `@vercel/analytics` |
| **Backend (`server/`)** | Node.js, Express, Socket.IO, TypeScript (`tsx` for tests), zero-dependency `fetch` for LLM calls |
| **Shared (`shared/`)** | TypeScript types, IPL rules/bid slabs, franchise constants, `players.json` (332 players) |
| **Testing** | Node test runner via `tsx --test` (**27 unit & multi-client multiplayer E2E tests**) |

---

## 2. Core Features & End-to-End Flow

### A. Room Setup & Formats
- **Modes:** `SINGLE_PLAYER` (vs 9 AI bots) or `MULTIPLAYER` (up to 10 human/AI-agent participants; empty slots auto-fill with AI).
- **3 Auction Formats:**
  1. **`FRESH`:** ₹120 Cr purse, 0 retained players, open pool.
  2. **`OFFICIAL_2027`:** Official IPL 2027 retained squads and remaining purses (0 RTM cards, mini-auction).
  3. **`MEGA_AUCTION`:** ₹120 Cr purse, up to 6 retentions (max 5 capped, max 2 uncapped) + active Right-to-Match (RTM) cards for unused retention slots.
- **Room Controls:** Configurable `totalPurseLakhs`, `minSquadSize` (18), `maxSquadSize` (25), `maxOverseas` (8), `bidTimerSeconds` (10s default, or **5s Speed Mock** preset), `aiDifficulty` (`CASUAL` / `COMPETITIVE` / `SHARK`).

### B. Retention Phase (`RETENTION`)
- Players/agents lock in retained players from their franchise's pre-auction squad (`previousTeamId`).
- Enforces capped/uncapped retention cost slabs and overseas caps.
- Returning free-agent stars not on a current squad (e.g., Ben Stokes, Michael Bracewell, Steve Smith, Shakib Al Hasan) have `previousTeamId: null` and enter the open auction pool.

### C. Live Auction Engine (`server/AuctionEngine.ts`)
- **Player Pool (`shared/data/players.json`):** **332 players** (`202` capped, `130` uncapped) across sets (`M1`, `M2`, `BA1/2`, `AL1/2`, `WK1/2`, `FA1/2`, `SP1/2`, `U*`). Includes batting/bowling/fielding/overall ratings, IPL/List A/FC stats, base prices, and playing roles (`OPENER`, `TOP_ORDER`, `MIDDLE_ORDER`, `FINISHER`, `SPIN_AR`, `PACE_AR`, `SPIN_BOWL`, `PACE_BOWL`).
- **Authentic IPL Bid Increments (`shared/rules.ts`):**
  - `< ₹1 Cr`: `+₹5 L`
  - `₹1–2 Cr`: `+₹10 L`
  - `₹2–5 Cr`: `+₹20 L`
  - `>= ₹5 Cr`: `+₹25 L`
- **Purse Reserve Guard:** Automatically reserves `₹30 L` per remaining slot needed to hit `minSquadSize`.
- **3-Step Official RTM Flow:** `RTM_DECISION` (previous team matches/passes) → `RTM_COUNTER` (winning bidder raises once or holds) → `RTM_DECISION` (previous team matches raised offer or passes).
- **Live Controls:** Pause/Resume (preserves remaining ms), Accelerated Round (re-queues unsold players), Skip Lot / Skip Multiple (single-player only), End Early, Simulate Remaining Auction (all simulated prices step cleanly through valid IPL bid slabs).
- **Room Lifecycle Hardening (`RoomManager.ts`):** Periodic cleanup evicts abandoned rooms (0 connected humans > 30m idle) and active idle rooms (> 2h), purging orphaned sessions.

### D. Post-Auction Squads, Grading & Season Simulation
- **Squad Grading (`SquadGrader.ts`):** Grades `S`–`C` across Batting, Bowling, Role Balance, and Home Ground Pitch Fit; selects `Best Value Buy` (auctioned signing), `Possible XII` (`1–11` + `IMP`), and Leadership (`C`, `VC`, `WK`).
- **Tap-to-Swap Lineup Editor (`PostAuctionView.tsx`):** Two-column modal allowing 2-tap swaps across Playing XI, Impact Sub (`IMP`), and Bench, with inline `C`/`VC`/`WK` toggles and rule validation (max 4 OS in XI, min 1 WK, C/VC cannot be IMP).
- **1-Click Share Squad Card (`web/lib/shareSquadCard.ts`):** Client-side HTML5 Canvas generator exporting a 1080×1350 PNG poster (with Web Share API on mobile, download fallback on desktop).
- **Season Simulator (`SeasonSimulator.ts`):**
  - 90 league matches + 4 playoffs (`QUALIFIER_1`, `ELIMINATOR`, `QUALIFIER_2`, `FINAL`) with NRR table, Orange/Purple Caps, MVP, and ball-by-ball scorecards.
  - **Dynamic XI Selection:** Tracks per-player recent form (`formMap`), venue pitch fit, opponent batting strength, manager's custom XI continuity (`+14` preference bonus, still droppable if badly out of form), late-season **dead-rubber bench rotation**, and Playoff **battle-tested regular + hot-form breakout berth** weighting.

### E. UX & Social Polish
- Day / Night Mode toggle persisted in `localStorage` across Landing, Room, and Join/Invalid screens.
- `Rules & Scoring` modal, `View Retained Squads` modal, confirmation modals on destructive actions, mobile-responsive header, OpenGraph/Twitter link previews, Buy Me a Chai / Event Booking modal (`SupportButton.tsx`), and live room chat + floating emoji reactions.

---

## 3. Current AI & LLM Integration

### A. Deterministic Bidding Engine (`server/AIBiddingAgent.ts`)
Fast, zero-latency millisecond bidding driven by:
- **Monotonic OVR-to-Price Curve:** `70 → 45 L`, `78 → 165 L`, `83 → 450 L`, `88 → 900 L`, `93 → 1600 L`.
- **Squad & Pitch Multipliers:** Role counts (`WK`, `BOWL`, `AR`, `BAT`, `OPENER`), spinner hoarding taper (after 5–6 spinners), pacer minimum need, home ground pitch fit (`SPIN_FRIENDLY`, `PACE_BOUNCE`, `BATTING_PARADISE`).
- **Real-Time Market Scarcity:** Capped Indian core premium (`1.16x–1.24x`), breakout uncapped Indian premium (`1.18x`), overseas saturation taper (`0.86x` at 5 OS, `0.68x` at 6, `0.45x` at 7), and mini-auction marquee boost (`1.22x` for flush teams chasing `85+` OVR).
- **Bot Personalities & Difficulty:** `aggressive`, `value_hunter`, `star_chaser` × `CASUAL` / `COMPETITIVE` / `SHARK` × deterministic per-player jitter (`0.90–1.10`).

### B. Optional Hybrid LLM Strategist (`server/LLMStrategist.ts`)
Already prototyped behind automatic detection and optional fallback:
- **Providers (priority order):**
  1. Local **Ollama** (`http://127.0.0.1:11434`, tested with `llama3.2:latest`, ~500ms warm latency)
  2. **Groq** free tier (`GROQ_API_KEY`, default `llama-3.1-8b-instant`)
  3. **Google Gemini** free tier (`GEMINI_API_KEY`, default `gemini-2.5-flash`)
- **How It Works Today:**
  - Runs **1 async batched call per live lot** (for capped or `80+` OVR players) asking the LLM to pick the top 2–3 franchises with strong conviction and return JSON `{ "<teamId>": { "multiplier": 0.65..1.45, "reason": "5-9 word note" } }`.
  - Multipliers directly steer `shouldAIBid` → `computeAIMaxValuationLakhs`.
  - The highest-conviction, non-repeated reason posts to chat as a natural **`[TEAM] War Room:`** message (full multi-team details log to server console).
  - Seamlessly falls back to deterministic `AIBiddingAgent.ts` if disabled (`ENABLE_LLM_AI=false`), unavailable, or timed out.
- **Not Yet LLM-Driven:** Retentions, RTM match/counter decisions, bulk skip/remaining simulation, and post-auction Playing XII selection.

---

## 4. REST API & MCP Support (For External AI Agents)

An external AI agent can already **join and play any multiplayer room** as a full participant alongside humans:

- **REST API (`/api/*`, `server/restApi.ts`):**
  - Info: `GET /api/health`, `GET /api/franchises`, `GET /api/players` (`?set=`, `?role=`, `?search=`, `?uncapped=`)
  - Lobby: `POST /api/rooms`, `GET /api/rooms/:code`, `POST /api/rooms/:code/join`, `POST /api/rooms/:code/team`, `PATCH /api/rooms/:code/config`, `POST /api/rooms/:code/start`, `POST /api/rooms/:code/leave`
  - Live Auction: `POST /api/rooms/:code/retentions`, `POST /api/rooms/:code/bid`, `POST /api/rooms/:code/rtm/decision`, `POST /api/rooms/:code/rtm/counter`, `POST /api/rooms/:code/pause`, `POST /api/rooms/:code/skip`, `POST /api/rooms/:code/accelerated`, `POST /api/rooms/:code/end`, `POST /api/rooms/:code/simulate-remaining`
  - Post-Auction & Social: `POST /api/rooms/:code/simulate-season`, `POST /api/rooms/:code/lineup`, `POST /api/rooms/:code/leadership`, `POST /api/rooms/:code/chat`, `POST /api/rooms/:code/reaction`
  - Auth: `playerToken` via JSON body or `x-player-token` header.
- **MCP Server (`23 tools`):**
  - **HTTP JSON-RPC 2.0:** `POST /mcp` (`server/mcpHandler.ts`) supporting `initialize`, `notifications/initialized`, `ping`, `tools/list`, `tools/call`.
  - **Stdio Bridge:** `server/mcp-stdio.ts` (`IPL_AUCTION_URL=http://localhost:4000 node dist/server/mcp-stdio.js`) for Claude Desktop, Cursor, or Antigravity.

---

## 5. Questions & Topics for Feedback (LLM Multiplayer Integration)

1. **Latency vs. Live Clock:** What is the best pattern for keeping a 5–10s real-time auction timer snappy while letting LLM agents react dynamically (e.g., pre-computing per-set target lists, hybrid multiplier overrides, or asynchronous agent polling over MCP/WebSockets)?
2. **State Memory & Rival Modeling:** How should we give an LLM franchise memory across a 200-lot auction (e.g., tracking who it lost bidding wars to, remaining scarce players in upcoming sets, and purse inflation in mini-auctions) without blowing up prompt size/latency?
3. **Structured Output Reliability:** Small local models (`3B`–`8B`) occasionally output placeholder keys or truncated JSON—what prompting, grammar/schema constraints, or validation fallbacks work best?
4. **Believable Multiplayer Personality & Banter:** How can we make each AI franchise feel like a distinct human manager (rivalries, bluffing/price-driving, natural War Room chat, timely emoji reactions) without becoming repetitive or spammy?
5. **Cloud Cost & Rate Limits:** On free/low-cost deployments (Render 512 MB RAM + Groq/Gemini free tiers), what batching, caching, or per-room budgeting strategy prevents `429` throttling during traffic spikes?
6. **Beyond Bidding:** Where does an LLM add the highest fun/strategic value next—**retentions**, **RTM counter-offers**, **post-auction Playing XII selection**, or **live commentator narration**?
7. **Evaluation:** How should we benchmark LLM-steered teams against our deterministic `AIBiddingAgent.ts` (e.g., Squad Grade distribution, Season Sim win rate, price realism vs. actual IPL auctions)?
