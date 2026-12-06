import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Flame, Share2, Home, Trophy, Calendar, Play, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { sfx } from '../lib/audio';
import { PotionIcon } from '../components/PixelArt';

interface DailyQuestion {
  id: string;
  prompt: string;
  hint: string;
  rules_note: string;
  category_name: string;
  category_color: string;
}

interface DailyResultSummary {
  totalScore: number;
  highestRarity: number;
  percentile: number;
  answersSummary: Array<{
    questionId: string;
    prompt: string;
    evaluations: Array<{
      raw_answer: string;
      normalized_answer: string;
      valid: boolean;
      rarity_score: number;
      points: number;
      rarity_label: string;
      potion_name: string;
      tier_color: string;
      explanation: string;
    }>;
  }>;
}

export const DailyPage: React.FC<{ onOpenAuth: () => void }> = ({ onOpenAuth }) => {
  const navigate = useNavigate();
  const { playerToken, nickname, user, scoringSettings, websiteSettings } = useApp();

  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [challenge, setChallenge] = useState<{
    id: string;
    challengeNumber: number;
    challengeDate: string;
    title: string;
    roundTime: number;
    questions: DailyQuestion[];
    totalBrewers: number;
  } | null>(null);
  const [archive, setArchive] = useState<
    Array<{
      id: string;
      challenge_number: number;
      challenge_date: string;
      title: string;
      participants: number;
      completed: { total_score: number } | null;
    }>
  >([]);
  const [leaderboard, setLeaderboard] = useState<
    Array<{ nickname: string; total_score: number; highest_rarity: number; player_token: string }>
  >([]);
  const [myResult, setMyResult] = useState<DailyResultSummary | null>(null);
  const [nextResetMs, setNextResetMs] = useState(0);

  // Active solo game state
  const [phase, setPhase] = useState<'intro' | 'playing' | 'submitting' | 'done'>('intro');
  const [roundIdx, setRoundIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [inputVal, setInputVal] = useState('');
  const [roundAnswers, setRoundAnswers] = useState<Record<string, string[]>>({});
  const [copiedShare, setCopiedShare] = useState(false);

  const loadDaily = async (dateStr: string) => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        challenge: typeof challenge;
        leaderboard: typeof leaderboard;
        myResult: DailyResultSummary | null;
        nextResetMs: number;
        archive: typeof archive;
      }>(`/api/daily?date=${encodeURIComponent(dateStr)}&playerToken=${encodeURIComponent(playerToken)}`);

      setChallenge(res.challenge);
      setLeaderboard(res.leaderboard ?? []);
      setMyResult(res.myResult);
      setNextResetMs(res.nextResetMs ?? 0);
      setArchive(res.archive ?? []);
      setPhase(res.myResult ? 'done' : 'intro');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDaily(selectedDate);
  }, [selectedDate, playerToken]);

  useEffect(() => {
    if (phase !== 'playing' || !challenge) return;
    if (timeLeft <= 0) {
      handleNextQuestion();
      return;
    }
    const id = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(id);
  }, [phase, timeLeft, challenge, roundIdx]);

  const startPlay = () => {
    if (!challenge) return;
    sfx.roundStart();
    setRoundIdx(0);
    setRoundAnswers({});
    setInputVal('');
    setTimeLeft(challenge.roundTime || 30);
    setPhase('playing');
  };

  const addCurrentAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    const q = challenge.questions[roundIdx];
    const clean = inputVal.trim();
    if (!clean) return;
    const existing = roundAnswers[q.id] ?? [];
    if (existing.length >= 4) return;
    if (existing.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      sfx.brewError();
      return;
    }
    sfx.brewSuccess();
    setRoundAnswers({ ...roundAnswers, [q.id]: [...existing, clean] });
    setInputVal('');
  };

  const handleNextQuestion = () => {
    if (!challenge) return;
    if (roundIdx + 1 < challenge.questions.length) {
      sfx.click();
      setRoundIdx((r) => r + 1);
      setInputVal('');
      setTimeLeft(challenge.roundTime || 30);
    } else {
      void submitAllRounds();
    }
  };

  const submitAllRounds = async () => {
    if (!challenge) return;
    setPhase('submitting');
    try {
      const payloadRounds = challenge.questions.map((q) => ({
        questionId: q.id,
        answers: roundAnswers[q.id] ?? [],
      }));
      const res = await apiFetch<{
        result: DailyResultSummary;
        leaderboard: typeof leaderboard;
      }>('/api/daily/submit', {
        method: 'POST',
        body: JSON.stringify({
          challengeId: challenge.id,
          playerToken,
          nickname: nickname.trim() || 'Hazel',
          rounds: payloadRounds,
        }),
      });
      setMyResult(res.result);
      if (res.leaderboard) setLeaderboard(res.leaderboard);
      sfx.primordialFanfare();
      setPhase('done');
      void loadDaily(selectedDate);
    } catch (err) {
      alert((err as Error).message);
      setPhase('intro');
    }
  };

  const handleShare = async () => {
    if (!challenge || !myResult) return;
    sfx.click();
    const text = `🧪 ${websiteSettings.site_title} ${challenge.title} (${challenge.challengeDate})\n⭐ Score: ${myResult.totalScore.toLocaleString()} pts (Top ${Math.max(1, 100 - myResult.percentile)}%)\n🔥 Highest Rarity: ${myResult.highestRarity}/100`;
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  const resetHours = Math.floor(nextResetMs / 3600000);
  const resetMins = Math.floor((nextResetMs % 3600000) / 60000);

  if (loading) {
    return (
      <main className="relative z-10 flex-1 flex items-center justify-center p-4">
        <div className="glass-card p-6 font-display text-xs text-[#72E5FF]">LOADING DAILY ORBIT...</div>
      </main>
    );
  }

  if (!challenge) {
    return (
      <main className="relative z-10 flex-1 flex items-center justify-center p-4">
        <div className="pixel-card p-6 text-center space-y-4">
          <p className="text-xl">No Daily Brew found for {selectedDate}.</p>
          <button type="button" onClick={() => navigate('/')} className="pixel-btn pixel-btn--primary">
            HOME
          </button>
        </div>
      </main>
    );
  }

  const tiers = [...(scoringSettings?.tiers ?? [])].sort((a, b) => a.min - b.min);
  const tierCounts: Record<string, number> = {};
  if (myResult) {
    for (const r of myResult.answersSummary) {
      for (const ev of r.evaluations) {
        if (ev.valid) {
          tierCounts[ev.rarity_label] = (tierCounts[ev.rarity_label] || 0) + 1;
        }
      }
    }
  }

  return (
    <main className="relative z-10 flex-1 flex flex-col items-center px-3 sm:px-4 pt-4 pb-32 max-w-[660px] w-full mx-auto space-y-3">
      {/* Header Pill */}
      <div className="w-full flex items-center justify-between gap-2">
        <div className="px-3.5 py-1.5 bg-[#16101d] border-[3px] border-[#0e0a14] font-display text-[10px] text-[#ffd43b] flex items-center gap-2">
          <Flame className="w-3.5 h-3.5" />
          <span>
            {challenge.title.toUpperCase()} · {challenge.challengeDate}
          </span>
        </div>
        <button type="button" onClick={() => navigate('/')} className="pixel-btn pixel-btn--dark !py-1.5 !px-3 !text-[9px]">
          ◂ LEAVE
        </button>
      </div>

      {/* ==================== INTRO PHASE ==================== */}
      {phase === 'intro' && (
        <div className="pixel-card w-full p-5 text-center space-y-4">
          <h1 className="font-display text-lg text-[#ffd43b]">{challenge.title}</h1>
          <p className="text-xl text-[#f6ecd4]">
            3 shared daily questions · {challenge.roundTime}s per round · Up to 4 brews per question!
          </p>
          <div className="text-base text-[#b3a3c4]">
            {challenge.totalBrewers} brewers have completed this challenge · Next brew in {resetHours}h {resetMins}m
          </div>

          <button type="button" onClick={startPlay} className="glass-btn glass-btn--primary w-full !py-3.5">
            <Play className="w-4 h-4" /> START DAILY ORBIT
          </button>
        </div>
      )}

      {/* ==================== PLAYING PHASE ==================== */}
      {phase === 'playing' && challenge.questions[roundIdx] && (
        <div className="pixel-card w-full p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-display text-[10px] text-[#b3a3c4]">
              PROMPT {roundIdx + 1} OF {challenge.questions.length}
            </span>
            <span className="font-display text-sm text-[#ffd43b] px-2.5 py-1 bg-[#16101d] border-2 border-[#0e0a14]">
              {timeLeft}s
            </span>
          </div>

          <div className="w-full h-2.5 bg-[#16101d] border-2 border-[#0e0a14]">
            <div
              className="h-full bg-[#b6f24a] transition-all duration-300"
              style={{ width: `${(timeLeft / (challenge.roundTime || 30)) * 100}%` }}
            />
          </div>

          <div className="text-center py-2">
            <h2 className="text-3xl font-bold text-[#f6ecd4]">{challenge.questions[roundIdx].prompt}</h2>
            {challenge.questions[roundIdx].hint && (
              <p className="text-base text-[#b3a3c4] mt-1">{challenge.questions[roundIdx].hint}</p>
            )}
          </div>

          <form onSubmit={addCurrentAnswer} className="flex gap-2">
            <input
              type="text"
              autoFocus
              maxLength={80}
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="Brew a rare answer..."
              disabled={(roundAnswers[challenge.questions[roundIdx].id]?.length ?? 0) >= 4}
              className="pixel-input flex-1"
            />
            <button
              type="submit"
              disabled={!inputVal.trim() || (roundAnswers[challenge.questions[roundIdx].id]?.length ?? 0) >= 4}
              className="glass-btn glass-btn--primary !px-5"
            >
              SUBMIT
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(roundAnswers[challenge.questions[roundIdx].id] ?? []).map((a, i) => (
                <span key={i} className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#302343] border border-[#0e0a14]">
                  <PotionIcon color="#b6f24a" size={16} /> {a}
                </span>
              ))}
            </div>
            <button type="button" onClick={handleNextQuestion} className="pixel-btn pixel-btn--gold !py-1.5 !px-3 !text-[10px]">
              {roundIdx + 1 < challenge.questions.length ? 'NEXT PROMPT ▸' : 'FINISH & SCORE ▸'}
            </button>
          </div>
        </div>
      )}

      {/* ==================== SUBMITTING PHASE ==================== */}
      {phase === 'submitting' && (
        <div className="glass-card w-full p-8 text-center font-display text-xs text-[#72E5FF] animate-pulse">
          SCORING YOUR DAILY ORBIT WITH DUO AI...
        </div>
      )}

      {/* ==================== RESULTS & SUMMARY PHASE ==================== */}
      {phase === 'done' && myResult && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full space-y-3">
          {/* Score Hero Card matching reference Daily Brew Summary */}
          <div className="pixel-card p-5 text-center space-y-4">
            <div>
              <span className="font-display text-3xl sm:text-4xl text-[#ffd43b]">
                {myResult.totalScore.toLocaleString()}
              </span>
              <span className="text-xl text-[#b3a3c4] ml-2">points</span>
            </div>

            <div className="text-xl text-[#f6ecd4]">
              Better than <strong className="text-[#b6f24a]">{myResult.percentile}%</strong> of today&apos;s other brewers
              <div className="text-base text-[#b3a3c4] mt-0.5">{challenge.totalBrewers} brewers today</div>
            </div>

            {/* Potion Tier Tally */}
            <div className="flex flex-wrap items-center justify-center gap-4 py-2">
              {tiers.map((t) => {
                const count = tierCounts[t.label] || 0;
                return (
                  <div key={t.key} className={`flex flex-col items-center ${count === 0 ? 'opacity-40' : ''}`}>
                    <PotionIcon color={t.color} size={32} />
                    <span className="font-display text-[10px] mt-1">×{count}</span>
                  </div>
                );
              })}
            </div>

            {!user && (
              <div className="space-y-2 pt-1">
                <p className="text-base text-[#b3a3c4]">Your streak and past brews are saved on this device.</p>
                <button type="button" onClick={onOpenAuth} className="pixel-btn pixel-btn--purple !py-2 !px-4 !text-[10px]">
                  SIGN IN TO KEEP THEM
                </button>
              </div>
            )}

            <div className="flex gap-2.5 pt-2">
              <button type="button" onClick={() => navigate('/')} className="pixel-btn pixel-btn--dark !px-4">
                <Home className="w-4 h-4" /> HOME
              </button>
              <button type="button" onClick={() => void handleShare()} className="pixel-btn pixel-btn--primary flex-1">
                <Share2 className="w-4 h-4" /> {copiedShare ? 'COPIED TO CLIPBOARD!' : 'SHARE'}
              </button>
            </div>
          </div>

          {/* Round-by-Round Breakdown */}
          <div className="pixel-card p-4 space-y-4">
            {myResult.answersSummary.map((r, idx) => (
              <div key={r.questionId} className="space-y-2">
                <div className="text-xl font-bold text-[#f6ecd4]">
                  <span className="text-[#b3a3c4] mr-2">{idx + 1}</span>
                  {r.prompt}
                </div>
                {r.evaluations.length === 0 ? (
                  <div className="p-2 bg-[#16101d] text-base text-[#b3a3c4]">No answers submitted.</div>
                ) : (
                  r.evaluations.map((ev, j) => (
                    <div
                      key={j}
                      className="flex items-center justify-between gap-2 p-2.5 bg-[#16101d] border-2 border-[#0e0a14]"
                    >
                      <div className="flex items-center gap-2.5">
                        <PotionIcon color={ev.tier_color} ruined={!ev.valid} size={26} />
                        <div>
                          <div className="text-xl font-bold text-[#f6ecd4]">{ev.normalized_answer}</div>
                          <div className="text-sm text-[#b3a3c4]">{ev.explanation}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-display text-xs" style={{ color: ev.valid ? ev.tier_color : '#ff5d73' }}>
                          {ev.points.toLocaleString()}
                        </div>
                        <div className="font-display text-[8px] text-[#b3a3c4]">
                          {ev.valid ? `${ev.rarity_score}/100` : 'INVALID'}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Daily Leaderboard & Previous Challenges Archive */}
      <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="pixel-card p-4 space-y-2">
          <div className="font-display text-[10px] text-[#ffd43b] flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" /> DAILY LEADERBOARD
          </div>
          {leaderboard.length === 0 ? (
            <p className="text-base text-[#b3a3c4]">Be the first on today&apos;s board!</p>
          ) : (
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {leaderboard.map((row, idx) => (
                <div key={idx} className="flex items-center justify-between px-2.5 py-1.5 bg-[#16101d] border border-[#0e0a14]">
                  <span className="text-lg">
                    <strong className="font-display text-[10px] text-[#ffd43b] mr-2">#{idx + 1}</strong>
                    {row.nickname}
                  </span>
                  <span className="font-display text-[10px] text-[#b6f24a]">
                    {Number(row.total_score).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pixel-card p-4 space-y-2">
          <div className="font-display text-[10px] text-[#d6a4ff] flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" /> PREVIOUS CHALLENGES
          </div>
          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {archive.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  sfx.click();
                  setSelectedDate(item.challenge_date);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 border text-left cursor-pointer ${
                  selectedDate === item.challenge_date
                    ? 'bg-[#302343] border-[#ffd43b]'
                    : 'bg-[#16101d] border-[#0e0a14] hover:border-[#45345c]'
                }`}
              >
                <div>
                  <div className="text-lg font-bold text-[#f6ecd4]">{item.title}</div>
                  <div className="text-xs text-[#b3a3c4]">{item.challenge_date}</div>
                </div>
                {item.completed ? (
                  <span className="inline-flex items-center gap-1 font-display text-[9px] text-[#b6f24a]">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {item.completed.total_score}
                  </span>
                ) : (
                  <span className="font-display text-[8px] text-[#ffd43b]">PLAY</span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
};
