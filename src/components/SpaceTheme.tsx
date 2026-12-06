import React, { useMemo } from 'react';
import type { AvatarConfig, ScoringTier } from '../context/AppContext';

export const AURA_PALETTES: Record<string, { main: string; glow: string; label: string }> = {
  slate: { main: '#659BFF', glow: 'rgba(101, 155, 255, 0.45)', label: 'Electric Blue' },
  obsidian: { main: '#9B7BFF', glow: 'rgba(155, 123, 255, 0.45)', label: 'Nebula Violet' },
  ginger: { main: '#72E5FF', glow: 'rgba(114, 229, 255, 0.45)', label: 'Aurora Cyan' },
  cream: { main: '#F5F7FF', glow: 'rgba(245, 247, 255, 0.35)', label: 'Starlight' },
  lavender: { main: '#D47BFF', glow: 'rgba(212, 123, 255, 0.45)', label: 'Quasar Magenta' },
  emerald: { main: '#4CE0B3', glow: 'rgba(76, 224, 179, 0.42)', label: 'Ion Mint' },
};

export const CORE_COLORS: Record<string, string> = {
  gold: '#72E5FF',
  lime: '#659BFF',
  cyan: '#9B7BFF',
  rose: '#FF6B8A',
  violet: '#FFD466',
};

/**
 * Original DUO Brand Logo:
 * Two interlocking luminous orbital rings representing twin minds / connection,
 * paired with futuristic Space Grotesk typography.
 */
export const DuoLogo: React.FC<{ size?: 'sm' | 'md' | 'lg'; text?: string; logoUrl?: string }> = ({
  size = 'md',
  text = 'DUO',
  logoUrl,
}) => {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={text}
        className={size === 'lg' ? 'h-16 mx-auto object-contain' : 'h-9 object-contain'}
      />
    );
  }

  const iconSize = size === 'lg' ? 54 : size === 'sm' ? 28 : 38;
  const textClass =
    size === 'lg'
      ? 'text-5xl sm:text-6xl tracking-[0.14em]'
      : size === 'sm'
        ? 'text-xl tracking-[0.12em]'
        : 'text-3xl tracking-[0.12em]';

  return (
    <div className="inline-flex items-center justify-center gap-3 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_0_16px_rgba(101,155,255,0.45)]"
      >
        <defs>
          <linearGradient id="duoRingA" x1="8" y1="12" x2="44" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#72E5FF" />
            <stop offset="100%" stopColor="#659BFF" />
          </linearGradient>
          <linearGradient id="duoRingB" x1="20" y1="12" x2="56" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9B7BFF" />
            <stop offset="100%" stopColor="#659BFF" />
          </linearGradient>
        </defs>
        {/* Left orbital node */}
        <circle cx="24" cy="32" r="15" stroke="url(#duoRingA)" strokeWidth="4.2" fill="rgba(101,155,255,0.1)" />
        {/* Right interlocking orbital node */}
        <circle cx="40" cy="32" r="15" stroke="url(#duoRingB)" strokeWidth="4.2" fill="rgba(155,123,255,0.1)" />
        {/* Central luminous bridge core */}
        <circle cx="32" cy="32" r="4.5" fill="#F5F7FF" />
        <circle cx="32" cy="32" r="8.5" stroke="#72E5FF" strokeOpacity="0.45" strokeWidth="1.5" />
      </svg>

      <span
        className={`font-display font-bold ${textClass} bg-gradient-to-r from-[#F5F7FF] via-[#BFD9FF] to-[#C8B5FF] bg-clip-text text-transparent`}
      >
        {text}
      </span>
    </div>
  );
};

/**
 * Luminous Rarity Orb badge for DUO's 6 rarity tiers.
 */
export const RarityOrb: React.FC<{ color?: string; size?: number; ruined?: boolean }> = ({
  color = '#659BFF',
  size = 28,
  ruined = false,
}) => {
  const fill = ruined ? '#FF6B8A' : color;
  return (
    <span
      style={{
        width: size,
        height: size,
        background: ruined
          ? 'radial-gradient(circle at 35% 35%, rgba(255,107,138,0.4), rgba(255,107,138,0.12))'
          : `radial-gradient(circle at 32% 28%, #FFFFFF 0%, ${fill} 45%, rgba(5,7,17,0.85) 100%)`,
        boxShadow: ruined ? '0 0 12px rgba(255,107,138,0.3)' : `0 0 14px ${fill}66, inset 0 1px 2px rgba(255,255,255,0.6)`,
        borderColor: ruined ? 'rgba(255,107,138,0.65)' : `${fill}99`,
      }}
      className="inline-flex items-center justify-center rounded-full border shrink-0"
      aria-hidden="true"
    >
      {ruined && <span className="text-[10px] font-bold text-[#FFD8E0]">×</span>}
    </span>
  );
};

/**
 * Sleek Space Emblem Avatar for players.
 */
