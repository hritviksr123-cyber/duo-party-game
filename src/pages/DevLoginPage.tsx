import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Shield, Lock, ArrowLeft, AlertCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { sfx } from '../lib/audio';
import { DuoLogo, SpaceBackdrop } from '../components/SpaceTheme';

export const DevLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, setUser, refreshBootstrap, websiteSettings } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const isAlreadyDev = Boolean(user?.roles.some((r) => r === 'developer' || r === 'admin'));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch<{ user: any; token: string }>('/api/auth/dev-login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem('hexed_auth_token', res.token);
      setUser(res.user);
      await refreshBootstrap();
      sfx.brewSuccess();
      navigate('/admin');
    } catch (err) {
      sfx.brewError();
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen text-[#F5F7FF] flex flex-col items-center justify-center p-4 relative">
      <SpaceBackdrop backgroundStyle={websiteSettings.background_style} />

      <div className="w-full max-w-md space-y-5 relative z-10">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-[#A5AEC5] hover:text-[#72E5FF] transition"
          >
            <ArrowLeft className="w-4 h-4" /> Return to DUO
          </Link>
          <DuoLogo size="sm" text={websiteSettings.logo_text || 'DUO'} logoUrl={websiteSettings.logo_url} />
        </div>

        <div className="glass-card p-6 sm:p-7 space-y-5">
          <div className="flex items-center gap-3.5 border-b border-white/10 pb-4">
            <div className="p-2.5 rounded-2xl bg-[#659BFF]/15 border border-[#659BFF]/35">
              <Shield className="w-6 h-6 text-[#72E5FF]" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-[#F5F7FF]">Admin Command Center</h1>
              <p className="text-xs text-[#A5AEC5]">Role-protected administrator authentication</p>
            </div>
          </div>

          {isAlreadyDev ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#72E5FF]/10 border border-[#72E5FF]/35 text-sm text-[#F5F7FF]">
                Authenticated as administrator <strong>{user?.email || user?.username}</strong>.
              </div>
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="glass-btn glass-btn--primary w-full !py-3"
              >
                OPEN ADMIN DASHBOARD
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-[#FF6B8A]/15 border border-[#FF6B8A]/45 text-sm text-[#FFD8E0] flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-[#FF6B8A] shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label htmlFor="dev-email" className="font-display text-xs uppercase tracking-wider text-[#A5AEC5] block mb-1.5">
                  Administrator Email
                </label>
                <input
                  id="dev-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@duo.game"
                  className="glass-input"
                />
              </div>

              <div>
                <label htmlFor="dev-password" className="font-display text-xs uppercase tracking-wider text-[#A5AEC5] block mb-1.5">
                  Password
                </label>
                <input
                  id="dev-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="glass-input"
                />
              </div>

              <button type="submit" disabled={busy} className="glass-btn glass-btn--primary w-full !py-3">
                <Lock className="w-4 h-4" />
                <span>{busy ? 'AUTHENTICATING...' : 'AUTHORIZE SESSION'}</span>
              </button>

              <p className="text-xs text-[#A5AEC5] text-center leading-relaxed pt-1">
                Public registration is disabled for admin accounts. Provision credentials via{' '}
                <code className="text-[#72E5FF]">ADMIN_EMAIL</code> / <code className="text-[#72E5FF]">ADMIN_PASSWORD</code>{' '}
                in <code className="text-[#72E5FF]">.env</code> or <code className="text-[#72E5FF]">npm run seed:admin</code>.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
