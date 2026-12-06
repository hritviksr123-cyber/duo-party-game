import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Crown,
  Copy,
  Check,
  LogOut,
  Play,
  Send,
  Sparkles,
  Zap,
  Award,
  Share2,
  RotateCcw,
  Home,
  MessageSquare,
  Info,
  CheckCircle2,
  XCircle,
  Flag,
  Lock,
  Unlock,
  ShieldCheck,
  Users,
  Timer,
  Infinity as InfinityIcon,
  Flame,
  Swords,
  Sliders,
  TrendingUp,
  TrendingDown,
  UserX,
  Trophy,
  Layers,
  StopCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { sfx } from '../lib/audio';
import { DuoAvatar, RarityOrb } from '../components/SpaceTheme';
import { QrCodeCard } from '../components/QrCode';
import { TopicPicker } from '../components/TopicPicker';

type DuoGameMode = 'classic' | 'speed' | 'endless' | 'survival' | 'team' | 'custom' | 'one_and_done' | 'cursed';

interface RoomPlayer {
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

interface EvalItem {
  answerId?: string;
  evaluationId?: string;
  playerToken?: string;
  nickname?: string;
  raw_answer: string;
  valid: boolean;
  normalized_answer: string;
  equivalence_group: string;
  rarity_score: number;
  base_points: number;
  points: number;
  rarity_label: string;
  potion_name: string;
  tier_color: string;
  is_duplicate: boolean;
  duplicate_count: number;
  explanation: string;
  provider: string;
  confidence?: number;
  was_generated?: boolean;
}

interface RoundResult {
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
  evaluations: EvalItem[];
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

interface RoomState {
  id: string;
  code: string;
  status: 'lobby' | 'countdown' | 'active' | 'evaluating' | 'round_results' | 'final_results' | 'closed';
  visibility: 'public' | 'code_only' | 'locked';
  mode: DuoGameMode;
  settings: {
    rounds: number;
    roundTime: number;
    maxPlayers: number;
    categories: string[];
    maxAnswersPerRound: number;
    familyFriendly: boolean;
    gameMode?: DuoGameMode;
    difficulty?: 'all' | 'easy' | 'medium' | 'hard' | 'niche';
    survivalMinPoints?: number;
    scoreMultiplier?: number;
    isQuickPlay?: boolean;
  };
  hostPlayerId: string;
  players: RoomPlayer[];
  teamScores?: { nova: number; nebula: number };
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
  myLiveEvaluations: EvalItem[];
  voteKicks?: Record<string, { votes: number; needed: number; voters: string[] }>;
  roundResult: RoundResult | null;
  finalSummary: {
    podium: RoomPlayer[];
    rarestAnswer: { nickname: string; answer: string; rarityScore: number; question: string } | null;
    highestScoringAnswer: { nickname: string; answer: string; points: number; question: string } | null;
    allRounds: RoundResult[];
  } | null;
  chat: Array<{ id: string; nickname: string; text: string; timestamp: string; system?: boolean }>;
}

const GAME_MODES: Array<{
  key: DuoGameMode;
  name: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'classic', name: 'Classic', desc: 'Unlimited distinct answers with dynamic AI rarity points.', icon: Sparkles },
  { key: 'speed', name: 'Speed', desc: 'Faster timers with +40% bonus points for rapid valid answers.', icon: Zap },
  { key: 'endless', name: 'Endless', desc: 'Continuous rounds until the host ends the match.', icon: InfinityIcon },
  { key: 'survival', name: 'Survival', desc: 'Hit the minimum round score or be eliminated!', icon: Flame },
  { key: 'team', name: 'Team Mode', desc: 'Team Nova vs Team Nebula — individual answers fuel team scores.', icon: Swords },
  { key: 'custom', name: 'Custom', desc: 'Full control over multiplier, survival target, timer & packs.', icon: Sliders },
];

const TIMER_PRESETS = [5, 10, 15, 20, 30, 45, 60];
const ROUND_PRESETS = [5, 10, 15, 20, 25];
const CAPACITY_PRESETS = [4, 8, 12, 20];

export const RoomPage: React.FC = () => {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const {
    playerToken,
    nickname,
    avatarConfig,
    preferences,
    categories,
    websiteSettings,
    refreshBootstrap,
    wsRef,
    subscribeWsMessage,
  } = useApp();

  const [room, setRoom] = useState<RoomState | null>(null);
  const [joinError, setJoinError] = useState('');
  const [lobbyTab, setLobbyTab] = useState<'overview' | 'settings' | 'topics'>('overview');
  const [copied, setCopied] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [answerText, setAnswerText] = useState('');
  const [submitFeedback, setSubmitFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
    points?: number;
    rarityLabel?: string;
    tierColor?: string;
  } | null>(null);
  const [scorePop, setScorePop] = useState<{ id: number; points: number; color: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [chatText, setChatText] = useState('');
  const [showChat, setShowChat] = useState(false);
  const [showRulesInfo, setShowRulesInfo] = useState(false);
  const [reportedIds, setReportedIds] = useState<Set<string>>(new Set());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [timerDraft, setTimerDraft] = useState('30');
  const [roundsDraft, setRoundsDraft] = useState('5');
  const [maxPlayersDraft, setMaxPlayersDraft] = useState('20');
  const [survivalMinDraft, setSurvivalMinDraft] = useState('300');
  const prevStatusRef = useRef<string>('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!room) return;
    setTimerDraft(String(room.settings.roundTime));
    setRoundsDraft(String(room.settings.rounds));
    setMaxPlayersDraft(String(room.settings.maxPlayers));
    setSurvivalMinDraft(String(room.settings.survivalMinPoints ?? 300));
  }, [
    room?.settings.roundTime,
    room?.settings.rounds,
    room?.settings.maxPlayers,
    room?.settings.survivalMinPoints,
  ]);

  useEffect(() => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      navigate('/');
      return;
    }

    let cancelled = false;
    async function enterRoom() {
      try {
        const res = await apiFetch<{ room: RoomState }>('/api/rooms/join', {
          method: 'POST',
          body: JSON.stringify({
            code: cleanCode,
            playerToken,
            nickname: nickname.trim() || 'Nova',
            avatarConfig,
          }),
        });
        if (!cancelled) {
          setRoom(res.room);
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'subscribe_room', code: cleanCode }));
          }
        }
      } catch (err) {
        if (!cancelled) setJoinError((err as Error).message);
      }
    }

    void enterRoom();

    const unsub = subscribeWsMessage((msg) => {
      if (msg.type === 'connected') {
        wsRef.current?.send(JSON.stringify({ type: 'subscribe_room', code: cleanCode }));
      } else if (msg.type === 'room_state' && msg.room?.code === cleanCode) {
        setRoom(msg.room);
      } else if (msg.type === 'kicked' || msg.type === 'room_closed') {
        alert(msg.message || 'Room ended.');
        navigate('/');
      }
    });

    return () => {
      cancelled = true;
      unsub();
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'unsubscribe_room' }));
      }
    };
  }, [code, playerToken, nickname, avatarConfig, navigate, subscribeWsMessage, wsRef]);

  useEffect(() => {
    if (!room || (room.status !== 'countdown' && room.status !== 'active')) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 100);
    return () => clearInterval(id);
  }, [room?.status]);

  useEffect(() => {
    if (!room) return;
    const prev = prevStatusRef.current;
    if (prev !== room.status) {
      prevStatusRef.current = room.status;
      if (room.status === 'countdown') {
        sfx.countdownTick();
        setAnswerText('');
        setSubmitFeedback(null);
      } else if (room.status === 'active') {
        sfx.roundStart();
        setTimeout(() => inputRef.current?.focus(), 60);
      } else if (room.status === 'round_results' && room.roundResult) {
        sfx.rareReveal();
      } else if (room.status === 'final_results') {
        sfx.primordialFanfare();
      }
    }
  }, [room]);

  if (joinError) {
    return (
      <main className="relative z-10 flex-1 flex items-center justify-center p-4">
        <div className="glass-card max-w-md w-full p-6 text-center space-y-4">
          <h2 className="font-display text-base font-semibold text-[#FF6B8A]">Unable to Join Room</h2>
          <p className="text-sm text-[#F5F7FF]">{joinError}</p>
          <button type="button" onClick={() => navigate('/')} className="glass-btn glass-btn--primary w-full">
            Return Home
          </button>
        </div>
      </main>
    );
  }

  if (!room) {
    return (
      <main className="relative z-10 flex-1 flex items-center justify-center p-4">
        <div className="glass-card max-w-sm w-full p-6 text-center">
          <div className="font-display text-xs text-[#72E5FF] animate-pulse">CONNECTING TO ROOM...</div>
        </div>
      </main>
    );
  }

  const isHost = room.hostPlayerId === playerToken;
  const me = room.players.find((p) => p.playerToken === playerToken);
  const maskedCode = preferences.streamerMode ? '•••••' : room.code;
  const inviteUrl = `${window.location.origin}/?room=${room.code}`;
  const activeMode = room.settings.gameMode || room.mode || 'classic';
  const sortedLeaderboard = [...room.players].sort((a, b) => b.score - a.score || b.roundPoints - a.roundPoints);

  const handleCopyInvite = async () => {
    sfx.click();
    await navigator.clipboard.writeText(inviteUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleLeave = async () => {
    sfx.click();
    await apiFetch(`/api/rooms/${room.code}/leave`, {
      method: 'POST',
      body: JSON.stringify({ playerToken }),
    }).catch(() => {});
    navigate('/');
  };

  const patchSettings = async (patch: Record<string, unknown>) => {
    if (!isHost) return;
    sfx.click();
    try {
      const res = await apiFetch<{ room: RoomState }>(`/api/rooms/${room.code}/settings`, {
        method: 'PATCH',
        body: JSON.stringify({ playerToken, ...patch }),
      });
      setRoom(res.room);
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const handleKickPlayer = async (targetToken: string) => {
    if (!isHost) return;
    sfx.click();
    await apiFetch(`/api/rooms/${room.code}/kick-player`, {
      method: 'POST',
      body: JSON.stringify({ playerToken, targetPlayerToken: targetToken }),
    }).catch(() => {});
  };

  const handleVoteKick = async (targetToken: string) => {
    sfx.click();
    try {
      await apiFetch(`/api/rooms/${room.code}/vote-kick`, {
        method: 'POST',
        body: JSON.stringify({ playerToken, targetPlayerToken: targetToken }),
      });
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const handleSwitchTeam = async (team: 'nova' | 'nebula') => {
    sfx.click();
    await apiFetch(`/api/rooms/${room.code}/team`, {
      method: 'POST',
      body: JSON.stringify({ playerToken, team }),
    }).catch(() => {});
  };

  const handleStartGame = async () => {
    sfx.click();
    try {
      await apiFetch(`/api/rooms/${room.code}/start`, {
        method: 'POST',
        body: JSON.stringify({ playerToken }),
      });
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const handleEndMatchEarly = async () => {
    if (!isHost) return;
    sfx.click();
    await apiFetch(`/api/rooms/${room.code}/end-match`, {
      method: 'POST',
      body: JSON.stringify({ playerToken }),
    }).catch(() => {});
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerText.trim() || submitting) return;
    const submitted = answerText.trim();
    setSubmitting(true);
    setSubmitFeedback(null);
    try {
      const res = await apiFetch<{
        accepted: boolean;
        valid: boolean;
        pointsEarned: number;
        totalScore: number;
        evaluation: EvalItem;
      }>(`/api/rooms/${room.code}/answer`, {
        method: 'POST',
        body: JSON.stringify({ playerToken, answer: submitted }),
      });
      sfx.brewSuccess();
      setAnswerText('');
      const ev = res.evaluation;
      setSubmitFeedback({
        type: 'ok',
        msg: `Accepted: "${ev.normalized_answer}" — ${ev.rarity_label} (${ev.rarity_score}/100)`,
        points: res.pointsEarned,
        rarityLabel: ev.rarity_label,
        tierColor: ev.tier_color,
      });
      setScorePop({ id: Date.now(), points: res.pointsEarned, color: ev.tier_color });
      setTimeout(() => setScorePop(null), 1400);
    } catch (err) {
      sfx.brewError();
      if (preferences.clearRefused) setAnswerText('');
      setSubmitFeedback({ type: 'err', msg: (err as Error).message });
    } finally {
      setSubmitting(false);
      inputRef.current?.focus();
    }
  };

  const handleMarkDone = async () => {
    sfx.click();
    await apiFetch(`/api/rooms/${room.code}/done`, {
      method: 'POST',
      body: JSON.stringify({ playerToken }),
    }).catch(() => {});
  };

  const handleNextRound = async () => {
    sfx.click();
    await apiFetch(`/api/rooms/${room.code}/next`, {
      method: 'POST',
      body: JSON.stringify({ playerToken }),
    }).catch(() => {});
  };

  const handleReturnToLobby = async () => {
    sfx.click();
    await apiFetch(`/api/rooms/${room.code}/lobby`, {
      method: 'POST',
      body: JSON.stringify({ playerToken }),
    }).catch(() => {});
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    wsRef.current?.send(JSON.stringify({ type: 'chat', text: chatText.trim() }));
    setChatText('');
  };

  const handleReportAnswer = async (ev: EvalItem) => {
    const key = ev.evaluationId || ev.answerId || ev.raw_answer;
    if (reportedIds.has(key)) return;
    sfx.click();
    await apiFetch('/api/reports', {
      method: 'POST',
      body: JSON.stringify({
        evaluationId: ev.evaluationId,
        questionId: room.roundResult?.question.id,
        rawAnswer: ev.raw_answer,
        reportedBy: nickname,
        reason: `Disputed ${ev.valid ? 'rarity' : 'rejection'} (${ev.rarity_score}/100)`,
      }),
    }).catch(() => {});
    setReportedIds((prev) => new Set(prev).add(key));
  };

  const handleShareFinal = async () => {
    if (!room.finalSummary) return;
    sfx.click();
    const lines = [
      `✨ ${websiteSettings.site_title || 'DUO'} — Room #${room.code}`,
      ...room.finalSummary.podium.slice(0, 3).map((p, idx) => `${['🥇', '🥈', '🥉'][idx]} ${p.nickname}: ${p.score.toLocaleString()} pts`),
    ];
    if (room.finalSummary.rarestAnswer) {
      lines.push(`🌌 Rarest Answer: "${room.finalSummary.rarestAnswer.answer}" (${room.finalSummary.rarestAnswer.rarityScore}/100)`);
    }
    await navigator.clipboard.writeText(lines.join('\n')).catch(() => {});
    setSharedCopied(true);
    setTimeout(() => setSharedCopied(false), 2200);
  };

  const countdownSec = room.countdownEndsAt ? Math.max(1, Math.ceil((room.countdownEndsAt - nowMs) / 1000)) : 3;
  const roundRemainingMs = room.roundEndsAt ? Math.max(0, room.roundEndsAt - nowMs) : 0;
  const roundRemainingSec = Math.ceil(roundRemainingMs / 1000);
  const roundTotalMs = (room.settings.roundTime || 30) * 1000;
  const timerPercent = Math.max(0, Math.min(100, (roundRemainingMs / roundTotalMs) * 100));

  return (
    <main className="relative z-10 flex-1 flex flex-col items-center px-3 sm:px-6 pt-4 pb-16 max-w-6xl w-full mx-auto">
      {/* Room Header Bar */}
      <div className="w-full glass-nav rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1 rounded-xl bg-[#050711]/70 border border-[#659BFF]/40 font-mono-num text-sm font-bold text-[#72E5FF]">
            #{maskedCode}
          </div>
          <button type="button" onClick={() => void handleCopyInvite()} className="glass-btn glass-btn--teal !py-1.5 !px-3 !text-xs">
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied!' : 'Invite Link'}</span>
          </button>
          <span className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-xs text-[#F5F7FF] capitalize">
            {activeMode} Mode
          </span>
          {room.settings.familyFriendly && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#4CE0B3]/15 border border-[#4CE0B3]/40 text-xs text-[#4CE0B3]">
              <ShieldCheck className="w-3.5 h-3.5" /> Family-Friendly
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isHost && activeMode === 'endless' && room.status !== 'lobby' && room.status !== 'final_results' && (
            <button type="button" onClick={() => void handleEndMatchEarly()} className="glass-btn glass-btn--purple !py-1.5 !px-3 !text-xs">
              <StopCircle className="w-3.5 h-3.5" /> End Endless
            </button>
          )}
          {websiteSettings.feature_flags.enableChat && (
            <button type="button" onClick={() => setShowChat((v) => !v)} className="glass-btn glass-btn--dark !py-1.5 !px-3 !text-xs">
              <MessageSquare className="w-3.5 h-3.5 text-[#72E5FF]" />
              <span>Chat ({room.chat.length})</span>
            </button>
          )}
          <button type="button" onClick={() => void handleLeave()} className="glass-btn glass-btn--danger !py-1.5 !px-3 !text-xs">
            <LogOut className="w-3.5 h-3.5" /> Leave
          </button>
        </div>
      </div>

      {/* Active Vote-Kick Banner */}
      {room.voteKicks && Object.keys(room.voteKicks).length > 0 && (
        <div className="w-full mb-3 space-y-2">
          {Object.entries(room.voteKicks).map(([targetTok, info]) => {
            const targetPlayer = room.players.find((p) => p.playerToken === targetTok);
            if (!targetPlayer) return null;
            const iVoted = info.voters.includes(playerToken);
            const isTarget = targetTok === playerToken;
            return (
              <div
                key={targetTok}
                className="p-3 rounded-2xl bg-[#FF6B8A]/15 border border-[#FF6B8A]/45 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span className="text-[#FFD8E0]">
                  Vote kick in progress for <strong>{targetPlayer.nickname}</strong>:{' '}
                  <strong className="font-mono-num text-[#F5F7FF]">{info.votes}/{info.needed}</strong> majority needed
                </span>
                {!isTarget && (
                  <div className="flex gap-2">
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => void handleKickPlayer(targetTok)}
                        className="glass-btn glass-btn--danger !py-1 !px-3 !text-xs"
                      >
                        Host Kick Now
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={iVoted}
                      onClick={() => void handleVoteKick(targetTok)}
                      className="glass-btn glass-btn--purple !py-1 !px-3 !text-xs"
                    >
                      {iVoted ? 'Voted' : 'Vote Kick'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Collapsible Chat Drawer */}
      <AnimatePresence>
        {showChat && websiteSettings.feature_flags.enableChat && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="w-full mb-4 overflow-hidden">
            <div className="glass-card p-3.5 space-y-2.5">
              <div className="max-h-36 overflow-y-auto space-y-1 text-sm bg-[#050711]/60 p-3 rounded-xl border border-white/10">
                {room.chat.length === 0 ? (
                  <div className="text-[#A5AEC5]">No messages yet.</div>
                ) : (
                  room.chat.map((m) => (
                    <div key={m.id} className={m.system ? 'text-[#72E5FF] italic' : 'text-[#F5F7FF]'}>
                      {!m.system && <strong className="text-[#659BFF]">{m.nickname}: </strong>}
                      <span>{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleSendChat} className="flex gap-2">
                <input
                  type="text"
                  maxLength={200}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Send a message to the room..."
                  className="glass-input !py-2 !text-sm flex-1"
                />
                <button type="submit" className="glass-btn glass-btn--purple !py-2 !px-4">
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== REDESIGNED HOST LOBBY ==================== */}
      {room.status === 'lobby' && (
        <div className="w-full space-y-4">
          {/* Lobby Sub-navigation */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5 flex-wrap">
              {[
                { key: 'overview' as const, label: `Lobby & Players (${room.players.length}/${room.settings.maxPlayers})`, icon: Users },
                { key: 'settings' as const, label: 'Game Modes & Settings', icon: Sliders },
                { key: 'topics' as const, label: `Topics & Packs (${room.settings.categories.length === 0 ? 'All' : room.settings.categories.length})`, icon: Layers },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = lobbyTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      sfx.click();
                      setLobbyTab(tab.key);
                    }}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-display font-semibold cursor-pointer transition ${
                      active
                        ? 'bg-gradient-to-r from-[#659BFF] to-[#72E5FF] text-[#050711] border-[#72E5FF]/60 shadow-[0_0_20px_rgba(101,155,255,0.3)]'
                        : 'bg-[#0B1020]/70 text-[#A5AEC5] border-white/10 hover:text-[#F5F7FF]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {isHost && (
              <button type="button" onClick={() => void handleStartGame()} className="glass-btn glass-btn--primary !py-2.5 !px-6">
                <Play className="w-4 h-4" /> START MATCH
              </button>
            )}
          </div>

          {/* TAB 1: LOBBY OVERVIEW, QR INVITE, SUMMARY & PLAYERS */}
          {lobbyTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Players List */}
              <div className="lg:col-span-7 glass-card p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#F5F7FF]">Players in Room</h2>
                    <p className="text-xs text-[#A5AEC5]">
                      Capacity: <strong className="text-[#72E5FF]">{room.players.length} / {room.settings.maxPlayers}</strong>
                    </p>
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => void patchSettings({ visibility: room.visibility === 'locked' ? 'public' : 'locked' })}
                      className={`glass-btn !py-1.5 !px-3 !text-xs ${room.visibility === 'locked' ? 'glass-btn--danger' : 'glass-btn--dark'}`}
                    >
                      {room.visibility === 'locked' ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      <span>{room.visibility === 'locked' ? 'Room Locked' : 'Lock Room'}</span>
                    </button>
                  )}
                </div>

                {/* Team Switcher in Team Mode */}
                {activeMode === 'team' && (
                  <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[#A5AEC5]">Choose your team:</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSwitchTeam('nova')}
                        className={`px-3 py-1 rounded-lg text-xs font-display font-semibold border cursor-pointer ${
                          me?.team === 'nova' ? 'bg-[#659BFF]/30 border-[#659BFF] text-[#F5F7FF]' : 'bg-white/5 border-white/10 text-[#A5AEC5]'
                        }`}
                      >
                        Team Nova (Blue)
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSwitchTeam('nebula')}
                        className={`px-3 py-1 rounded-lg text-xs font-display font-semibold border cursor-pointer ${
                          me?.team === 'nebula' ? 'bg-[#9B7BFF]/30 border-[#9B7BFF] text-[#F5F7FF]' : 'bg-white/5 border-white/10 text-[#A5AEC5]'
                        }`}
                      >
                        Team Nebula (Violet)
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto">
                  {room.players.map((p) => (
                    <div
                      key={p.playerToken}
                      className={`flex items-center justify-between p-3 rounded-xl border ${
                        p.playerToken === playerToken
                          ? 'bg-[#659BFF]/15 border-[#659BFF]/45'
                          : 'bg-white/[0.03] border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <DuoAvatar config={p.avatarConfig} size={38} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-sm text-[#F5F7FF] truncate">
                            <span className="truncate">{p.nickname}</span>
                            {p.isHost && (
                              <span title="Room Host">
                                <Crown className="w-3.5 h-3.5 text-[#FFD466] shrink-0" />
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#A5AEC5] flex items-center gap-1.5">
                            <span className={`w-1.5 h-1.5 rounded-full ${p.isConnected ? 'bg-[#4CE0B3]' : 'bg-[#FF6B8A]'}`} />
                            <span>{p.isConnected ? 'Ready' : 'Reconnecting'}</span>
                            {activeMode === 'team' && (
                              <span className={p.team === 'nebula' ? 'text-[#9B7BFF]' : 'text-[#659BFF]'}>
                                · {p.team === 'nebula' ? 'Nebula' : 'Nova'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {p.playerToken !== playerToken && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isHost ? (
                            <button
                              type="button"
                              onClick={() => void handleKickPlayer(p.playerToken)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FF6B8A]/15 hover:bg-[#FF6B8A]/30 border border-[#FF6B8A]/40 text-[11px] font-medium text-[#FFD8E0] cursor-pointer"
                              title="Host instant kick (no vote needed)"
                            >
                              <UserX className="w-3 h-3" /> Kick
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={Boolean(room.voteKicks?.[p.playerToken]?.voters.includes(playerToken))}
                              onClick={() => void handleVoteKick(p.playerToken)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-[#FF6B8A]/20 border border-white/15 text-[11px] text-[#A5AEC5] hover:text-[#FFD8E0] disabled:opacity-50 cursor-pointer"
                              title="Vote to kick player (majority removes)"
                            >
                              <UserX className="w-3 h-3" />
                              <span>
                                {room.voteKicks?.[p.playerToken]
                                  ? `Vote ${room.voteKicks[p.playerToken].votes}/${room.voteKicks[p.playerToken].needed}`
                                  : 'Vote Kick'}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: QR Invite & Active Match Configuration Summary */}
              <div className="lg:col-span-5 glass-card p-5 space-y-4">
                <div className="flex items-center gap-4 border-b border-white/10 pb-4">
                  <QrCodeCard value={inviteUrl} size={96} />
                  <div className="space-y-1.5 min-w-0">
                    <div className="text-xs font-display uppercase tracking-wider text-[#A5AEC5]">Invite Players</div>
                    <div className="font-mono-num text-2xl font-bold text-[#72E5FF] tracking-widest">#{maskedCode}</div>
                    <button type="button" onClick={() => void handleCopyInvite()} className="glass-btn glass-btn--teal !py-1.5 !px-3 !text-xs">
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Link Copied' : 'Copy Invite Link'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-sm">
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                    <div className="text-[11px] text-[#A5AEC5]">Game Mode</div>
                    <div className="font-display font-semibold text-[#F5F7FF] capitalize mt-0.5">{activeMode}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                    <div className="text-[11px] text-[#A5AEC5]">Answer Timer</div>
                    <div className="font-mono-num font-semibold text-[#72E5FF] mt-0.5">{room.settings.roundTime}s</div>
                  </div>
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                    <div className="text-[11px] text-[#A5AEC5]">Rounds</div>
                    <div className="font-mono-num font-semibold text-[#F5F7FF] mt-0.5">
                      {activeMode === 'endless' ? '∞ Endless' : `${room.settings.rounds} Rounds`}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                    <div className="text-[11px] text-[#A5AEC5]">Content Filter</div>
                    <div className="font-semibold text-[#4CE0B3] mt-0.5">
                      {room.settings.familyFriendly ? 'Family-Friendly' : 'Standard'}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button type="button" onClick={() => setLobbyTab('settings')} className="glass-btn glass-btn--dark flex-1 !py-2 !text-xs">
                    <Sliders className="w-3.5 h-3.5" /> {isHost ? 'Edit Settings' : 'View Settings'}
                  </button>
                  <button type="button" onClick={() => setLobbyTab('topics')} className="glass-btn glass-btn--dark flex-1 !py-2 !text-xs">
                    <Layers className="w-3.5 h-3.5" /> {isHost ? 'Choose Topics' : 'View Topics'}
                  </button>
                </div>

                {!isHost && (
                  <div className="p-3 rounded-xl bg-[#659BFF]/10 border border-[#659BFF]/30 text-center text-xs text-[#72E5FF]">
                    Waiting for host to start the match...
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: GAME MODES & FULL SETTINGS */}
          {lobbyTab === 'settings' && (
            <div className="glass-card p-5 space-y-6">
              {/* Game Modes Grid */}
              <div className="space-y-3">
                <h3 className="font-display text-base font-semibold text-[#F5F7FF]">Select Game Mode</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {GAME_MODES.map((m) => {
                    const Icon = m.icon;
                    const selected = activeMode === m.key;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        disabled={!isHost}
                        onClick={() => void patchSettings({ gameMode: m.key })}
                        className={`text-left p-4 rounded-2xl border transition ${
                          selected
                            ? 'bg-gradient-to-br from-[#659BFF]/25 to-[#9B7BFF]/20 border-[#72E5FF]/60 shadow-[0_0_24px_rgba(101,155,255,0.2)]'
                            : 'bg-white/[0.03] border-white/10 hover:border-white/25'
                        } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#F5F7FF]">
                          <Icon className="w-4 h-4 text-[#72E5FF]" />
                          <span>{m.name}</span>
                        </div>
                        <p className="text-xs text-[#A5AEC5] mt-1.5 leading-relaxed">{m.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Timer, Rounds, Max Players, Family-Friendly, Difficulty */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t border-white/10">
                {/* Answer Timer */}
                <div className="space-y-2">
                  <label className="font-display text-xs uppercase tracking-wider text-[#A5AEC5] flex items-center gap-1.5">
                    <Timer className="w-3.5 h-3.5 text-[#72E5FF]" /> Answer Timer (seconds)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {TIMER_PRESETS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={!isHost}
                        onClick={() => void patchSettings({ roundTime: sec })}
                        className={`px-3 py-1.5 rounded-xl text-xs font-mono-num border cursor-pointer ${
                          room.settings.roundTime === sec
                            ? 'bg-[#659BFF] text-[#050711] border-[#72E5FF] font-bold'
                            : 'bg-white/[0.04] border-white/10 text-[#F5F7FF]'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                    <input
                      type="number"
                      min={5}
                      max={300}
                      disabled={!isHost}
                      value={timerDraft}
                      onChange={(e) => setTimerDraft(e.target.value)}
                      onBlur={() => {
                        const n = Number(timerDraft);
                        if (Number.isFinite(n) && n >= 5 && n <= 300) {
                          if (n !== room.settings.roundTime) void patchSettings({ roundTime: Math.round(n) });
                        } else {
                          setTimerDraft(String(room.settings.roundTime));
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                      }}
                      className="glass-input !w-20 !py-1 !px-2 !text-xs text-center font-mono-num"
                      aria-label="Custom timer seconds"
                    />
                  </div>
                </div>

                {/* Number of Rounds */}
                <div className="space-y-2">
                  <label className="font-display text-xs uppercase tracking-wider text-[#A5AEC5] block">
                    Number of Rounds {activeMode === 'endless' ? '(Unlimited in Endless Mode)' : ''}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ROUND_PRESETS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        disabled={!isHost || activeMode === 'endless'}
                        onClick={() => void patchSettings({ rounds: r })}
                        className={`px-3 py-1.5 rounded-xl text-xs font-mono-num border cursor-pointer ${
                          room.settings.rounds === r && activeMode !== 'endless'
                            ? 'bg-[#659BFF] text-[#050711] border-[#72E5FF] font-bold'
                            : 'bg-white/[0.04] border-white/10 text-[#F5F7FF]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={50}
                      disabled={!isHost || activeMode === 'endless'}
                      value={roundsDraft}
                      onChange={(e) => setRoundsDraft(e.target.value)}
                      onBlur={() => {
                        const n = Number(roundsDraft);
                        if (Number.isFinite(n) && n >= 1 && n <= 50) {
                          if (n !== room.settings.rounds) void patchSettings({ rounds: Math.round(n) });
                        } else {
                          setRoundsDraft(String(room.settings.rounds));
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                      }}
                      className="glass-input !w-20 !py-1 !px-2 !text-xs text-center font-mono-num"
                      aria-label="Custom rounds"
                    />
                  </div>
                </div>

                {/* Max Player Capacity */}
                <div className="space-y-2">
                  <label className="font-display text-xs uppercase tracking-wider text-[#A5AEC5] block">
                    Maximum Player Capacity
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CAPACITY_PRESETS.map((cap) => (
                      <button
                        key={cap}
                        type="button"
                        disabled={!isHost}
                        onClick={() => void patchSettings({ maxPlayers: cap })}
                        className={`px-3 py-1.5 rounded-xl text-xs font-mono-num border cursor-pointer ${
                          room.settings.maxPlayers === cap
                            ? 'bg-[#9B7BFF] text-white border-[#C8B5FF] font-bold'
                            : 'bg-white/[0.04] border-white/10 text-[#F5F7FF]'
                        }`}
                      >
                        {cap} Players
                      </button>
                    ))}
                    <input
                      type="number"
                      min={2}
                      max={50}
                      disabled={!isHost}
                      value={maxPlayersDraft}
                      onChange={(e) => setMaxPlayersDraft(e.target.value)}
                      onBlur={() => {
                        const n = Number(maxPlayersDraft);
                        if (Number.isFinite(n) && n >= 2 && n <= 50) {
                          if (n !== room.settings.maxPlayers) void patchSettings({ maxPlayers: Math.round(n) });
                        } else {
                          setMaxPlayersDraft(String(room.settings.maxPlayers));
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                      }}
                      className="glass-input !w-20 !py-1 !px-2 !text-xs text-center font-mono-num"
                      aria-label="Custom max players"
                    />
                  </div>
                </div>

                {/* Family-Friendly Mode Toggle & Difficulty */}
                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() => void patchSettings({ familyFriendly: !room.settings.familyFriendly })}
                    className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition ${
                      room.settings.familyFriendly
                        ? 'bg-[#4CE0B3]/15 border-[#4CE0B3]/50'
                        : 'bg-white/[0.04] border-white/10'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    <div>
                      <div className="font-display text-sm font-semibold text-[#F5F7FF] flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#4CE0B3]" /> Family-Friendly Mode
                      </div>
                      <div className="text-xs text-[#A5AEC5]">Filters mature questions &amp; moderates AI/player content</div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${room.settings.familyFriendly ? 'bg-[#4CE0B3] text-[#050711]' : 'bg-white/10 text-[#A5AEC5]'}`}>
                      {room.settings.familyFriendly ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-xs text-[#A5AEC5] block mb-1">Question Difficulty</label>
                      <select
                        disabled={!isHost}
                        value={room.settings.difficulty || 'all'}
                        onChange={(e) => void patchSettings({ difficulty: e.target.value })}
                        className="glass-input !py-1.5 !text-sm"
                      >
                        <option value="all">All Difficulties</option>
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                        <option value="niche">Niche / Expert</option>
                      </select>
                    </div>

                    {(activeMode === 'survival' || activeMode === 'custom') && (
                      <div>
                        <label className="text-xs text-[#A5AEC5] block mb-1">Survival Min Points</label>
                        <input
                          type="number"
                          step={100}
                          min={0}
                          max={3000}
                          disabled={!isHost}
                          value={survivalMinDraft}
                          onChange={(e) => setSurvivalMinDraft(e.target.value)}
                          onBlur={() => {
                            const n = Number(survivalMinDraft);
                            const current = room.settings.survivalMinPoints ?? 300;
                            if (Number.isFinite(n) && n >= 0 && n <= 3000) {
                              if (n !== current) void patchSettings({ survivalMinPoints: Math.round(n) });
                            } else {
                              setSurvivalMinDraft(String(current));
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                          }}
                          className="glass-input !py-1.5 !text-sm font-mono-num"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: REDESIGNED TOPIC PICKER */}
          {lobbyTab === 'topics' && (
            <div className="glass-card p-5">
              <TopicPicker
                categories={categories}
                selectedIds={room.settings.categories}
                isHost={isHost}
                roomCode={room.code}
                playerToken={playerToken}
                familyFriendly={room.settings.familyFriendly}
                onChangeSelected={(ids) => void patchSettings({ categories: ids })}
                onCustomTopicCreated={(catId) => {
                  void refreshBootstrap();
                  const next = room.settings.categories.length === 0 ? [catId] : [...room.settings.categories, catId];
                  void patchSettings({ categories: next });
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* ==================== COUNTDOWN SCREEN ==================== */}
      {room.status === 'countdown' && room.currentQuestion && (
        <motion.div
          key="countdown"
          initial={{ scale: 0.94, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="glass-card w-full max-w-lg p-10 text-center space-y-4 my-auto"
        >
          <div className="font-display text-xs uppercase tracking-widest text-[#A5AEC5]">
            Round {room.currentRound} {activeMode === 'endless' ? '(Endless)' : `of ${room.totalRounds}`}
          </div>
          <span
            className="inline-block px-3.5 py-1 rounded-full text-xs font-semibold"
            style={{ backgroundColor: `${room.currentQuestion.categoryColor}25`, color: room.currentQuestion.categoryColor, border: `1px solid ${room.currentQuestion.categoryColor}55` }}
          >
            {room.currentQuestion.categoryName}
          </span>
          <div className="font-mono-num text-6xl font-bold text-[#72E5FF] py-2">{countdownSec}</div>
          <div className="text-lg text-[#F5F7FF]">Get ready to submit unlimited answers...</div>
        </motion.div>
      )}

      {/* ==================== ACTIVE GAMEPLAY + LIVE LEADERBOARD ==================== */}
      {room.status === 'active' && room.currentQuestion && (
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left 8 cols: Question, Unlimited Instant Submission, Accepted Answers */}
          <div className="lg:col-span-8 glass-card p-5 sm:p-6 space-y-4 relative">
            {/* Floating Animated +Points Pop */}
            <AnimatePresence>
              {scorePop && (
                <motion.div
                  key={scorePop.id}
                  initial={{ opacity: 0, y: 12, scale: 0.85 }}
                  animate={{ opacity: 1, y: -16, scale: 1.05 }}
                  exit={{ opacity: 0, y: -32 }}
                  className="absolute right-6 top-16 z-20 pointer-events-none font-mono-num text-2xl font-bold px-3 py-1 rounded-full bg-[#050711]/85 border border-white/25 shadow-lg"
                  style={{ color: scorePop.color }}
                >
                  +{scorePop.points.toLocaleString()}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Round Header & Server Timer */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-display text-xs uppercase tracking-wider text-[#A5AEC5]">
                  Round {room.currentRound}{activeMode === 'endless' ? '' : `/${room.totalRounds}`}
                </span>
                <span
                  className="px-2.5 py-0.5 rounded-full text-xs font-semibold"
                  style={{ backgroundColor: `${room.currentQuestion.categoryColor}25`, color: room.currentQuestion.categoryColor, border: `1px solid ${room.currentQuestion.categoryColor}55` }}
                >
                  {room.currentQuestion.categoryName}
                </span>
                {activeMode === 'speed' && (
                  <span className="px-2 py-0.5 rounded-full bg-[#72E5FF]/15 text-[#72E5FF] text-[11px] font-semibold">
                    ⚡ Speed Bonus Active
                  </span>
                )}
                {activeMode === 'survival' && (
                  <span className="px-2 py-0.5 rounded-full bg-[#FF6B8A]/15 text-[#FF6B8A] text-[11px] font-semibold">
                    Target: {room.settings.survivalMinPoints ?? 300}+ pts
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {room.currentQuestion.rulesNote && (
                  <button type="button" onClick={() => setShowRulesInfo((v) => !v)} className="inline-flex items-center gap-1 text-xs text-[#A5AEC5] hover:text-[#72E5FF]">
                    <Info className="w-3.5 h-3.5" /> Rules
                  </button>
                )}
                <span
                  className={`font-mono-num text-base font-bold px-3 py-1 rounded-xl border ${
                    roundRemainingSec <= 5
                      ? 'bg-[#FF6B8A]/25 border-[#FF6B8A] text-[#FFD8E0] animate-pulse'
                      : 'bg-[#050711]/70 border-white/15 text-[#72E5FF]'
                  }`}
                >
                  {roundRemainingSec}s
                </span>
              </div>
            </div>

            {/* Smooth Timer Progress Bar */}
            <div className="w-full h-2 rounded-full bg-[#050711]/70 overflow-hidden border border-white/10">
              <div
                className="h-full transition-all duration-100 rounded-full"
                style={{
                  width: `${timerPercent}%`,
                  background: roundRemainingSec <= 5 ? '#FF6B8A' : 'linear-gradient(90deg, #659BFF, #72E5FF)',
                }}
              />
            </div>

            {/* Prompt */}
            <div className="text-center py-3">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F7FF] leading-snug">
                {room.currentQuestion.prompt}
              </h2>
              {room.currentQuestion.hint && <p className="text-sm text-[#A5AEC5] mt-1">{room.currentQuestion.hint}</p>}
              {showRulesInfo && room.currentQuestion.rulesNote && (
                <div className="mt-2 p-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-[#72E5FF]">
                  {room.currentQuestion.rulesNote}
                </div>
              )}
            </div>

            {/* Unlimited Submission Box */}
            {me?.isEliminated ? (
              <div className="p-4 rounded-xl bg-[#FF6B8A]/15 border border-[#FF6B8A]/45 text-center text-sm text-[#FFD8E0]">
                You were eliminated in Survival Mode and are spectating the remaining survivors.
              </div>
            ) : !me?.isDoneRound ? (
              <form onSubmit={(e) => void handleSubmitAnswer(e)} className="flex gap-2.5">
                <input
                  ref={inputRef}
                  type="text"
                  maxLength={80}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  placeholder="Type any valid answer — unlimited submissions!"
                  className="glass-input flex-1 text-base"
                />
                <button type="submit" disabled={submitting || !answerText.trim()} className="glass-btn glass-btn--primary !px-6 shrink-0">
                  {submitting ? 'CHECKING...' : 'SUBMIT'}
                </button>
              </form>
            ) : (
              <div className="p-3 rounded-xl bg-[#659BFF]/15 border border-[#659BFF]/40 text-center text-xs font-display text-[#72E5FF]">
                LOCKED IN — WAITING FOR TIMER OR OTHER PLAYERS...
              </div>
            )}

            {/* Instant Validation Feedback */}
            {submitFeedback && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className={`p-3 rounded-xl border text-sm flex items-center justify-between gap-2 ${
                  submitFeedback.type === 'ok'
                    ? 'bg-[#659BFF]/15 border-[#72E5FF]/45 text-[#F5F7FF]'
                    : 'bg-[#FF6B8A]/15 border-[#FF6B8A]/50 text-[#FFD8E0]'
                }`}
              >
                <div className="flex items-center gap-2">
                  {submitFeedback.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 text-[#72E5FF] shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[#FF6B8A] shrink-0" />
                  )}
                  <span>{submitFeedback.msg}</span>
                </div>
                {submitFeedback.type === 'ok' && submitFeedback.points !== undefined && (
                  <span className="font-mono-num font-bold shrink-0" style={{ color: submitFeedback.tierColor || '#72E5FF' }}>
                    +{submitFeedback.points.toLocaleString()} pts
                  </span>
                )}
              </motion.div>
            )}

            {/* Player's Accepted Answers & Stats Bar */}
            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3 text-[#A5AEC5]">
                  <span>
                    Accepted: <strong className="text-[#F5F7FF] font-mono-num">{room.myLiveEvaluations.length}</strong>
                  </span>
                  <span>
                    Round Points: <strong className="text-[#72E5FF] font-mono-num">+{me?.roundPoints?.toLocaleString() ?? 0}</strong>
                  </span>
                  <span>
                    Total Score: <strong className="text-[#F5F7FF] font-mono-num">{me?.score?.toLocaleString() ?? 0}</strong>
                  </span>
                </div>
                {!me?.isDoneRound && !me?.isEliminated && (
                  <button type="button" onClick={() => void handleMarkDone()} className="glass-btn glass-btn--dark !py-1 !px-3 !text-xs">
                    I&apos;m Done
                  </button>
                )}
              </div>

              {room.myLiveEvaluations.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {room.myLiveEvaluations.map((ev, idx) => (
                    <span
                      key={ev.answerId || idx}
                      className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/15 text-xs"
                    >
                      <RarityOrb color={ev.tier_color} size={14} />
                      <span className="font-medium text-[#F5F7FF]">{ev.normalized_answer}</span>
                      <span className="font-mono-num font-bold" style={{ color: ev.tier_color }}>
                        +{ev.points}
                      </span>
                      {ev.is_duplicate && <span className="text-[10px] text-[#FF6B8A]">(split)</span>}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right 4 cols: Live Room-Specific Leaderboard */}
          <div className="lg:col-span-4 glass-card p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <h3 className="font-display text-xs uppercase tracking-wider text-[#72E5FF] flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" /> Live Room Leaderboard
              </h3>
              <span className="text-[11px] text-[#A5AEC5]">{room.players.length} players</span>
            </div>

            {/* Team Mode Live Totals */}
            {activeMode === 'team' && room.teamScores && (
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-[#659BFF]/15 border border-[#659BFF]/40 text-center">
                  <div className="text-[10px] font-display uppercase text-[#72E5FF]">Team Nova</div>
                  <div className="font-mono-num text-lg font-bold text-[#F5F7FF]">{room.teamScores.nova.toLocaleString()}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#9B7BFF]/15 border border-[#9B7BFF]/40 text-center">
                  <div className="text-[10px] font-display uppercase text-[#D4C2FF]">Team Nebula</div>
                  <div className="font-mono-num text-lg font-bold text-[#F5F7FF]">{room.teamScores.nebula.toLocaleString()}</div>
                </div>
              </div>
            )}

            <div className="space-y-1.5 max-h-[380px] overflow-y-auto">
              {sortedLeaderboard.map((p) => (
                <div
                  key={p.playerToken}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition ${
                    p.playerToken === playerToken
                      ? 'bg-[#659BFF]/15 border-[#72E5FF]/45'
                      : 'bg-white/[0.03] border-white/[0.08]'
                  } ${p.isEliminated ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-num text-xs font-bold text-[#72E5FF] w-5">#{p.rank}</span>
                    {p.rankDelta > 0 && <TrendingUp className="w-3.5 h-3.5 text-[#4CE0B3] shrink-0" />}
                    {p.rankDelta < 0 && <TrendingDown className="w-3.5 h-3.5 text-[#FF6B8A] shrink-0" />}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#F5F7FF] truncate">
                        {p.nickname} {p.isEliminated ? '(Out)' : ''}
                      </div>
                      <div className="text-[11px] text-[#A5AEC5]">
                        {p.submittedCount} accepted · <span className="text-[#4CE0B3]">+{p.roundPoints.toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="font-mono-num text-sm font-bold text-[#F5F7FF]">
                      {p.score.toLocaleString()}
                    </div>
                    {p.playerToken !== playerToken && (
                      <button
                        type="button"
                        disabled={!isHost && Boolean(room.voteKicks?.[p.playerToken]?.voters.includes(playerToken))}
                        onClick={() => (isHost ? void handleKickPlayer(p.playerToken) : void handleVoteKick(p.playerToken))}
                        className="p-1 rounded-lg bg-white/5 hover:bg-[#FF6B8A]/25 text-[#A5AEC5] hover:text-[#FF6B8A] disabled:opacity-40 cursor-pointer"
                        title={isHost ? 'Host Kick Now' : 'Vote Kick'}
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== ROUND RESULTS SCREEN ==================== */}
      {room.status === 'round_results' && room.roundResult && (
        <motion.div key="round-results" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="w-full space-y-4">
          <div className="glass-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="font-display text-xs uppercase tracking-wider text-[#A5AEC5]">
                  Round {room.roundResult.roundNumber} Standings
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5F7FF]">{room.roundResult.question.prompt}</h2>
              </div>

              <div className="flex gap-2">
                {isHost && activeMode === 'endless' && (
                  <button type="button" onClick={() => void handleEndMatchEarly()} className="glass-btn glass-btn--purple !py-2 !px-4 !text-xs">
                    End &amp; Final Standings
                  </button>
                )}
                {isHost ? (
                  <button type="button" onClick={() => void handleNextRound()} className="glass-btn glass-btn--primary !py-2.5 !px-5">
                    {activeMode === 'endless' || room.currentRound < room.totalRounds ? 'NEXT ROUND ▸' : 'FINAL STANDINGS ▸'}
                  </button>
                ) : (
                  <span className="text-xs font-display text-[#72E5FF]">Waiting for host...</span>
                )}
              </div>
            </div>

            {/* Top 3 Round Standings Podium + Full Rankings */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {room.roundResult.playerRoundTotals.slice(0, 3).map((row, idx) => (
                <div
                  key={row.playerToken}
                  className={`p-3.5 rounded-2xl border flex items-center justify-between ${
                    idx === 0
                      ? 'bg-gradient-to-br from-[#659BFF]/25 to-[#72E5FF]/15 border-[#72E5FF]/55'
                      : 'bg-white/[0.04] border-white/10'
                  }`}
                >
                  <div>
                    <div className="text-[10px] font-display uppercase text-[#72E5FF]">
                      {idx === 0 ? '1st Place' : idx === 1 ? '2nd Place' : '3rd Place'}
                    </div>
                    <div className="font-semibold text-base text-[#F5F7FF]">{row.nickname}</div>
                    <div className="text-xs text-[#4CE0B3]">+{(row.roundPoints + row.bonusPoints).toLocaleString()} this round</div>
                  </div>
                  <div className="font-mono-num text-lg font-bold text-[#F5F7FF]">{row.totalScore.toLocaleString()}</div>
                </div>
              ))}
            </div>

            {room.roundResult.playerRoundTotals.length > 3 && (
              <div className="space-y-1.5">
                {room.roundResult.playerRoundTotals.slice(3).map((row, idx) => (
                  <div key={row.playerToken} className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.03] border border-white/10 text-sm">
                    <span>
                      <strong className="font-mono-num text-[#72E5FF] mr-2">#{idx + 4}</strong>
                      {row.nickname}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-[#4CE0B3]">+{(row.roundPoints + row.bonusPoints).toLocaleString()}</span>
                      <span className="font-mono-num font-bold">{row.totalScore.toLocaleString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Top Pick & Solo Orbit Awards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {room.roundResult.topShelf && (
                <div className="p-3 rounded-xl bg-[#FFD466]/10 border border-[#FFD466]/40 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-display text-[10px] uppercase text-[#FFD466] flex items-center gap-1">
                      <Award className="w-3.5 h-3.5" /> Top Pick (+{room.roundResult.topShelf.bonus} bonus)
                    </div>
                    <div className="text-sm font-semibold text-[#F5F7FF] mt-0.5">
                      &ldquo;{room.roundResult.topShelf.answer}&rdquo; — {room.roundResult.topShelf.nickname}
                    </div>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-[#FFD466]">{room.roundResult.topShelf.rarityScore}/100</span>
                </div>
              )}

              {room.roundResult.strayCat && (
                <div className="p-3 rounded-xl bg-[#659BFF]/10 border border-[#659BFF]/35 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-display text-[10px] uppercase text-[#72E5FF]">Solo Orbit Award</div>
                    <div className="text-sm text-[#F5F7FF] mt-0.5">
                      {room.roundResult.strayCat.nickname} · {room.roundResult.strayCat.unjinxedCount} unique answer(s)
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* All Evaluated Answers */}
            <div className="space-y-2">
              <div className="font-display text-xs uppercase tracking-wider text-[#A5AEC5]">All Round Answers</div>
              {room.roundResult.evaluations.length === 0 ? (
                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 text-center text-sm text-[#A5AEC5]">
                  No valid answers submitted this round.
                </div>
              ) : (
                [...room.roundResult.evaluations]
                  .sort((a, b) => b.points - a.points || b.rarity_score - a.rarity_score)
                  .map((ev, idx) => {
                    const repKey = ev.evaluationId || ev.answerId || ev.raw_answer;
                    return (
                      <div key={`${ev.answerId || idx}`} className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-start gap-3">
                          <RarityOrb color={ev.tier_color} ruined={!ev.valid} size={26} />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-base text-[#F5F7FF]">{ev.normalized_answer}</span>
                              <span className="text-xs text-[#72E5FF]">by {ev.nickname}</span>
                              {ev.is_duplicate && (
                                <span className="px-2 py-0.5 rounded-full bg-[#FF6B8A]/20 border border-[#FF6B8A]/45 text-[#FFD8E0] text-[10px] font-semibold">
                                  DUPLICATE ×{ev.duplicate_count}
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[10px] text-[#A5AEC5]">
                                {ev.was_generated ? 'Curated Pool' : 'AI Dynamic'}
                              </span>
                            </div>
                            <p className="text-xs text-[#A5AEC5] mt-0.5">{ev.explanation}</p>
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between shrink-0 gap-1">
                          <span className="font-mono-num text-sm font-bold" style={{ color: ev.tier_color }}>
                            +{ev.points.toLocaleString()}
                          </span>
                          <span className="text-[11px] text-[#A5AEC5]">{ev.rarity_label} ({ev.rarity_score}/100)</span>
                          <button
                            type="button"
                            disabled={reportedIds.has(repKey)}
                            onClick={() => void handleReportAnswer(ev)}
                            className="inline-flex items-center gap-1 text-[10px] text-[#A5AEC5] hover:text-[#FF6B8A] disabled:opacity-40 cursor-pointer"
                          >
                            <Flag className="w-3 h-3" /> {reportedIds.has(repKey) ? 'Reported' : 'Report'}
                          </button>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* ==================== FINAL ROOM LEADERBOARD ==================== */}
      {room.status === 'final_results' && room.finalSummary && (
        <motion.div key="final-results" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="w-full space-y-4">
          <div className="glass-card p-6 text-center space-y-5">
            <div className="font-display text-xs uppercase tracking-widest text-[#72E5FF]">Match Complete · Room #{maskedCode}</div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F7FF]">
              {room.finalSummary.podium[0]?.nickname ?? 'Player'} Wins!
            </h2>

            {activeMode === 'team' && room.teamScores && (
              <div className="max-w-md mx-auto grid grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-[#659BFF]/20 border border-[#659BFF]/50">
                  <div className="text-xs font-display text-[#72E5FF]">TEAM NOVA</div>
                  <div className="font-mono-num text-2xl font-bold">{room.teamScores.nova.toLocaleString()}</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#9B7BFF]/20 border border-[#9B7BFF]/50">
                  <div className="text-xs font-display text-[#D4C2FF]">TEAM NEBULA</div>
                  <div className="font-mono-num text-2xl font-bold">{room.teamScores.nebula.toLocaleString()}</div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {room.finalSummary.podium.slice(0, 3).map((p, idx) => (
                <div
                  key={p.playerToken}
                  className={`p-4 rounded-2xl border flex flex-col items-center ${
                    idx === 0 ? 'bg-gradient-to-b from-[#659BFF]/25 to-[#0B1020]/80 border-[#72E5FF]/60' : 'bg-white/[0.04] border-white/10'
                  }`}
                >
                  <span className="font-display text-xs uppercase text-[#72E5FF] mb-2">
                    {['1st Place', '2nd Place', '3rd Place'][idx]}
                  </span>
                  <DuoAvatar config={p.avatarConfig} size={idx === 0 ? 68 : 54} />
                  <div className="text-lg font-bold text-[#F5F7FF] mt-2">{p.nickname}</div>
                  <div className="font-mono-num text-base font-bold text-[#72E5FF] mt-0.5">{p.score.toLocaleString()} pts</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
              {room.finalSummary.rarestAnswer && (
                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-[#9B7BFF]/40">
                  <div className="font-display text-[10px] uppercase text-[#9B7BFF]">Rarest Answer of the Match</div>
                  <div className="text-lg font-bold text-[#F5F7FF] mt-1">&ldquo;{room.finalSummary.rarestAnswer.answer}&rdquo;</div>
                  <div className="text-xs text-[#A5AEC5]">
                    {room.finalSummary.rarestAnswer.nickname} · Rarity {room.finalSummary.rarestAnswer.rarityScore}/100
                  </div>
                </div>
              )}
              {room.finalSummary.highestScoringAnswer && (
                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-[#72E5FF]/40">
                  <div className="font-display text-[10px] uppercase text-[#72E5FF]">Highest-Scoring Answer</div>
                  <div className="text-lg font-bold text-[#F5F7FF] mt-1">&ldquo;{room.finalSummary.highestScoringAnswer.answer}&rdquo;</div>
                  <div className="text-xs text-[#A5AEC5]">
                    {room.finalSummary.highestScoringAnswer.nickname} · +{room.finalSummary.highestScoringAnswer.points.toLocaleString()} pts
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2">
              {isHost && (
                <>
                  <button type="button" onClick={() => void handleStartGame()} className="glass-btn glass-btn--primary flex-1">
                    <RotateCcw className="w-4 h-4" /> Play Again
                  </button>
                  <button type="button" onClick={() => void handleReturnToLobby()} className="glass-btn glass-btn--teal flex-1">
                    Edit Lobby &amp; Settings
                  </button>
                </>
              )}
              <button type="button" onClick={() => void handleShareFinal()} className="glass-btn glass-btn--purple flex-1">
                <Share2 className="w-4 h-4" /> {sharedCopied ? 'Results Copied!' : 'Share Results'}
              </button>
              <button type="button" onClick={() => void handleLeave()} className="glass-btn glass-btn--dark flex-1">
                <Home className="w-4 h-4" /> Return Home
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </main>
  );
};