export const DuoAvatar: React.FC<{ config: Partial<AvatarConfig>; size?: number; className?: string }> = ({
  config,
  size = 48,
  className = '',
}) => {
  const aura = AURA_PALETTES[config.fur || 'slate'] ?? AURA_PALETTES.slate;
  const core = CORE_COLORS[config.eyes || 'gold'] ?? CORE_COLORS.gold;
  const isDualRing = config.species === 'dog';

  return (
    <div
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 25%, ${aura.main}44, rgba(11,16,32,0.92) 72%)`,
        borderColor: `${aura.main}88`,
        boxShadow: `0 0 18px ${aura.glow}, inset 0 1px 1px rgba(255,255,255,0.35)`,
      }}
      className={`rounded-full border flex items-center justify-center relative shrink-0 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <svg width={size * 0.7} height={size * 0.7} viewBox="0 0 32 32" fill="none">
        {/* Outer orbital ring */}
        <circle cx="16" cy="16" r="11" stroke={aura.main} strokeWidth="1.8" strokeOpacity="0.8" />
        {isDualRing && (
          <ellipse cx="16" cy="16" rx="13" ry="5.5" stroke={core} strokeWidth="1.4" strokeOpacity="0.7" transform="rotate(-24 16 16)" />
        )}
        {/* Crest / core */}
        {config.hat === 'crown' ? (
          <polygon points="16,5 19,13 26,13 20,18 22,25 16,21 10,25 12,18 6,13 13,13" fill={core} opacity="0.9" />
        ) : config.hat === 'witch' ? (
          <polygon points="16,5 24,23 8,23" stroke={core} strokeWidth="2" fill={`${core}33`} />
        ) : (
          <circle cx="16" cy="16" r="5" fill={core} />
        )}
        {config.flourish && config.flourish !== 'none' && (
          <>
            <circle cx="6" cy="8" r="1.4" fill="#F5F7FF" />
            <circle cx="26" cy="24" r="1.4" fill="#72E5FF" />
          </>
        )}
      </svg>
    </div>
  );
};

/**
 * Immersive Outer-Space Atmospheric Backdrop
 * Deep space navy, subtle blue & violet nebula clouds, tiny distant stars,
 * and lightweight gentle star drift. Zero cartoon clutter.
 */
export const SpaceBackdrop: React.FC<{
  backgroundStyle?: string;
  dimmed?: boolean;
  tiers?: ScoringTier[];
}> = ({ backgroundStyle = 'deep_space', dimmed = false }) => {
  const stars = useMemo(
    () =>
      Array.from({ length: 68 }, (_, i) => {
        const seed = (i + 1) * 9301 + 49297;
        const x = ((seed * 17) % 1000) / 10;
        const y = ((seed * 31) % 1000) / 10;
        const r = i % 9 === 0 ? 2.1 : i % 3 === 0 ? 1.4 : 0.9;
        const delay = `${(i % 7) * 0.65}s`;
        const color = i % 11 === 0 ? '#72E5FF' : i % 13 === 0 ? '#C8B5FF' : '#F5F7FF';
        return { x, y, r, delay, color };
      }),
    []
  );

  const nebulaPrimary =
    backgroundStyle === 'midnight_library'
      ? 'rgba(155, 123, 255, 0.22)'
      : backgroundStyle === 'starry_observatory'
        ? 'rgba(114, 229, 255, 0.2)'
        : 'rgba(101, 155, 255, 0.22)';

  return (
    <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none bg-[#050711]" aria-hidden="true">
      {/* Base Deep Space Gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 65% at 50% 0%, #111A30 0%, #0B1020 45%, #050711 100%)',
        }}
      />

      {/* Nebula Cloud 1 — Electric Blue (Top Left) */}
      <div
        className="absolute -top-32 -left-32 w-[620px] h-[620px] rounded-full blur-[130px] anim-nebula"
        style={{ background: `radial-gradient(circle, ${nebulaPrimary} 0%, transparent 70%)` }}
      />

      {/* Nebula Cloud 2 — Violet (Center Right) */}
      <div
        className="absolute top-[18%] -right-40 w-[640px] h-[640px] rounded-full blur-[140px] anim-nebula"
        style={{
          background: 'radial-gradient(circle, rgba(155, 123, 255, 0.2) 0%, transparent 70%)',
          animationDelay: '4s',
        }}
      />

      {/* Nebula Cloud 3 — Soft Cyan Horizon Glow (Bottom Center) */}
      <div
        className="absolute -bottom-48 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full blur-[130px]"
        style={{ background: 'radial-gradient(ellipse, rgba(114, 229, 255, 0.14) 0%, transparent 72%)' }}
      />

      {/* Distant Starfield SVG Layer */}
      <svg className="absolute inset-0 w-full h-full anim-star-drift" preserveAspectRatio="none">
        {stars.map((s, idx) => (
          <circle
            key={idx}
            cx={`${s.x}%`}
            cy={`${s.y}%`}
            r={s.r}
            fill={s.color}
            className={idx % 3 === 0 ? 'anim-twinkle' : undefined}
            style={idx % 3 === 0 ? { animationDelay: s.delay } : { opacity: 0.55 }}
          />
        ))}
      </svg>

      {/* Subtle Dark Veil on Dense Gameplay Screens for Maximum Readability */}
      {dimmed && <div className="absolute inset-0 bg-[#050711]/45" />}
    </div>
  );
};
