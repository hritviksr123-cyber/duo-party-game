import { WebSocket, WebSocketServer } from 'ws';
import type { IncomingMessage } from 'node:http';
import { db, safeJsonParse, uuid } from './db.js';
import { evaluateBatchForQuestion, getScoringConfig, mapScoreToTier, type EvaluatedAnswerItem, canonicalizeText } from './ai.js';
import { onAiJobUpdate } from './ai-jobs.js';

export type DuoGameMode = 'classic' | 'speed' | 'endless' | 'survival' | 'team' | 'custom' | 'one_and_done' | 'cursed';

export interface RoomSettings {
  rounds: number;
  roundTime: number;
  maxPlayers: number;
  categories: string[]; // category IDs; empty = all enabled
  maxAnswersPerRound: number; // 0 = unlimited!
  familyFriendly: boolean;
  gameMode?: DuoGameMode;
  difficulty?: 'all' | 'easy' | 'medium' | 'hard' | 'niche';
  survivalMinPoints?: number;
  scoreMultiplier?: number;
  isQuickPlay?: boolean;
}

export interface RoomPlayerState {
  playerToken: string;
  profileId: string | null;
  nickname: string;
  avatarConfig: Record<string, string>;
  isHost: boolean;
  isConnected: boolean;
  score: number;
  roundPoints: number;
  rank: number;
  rankDelta: number;
  isDoneRound: boolean;
  submittedCount: number;
  team?: 'nova' | 'nebula';
  isEliminated?: boolean;
  activeCurse?: string | null;
}

export interface RoundEvaluationResult {
  roundId: string;
  roundNumber: number;
  question: {
    id: string;
    prompt: string;
    hint: string;
    rulesNote: string;
    categoryName: string;
    categoryColor: string;
  };
  evaluations: EvaluatedAnswerItem[];
  playerRoundTotals: Array<{
    playerToken: string;
    nickname: string;
    roundPoints: number;
    bonusPoints: number;
    totalScore: number;
    unjinxedCount: number;
    jinxedCount: number;
  }>;
  topShelf: {
    playerToken: string;
    nickname: string;
    answer: string;
    points: number;
    rarityScore: number;
    bonus: number;
  } | null;
  strayCat: {
    playerToken: string;
    nickname: string;
    unjinxedCount: number;
  } | null;
}

export interface RoomSnapshot {
  id: string;
  code: string;
  status: 'lobby' | 'countdown' | 'active' | 'evaluating' | 'round_results' | 'final_results' | 'closed';
  visibility: 'public' | 'code_only' | 'locked';
  mode: DuoGameMode;
  settings: RoomSettings;
  hostPlayerId: string;
  players: RoomPlayerState[];
  teamScores?: { nova: number; nebula: number };
  currentSessionId: string | null;
  currentRound: number;
  totalRounds: number;
  countdownEndsAt: number | null;
  roundEndsAt: number | null;
  currentQuestion: {
    id: string;
    roundId: string;
    prompt: string;
    hint: string;
    rulesNote: string;
    categoryName: string;
    categoryColor: string;
  } | null;
  mySubmittedAnswers: string[];
  myLiveEvaluations: EvaluatedAnswerItem[];
  voteKicks: Record<string, { votes: number; needed: number; voters: string[] }>;
  roundResult: RoundEvaluationResult | null;
  finalSummary: {
    podium: RoomPlayerState[];
    rarestAnswer: { nickname: string; answer: string; rarityScore: number; question: string } | null;
    highestScoringAnswer: { nickname: string; answer: string; points: number; question: string } | null;
    allRounds: RoundEvaluationResult[];
  } | null;
  chat: Array<{ id: string; nickname: string; text: string; timestamp: string; system?: boolean }>;
}

interface ClientConn {
  ws: WebSocket;
  playerToken: string;
  roomCode: string | null;
}

interface ActiveRoomRuntime {
  code: string;
  countdownTimer?: NodeJS.Timeout;
  roundTimer?: NodeJS.Timeout;
  countdownEndsAt: number | null;
  roundEndsAt: number | null;
  roundStartedAt: number | null;
  currentRoundId: string | null;
  currentQuestion: RoomSnapshot['currentQuestion'];
  liveRoundEvaluations: EvaluatedAnswerItem[];
  playerRoundBaseScores: Map<string, number>;
  prevRanks: Map<string, number>;
  teams: Map<string, 'nova' | 'nebula'>;
  eliminatedPlayers: Set<string>;
  voteKicks: Map<string, Set<string>>;
  lastSubmitAt: Map<string, number>;
  lastRoundResult: RoundEvaluationResult | null;
  allRoundsResults: RoundEvaluationResult[];
  finalSummary: RoomSnapshot['finalSummary'];
  chat: RoomSnapshot['chat'];
  curses: Map<string, string>;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CURSE_TYPES = ['tiny_text', 'hidden_timer', 'blurry_box', 'swapped_keys'];

class GameManager {
  private clients = new Set<ClientConn>();
  private runtimes = new Map<string, ActiveRoomRuntime>();

