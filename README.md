# DUO — Multiplayer AI Rarity Trivia Party Game

**DUO** is a real-time multiplayer party trivia game styled with an **Outer-Space Liquid Glass** aesthetic. Players race the clock to submit unlimited distinct answers to open-ended prompts across **56+ topic packs**—the more niche and unique your answer, the more points you earn, while matching another player splits the score.

---

## Highlights

- **Outer-Space Liquid Glass UI**: Deep-space animated starfield, floating nebula lighting, frosted translucent glass surfaces, crisp `Space Grotesk` + `Inter` typography, and responsive desktop & mobile layouts.
- **Dynamic AI Rarity & Strict Validation**:
  - Evaluates any open-ended answer via **Google Gemini** or **OpenAI** (with an intelligent offline semantic + curated-pool fallback).
  - Strictly rejects gibberish (`asdfghjk`, `qwerty123`), mixed alphanumeric junk, Family-Friendly violations, and cross-domain unrelated answers (`Pizza` on *"Name a car manufacturer"*).
  - Recognizes obscure valid answers, alternative spellings, abbreviations (`VW` → `Volkswagen`), and fuzzy duplicates via Damerau-Levenshtein matching.
  - **Continuous Niche Points Scaling**: Rarer answers earn strictly more points along a convex curve (with historical unique-player rarity calibration).
- **Real-Time Multiplayer (`ws` WebSockets)**:
  - Unlimited distinct submissions per round with instant validation feedback, animated `+points` popups, live cross-player duplicate splitting, and a live room leaderboard with rank-movement indicators.
  - **6 Game Modes**: Classic, Speed (+40%/+20% fast-submission bonus), Endless, Survival (minimum round score target & elimination), Team Mode (Team Nova vs Team Nebula), and Custom Mode.
  - **Room Moderation**: Instant Host Kick (no vote required) and democratic **Majority Vote-Kick** (`floor(activePlayers / 2) + 1`) with live progress banners.
  - **Host Lobby**: QR code + one-click invite link, Lock/Unlock room, custom timer/rounds/player capacity, Family-Friendly toggle, and Host Custom AI Topic creation.
- **56+ Topic Packs (400+ Questions per Pack)**:
  - Covers General Knowledge, Entertainment, Science & Nature, Geography, Food & Drink, Sports, History, Technology, and Special Packs.
  - Includes a deterministic seeder (`npm run seed:400`) that populates every pack to 400+ unique questions (22,000+ total questions).
- **Daily Orbit & Player Accounts**:
  - Solo daily challenges with archive, percentile rankings, streaks, and unlockable achievements.
- **10-Module Developer Command Center (`/dev-login` → `/admin`)**:
  - Protected by JWT + `httpOnly` cookie authentication and RBAC (`requireDeveloper`).
  - Live Website/Theme Editor, Question CRUD with global sync & background AI answer generation queue, AI Question Generator, Scoring & Rarity Tier Editor, Live AI Answer Sandbox Tester, Players/Rooms Manager, Analytics, and Audit Logs.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide Icons, React Router
- **Backend:** Node.js (22.5+ / 26+), Express 5, `ws` WebSockets, native `node:sqlite` (WAL mode), `bcryptjs`, `jsonwebtoken`, `express-rate-limit`
- **AI Providers:** Google Gemini (`gemini-2.5-flash`) / OpenAI (`gpt-4o-mini`) + built-in semantic fallback
- **Optional Cloud Deployment:** Full Supabase PostgreSQL migrations, RLS policies, and Deno Edge Functions in [`supabase/`](./supabase/)

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Edit .env to set JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, and optional GEMINI_API_KEY / OPENAI_API_KEY

# 3. (Optional) Seed 400+ questions per topic pack (22,000+ total questions)
npm run seed:400

# 4. Provision your developer/admin account from .env
npm run seed:admin

# 5. Start development servers (Vite on :5173 + Express/WS on :4000)
npm run dev
```

### Production Build & Start

```bash
npm run typecheck
npm run build
npm start
# Serves the compiled SPA, REST API, and WebSockets on http://localhost:4000
```

See [`SETUP.md`](./SETUP.md) for detailed architecture notes, environment variables, and Supabase deployment instructions.
