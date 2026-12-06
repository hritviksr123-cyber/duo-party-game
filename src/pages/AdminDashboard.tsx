import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Palette,
  HelpCircle,
  Sparkles,
  Sliders,
  Cpu,
  Users,
  Radio,
  BarChart3,
  Settings,
  LogOut,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { DuoLogo, SpaceBackdrop } from '../components/SpaceTheme';
import { AdminOverviewTab, AdminWebsiteEditorTab } from './admin/OverviewAndEditor';
import { AdminQuestionsTab, AdminAiGeneratorTab } from './admin/QuestionsAndGenerator';
import { AdminScoringTab, AdminAiMonitorTab } from './admin/ScoringAndMonitor';
import {
  AdminPlayersTab,
  AdminRoomsTab,
  AdminAnalyticsTab,
  AdminSettingsTab,
} from './admin/PlayersRoomsAnalyticsSettings';

type TabKey =
  | 'overview'
  | 'editor'
  | 'questions'
  | 'generator'
  | 'scoring'
  | 'monitor'
  | 'players'
  | 'rooms'
  | 'analytics'
  | 'settings';

export const AdminDashboard: React.FC = () => {
  const { loading, user, setUser, refreshBootstrap, websiteSettings } = useApp();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabKey>('overview');

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050711] text-[#72E5FF] flex items-center justify-center font-display text-sm">
        VERIFYING ADMIN SESSION...
      </div>
    );
  }

  const isDev = Boolean(user?.roles.some((r) => r === 'developer' || r === 'admin'));
  if (!isDev) {
    return <Navigate to="/dev/login" replace />;
  }

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem('hexed_auth_token');
    setUser(null);
    await refreshBootstrap();
    navigate('/dev/login');
  };

  const tabs: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'questions', label: 'Questions & AI Answers', icon: HelpCircle },
    { key: 'monitor', label: 'AI Monitor & Jobs', icon: Cpu },
    { key: 'generator', label: 'AI Question Gen', icon: Sparkles },
    { key: 'scoring', label: 'Rarity & Scoring', icon: Sliders },
    { key: 'rooms', label: 'Rooms & Reports', icon: Radio },
    { key: 'players', label: 'Players', icon: Users },
    { key: 'analytics', label: 'Analytics', icon: BarChart3 },
    { key: 'editor', label: 'Design Editor', icon: Palette },
    { key: 'settings', label: 'Settings & Daily', icon: Settings },
  ];

  return (
    <div className="min-h-screen text-[#F5F7FF] relative flex flex-col">
      <SpaceBackdrop backgroundStyle={websiteSettings.background_style} dimmed />

      {/* Top Floating Glass Admin Header */}
      <header className="relative z-20 px-4 pt-3">
        <div className="max-w-[1400px] mx-auto glass-nav rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <DuoLogo size="sm" text={websiteSettings.logo_text || 'DUO'} logoUrl={websiteSettings.logo_url} />
            <span className="text-xs font-display uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#659BFF]/20 border border-[#659BFF]/40 text-[#72E5FF]">
              Admin Command
            </span>
            <span className="hidden sm:inline text-xs text-[#A5AEC5]">{user?.email || user?.username}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="glass-btn glass-btn--teal !py-1.5 !px-3 !text-xs !rounded-xl"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Live Game
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="glass-btn glass-btn--danger !py-1.5 !px-3 !text-xs !rounded-xl"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Glass Tab Bar */}
      <nav className="relative z-20 px-4 pt-3">
        <div className="max-w-[1400px] mx-auto flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-display font-medium cursor-pointer transition ${
                  active
                    ? 'bg-gradient-to-r from-[#659BFF] to-[#72E5FF] text-[#050711] border-[#72E5FF]/60 shadow-[0_0_20px_rgba(101,155,255,0.35)]'
                    : 'bg-[#0B1020]/70 text-[#A5AEC5] border-white/10 hover:text-[#F5F7FF] hover:border-white/25 backdrop-blur-md'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 max-w-[1400px] w-full mx-auto p-4 sm:p-6">
        <div className="glass-card p-4 sm:p-6">
          {activeTab === 'overview' && <AdminOverviewTab />}
          {activeTab === 'editor' && <AdminWebsiteEditorTab />}
          {activeTab === 'questions' && <AdminQuestionsTab />}
          {activeTab === 'generator' && <AdminAiGeneratorTab />}
          {activeTab === 'scoring' && <AdminScoringTab />}
          {activeTab === 'monitor' && <AdminAiMonitorTab />}
          {activeTab === 'players' && <AdminPlayersTab />}
          {activeTab === 'rooms' && <AdminRoomsTab />}
          {activeTab === 'analytics' && <AdminAnalyticsTab />}
          {activeTab === 'settings' && <AdminSettingsTab />}
        </div>
      </main>
    </div>
  );
};