  generateRoomCode(): string {
    for (let attempt = 0; attempt < 25; attempt++) {
      let code = '';
      for (let i = 0; i < 5; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      const exists = db.prepare(`SELECT id FROM rooms WHERE code = ? AND status != 'closed'`).get(code);
      if (!exists) return code;
    }
    return Math.random().toString(36).slice(2, 7).toUpperCase();
  }

  getOnlineStats(): {
    onlinePlayers: number;
    openRooms: number;
    quickPlayPlayers: number;
    cursedQuickPlayPlayers: number;
    activeRooms: number;
  } {
    // Distinct connected tokens + active room players
    const connectedTokens = new Set<string>();
    for (const c of this.clients) {
      if (c.ws.readyState === WebSocket.OPEN) {
        connectedTokens.add(c.playerToken);
      }
    }
    const openRooms = (
      db
        .prepare(`SELECT COUNT(*) as c FROM rooms WHERE visibility = 'public' AND status = 'lobby'`)
        .get() as { c: number }
    ).c;
    const activeRooms = (
      db.prepare(`SELECT COUNT(*) as c FROM rooms WHERE status != 'closed'`).get() as { c: number }
    ).c;

    const qpCount = (
      db
        .prepare(`
          SELECT COUNT(*) as c FROM room_players rp
          JOIN rooms r ON r.id = rp.room_id
          WHERE r.status != 'closed' AND rp.is_connected = 1 AND r.mode != 'cursed'
            AND json_extract(r.settings, '$.isQuickPlay') = 1
        `)
        .get() as { c: number }
    ).c;

    const cursedQpCount = (
      db
        .prepare(`
          SELECT COUNT(*) as c FROM room_players rp
          JOIN rooms r ON r.id = rp.room_id
          WHERE r.status != 'closed' AND rp.is_connected = 1 AND r.mode = 'cursed'
            AND json_extract(r.settings, '$.isQuickPlay') = 1
        `)
        .get() as { c: number }
    ).c;

    return {
      onlinePlayers: Math.max(connectedTokens.size, 0),
      openRooms,
      quickPlayPlayers: qpCount,
      cursedQuickPlayPlayers: cursedQpCount,
      activeRooms,
    };
  }

  private getOrCreateRuntime(code: string): ActiveRoomRuntime {
    let rt = this.runtimes.get(code);
    if (!rt) {
      rt = {
        code,
        countdownEndsAt: null,
        roundEndsAt: null,
        roundStartedAt: null,
        currentRoundId: null,
        currentQuestion: null,
        liveRoundEvaluations: [],
        playerRoundBaseScores: new Map(),
        prevRanks: new Map(),
        teams: new Map(),
        eliminatedPlayers: new Set(),
        voteKicks: new Map(),
        lastSubmitAt: new Map(),
        lastRoundResult: null,
        allRoundsResults: [],
        finalSummary: null,
        chat: [],
        curses: new Map(),
      };
      this.runtimes.set(code, rt);
    }
    return rt;
  }

  getWebsiteDefaults(): { maxPlayers: number; defaultTimer: number; defaultRounds: number } {
    const ws = db
      .prepare(`SELECT max_players_per_room, default_timer_seconds, default_round_count FROM website_settings WHERE id = 'default'`)
      .get() as { max_players_per_room: number; default_timer_seconds: number; default_round_count: number } | undefined;
    return {
      maxPlayers: ws?.max_players_per_room ?? 20,
      defaultTimer: ws?.default_timer_seconds ?? 30,
      defaultRounds: ws?.default_round_count ?? 5,
    };
  }

  createRoom(params: {
    playerToken: string;
    profileId: string | null;
    nickname: string;
    avatarConfig: Record<string, string>;
    visibility?: 'public' | 'code_only';
    mode?: 'classic' | 'one_and_done' | 'cursed';
    isQuickPlay?: boolean;
  }): RoomSnapshot {
    const defaults = this.getWebsiteDefaults();
    const roomId = uuid();
    const code = this.generateRoomCode();
    const mode = params.mode ?? 'classic';
    const settings: RoomSettings = {
      rounds: defaults.defaultRounds,
      roundTime: defaults.defaultTimer,
      maxPlayers: defaults.maxPlayers,
      categories: [],
      maxAnswersPerRound: 0, // 0 = unlimited answers!
      familyFriendly: true,
      gameMode: mode,
      difficulty: 'all',
      survivalMinPoints: 300,
      scoreMultiplier: 1.0,
      isQuickPlay: Boolean(params.isQuickPlay),
    };
    const expiresAt = new Date(Date.now() + 6 * 3600 * 1000).toISOString();

    db.prepare(`
      INSERT INTO rooms (id, code, host_player_id, status, visibility, mode, settings, expires_at)
      VALUES (?, ?, ?, 'lobby', ?, ?, ?, ?)
    `).run(roomId, code, params.playerToken, params.visibility ?? 'public', mode, JSON.stringify(settings), expiresAt);

    db.prepare(`
      INSERT INTO room_players (id, room_id, player_token, profile_id, nickname, avatar_config, is_host, is_connected, score)
      VALUES (?, ?, ?, ?, ?, ?, 1, 1, 0)
    `).run(uuid(), roomId, params.playerToken, params.profileId, params.nickname, JSON.stringify(params.avatarConfig ?? {}));

    const rt = this.getOrCreateRuntime(code);
    rt.chat.push({
      id: uuid(),
      nickname: 'DUO',
      text: `${params.nickname} created the room! Share code #${code} to invite friends.`,
      timestamp: new Date().toISOString(),
      system: true,
    });

    return this.buildSnapshot(code, params.playerToken)!;
  }

  findOrCreateQuickPlay(params: {
    playerToken: string;
    profileId: string | null;
    nickname: string;
    avatarConfig: Record<string, string>;
    cursed?: boolean;
  }): RoomSnapshot {
    const targetMode = params.cursed ? 'cursed' : 'classic';
    const openQp = db
      .prepare(`
        SELECT r.code, r.settings,
          (SELECT COUNT(*) FROM room_players rp WHERE rp.room_id = r.id AND rp.is_connected = 1) as player_count
        FROM rooms r
        WHERE r.status = 'lobby' AND r.visibility = 'public' AND r.mode = ?
          AND json_extract(r.settings, '$.isQuickPlay') = 1
        ORDER BY r.created_at DESC
        LIMIT 10
      `)
      .all(targetMode) as Array<{ code: string; settings: string; player_count: number }>;

    for (const candidate of openQp) {
      const s = safeJsonParse<RoomSettings>(candidate.settings, {
        rounds: 5,
        roundTime: 30,
        maxPlayers: 20,
        categories: [],
        maxAnswersPerRound: 4,
        familyFriendly: true,
      });
      if (candidate.player_count < s.maxPlayers) {
        return this.joinRoom({
          code: candidate.code,
          playerToken: params.playerToken,
          profileId: params.profileId,
          nickname: params.nickname,
          avatarConfig: params.avatarConfig,
        });
      }
    }

    return this.createRoom({
      ...params,
      visibility: 'public',
      mode: targetMode,
      isQuickPlay: true,
    });
  }

  joinRoom(params: {
    code: string;
    playerToken: string;
    profileId: string | null;
    nickname: string;
    avatarConfig: Record<string, string>;
  }): RoomSnapshot {
    const code = params.code.trim().toUpperCase().replace(/^#/, '');
    const room = db.prepare(`SELECT * FROM rooms WHERE code = ? AND status != 'closed'`).get(code) as
      | Record<string, unknown>
      | undefined;

    if (!room) {
      throw new Error('Room not found or has expired.');
    }

    const existingPlayer = db
      .prepare(`SELECT * FROM room_players WHERE room_id = ? AND player_token = ?`)
      .get(String(room.id), params.playerToken) as Record<string, unknown> | undefined;

    if (existingPlayer) {
      db.prepare(`
        UPDATE room_players
        SET is_connected = 1, nickname = ?, avatar_config = ?, profile_id = COALESCE(?, profile_id), last_seen_at = datetime('now')
        WHERE id = ?
      `).run(params.nickname, JSON.stringify(params.avatarConfig ?? {}), params.profileId, String(existingPlayer.id));
    } else {
      if (room.visibility === 'locked') {
        throw new Error('This room is locked by the host.');
      }
      const settings = safeJsonParse<RoomSettings>(String(room.settings), {
        rounds: 5,
        roundTime: 30,
        maxPlayers: 20,
        categories: [],
        maxAnswersPerRound: 4,
        familyFriendly: true,
      });
      const currentCount = (
        db.prepare(`SELECT COUNT(*) as c FROM room_players WHERE room_id = ?`).get(String(room.id)) as { c: number }
      ).c;
      if (currentCount >= settings.maxPlayers) {
        throw new Error(`Room is full (${currentCount}/${settings.maxPlayers} players max).`);
      }

      db.prepare(`
        INSERT INTO room_players (id, room_id, player_token, profile_id, nickname, avatar_config, is_host, is_connected, score)
        VALUES (?, ?, ?, ?, ?, ?, 0, 1, 0)
      `).run(
        uuid(),
        String(room.id),
        params.playerToken,
        params.profileId,
        params.nickname,
        JSON.stringify(params.avatarConfig ?? {})
      );

      const rt = this.getOrCreateRuntime(code);
      rt.chat.push({
        id: uuid(),
        nickname: 'DUO',
        text: `${params.nickname} joined the room!`,
        timestamp: new Date().toISOString(),
        system: true,
      });
    }

    db.prepare(`UPDATE rooms SET last_activity_at = datetime('now') WHERE id = ?`).run(String(room.id));
    this.broadcastRoom(code);
    return this.buildSnapshot(code, params.playerToken)!;
  }

  leaveRoom(codeRaw: string, playerToken: string): void {
    const code = codeRaw.trim().toUpperCase();
    const room = db.prepare(`SELECT * FROM rooms WHERE code = ? AND status != 'closed'`).get(code) as
      | Record<string, unknown>
      | undefined;
    if (!room) return;

    const player = db
      .prepare(`SELECT * FROM room_players WHERE room_id = ? AND player_token = ?`)
      .get(String(room.id), playerToken) as Record<string, unknown> | undefined;
    if (!player) return;

    const wasHost = Boolean(player.is_host);
    db.prepare(`DELETE FROM room_players WHERE id = ?`).run(String(player.id));

    const rtExisting = this.runtimes.get(code);
    if (rtExisting) {
      rtExisting.voteKicks.delete(playerToken);
      for (const [targetTok, voterSet] of rtExisting.voteKicks.entries()) {
        voterSet.delete(playerToken);
        if (voterSet.size === 0) {
          rtExisting.voteKicks.delete(targetTok);
        }
      }
    }

    const remaining = db
      .prepare(`SELECT * FROM room_players WHERE room_id = ? ORDER BY joined_at ASC`)
      .all(String(room.id)) as Array<Record<string, unknown>>;

    if (remaining.length === 0) {
      this.closeRoomInternal(code, String(room.id));
      return;
    }

    if (wasHost) {
      const nextHost = remaining.find((p) => Boolean(p.is_connected)) ?? remaining[0];
      db.prepare(`UPDATE room_players SET is_host = 1 WHERE id = ?`).run(String(nextHost.id));
      db.prepare(`UPDATE rooms SET host_player_id = ? WHERE id = ?`).run(String(nextHost.player_token), String(room.id));
      const rt = this.getOrCreateRuntime(code);
      rt.chat.push({
        id: uuid(),
        nickname: 'DUO',
        text: `${player.nickname} left. ${nextHost.nickname} is now the host!`,
        timestamp: new Date().toISOString(),
        system: true,
      });
    }

    this.broadcastRoom(code);
  }

  updateSettings(
    codeRaw: string,
    playerToken: string,
    patch: Partial<RoomSettings> & { visibility?: 'public' | 'code_only' | 'locked'; mode?: DuoGameMode }
  ): RoomSnapshot {
    const code = codeRaw.trim().toUpperCase();
    const room = db.prepare(`SELECT * FROM rooms WHERE code = ? AND status != 'closed'`).get(code) as
      | Record<string, unknown>
      | undefined;
    if (!room) throw new Error('Room not found.');
    if (String(room.host_player_id) !== playerToken) {
      throw new Error('Only the room host can change game settings.');
    }
    if (room.status !== 'lobby') {
      throw new Error('Settings can only be changed in the lobby.');
    }

    const currentSettings = safeJsonParse<RoomSettings>(String(room.settings), {
      rounds: 5,
      roundTime: 30,
      maxPlayers: 20,
      categories: [],
      maxAnswersPerRound: 0,
      familyFriendly: true,
      gameMode: 'classic',
      difficulty: 'all',
      survivalMinPoints: 300,
      scoreMultiplier: 1.0,
    });
    const nextGameMode: DuoGameMode = (patch.gameMode ?? patch.mode ?? currentSettings.gameMode ?? 'classic') as DuoGameMode;
    const dbMode = ['classic', 'one_and_done', 'cursed'].includes(nextGameMode) ? nextGameMode : 'classic';
    const visibility = patch.visibility ?? (room.visibility as 'public' | 'code_only' | 'locked');

    const defaultTimeForMode = nextGameMode === 'speed' && patch.roundTime === undefined && patch.gameMode === 'speed' ? 15 : currentSettings.roundTime;

    const nextSettings: RoomSettings = {
      ...currentSettings,
      rounds: Math.max(1, Math.min(50, Number(patch.rounds ?? currentSettings.rounds))),
      roundTime: Math.max(5, Math.min(300, Number(patch.roundTime ?? defaultTimeForMode))),
      maxPlayers: Math.max(2, Math.min(50, Number(patch.maxPlayers ?? currentSettings.maxPlayers))),
      categories: Array.isArray(patch.categories) ? patch.categories : currentSettings.categories,
      maxAnswersPerRound: nextGameMode === 'one_and_done' ? 1 : 0, // Unlimited in all standard DUO modes
      familyFriendly: patch.familyFriendly !== undefined ? Boolean(patch.familyFriendly) : currentSettings.familyFriendly,
      gameMode: nextGameMode,
      difficulty: patch.difficulty ?? currentSettings.difficulty ?? 'all',
      survivalMinPoints: Math.max(0, Math.min(5000, Number(patch.survivalMinPoints ?? currentSettings.survivalMinPoints ?? 300))),
      scoreMultiplier: Math.max(0.5, Math.min(5, Number(patch.scoreMultiplier ?? currentSettings.scoreMultiplier ?? 1.0))),
      isQuickPlay: currentSettings.isQuickPlay,
    };

    db.prepare(`UPDATE rooms SET settings = ?, visibility = ?, mode = ?, last_activity_at = datetime('now') WHERE id = ?`).run(
      JSON.stringify(nextSettings),
      visibility,
      dbMode,
      String(room.id)
    );

    this.broadcastRoom(code);
    return this.buildSnapshot(code, playerToken)!;
  }

  hostKickPlayer(codeRaw: string, hostToken: string, targetToken: string): void {
    const code = codeRaw.trim().toUpperCase();
    const room = db.prepare(`SELECT host_player_id FROM rooms WHERE code = ? AND status != 'closed'`).get(code) as
      | { host_player_id: string }
      | undefined;
    if (!room) throw new Error('Room not found.');
    if (room.host_player_id !== hostToken) throw new Error('Only the room host can kick without a vote.');
    if (hostToken === targetToken) throw new Error('Host cannot kick themselves.');
    this.kickPlayerWithReason(code, targetToken, 'You were removed from the room by the host.');
  }

  voteKickPlayer(
    codeRaw: string,
    voterToken: string,
    targetToken: string
  ): { removed: boolean; votes: number; needed: number } {
    const code = codeRaw.trim().toUpperCase();
    const room = db.prepare(`SELECT id FROM rooms WHERE code = ? AND status != 'closed'`).get(code) as
      | { id: string }
      | undefined;
    if (!room) throw new Error('Room not found.');
    if (voterToken === targetToken) throw new Error('You cannot vote to kick yourself.');

    const players = db
      .prepare(`SELECT player_token, nickname, is_connected FROM room_players WHERE room_id = ?`)
      .all(room.id) as Array<{ player_token: string; nickname: string; is_connected: number }>;

    const voter = players.find((p) => p.player_token === voterToken);
    const target = players.find((p) => p.player_token === targetToken);
    if (!voter) throw new Error('You are not in this room.');
    if (!target) throw new Error('Target player is not in this room.');

    const rt = this.getOrCreateRuntime(code);
    if (!rt.voteKicks.has(targetToken)) {
      rt.voteKicks.set(targetToken, new Set());
    }
    const voters = rt.voteKicks.get(targetToken)!;
    voters.add(voterToken);

    const activeCount = Math.max(2, players.filter((p) => Boolean(p.is_connected)).length || players.length);
    const needed = Math.floor(activeCount / 2) + 1;
    const votes = voters.size;

    if (votes >= needed) {
      rt.voteKicks.delete(targetToken);
      rt.chat.push({
        id: uuid(),
        nickname: 'DUO',
        text: `${target.nickname} was removed by majority vote (${votes}/${needed}).`,
        timestamp: new Date().toISOString(),
        system: true,
      });
      this.kickPlayerWithReason(code, targetToken, `You were removed by a majority vote (${votes}/${needed}).`);
      return { removed: true, votes, needed };
    }

    rt.chat.push({
      id: uuid(),
      nickname: 'DUO',
      text: `${voter.nickname} voted to kick ${target.nickname} (${votes}/${needed} majority needed).`,
      timestamp: new Date().toISOString(),
      system: true,
    });
    this.broadcastRoom(code);
    return { removed: false, votes, needed };
  }

  private kickPlayerWithReason(code: string, targetPlayerToken: string, message: string): void {
    const rt = this.runtimes.get(code);
    rt?.voteKicks.delete(targetPlayerToken);
    for (const client of this.clients) {
      if (client.roomCode === code && client.playerToken === targetPlayerToken && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify({ type: 'kicked', message }));
        client.roomCode = null;
      }
    }
    this.leaveRoom(code, targetPlayerToken);
  }

  setPlayerTeam(codeRaw: string, playerToken: string, team: 'nova' | 'nebula'): void {
    const code = codeRaw.trim().toUpperCase();
    const rt = this.getOrCreateRuntime(code);
    rt.teams.set(playerToken, team === 'nebula' ? 'nebula' : 'nova');
    this.broadcastRoom(code);
  }

  startGame(codeRaw: string, playerToken: string): void {
    const code = codeRaw.trim().toUpperCase();
    const room = db.prepare(`SELECT * FROM rooms WHERE code = ? AND status != 'closed'`).get(code) as
      | Record<string, unknown>
      | undefined;
    if (!room) throw new Error('Room not found.');
    if (String(room.host_player_id) !== playerToken) {
      throw new Error('Only the room host can start the game.');
    }
    if (room.status !== 'lobby' && room.status !== 'final_results') {
      throw new Error('Game is already in progress.');
    }

    const settings = safeJsonParse<RoomSettings>(String(room.settings), {
      rounds: 5,
      roundTime: 30,
      maxPlayers: 20,
      categories: [],
      maxAnswersPerRound: 4,
      familyFriendly: true,
    });

    // Reset player scores
    db.prepare(`UPDATE room_players SET score = 0, is_done_round = 0 WHERE room_id = ?`).run(String(room.id));

    const sessionId = uuid();
    db.prepare(`
      INSERT INTO game_sessions (id, room_id, mode, total_rounds, current_round, status)
      VALUES (?, ?, ?, ?, 0, 'in_progress')
    `).run(sessionId, String(room.id), String(room.mode), settings.rounds);

    db.prepare(`UPDATE rooms SET current_session_id = ?, last_activity_at = datetime('now') WHERE id = ?`).run(
      sessionId,
      String(room.id)
    );

    const rt = this.getOrCreateRuntime(code);
    rt.allRoundsResults = [];
    rt.finalSummary = null;
    rt.lastRoundResult = null;
    rt.liveRoundEvaluations = [];
    rt.eliminatedPlayers.clear();
    rt.prevRanks.clear();
    rt.curses.clear();

    // Auto-assign teams evenly if Team Mode and players haven't picked
    if (settings.gameMode === 'team') {
      const pList = db.prepare(`SELECT player_token FROM room_players WHERE room_id = ?`).all(String(room.id)) as Array<{ player_token: string }>;
      pList.forEach((p, idx) => {
        if (!rt.teams.has(p.player_token)) {
          rt.teams.set(p.player_token, idx % 2 === 0 ? 'nova' : 'nebula');
        }
      });
    }

    this.beginRound(code, sessionId, 1, settings);
  }

  private pickQuestionForRound(sessionId: string, settings: RoomSettings): Record<string, unknown> {
    const usedIds = (
      db.prepare(`SELECT question_id FROM game_rounds WHERE session_id = ?`).all(sessionId) as Array<{ question_id: string }>
    ).map((r) => r.question_id);

    const ffClause = settings.familyFriendly ? ' AND q.family_friendly = 1' : '';
    const diffClause =
      settings.difficulty && settings.difficulty !== 'all' ? ` AND q.difficulty = ?` : '';
    const diffParams = settings.difficulty && settings.difficulty !== 'all' ? [settings.difficulty] : [];
    const notUsedClause =
      usedIds.length > 0 ? ` AND q.id NOT IN (${usedIds.map(() => '?').join(',')})` : '';

    const tryPick = (whereExtra: string, params: Array<string | number>): Record<string, unknown> | undefined => {
      return db
        .prepare(`
          SELECT q.*, c.name as category_name, c.color as category_color
          FROM questions q
          JOIN question_categories c ON c.id = q.category_id
          WHERE q.is_enabled = 1 AND q.deleted_at IS NULL AND c.is_enabled = 1 ${whereExtra}
          ORDER BY RANDOM()
          LIMIT 1
        `)
        .get(...params) as Record<string, unknown> | undefined;
    };

    if (settings.categories && settings.categories.length > 0) {
      const placeholders = settings.categories.map(() => '?').join(',');
      const picked =
        tryPick(`${ffClause} ${diffClause} ${notUsedClause} AND q.category_id IN (${placeholders})`, [
          ...diffParams,
          ...usedIds,
          ...settings.categories,
        ]) ??
        tryPick(`${ffClause} ${diffClause} AND q.category_id IN (${placeholders})`, [
          ...diffParams,
          ...settings.categories,
        ]);
      if (picked) return picked;
    }

    const fallback =
      tryPick(`${ffClause} ${diffClause} ${notUsedClause}`, [...diffParams, ...usedIds]) ??
      tryPick(`${ffClause} ${notUsedClause}`, [...usedIds]) ??
      tryPick(ffClause, []);

    if (!fallback) {
      throw new Error('No enabled questions found in the database.');
    }
    return fallback;
  }

  private beginRound(code: string, sessionId: string, roundNumber: number, settings: RoomSettings): void {
    const rt = this.getOrCreateRuntime(code);
    if (rt.countdownTimer) clearTimeout(rt.countdownTimer);
    if (rt.roundTimer) clearTimeout(rt.roundTimer);

    const q = this.pickQuestionForRound(sessionId, settings);
    const roundId = uuid();

    db.prepare(`UPDATE questions SET times_played = times_played + 1 WHERE id = ?`).run(String(q.id));
    db.prepare(`UPDATE game_sessions SET current_round = ? WHERE id = ?`).run(roundNumber, sessionId);
    db.prepare(`
      INSERT INTO game_rounds (id, session_id, round_number, question_id, status)
      VALUES (?, ?, ?, ?, 'countdown')
    `).run(roundId, sessionId, roundNumber, String(q.id));

    db.prepare(`UPDATE room_players SET is_done_round = 0 WHERE room_id = (SELECT id FROM rooms WHERE code = ?)`).run(code);
    db.prepare(`UPDATE rooms SET status = 'countdown', last_activity_at = datetime('now') WHERE code = ?`).run(code);

    const countdownMs = 3000;
    rt.countdownEndsAt = Date.now() + countdownMs;
    rt.roundEndsAt = null;
    rt.roundStartedAt = null;
    rt.currentRoundId = roundId;
    rt.lastRoundResult = null;
    rt.liveRoundEvaluations = [];
    rt.playerRoundBaseScores.clear();

    // Snapshot each player's cumulative score & rank before the round starts
    const prePlayers = db
      .prepare(`SELECT player_token, score FROM room_players WHERE room_id = (SELECT id FROM rooms WHERE code = ?) ORDER BY score DESC`)
      .all(code) as Array<{ player_token: string; score: number }>;
    prePlayers.forEach((p, idx) => {
      rt.playerRoundBaseScores.set(p.player_token, Number(p.score ?? 0));
      rt.prevRanks.set(p.player_token, idx + 1);
    });
    rt.currentQuestion = {
      id: String(q.id),
      roundId,
      prompt: String(q.prompt),
      hint: String(q.hint ?? ''),
      rulesNote: String(q.rules_note ?? ''),
      categoryName: String(q.category_name ?? 'General'),
      categoryColor: String(q.category_color ?? '#b6f24a'),
    };

    this.broadcastRoom(code);

    rt.countdownTimer = setTimeout(() => {
      this.activateRound(code, roundId, settings.roundTime);
    }, countdownMs);
  }

  private activateRound(code: string, roundId: string, roundTimeSec: number): void {
    const room = db.prepare(`SELECT id, status FROM rooms WHERE code = ?`).get(code) as
      | { id: string; status: string }
      | undefined;
    if (!room || room.status === 'closed') return;

    const rt = this.getOrCreateRuntime(code);
    const startedAt = new Date();
    const endsAtMs = startedAt.getTime() + roundTimeSec * 1000;
    const endsAtIso = new Date(endsAtMs).toISOString();

    db.prepare(`UPDATE game_rounds SET status = 'active', started_at = ?, ends_at = ? WHERE id = ?`).run(
      startedAt.toISOString(),
      endsAtIso,
      roundId
    );
    db.prepare(`UPDATE rooms SET status = 'active', last_activity_at = datetime('now') WHERE code = ?`).run(code);

    rt.countdownEndsAt = null;
    rt.roundStartedAt = startedAt.getTime();
    rt.roundEndsAt = endsAtMs;
    this.broadcastRoom(code);

    rt.roundTimer = setTimeout(() => {
      void this.finishRound(code, roundId);
    }, roundTimeSec * 1000);
  }

  private recalculateLiveScores(code: string, roomId: string): void {
    const rt = this.getOrCreateRuntime(code);
    const scoring = getScoringConfig();

    // Recompute cross-player duplicate groups and unify rarity across identical answers in the same round
    const groupPlayers = new Map<string, Set<string>>();
    const groupCanonicalMeta = new Map<
      string,
      { rarity_score: number; rarity_label: string; potion_name: string; tier_color: string; tierPoints: number }
    >();

    for (const ev of rt.liveRoundEvaluations) {
      if (!ev.valid) continue;
      if (!groupPlayers.has(ev.equivalence_group)) groupPlayers.set(ev.equivalence_group, new Set());
      groupPlayers.get(ev.equivalence_group)!.add(ev.playerToken || '');
      if (!groupCanonicalMeta.has(ev.equivalence_group)) {
        const tier = mapScoreToTier(ev.rarity_score, scoring);
        groupCanonicalMeta.set(ev.equivalence_group, {
          rarity_score: ev.rarity_score,
          rarity_label: tier.label,
          potion_name: tier.potionName,
          tier_color: tier.color,
          tierPoints: tier.points,
        });
      }
    }

    for (const ev of rt.liveRoundEvaluations) {
      if (!ev.valid) {
        ev.points = 0;
        continue;
      }
      const meta = groupCanonicalMeta.get(ev.equivalence_group);
      if (meta && ev.rarity_score !== meta.rarity_score) {
        const prevTierPts = mapScoreToTier(ev.rarity_score, scoring).points;
        const multRatio = prevTierPts > 0 ? ev.base_points / prevTierPts : 1;
        ev.rarity_score = meta.rarity_score;
        ev.rarity_label = meta.rarity_label;
        ev.potion_name = meta.potion_name;
        ev.tier_color = meta.tier_color;
        ev.base_points = Math.round(meta.tierPoints * multRatio);
      }
      const dupCount = Math.max(1, groupPlayers.get(ev.equivalence_group)?.size ?? 1);
      ev.duplicate_count = dupCount;
      ev.is_duplicate = dupCount > 1;
      if (ev.is_duplicate) {
        if (scoring.duplicate_rule === 'split') ev.points = Math.round(ev.base_points / dupCount);
        else if (scoring.duplicate_rule === 'zero') ev.points = 0;
        else if (scoring.duplicate_rule === 'half') ev.points = Math.round(ev.base_points * 0.5);
      } else {
        ev.points = ev.base_points;
      }
    }

    const players = db
      .prepare(`SELECT id, player_token FROM room_players WHERE room_id = ?`)
      .all(roomId) as Array<{ id: string; player_token: string }>;

    for (const p of players) {
      const base = rt.playerRoundBaseScores.get(p.player_token) ?? 0;
      const roundPts = rt.liveRoundEvaluations
        .filter((e) => e.playerToken === p.player_token && e.valid)
        .reduce((sum, e) => sum + e.points, 0);
      db.prepare(`UPDATE room_players SET score = ? WHERE id = ?`).run(base + roundPts, p.id);
    }
  }

  async submitAnswer(
    codeRaw: string,
    playerToken: string,
    rawAnswer: string
  ): Promise<{
    accepted: boolean;
    valid?: boolean;
    reason?: string;
    evaluation?: EvaluatedAnswerItem;
    pointsEarned?: number;
    totalScore?: number;
    acceptedCount?: number;
  }> {
    const code = codeRaw.trim().toUpperCase();
    const room = db.prepare(`SELECT * FROM rooms WHERE code = ? AND status != 'closed'`).get(code) as
      | Record<string, unknown>
      | undefined;
    if (!room) return { accepted: false, valid: false, reason: 'Room not found.' };
    if (room.status !== 'active') return { accepted: false, valid: false, reason: 'Round is not active.' };

    const rt = this.getOrCreateRuntime(code);
    if (!rt.currentRoundId || !rt.currentQuestion) return { accepted: false, valid: false, reason: 'No active round.' };
    if (rt.roundEndsAt && Date.now() > rt.roundEndsAt + 1200) {
      return { accepted: false, valid: false, reason: 'Time has expired!' };
    }

    if (rt.eliminatedPlayers.has(playerToken)) {
      return { accepted: false, valid: false, reason: 'You were eliminated in Survival Mode and are spectating.' };
    }

    // Anti-spam throttle (250ms per player) without limiting total distinct submissions
    const now = Date.now();
    const lastAt = rt.lastSubmitAt.get(playerToken) ?? 0;
    if (now - lastAt < 250) {
      return { accepted: false, valid: false, reason: 'Slow down slightly between submissions.' };
    }
    rt.lastSubmitAt.set(playerToken, now);

    const player = db
      .prepare(`SELECT * FROM room_players WHERE room_id = ? AND player_token = ?`)
      .get(String(room.id), playerToken) as Record<string, unknown> | undefined;
    if (!player) return { accepted: false, valid: false, reason: 'You are not in this room.' };

    const cleaned = rawAnswer.trim();
    if (!cleaned) return { accepted: false, valid: false, reason: 'Please type an answer first.' };
    if (cleaned.length > 80) return { accepted: false, valid: false, reason: 'Answer must be 80 characters or fewer.' };

    const settings = safeJsonParse<RoomSettings>(String(room.settings), {
      rounds: 5,
      roundTime: 30,
      maxPlayers: 20,
      categories: [],
      maxAnswersPerRound: 0,
      familyFriendly: true,
      gameMode: 'classic',
      scoreMultiplier: 1.0,
    });

    // Only enforce a cap if explicitly One & Done (maxAnswersPerRound === 1); otherwise UNLIMITED!
    const myExisting = rt.liveRoundEvaluations.filter((e) => e.playerToken === playerToken && e.valid);
    if (settings.maxAnswersPerRound > 0 && myExisting.length >= settings.maxAnswersPerRound) {
      return { accepted: false, valid: false, reason: `Maximum ${settings.maxAnswersPerRound} answer reached for this mode.` };
    }

    const canon = canonicalizeText(cleaned);
    if (myExisting.some((e) => e.equivalence_group === canon || canonicalizeText(e.raw_answer) === canon)) {
      return { accepted: false, valid: false, reason: 'Duplicate! You already submitted an equivalent answer this round.' };
    }

    const questionRow = db
      .prepare(`
        SELECT q.*, c.name as category_name
        FROM questions q
        JOIN question_categories c ON c.id = q.category_id
        WHERE q.id = ?
      `)
      .get(rt.currentQuestion.id) as Record<string, unknown>;

    const answerId = uuid();
    const [evaluated] = await evaluateBatchForQuestion(
      {
        id: String(questionRow.id),
        prompt: String(questionRow.prompt),
        hint: String(questionRow.hint ?? ''),
        rules_note: String(questionRow.rules_note ?? ''),
        categoryName: String(questionRow.category_name ?? 'General'),
        sample_common_answers: safeJsonParse<string[]>(String(questionRow.sample_common_answers), []),
        sample_rare_answers: safeJsonParse<string[]>(String(questionRow.sample_rare_answers), []),
        familyFriendly: settings.familyFriendly,
      },
      [
        {
          answerId: undefined, // Linked after valid answer row is persisted in `answers`
          roundId: rt.currentRoundId,
          profileId: player.profile_id ? String(player.profile_id) : null,
          playerToken,
          nickname: String(player.nickname),
          rawAnswer: cleaned,
        },
      ],
      { persistEvaluations: true }
    );

    if (!evaluated || !evaluated.valid) {
      return {
        accepted: false,
        valid: false,
        reason: evaluated?.explanation || `"${cleaned}" is not a valid answer for this prompt.`,
        pointsEarned: 0,
        totalScore: Number(player.score ?? 0),
        acceptedCount: myExisting.length,
      };
    }

    // Re-check self-duplicate after AI normalization (e.g. "VW" after "Volkswagen")
    if (myExisting.some((e) => e.equivalence_group === evaluated.equivalence_group)) {
      return {
        accepted: false,
        valid: false,
        reason: `Already accepted as "${evaluated.normalized_answer}" this round!`,
        pointsEarned: 0,
        totalScore: Number(player.score ?? 0),
        acceptedCount: myExisting.length,
      };
    }

    // Apply Speed Mode bonus & Custom score multiplier
    let mult = Number(settings.scoreMultiplier ?? 1.0);
    if (settings.gameMode === 'speed' && rt.roundStartedAt && rt.roundEndsAt) {
      const elapsed = now - rt.roundStartedAt;
      const total = Math.max(1000, rt.roundEndsAt - rt.roundStartedAt);
      if (elapsed <= total * 0.45) mult *= 1.4;
      else if (elapsed <= total * 0.75) mult *= 1.2;
    }
    if (mult !== 1.0) {
      evaluated.base_points = Math.round(evaluated.base_points * mult);
      evaluated.points = evaluated.base_points;
    }

    // Persist accepted answer row & link evaluation
    db.prepare(`
      INSERT INTO answers (id, round_id, session_id, question_id, player_token, profile_id, nickname, raw_answer)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      answerId,
      rt.currentRoundId,
      String(room.current_session_id),
      rt.currentQuestion.id,
      playerToken,
      player.profile_id ? String(player.profile_id) : null,
      String(player.nickname),
      cleaned
    );
    evaluated.answerId = answerId;
    if (evaluated.evaluationId) {
      db.prepare(`UPDATE answer_evaluations SET answer_id = ? WHERE id = ?`).run(answerId, evaluated.evaluationId);
    }

    rt.liveRoundEvaluations.push(evaluated);
    this.recalculateLiveScores(code, String(room.id));

    if (settings.maxAnswersPerRound > 0 && myExisting.length + 1 >= settings.maxAnswersPerRound) {
      db.prepare(`UPDATE room_players SET is_done_round = 1 WHERE id = ?`).run(String(player.id));
    }

    const updatedPlayer = db
      .prepare(`SELECT score FROM room_players WHERE id = ?`)
      .get(String(player.id)) as { score: number };

    this.broadcastRoom(code);
    this.checkAllPlayersDone(code, rt.currentRoundId);

    return {
      accepted: true,
      valid: true,
      evaluation: evaluated,
      pointsEarned: evaluated.points,
      totalScore: Number(updatedPlayer?.score ?? 0),
      acceptedCount: myExisting.length + 1,
    };
  }

  markPlayerDone(codeRaw: string, playerToken: string): void {
    const code = codeRaw.trim().toUpperCase();
    const room = db.prepare(`SELECT id, status FROM rooms WHERE code = ?`).get(code) as
      | { id: string; status: string }
      | undefined;
    if (!room || room.status !== 'active') return;
    const rt = this.getOrCreateRuntime(code);
    if (!rt.currentRoundId) return;

    db.prepare(`UPDATE room_players SET is_done_round = 1 WHERE room_id = ? AND player_token = ?`).run(
      room.id,
      playerToken
    );
    this.broadcastRoom(code);
    this.checkAllPlayersDone(code, rt.currentRoundId);
  }

  private checkAllPlayersDone(code: string, roundId: string): void {
    const room = db.prepare(`SELECT id, status FROM rooms WHERE code = ?`).get(code) as
      | { id: string; status: string }
      | undefined;
    if (!room || room.status !== 'active') return;

    const rt = this.getOrCreateRuntime(code);
    const pendingRows = db
      .prepare(`SELECT player_token FROM room_players WHERE room_id = ? AND is_connected = 1 AND is_done_round = 0`)
      .all(room.id) as Array<{ player_token: string }>;

    const activePending = pendingRows.filter((p) => !rt.eliminatedPlayers.has(p.player_token));
    if (activePending.length === 0) {
      void this.finishRound(code, roundId);
    }
  }

  private async finishRound(code: string, roundId: string): Promise<void> {
    const rt = this.getOrCreateRuntime(code);
    if (rt.roundTimer) {
      clearTimeout(rt.roundTimer);
      rt.roundTimer = undefined;
    }

    const round = db.prepare(`SELECT * FROM game_rounds WHERE id = ?`).get(roundId) as Record<string, unknown> | undefined;
    if (!round || round.status === 'evaluating' || round.status === 'results') return;

    const room = db.prepare(`SELECT * FROM rooms WHERE code = ?`).get(code) as Record<string, unknown> | undefined;
    if (!room || room.status === 'closed') return;

    db.prepare(`UPDATE game_rounds SET status = 'evaluating' WHERE id = ?`).run(roundId);
    db.prepare(`UPDATE rooms SET status = 'evaluating' WHERE id = ?`).run(String(room.id));
    rt.roundEndsAt = null;
    this.broadcastRoom(code);

    const questionRow = db
      .prepare(`
        SELECT q.*, c.name as category_name, c.color as category_color
        FROM questions q
        JOIN question_categories c ON c.id = q.category_id
        WHERE q.id = ?
      `)
      .get(String(round.question_id)) as Record<string, unknown>;

    const scoring = getScoringConfig();
    const settings = safeJsonParse<RoomSettings>(String(room.settings), {
      rounds: 5,
      roundTime: 30,
      maxPlayers: 20,
      categories: [],
      maxAnswersPerRound: 0,
      familyFriendly: true,
      gameMode: 'classic',
      survivalMinPoints: 300,
    });

    // Use already-validated instant live evaluations!
    this.recalculateLiveScores(code, String(room.id));
    const evaluations = [...rt.liveRoundEvaluations];

    // Determine Top Shelf (highest valid single answer points; tie-breaker: rarity_score)
    const validEvals = evaluations.filter((e) => e.valid && e.points > 0);
    let topShelf: RoundEvaluationResult['topShelf'] = null;
    if (validEvals.length > 0) {
      const sorted = [...validEvals].sort((a, b) => b.points - a.points || b.rarity_score - a.rarity_score);
      const best = sorted[0];
      const bonus = scoring.top_shelf_bonus;
      topShelf = {
        playerToken: best.playerToken ?? '',
        nickname: best.nickname ?? 'Player',
        answer: best.normalized_answer,
        points: best.points,
        rarityScore: best.rarity_score,
        bonus,
      };
    }

    const players = db
      .prepare(`SELECT * FROM room_players WHERE room_id = ?`)
      .all(String(room.id)) as Array<Record<string, unknown>>;

    const playerRoundTotals: RoundEvaluationResult['playerRoundTotals'] = [];

    // In Cursed mode, jinxed players receive a curse for the next round
    if (room.mode === 'cursed') {
      rt.curses.clear();
      for (const ev of evaluations) {
        if (ev.is_duplicate && ev.playerToken) {
          rt.curses.set(ev.playerToken, CURSE_TYPES[Math.floor(Math.random() * CURSE_TYPES.length)]);
        }
      }
    }

    for (const p of players) {
      const token = String(p.player_token);
      const pEvals = evaluations.filter((e) => e.playerToken === token);
      const roundPoints = pEvals.reduce((acc, e) => acc + e.points, 0);
      const bonusPoints = topShelf && topShelf.playerToken === token ? topShelf.bonus : 0;
      const baseScore = rt.playerRoundBaseScores.get(token) ?? Number(p.score);
      const newTotal = baseScore + roundPoints + bonusPoints;
      const unjinxedCount = pEvals.filter((e) => e.valid && !e.is_duplicate).length;
      const jinxedCount = pEvals.filter((e) => e.valid && e.is_duplicate).length;

      // Survival Mode elimination check
      if (settings.gameMode === 'survival' && !rt.eliminatedPlayers.has(token)) {
        const minPts = Number(settings.survivalMinPoints ?? 300);
        if (roundPoints + bonusPoints < minPts && players.length > 1) {
          rt.eliminatedPlayers.add(token);
        }
      }

      db.prepare(`UPDATE room_players SET score = ? WHERE id = ?`).run(newTotal, String(p.id));
      db.prepare(`
        INSERT INTO scores (id, session_id, round_id, player_token, profile_id, points_earned, bonus_points, total_after_round)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuid(),
        String(round.session_id),
        roundId,
        token,
        p.profile_id ? String(p.profile_id) : null,
        roundPoints,
        bonusPoints,
        newTotal
      );

      // Update registered player statistics & achievements
      if (p.profile_id) {
        this.updateRegisteredPlayerStats(String(p.profile_id), pEvals, String(questionRow.prompt), jinxedCount === 0 && unjinxedCount > 0);
      }

      playerRoundTotals.push({
        playerToken: token,
        nickname: String(p.nickname),
        roundPoints,
        bonusPoints,
        totalScore: newTotal,
        unjinxedCount,
        jinxedCount,
      });
    }

    playerRoundTotals.sort((a, b) => b.totalScore - a.totalScore);

    const strayCandidate = [...playerRoundTotals]
      .filter((p) => p.jinxedCount === 0 && p.unjinxedCount > 0)
      .sort((a, b) => b.unjinxedCount - a.unjinxedCount || b.roundPoints - a.roundPoints)[0];

    const resultPayload: RoundEvaluationResult = {
      roundId,
      roundNumber: Number(round.round_number),
      question: {
        id: String(questionRow.id),
        prompt: String(questionRow.prompt),
        hint: String(questionRow.hint ?? ''),
        rulesNote: String(questionRow.rules_note ?? ''),
        categoryName: String(questionRow.category_name ?? 'General'),
        categoryColor: String(questionRow.category_color ?? '#b6f24a'),
      },
      evaluations,
      playerRoundTotals,
      topShelf,
      strayCat: strayCandidate
        ? { playerToken: strayCandidate.playerToken, nickname: strayCandidate.nickname, unjinxedCount: strayCandidate.unjinxedCount }
        : null,
    };

    rt.lastRoundResult = resultPayload;
    rt.allRoundsResults.push(resultPayload);

    db.prepare(`UPDATE game_rounds SET status = 'results', evaluated_at = datetime('now'), top_shelf_player_id = ? WHERE id = ?`).run(
      topShelf?.playerToken ?? null,
      roundId
    );
    db.prepare(`UPDATE rooms SET status = 'round_results', last_activity_at = datetime('now') WHERE id = ?`).run(String(room.id));

    this.broadcastRoom(code);
  }

