import { Router } from 'express';
import { db, safeJsonParse, uuid } from '../db.js';
import { optionalAuth } from '../auth.js';
import { gameManager } from '../game.js';
import { generateQuestionsWithAI } from '../ai.js';
import { enqueueAnswerGenerationJob } from '../ai-jobs.js';
import { isInappropriateContent } from '../validation.js';
import { getGroupForCategorySlug } from '../expanded-topics.js';

export const publicRouter = Router();

publicRouter.use(optionalAuth);

function checkPlayAllowed(req: Parameters<typeof optionalAuth>[0]): string | null {
  const ws = db.prepare(`SELECT feature_flags FROM website_settings WHERE id = 'default'`).get() as
    | { feature_flags: string }
    | undefined;
  const flags = safeJsonParse<Record<string, boolean>>(ws?.feature_flags, {});
  const isDev = Boolean(req.authUser?.roles.some((r) => r === 'developer' || r === 'admin'));
  if (flags.maintenanceMode && !isDev) {
    return 'DUO is currently undergoing maintenance. Please check back shortly!';
  }
  if (flags.requireAccount && !req.authUser) {
    return 'An account is currently required to play.';
  }
  return null;
}

publicRouter.get('/bootstrap', (req, res) => {
  const ws = db.prepare(`SELECT * FROM website_settings WHERE id = 'default'`).get() as Record<string, unknown> | undefined;
  const ss = db.prepare(`SELECT * FROM scoring_settings WHERE id = 'default'`).get() as Record<string, unknown> | undefined;
  const rawCategories = db
    .prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM questions q WHERE q.category_id = c.id AND q.is_enabled = 1 AND q.deleted_at IS NULL) as question_count,
        (SELECT q.prompt FROM questions q WHERE q.category_id = c.id AND q.is_enabled = 1 AND q.deleted_at IS NULL LIMIT 1) as example_question
      FROM question_categories c
      WHERE c.is_enabled = 1
      ORDER BY c.sort_order ASC, c.name ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const categories = rawCategories.map((c) => ({
    ...c,
    groupName: getGroupForCategorySlug(String(c.slug || '')),
    questionCount: Number(c.question_count ?? 0),
    exampleQuestion: String(c.example_question ?? ''),
  }));
  const achievements = db.prepare(`SELECT * FROM achievements ORDER BY category, threshold`).all();

  const websiteSettings = ws
    ? {
        site_title: ws.site_title,
        tagline: ws.tagline,
        logo_text: ws.logo_text,
        logo_url: ws.logo_url,
        theme_colors: safeJsonParse(String(ws.theme_colors), {}),
        fonts: safeJsonParse(String(ws.fonts), {}),
        background_style: ws.background_style,
        button_labels: safeJsonParse(String(ws.button_labels), {}),
        navigation_config: safeJsonParse(String(ws.navigation_config), {}),
        feature_flags: safeJsonParse(String(ws.feature_flags), {}),
        announcement_banner: ws.announcement_banner,
        max_players_per_room: ws.max_players_per_room,
        default_timer_seconds: ws.default_timer_seconds,
        default_round_count: ws.default_round_count,
        ai_provider: ws.ai_provider,
        ai_model: ws.ai_model,
      }
    : null;

  const scoringSettings = ss
    ? {
        ai_enabled: Boolean(ss.ai_enabled),
        fallback_enabled: Boolean(ss.fallback_enabled),
        global_multiplier: Number(ss.global_multiplier),
        duplicate_rule: ss.duplicate_rule,
        top_shelf_bonus: Number(ss.top_shelf_bonus),
        tiers: safeJsonParse(String(ss.tiers), []),
      }
    : null;

  res.json({
    websiteSettings,
    scoringSettings,
    categories,
    achievements,
    onlineStats: gameManager.getOnlineStats(),
    user: req.authUser ?? null,
  });
});

