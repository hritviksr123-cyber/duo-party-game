import bcrypt from 'bcryptjs';
import { db, uuid, initSchema } from './db.js';
import { SEED_CATEGORIES, SEED_QUESTIONS, DEFAULT_TIERS, SEED_ACHIEVEMENTS } from './seed-data.js';
import { seedExpandedTopics } from './expanded-topics.js';

export function seedDatabase(): void {
  initSchema();

  // Seed categories
  const insertCat = db.prepare(`
    INSERT OR IGNORE INTO question_categories (id, slug, name, description, icon, color, is_enabled, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `);
  for (const cat of SEED_CATEGORIES) {
    insertCat.run(uuid(), cat.slug, cat.name, cat.description, cat.icon, cat.color, cat.sortOrder);
  }

  // Map slug -> id
  const catRows = db.prepare('SELECT id, slug FROM question_categories').all() as { id: string; slug: string }[];
  const catMap = new Map(catRows.map((r) => [r.slug, r.id]));

  // Seed questions only if empty
  const qCount = (db.prepare('SELECT COUNT(*) as c FROM questions').get() as { c: number }).c;
  if (qCount === 0) {
    const insertQ = db.prepare(`
      INSERT INTO questions (id, category_id, prompt, hint, rules_note, difficulty, tags, is_enabled, family_friendly, sample_common_answers, sample_rare_answers)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)
    `);
    for (const q of SEED_QUESTIONS) {
      const catId = catMap.get(q.categorySlug);
      if (!catId) continue;
      insertQ.run(
        uuid(),
        catId,
        q.prompt,
        q.hint,
        q.rulesNote,
        q.difficulty,
        JSON.stringify(q.tags),
        JSON.stringify(q.sampleCommon),
        JSON.stringify(q.sampleRare)
      );
    }
  }

  // Seed & upgrade website_settings to DUO Space Liquid Glass defaults
  db.prepare(`INSERT OR IGNORE INTO website_settings (id) VALUES ('default')`).run();
  const wsRow = db.prepare(`SELECT site_title, background_style FROM website_settings WHERE id = 'default'`).get() as
    | { site_title: string; background_style: string }
    | undefined;
  if (wsRow && (wsRow.site_title === 'HEXED' || wsRow.background_style === 'witch_hut')) {
    db.prepare(`
      UPDATE website_settings
      SET site_title = 'DUO',
          tagline = 'Think differently. Outsmart the crowd.',
          logo_text = 'DUO',
          theme_colors = ?,
          fonts = ?,
          background_style = 'deep_space',
          button_labels = ?,
          updated_at = datetime('now')
      WHERE id = 'default'
    `).run(
      JSON.stringify({
        bg: '#050711',
        panel: '#0B1020',
        panel2: '#111A30',
        accent: '#659BFF',
        gold: '#72E5FF',
        purple: '#9B7BFF',
        danger: '#FF6B8A',
        text: '#F5F7FF',
        muted: '#A5AEC5',
      }),
      JSON.stringify({ display: 'Space Grotesk', body: 'Inter' }),
      JSON.stringify({
        createRoom: 'CREATE ROOM',
        findRoom: 'BROWSE ROOMS',
        joinRoom: 'JOIN',
        quickPlay: 'QUICK MATCH',
        dailyChallenge: 'DAILY ORBIT',
      })
    );
  }

  // Seed & upgrade scoring_settings to DUO 6-tier scale (0-19, 20-39, 40-59, 60-79, 80-94, 95-100)
  const existingScoring = db.prepare(`SELECT id, tiers FROM scoring_settings WHERE id = 'default'`).get() as { id: string; tiers: string } | undefined;
  if (!existingScoring) {
    db.prepare(`
      INSERT INTO scoring_settings (id, ai_enabled, fallback_enabled, global_multiplier, duplicate_rule, top_shelf_bonus, tiers)
      VALUES ('default', 1, 1, 1.0, 'split', 500, ?)
    `).run(JSON.stringify(DEFAULT_TIERS));
  } else if (!existingScoring.tiers || existingScoring.tiers === '[]' || existingScoring.tiers.includes('Murky')) {
    db.prepare(`UPDATE scoring_settings SET tiers = ? WHERE id = 'default'`).run(JSON.stringify(DEFAULT_TIERS));
  }

  // Migrate old Daily Brew titles to Daily Orbit
  db.prepare(`UPDATE daily_challenges SET title = REPLACE(title, 'Daily Brew', 'Daily Orbit') WHERE title LIKE 'Daily Brew%'`).run();

  // Seed achievements
  const insertAch = db.prepare(`
    INSERT OR IGNORE INTO achievements (id, slug, name, description, category, icon, threshold, reward_tag)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const ach of SEED_ACHIEVEMENTS) {
    insertAch.run(uuid(), ach.slug, ach.name, ach.description, ach.category, ach.icon, ach.threshold, ach.reward_tag);
  }

  // Seed expanded 50+ DUO topic packs (non-destructive)
  seedExpandedTopics();

  // Seed 7 days of daily challenges if today's doesn't exist
  ensureDailyChallenges();

  // Bootstrap initial developer account ONLY from environment variables (never hardcoded!)
  ensureAdminFromEnv();
}

export function ensureDailyChallenges(): void {
  const allQuestions = db.prepare('SELECT id FROM questions WHERE is_enabled = 1 ORDER BY created_at ASC').all() as { id: string }[];
  if (allQuestions.length < 3) return;

  const insertDaily = db.prepare(`
    INSERT OR IGNORE INTO daily_challenges (id, challenge_number, challenge_date, title, question_ids, round_time, is_active)
    VALUES (?, ?, ?, ?, ?, 30, 1)
  `);

  const today = new Date();
  const baseNumber = 40;
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - offset);
    const dateStr = d.toISOString().slice(0, 10);
    const exists = db.prepare('SELECT id FROM daily_challenges WHERE challenge_date = ?').get(dateStr);
    if (!exists) {
      const seedIdx = Math.abs(dateStr.split('-').reduce((acc, p) => acc * 31 + Number(p), 7));
      const picked: string[] = [];
      for (let i = 0; i < 3; i++) {
        picked.push(allQuestions[(seedIdx + i * 17) % allQuestions.length].id);
      }
      const num = baseNumber + (6 - offset);
      insertDaily.run(uuid(), num, dateStr, `Daily Orbit #${num}`, JSON.stringify(picked));
    }
  }
}