  advanceRound(codeRaw: string, playerToken: string): void {
    const code = codeRaw.trim().toUpperCase();
    const room = db.prepare(`SELECT * FROM rooms WHERE code = ? AND status != 'closed'`).get(code) as
      | Record<string, unknown>
      | undefined;
    if (!room) throw new Error('Room not found.');
    if (String(room.host_player_id) !== playerToken) {
      throw new Error('Only the host can advance to the next round.');
    }
    if (room.status !== 'round_results') return;

    const session = db.prepare(`SELECT * FROM game_sessions WHERE id = ?`).get(String(room.current_session_id)) as
      | Record<string, unknown>
      | undefined;
    if (!session) return;

    const currentRound = Number(session.current_round);
    const totalRounds = Number(session.total_rounds);
    const settings = safeJsonParse<RoomSettings>(String(room.settings), {
      rounds: 5,
      roundTime: 30,
      maxPlayers: 20,
      categories: [],
      maxAnswersPerRound: 4,
      familyFriendly: true,
    });

    const isEndless = settings.gameMode === 'endless';
    const alivePlayersCount = db
      .prepare(`SELECT player_token FROM room_players WHERE room_id = ?`)
      .all(String(room.id))
      .filter((p: any) => !this.getOrCreateRuntime(code).eliminatedPlayers.has(String(p.player_token))).length;

    const survivalOver = settings.gameMode === 'survival' && alivePlayersCount <= 1;

    if (!survivalOver && (isEndless || currentRound < totalRounds)) {
      this.beginRound(code, String(session.id), currentRound + 1, settings);
      return;
    }

    this.completeMatch(code, String(room.id), String(session.id), playerToken);
  }

