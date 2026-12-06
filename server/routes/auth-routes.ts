import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { db, safeJsonParse, uuid } from '../db.js';
import { requireAuth, optionalAuth, signAuthToken, loadUserById } from '../auth.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

authRouter.post('/register', authLimiter, (req, res) => {
  const { email, username, password, avatarConfig } = req.body ?? {};
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanUser = typeof username === 'string' ? username.trim() : '';

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Valid email address is required.' });
    return;
  }
  if (!cleanUser || cleanUser.length < 2 || cleanUser.length > 24) {
    res.status(400).json({ error: 'Username must be between 2 and 24 characters.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }

  const existing = db.prepare(`SELECT id FROM profiles WHERE email = ? OR lower(username) = lower(?)`).get(cleanEmail, cleanUser);
  if (existing) {
    res.status(409).json({ error: 'Email or username is already registered.' });
    return;
  }

  const id = uuid();
  const hash = bcrypt.hashSync(password, 10);
  db.prepare(`
    INSERT INTO profiles (id, email, username, password_hash, avatar_config, status, is_guest)
    VALUES (?, ?, ?, ?, ?, 'active', 0)
  `).run(
    id,
    cleanEmail,
    cleanUser,
    hash,
    JSON.stringify(
      avatarConfig ?? { species: 'cat', fur: 'lavender', eyes: 'gold', hat: 'none', top: 'none', flourish: 'none', tag: 'none' }
    )
  );
  // Public registration NEVER assigns developer or admin roles!
  db.prepare(`INSERT INTO user_roles (id, user_id, role) VALUES (?, ?, 'player')`).run(uuid(), id);
  db.prepare(`INSERT INTO player_statistics (profile_id) VALUES (?)`).run(id);

  const token = signAuthToken(id);
  res.cookie('hexed_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 3600 * 1000,
  });

  res.json({ user: loadUserById(id), token });
});

authRouter.post('/login', authLimiter, (req, res) => {
  const { identifier, email, password } = req.body ?? {};
  const loginKey = String(identifier ?? email ?? '').trim().toLowerCase();
  if (!loginKey || typeof password !== 'string') {
    res.status(400).json({ error: 'Email/username and password are required.' });
    return;
  }

  const row = db
    .prepare(`SELECT id, password_hash, status, ban_reason FROM profiles WHERE lower(email) = ? OR lower(username) = ?`)
    .get(loginKey, loginKey) as
    | { id: string; password_hash: string | null; status: string; ban_reason: string | null }
    | undefined;

  if (!row || !row.password_hash || !bcrypt.compareSync(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }

  if (row.status !== 'active') {
    res.status(403).json({ error: `Account is ${row.status}${row.ban_reason ? `: ${row.ban_reason}` : '.'}` });
    return;
  }

  const token = signAuthToken(row.id);
  res.cookie('hexed_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 3600 * 1000,
  });

  res.json({ user: loadUserById(row.id), token });
});

authRouter.post('/dev-login', authLimiter, (req, res) => {
  const { email, password } = req.body ?? {};
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  if (!cleanEmail || typeof password !== 'string') {
    res.status(400).json({ error: 'Developer email and password are required.' });
    return;
  }

  const row = db
    .prepare(`SELECT id, password_hash, status FROM profiles WHERE lower(email) = ?`)
    .get(cleanEmail) as { id: string; password_hash: string | null; status: string } | undefined;

  if (!row || !row.password_hash || !bcrypt.compareSync(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid developer credentials.' });
    return;
  }

  if (row.status !== 'active') {
    res.status(403).json({ error: `Account is ${row.status}.` });
    return;
  }

  const user = loadUserById(row.id);
  const isDev = Boolean(user?.roles.some((r) => r === 'developer' || r === 'admin'));
  if (!isDev) {
    res.status(403).json({ error: 'Access denied: This account does not have developer permissions.' });
    return;
  }

  const token = signAuthToken(row.id);
  res.cookie('hexed_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 3600 * 1000,
  });

  res.json({ user, token });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie('hexed_token');
  res.json({ ok: true });
});

authRouter.get('/me', optionalAuth, (req, res) => {
  if (!req.authUser) {
    res.json({ user: null });
    return;
  }
  const stats = db.prepare(`SELECT * FROM player_statistics WHERE profile_id = ?`).get(req.authUser.id);
  const unlocked = db
    .prepare(`
      SELECT a.*, pa.unlocked_at FROM player_achievements pa
      JOIN achievements a ON a.id = pa.achievement_id
      WHERE pa.profile_id = ?
      ORDER BY pa.unlocked_at DESC
    `)
    .all(req.authUser.id);

  const recentGames = db
    .prepare(`
      SELECT gs.id, gs.mode, gs.total_rounds, gs.started_at, gs.ended_at,
        MAX(s.total_after_round) as final_score,
        (gs.winner_player_id = s.player_token) as won
      FROM scores s
      JOIN game_sessions gs ON gs.id = s.session_id
      WHERE s.profile_id = ?
      GROUP BY gs.id
      ORDER BY gs.started_at DESC
      LIMIT 15
    `)
    .all(req.authUser.id);

  res.json({
    user: req.authUser,
    stats: stats ?? null,
    achievements: unlocked,
    recentGames,
  });
});

authRouter.patch('/profile', requireAuth, (req, res) => {
  const user = req.authUser!;
  const { username, avatar_config, preferences } = req.body ?? {};
  let nextUsername = user.username;

  if (typeof username === 'string' && username.trim()) {
    const clean = username.trim().slice(0, 24);
    const conflict = db
      .prepare(`SELECT id FROM profiles WHERE lower(username) = lower(?) AND id != ?`)
      .get(clean, user.id);
    if (conflict) {
      res.status(409).json({ error: 'Username already taken.' });
      return;
    }
    nextUsername = clean;
  }

  const nextAvatar = avatar_config ? { ...user.avatar_config, ...avatar_config } : user.avatar_config;
  const nextPrefs = preferences ? { ...user.preferences, ...preferences } : user.preferences;

  db.prepare(`
    UPDATE profiles
    SET username = ?, avatar_config = ?, preferences = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(nextUsername, JSON.stringify(nextAvatar), JSON.stringify(nextPrefs), user.id);

  res.json({ user: loadUserById(user.id) });
});
