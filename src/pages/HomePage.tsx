import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Sparkles,
  Flame,
  AlertTriangle,
  Plus,
  Compass,
  Zap,
  ShieldAlert,
  ArrowRight,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { sfx } from '../lib/audio';
import { DuoAvatar, DuoLogo, RarityOrb } from '../components/SpaceTheme';

interface HomePageProps {
  onOpenCustomize: () => void;
  onOpenFindRoom: () => void;
  onOpenHowToPlay: () => void;
  onOpenAchievements: () => void;
  onOpenAuth: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  onOpenCustomize,
  onOpenFindRoom,
  onOpenHowToPlay,
  onOpenAchievements,
  onOpenAuth,
}) => {
  const {
    playerToken,
    nickname,
    setNickname,
    avatarConfig,
    websiteSettings,
    scoringSettings,
    onlineStats,
    user,
  } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [roomCodeInput, setRoomCodeInput] = useState(() => (searchParams.get('room') || '').toUpperCase());
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    const invited = searchParams.get('room');
    if (invited) setRoomCodeInput(invited.toUpperCase());
  }, [searchParams]);

  const ensureValidName = (): string | null => {
    const clean = nickname.trim();
    if (!clean) {
      setError('Please enter a display name before launching a room.');
      sfx.brewError();
      return null;
    }
    if (websiteSettings.feature_flags.requireAccount && !user) {
      setError('Sign in is required to play while guest access is disabled.');
      onOpenAuth();
      return null;
    }
    return clean;
  };

  const handleCreateRoom = async () => {
    const clean = ensureValidName();
    if (!clean) return;
    setError('');
    setBusyAction('create');
    sfx.click();
    try {
      const res = await apiFetch<{ room: { code: string } }>('/api/rooms/create', {
        method: 'POST',
        body: JSON.stringify({
          playerToken,
          nickname: clean,
          avatarConfig,
          visibility: 'public',
          mode: 'classic',
        }),
      });
      navigate(`/room/${res.room.code}`);
    } catch (err) {
      sfx.brewError();
      setError((err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinByCode = async (e?: React.FormEvent, explicitCode?: string) => {
    if (e) e.preventDefault();
    const clean = ensureValidName();
    if (!clean) return;
    const code = (explicitCode ?? roomCodeInput).trim().toUpperCase().replace(/^#/, '');
    if (!code) {
      setError('Enter a 5-character room code to join.');
      sfx.brewError();
      return;
    }
    setError('');
    setBusyAction('join');
    sfx.click();
    try {
      const res = await apiFetch<{ room: { code: string } }>('/api/rooms/join', {
        method: 'POST',
        body: JSON.stringify({ code, playerToken, nickname: clean, avatarConfig }),
      });
      navigate(`/room/${res.room.code}`);
    } catch (err) {
      sfx.brewError();
      setError((err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickPlay = async (cursed = false) => {
    const clean = ensureValidName();
    if (!clean) return;
    setError('');
    setBusyAction(cursed ? 'cursed' : 'quick');
    sfx.click();
    try {
      const res = await apiFetch<{ room: { code: string } }>('/api/rooms/quickplay', {
        method: 'POST',
        body: JSON.stringify({ playerToken, nickname: clean, avatarConfig, cursed }),
      });
      navigate(`/room/${res.room.code}`);
    } catch (err) {
      sfx.brewError();
      setError((err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const labels = websiteSettings.button_labels;
  const nav = websiteSettings.navigation_config;
  const flags = websiteSettings.feature_flags;
  const tiers = [...(scoringSettings?.tiers ?? [])].sort((a, b) => b.points - a.points);

  return (
    <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-3 sm:px-6 py-8 sm:py-10 max-w-6xl w-full mx-auto">
      {/* Hero Brand Header */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="text-center mb-7 space-y-2.5"
      >
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.06] border border-white/15 backdrop-blur-md text-xs text-[#72E5FF] font-medium mb-1">
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI-Powered Dynamic Rarity Trivia</span>
        </div>

        <div>
          <DuoLogo size="lg" text={websiteSettings.logo_text || 'DUO'} logoUrl={websiteSettings.logo_url} />
        </div>

        <p className="text-base sm:text-lg text-[#A5AEC5] max-w-lg mx-auto">
          {websiteSettings.tagline}
        </p>
      </motion.div>

      {flags.maintenanceMode && (
        <div className="w-full max-w-xl mb-4 p-3.5 rounded-2xl bg-[#FF6B8A]/15 border border-[#FF6B8A]/45 backdrop-blur-lg text-[#FFD8E0] flex items-center gap-3 text-sm">
          <AlertTriangle className="w-5 h-5 text-[#FF6B8A] shrink-0" />
          <span>Maintenance mode is currently active. Only authorized administrators may launch rooms.</span>
        </div>
      )}

      {/* Main Split Grid: Play Glass Console + Rarity Spectrum Card */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5 items-start max-w-5xl">
        {/* Primary Liquid Glass Play Console */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="lg:col-span-7 glass-card p-5 sm:p-6 space-y-4"
        >
          {error && (
            <div className="p-3 rounded-xl bg-[#FF6B8A]/15 border border-[#FF6B8A]/40 text-sm text-[#FFD8E0]">
              {error}
            </div>
          )}

          {/* Avatar + Display Name */}
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onOpenCustomize();
              }}
              className="group flex flex-col items-center gap-1 p-1.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/15 hover:border-[#72E5FF]/50 transition cursor-pointer shrink-0"
              title="Customize your emblem"
            >
              <DuoAvatar config={avatarConfig} size={50} />
              <span className="text-[10px] font-display uppercase tracking-wider text-[#72E5FF]">Emblem</span>
            </button>

            <div className="flex-1">
              <label
                htmlFor="nickname-input"
                className="text-xs font-display uppercase tracking-wider text-[#A5AEC5] block mb-1.5"
              >
                Display Name
              </label>
              <input
                id="nickname-input"
                type="text"
                maxLength={24}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Enter your player name"
                className="glass-input text-base font-medium"
              />
            </div>
          </div>

          {/* Primary Actions: Create Room & Browse Rooms */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleCreateRoom()}
              className="glass-btn glass-btn--primary !py-3.5 w-full"
            >
              <Plus className="w-4 h-4" />
              <span>{busyAction === 'create' ? 'CREATING...' : labels.createRoom || 'CREATE ROOM'}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => {
                sfx.click();
                onOpenFindRoom();
              }}
              className="glass-btn glass-btn--teal !py-3 w-full flex-col !gap-0.5"
            >
              <span className="inline-flex items-center gap-1.5">
                <Compass className="w-4 h-4" />
                {labels.findRoom || 'BROWSE ROOMS'}
              </span>
              <span className="text-[11px] font-body text-[#A5AEC5] font-normal">
                {onlineStats.openRooms} open lobbies
              </span>
            </button>
          </div>

          {/* Join by Room Code */}
          <form onSubmit={(e) => void handleJoinByCode(e)} className="flex gap-2.5">
            <input
              type="text"
              maxLength={8}
              value={roomCodeInput}
              onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
              placeholder="ROOM CODE"
              aria-label="Room code"
              className="glass-input flex-1 text-center font-mono-num tracking-[0.16em] uppercase"
            />
            <button
              type="submit"
              disabled={busyAction !== null}
              className="glass-btn glass-btn--purple !px-6 shrink-0"
            >
              <span>{busyAction === 'join' ? '...' : labels.joinRoom || 'JOIN'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Divider */}
          {(nav.showQuickPlay || nav.showDailyChallenge) && (
            <div className="flex items-center gap-3 py-0.5">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-[11px] font-display uppercase tracking-widest text-[#A5AEC5]">or play instantly</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>
          )}

          {/* Quick Match & Daily Orbit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {nav.showQuickPlay && (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleQuickPlay(false)}
                  className="glass-btn glass-btn--gold flex-1 !py-3 flex-col !gap-0.5"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-[#72E5FF]" />
                    {labels.quickPlay || 'QUICK MATCH'}
                  </span>
                  <span className="text-[11px] font-body text-[#A5AEC5] font-normal">
                    {onlineStats.quickPlayPlayers} in queue
                  </span>
                </button>

                {flags.enableCursedMode && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleQuickPlay(true)}
                    className="glass-btn glass-btn--dark !px-3.5 flex-col !gap-0.5 border-[#9B7BFF]/35"
                    title="Anomaly Quick Match — Duplicate answers trigger interface glitches!"
                  >
                    <ShieldAlert className="w-4 h-4 text-[#9B7BFF]" />
                    <span className="text-[11px] font-mono-num text-[#A5AEC5]">{onlineStats.cursedQuickPlayPlayers}</span>
                  </button>
                )}
              </div>
            )}

            {nav.showDailyChallenge && (
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  navigate('/daily');
                }}
                className="glass-btn glass-btn--dark shine-sweep overflow-hidden !py-3 flex-col !gap-0.5 border-[#659BFF]/40"
              >
                <span className="inline-flex items-center gap-1.5 text-[#72E5FF]">
                  <Flame className="w-4 h-4" />
                  {labels.dailyChallenge || 'DAILY ORBIT'}
                </span>
                <span className="text-[11px] font-body text-[#A5AEC5] font-normal">
                  3 daily prompts · Solo leaderboard
                </span>
              </button>
            )}
          </div>
        </motion.div>

        {/* Right Column: Liquid Glass Rarity Spectrum & Live Telemetry */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="lg:col-span-5 glass-card p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F5F7FF] uppercase tracking-wider">
                Rarity Spectrum
              </h2>
              <p className="text-xs text-[#A5AEC5]">Any valid answer accepted — rarer answers score higher</p>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#659BFF]/15 border border-[#659BFF]/35 text-xs text-[#72E5FF]">
              <Users className="w-3.5 h-3.5" />
              <span className="font-mono-num">{onlineStats.onlinePlayers}</span>
            </div>
          </div>

          <div className="space-y-2">
            {tiers.map((tier) => (
              <div
                key={tier.key}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08]"
              >
                <div className="flex items-center gap-2.5">
                  <RarityOrb color={tier.color} size={20} />
                  <div>
                    <div className="text-sm font-semibold text-[#F5F7FF] leading-tight">{tier.label}</div>
                    <div className="text-[11px] text-[#A5AEC5]">Score {tier.min}–{tier.max}</div>
                  </div>
                </div>
                <span className="font-mono-num text-sm font-bold" style={{ color: tier.color }}>
                  {tier.points.toLocaleString()}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs text-[#A5AEC5]">
            <button type="button" onClick={onOpenHowToPlay} className="hover:text-[#72E5FF] cursor-pointer transition">
              Scoring Rules
            </button>
            <button type="button" onClick={onOpenAchievements} className="hover:text-[#72E5FF] cursor-pointer transition">
              Achievements
            </button>
            <button type="button" onClick={() => navigate('/daily')} className="hover:text-[#72E5FF] cursor-pointer transition">
              Daily Leaderboard
            </button>
          </div>
        </motion.div>
      </div>
    </main>
  );
};