  endMatchEarly(codeRaw: string, playerToken: string): void {
    const code = codeRaw.trim().toUpperCase();
    const room = db.prepare(`SELECT * FROM rooms WHERE code = ? AND status != 'closed'`).get(code) as
      | Record<string, unknown>
      | undefined;
    if (!room) throw new Error('Room not found.');
    if (String(room.host_player_id) !== playerToken) throw new Error('Only host can end the match.');
    const rt = this.getOrCreateRuntime(code);
    if (rt.countdownTimer) clearTimeout(rt.countdownTimer);
    if (rt.roundTimer) clearTimeout(rt.roundTimer);
    if (room.current_session_id) {
      this.completeMatch(code, String(room.id), String(room.current_session_id), playerToken);
    }
  }

  private completeMatch(code: string, roomId: string, sessionId: string, viewerToken: string): void {
    const snapshotBefore = this.buildSnapshot(code, viewerToken)!;
    const sortedPlayers = [...snapshotBefore.players].sort((a, b) => b.score - a.score);
    const winner = sortedPlayers[0] ?? null;

    db.prepare(`UPDATE game_sessions SET status = 'completed', winner_player_id = ?, ended_at = datetime('now') WHERE id = ?`).run(
      winner?.playerToken ?? null,
      sessionId
    );
    db.prepare(`UPDATE rooms SET status = 'final_results', last_activity_at = datetime('now') WHERE id = ?`).run(roomId);

    for (const p of sortedPlayers) {
      if (p.profileId) {
        const isWin = winner && p.playerToken === winner.playerToken && sortedPlayers.length > 1 ? 1 : 0;
        db.prepare(`
          INSERT INTO player_statistics (profile_id, games_played, wins, total_score)
          VALUES (?, 1, ?, ?)
          ON CONFLICT(profile_id) DO UPDATE SET
            games_played = games_played + 1,
            wins = wins + ?,
            total_score = total_score + ?,
            updated_at = datetime('now')
        `).run(p.profileId, isWin, p.score, isWin, p.score);
        if (isWin) {
          this.unlockAchievement(p.profileId, 'first_win');
          const stats = db.prepare(`SELECT wins FROM player_statistics WHERE profile_id = ?`).get(p.profileId) as { wins: number } | undefined;
          if (stats && stats.wins >= 5) this.unlockAchievement(p.profileId, 'five_wins');
        }
      }
    }

    const rt = this.getOrCreateRuntime(code);
    let rarestAnswer: NonNullable<RoomSnapshot['finalSummary']>['rarestAnswer'] = null;
    let highestScoringAnswer: NonNullable<RoomSnapshot['finalSummary']>['highestScoringAnswer'] = null;

    for (const r of rt.allRoundsResults) {
      for (const ev of r.evaluations) {
        if (!ev.valid) continue;
        if (!rarestAnswer || ev.rarity_score > rarestAnswer.rarityScore) {
          rarestAnswer = {
            nickname: ev.nickname ?? 'Player',
            answer: ev.normalized_answer,
            rarityScore: ev.rarity_score,
            question: r.question.prompt,
          };
        }
        if (!highestScoringAnswer || ev.points > highestScoringAnswer.points) {
          highestScoringAnswer = {
            nickname: ev.nickname ?? 'Player',
            answer: ev.normalized_answer,
            points: ev.points,
            question: r.question.prompt,
          };
        }
      }
    }

    rt.finalSummary = {
      podium: sortedPlayers,
      rarestAnswer,
      highestScoringAnswer,
      allRounds: rt.allRoundsResults,
    };

    this.broadcastRoom(code);
  }

