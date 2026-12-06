import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trophy, HelpCircle, SlidersHorizontal, Shield, User as UserIcon, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { sfx } from '../lib/audio';
import { DuoLogo } from './SpaceTheme';

interface TopNavProps {
  onOpenHowToPlay: () => void;
  onOpenSettings: () => void;
  onOpenAuth: () => void;
  onOpenAchievements: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  onOpenHowToPlay,
  onOpenSettings,
  onOpenAuth,
  onOpenAchievements,
}) => {
  const { user, websiteSettings, onlineStats } = useApp();
  const navigate = useNavigate();
  const nav = websiteSettings.navigation_config;
  const isDev = Boolean(user?.roles.some((r) => r === 'developer' || r === 'admin'));

  return (
    <header className="relative z-20 w-full px-3 sm:px-6 pt-3">
      {websiteSettings.announcement_banner && (
        <div className="max-w-5xl mx-auto mb-2.5 rounded-full bg-gradient-to-r from-[#659BFF]/25 via-[#9B7BFF]/30 to-[#72E5FF]/25 backdrop-blur-xl border border-[#72E5FF]/35 px-4 py-1.5 text-center text-xs font-medium text-[#F5F7FF] flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(101,155,255,0.2)]">
          <Sparkles className="w-3.5 h-3.5 text-[#72E5FF] shrink-0" />
          <span>{websiteSettings.announcement_banner}</span>
        </div>
      )}

      <div className="max-w-6xl mx-auto glass-nav rounded-2xl px-3.5 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Compact DUO Brand + Live Status + Separate Admin Portal */}
        <div className="flex items-center gap-3">
          <Link to="/" onClick={() => sfx.click()} className="hover:opacity-90 transition">
            <DuoLogo size="sm" text={websiteSettings.logo_text || 'DUO'} logoUrl={websiteSettings.logo_url} />
          </Link>

          <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#050711]/55 border border-white/10 text-xs text-[#A5AEC5]">
            <span className="w-2 h-2 rounded-full bg-[#72E5FF] shadow-[0_0_8px_#72E5FF]" />
            <span className="font-mono-num text-[#F5F7FF] font-semibold">{onlineStats.onlinePlayers}</span>
            <span>online</span>
          </div>

          {isDev ? (
            <button
              type="button"
              onClick={() => {
                sfx.click();
                navigate('/admin');
              }}
              className="glass-btn glass-btn--gold !py-1.5 !px-3 !text-xs !rounded-xl"
            >
              <Shield className="w-3.5 h-3.5 text-[#72E5FF]" />
              <span>ADMIN</span>
            </button>
          ) : (
            <Link
              to="/dev/login"
              onClick={() => sfx.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[#A5AEC5] hover:text-[#F5F7FF] text-xs font-medium transition"
              title="Administrator Portal"
            >
              <Shield className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Admin</span>
            </Link>
          )}
        </div>

        {/* Right: Floating Glass Navigation Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
          {nav.showAccountButtons && (
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onOpenAuth();
              }}
              className={`glass-btn ${user ? 'glass-btn--teal' : 'glass-btn--purple'} !py-1.5 !px-3 !text-xs !rounded-xl`}
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>{user ? user.username : 'Sign In'}</span>
            </button>
          )}

          {nav.showAchievements && (
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onOpenAchievements();
              }}
              className="glass-btn glass-btn--dark !py-1.5 !px-2.5 sm:!px-3 !text-xs !rounded-xl"
              title="Achievements"
            >
              <Trophy className="w-3.5 h-3.5 text-[#72E5FF]" />
              <span className="hidden md:inline">Achievements</span>
            </button>
          )}

          {nav.showHowToPlay && (
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onOpenHowToPlay();
              }}
              className="glass-btn glass-btn--dark !py-1.5 !px-2.5 sm:!px-3 !text-xs !rounded-xl"
              title="How to Play"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#659BFF]" />
              <span className="hidden sm:inline">How to Play</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              sfx.click();
              onOpenSettings();
            }}
            className="glass-btn glass-btn--dark !py-1.5 !px-2.5 !text-xs !rounded-xl"
            title="Settings"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#A5AEC5]" />
            <span className="hidden lg:inline">Settings</span>
          </button>
        </div>
      </div>
    </header>
  );
};
