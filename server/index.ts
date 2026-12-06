import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { WebSocketServer } from 'ws';

import { seedDatabase } from './seed.js';
import { gameManager } from './game.js';
import { publicRouter } from './routes/public.js';
import { authRouter } from './routes/auth-routes.js';
import { dailyRouter } from './routes/daily.js';
import { adminRouter } from './routes/admin.js';

seedDatabase();

const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://localhost:4000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4000',
  ...(process.env.CLIENT_URL ? [process.env.CLIENT_URL] : []),
]);

const app = express();
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.has(origin)) cb(null, true);
      else cb(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

app.use('/api', publicRouter);
app.use('/api/auth', authRouter);
app.use('/api/daily', dailyRouter);
app.use('/api/admin', adminRouter);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, stats: gameManager.getOnlineStats() });
});

// Serve built frontend in production
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
gameManager.attachWebSocketServer(wss);

const port = Number(process.env.PORT || 4000);
server.listen(port, () => {
  console.log(`DUO server listening on http://localhost:${port}`);
});
