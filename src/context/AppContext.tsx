import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { apiFetch } from '../lib/api';
import { sfx } from '../lib/audio';

export interface ThemeColors {
  bg: string;
  panel: string;
  panel2: string;
  accent: string;
  gold: string;
  purple: string;
  danger: string;
  text: string;
  muted: string;
}

export interface WebsiteSettings {
  site_title: string;
  tagline: string;
  logo_text: string;
  logo_url: string;
  theme_colors: ThemeColors;
  fonts: { display: string; body: string };
  background_style: string;
  button_labels: {
    createRoom: string;
    findRoom: string;
    joinRoom: string;
    quickPlay: string;
    dailyChallenge: string;
  };
  navigation_config: {
    showHowToPlay: boolean;
    showAchievements: boolean;
    showDailyChallenge: boolean;
    showQuickPlay: boolean;
    showAccountButtons: boolean;
  };
  feature_flags: {
    allowGuestPlay: boolean;
    requireAccount: boolean;
    maintenanceMode: boolean;
    enableCursedMode: boolean;
    enableChat: boolean;
  };
  announcement_banner: string;
  max_players_per_room: number;
  default_timer_seconds: number;
  default_round_count: number;
  ai_provider: string;
  ai_model: string;
}

export interface ScoringTier {
  key: string;
  label: string;
  potionName: string;
  min: number;
  max: number;
  points: number;
  color: string;
}

export interface ScoringSettings {
  ai_enabled: boolean;
  fallback_enabled: boolean;
  global_multiplier: number;
  duplicate_rule: 'split' | 'zero' | 'half';
  top_shelf_bonus: number;
  tiers: ScoringTier[];
}

export interface CategoryItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  is_enabled: number | boolean;
  groupName?: string;
  questionCount?: number;
  exampleQuestion?: string;
}

export interface AchievementItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  threshold: number;
  reward_tag: string | null;
}

export interface AvatarConfig {
  species: 'cat' | 'dog';
  fur: string;
  eyes: string;
  hat: string;
  top: string;
  flourish: string;
  tag: string;
}

export interface PlayerPreferences {
  musicVolume: number;
  sfxVolume: number;
  clearRefused: boolean;
  primordialFlash: boolean;
  calmHut: boolean;
  streamerMode: boolean;
}

export interface AuthUser {
  id: string;
  email: string | null;
  username: string;
  roles: string[];
  status: string;
  avatar_config: AvatarConfig;
  preferences: Partial<PlayerPreferences>;
}

export interface OnlineStats {
  onlinePlayers: number;
  openRooms: number;
  quickPlayPlayers: number;
  cursedQuickPlayPlayers: number;
  activeRooms: number;
}

const DEFAULT_AVATAR: AvatarConfig = {
  species: 'cat',
  fur: 'slate',
  eyes: 'gold',
  hat: 'none',
  top: 'none',
  flourish: 'none',
  tag: 'none',
};

const DEFAULT_PREFS: PlayerPreferences = {
  musicVolume: 50,
  sfxVolume: 100,
  clearRefused: false,
  primordialFlash: true,
  calmHut: false,
  streamerMode: false,
};

const DEFAULT_WEBSITE_SETTINGS: WebsiteSettings = {
  site_title: 'DUO',
  tagline: 'Think differently. Outsmart the crowd.',
  logo_text: 'DUO',
  logo_url: '',
  theme_colors: {
    bg: '#050711',
    panel: '#0B1020',
    panel2: '#111A30',
    accent: '#659BFF',
    gold: '#72E5FF',
    purple: '#9B7BFF',
    danger: '#FF6B8A',
    text: '#F5F7FF',
    muted: '#A5AEC5',
  },
  fonts: { display: 'Space Grotesk', body: 'Inter' },
  background_style: 'deep_space',
  button_labels: {
    createRoom: 'CREATE ROOM',
    findRoom: 'BROWSE ROOMS',
    joinRoom: 'JOIN',
    quickPlay: 'QUICK MATCH',
    dailyChallenge: 'DAILY ORBIT',
  },
  navigation_config: {
    showHowToPlay: true,
    showAchievements: true,
    showDailyChallenge: true,
    showQuickPlay: true,
    showAccountButtons: true,
  },
  feature_flags: {
    allowGuestPlay: true,
    requireAccount: false,
    maintenanceMode: false,
    enableCursedMode: true,
    enableChat: true,
  },
  announcement_banner: '',
  max_players_per_room: 20,
  default_timer_seconds: 30,
  default_round_count: 5,
  ai_provider: 'auto',
  ai_model: 'gemini-2.5-flash',
};

