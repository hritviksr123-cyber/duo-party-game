import { Router } from 'express';
import { db, safeJsonParse, uuid } from '../db.js';
import { requireDeveloper, logAdminAction } from '../auth.js';
import { evaluateBatchForQuestion, generateQuestionsWithAI, canonicalizeText, getScoringConfig, mapScoreToTier, toTitleCase } from '../ai.js';
import { enqueueAnswerGenerationJob } from '../ai-jobs.js';
import { gameManager } from '../game.js';

export const adminRouter = Router();
adminRouter.use(requireDeveloper);

// 12.1 Overview
adminRouter.get('/overview', (_req, res) => {
  const registeredPlayers = (
    db.prepare(`SELECT COUNT(*) as c FROM profiles WHERE is_guest = 0`).get() as { c: number }
  ).c;
  const gamesPlayed = (db.prepare(`SELECT COUNT(*) as c FROM game_sessions`).get() as { c: number }).c;
  const questionsAvailable = (
    db.prepare(`SELECT COUNT(*) as c FROM questions WHERE is_enabled = 1`).get() as { c: number }
  ).c;
  const totalQuestions = (db.prepare(`SELECT COUNT(*) as c FROM questions`).get() as { c: number }).c;
  const totalEvaluations = (db.prepare(`SELECT COUNT(*) as c FROM answer_evaluations`).get() as { c: number }).c;
  const avgRarityRow = db
    .prepare(`SELECT AVG(rarity_score) as avg_r FROM answer_evaluations WHERE is_valid = 1`)
    .get() as { avg_r: number | null };

  const popularQuestions = db
    .prepare(`
      SELECT q.id, q.prompt, q.times_played, c.name as category_name
      FROM questions q
      JOIN question_categories c ON c.id = q.category_id
      ORDER BY q.times_played DESC
      LIMIT 6
    `)
    .all();

  const recentActivity = db
    .prepare(`SELECT * FROM admin_activity_logs ORDER BY created_at DESC LIMIT 15`)
    .all()
    .map((r: any) => ({ ...r, details: safeJsonParse(r.details, {}) }));

  const recentEvaluations = db
    .prepare(`
      SELECT ae.*, q.prompt as question_prompt
      FROM answer_evaluations ae
      LEFT JOIN questions q ON q.id = ae.question_id
      ORDER BY ae.evaluated_at DESC
      LIMIT 10
    `)
    .all();

  const stats = gameManager.getOnlineStats();

  res.json({
    metrics: {
      registeredPlayers,
      onlinePlayers: stats.onlinePlayers,
      activeRooms: stats.activeRooms,
      gamesPlayed,
      questionsAvailable,
      totalQuestions,
      totalEvaluations,
      avgRarityScore: Math.round(Number(avgRarityRow?.avg_r ?? 0) * 10) / 10,
    },
    popularQuestions,
    recentActivity,
    recentEvaluations,
  });
});

// 12.2 & 12.10 Website Settings
adminRouter.put('/website-settings', (req, res) => {
  const b = req.body ?? {};
  const current = db.prepare(`SELECT * FROM website_settings WHERE id = 'default'`).get() as Record<string, unknown>;

  const next = {
    site_title: String(b.site_title ?? current.site_title).slice(0, 60),
    tagline: String(b.tagline ?? current.tagline).slice(0, 160),
    logo_text: String(b.logo_text ?? current.logo_text).slice(0, 20),
    logo_url: String(b.logo_url ?? current.logo_url ?? '').slice(0, 500000),
    theme_colors: JSON.stringify(b.theme_colors ?? safeJsonParse(String(current.theme_colors), {})),
    fonts: JSON.stringify(b.fonts ?? safeJsonParse(String(current.fonts), {})),
    background_style: String(b.background_style ?? current.background_style),
    button_labels: JSON.stringify(b.button_labels ?? safeJsonParse(String(current.button_labels), {})),
    navigation_config: JSON.stringify(b.navigation_config ?? safeJsonParse(String(current.navigation_config), {})),
    feature_flags: JSON.stringify(b.feature_flags ?? safeJsonParse(String(current.feature_flags), {})),
    announcement_banner: String(b.announcement_banner ?? current.announcement_banner ?? '').slice(0, 300),
    max_players_per_room: Math.max(2, Math.min(50, Number(b.max_players_per_room ?? current.max_players_per_room))),
    default_timer_seconds: Math.max(10, Math.min(120, Number(b.default_timer_seconds ?? current.default_timer_seconds))),
    default_round_count: Math.max(1, Math.min(20, Number(b.default_round_count ?? current.default_round_count))),
    ai_provider: String(b.ai_provider ?? current.ai_provider ?? 'auto'),
    ai_model: String(b.ai_model ?? current.ai_model ?? 'gemini-2.5-flash'),
  };

  db.prepare(`
    UPDATE website_settings
    SET site_title = ?, tagline = ?, logo_text = ?, logo_url = ?,
        theme_colors = ?, fonts = ?, background_style = ?, button_labels = ?,
        navigation_config = ?, feature_flags = ?, announcement_banner = ?,
        max_players_per_room = ?, default_timer_seconds = ?, default_round_count = ?,
        ai_provider = ?, ai_model = ?, updated_at = datetime('now')
    WHERE id = 'default'
  `).run(
    next.site_title,
    next.tagline,
    next.logo_text,
    next.logo_url,
    next.theme_colors,
    next.fonts,
    next.background_style,
    next.button_labels,
    next.navigation_config,
    next.feature_flags,
    next.announcement_banner,
    next.max_players_per_room,
    next.default_timer_seconds,
    next.default_round_count,
    next.ai_provider,
    next.ai_model
  );

  logAdminAction(req.authUser!, 'update_website_settings', 'website_settings', 'default', { site_title: next.site_title });
  res.json({ ok: true });
});

