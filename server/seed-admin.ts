import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db, uuid, initSchema } from './db.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD?.trim();

if (!email || !password) {
  console.error('Error: Please set ADMIN_EMAIL and ADMIN_PASSWORD in your environment or .env file.');
  process.exit(1);
}

initSchema();

const existing = db.prepare('SELECT id FROM profiles WHERE email = ?').get(email) as { id: string } | undefined;
const hash = bcrypt.hashSync(password, 10);
let userId: string;

if (existing) {
  userId = existing.id;
  db.prepare('UPDATE profiles SET password_hash = ?, status = ?, updated_at = datetime(\'now\') WHERE id = ?').run(hash, 'active', userId);
} else {
  userId = uuid();
  const username = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '') || 'developer';
  db.prepare('INSERT INTO profiles (id, email, username, password_hash, status, is_guest) VALUES (?, ?, ?, ?, \'active\', 0)').run(
    userId,
    email,
    username,
    hash
  );
  db.prepare('INSERT OR IGNORE INTO player_statistics (profile_id) VALUES (?)').run(userId);
}

db.prepare(`INSERT OR IGNORE INTO user_roles (id, user_id, role) VALUES (?, ?, 'developer')`).run(uuid(), userId);
db.prepare(`INSERT OR IGNORE INTO user_roles (id, user_id, role) VALUES (?, ?, 'admin')`).run(uuid(), userId);

console.log(`Developer account provisioned for ${email} (id: ${userId}).`);