  returnToLobby(codeRaw: string, playerToken: string): void {
    const code = codeRaw.trim().toUpperCase();
    const room = db.prepare(`SELECT * FROM rooms WHERE code = ? AND status != 'closed'`).get(code) as
      | Record<string, unknown>
      | undefined;
    if (!room) throw new Error('Room not found.');
    if (String(room.host_player_id) !== playerToken) throw new Error('Only host can return to lobby.');

    db.prepare(`UPDATE room_players SET score = 0, is_done_round = 0 WHERE room_id = ?`).run(String(room.id));
    db.prepare(`UPDATE rooms SET status = 'lobby', current_session_id = NULL, last_activity_at = datetime('now') WHERE id = ?`).run(
      String(room.id)
    );
    const rt = this.getOrCreateRuntime(code);
    rt.currentQuestion = null;
    rt.currentRoundId = null;
    rt.lastRoundResult = null;
    rt.finalSummary = null;
    rt.curses.clear();
    this.broadcastRoom(code);
  }

  private updateRegisteredPlayerStats(
    profileId: string,
    evals: EvaluatedAnswerItem[],
    questionPrompt: string,
    strayCatEarned: boolean
  ): void {
    const validCount = evals.filter((e) => e.valid).length;
    const jinxCount = evals.filter((e) => e.valid && e.is_duplicate).length;
    const bestEval = [...evals].filter((e) => e.valid).sort((a, b) => b.rarity_score - a.rarity_score)[0];

    db.prepare(`INSERT OR IGNORE INTO player_statistics (profile_id) VALUES (?)`).run(profileId);
    db.prepare(`
      UPDATE player_statistics
      SET total_answers = total_answers + ?,
          valid_answers = valid_answers + ?,
          jinxes_count = jinxes_count + ?,
          updated_at = datetime('now')
      WHERE profile_id = ?
    `).run(evals.length, validCount, jinxCount, profileId);

    if (bestEval) {
      const current = db
        .prepare(`SELECT highest_rarity_score, highest_answer_score FROM player_statistics WHERE profile_id = ?`)
        .get(profileId) as { highest_rarity_score: number; highest_answer_score: number };
      if (bestEval.rarity_score > current.highest_rarity_score) {
        db.prepare(`UPDATE player_statistics SET highest_rarity_score = ?, rarest_answer = ?, rarest_question = ? WHERE profile_id = ?`).run(
          bestEval.rarity_score,
          bestEval.normalized_answer,
          questionPrompt,
          profileId
        );
      }
      if (bestEval.points > current.highest_answer_score) {
        db.prepare(`UPDATE player_statistics SET highest_answer_score = ? WHERE profile_id = ?`).run(bestEval.points, profileId);
      }
      this.unlockAchievement(profileId, 'first_brew');
      if (bestEval.rarity_score >= 60) this.unlockAchievement(profileId, 'rare_find');
      if (bestEval.rarity_score >= 90) this.unlockAchievement(profileId, 'primordial_pull');
    }
    if (jinxCount > 0) this.unlockAchievement(profileId, 'jinx_magnet');
    if (strayCatEarned) this.unlockAchievement(profileId, 'stray_cat');
  }

