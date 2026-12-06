-- HEXED Party Game - Complete PostgreSQL / Supabase Initial Schema
-- Covers all 18 core tables + AI cache & achievement unlocks

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profiles (optional player accounts + developer profiles)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT, -- Used for self-hosted auth; Supabase Auth uses auth.users.id
  avatar_config JSONB NOT NULL DEFAULT '{"species":"cat","fur":"lavender","eyes":"gold","hat":"none","top":"none","flourish":"none","tag":"none"}'::jsonb,
  preferences JSONB NOT NULL DEFAULT '{"musicVolume":50,"sfxVolume":100,"clearRefused":false,"primordialFlash":true,"calmHut":false,"streamerMode":false}'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'banned')),
  ban_reason TEXT,
  is_guest BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_username ON profiles(username);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

-- 2. User Roles (RBAC: player, moderator, developer, admin)
CREATE TABLE IF NOT EXISTS user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('player', 'moderator', 'developer', 'admin')),
  assigned_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles(user_id);

-- 3. Question Categories
CREATE TABLE IF NOT EXISTS question_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  icon TEXT DEFAULT 'sparkles',
  color TEXT DEFAULT '#b6f24a',
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Questions
CREATE TABLE IF NOT EXISTS questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES question_categories(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  hint TEXT DEFAULT '',
  rules_note TEXT DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard', 'niche')),
  tags TEXT[] NOT NULL DEFAULT '{}',
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  family_friendly BOOLEAN NOT NULL DEFAULT TRUE,
  times_played INTEGER NOT NULL DEFAULT 0,
  sample_common_answers TEXT[] NOT NULL DEFAULT '{}',
  sample_rare_answers TEXT[] NOT NULL DEFAULT '{}',
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_questions_category ON questions(category_id);
CREATE INDEX IF NOT EXISTS idx_questions_enabled ON questions(is_enabled);

-- 5. Rooms
CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  host_player_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'countdown', 'active', 'evaluating', 'round_results', 'final_results', 'closed')),
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'code_only', 'locked')),
  mode TEXT NOT NULL DEFAULT 'classic' CHECK (mode IN ('classic', 'one_and_done', 'cursed')),
  settings JSONB NOT NULL DEFAULT '{"rounds":5,"roundTime":30,"maxPlayers":20,"categories":[],"maxAnswersPerRound":4,"familyFriendly":true}'::jsonb,
  current_session_id UUID,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '6 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rooms_code ON rooms(code);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON rooms(status);

-- 6. Room Players
CREATE TABLE IF NOT EXISTS room_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  player_token TEXT NOT NULL,
  profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  nickname TEXT NOT NULL,
  avatar_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_host BOOLEAN NOT NULL DEFAULT FALSE,
  is_connected BOOLEAN NOT NULL DEFAULT TRUE,
  score INTEGER NOT NULL DEFAULT 0,
  is_done_round BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(room_id, player_token)
);

CREATE INDEX IF NOT EXISTS idx_room_players_room_id ON room_players(room_id);

-- 7. Game Sessions
CREATE TABLE IF NOT EXISTS game_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID REFERENCES rooms(id) ON DELETE SET NULL,
  mode TEXT NOT NULL DEFAULT 'classic',
  total_rounds INTEGER NOT NULL DEFAULT 5,
  current_round INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'aborted')),
  winner_player_id TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

-- 8. Game Rounds
CREATE TABLE IF NOT EXISTS game_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL,
  question_id UUID NOT NULL REFERENCES questions(id),
  status TEXT NOT NULL DEFAULT 'countdown' CHECK (status IN ('countdown', 'active', 'evaluating', 'results')),
  started_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  evaluated_at TIMESTAMPTZ,
  top_shelf_player_id TEXT,
  UNIQUE(session_id, round_number)
);

CREATE INDEX IF NOT EXISTS idx_game_rounds_session ON game_rounds(session_id);

-- 9. Answers
CREATE TABLE IF NOT EXISTS answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id UUID NOT NULL REFERENCES game_rounds(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id),
  player_token TEXT NOT NULL,
  profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  nickname TEXT NOT NULL,
  raw_answer TEXT NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_answers_round_id ON answers(round_id);

-- 10. Answer Evaluations
CREATE TABLE IF NOT EXISTS answer_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  answer_id UUID REFERENCES answers(id) ON DELETE CASCADE,
  question_id UUID REFERENCES questions(id) ON DELETE SET NULL,
  raw_answer TEXT NOT NULL,
  normalized_answer TEXT NOT NULL,
  equivalence_group TEXT NOT NULL,
  is_valid BOOLEAN NOT NULL DEFAULT TRUE,
  rarity_score INTEGER NOT NULL CHECK (rarity_score BETWEEN 0 AND 100),
  base_points INTEGER NOT NULL DEFAULT 0,
  final_points INTEGER NOT NULL DEFAULT 0,
  rarity_label TEXT NOT NULL,
  is_duplicate BOOLEAN NOT NULL DEFAULT FALSE,
  duplicate_count INTEGER NOT NULL DEFAULT 1,
  explanation TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT 'fallback',
  manual_override BOOLEAN NOT NULL DEFAULT FALSE,
  overridden_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_eval_question ON answer_evaluations(question_id);
CREATE INDEX IF NOT EXISTS idx_eval_time ON answer_evaluations(evaluated_at DESC);

-- 11. Scores (per-round and cumulative ledger)
CREATE TABLE IF NOT EXISTS scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  round_id UUID REFERENCES game_rounds(id) ON DELETE CASCADE,
  player_token TEXT NOT NULL,
  profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  points_earned INTEGER NOT NULL DEFAULT 0,
  bonus_points INTEGER NOT NULL DEFAULT 0,
  total_after_round INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Achievements & Unlocks
