import React, { useEffect, useState } from 'react';
import { X, Shuffle, Sparkles, Trophy, Users, Volume2, EyeOff, Zap, LogOut, Award } from 'lucide-react';
import { useApp, type AvatarConfig } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { sfx } from '../lib/audio';
import { PetAvatar, PotionIcon, FUR_PALETTES, EYE_COLORS } from './PixelArt';

const ModalShell: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; maxWidth?: string }> = ({
  title,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 overflow-y-auto"
    >
      <div className={`glass-card w-full ${maxWidth} p-5 sm:p-6 my-auto relative max-h-[90vh] overflow-y-auto`}>
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3.5 mb-4">
          <h2 className="font-display text-base font-semibold text-[#F5F7FF] tracking-wide">{title}</h2>
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onClose();
            }}
            className="glass-btn glass-btn--dark !p-1.5 !rounded-xl"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const HowToPlayModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { scoringSettings, websiteSettings } = useApp();
  const tiers = [...(scoringSettings?.tiers ?? [])].sort((a, b) => a.min - b.min);
  const dupRule = scoringSettings?.duplicate_rule ?? 'split';

  return (
    <ModalShell title={`How to Play ${websiteSettings.logo_text || 'DUO'}`} onClose={onClose} maxWidth="max-w-xl">
      <div className="space-y-4 text-sm">
        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2 text-[#F5F7FF]">
          <p>
            1. Each round presents an open-ended prompt on any subject (cars, food, geography, tech, culture, and more).
          </p>
          <p>
            2. Submit <strong className="text-[#72E5FF]">any valid answer</strong> — you are never limited to a preset list! Our AI dynamically evaluates validity, specificity, and rarity (0–100).
          </p>
          <p>
            3. <strong className="text-[#FF6B8A]">Think alike and your points split!</strong>{' '}
            {dupRule === 'split'
              ? 'If multiple players submit the same or equivalent answer, they split its points evenly.'
              : dupRule === 'zero'
                ? 'If multiple players submit the same answer, duplicates earn 0 points.'
                : 'If multiple players submit the same answer, its points are halved.'}
          </p>
        </div>

        <div>
          <div className="font-display text-xs uppercase tracking-wider text-[#A5AEC5] mb-2">Rarity Spectrum &amp; Points</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {tiers.map((tier) => (
              <div key={tier.key} className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="flex items-center gap-2.5">
                  <PotionIcon color={tier.color} size={22} />
                  <div>
                    <div className="font-semibold leading-tight" style={{ color: tier.color }}>
                      {tier.label}
                    </div>
                    <div className="text-xs text-[#A5AEC5]">Score {tier.min}–{tier.max}</div>
                  </div>
                </div>
                <span className="font-mono-num text-sm font-bold text-[#F5F7FF]">{tier.points.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-[#A5AEC5] bg-white/[0.03] p-3 rounded-xl border border-white/10">
          <strong className="text-[#F5F7FF]">Bonus:</strong> The highest single valid answer earns <span className="text-[#72E5FF] font-semibold">+{scoringSettings?.top_shelf_bonus ?? 500} Top Pick</span> bonus. Spelling variations, abbreviations, and plurals are intelligently matched.
        </div>
      </div>
    </ModalShell>
  );
};

export const SettingsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { preferences, setPreferences } = useApp();

  const toggle = (key: keyof typeof preferences) => {
    sfx.click();
    setPreferences({ ...preferences, [key]: !preferences[key] });
  };

  return (
    <ModalShell title="Settings" onClose={onClose}>
      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xl"><Volume2 className="w-4 h-4 text-[#b6f24a]" /> Effects Volume</span>
            <span className="font-display text-xs text-[#ffd43b]">{preferences.sfxVolume}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={preferences.sfxVolume}
            onChange={(e) => setPreferences({ ...preferences, sfxVolume: Number(e.target.value) })}
            className="w-full accent-[#b6f24a]"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xl"><Volume2 className="w-4 h-4 text-[#d6a4ff]" /> Ambience / Music</span>
            <span className="font-display text-xs text-[#ffd43b]">{preferences.musicVolume}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={preferences.musicVolume}
            onChange={(e) => setPreferences({ ...preferences, musicVolume: Number(e.target.value) })}
            className="w-full accent-[#d6a4ff]"
          />
        </div>

        <div className="space-y-2 pt-2 border-t-2 border-[#45345c]">
          {[
            { key: 'clearRefused' as const, label: 'Clear refused answers', desc: 'Empty input box when an answer is rejected.' },
            { key: 'primordialFlash' as const, label: 'Primordial flash', desc: 'Extra celebratory glow when an Extremely Niche answer lands.' },
            { key: 'calmHut' as const, label: 'Calm hut', desc: 'Pause animated background sprites and logo motion.' },
            { key: 'streamerMode' as const, label: 'Streamer mode', desc: 'Mask room codes on screen to prevent stream-sniping.', icon: EyeOff },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => toggle(item.key)}
              className="w-full flex items-center justify-between gap-3 p-2.5 bg-[#16101d] border-2 border-[#0e0a14] hover:border-[#45345c] text-left"
            >
              <div>
                <div className="text-xl leading-tight">{item.label}</div>
                <div className="text-sm text-[#b3a3c4]">{item.desc}</div>
              </div>
              <span
                className={`font-display text-[10px] px-2.5 py-1 border-2 border-[#0e0a14] ${
                  preferences[item.key] ? 'bg-[#b6f24a] text-[#14200a]' : 'bg-[#2a1e3a] text-[#b3a3c4]'
                }`}
              >
                {preferences[item.key] ? 'ON' : 'OFF'}
              </span>
            </button>
          ))}
        </div>
      </div>
    </ModalShell>
  );
};

export const WardrobeModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { avatarConfig, setAvatarConfig, user } = useApp();
  const [draft, setDraft] = useState<AvatarConfig>(avatarConfig);

  const shuffle = () => {
    sfx.click();
    const furs = Object.keys(FUR_PALETTES);
    const eyes = Object.keys(EYE_COLORS);
    const hats = ['none', 'witch', 'crown', 'chef'];
    const tops = ['none', 'scarf', 'cape', 'collar'];
    const flourishes = ['none', 'sparkles', 'fireflies'];
    setDraft({
      species: Math.random() > 0.5 ? 'cat' : 'dog',
      fur: furs[Math.floor(Math.random() * furs.length)],
      eyes: eyes[Math.floor(Math.random() * eyes.length)],
      hat: hats[Math.floor(Math.random() * hats.length)],
      top: tops[Math.floor(Math.random() * tops.length)],
      flourish: flourishes[Math.floor(Math.random() * flourishes.length)],
      tag: draft.tag,
    });
  };

  const save = () => {
    sfx.brewSuccess();
    setAvatarConfig(draft);
    onClose();
  };

  return (
    <ModalShell title="Customize Your Emblem" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex flex-col items-center justify-center p-5 rounded-2xl bg-white/[0.03] border border-white/10">
          <PetAvatar config={draft} size={92} />
          <div className="flex gap-2 mt-3.5">
            {(['cat', 'dog'] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => {
                  sfx.click();
                  setDraft({ ...draft, species: sp });
                }}
                className={`glass-btn ${draft.species === sp ? 'glass-btn--primary' : 'glass-btn--dark'} !py-1.5 !px-3.5 !text-xs`}
              >
                {sp === 'cat' ? 'SINGLE RING' : 'DUAL ORBIT'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-lg">
          <div>
            <label className="font-display text-[9px] text-[#b3a3c4] block mb-1">FUR</label>
            <select
              value={draft.fur}
              onChange={(e) => setDraft({ ...draft, fur: e.target.value })}
              className="pixel-input !text-lg !py-1.5"
            >
              {Object.entries(FUR_PALETTES).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-display text-[9px] text-[#b3a3c4] block mb-1">EYES</label>
            <select
              value={draft.eyes}
              onChange={(e) => setDraft({ ...draft, eyes: e.target.value })}
              className="pixel-input !text-lg !py-1.5"
            >
              {Object.keys(EYE_COLORS).map((k) => (
                <option key={k} value={k}>{k.toUpperCase()}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-display text-[9px] text-[#b3a3c4] block mb-1">HAT</label>
            <select
              value={draft.hat}
              onChange={(e) => setDraft({ ...draft, hat: e.target.value })}
              className="pixel-input !text-lg !py-1.5"
            >
              <option value="none">None</option>
              <option value="witch">Witch Hat</option>
              <option value="crown">Gold Crown</option>
              <option value="chef">Chef Hat</option>
            </select>
          </div>
          <div>
            <label className="font-display text-[9px] text-[#b3a3c4] block mb-1">OUTFIT</label>
            <select
              value={draft.top}
              onChange={(e) => setDraft({ ...draft, top: e.target.value })}
              className="pixel-input !text-lg !py-1.5"
            >
              <option value="none">None</option>
              <option value="scarf">Crimson Scarf</option>
              <option value="cape">Arcane Cape</option>
              <option value="collar">Blue Collar</option>
            </select>
          </div>
        </div>

        <div>
          <label className="font-display text-[9px] text-[#b3a3c4] block mb-1">FLOURISH</label>
          <div className="flex gap-2">
            {(['none', 'sparkles', 'fireflies'] as const).map((fl) => (
              <button
                key={fl}
                type="button"
                onClick={() => setDraft({ ...draft, flourish: fl })}
                className={`pixel-btn flex-1 ${draft.flourish === fl ? 'pixel-btn--gold' : 'pixel-btn--dark'} !py-1.5 !text-[9px]`}
              >
                {fl.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {!user && (
          <p className="text-sm text-[#b3a3c4] text-center">
            Your familiar is saved locally on this device. Sign in to sync across devices!
          </p>
        )}

        <div className="flex gap-2 pt-2">
          <button type="button" onClick={shuffle} className="pixel-btn pixel-btn--dark flex-1">
            <Shuffle className="w-4 h-4" /> SHUFFLE
          </button>
          <button type="button" onClick={save} className="pixel-btn pixel-btn--primary flex-1">
            DONE
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

export const FindRoomModal: React.FC<{ onClose: () => void; onJoinCode: (code: string) => void }> = ({
  onClose,
  onJoinCode,
}) => {
  const [rooms, setRooms] = useState<Array<{ id: string; code: string; mode: string; hostNickname: string; playerCount: number; settings: { maxPlayers?: number; rounds?: number } }>>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ rooms: typeof rooms }>('/api/rooms/open');
      setRooms(res.rooms);
    } catch {
      setRooms([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <ModalShell title="Find an Open Room" onClose={onClose} maxWidth="max-w-xl">
      <div className="space-y-3">
        <div className="flex items-center justify-between text-base text-[#b3a3c4]">
          <span>Public lobbies waiting to brew</span>
          <button type="button" onClick={() => void load()} className="text-[#ffd43b] hover:underline font-display text-[10px]">
            REFRESH
          </button>
        </div>

        {loading ? (
          <div className="p-6 text-center text-[#b3a3c4]">Searching open cauldrons...</div>
        ) : rooms.length === 0 ? (
          <div className="p-6 text-center bg-[#16101d] border-2 border-[#0e0a14] space-y-2">
            <p className="text-[#b3a3c4]">No public lobbies open right now.</p>
            <p className="text-base text-[#b6f24a]">Create a room or hit Quick Play to start one!</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {rooms.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 p-3 bg-[#16101d] border-2 border-[#0e0a14]"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-xs text-[#ffd43b]">#{r.code}</span>
                    <span className="text-xs px-2 py-0.5 bg-[#302343] text-[#d6a4ff] uppercase font-display text-[8px]">
                      {r.mode}
                    </span>
                  </div>
                  <div className="text-base text-[#b3a3c4] flex items-center gap-3 mt-1">
                    <span>Host: <strong className="text-[#f6ecd4]">{r.hostNickname}</strong></span>
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {r.playerCount}/{r.settings?.maxPlayers ?? 20}
                    </span>
                    <span>{r.settings?.rounds ?? 5} rounds</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sfx.click();
                    onJoinCode(r.code);
                  }}
                  className="pixel-btn pixel-btn--primary !py-2 !px-3 !text-[10px]"
                >
                  JOIN
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  );
};

export const AchievementsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { achievements, user } = useApp();
  const [unlockedSlugs, setUnlockedSlugs] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) return;
    void apiFetch<{ achievements: Array<{ slug: string }> }>('/api/auth/me')
      .then((res) => setUnlockedSlugs(new Set((res.achievements ?? []).map((a) => a.slug))))
      .catch(() => {});
  }, [user]);

  return (
    <ModalShell title={`Achievements (${unlockedSlugs.size}/${achievements.length})`} onClose={onClose} maxWidth="max-w-xl">
      <div className="space-y-3">
        {!user && (
          <div className="p-2.5 bg-[#302343] border-2 border-[#0e0a14] text-base text-[#ffd43b]">
            Sign in with an optional player account to permanently save unlocked achievements &amp; stats!
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {achievements.map((a) => {
            const unlocked = unlockedSlugs.has(a.slug);
            return (
              <div
                key={a.id}
                className={`p-3 border-2 border-[#0e0a14] ${unlocked ? 'bg-[#2a3b22]' : 'bg-[#16101d] opacity-80'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-lg text-[#f6ecd4]">
                    <Trophy className={`w-4 h-4 ${unlocked ? 'text-[#ffd43b]' : 'text-[#b3a3c4]/50'}`} />
                    <span>{a.name}</span>
                  </div>
                  {a.reward_tag && (
                    <span className="font-display text-[8px] px-1.5 py-0.5 bg-[#302343] text-[#d6a4ff]">{a.reward_tag}</span>
                  )}
                </div>
                <p className="text-base text-[#b3a3c4] mt-1">{a.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </ModalShell>
  );
};

export const PlayerAuthModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { user, setUser, avatarConfig, setNickname, refreshBootstrap } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [profileData, setProfileData] = useState<{
    stats: Record<string, any> | null;
    achievements: Array<any>;
    recentGames: Array<any>;
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    void apiFetch<typeof profileData>('/api/auth/me')
      .then((res) => setProfileData(res))
      .catch(() => {});
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { identifier: email, password }
          : { email, username, password, avatarConfig };
      const res = await apiFetch<{ user: any; token: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      localStorage.setItem('hexed_auth_token', res.token);
      setUser(res.user);
      setNickname(res.user.username);
      sfx.brewSuccess();
      await refreshBootstrap();
    } catch (err) {
      sfx.brewError();
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem('hexed_auth_token');
    setUser(null);
    await refreshBootstrap();
    onClose();
  };

  if (user) {
    const s = profileData?.stats;
    return (
      <ModalShell title="Brewer Profile" onClose={onClose} maxWidth="max-w-xl">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4 p-3 bg-[#16101d] border-2 border-[#0e0a14]">
            <div className="flex items-center gap-3">
              <PetAvatar config={user.avatar_config} size={56} />
              <div>
                <div className="font-display text-sm text-[#b6f24a]">{user.username}</div>
                <div className="text-base text-[#b3a3c4]">{user.email}</div>
              </div>
            </div>
            <button type="button" onClick={() => void handleLogout()} className="pixel-btn pixel-btn--danger !py-2 !px-3 !text-[9px]">
              <LogOut className="w-3.5 h-3.5" /> LOG OUT
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            {[
              { label: 'GAMES', val: s?.games_played ?? 0 },
              { label: 'WINS', val: s?.wins ?? 0 },
              { label: 'BEST RARITY', val: s?.highest_rarity_score ?? 0 },
              { label: 'DAILY STREAK', val: s?.daily_streak ?? 0 },
            ].map((item) => (
              <div key={item.label} className="p-2.5 bg-[#16101d] border-2 border-[#0e0a14]">
                <div className="font-display text-base text-[#ffd43b]">{item.val}</div>
                <div className="font-display text-[8px] text-[#b3a3c4] mt-1">{item.label}</div>
              </div>
            ))}
          </div>

          {s?.rarest_answer && (
            <div className="p-3 bg-[#302343] border-2 border-[#0e0a14] flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-[#ffd43b] shrink-0" />
              <div>
                <div className="font-display text-[9px] text-[#ffd43b]">YOUR RAREST BREW</div>
                <div className="text-xl text-[#f6ecd4]">
                  &ldquo;{s.rarest_answer}&rdquo; <span className="text-[#b6f24a]">({s.highest_rarity_score}/100)</span>
                </div>
              </div>
            </div>
          )}

          {profileData?.achievements && profileData.achievements.length > 0 && (
            <div>
              <div className="font-display text-[9px] text-[#b3a3c4] mb-2">RECENT ACHIEVEMENTS</div>
              <div className="flex flex-wrap gap-2">
                {profileData.achievements.map((a) => (
                  <span key={a.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#16101d] border border-[#ffd43b]/50 text-base">
                    <Award className="w-4 h-4 text-[#ffd43b]" /> {a.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell title={mode === 'login' ? 'Player Sign In' : 'Create Player Account'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <p className="text-base text-[#b3a3c4]">
          Optional account to save stats, daily streaks, and achievements. Guests can always play without signing in!
        </p>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`pixel-btn flex-1 ${mode === 'login' ? 'pixel-btn--primary' : 'pixel-btn--dark'} !py-2 !text-[10px]`}
          >
            SIGN IN
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`pixel-btn flex-1 ${mode === 'register' ? 'pixel-btn--primary' : 'pixel-btn--dark'} !py-2 !text-[10px]`}
          >
            REGISTER
          </button>
        </div>

        {error && <div className="p-2.5 bg-[#4a1824] border-2 border-[#ff5d73] text-base text-[#ffdce0]">{error}</div>}

        <div>
          <label className="font-display text-[9px] text-[#b3a3c4] block mb-1">
            {mode === 'login' ? 'EMAIL OR USERNAME' : 'EMAIL'}
          </label>
          <input
            type={mode === 'login' ? 'text' : 'email'}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={mode === 'login' ? 'brewer@example.com or Hazel' : 'brewer@example.com'}
            className="pixel-input !text-xl"
          />
        </div>

        {mode === 'register' && (
          <div>
            <label className="font-display text-[9px] text-[#b3a3c4] block mb-1">USERNAME</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={24}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. Hazel"
              className="pixel-input !text-xl"
            />
          </div>
        )}

        <div>
          <label className="font-display text-[9px] text-[#b3a3c4] block mb-1">PASSWORD</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="pixel-input !text-xl"
          />
        </div>

        <button type="submit" disabled={busy} className="pixel-btn pixel-btn--purple w-full">
          <Zap className="w-4 h-4" /> {busy ? 'BREWING...' : mode === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT'}
        </button>
      </form>
    </ModalShell>
  );
};