  unlockAchievement(profileId: string, slug: string): void {
    const ach = db.prepare(`SELECT id FROM achievements WHERE slug = ?`).get(slug) as { id: string } | undefined;
    if (!ach) return;
    db.prepare(`INSERT OR IGNORE INTO player_achievements (id, profile_id, achievement_id) VALUES (?, ?, ?)`).run(
      uuid(),
      profileId,
      ach.id
    );
  }

  addChatMessage(codeRaw: string, playerToken: string, text: string): void {
    const code = codeRaw.trim().toUpperCase();
    const trimmed = text.trim().slice(0, 220);
    if (!trimmed) return;
    const room = db.prepare(`SELECT id FROM rooms WHERE code = ? AND status != 'closed'`).get(code) as { id: string } | undefined;
    if (!room) return;
    const player = db
      .prepare(`SELECT nickname FROM room_players WHERE room_id = ? AND player_token = ?`)
      .get(room.id, playerToken) as { nickname: string } | undefined;
    if (!player) return;

    const rt = this.getOrCreateRuntime(code);
    rt.chat.push({
      id: uuid(),
      nickname: player.nickname,
      text: trimmed,
      timestamp: new Date().toISOString(),
    });
    if (rt.chat.length > 50) rt.chat.shift();
    this.broadcastRoom(code);
  }

