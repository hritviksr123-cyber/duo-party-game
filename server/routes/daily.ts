import { Router } from 'express';
import { db, safeJsonParse, uuid } from '../db.js';
import { optionalAuth } from '../auth.js';
import { evaluateBatchForQuestion } from '../ai.js';
import { ensureDailyChallenges } from '../seed.js';

export const dailyRouter = Router();
dailyRouter.use(optionalAuth);

dailyRouter.get('/', (req, res) => {
  ensureDailyChallenges();
  const dateParam = typeof req.query.date === 'string' ? req.query.date : new Date().toISOString().slice(0, 10);
  const playerToken = typeof req.query.playerToken === 'string' ? req.query.playerToken : '';

  const challenge = db
    .prepare(`SELECT * FROM daily_challenges WHERE challenge_date = ? AND is_active = 1`)
    .get(dateParam) as Record<string, unknown> | undefined;

  const archive = db
    .prepare(`
      SELECT id, challenge_number, challenge_date, title,
        (SELECT COUNT(*) FROM daily_challenge_results dcr WHERE dcr.challenge_id = daily_challenges.id) as participants
      FROM daily_challenges
      WHERE is_active = 1
      ORDER BY challenge_date DESC
      LIMIT 14
    `)
    .all() as Array<Record<string, unknown>>;

  const myHistory = playerToken
    ? (
        db
          .prepare(`SELECT challenge_id, total_score, highest_rarity, completed_at FROM daily_challenge_results WHERE player_token = ?`)
          .all(playerToken) as Array<{ challenge_id: string; total_score: number; highest_rarity: number; completed_at: string }>
      )
    : [];
  const historyMap = new Map(myHistory.map((h) => [h.challenge_id, h]));

  if (!challenge) {
    res.json({
      challenge: null,
      archive: archive.map((a) => ({ ...a, completed: historyMap.get(String(a.id)) ?? null })),
    });
    return;
  }

  const qIds = safeJsonParse<string[]>(String(challenge.question_ids), []);
  const questions = qIds
    .map((qId) =>
      db
        .prepare(`
          SELECT q.id, q.prompt, q.hint, q.rules_note, c.name as category_name, c.color as category_color
          FROM questions q
          JOIN question_categories c ON c.id = q.category_id
          WHERE q.id = ?
        `)
        .get(qId)
    )
    .filter(Boolean);

  const leaderboard = db
    .prepare(`
      SELECT nickname, total_score, highest_rarity, completed_at, player_token
      FROM daily_challenge_results
      WHERE challenge_id = ?
      ORDER BY total_score DESC, highest_rarity DESC, completed_at ASC
      LIMIT 25
    `)
    .all(String(challenge.id)) as Array<Record<string, unknown>>;

  const totalBrewers = (
    db.prepare(`SELECT COUNT(*) as c FROM daily_challenge_results WHERE challenge_id = ?`).get(String(challenge.id)) as { c: number }
  ).c;

  const myResultRow = playerToken
    ? (db
        .prepare(`SELECT * FROM daily_challenge_results WHERE challenge_id = ? AND player_token = ?`)
        .get(String(challenge.id), playerToken) as Record<string, unknown> | undefined)
    : undefined;

  const now = new Date();
  const nextMidnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));

  res.json({
    challenge: {
      id: challenge.id,
      challengeNumber: challenge.challenge_number,
      challengeDate: challenge.challenge_date,
      title: challenge.title,
      roundTime: challenge.round_time,
      questions,
      totalBrewers,
    },
    leaderboard,
    myResult: myResultRow
      ? {
          totalScore: Number(myResultRow.total_score),
          highestRarity: Number(myResultRow.highest_rarity),
          answersSummary: safeJsonParse(String(myResultRow.answers_summary), []),
          completedAt: myResultRow.completed_at,
          percentile: computePercentile(String(challenge.id), Number(myResultRow.total_score)),
        }
      : null,
    nextResetMs: Math.max(0, nextMidnight.getTime() - now.getTime()),
    archive: archive.map((a) => ({ ...a, completed: historyMap.get(String(a.id)) ?? null })),
  });
});

function computePercentile(challengeId: string, myScore: number): number {
  const total = (
    db.prepare(`SELECT COUNT(*) as c FROM daily_challenge_results WHERE challenge_id = ?`).get(challengeId) as { c: number }
  ).c;
  if (total <= 1) return 100;
  const beaten = (
    db
      .prepare(`SELECT COUNT(*) as c FROM daily_challenge_results WHERE challenge_id = ? AND total_score < ?`)
      .get(challengeId, myScore) as { c: number }
  ).c;
  return Math.round((beaten / (total - 1)) * 100);
}

