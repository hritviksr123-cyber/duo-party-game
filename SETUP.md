# DUO — Setup & Architecture Guide

**DUO** is a full-stack real-time multiplayer party trivia game featuring an Outer-Space Liquid Glass design system, dynamic AI-powered answer rarity scoring, strict gibberish/cross-domain validation, unlimited instant-scored submissions, 56+ topic packs (with 400+ questions per pack), 6 game modes, majority vote-kick + instant host kick, Daily Orbit challenges, and a 10-module Developer Command Center.

---

## 1. Quick Start (Local Development)

### Prerequisites
- **Node.js 22.5+ or 26+** (uses native `node:sqlite` + WebSocket server out of the box)
- **npm 10+**

### Installation
```powershell
npm install
```

### Environment Variables
Copy `.env.example` to `.env` and configure:
```env
PORT=4000
CLIENT_URL=http://localhost:5173
JWT_SECRET=your-long-random-secret-key-at-least-32-chars

# Initial Developer Account Bootstrap (never hardcoded in source code)
ADMIN_EMAIL=admin@duo.game
ADMIN_PASSWORD=ChangeMeToStrongPassword!

# Optional: Live LLM Rarity Evaluation & AI Question Generation
AI_PROVIDER=auto
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-2.5-flash
OPENAI_API_KEY=your-openai-api-key
OPENAI_MODEL=gpt-4o-mini

# Optional: External Supabase Cloud Project
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

### Provisioning Admin Access & Seeding 400 Questions per Pack
Developer accounts cannot be registered publicly. Provision or update your developer account from `.env` at any time:
```powershell
npm run seed:admin
```

To populate every built-in topic pack to **400+ unique questions per pack** (22,000+ total questions):
```powershell
npm run seed:400
```

### Running the Application
- **Development mode (hot-reloading Vite client on `:5173` + Express/WebSocket server on `:4000`):**
  ```powershell
  npm run dev
  ```
- **Production single-server build (serves both SPA + REST API + WebSockets on `:4000`):**
  ```powershell
  npm run build
  npm start
  ```

---

## 2. Supabase Cloud Deployment (Optional)

All PostgreSQL migrations, Row Level Security (RLS) policies, and Deno Edge Functions are included in `supabase/`:
1. Create a project on [Supabase](https://supabase.com).
2. Run the SQL migrations in order in the Supabase SQL Editor (or `supabase db push`):
   - `supabase/migrations/001_initial_schema.sql` (base schema + indexes + constraints)
   - `supabase/migrations/002_rls_policies.sql` (Row Level Security + `is_developer()` role helper)
   - `supabase/migrations/003_seed_data.sql` (categories, default settings, achievements)
   - `supabase/migrations/004_duo_upgrade.sql` (DUO upgrade: `generated_answers`, `ai_generation_jobs`, `question_history`, `player_submissions`, `rarity_statistics`, `reported_answers`)
3. Deploy Edge Functions:
   ```bash
   supabase secrets set GEMINI_API_KEY=your_key
   supabase functions deploy evaluate-round
   supabase functions deploy generate-questions
   ```
4. Populate `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env`.

---

## 3. Architecture Overview

- **Frontend (`src/`):** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide Icons, Web Audio API synthesizer (`src/lib/audio.ts`), and Outer-Space Liquid Glass visuals (`src/components/SpaceTheme.tsx`).
- **Backend (`server/`):** Express 5 REST API + `ws` real-time room synchronization + SQLite WAL persistent storage (`data/hexed.db`), server-authoritative countdown & round timers, JWT + `httpOnly` cookie authentication, and RBAC middleware (`requireDeveloper`).
- **AI Rarity & Validation Engine (`server/ai.ts`, `server/validation.ts`, `server/ai-jobs.ts`):**
  - Strict gibberish, keyboard-smash, mixed-alphanumeric, profanity (Family-Friendly mode), and cross-domain rejection.
  - Open-ended evaluation via Google Gemini or OpenAI APIs with curated pool lookup (`generated_answers`) and intelligent semantic fallback when offline.
  - Continuous strictly-increasing niche points scaling curve (`mapScoreToTier`) so rarer/more niche answers earn progressively higher rewards.
  - Damerau-Levenshtein fuzzy duplicate grouping, abbreviation normalization, historical unique-player rarity calibration (`rarity_statistics`), persistent caching (`ai_evaluation_cache`), and asynchronous background AI answer generation (`ai_generation_jobs`).