CREATE TABLE IF NOT EXISTS achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'brews',
  icon TEXT NOT NULL DEFAULT 'trophy',
  threshold INTEGER NOT NULL DEFAULT 1,
  reward_tag TEXT
);

CREATE TABLE IF NOT EXISTS player_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(profile_id, achievement_id)
);

-- 13. Player Statistics
CREATE TABLE IF NOT EXISTS player_statistics (
  profile_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  games_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  total_score BIGINT NOT NULL DEFAULT 0,
  total_answers INTEGER NOT NULL DEFAULT 0,
  valid_answers INTEGER NOT NULL DEFAULT 0,
  jinxes_count INTEGER NOT NULL DEFAULT 0,
  highest_answer_score INTEGER NOT NULL DEFAULT 0,
  highest_rarity_score INTEGER NOT NULL DEFAULT 0,
  rarest_answer TEXT,
  rarest_question TEXT,
  daily_streak INTEGER NOT NULL DEFAULT 0,
  best_daily_streak INTEGER NOT NULL DEFAULT 0,
  last_daily_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Website Settings (single active config row id='default')
CREATE TABLE IF NOT EXISTS website_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  site_title TEXT NOT NULL DEFAULT 'HEXED',
  tagline TEXT NOT NULL DEFAULT 'The party trivia game. Think alike and you''re hexed.',
  logo_text TEXT NOT NULL DEFAULT 'HEXED',
  logo_url TEXT DEFAULT '',
  theme_colors JSONB NOT NULL DEFAULT '{"bg":"#16101d","panel":"#241a31","panel2":"#302343","accent":"#b6f24a","gold":"#ffd43b","purple":"#7d38c0","danger":"#ff5d73","text":"#f6ecd4","muted":"#b3a3c4"}'::jsonb,
  fonts JSONB NOT NULL DEFAULT '{"display":"Press Start 2P","body":"Jersey 15"}'::jsonb,
  background_style TEXT NOT NULL DEFAULT 'witch_hut',
  button_labels JSONB NOT NULL DEFAULT '{"createRoom":"CREATE A ROOM","findRoom":"FIND A ROOM","joinRoom":"JOIN","quickPlay":"QUICK PLAY","dailyChallenge":"DAILY BREW"}'::jsonb,
  navigation_config JSONB NOT NULL DEFAULT '{"showHowToPlay":true,"showAchievements":true,"showDailyChallenge":true,"showQuickPlay":true,"showAccountButtons":true}'::jsonb,
  feature_flags JSONB NOT NULL DEFAULT '{"allowGuestPlay":true,"requireAccount":false,"maintenanceMode":false,"enableCursedMode":true,"enableChat":true}'::jsonb,
  announcement_banner TEXT DEFAULT '',
  max_players_per_room INTEGER NOT NULL DEFAULT 20,
  default_timer_seconds INTEGER NOT NULL DEFAULT 30,
  default_round_count INTEGER NOT NULL DEFAULT 5,
  ai_provider TEXT NOT NULL DEFAULT 'auto',
  ai_model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Scoring Settings (single active config row id='default')
CREATE TABLE IF NOT EXISTS scoring_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  ai_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  fallback_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  global_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.00,
  duplicate_rule TEXT NOT NULL DEFAULT 'split' CHECK (duplicate_rule IN ('split', 'zero', 'half')),
  top_shelf_bonus INTEGER NOT NULL DEFAULT 500,
  tiers JSONB NOT NULL DEFAULT '[
    {"key":"extremely_common","label":"Extremely Common","potionName":"Murky","min":0,"max":19,"points":100,"color":"#8c9648"},
    {"key":"common","label":"Common","potionName":"Bubbly","min":20,"max":39,"points":300,"color":"#4aa3ff"},
    {"key":"uncommon","label":"Uncommon","potionName":"Glowing","min":40,"max":59,"points":600,"color":"#b6f24a"},
    {"key":"rare","label":"Rare","potionName":"Enchanted","min":60,"max":74,"points":1000,"color":"#b86bff"},
    {"key":"very_rare","label":"Very Rare","potionName":"Mystic","min":75,"max":89,"points":1500,"color":"#ff7bd5"},
    {"key":"extremely_niche","label":"Extremely Niche","potionName":"Primordial","min":90,"max":100,"points":2500,"color":"#ffd43b"}
  ]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Daily Challenges
CREATE TABLE IF NOT EXISTS daily_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_number INTEGER NOT NULL,
  challenge_date DATE UNIQUE NOT NULL,
  title TEXT NOT NULL,
  question_ids UUID[] NOT NULL,
  round_time INTEGER NOT NULL DEFAULT 30,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Daily Challenge Results
CREATE TABLE IF NOT EXISTS daily_challenge_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES daily_challenges(id) ON DELETE CASCADE,
  player_token TEXT NOT NULL,
  profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  nickname TEXT NOT NULL,
  total_score INTEGER NOT NULL DEFAULT 0,
  answers_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
  highest_rarity INTEGER NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(challenge_id, player_token)
);

CREATE INDEX IF NOT EXISTS idx_daily_results_score ON daily_challenge_results(challenge_id, total_score DESC);

-- 18. Admin Activity Logs
CREATE TABLE IF NOT EXISTS admin_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  admin_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_logs_created ON admin_activity_logs(created_at DESC);

-- Bonus: AI Evaluation Cache
CREATE TABLE IF NOT EXISTS ai_evaluation_cache (
  cache_key TEXT PRIMARY KEY,
  question_id UUID REFERENCES questions(id) ON DELETE CASCADE,
  normalized_input TEXT NOT NULL,
  result JSONB NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