interface AppContextValue {
  loading: boolean;
  playerToken: string;
  nickname: string;
  setNickname: (name: string) => void;
  avatarConfig: AvatarConfig;
  setAvatarConfig: (cfg: AvatarConfig) => void;
  preferences: PlayerPreferences;
  setPreferences: (p: PlayerPreferences) => void;
  user: AuthUser | null;
  setUser: (u: AuthUser | null) => void;
  websiteSettings: WebsiteSettings;
  scoringSettings: ScoringSettings | null;
  categories: CategoryItem[];
  achievements: AchievementItem[];
  onlineStats: OnlineStats;
  refreshBootstrap: () => Promise<void>;
  wsRef: React.MutableRefObject<WebSocket | null>;
  subscribeWsMessage: (fn: (msg: any) => void) => () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function getOrCreatePlayerToken(): string {
  let t = localStorage.getItem('hexed_player_token');
  if (!t) {
    t = crypto.randomUUID ? crypto.randomUUID() : `p_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    localStorage.setItem('hexed_player_token', t);
  }
  return t;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [playerToken] = useState<string>(() => getOrCreatePlayerToken());
  const [nickname, setNicknameState] = useState<string>(() => localStorage.getItem('hexed_nickname') || 'Hazel');
  const [avatarConfig, setAvatarConfigState] = useState<AvatarConfig>(() => {
    try {
      const saved = localStorage.getItem('hexed_avatar');
      return saved ? { ...DEFAULT_AVATAR, ...JSON.parse(saved) } : DEFAULT_AVATAR;
    } catch {
      return DEFAULT_AVATAR;
    }
  });
  const [preferences, setPreferencesState] = useState<PlayerPreferences>(() => {
    try {
      const saved = localStorage.getItem('hexed_prefs');
      return saved ? { ...DEFAULT_PREFS, ...JSON.parse(saved) } : DEFAULT_PREFS;
    } catch {
      return DEFAULT_PREFS;
    }
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [websiteSettings, setWebsiteSettings] = useState<WebsiteSettings>(DEFAULT_WEBSITE_SETTINGS);
  const [scoringSettings, setScoringSettings] = useState<ScoringSettings | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [onlineStats, setOnlineStats] = useState<OnlineStats>({
    onlinePlayers: 1,
    openRooms: 0,
    quickPlayPlayers: 0,
    cursedQuickPlayPlayers: 0,
    activeRooms: 0,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const listenersRef = useRef<Set<(msg: any) => void>>(new Set());

  const subscribeWsMessage = useCallback((fn: (msg: any) => void) => {
    listenersRef.current.add(fn);
    return () => {
      listenersRef.current.delete(fn);
    };
  }, []);

  const applyTheme = useCallback((ws: WebsiteSettings, prefs: PlayerPreferences) => {
    const root = document.documentElement;
    const c = ws.theme_colors;
    if (c) {
      root.style.setProperty('--bg', c.bg || '#16101d');
      root.style.setProperty('--panel', c.panel || '#241a31');
      root.style.setProperty('--panel-2', c.panel2 || '#302343');
      root.style.setProperty('--accent', c.accent || '#b6f24a');
      root.style.setProperty('--gold', c.gold || '#ffd43b');
      root.style.setProperty('--purple', c.purple || '#7d38c0');
      root.style.setProperty('--danger', c.danger || '#ff5d73');
      root.style.setProperty('--text', c.text || '#f6ecd4');
      root.style.setProperty('--muted', c.muted || '#b3a3c4');
    }
    if (ws.fonts?.display) {
      root.style.setProperty('--font-display', `"${ws.fonts.display}", system-ui, sans-serif`);
    }
    if (ws.fonts?.body) {
      root.style.setProperty('--font-body', `"${ws.fonts.body}", system-ui, sans-serif`);
    }
    root.setAttribute('data-calm', prefs.calmHut ? 'true' : 'false');
    document.title = `${ws.site_title || 'DUO'} — Multiplayer Rarity Trivia`;
    sfx.sfxVolume = (prefs.sfxVolume ?? 100) / 100;
    sfx.musicVolume = (prefs.musicVolume ?? 50) / 100;
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<{
        websiteSettings: WebsiteSettings;
        scoringSettings: ScoringSettings;
        categories: CategoryItem[];
        achievements: AchievementItem[];
        onlineStats: OnlineStats;
        user: AuthUser | null;
      }>('/api/bootstrap');
      if (data.websiteSettings) {
        setWebsiteSettings(data.websiteSettings);
        applyTheme(data.websiteSettings, preferences);
      }
      if (data.scoringSettings) setScoringSettings(data.scoringSettings);
      if (data.categories) setCategories(data.categories);
      if (data.achievements) setAchievements(data.achievements);
      if (data.onlineStats) setOnlineStats(data.onlineStats);
      setUser(data.user ?? null);
    } catch (err) {
      console.error('Bootstrap error:', err);
    } finally {
      setLoading(false);
    }
  }, [applyTheme, preferences]);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  useEffect(() => {
    applyTheme(websiteSettings, preferences);
  }, [websiteSettings, preferences, applyTheme]);

  // Persistent WebSocket connection for real-time online count & room sync
  useEffect(() => {
    let alive = true;
    let reconnectTimer: number | undefined;

    function connect() {
      if (!alive) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws?playerToken=${encodeURIComponent(playerToken)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'connected' && msg.stats) {
            setOnlineStats(msg.stats);
          } else if (msg.type === 'online_stats' && msg.stats) {
            setOnlineStats(msg.stats);
          } else if (msg.type === 'questions_updated') {
            void refreshBootstrap();
          }
          for (const listener of listenersRef.current) {
            listener(msg);
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (alive) {
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      };
    }

    connect();
    return () => {
      alive = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [playerToken]);

  const setNickname = (name: string) => {
    setNicknameState(name);
    localStorage.setItem('hexed_nickname', name);
  };

  const setAvatarConfig = (cfg: AvatarConfig) => {
    setAvatarConfigState(cfg);
    localStorage.setItem('hexed_avatar', JSON.stringify(cfg));
    if (user) {
      void apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ avatar_config: cfg }),
      }).catch(() => {});
    }
  };

  const setPreferences = (p: PlayerPreferences) => {
    setPreferencesState(p);
    localStorage.setItem('hexed_prefs', JSON.stringify(p));
    if (user) {
      void apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ preferences: p }),
      }).catch(() => {});
    }
  };

  return (
    <AppContext.Provider
      value={{
        loading,
        playerToken,
        nickname,
        setNickname,
        avatarConfig,
        setAvatarConfig,
        preferences,
        setPreferences,
        user,
        setUser,
        websiteSettings,
        scoringSettings,
        categories,
        achievements,
        onlineStats,
        refreshBootstrap,
        wsRef,
        subscribeWsMessage,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