// 15. Categories Management
adminRouter.get('/categories', (_req, res) => {
  const categories = db
    .prepare(`
      SELECT c.*, (SELECT COUNT(*) FROM questions q WHERE q.category_id = c.id) as question_count
      FROM question_categories c
      ORDER BY c.sort_order ASC, c.name ASC
    `)
    .all();
  res.json({ categories });
});

adminRouter.post('/categories', (req, res) => {
  const { name, description, icon, color } = req.body ?? {};
  if (!name || typeof name !== 'string') {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const id = uuid();
  const maxOrder = (db.prepare(`SELECT COALESCE(MAX(sort_order), 0) as m FROM question_categories`).get() as { m: number }).m;
  db.prepare(`
    INSERT INTO question_categories (id, slug, name, description, icon, color, is_enabled, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `).run(id, `${slug}-${id.slice(0, 4)}`, name.trim(), String(description ?? ''), String(icon ?? 'sparkles'), String(color ?? '#b6f24a'), maxOrder + 1);

  logAdminAction(req.authUser!, 'create_category', 'question_categories', id, { name });
  res.json({ id });
});

adminRouter.put('/categories/:id', (req, res) => {
  const { name, description, icon, color, is_enabled } = req.body ?? {};
  db.prepare(`
    UPDATE question_categories
    SET name = COALESCE(?, name),
        description = COALESCE(?, description),
        icon = COALESCE(?, icon),
        color = COALESCE(?, color),
        is_enabled = COALESCE(?, is_enabled)
    WHERE id = ?
  `).run(name ?? null, description ?? null, icon ?? null, color ?? null, is_enabled !== undefined ? (is_enabled ? 1 : 0) : null, req.params.id);
  logAdminAction(req.authUser!, 'update_category', 'question_categories', req.params.id, { name, is_enabled });
  res.json({ ok: true });
});

adminRouter.delete('/categories/:id', (req, res) => {
  db.prepare(`DELETE FROM question_categories WHERE id = ?`).run(req.params.id);
  logAdminAction(req.authUser!, 'delete_category', 'question_categories', req.params.id);
  res.json({ ok: true });
});

// 12.3 Question Manager
adminRouter.get('/questions', (req, res) => {
  const search = typeof req.query.q === 'string' ? `%${req.query.q.trim()}%` : '%';
  const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : '';
  const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty : '';

  let sql = `
    SELECT q.*, c.name as category_name, c.color as category_color,
      (SELECT COUNT(*) FROM generated_answers ga WHERE ga.question_id = q.id) as generated_count,
      (SELECT status FROM ai_generation_jobs aj WHERE aj.question_id = q.id ORDER BY aj.created_at DESC LIMIT 1) as latest_job_status
    FROM questions q
    JOIN question_categories c ON c.id = q.category_id
    WHERE q.deleted_at IS NULL AND (q.prompt LIKE ? OR q.tags LIKE ?)
  `;
  const params: Array<string | number | null> = [search, search];

  if (categoryId) {
    sql += ` AND q.category_id = ?`;
    params.push(categoryId);
  }
  if (difficulty) {
    sql += ` AND q.difficulty = ?`;
    params.push(difficulty);
  }
  sql += ` ORDER BY q.created_at DESC LIMIT 500`;

  const rows = db.prepare(sql).all(...params).map((r: any) => ({
    ...r,
    is_enabled: Boolean(r.is_enabled),
    family_friendly: Boolean(r.family_friendly),
    tags: safeJsonParse(r.tags, []),
    sample_common_answers: safeJsonParse(r.sample_common_answers, []),
    sample_rare_answers: safeJsonParse(r.sample_rare_answers, []),
  }));
  res.json({ questions: rows });
});

adminRouter.post('/questions', (req, res) => {
  const { category_id, prompt, hint, rules_note, difficulty, tags, is_enabled, family_friendly, sample_common_answers, sample_rare_answers } =
    req.body ?? {};
  if (!category_id || !prompt) {
    res.status(400).json({ error: 'category_id and prompt are required.' });
    return;
  }
  const cleanPrompt = String(prompt).trim();
  const duplicateQ = db
    .prepare(`SELECT id FROM questions WHERE lower(trim(prompt)) = lower(?) AND deleted_at IS NULL`)
    .get(cleanPrompt);
  if (duplicateQ) {
    res.status(409).json({ error: 'A question with this exact prompt already exists.' });
    return;
  }

  const id = uuid();
  db.prepare(`
    INSERT INTO questions (
      id, category_id, prompt, hint, rules_note, difficulty, tags, is_enabled, family_friendly,
      sample_common_answers, sample_rare_answers, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    String(category_id),
    cleanPrompt,
    String(hint ?? ''),
    String(rules_note ?? ''),
    ['easy', 'medium', 'hard', 'niche'].includes(difficulty) ? difficulty : 'medium',
    JSON.stringify(Array.isArray(tags) ? tags : []),
    is_enabled === false ? 0 : 1,
    family_friendly === false ? 0 : 1,
    JSON.stringify(Array.isArray(sample_common_answers) ? sample_common_answers : []),
    JSON.stringify(Array.isArray(sample_rare_answers) ? sample_rare_answers : []),
    req.authUser!.id
  );
  db.prepare(`
    INSERT INTO question_history (id, question_id, action, changed_by, snapshot)
    VALUES (?, ?, 'created', ?, ?)
  `).run(uuid(), id, req.authUser!.id, JSON.stringify({ prompt: cleanPrompt, category_id }));

  // Automatically trigger asynchronous AI answer generation job
  const job = enqueueAnswerGenerationJob(id, false);
  gameManager.broadcastGlobalEvent({ type: 'questions_updated', action: 'created', questionId: id });
  logAdminAction(req.authUser!, 'create_question', 'questions', id, { prompt: cleanPrompt, jobId: job.jobId });
  res.json({ id, job });
});

adminRouter.put('/questions/:id', (req, res) => {
  const b = req.body ?? {};
  const existing = db.prepare(`SELECT * FROM questions WHERE id = ?`).get(req.params.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }

  db.prepare(`
    UPDATE questions
    SET category_id = ?, prompt = ?, hint = ?, rules_note = ?, difficulty = ?, tags = ?,
        is_enabled = ?, family_friendly = ?, sample_common_answers = ?, sample_rare_answers = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(
    String(b.category_id ?? existing.category_id),
    b.prompt ? String(b.prompt).trim() : String(existing.prompt),
    b.hint !== undefined ? String(b.hint) : String(existing.hint ?? ''),
    b.rules_note !== undefined ? String(b.rules_note) : String(existing.rules_note ?? ''),
    String(b.difficulty ?? existing.difficulty),
    b.tags !== undefined ? JSON.stringify(b.tags) : String(existing.tags),
    b.is_enabled !== undefined ? (b.is_enabled ? 1 : 0) : Number(existing.is_enabled),
    b.family_friendly !== undefined ? (b.family_friendly ? 1 : 0) : Number(existing.family_friendly),
    b.sample_common_answers !== undefined ? JSON.stringify(b.sample_common_answers) : String(existing.sample_common_answers),
    b.sample_rare_answers !== undefined ? JSON.stringify(b.sample_rare_answers) : String(existing.sample_rare_answers),
    req.params.id
  );

  const histAction =
    b.is_enabled !== undefined && Boolean(b.is_enabled) !== Boolean(existing.is_enabled)
      ? b.is_enabled
        ? 'activated'
        : 'deactivated'
      : 'updated';
  db.prepare(`
    INSERT INTO question_history (id, question_id, action, changed_by, snapshot)
    VALUES (?, ?, ?, ?, ?)
  `).run(uuid(), req.params.id, histAction, req.authUser!.id, JSON.stringify(b));
  gameManager.broadcastGlobalEvent({ type: 'questions_updated', action: histAction, questionId: req.params.id });
  logAdminAction(req.authUser!, 'update_question', 'questions', req.params.id, { prompt: b.prompt });
  res.json({ ok: true });
});

adminRouter.post('/questions/:id/duplicate', (req, res) => {
  const existing = db.prepare(`SELECT * FROM questions WHERE id = ?`).get(req.params.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }
  const id = uuid();
  db.prepare(`
    INSERT INTO questions (id, category_id, prompt, hint, rules_note, difficulty, tags, is_enabled, family_friendly, sample_common_answers, sample_rare_answers, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    String(existing.category_id),
    `${String(existing.prompt)} (Copy)`,
    String(existing.hint ?? ''),
    String(existing.rules_note ?? ''),
    String(existing.difficulty),
    String(existing.tags),
    Number(existing.is_enabled),
    Number(existing.family_friendly),
    String(existing.sample_common_answers),
    String(existing.sample_rare_answers),
    req.authUser!.id
  );
  logAdminAction(req.authUser!, 'duplicate_question', 'questions', id, { sourceId: req.params.id });
  res.json({ id });
});

adminRouter.delete('/questions/:id', (req, res) => {
  // Soft-delete so active games & historical rounds never break
  db.prepare(`UPDATE questions SET deleted_at = datetime('now'), is_enabled = 0 WHERE id = ?`).run(req.params.id);
  db.prepare(`
    INSERT INTO question_history (id, question_id, action, changed_by, snapshot)
    VALUES (?, ?, 'deleted', ?, '{}')
  `).run(uuid(), req.params.id, req.authUser!.id);
  gameManager.broadcastGlobalEvent({ type: 'questions_updated', action: 'deleted', questionId: req.params.id });
  logAdminAction(req.authUser!, 'delete_question', 'questions', req.params.id);
  res.json({ ok: true });
});

adminRouter.post('/questions/import', (req, res) => {
  const { items } = req.body ?? {};
  if (!Array.isArray(items)) {
    res.status(400).json({ error: 'items array is required.' });
    return;
  }
  const cats = db.prepare(`SELECT id, slug, name FROM question_categories`).all() as Array<{ id: string; slug: string; name: string }>;
  const defaultCat = cats[0]?.id;
  let imported = 0;

  for (const item of items) {
    if (!item?.prompt) continue;
    const catMatch = cats.find(
      (c) =>
        c.id === item.category_id ||
        c.slug === item.category_slug ||
        c.name.toLowerCase() === String(item.category_name ?? '').toLowerCase()
    );
    const catId = catMatch?.id ?? defaultCat;
    if (!catId) continue;
    db.prepare(`
      INSERT INTO questions (id, category_id, prompt, hint, rules_note, difficulty, tags, is_enabled, sample_common_answers, sample_rare_answers, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `).run(
      uuid(),
      catId,
      String(item.prompt).trim(),
      String(item.hint ?? ''),
      String(item.rules_note ?? ''),
      ['easy', 'medium', 'hard', 'niche'].includes(item.difficulty) ? item.difficulty : 'medium',
      JSON.stringify(Array.isArray(item.tags) ? item.tags : []),
      JSON.stringify(Array.isArray(item.sample_common_answers) ? item.sample_common_answers : []),
      JSON.stringify(Array.isArray(item.sample_rare_answers) ? item.sample_rare_answers : []),
      req.authUser!.id
    );
    imported++;
  }
  logAdminAction(req.authUser!, 'import_questions', 'questions', null, { imported });
  res.json({ imported });
});

adminRouter.get('/questions/export', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT q.prompt, q.hint, q.rules_note, q.difficulty, q.tags, q.sample_common_answers, q.sample_rare_answers, c.name as category_name, c.slug as category_slug
      FROM questions q
      JOIN question_categories c ON c.id = q.category_id
      ORDER BY c.sort_order, q.created_at
    `)
    .all()
    .map((r: any) => ({
      ...r,
      tags: safeJsonParse(r.tags, []),
      sample_common_answers: safeJsonParse(r.sample_common_answers, []),
      sample_rare_answers: safeJsonParse(r.sample_rare_answers, []),
    }));
  res.json({ questions: rows });
});

// 12.4 AI Question Generator
adminRouter.post('/ai/generate-questions', async (req, res) => {
  const { categoryId, count = 5, difficulty = 'medium', style = 'niche and creative' } = req.body ?? {};
  const cat = db.prepare(`SELECT id, name FROM question_categories WHERE id = ?`).get(String(categoryId ?? '')) as
    | { id: string; name: string }
    | undefined;
  const categoryName = cat?.name ?? 'General Knowledge';

  const generated = await generateQuestionsWithAI({
    categoryName,
    count: Number(count),
    difficulty,
    style: String(style),
  });
  res.json({ categoryId: cat?.id ?? null, categoryName, drafts: generated });
});

// 12.5 Scoring Manager
adminRouter.put('/scoring-settings', (req, res) => {
  const b = req.body ?? {};
  const current = db.prepare(`SELECT * FROM scoring_settings WHERE id = 'default'`).get() as Record<string, unknown>;

  db.prepare(`
    UPDATE scoring_settings
    SET ai_enabled = ?,
        fallback_enabled = ?,
        global_multiplier = ?,
        duplicate_rule = ?,
        top_shelf_bonus = ?,
        tiers = ?,
        updated_at = datetime('now')
    WHERE id = 'default'
  `).run(
    b.ai_enabled !== undefined ? (b.ai_enabled ? 1 : 0) : Number(current.ai_enabled),
    b.fallback_enabled !== undefined ? (b.fallback_enabled ? 1 : 0) : Number(current.fallback_enabled),
    Number(b.global_multiplier ?? current.global_multiplier),
    ['split', 'zero', 'half'].includes(b.duplicate_rule) ? String(b.duplicate_rule) : String(current.duplicate_rule),
    Number(b.top_shelf_bonus ?? current.top_shelf_bonus),
    JSON.stringify(b.tiers ?? safeJsonParse(String(current.tiers), []))
  );

  logAdminAction(req.authUser!, 'update_scoring_settings', 'scoring_settings', 'default', {
    duplicate_rule: b.duplicate_rule,
    global_multiplier: b.global_multiplier,
  });
  res.json({ ok: true });
});

// 12.6 AI Scoring Monitor & Live Tester
adminRouter.get('/evaluations', (req, res) => {
  const search = typeof req.query.q === 'string' ? `%${req.query.q.trim()}%` : '%';
  const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : '';

  let sql = `
    SELECT ae.*, q.prompt as question_prompt, c.name as category_name, c.id as category_id
    FROM answer_evaluations ae
    LEFT JOIN questions q ON q.id = ae.question_id
    LEFT JOIN question_categories c ON c.id = q.category_id
    WHERE (ae.raw_answer LIKE ? OR ae.normalized_answer LIKE ? OR COALESCE(q.prompt, '') LIKE ?)
  `;
  const params: Array<string | number | null> = [search, search, search];
  if (categoryId) {
    sql += ` AND q.category_id = ?`;
    params.push(categoryId);
  }
  sql += ` ORDER BY ae.evaluated_at DESC LIMIT 200`;

  const evaluations = db
    .prepare(sql)
    .all(...params)
    .map((e: any) => ({
      ...e,
      is_valid: Boolean(e.is_valid),
      is_duplicate: Boolean(e.is_duplicate),
      manual_override: Boolean(e.manual_override),
    }));

  res.json({ evaluations });
});

adminRouter.patch('/evaluations/:id', (req, res) => {
  const { is_valid, rarity_score, final_points, rarity_label, explanation } = req.body ?? {};
  const existing = db.prepare(`SELECT * FROM answer_evaluations WHERE id = ?`).get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Evaluation not found.' });
    return;
  }

  db.prepare(`
    UPDATE answer_evaluations
    SET is_valid = COALESCE(?, is_valid),
        rarity_score = COALESCE(?, rarity_score),
        final_points = COALESCE(?, final_points),
        rarity_label = COALESCE(?, rarity_label),
        explanation = COALESCE(?, explanation),
        manual_override = 1,
        overridden_by = ?
    WHERE id = ?
  `).run(
    is_valid !== undefined ? (is_valid ? 1 : 0) : null,
    rarity_score !== undefined ? Math.max(0, Math.min(100, Number(rarity_score))) : null,
    final_points !== undefined ? Number(final_points) : null,
    rarity_label ?? null,
    explanation ?? null,
    req.authUser!.id,
    req.params.id
  );

  // Also update AI cache if question_id exists so future runs honor the developer's correction!
  if (existing.question_id) {
    const cacheKey = `${existing.question_id}:${String(existing.equivalence_group)}`;
    const updated = db.prepare(`SELECT * FROM answer_evaluations WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
    db.prepare(`
      INSERT OR REPLACE INTO ai_evaluation_cache (cache_key, question_id, normalized_input, result, hit_count)
      VALUES (?, ?, ?, ?, 1)
    `).run(
      cacheKey,
      String(existing.question_id),
      String(existing.equivalence_group),
      JSON.stringify({
        valid: Boolean(updated.is_valid),
        normalized_answer: updated.normalized_answer,
        equivalence_group: updated.equivalence_group,
        rarity_score: updated.rarity_score,
        explanation: updated.explanation,
        provider: 'manual-override',
      })
    );
  }

  logAdminAction(req.authUser!, 'override_evaluation', 'answer_evaluations', req.params.id, {
    is_valid,
    rarity_score,
    final_points,
  });
  res.json({ ok: true });
});

adminRouter.post('/ai/test', async (req, res) => {
  const { questionPrompt, categoryName, answers } = req.body ?? {};
  const list = Array.isArray(answers)
    ? answers.map(String).filter((s) => s.trim().length > 0)
    : [String(req.body?.answer ?? '')].filter((s) => s.trim().length > 0);

  if (!questionPrompt || list.length === 0) {
    res.status(400).json({ error: 'questionPrompt and at least one answer are required.' });
    return;
  }

  // Match existing question in DB so Live Tester uses its generated_answers pool & sample hints!
  const matchedQ = db
    .prepare(`
      SELECT q.id, q.hint, q.rules_note, q.sample_common_answers, q.sample_rare_answers
      FROM questions q
      WHERE lower(trim(q.prompt)) = lower(trim(?)) AND q.deleted_at IS NULL
      LIMIT 1
    `)
    .get(String(questionPrompt)) as Record<string, unknown> | undefined;

  const results = await evaluateBatchForQuestion(
    {
      id: matchedQ ? String(matchedQ.id) : 'sandbox',
      prompt: String(questionPrompt),
      hint: matchedQ ? String(matchedQ.hint ?? '') : '',
      rules_note: matchedQ ? String(matchedQ.rules_note ?? '') : '',
      categoryName: String(categoryName || 'General Knowledge'),
      sample_common_answers: matchedQ ? safeJsonParse<string[]>(String(matchedQ.sample_common_answers), []) : [],
      sample_rare_answers: matchedQ ? safeJsonParse<string[]>(String(matchedQ.sample_rare_answers), []) : [],
    },
    list.map((raw, idx) => ({ playerToken: `tester-${idx}`, nickname: `Test #${idx + 1}`, rawAnswer: raw })),
    { persistEvaluations: false }
  );

  res.json({ results });
});

// 12.7 Player Management
adminRouter.get('/players', (req, res) => {
  const q = typeof req.query.q === 'string' ? `%${req.query.q.trim()}%` : '%';
  const rows = db
    .prepare(`
      SELECT p.id, p.email, p.username, p.status, p.ban_reason, p.created_at,
        ps.games_played, ps.wins, ps.total_score, ps.highest_rarity_score, ps.rarest_answer, ps.daily_streak,
        (SELECT GROUP_CONCAT(ur.role) FROM user_roles ur WHERE ur.user_id = p.id) as roles
      FROM profiles p
      LEFT JOIN player_statistics ps ON ps.profile_id = p.id
      WHERE p.username LIKE ? OR COALESCE(p.email, '') LIKE ?
      ORDER BY p.created_at DESC
      LIMIT 200
    `)
    .all(q, q);
  res.json({ players: rows });
});

adminRouter.patch('/players/:id/status', (req, res) => {
  const { status, ban_reason } = req.body ?? {};
  if (!['active', 'suspended', 'banned'].includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  db.prepare(`UPDATE profiles SET status = ?, ban_reason = ?, updated_at = datetime('now') WHERE id = ?`).run(
    status,
    ban_reason ? String(ban_reason) : null,
    req.params.id
  );
  logAdminAction(req.authUser!, 'update_player_status', 'profiles', req.params.id, { status, ban_reason });
  res.json({ ok: true });
});

adminRouter.patch('/players/:id/sanitize', (req, res) => {
  const cleanName = `Brewer_${req.params.id.slice(0, 6)}`;
  db.prepare(`UPDATE profiles SET username = ?, updated_at = datetime('now') WHERE id = ?`).run(cleanName, req.params.id);
  logAdminAction(req.authUser!, 'sanitize_player_username', 'profiles', req.params.id, { cleanName });
  res.json({ ok: true, username: cleanName });
});

// 12.8 Room Management
adminRouter.get('/rooms', (_req, res) => {
  const rooms = db
    .prepare(`
      SELECT r.*,
        (SELECT COUNT(*) FROM room_players rp WHERE rp.room_id = r.id) as player_count,
        (SELECT COUNT(*) FROM room_players rp WHERE rp.room_id = r.id AND rp.is_connected = 1) as connected_count
      FROM rooms r
      WHERE r.status != 'closed'
      ORDER BY r.last_activity_at DESC
    `)
    .all()
    .map((r: any) => ({
      ...r,
      settings: safeJsonParse(r.settings, {}),
      players: db
        .prepare(`SELECT player_token, nickname, is_host, is_connected, score FROM room_players WHERE room_id = ?`)
        .all(r.id),
    }));
  res.json({ rooms });
});

adminRouter.post('/rooms/:code/end', (req, res) => {
  gameManager.adminEndRoom(req.params.code);
  logAdminAction(req.authUser!, 'force_end_room', 'rooms', req.params.code);
  res.json({ ok: true });
});

adminRouter.post('/rooms/:code/kick', (req, res) => {
  const { playerToken } = req.body ?? {};
  if (!playerToken) {
    res.status(400).json({ error: 'playerToken required.' });
    return;
  }
  gameManager.adminKickPlayer(req.params.code, String(playerToken));
  logAdminAction(req.authUser!, 'kick_player', 'rooms', req.params.code, { playerToken });
  res.json({ ok: true });
});

// 12.9 Analytics
adminRouter.get('/analytics', (_req, res) => {
  const gamesByDay = db
    .prepare(`
      SELECT date(started_at) as day, COUNT(*) as games,
        AVG(CASE WHEN ended_at IS NOT NULL THEN (julianday(ended_at) - julianday(started_at)) * 86400 END) as avg_duration_sec
      FROM game_sessions
      WHERE started_at >= datetime('now', '-30 days')
      GROUP BY date(started_at)
      ORDER BY day ASC
    `)
    .all();

  const activePlayersSummary = {
    daily: (
      db
        .prepare(`SELECT COUNT(DISTINCT player_token) as c FROM answers WHERE submitted_at >= datetime('now', '-1 day')`)
        .get() as { c: number }
    ).c,
    weekly: (
      db
        .prepare(`SELECT COUNT(DISTINCT player_token) as c FROM answers WHERE submitted_at >= datetime('now', '-7 days')`)
        .get() as { c: number }
    ).c,
    monthly: (
      db
        .prepare(`SELECT COUNT(DISTINCT player_token) as c FROM answers WHERE submitted_at >= datetime('now', '-30 days')`)
        .get() as { c: number }
    ).c,
  };

  const topQuestions = db
    .prepare(`
      SELECT q.prompt, q.times_played, c.name as category_name
      FROM questions q
      JOIN question_categories c ON c.id = q.category_id
      ORDER BY q.times_played DESC
      LIMIT 10
    `)
    .all();

  const commonAnswers = db
    .prepare(`
      SELECT normalized_answer, COUNT(*) as submissions, ROUND(AVG(rarity_score), 1) as avg_rarity
      FROM answer_evaluations
      WHERE is_valid = 1
      GROUP BY equivalence_group
      ORDER BY submissions DESC
      LIMIT 10
    `)
    .all();

  const rarestAnswers = db
    .prepare(`
      SELECT ae.normalized_answer, ae.rarity_score, ae.final_points, q.prompt as question_prompt
      FROM answer_evaluations ae
      LEFT JOIN questions q ON q.id = ae.question_id
      WHERE ae.is_valid = 1
      ORDER BY ae.rarity_score DESC, ae.final_points DESC
      LIMIT 10
    `)
    .all();

  const rarityHistogram = db
    .prepare(`
      SELECT
        SUM(CASE WHEN rarity_score BETWEEN 0 AND 19 THEN 1 ELSE 0 END) as tier_0_19,
        SUM(CASE WHEN rarity_score BETWEEN 20 AND 39 THEN 1 ELSE 0 END) as tier_20_39,
        SUM(CASE WHEN rarity_score BETWEEN 40 AND 59 THEN 1 ELSE 0 END) as tier_40_59,
        SUM(CASE WHEN rarity_score BETWEEN 60 AND 74 THEN 1 ELSE 0 END) as tier_60_74,
        SUM(CASE WHEN rarity_score BETWEEN 75 AND 89 THEN 1 ELSE 0 END) as tier_75_89,
        SUM(CASE WHEN rarity_score BETWEEN 90 AND 100 THEN 1 ELSE 0 END) as tier_90_100
      FROM answer_evaluations
      WHERE is_valid = 1
    `)
    .get();

  const avgDurationRow = db
    .prepare(`
      SELECT AVG((julianday(ended_at) - julianday(started_at)) * 86400) as avg_sec
      FROM game_sessions
      WHERE ended_at IS NOT NULL
    `)
    .get() as { avg_sec: number | null };

  const repeatPlayers = (
    db.prepare(`SELECT COUNT(*) as c FROM player_statistics WHERE games_played > 1`).get() as { c: number }
  ).c;
  const totalStatPlayers = Math.max(
    1,
    (db.prepare(`SELECT COUNT(*) as c FROM player_statistics WHERE games_played > 0`).get() as { c: number }).c
  );

  res.json({
    gamesByDay,
    activePlayersSummary,
    topQuestions,
    commonAnswers,
    rarestAnswers,
    rarityHistogram,
    avgGameDurationSeconds: Math.round(Number(avgDurationRow?.avg_sec ?? 0)),
    retentionPercent: Math.round((repeatPlayers / totalStatPlayers) * 100),
    aiProviderConfigured: {
      gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
      openai: Boolean(process.env.OPENAI_API_KEY?.trim()),
    },
  });
});

// 13. Daily Challenge Management
adminRouter.get('/daily-challenges', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT dc.*,
        (SELECT COUNT(*) FROM daily_challenge_results dcr WHERE dcr.challenge_id = dc.id) as completions
      FROM daily_challenges dc
      ORDER BY dc.challenge_date DESC
      LIMIT 30
    `)
    .all()
    .map((r: any) => ({
      ...r,
      is_active: Boolean(r.is_active),
      question_ids: safeJsonParse(r.question_ids, []),
    }));
  res.json({ challenges: rows });
});

adminRouter.post('/daily-challenges', (req, res) => {
  const { challenge_date, title, question_ids, round_time = 30 } = req.body ?? {};
  if (!challenge_date || !title || !Array.isArray(question_ids) || question_ids.length === 0) {
    res.status(400).json({ error: 'challenge_date, title, and question_ids are required.' });
    return;
  }
  const maxNum = (db.prepare(`SELECT COALESCE(MAX(challenge_number), 40) as m FROM daily_challenges`).get() as { m: number }).m;
  const id = uuid();
  db.prepare(`
    INSERT OR REPLACE INTO daily_challenges (id, challenge_number, challenge_date, title, question_ids, round_time, is_active)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(id, maxNum + 1, String(challenge_date), String(title), JSON.stringify(question_ids), Number(round_time));
  logAdminAction(req.authUser!, 'upsert_daily_challenge', 'daily_challenges', id, { challenge_date, title });
  res.json({ id });
});

// ==================== DUO: Generated Answers, AI Jobs & Reported Answers ====================

adminRouter.get('/questions/:id/generated-answers', (req, res) => {
  const answers = db
    .prepare(`SELECT * FROM generated_answers WHERE question_id = ? ORDER BY rarity_score ASC, normalized_answer ASC`)
    .all(req.params.id)
    .map((r: any) => ({
      ...r,
      is_manual: Boolean(r.is_manual),
      alternative_spellings: safeJsonParse(r.alternative_spellings, []),
    }));

  const stats = db
    .prepare(`SELECT * FROM rarity_statistics WHERE question_id = ? ORDER BY unique_players DESC LIMIT 50`)
    .all(req.params.id);

  const jobs = db
    .prepare(`SELECT * FROM ai_generation_jobs WHERE question_id = ? ORDER BY created_at DESC LIMIT 10`)
    .all(req.params.id);

  res.json({ answers, stats, jobs });
});

adminRouter.post('/questions/:id/generate-answers', (req, res) => {
  const forceRegenerate = Boolean(req.body?.regenerate);
  const job = enqueueAnswerGenerationJob(req.params.id, forceRegenerate);
  logAdminAction(req.authUser!, forceRegenerate ? 'regenerate_answers' : 'generate_answers', 'questions', req.params.id, job);
  res.json({ job });
});

adminRouter.post('/questions/:id/generated-answers', (req, res) => {
  const { normalized_answer, explanation = '', rarity_score = 50, alternative_spellings = [] } = req.body ?? {};
  if (!normalized_answer || !String(normalized_answer).trim()) {
    res.status(400).json({ error: 'normalized_answer is required.' });
    return;
  }
  const clean = toTitleCase(String(normalized_answer).trim());
  const eq = canonicalizeText(clean);
  const clampedRarity = Math.max(0, Math.min(100, Math.round(Number(rarity_score))));
  const tier = mapScoreToTier(clampedRarity, getScoringConfig());
  const id = uuid();

  db.prepare(`
    INSERT INTO generated_answers (
      id, question_id, original_answer, normalized_answer, equivalence_group,
      explanation, rarity_score, rarity_category, confidence, alternative_spellings, status, is_manual
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1.0, ?, 'approved', 1)
    ON CONFLICT(question_id, equivalence_group) DO UPDATE SET
      normalized_answer = excluded.normalized_answer,
      explanation = excluded.explanation,
      rarity_score = excluded.rarity_score,
      rarity_category = excluded.rarity_category,
      alternative_spellings = excluded.alternative_spellings,
      status = 'approved',
      is_manual = 1,
      updated_at = datetime('now')
  `).run(
    id,
    req.params.id,
    clean,
    clean,
    eq,
    String(explanation),
    clampedRarity,
    tier.label,
    JSON.stringify(Array.isArray(alternative_spellings) ? alternative_spellings : [])
  );

  logAdminAction(req.authUser!, 'add_manual_answer', 'generated_answers', id, { questionId: req.params.id, clean });
  res.json({ id });
});

adminRouter.patch('/generated-answers/:answerId', (req, res) => {
  const existing = db.prepare(`SELECT * FROM generated_answers WHERE id = ?`).get(req.params.answerId) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Generated answer not found.' });
    return;
  }
  const b = req.body ?? {};
  const nextRarity =
    b.rarity_score !== undefined
      ? Math.max(0, Math.min(100, Math.round(Number(b.rarity_score))))
      : Number(existing.rarity_score);
  const tier = mapScoreToTier(nextRarity, getScoringConfig());
  const nextNorm = b.normalized_answer ? String(b.normalized_answer).trim() : String(existing.normalized_answer);
  const nextStatus = ['approved', 'pending', 'rejected'].includes(b.status) ? String(b.status) : String(existing.status);

  db.prepare(`
    UPDATE generated_answers
    SET normalized_answer = ?,
        explanation = ?,
        rarity_score = ?,
        rarity_category = ?,
        status = ?,
        alternative_spellings = ?,
        is_manual = 1,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(
    nextNorm,
    b.explanation !== undefined ? String(b.explanation) : String(existing.explanation ?? ''),
    nextRarity,
    tier.label,
    nextStatus,
    b.alternative_spellings !== undefined ? JSON.stringify(b.alternative_spellings) : String(existing.alternative_spellings),
    req.params.answerId
  );

  logAdminAction(req.authUser!, 'update_generated_answer', 'generated_answers', req.params.answerId, {
    nextRarity,
    nextStatus,
  });
  res.json({ ok: true });
});

adminRouter.delete('/generated-answers/:answerId', (req, res) => {
  db.prepare(`DELETE FROM generated_answers WHERE id = ?`).run(req.params.answerId);
  logAdminAction(req.authUser!, 'delete_generated_answer', 'generated_answers', req.params.answerId);
  res.json({ ok: true });
});

adminRouter.get('/ai/monitor-summary', (_req, res) => {
  const generatedTotal = (db.prepare(`SELECT COUNT(*) as c FROM generated_answers`).get() as { c: number }).c;
  const dynamicEvaluated = (
    db.prepare(`SELECT COUNT(*) as c FROM answer_evaluations WHERE was_generated = 0`).get() as { c: number }
  ).c;
  const avgConfidenceRow = db
    .prepare(`SELECT AVG(confidence) as avg_c FROM answer_evaluations`)
    .get() as { avg_c: number | null };
  const cachedRow = db
    .prepare(`SELECT COUNT(*) as c, COALESCE(SUM(hit_count), 0) as hits FROM ai_evaluation_cache`)
    .get() as { c: number; hits: number };
  const failedJobsCount = (
    db.prepare(`SELECT COUNT(*) as c FROM ai_generation_jobs WHERE status = 'failed'`).get() as { c: number }
  ).c;

  const jobs = db
    .prepare(`
      SELECT aj.*, q.prompt as question_prompt
      FROM ai_generation_jobs aj
      LEFT JOIN questions q ON q.id = aj.question_id
      ORDER BY aj.created_at DESC
      LIMIT 30
    `)
    .all();

  res.json({
    summary: {
      generatedTotal,
      dynamicEvaluated,
      avgConfidence: Math.round(Number(avgConfidenceRow?.avg_c ?? 0.88) * 100),
      cachedCount: cachedRow.c,
      cacheHits: cachedRow.hits,
      failedJobsCount,
    },
    jobs,
  });
});

adminRouter.post('/ai/jobs/:jobId/retry', (req, res) => {
  const job = db.prepare(`SELECT question_id FROM ai_generation_jobs WHERE id = ?`).get(req.params.jobId) as
    | { question_id: string }
    | undefined;
  if (!job) {
    res.status(404).json({ error: 'Job not found.' });
    return;
  }
  const next = enqueueAnswerGenerationJob(job.question_id, false);
  res.json({ job: next });
});

adminRouter.get('/reports', (_req, res) => {
  const reports = db
    .prepare(`
      SELECT r.*, q.prompt as question_prompt
      FROM reported_answers r
      LEFT JOIN questions q ON q.id = r.question_id
      ORDER BY r.created_at DESC
      LIMIT 100
    `)
    .all();
  res.json({ reports });
});

adminRouter.patch('/reports/:id', (req, res) => {
  const { status } = req.body ?? {};
  if (!['open', 'resolved', 'dismissed'].includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  db.prepare(`UPDATE reported_answers SET status = ? WHERE id = ?`).run(status, req.params.id);
  logAdminAction(req.authUser!, 'update_report', 'reported_answers', req.params.id, { status });
  res.json({ ok: true });
});
