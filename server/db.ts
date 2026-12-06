import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'hexed.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function uuid(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT,
      avatar_config TEXT NOT NULL DEFAULT '{"species":"cat","fur":"lavender","eyes":"gold","hat":"none","top":"none","flourish":"none","tag":"none"}',
      preferences TEXT NOT NULL DEFAULT '{"musicVolume":50,"sfxVolume":100,"clearRefused":false,"primordialFlash":true,"calmHut":false,"streamerMode":false}',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'banned')),
      ban_reason TEXT,
      is_guest INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_roles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('player', 'moderator', 'developer', 'admin')),
      assigned_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, role)
    );

    CREATE TABLE IF NOT EXISTS question_categories (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      icon TEXT DEFAULT 'sparkles',
      color TEXT DEFAULT '#b6f24a',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL REFERENCES question_categories(id) ON DELETE CASCADE,
      prompt TEXT NOT NULL,
      hint TEXT DEFAULT '',
      rules_note TEXT DEFAULT '',
      difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard', 'niche')),
      tags TEXT NOT NULL DEFAULT '[]',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      family_friendly INTEGER NOT NULL DEFAULT 1,
      times_played INTEGER NOT NULL DEFAULT 0,
      sample_common_answers TEXT NOT NULL DEFAULT '[]',
      sample_rare_answers TEXT NOT NULL DEFAULT '[]',
      created_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      host_player_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'countdown', 'active', 'evaluating', 'round_results', 'final_results', 'closed')),
      visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'code_only', 'locked')),
      mode TEXT NOT NULL DEFAULT 'classic' CHECK (mode IN ('classic', 'one_and_done', 'cursed')),
      settings TEXT NOT NULL DEFAULT '{"rounds":5,"roundTime":30,"maxPlayers":20,"categories":[],"maxAnswersPerRound":4,"familyFriendly":true}',
      current_session_id TEXT,
      last_activity_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS room_players (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      player_token TEXT NOT NULL,
      profile_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      nickname TEXT NOT NULL,
      avatar_config TEXT NOT NULL DEFAULT '{}',
      is_host INTEGER NOT NULL DEFAULT 0,
      is_connected INTEGER NOT NULL DEFAULT 1,
      score INTEGER NOT NULL DEFAULT 0,
      is_done_round INTEGER NOT NULL DEFAULT 0,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(room_id, player_token)
    );

    CREATE TABLE IF NOT EXISTS game_sessions (
      id TEXT PRIMARY KEY,
      room_id TEXT REFERENCES rooms(id) ON DELETE SET NULL,
      mode TEXT NOT NULL DEFAULT 'classic',
      total_rounds INTEGER NOT NULL DEFAULT 5,
      current_round INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'aborted')),
      winner_player_id TEXT,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      ended_at TEXT
    );

    CREATE TABLE IF NOT EXISTS game_rounds (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
      round_number INTEGER NOT NULL,
      question_id TEXT NOT NULL REFERENCES questions(id),
      status TEXT NOT NULL DEFAULT 'countdown' CHECK (status IN ('countdown', 'active', 'evaluating', 'results')),
      started_at TEXT,
      ends_at TEXT,
      evaluated_at TEXT,
      top_shelf_player_id TEXT,
      UNIQUE(session_id, round_number)
    );

    CREATE TABLE IF NOT EXISTS answers (
      id TEXT PRIMARY KEY,
      round_id TEXT NOT NULL REFERENCES game_rounds(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
      question_id TEXT NOT NULL REFERENCES questions(id),
      player_token TEXT NOT NULL,
      profile_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      nickname TEXT NOT NULL,
      raw_answer TEXT NOT NULL,
      submitted_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS answer_evaluations (
      id TEXT PRIMARY KEY,
      answer_id TEXT REFERENCES answers(id) ON DELETE CASCADE,
      question_id TEXT REFERENCES questions(id) ON DELETE SET NULL,
      raw_answer TEXT NOT NULL,
      normalized_answer TEXT NOT NULL,
      equivalence_group TEXT NOT NULL,
      is_valid INTEGER NOT NULL DEFAULT 1,
      rarity_score INTEGER NOT NULL CHECK (rarity_score BETWEEN 0 AND 100),
      base_points INTEGER NOT NULL DEFAULT 0,
      final_points INTEGER NOT NULL DEFAULT 0,
      rarity_label TEXT NOT NULL,
      is_duplicate INTEGER NOT NULL DEFAULT 0,
      duplicate_count INTEGER NOT NULL DEFAULT 1,
      explanation TEXT NOT NULL DEFAULT '',
      provider TEXT NOT NULL DEFAULT 'fallback',
      manual_override INTEGER NOT NULL DEFAULT 0,
      overridden_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      evaluated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS scores (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
      round_id TEXT REFERENCES game_rounds(id) ON DELETE CASCADE,
      player_token TEXT NOT NULL,
      profile_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      points_earned INTEGER NOT NULL DEFAULT 0,
      bonus_points INTEGER NOT NULL DEFAULT 0,
      total_after_round INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS achievements (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'brews',
      icon TEXT NOT NULL DEFAULT 'trophy',
      threshold INTEGER NOT NULL DEFAULT 1,
      reward_tag TEXT
    );

    CREATE TABLE IF NOT EXISTS player_achievements (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(profile_id, achievement_id)
    );

    CREATE TABLE IF NOT EXISTS player_statistics (
      profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
      games_played INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      total_score INTEGER NOT NULL DEFAULT 0,
      total_answers INTEGER NOT NULL DEFAULT 0,
      valid_answers INTEGER NOT NULL DEFAULT 0,
      jinxes_count INTEGER NOT NULL DEFAULT 0,
      highest_answer_score INTEGER NOT NULL DEFAULT 0,
      highest_rarity_score INTEGER NOT NULL DEFAULT 0,
      rarest_answer TEXT,
      rarest_question TEXT,
      daily_streak INTEGER NOT NULL DEFAULT 0,
      best_daily_streak INTEGER NOT NULL DEFAULT 0,
      last_daily_date TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS website_settings (
      id TEXT PRIMARY KEY DEFAULT 'default',
      site_title TEXT NOT NULL DEFAULT 'DUO',
      tagline TEXT NOT NULL DEFAULT 'Think differently. Outsmart the crowd.',
      logo_text TEXT NOT NULL DEFAULT 'DUO',
      logo_url TEXT DEFAULT '',
      theme_colors TEXT NOT NULL DEFAULT '{"bg":"#050711","panel":"#0B1020","panel2":"#111A30","accent":"#659BFF","gold":"#72E5FF","purple":"#9B7BFF","danger":"#FF6B8A","text":"#F5F7FF","muted":"#A5AEC5"}',
      fonts TEXT NOT NULL DEFAULT '{"display":"Space Grotesk","body":"Inter"}',
      background_style TEXT NOT NULL DEFAULT 'deep_space',
      button_labels TEXT NOT NULL DEFAULT '{"createRoom":"CREATE ROOM","findRoom":"BROWSE ROOMS","joinRoom":"JOIN","quickPlay":"QUICK MATCH","dailyChallenge":"DAILY ORBIT"}',
      navigation_config TEXT NOT NULL DEFAULT '{"showHowToPlay":true,"showAchievements":true,"showDailyChallenge":true,"showQuickPlay":true,"showAccountButtons":true}',
      feature_flags TEXT NOT NULL DEFAULT '{"allowGuestPlay":true,"requireAccount":false,"maintenanceMode":false,"enableCursedMode":true,"enableChat":true}',
      announcement_banner TEXT DEFAULT '',
      max_players_per_room INTEGER NOT NULL DEFAULT 20,
      default_timer_seconds INTEGER NOT NULL DEFAULT 30,
      default_round_count INTEGER NOT NULL DEFAULT 5,
      ai_provider TEXT NOT NULL DEFAULT 'auto',
      ai_model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS scoring_settings (
      id TEXT PRIMARY KEY DEFAULT 'default',
      ai_enabled INTEGER NOT NULL DEFAULT 1,
      fallback_enabled INTEGER NOT NULL DEFAULT 1,
      global_multiplier REAL NOT NULL DEFAULT 1.0,
      duplicate_rule TEXT NOT NULL DEFAULT 'split' CHECK (duplicate_rule IN ('split', 'zero', 'half')),
      top_shelf_bonus INTEGER NOT NULL DEFAULT 500,
      tiers TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS daily_challenges (
      id TEXT PRIMARY KEY,
      challenge_number INTEGER NOT NULL,
      challenge_date TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      question_ids TEXT NOT NULL DEFAULT '[]',
      round_time INTEGER NOT NULL DEFAULT 30,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS daily_challenge_results (
      id TEXT PRIMARY KEY,
      challenge_id TEXT NOT NULL REFERENCES daily_challenges(id) ON DELETE CASCADE,
      player_token TEXT NOT NULL,
      profile_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      nickname TEXT NOT NULL,
      total_score INTEGER NOT NULL DEFAULT 0,
      answers_summary TEXT NOT NULL DEFAULT '[]',
      highest_rarity INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(challenge_id, player_token)
    );

    CREATE TABLE IF NOT EXISTS admin_activity_logs (
      id TEXT PRIMARY KEY,
      admin_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      admin_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      details TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_evaluation_cache (
      cache_key TEXT PRIMARY KEY,
      question_id TEXT REFERENCES questions(id) ON DELETE CASCADE,
      normalized_input TEXT NOT NULL,
      result TEXT NOT NULL,
      hit_count INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS generated_answers (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      original_answer TEXT NOT NULL,
      normalized_answer TEXT NOT NULL,
      equivalence_group TEXT NOT NULL,
      explanation TEXT NOT NULL DEFAULT '',
      rarity_score INTEGER NOT NULL CHECK (rarity_score BETWEEN 0 AND 100),
      rarity_category TEXT NOT NULL,
      confidence REAL NOT NULL DEFAULT 0.85,
      alternative_spellings TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected')),
      is_manual INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(question_id, equivalence_group)
    );

    CREATE TABLE IF NOT EXISTS ai_generation_jobs (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
      generated_count INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      provider TEXT DEFAULT 'auto',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      started_at TEXT,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS question_history (
      id TEXT PRIMARY KEY,
      question_id TEXT REFERENCES questions(id) ON DELETE SET NULL,
      action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'activated', 'deactivated', 'deleted')),
      changed_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      snapshot TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS player_submissions (
      id TEXT PRIMARY KEY,
      question_id TEXT REFERENCES questions(id) ON DELETE SET NULL,
      round_id TEXT REFERENCES game_rounds(id) ON DELETE SET NULL,
      player_token TEXT NOT NULL,
      profile_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      raw_answer TEXT NOT NULL,
      normalized_answer TEXT NOT NULL,
      equivalence_group TEXT NOT NULL,
      is_valid INTEGER NOT NULL DEFAULT 1,
      was_generated INTEGER NOT NULL DEFAULT 0,
      rarity_score INTEGER NOT NULL DEFAULT 0,
      rarity_category TEXT NOT NULL DEFAULT '',
      submitted_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rarity_statistics (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      equivalence_group TEXT NOT NULL,
      normalized_answer TEXT NOT NULL,
      total_submissions INTEGER NOT NULL DEFAULT 0,
      unique_players INTEGER NOT NULL DEFAULT 0,
      unique_player_tokens TEXT NOT NULL DEFAULT '[]',
      ai_base_rarity INTEGER NOT NULL DEFAULT 50,
      calibrated_rarity INTEGER NOT NULL DEFAULT 50,
      last_updated TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(question_id, equivalence_group)
    );

    CREATE TABLE IF NOT EXISTS reported_answers (
      id TEXT PRIMARY KEY,
      evaluation_id TEXT REFERENCES answer_evaluations(id) ON DELETE SET NULL,
      question_id TEXT REFERENCES questions(id) ON DELETE SET NULL,
      raw_answer TEXT NOT NULL,
      reported_by TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT 'Disputed validity or rarity',
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_questions_category ON questions(category_id);
    CREATE INDEX IF NOT EXISTS idx_rooms_code ON rooms(code);
    CREATE INDEX IF NOT EXISTS idx_answers_round ON answers(round_id);
    CREATE INDEX IF NOT EXISTS idx_eval_time ON answer_evaluations(evaluated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_daily_results_score ON daily_challenge_results(challenge_id, total_score DESC);
    CREATE INDEX IF NOT EXISTS idx_gen_answers_q ON generated_answers(question_id);
    CREATE INDEX IF NOT EXISTS idx_ai_jobs_q ON ai_generation_jobs(question_id);
    CREATE INDEX IF NOT EXISTS idx_player_sub_q ON player_submissions(question_id);
    CREATE INDEX IF NOT EXISTS idx_rarity_stats_q ON rarity_statistics(question_id);
  `);

  // Safe non-destructive column additions for existing databases
  const safeAlters = [
    `ALTER TABLE questions ADD COLUMN deleted_at TEXT`,
    `ALTER TABLE answer_evaluations ADD COLUMN confidence REAL DEFAULT 0.85`,
    `ALTER TABLE answer_evaluations ADD COLUMN was_generated INTEGER DEFAULT 0`,
    `ALTER TABLE answer_evaluations ADD COLUMN similar_answers TEXT DEFAULT '[]'`,
  ];
  for (const stmt of safeAlters) {
    try {
      db.exec(stmt);
    } catch {
      // Column already exists
    }
  }
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
