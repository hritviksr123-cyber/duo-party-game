// Re-exports DUO Space Liquid Glass visual primitives for seamless compatibility across all components
import React from 'react';
import {
  AURA_PALETTES,
  CORE_COLORS,
  DuoAvatar,
  DuoLogo,
  RarityOrb,
  SpaceBackdrop,
} from './SpaceTheme';
import type { AvatarConfig, ScoringTier } from '../context/AppContext';

export { DuoLogo, RarityOrb, DuoAvatar, SpaceBackdrop };
export const FUR_PALETTES = Object.fromEntries(
  Object.entries(AURA_PALETTES).map(([k, v]) => [k, { main: v.main, dark: v.main, belly: v.main, label: v.label }])
);
export const EYE_COLORS = CORE_COLORS;
export const PotionIcon = RarityOrb;
export const PetAvatar = DuoAvatar;

export const AlchemistHutScene: React.FC<{
  onlinePlayers: number;
  tiers: ScoringTier[];
  backgroundStyle: string;
  dimmed?: boolean;
  avatarConfig: AvatarConfig;
  onCustomizePet?: () => void;
}> = ({ backgroundStyle, dimmed, tiers }) => (
  <SpaceBackdrop backgroundStyle={backgroundStyle} dimmed={dimmed} tiers={tiers} />
);