  adminKickPlayer(codeRaw: string, targetPlayerToken: string): void {
    const code = codeRaw.trim().toUpperCase();
    for (const client of this.clients) {
      if (client.roomCode === code && client.playerToken === targetPlayerToken && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify({ type: 'kicked', message: 'Removed from room by administrator.' }));
        client.roomCode = null;
      }
    }
    this.leaveRoom(code, targetPlayerToken);
  }

  adminEndRoom(codeRaw: string): void {
    const code = codeRaw.trim().toUpperCase();
    const room = db.prepare(`SELECT id FROM rooms WHERE code = ?`).get(code) as { id: string } | undefined;
    if (!room) return;
    for (const client of this.clients) {
      if (client.roomCode === code && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify({ type: 'room_closed', message: 'Room ended by administrator.' }));
        client.roomCode = null;
      }
    }
    this.closeRoomInternal(code, room.id);
  }

  private closeRoomInternal(code: string, roomId: string): void {
    const rt = this.runtimes.get(code);
    if (rt) {
      if (rt.countdownTimer) clearTimeout(rt.countdownTimer);
      if (rt.roundTimer) clearTimeout(rt.roundTimer);
      this.runtimes.delete(code);
    }
    db.prepare(`UPDATE rooms SET status = 'closed' WHERE id = ?`).run(roomId);
  }

  buildSnapshot(codeRaw: string, viewerToken: string): RoomSnapshot | null {
    const code = codeRaw.trim().toUpperCase();
    const room = db.prepare(`SELECT * FROM rooms WHERE code = ? AND status != 'closed'`).get(code) as
      | Record<string, unknown>
      | undefined;
    if (!room) return null;

    const rt = this.getOrCreateRuntime(code);
    const playersRows = db
      .prepare(`SELECT * FROM room_players WHERE room_id = ? ORDER BY is_host DESC, joined_at ASC`)
      .all(String(room.id)) as Array<Record<string, unknown>>;

    const session = room.current_session_id
      ? (db.prepare(`SELECT * FROM game_sessions WHERE id = ?`).get(String(room.current_session_id)) as Record<string, unknown> | undefined)
      : undefined;

    const settings = safeJsonParse<RoomSettings>(String(room.settings), {
      rounds: 5,
      roundTime: 30,
      maxPlayers: 20,
      categories: [],
      maxAnswersPerRound: 0,
      familyFriendly: true,
      gameMode: (room.mode as DuoGameMode) || 'classic',
      difficulty: 'all',
      survivalMinPoints: 300,
      scoreMultiplier: 1.0,
    });

    const rawPlayers = playersRows.map((p) => {
      const pToken = String(p.player_token);
      const liveForPlayer = rt.liveRoundEvaluations.filter((e) => e.playerToken === pToken && e.valid);
      const roundPoints = liveForPlayer.reduce((acc, e) => acc + e.points, 0);
      return {
        playerToken: pToken,
        profileId: p.profile_id ? String(p.profile_id) : null,
        nickname: String(p.nickname),
        avatarConfig: safeJsonParse<Record<string, string>>(String(p.avatar_config), {}),
        isHost: Boolean(p.is_host),
        isConnected: Boolean(p.is_connected),
        score: Number(p.score ?? 0),
        roundPoints,
        rank: 1,
        rankDelta: 0,
        isDoneRound: Boolean(p.is_done_round),
        submittedCount: liveForPlayer.length,
        team: rt.teams.get(pToken) ?? 'nova',
        isEliminated: rt.eliminatedPlayers.has(pToken),
        activeCurse: rt.curses.get(pToken) ?? null,
      };
    });

    // Compute live room-specific ranks & rank movement delta
    const sortedByScore = [...rawPlayers].sort((a, b) => b.score - a.score || b.roundPoints - a.roundPoints);
    const rankMap = new Map<string, number>();
    sortedByScore.forEach((p, idx) => rankMap.set(p.playerToken, idx + 1));

    const players: RoomPlayerState[] = rawPlayers.map((p) => {
      const currRank = rankMap.get(p.playerToken) ?? 1;
      const prevRank = rt.prevRanks.get(p.playerToken) ?? currRank;
      return {
        ...p,
        rank: currRank,
        rankDelta: prevRank - currRank, // > 0 means moved UP!
      };
    });

    const teamScores =
      settings.gameMode === 'team'
        ? {
            nova: players.filter((p) => p.team === 'nova').reduce((s, p) => s + p.score, 0),
            nebula: players.filter((p) => p.team === 'nebula').reduce((s, p) => s + p.score, 0),
          }
        : undefined;

    const myLiveEvaluations = rt.liveRoundEvaluations.filter((e) => e.playerToken === viewerToken);
    const mySubmittedAnswers = myLiveEvaluations.map((e) => e.normalized_answer);

    const activeCount = Math.max(2, players.filter((p) => p.isConnected).length || players.length);
    const neededVotes = Math.floor(activeCount / 2) + 1;
    const voteKicks: Record<string, { votes: number; needed: number; voters: string[] }> = {};
    for (const [targetTok, voterSet] of rt.voteKicks.entries()) {
      if (voterSet.size > 0) {
        voteKicks[targetTok] = {
          votes: voterSet.size,
          needed: neededVotes,
          voters: Array.from(voterSet),
        };
      }
    }

    return {
      id: String(room.id),
      code: String(room.code),
      status: room.status as RoomSnapshot['status'],
      visibility: room.visibility as RoomSnapshot['visibility'],
      mode: settings.gameMode || (room.mode as DuoGameMode),
      settings,
      hostPlayerId: String(room.host_player_id),
      players,
      teamScores,
      currentSessionId: room.current_session_id ? String(room.current_session_id) : null,
      currentRound: session ? Number(session.current_round) : 0,
      totalRounds: session ? Number(session.total_rounds) : settings.rounds,
      countdownEndsAt: rt.countdownEndsAt,
      roundEndsAt: rt.roundEndsAt,
      currentQuestion: rt.currentQuestion,
      mySubmittedAnswers,
      myLiveEvaluations,
      voteKicks,
      roundResult: rt.lastRoundResult,
      finalSummary: rt.finalSummary,
      chat: rt.chat,
    };
  }

  broadcastRoom(codeRaw: string): void {
    const code = codeRaw.trim().toUpperCase();
    for (const client of this.clients) {
      if (client.roomCode === code && client.ws.readyState === WebSocket.OPEN) {
        const snapshot = this.buildSnapshot(code, client.playerToken);
        if (snapshot) {
          client.ws.send(JSON.stringify({ type: 'room_state', room: snapshot }));
        }
      }
    }
  }

  broadcastOnlineStats(): void {
    const stats = this.getOnlineStats();
    const payload = JSON.stringify({ type: 'online_stats', stats });
    for (const client of this.clients) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(payload);
      }
    }
  }

  broadcastGlobalEvent(event: Record<string, unknown>): void {
    const payload = JSON.stringify(event);
    for (const client of this.clients) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(payload);
      }
    }
  }

  attachWebSocketServer(wss: WebSocketServer): void {
    onAiJobUpdate((ev) => {
      this.broadcastGlobalEvent(ev);
    });
    wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      const url = new URL(req.url || '/', 'http://localhost');
      const playerToken = url.searchParams.get('playerToken') || uuid();
      const conn: ClientConn = { ws, playerToken, roomCode: null };
      this.clients.add(conn);

      ws.send(JSON.stringify({ type: 'connected', playerToken, stats: this.getOnlineStats() }));
      this.broadcastOnlineStats();

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as { type: string; [key: string]: unknown };
          if (msg.type === 'subscribe_room' && typeof msg.code === 'string') {
            const code = msg.code.trim().toUpperCase();
            conn.roomCode = code;
            db.prepare(`
              UPDATE room_players SET is_connected = 1, last_seen_at = datetime('now')
              WHERE room_id = (SELECT id FROM rooms WHERE code = ?) AND player_token = ?
            `).run(code, conn.playerToken);
            const snap = this.buildSnapshot(code, conn.playerToken);
            if (snap) {
              ws.send(JSON.stringify({ type: 'room_state', room: snap }));
              this.broadcastRoom(code);
            } else {
              ws.send(JSON.stringify({ type: 'error', message: 'Room not found.' }));
            }
          } else if (msg.type === 'unsubscribe_room') {
            conn.roomCode = null;
          } else if (msg.type === 'chat' && conn.roomCode && typeof msg.text === 'string') {
            this.addChatMessage(conn.roomCode, conn.playerToken, msg.text);
          } else if (msg.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong', now: Date.now() }));
          }
        } catch {
          // Ignore malformed ws messages
        }
      });

      ws.on('close', () => {
        this.clients.delete(conn);
        if (conn.roomCode) {
          const code = conn.roomCode;
          // Only mark disconnected if no other tab holds the same playerToken in this room
          const stillHere = Array.from(this.clients).some(
            (c) => c.playerToken === conn.playerToken && c.roomCode === code && c.ws.readyState === WebSocket.OPEN
          );
          if (!stillHere) {
            db.prepare(`
              UPDATE room_players SET is_connected = 0, last_seen_at = datetime('now')
              WHERE room_id = (SELECT id FROM rooms WHERE code = ?) AND player_token = ?
            `).run(code, conn.playerToken);
            this.broadcastRoom(code);
          }
        }
        this.broadcastOnlineStats();
      });
    });

    // Periodic cleanup of expired rooms every 5 minutes
    setInterval(() => {
      db.prepare(`UPDATE rooms SET status = 'closed' WHERE status != 'closed' AND expires_at < datetime('now')`).run();
    }, 5 * 60 * 1000);
  }
}

export const gameManager = new GameManager();