dailyRouter.post('/submit', async (req, res) => {
  const { challengeId, playerToken, nickname, rounds } = req.body ?? {};
  if (!challengeId || !playerToken || !Array.isArray(rounds)) {
    res.status(400).json({ error: 'challengeId, playerToken, and rounds are required.' });
    return;
  }

  const challenge = db.prepare(`SELECT * FROM daily_challenges WHERE id = ?`).get(String(challengeId)) as
    | Record<string, unknown>
    | undefined;
  if (!challenge) {
    res.status(404).json({ error: 'Daily challenge not found.' });
    return;
  }

  const existing = db
    .prepare(`SELECT * FROM daily_challenge_results WHERE challenge_id = ? AND player_token = ?`)
    .get(String(challenge.id), String(playerToken)) as Record<string, unknown> | undefined;
  if (existing) {
    res.json({
      alreadyCompleted: true,
      result: {
        totalScore: Number(existing.total_score),
        highestRarity: Number(existing.highest_rarity),
        answersSummary: safeJsonParse(String(existing.answers_summary), []),
        percentile: computePercentile(String(challenge.id), Number(existing.total_score)),
      },
    });
    return;
  }

  const cleanNick = typeof nickname === 'string' && nickname.trim() ? nickname.trim().slice(0, 24) : 'Player';
  const summaryRounds = [];
  let totalScore = 0;
  let highestRarity = 0;

  for (const r of rounds as Array<{ questionId: string; answers: string[] }>) {
    const q = db
      .prepare(`
        SELECT q.*, c.name as category_name
        FROM questions q
        JOIN question_categories c ON c.id = q.category_id
        WHERE q.id = ?
      `)
      .get(String(r.questionId)) as Record<string, unknown> | undefined;
    if (!q) continue;

    const cleanAnswers = Array.isArray(r.answers)
      ? r.answers.map((a) => String(a).trim()).filter(Boolean).slice(0, 5)
      : [];

    const evals = cleanAnswers.length
      ? await evaluateBatchForQuestion(
          {
            id: String(q.id),
            prompt: String(q.prompt),
            hint: String(q.hint ?? ''),
            rules_note: String(q.rules_note ?? ''),
            categoryName: String(q.category_name ?? 'General'),
            sample_common_answers: safeJsonParse<string[]>(String(q.sample_common_answers), []),
            sample_rare_answers: safeJsonParse<string[]>(String(q.sample_rare_answers), []),
          },
          cleanAnswers.map((raw) => ({ playerToken: String(playerToken), nickname: cleanNick, rawAnswer: raw }))
        )
      : [];

    const seenGroups = new Set<string>();
    const dedupedEvals = evals.map((ev) => {
      if (!ev.valid) {
        return { ...ev, points: 0, is_duplicate: false };
      }
      if (seenGroups.has(ev.equivalence_group)) {
        return {
          ...ev,
          points: 0,
          is_duplicate: true,
          explanation: `Duplicate of "${ev.normalized_answer}" already submitted this round.`,
        };
      }
      seenGroups.add(ev.equivalence_group);
      totalScore += ev.base_points;
      if (ev.rarity_score > highestRarity) highestRarity = ev.rarity_score;
      return { ...ev, points: ev.base_points, is_duplicate: false };
    });

    summaryRounds.push({
      questionId: String(q.id),
      prompt: String(q.prompt),
      evaluations: dedupedEvals,
    });
  }

  db.prepare(`
    INSERT INTO daily_challenge_results (id, challenge_id, player_token, profile_id, nickname, total_score, answers_summary, highest_rarity)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uuid(),
    String(challenge.id),
    String(playerToken),
    req.authUser?.id ?? null,
    cleanNick,
    totalScore,
    JSON.stringify(summaryRounds),
    highestRarity
  );

  if (req.authUser?.id) {
    updateDailyStreak(req.authUser.id, String(challenge.challenge_date));
  }

  const percentile = computePercentile(String(challenge.id), totalScore);
  const leaderboard = db
    .prepare(`
      SELECT nickname, total_score, highest_rarity, completed_at, player_token
      FROM daily_challenge_results
      WHERE challenge_id = ?
      ORDER BY total_score DESC, highest_rarity DESC
      LIMIT 25
    `)
    .all(String(challenge.id));

  res.json({
    result: {
      totalScore,
      highestRarity,
      answersSummary: summaryRounds,
      percentile,
    },
    leaderboard,
  });
});

function updateDailyStreak(profileId: string, challengeDate: string): void {
  db.prepare(`INSERT OR IGNORE INTO player_statistics (profile_id) VALUES (?)`).run(profileId);
  const stats = db
    .prepare(`SELECT daily_streak, best_daily_streak, last_daily_date FROM player_statistics WHERE profile_id = ?`)
    .get(profileId) as { daily_streak: number; best_daily_streak: number; last_daily_date: string | null };

  let nextStreak = 1;
  if (stats.last_daily_date) {
    const prev = new Date(stats.last_daily_date + 'T00:00:00Z');
    const curr = new Date(challengeDate + 'T00:00:00Z');
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / (86400 * 1000));
    if (diffDays === 1) nextStreak = stats.daily_streak + 1;
    else if (diffDays === 0) nextStreak = stats.daily_streak;
  }
  const bestStreak = Math.max(stats.best_daily_streak, nextStreak);
  db.prepare(`
    UPDATE player_statistics
    SET daily_streak = ?, best_daily_streak = ?, last_daily_date = ?, updated_at = datetime('now')
    WHERE profile_id = ?
  `).run(nextStreak, bestStreak, challengeDate, profileId);

  if (nextStreak >= 3) {
    const ach = db.prepare(`SELECT id FROM achievements WHERE slug = 'daily_streak_3'`).get() as { id: string } | undefined;
    if (ach) {
      db.prepare(`INSERT OR IGNORE INTO player_achievements (id, profile_id, achievement_id) VALUES (?, ?, ?)`).run(
        uuid(),
        profileId,
        ach.id
      );
    }
  }
}