export function ensureAdminFromEnv(): void {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (!email || !password) return;

  const existingDev = db.prepare(`
    SELECT p.id FROM profiles p
    JOIN user_roles r ON r.user_id = p.id
    WHERE r.role IN ('developer', 'admin')
    LIMIT 1
  `).get();
  if (existingDev) return;

  const existingUser = db.prepare('SELECT id FROM profiles WHERE email = ?').get(email) as { id: string } | undefined;
  let userId: string;
  if (existingUser) {
    userId = existingUser.id;
  } else {
    userId = uuid();
    const hash = bcrypt.hashSync(password, 10);
    const baseUsername = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '') || 'developer';
    db.prepare(`
      INSERT INTO profiles (id, email, username, password_hash, status, is_guest)
      VALUES (?, ?, ?, ?, 'active', 0)
    `).run(userId, email, baseUsername, hash);
    db.prepare(`INSERT OR IGNORE INTO player_statistics (profile_id) VALUES (?)`).run(userId);
  }

  db.prepare(`INSERT OR IGNORE INTO user_roles (id, user_id, role) VALUES (?, ?, 'developer')`).run(uuid(), userId);
  db.prepare(`INSERT OR IGNORE INTO user_roles (id, user_id, role) VALUES (?, ?, 'admin')`).run(uuid(), userId);
}
