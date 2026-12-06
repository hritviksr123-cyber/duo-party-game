import React, { useEffect, useState } from 'react';
import { Save, RotateCcw, Upload, Eye, Activity, Users, HelpCircle, Sparkles, Layers } from 'lucide-react';
import { useApp, type WebsiteSettings } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';

export const AdminOverviewTab: React.FC = () => {
  const [data, setData] = useState<{
    metrics: Record<string, number>;
    popularQuestions: Array<{ id: string; prompt: string; times_played: number; category_name: string }>;
    recentActivity: Array<{ id: string; admin_email: string; action: string; target_type: string; created_at: string }>;
    recentEvaluations: Array<{ id: string; raw_answer: string; normalized_answer: string; rarity_score: number; final_points: number; rarity_label: string; is_valid: number; question_prompt: string }>;
  } | null>(null);

  useEffect(() => {
    void apiFetch<NonNullable<typeof data>>('/api/admin/overview')
      .then(setData)
      .catch(console.error);
  }, []);

  if (!data) {
    return <div className="p-6 text-[#b3a3c4]">Loading real-time database metrics...</div>;
  }

  const m = data.metrics;
  const statCards = [
    { label: 'Registered Players', val: m.registeredPlayers, icon: Users, color: '#4aa3ff' },
    { label: 'Online Right Now', val: m.onlinePlayers, icon: Activity, color: '#b6f24a' },
    { label: 'Active Rooms', val: m.activeRooms, icon: Layers, color: '#ffd43b' },
    { label: 'Games Played', val: m.gamesPlayed, icon: Sparkles, color: '#d6a4ff' },
    { label: 'Enabled Questions', val: `${m.questionsAvailable}/${m.totalQuestions}`, icon: HelpCircle, color: '#5fd068' },
    { label: 'Answers Evaluated', val: m.totalEvaluations, icon: Sparkles, color: '#ffa94d' },
    { label: 'Avg Rarity Score', val: `${m.avgRarityScore}/100`, icon: Activity, color: '#ff7bd5' },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {statCards.map((c) => (
          <div key={c.label} className="p-3.5 bg-[#16101d] border-2 border-[#0e0a14]">
            <div className="font-display text-sm" style={{ color: c.color }}>
              {c.val}
            </div>
            <div className="text-sm text-[#b3a3c4] mt-1">{c.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-2.5">
          <h3 className="font-display text-xs text-[#ffd43b]">MOST POPULAR QUESTIONS</h3>
          <div className="space-y-1.5">
            {data.popularQuestions.map((q) => (
              <div key={q.id} className="flex items-center justify-between gap-2 p-2 bg-[#241a31] border border-[#45345c]">
                <div>
                  <div className="text-lg text-[#f6ecd4]">{q.prompt}</div>
                  <div className="text-xs text-[#b3a3c4]">{q.category_name}</div>
                </div>
                <span className="font-display text-[10px] text-[#b6f24a] shrink-0">{q.times_played} plays</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-2.5">
          <h3 className="font-display text-xs text-[#d6a4ff]">RECENT ACTIVITY &amp; AUDIT LOG</h3>
          {data.recentActivity.length === 0 ? (
            <p className="text-base text-[#b3a3c4]">No administrative actions logged yet.</p>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {data.recentActivity.map((log) => (
                <div key={log.id} className="p-2 bg-[#241a31] border border-[#45345c] flex justify-between gap-2 text-base">
                  <div>
                    <strong className="text-[#ffd43b]">{log.action}</strong> on <span className="text-[#b6f24a]">{log.target_type}</span>
                    <div className="text-xs text-[#b3a3c4]">{log.admin_email}</div>
                  </div>
                  <span className="text-xs text-[#b3a3c4] shrink-0">{log.created_at}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-2.5">
        <h3 className="font-display text-xs text-[#b6f24a]">LATEST AI RARITY EVALUATIONS</h3>
        {data.recentEvaluations.length === 0 ? (
          <p className="text-base text-[#b3a3c4]">Play a round or run the AI Tester to populate evaluations.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {data.recentEvaluations.map((ev) => (
              <div key={ev.id} className="p-2.5 bg-[#241a31] border border-[#45345c] flex justify-between items-center">
                <div>
                  <div className="text-lg font-bold text-[#f6ecd4]">{ev.normalized_answer}</div>
                  <div className="text-xs text-[#b3a3c4]">{ev.question_prompt || 'Sandbox Test'}</div>
                </div>
                <div className="text-right">
                  <div className="font-display text-[10px] text-[#ffd43b]">{ev.final_points} pts</div>
                  <div className="text-xs text-[#b6f24a]">{ev.rarity_label} ({ev.rarity_score}/100)</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const AdminWebsiteEditorTab: React.FC = () => {
  const { websiteSettings, refreshBootstrap } = useApp();
  const [draft, setDraft] = useState<WebsiteSettings>(websiteSettings);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    setDraft(websiteSettings);
  }, [websiteSettings]);

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft({ ...draft, logo_url: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const applyLivePreview = () => {
    const root = document.documentElement;
    Object.entries(draft.theme_colors).forEach(([k, val]) => {
      const cssVar = k === 'panel2' ? '--panel-2' : `--${k}`;
      root.style.setProperty(cssVar, val);
    });
    setStatusMsg('Live preview applied in browser! Click Publish Changes to persist to database.');
  };

  const publishChanges = async () => {
    setSaving(true);
    setStatusMsg('');
    try {
      await apiFetch('/api/admin/website-settings', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      await refreshBootstrap();
      setStatusMsg('Website changes published and persisted to database!');
    } catch (err) {
      setStatusMsg(`Error: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const resetColors = () => {
    setDraft({
      ...draft,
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
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#16101d] p-3 border-2 border-[#0e0a14]">
        <div>
          <h3 className="font-display text-xs text-[#ffd43b]">LIVE WEBSITE &amp; BRANDING EDITOR</h3>
          <p className="text-base text-[#b3a3c4]">Customize branding, colors, typography, backgrounds, buttons, and navigation.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={applyLivePreview} className="pixel-btn pixel-btn--teal !py-2 !px-3 !text-[10px]">
            <Eye className="w-3.5 h-3.5" /> PREVIEW
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void publishChanges()}
            className="pixel-btn pixel-btn--primary !py-2 !px-4 !text-[10px]"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'PUBLISHING...' : 'PUBLISH CHANGES'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 bg-[#1f2e1b] border-2 border-[#b6f24a] text-lg text-[#d8f8a0]">{statusMsg}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Branding & Copy */}
        <div className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-3">
          <h4 className="font-display text-[10px] text-[#b6f24a]">BRANDING &amp; HOMEPAGE COPY</h4>

          <div>
            <label className="text-sm text-[#b3a3c4] block">Website Title (Browser Tab &amp; Share Text)</label>
            <input
              type="text"
              value={draft.site_title}
              onChange={(e) => setDraft({ ...draft, site_title: e.target.value })}
              className="pixel-input !text-lg !py-1.5"
            />
          </div>

          <div>
            <label className="text-sm text-[#b3a3c4] block">Pixel Logo Text</label>
            <input
              type="text"
              value={draft.logo_text}
              onChange={(e) => setDraft({ ...draft, logo_text: e.target.value })}
              className="pixel-input !text-lg !py-1.5"
            />
          </div>

          <div>
            <label className="text-sm text-[#b3a3c4] block">Homepage Tagline</label>
            <input
              type="text"
              value={draft.tagline}
              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
              className="pixel-input !text-lg !py-1.5"
            />
          </div>

          <div>
            <label className="text-sm text-[#b3a3c4] block mb-1">Custom Logo Image (URL or File Upload)</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={draft.logo_url}
                onChange={(e) => setDraft({ ...draft, logo_url: e.target.value })}
                placeholder="Leave blank to use animated pixel text logo"
                className="pixel-input !text-base !py-1.5 flex-1"
              />
              <label className="pixel-btn pixel-btn--dark !py-1.5 !px-3 !text-[9px] cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" /> UPLOAD
                <input type="file" accept="image/*" onChange={handleLogoFile} className="hidden" />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-sm text-[#b3a3c4] block">Background Scene</label>
              <select
                value={draft.background_style}
                onChange={(e) => setDraft({ ...draft, background_style: e.target.value })}
                className="pixel-input !text-base !py-1.5"
              >
                <option value="deep_space">Deep Space Nebula (DUO)</option>
                <option value="starry_observatory">Cyan Observatory</option>
                <option value="midnight_library">Violet Void</option>
              </select>
            </div>

            <div>
              <label className="text-sm text-[#b3a3c4] block">Display Font</label>
              <select
                value={draft.fonts.display}
                onChange={(e) => setDraft({ ...draft, fonts: { ...draft.fonts, display: e.target.value } })}
                className="pixel-input !text-base !py-1.5"
              >
                <option value="Press Start 2P">Press Start 2P</option>
                <option value="Space Grotesk">Space Grotesk</option>
                <option value="Jersey 20">Jersey 20</option>
              </select>
            </div>

            <div>
              <label className="text-sm text-[#b3a3c4] block">Body Font</label>
              <select
                value={draft.fonts.body}
                onChange={(e) => setDraft({ ...draft, fonts: { ...draft.fonts, body: e.target.value } })}
                className="pixel-input !text-base !py-1.5"
              >
                <option value="Jersey 15">Jersey 15</option>
                <option value="Jersey 20">Jersey 20</option>
                <option value="Space Grotesk">Space Grotesk</option>
              </select>
            </div>
          </div>
        </div>

        {/* Theme Colors & Button Labels */}
        <div className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-[10px] text-[#ffd43b]">COLOR PALETTE</h4>
            <button type="button" onClick={resetColors} className="text-xs text-[#b3a3c4] hover:text-[#ffd43b] flex items-center gap-1">
              <RotateCcw className="w-3 h-3" /> Reset Palette
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(draft.theme_colors) as Array<keyof WebsiteSettings['theme_colors']>).map((key) => (
              <div key={key} className="flex items-center gap-2 p-1.5 bg-[#241a31] border border-[#45345c]">
                <input
                  type="color"
                  value={draft.theme_colors[key]}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      theme_colors: { ...draft.theme_colors, [key]: e.target.value },
                    })
                  }
                  className="w-7 h-7 cursor-pointer border-0 bg-transparent"
                />
                <span className="text-sm uppercase">{key}</span>
              </div>
            ))}
          </div>

          <h4 className="font-display text-[10px] text-[#d6a4ff] pt-2">BUTTON LABELS</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(Object.keys(draft.button_labels) as Array<keyof WebsiteSettings['button_labels']>).map((key) => (
              <div key={key}>
                <label className="text-xs text-[#b3a3c4] uppercase block">{key}</label>
                <input
                  type="text"
                  value={draft.button_labels[key]}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      button_labels: { ...draft.button_labels, [key]: e.target.value },
                    })
                  }
                  className="pixel-input !text-base !py-1"
                />
              </div>
            ))}
          </div>

          <h4 className="font-display text-[10px] text-[#5fd068] pt-2">NAVIGATION VISIBILITY</h4>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(draft.navigation_config) as Array<keyof WebsiteSettings['navigation_config']>).map((navKey) => (
              <label key={navKey} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#241a31] border border-[#45345c] cursor-pointer text-base">
                <input
                  type="checkbox"
                  checked={draft.navigation_config[navKey]}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      navigation_config: { ...draft.navigation_config, [navKey]: e.target.checked },
                    })
                  }
                />
                <span>{navKey}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Embedded Live Preview Banner */}
      <div
        className="p-5 border-[3px] border-[#0e0a14] text-center space-y-2"
        style={{ backgroundColor: draft.theme_colors.panel, color: draft.theme_colors.text }}
      >
        <div className="font-display text-[9px] opacity-70">LIVE BRAND PREVIEW</div>
        {draft.logo_url ? (
          <img src={draft.logo_url} alt="Preview" className="h-14 mx-auto object-contain" />
        ) : (
          <div className="font-display text-3xl" style={{ color: draft.theme_colors.accent }}>
            {draft.logo_text}
          </div>
        )}
        <p className="text-xl">{draft.tagline}</p>
        <div className="flex justify-center gap-2 pt-1">
          <span
            className="px-3 py-1.5 font-display text-[10px] border-2 border-[#0e0a14]"
            style={{ backgroundColor: draft.theme_colors.accent, color: '#14200a' }}
          >
            {draft.button_labels.createRoom}
          </span>
          <span
            className="px-3 py-1.5 font-display text-[10px] border-2 border-[#0e0a14]"
            style={{ backgroundColor: draft.theme_colors.gold, color: '#221703' }}
          >
            {draft.button_labels.quickPlay}
          </span>
        </div>
      </div>
    </div>
  );
};