publicRouter.get('/rooms/open', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT r.id, r.code, r.mode, r.settings, r.created_at,
        (SELECT nickname FROM room_players rp WHERE rp.room_id = r.id AND rp.is_host = 1 LIMIT 1) as host_nickname,
        (SELECT COUNT(*) FROM room_players rp WHERE rp.room_id = r.id) as player_count
      FROM rooms r
      WHERE r.visibility = 'public' AND r.status = 'lobby'
      ORDER BY r.last_activity_at DESC
      LIMIT 30
    `)
    .all() as Array<Record<string, unknown>>;

  const rooms = rows.map((r) => ({
    id: r.id,
    code: r.code,
    mode: r.mode,
    hostNickname: r.host_nickname ?? 'Host',
    playerCount: Number(r.player_count ?? 0),
    settings: safeJsonParse(String(r.settings), {}),
  }));
  res.json({ rooms });
});

publicRouter.post('/rooms/create', (req, res) => {
  const blocked = checkPlayAllowed(req);
  if (blocked) {
    res.status(403).json({ error: blocked });
    return;
  }
  const { playerToken, nickname, avatarConfig, visibility, mode } = req.body ?? {};
  if (!playerToken || typeof nickname !== 'string' || !nickname.trim()) {
    res.status(400).json({ error: 'Nickname and playerToken are required.' });
    return;
  }
  try {
    const room = gameManager.createRoom({
      playerToken: String(playerToken),
      profileId: req.authUser?.id ?? null,
      nickname: nickname.trim().slice(0, 24),
      avatarConfig: avatarConfig ?? req.authUser?.avatar_config ?? {},
      visibility: visibility === 'code_only' ? 'code_only' : 'public',
      mode: mode === 'cursed' || mode === 'one_and_done' ? mode : 'classic',
    });
    res.json({ room });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

publicRouter.post('/rooms/quickplay', (req, res) => {
  const blocked = checkPlayAllowed(req);
  if (blocked) {
    res.status(403).json({ error: blocked });
    return;
  }
  const { playerToken, nickname, avatarConfig, cursed } = req.body ?? {};
  if (!playerToken || typeof nickname !== 'string' || !nickname.trim()) {
    res.status(400).json({ error: 'Nickname and playerToken are required.' });
    return;
  }
  try {
    const room = gameManager.findOrCreateQuickPlay({
      playerToken: String(playerToken),
      profileId: req.authUser?.id ?? null,
      nickname: nickname.trim().slice(0, 24),
      avatarConfig: avatarConfig ?? req.authUser?.avatar_config ?? {},
      cursed: Boolean(cursed),
    });
    res.json({ room });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

publicRouter.post('/rooms/join', (req, res) => {
  const blocked = checkPlayAllowed(req);
  if (blocked) {
    res.status(403).json({ error: blocked });
    return;
  }
  const { code, playerToken, nickname, avatarConfig } = req.body ?? {};
  if (!code || !playerToken || typeof nickname !== 'string' || !nickname.trim()) {
    res.status(400).json({ error: 'Room code and nickname are required.' });
    return;
  }
  try {
    const room = gameManager.joinRoom({
      code: String(code),
      playerToken: String(playerToken),
      profileId: req.authUser?.id ?? null,
      nickname: nickname.trim().slice(0, 24),
      avatarConfig: avatarConfig ?? req.authUser?.avatar_config ?? {},
    });
    res.json({ room });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

publicRouter.get('/rooms/:code', (req, res) => {
  const viewerToken = String(req.query.playerToken ?? '');
  const room = gameManager.buildSnapshot(req.params.code, viewerToken);
  if (!room) {
    res.status(404).json({ error: 'Room not found or expired.' });
    return;
  }
  res.json({ room });
});

publicRouter.post('/rooms/:code/leave', (req, res) => {
  const { playerToken } = req.body ?? {};
  if (playerToken) {
    gameManager.leaveRoom(req.params.code, String(playerToken));
  }
  res.json({ ok: true });
});

publicRouter.patch('/rooms/:code/settings', (req, res) => {
  const { playerToken, ...patch } = req.body ?? {};
  if (!playerToken) {
    res.status(400).json({ error: 'playerToken required.' });
    return;
  }
  try {
    const room = gameManager.updateSettings(req.params.code, String(playerToken), patch);
    res.json({ room });
  } catch (err) {
    res.status(403).json({ error: (err as Error).message });
  }
});

publicRouter.post('/rooms/:code/start', (req, res) => {
  const { playerToken } = req.body ?? {};
  try {
    gameManager.startGame(req.params.code, String(playerToken ?? ''));
    res.json({ ok: true });
  } catch (err) {
    res.status(403).json({ error: (err as Error).message });
  }
});

publicRouter.post('/rooms/:code/answer', async (req, res) => {
  const { playerToken, answer } = req.body ?? {};
  const result = await gameManager.submitAnswer(req.params.code, String(playerToken ?? ''), String(answer ?? ''));
  if (!result.accepted) {
    res.status(400).json({ error: result.reason, ...result });
    return;
  }
  res.json(result);
});

publicRouter.post('/rooms/:code/kick-player', (req, res) => {
  const { playerToken, targetPlayerToken } = req.body ?? {};
  try {
    gameManager.hostKickPlayer(req.params.code, String(playerToken ?? ''), String(targetPlayerToken ?? ''));
    res.json({ ok: true });
  } catch (err) {
    res.status(403).json({ error: (err as Error).message });
  }
});

publicRouter.post('/rooms/:code/vote-kick', (req, res) => {
  const { playerToken, targetPlayerToken } = req.body ?? {};
  try {
    const result = gameManager.voteKickPlayer(req.params.code, String(playerToken ?? ''), String(targetPlayerToken ?? ''));
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

publicRouter.post('/rooms/:code/team', (req, res) => {
  const { playerToken, team } = req.body ?? {};
  gameManager.setPlayerTeam(req.params.code, String(playerToken ?? ''), team === 'nebula' ? 'nebula' : 'nova');
  res.json({ ok: true });
});

publicRouter.post('/rooms/:code/end-match', (req, res) => {
  const { playerToken } = req.body ?? {};
  try {
    gameManager.endMatchEarly(req.params.code, String(playerToken ?? ''));
    res.json({ ok: true });
  } catch (err) {
    res.status(403).json({ error: (err as Error).message });
  }
});

// Host Custom Topic Creation (generates questions + triggers background AI answers!)
publicRouter.post('/rooms/:code/custom-topic', async (req, res) => {
  const { playerToken, name, description = '', exampleQuestion = '', difficulty = 'medium', familyFriendly = true } = req.body ?? {};
  const roomRow = db
    .prepare(`SELECT host_player_id FROM rooms WHERE code = ? AND status != 'closed'`)
    .get(req.params.code.trim().toUpperCase()) as { host_player_id: string } | undefined;
  if (!roomRow) {
    res.status(404).json({ error: 'Room not found.' });
    return;
  }
  if (!playerToken || roomRow.host_player_id !== String(playerToken)) {
    res.status(403).json({ error: 'Only the room host can create custom topics.' });
    return;
  }
  if (!name || typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ error: 'Topic name is required.' });
    return;
  }
  if (familyFriendly && (isInappropriateContent(name) || isInappropriateContent(String(exampleQuestion)))) {
    res.status(400).json({ error: 'Topic blocked by Family-Friendly content moderation.' });
    return;
  }

  const catId = uuid();
  const slug = `custom-${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}-${catId.slice(0, 4)}`;
  db.prepare(`
    INSERT INTO question_categories (id, slug, name, description, icon, color, is_enabled, sort_order)
    VALUES (?, ?, ?, ?, 'sparkles', '#9B7BFF', 1, 900)
  `).run(catId, slug, name.trim().slice(0, 40), String(description || `Custom topic: ${name.trim()}`).slice(0, 140));

  const createdIds: string[] = [];
  if (exampleQuestion && String(exampleQuestion).trim()) {
    const qId = uuid();
    db.prepare(`
      INSERT INTO questions (id, category_id, prompt, hint, difficulty, tags, is_enabled, family_friendly)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `).run(qId, catId, String(exampleQuestion).trim(), name.trim(), difficulty, JSON.stringify(['custom', name.trim().toLowerCase()]), familyFriendly ? 1 : 0);
    createdIds.push(qId);
    enqueueAnswerGenerationJob(qId, false);
  }

  const aiDrafts = await generateQuestionsWithAI({
    categoryName: name.trim(),
    count: 4,
    difficulty: ['easy', 'medium', 'hard', 'niche'].includes(difficulty) ? difficulty : 'medium',
    style: familyFriendly ? 'family-friendly creative' : 'creative',
  });

  for (const d of aiDrafts) {
    if (!d.prompt) continue;
    const qId = uuid();
    db.prepare(`
      INSERT INTO questions (id, category_id, prompt, hint, rules_note, difficulty, tags, is_enabled, family_friendly, sample_common_answers, sample_rare_answers)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `).run(
      qId,
      catId,
      d.prompt,
      d.hint,
      d.rules_note,
      d.difficulty,
      JSON.stringify(['custom', ...d.tags]),
      familyFriendly ? 1 : 0,
      JSON.stringify(d.sample_common_answers),
      JSON.stringify(d.sample_rare_answers)
    );
    createdIds.push(qId);
    enqueueAnswerGenerationJob(qId, false);
  }

  gameManager.broadcastGlobalEvent({ type: 'questions_updated', action: 'custom_topic', categoryId: catId });
  res.json({
    category: {
      id: catId,
      slug,
      name: name.trim().slice(0, 40),
      description: String(description || `Custom topic: ${name.trim()}`).slice(0, 140),
      color: '#9B7BFF',
      groupName: 'Custom Packs',
      exampleQuestion: exampleQuestion || aiDrafts[0]?.prompt || '',
      questionCount: createdIds.length,
    },
  });
});

publicRouter.post('/rooms/:code/done', (req, res) => {
  const { playerToken } = req.body ?? {};
  gameManager.markPlayerDone(req.params.code, String(playerToken ?? ''));
  res.json({ ok: true });
});

publicRouter.post('/rooms/:code/next', (req, res) => {
  const { playerToken } = req.body ?? {};
  try {
    gameManager.advanceRound(req.params.code, String(playerToken ?? ''));
    res.json({ ok: true });
  } catch (err) {
    res.status(403).json({ error: (err as Error).message });
  }
});

publicRouter.post('/rooms/:code/lobby', (req, res) => {
  const { playerToken } = req.body ?? {};
  try {
    gameManager.returnToLobby(req.params.code, String(playerToken ?? ''));
    res.json({ ok: true });
  } catch (err) {
    res.status(403).json({ error: (err as Error).message });
  }
});

publicRouter.post('/reports', (req, res) => {
  const { evaluationId, questionId, rawAnswer, reportedBy, reason } = req.body ?? {};
  if (!rawAnswer) {
    res.status(400).json({ error: 'rawAnswer is required.' });
    return;
  }
  db.prepare(`
    INSERT INTO reported_answers (id, evaluation_id, question_id, raw_answer, reported_by, reason, status)
    VALUES (?, ?, ?, ?, ?, ?, 'open')
  `).run(
    crypto.randomUUID(),
    evaluationId ? String(evaluationId) : null,
    questionId ? String(questionId) : null,
    String(rawAnswer).slice(0, 120),
    String(reportedBy || req.authUser?.username || 'Player').slice(0, 40),
    String(reason || 'Disputed validity or rarity').slice(0, 200)
  );
  res.json({ ok: true });
});
