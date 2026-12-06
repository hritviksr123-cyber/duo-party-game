import React, { useState, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { AlchemistHutScene } from './components/PixelArt';
import { TopNav } from './components/TopNav';
import {
  HowToPlayModal,
  SettingsModal,
  WardrobeModal,
  FindRoomModal,
  AchievementsModal,
  PlayerAuthModal,
} from './components/Modals';
import { HomePage } from './pages/HomePage';
import { RoomPage } from './pages/RoomPage';
import { DevLoginPage } from './pages/DevLoginPage';
import { apiFetch } from './lib/api';

const DailyPage = lazy(() => import('./pages/DailyPage').then((m) => ({ default: m.DailyPage })));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard })));

const AppShell: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { onlineStats, scoringSettings, websiteSettings, avatarConfig, playerToken, nickname } = useApp();

  const [modal, setModal] = useState<'how' | 'settings' | 'wardrobe' | 'find' | 'achievements' | 'auth' | null>(null);

  const isAdminRoute = location.pathname.startsWith('/admin') || location.pathname.startsWith('/dev');
  const isGameplayRoute = location.pathname.startsWith('/room/') || location.pathname.startsWith('/daily');

  const handleJoinFromFinder = async (code: string) => {
    try {
      await apiFetch('/api/rooms/join', {
        method: 'POST',
        body: JSON.stringify({
          code,
          playerToken,
          nickname: nickname.trim() || 'Hazel',
          avatarConfig,
        }),
      });
      setModal(null);
      navigate(`/room/${code}`);
    } catch (err) {
      alert((err as Error).message);
    }
  };

  return (
    <div className="min-h-screen flex flex-col relative">
      {!isAdminRoute && (
        <>
          <AlchemistHutScene
            onlinePlayers={onlineStats.onlinePlayers}
            tiers={scoringSettings?.tiers ?? []}
            backgroundStyle={websiteSettings.background_style}
            dimmed={isGameplayRoute}
            avatarConfig={avatarConfig}
            onCustomizePet={() => setModal('wardrobe')}
          />
          <TopNav
            onOpenHowToPlay={() => setModal('how')}
            onOpenSettings={() => setModal('settings')}
            onOpenAuth={() => setModal('auth')}
            onOpenAchievements={() => setModal('achievements')}
          />
        </>
      )}

      <Suspense
        fallback={
          <div className="relative z-10 flex-1 flex items-center justify-center font-display text-xs text-[#ffd43b]">
            LOADING...
          </div>
        }
      >
        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                onOpenCustomize={() => setModal('wardrobe')}
                onOpenFindRoom={() => setModal('find')}
                onOpenHowToPlay={() => setModal('how')}
                onOpenAchievements={() => setModal('achievements')}
                onOpenAuth={() => setModal('auth')}
              />
            }
          />
          <Route path="/room/:code" element={<RoomPage />} />
          <Route path="/daily" element={<DailyPage onOpenAuth={() => setModal('auth')} />} />
          <Route path="/dev/login" element={<DevLoginPage />} />
          <Route path="/admin/*" element={<AdminDashboard />} />
        </Routes>
      </Suspense>

      {modal === 'how' && <HowToPlayModal onClose={() => setModal(null)} />}
      {modal === 'settings' && <SettingsModal onClose={() => setModal(null)} />}
      {modal === 'wardrobe' && <WardrobeModal onClose={() => setModal(null)} />}
      {modal === 'find' && (
        <FindRoomModal onClose={() => setModal(null)} onJoinCode={(code) => void handleJoinFromFinder(code)} />
      )}
      {modal === 'achievements' && <AchievementsModal onClose={() => setModal(null)} />}
      {modal === 'auth' && <PlayerAuthModal onClose={() => setModal(null)} />}
    </div>
  );
};

export const App: React.FC = () => (
  <BrowserRouter>
    <AppProvider>
      <AppShell />
    </AppProvider>
  </BrowserRouter>
);

export default App;
