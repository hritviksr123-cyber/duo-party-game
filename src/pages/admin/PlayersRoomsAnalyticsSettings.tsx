import React, { useEffect, useState } from 'react';
import { Ban, CheckCircle, UserX, Trash2, RefreshCw, Save, CalendarPlus, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useApp } from '../../context/AppContext';

export const AdminPlayersTab: React.FC = () => {
  const [search, setSearch] = useState('');
  const [players, setPlayers] = useState<Array<any>>([]);

  const load = async () => {
    const res = await apiFetch<{ players: Array<any> }>(`/api/admin/players?q=${encodeURIComponent(search)}`);
    setPlayers(res.players);
  };

  useEffect(() => {
    void load();
  }, [search]);

  const setStatus = async (id: string, status: 'active' | 'suspended' | 'banned') => {
    const reason = status === 'active' ? '' : prompt(`Reason for marking account ${status}:`, 'Terms violation') ?? '';
    await apiFetch(`/api/admin/players/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ban_reason: reason }),
    });
    await load();
  };

  const sanitizeName = async (id: string) => {
    await apiFetch(`/api/admin/players/${id}/sanitize`, { method: 'PATCH' });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#16101d] p-3 border-2 border-[#0e0a14]">
        <h3 className="font-display text-xs text-[#ffd43b]">PLAYER ACCOUNTS &amp; MODERATION</h3>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search username or email..."
          className="pixel-input !w-64 !text-base !py-1.5"
        />
      </div>

      <div className="bg-[#16101d] border-2 border-[#0e0a14] overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b-2 border-[#45345c] font-display text-[9px] text-[#b3a3c4]">
              <th className="p-3">PLAYER</th>
              <th className="p-3">ROLES</th>
              <th className="p-3">STATS</th>
              <th className="p-3">RAREST BREW</th>
              <th className="p-3">STATUS</th>
              <th className="p-3 text-right">MODERATION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#45345c]/40 text-base">
            {players.map((p) => (
              <tr key={p.id} className="hover:bg-[#241a31]/60">
                <td className="p-3">
                  <div className="font-bold text-[#f6ecd4]">{p.username}</div>
                  <div className="text-xs text-[#b3a3c4]">{p.email || 'Guest'}</div>
                </td>
                <td className="p-3 text-xs uppercase text-[#d6a4ff]">{p.roles || 'player'}</td>
                <td className="p-3 text-sm">
                  {p.games_played ?? 0} games · {p.wins ?? 0} wins · {(p.total_score ?? 0).toLocaleString()} pts
                </td>
                <td className="p-3 text-sm text-[#b6f24a]">
                  {p.rarest_answer ? `${p.rarest_answer} (${p.highest_rarity_score}/100)` : '—'}
                </td>
                <td className="p-3">
                  <span
                    className={`font-display text-[8px] px-2 py-0.5 ${
                      p.status === 'active'
                        ? 'bg-[#b6f24a] text-[#14200a]'
                        : p.status === 'suspended'
                          ? 'bg-[#ffd43b] text-[#221703]'
                          : 'bg-[#ff5d73] text-white'
                    }`}
                  >
                    {p.status.toUpperCase()}
                  </span>
                </td>
                <td className="p-3">
                  <div className="flex justify-end gap-1.5">
                    {p.status !== 'active' && (
                      <button
                        type="button"
                        onClick={() => void setStatus(p.id, 'active')}
                        className="p-1.5 bg-[#1f2e1b] border border-[#b6f24a]"
                        title="Reactivate"
                      >
                        <CheckCircle className="w-3.5 h-3.5 text-[#b6f24a]" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void sanitizeName(p.id)}
                      className="p-1.5 bg-[#241a31] border border-[#0e0a14]"
                      title="Reset inappropriate username"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-[#ffd43b]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void setStatus(p.id, 'suspended')}
                      className="p-1.5 bg-[#241a31] border border-[#0e0a14]"
                      title="Suspend"
                    >
                      <UserX className="w-3.5 h-3.5 text-[#ffa94d]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void setStatus(p.id, 'banned')}
                      className="p-1.5 bg-[#4a1824] border border-[#ff5d73]"
                      title="Ban"
                    >
                      <Ban className="w-3.5 h-3.5 text-[#ff5d73]" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AdminRoomsTab: React.FC = () => {
  const [rooms, setRooms] = useState<Array<any>>([]);
  const [reports, setReports] = useState<Array<any>>([]);

  const load = async () => {
    const [rRes, repRes] = await Promise.all([
      apiFetch<{ rooms: Array<any> }>('/api/admin/rooms'),
      apiFetch<{ reports: Array<any> }>('/api/admin/reports'),
    ]);
    setRooms(rRes.rooms);
    setReports(repRes.reports);
  };

  useEffect(() => {
    void load();
  }, []);

  const updateReport = async (id: string, status: 'resolved' | 'dismissed') => {
    await apiFetch(`/api/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await load();
  };

  const endRoom = async (code: string) => {
    await apiFetch(`/api/admin/rooms/${code}/end`, { method: 'POST' });
    await load();
  };

  const kickPlayer = async (code: string, playerToken: string) => {
    await apiFetch(`/api/admin/rooms/${code}/kick`, {
      method: 'POST',
      body: JSON.stringify({ playerToken }),
    });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-[#16101d] p-3 border-2 border-[#0e0a14]">
        <h3 className="font-display text-xs text-[#ffd43b]">ACTIVE MULTIPLAYER ROOMS ({rooms.length})</h3>
        <button type="button" onClick={() => void load()} className="pixel-btn pixel-btn--dark !py-1.5 !px-3 !text-[9px]">
          <RefreshCw className="w-3.5 h-3.5" /> REFRESH
        </button>
      </div>

      {rooms.length === 0 ? (
        <div className="p-6 bg-[#16101d] border-2 border-[#0e0a14] text-center text-[#b3a3c4]">
          No active multiplayer rooms at this moment.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {rooms.map((r) => (
            <div key={r.id} className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-3">
              <div className="flex items-center justify-between border-b border-[#45345c] pb-2">
                <div>
                  <span className="font-display text-xs text-[#ffd43b]">#{r.code}</span>
                  <span className="ml-2 px-2 py-0.5 bg-[#302343] text-xs uppercase text-[#b6f24a]">{r.status}</span>
                  <span className="ml-1.5 px-2 py-0.5 bg-[#241a31] text-xs uppercase text-[#d6a4ff]">{r.mode}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void endRoom(r.code)}
                  className="pixel-btn pixel-btn--danger !py-1 !px-2.5 !text-[8px]"
                >
                  <Trash2 className="w-3 h-3" /> END ROOM
                </button>
              </div>

              <div className="space-y-1.5">
                {r.players.map((p: any) => (
                  <div key={p.player_token} className="flex items-center justify-between px-2.5 py-1 bg-[#241a31] text-base">
                    <span>
                      {p.nickname} {p.is_host ? '👑' : ''} · <strong className="text-[#ffd43b]">{p.score} pts</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => void kickPlayer(r.code, p.player_token)}
                      className="text-xs text-[#ff5d73] hover:underline"
                    >
                      Kick
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {/* Reported Answers Moderation Queue */}
      <div className="p-4 rounded-2xl bg-[#0B1020]/70 border border-white/10 space-y-3">
        <h3 className="font-display text-xs uppercase tracking-wider text-[#FF6B8A]">
          REPORTED ANSWERS MODERATION ({reports.filter((r) => r.status === 'open').length} OPEN)
        </h3>
        {reports.length === 0 ? (
          <p className="text-sm text-[#A5AEC5]">No disputed answers reported by players.</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {reports.map((rep) => (
              <div key={rep.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-white/[0.03] border border-white/10 text-sm">
                <div>
                  <div className="font-semibold text-[#F5F7FF]">
                    &ldquo;{rep.raw_answer}&rdquo; <span className="text-xs text-[#A5AEC5]">on {rep.question_prompt || 'Prompt'}</span>
                  </div>
                  <div className="text-xs text-[#A5AEC5]">
                    Reported by {rep.reported_by} · {rep.reason} · <strong className="uppercase">{rep.status}</strong>
                  </div>
                </div>
                {rep.status === 'open' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void updateReport(rep.id, 'resolved')}
                      className="glass-btn glass-btn--primary !py-1 !px-2.5 !text-xs"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateReport(rep.id, 'dismissed')}
                      className="glass-btn glass-btn--dark !py-1 !px-2.5 !text-xs"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const AdminAnalyticsTab: React.FC = () => {
  const [data, setData] = useState<any | null>(null);

  useEffect(() => {
    void apiFetch('/api/admin/analytics').then(setData).catch(console.error);
  }, []);

  if (!data) return <div className="p-4">Loading analytics...</div>;

  const hist = data.rarityHistogram || {};
  const buckets = [
    { label: '0–19 (Common+)', val: Number(hist.tier_0_19 || 0), color: '#8c9648' },
    { label: '20–39 (Common)', val: Number(hist.tier_20_39 || 0), color: '#4aa3ff' },
    { label: '40–59 (Uncommon)', val: Number(hist.tier_40_59 || 0), color: '#b6f24a' },
    { label: '60–74 (Rare)', val: Number(hist.tier_60_74 || 0), color: '#b86bff' },
    { label: '75–89 (Very Rare)', val: Number(hist.tier_75_89 || 0), color: '#ff7bd5' },
    { label: '90–100 (Niche)', val: Number(hist.tier_90_100 || 0), color: '#ffd43b' },
  ];
  const maxBucket = Math.max(1, ...buckets.map((b) => b.val));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-3 bg-[#16101d] border-2 border-[#0e0a14]">
          <div className="font-display text-sm text-[#b6f24a]">{data.activePlayersSummary.daily}</div>
          <div className="text-sm text-[#b3a3c4]">Daily Active Players</div>
        </div>
        <div className="p-3 bg-[#16101d] border-2 border-[#0e0a14]">
          <div className="font-display text-sm text-[#4aa3ff]">{data.activePlayersSummary.weekly}</div>
          <div className="text-sm text-[#b3a3c4]">Weekly Active Players</div>
        </div>
        <div className="p-3 bg-[#16101d] border-2 border-[#0e0a14]">
          <div className="font-display text-sm text-[#d6a4ff]">{data.activePlayersSummary.monthly}</div>
          <div className="text-sm text-[#b3a3c4]">Monthly Active Players</div>
        </div>
        <div className="p-3 bg-[#16101d] border-2 border-[#0e0a14]">
          <div className="font-display text-sm text-[#ffd43b]">{data.retentionPercent}%</div>
          <div className="text-sm text-[#b3a3c4]">Player Retention</div>
        </div>
        <div className="p-3 bg-[#16101d] border-2 border-[#0e0a14]">
          <div className="font-display text-sm text-[#ffa94d]">{data.avgGameDurationSeconds}s</div>
          <div className="text-sm text-[#b3a3c4]">Avg Game Duration</div>
        </div>
      </div>

      {/* Rarity Distribution Bar Chart */}
      <div className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-3">
        <h4 className="font-display text-xs text-[#ffd43b]">ANSWER RARITY DISTRIBUTION</h4>
        <div className="space-y-2">
          {buckets.map((b) => (
            <div key={b.label} className="space-y-1">
              <div className="flex justify-between text-sm">
                <span>{b.label}</span>
                <span className="font-display text-[10px]">{b.val}</span>
              </div>
              <div className="w-full h-4 bg-[#241a31] border border-[#0e0a14]">
                <div
                  className="h-full transition-all"
                  style={{ width: `${(b.val / maxBucket) * 100}%`, backgroundColor: b.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-2">
          <h4 className="font-display text-xs text-[#4aa3ff]">MOST COMMON ANSWERS</h4>
          {data.commonAnswers.map((a: any, i: number) => (
            <div key={i} className="flex justify-between p-2 bg-[#241a31] text-base">
              <span>{a.normalized_answer}</span>
              <span className="text-[#b3a3c4]">{a.submissions}× (avg {a.avg_rarity})</span>
            </div>
          ))}
        </div>

        <div className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-2">
          <h4 className="font-display text-xs text-[#ffd43b]">RAREST RECORDED ANSWERS</h4>
          {data.rarestAnswers.map((a: any, i: number) => (
            <div key={i} className="flex justify-between p-2 bg-[#241a31] text-base">
              <div>
                <strong>{a.normalized_answer}</strong>
                <div className="text-xs text-[#b3a3c4]">{a.question_prompt}</div>
              </div>
              <span className="font-display text-[10px] text-[#b6f24a]">{a.rarity_score}/100</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const AdminSettingsTab: React.FC = () => {
  const { websiteSettings, refreshBootstrap } = useApp();
  const [draft, setDraft] = useState(websiteSettings);
  const [msg, setMsg] = useState('');
  const [challenges, setChallenges] = useState<Array<any>>([]);
  const [allQuestions, setAllQuestions] = useState<Array<{ id: string; prompt: string }>>([]);
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newTitle, setNewTitle] = useState('Special Daily Orbit');
  const [q1, setQ1] = useState('');
  const [q2, setQ2] = useState('');
  const [q3, setQ3] = useState('');

  useEffect(() => {
    setDraft(websiteSettings);
  }, [websiteSettings]);

  const loadDailyAdmin = async () => {
    const [dRes, qRes] = await Promise.all([
      apiFetch<{ challenges: Array<any> }>('/api/admin/daily-challenges'),
      apiFetch<{ questions: Array<{ id: string; prompt: string }> }>('/api/admin/questions'),
    ]);
    setChallenges(dRes.challenges);
    setAllQuestions(qRes.questions);
    if (qRes.questions.length >= 3 && !q1) {
      setQ1(qRes.questions[0].id);
      setQ2(qRes.questions[1].id);
      setQ3(qRes.questions[2].id);
    }
  };

  useEffect(() => {
    void loadDailyAdmin();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/website-settings', {
      method: 'PUT',
      body: JSON.stringify(draft),
    });
    await refreshBootstrap();
    setMsg('System & AI settings persisted!');
  };

  const handleCreateDaily = async (e: React.FormEvent) => {
    e.preventDefault();
    const ids = [q1, q2, q3].filter(Boolean);
    await apiFetch('/api/admin/daily-challenges', {
      method: 'POST',
      body: JSON.stringify({
        challenge_date: newDate,
        title: newTitle,
        question_ids: ids,
        round_time: draft.default_timer_seconds,
      }),
    });
    await loadDailyAdmin();
    setMsg(`Daily Challenge scheduled for ${newDate}!`);
  };

  return (
    <div className="space-y-5">
      {msg && <div className="p-3 bg-[#1f2e1b] border-2 border-[#b6f24a] text-[#d8f8a0]">{msg}</div>}

      <form onSubmit={(e) => void handleSaveSettings(e)} className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-xs text-[#ffd43b]">GLOBAL GAME, AI &amp; SYSTEM SETTINGS</h3>
          <button type="submit" className="pixel-btn pixel-btn--primary !py-2 !px-4 !text-[10px]">
            <Save className="w-3.5 h-3.5" /> SAVE SETTINGS
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-sm text-[#b3a3c4] block">Max Players per Room</label>
            <input
              type="number"
              min={2}
              max={50}
              value={draft.max_players_per_room}
              onChange={(e) => setDraft({ ...draft, max_players_per_room: Number(e.target.value) })}
              className="pixel-input !text-base !py-1.5"
            />
          </div>
          <div>
            <label className="text-sm text-[#b3a3c4] block">Default Round Timer (seconds)</label>
            <input
              type="number"
              min={10}
              max={120}
              value={draft.default_timer_seconds}
              onChange={(e) => setDraft({ ...draft, default_timer_seconds: Number(e.target.value) })}
              className="pixel-input !text-base !py-1.5"
            />
          </div>
          <div>
            <label className="text-sm text-[#b3a3c4] block">Default Round Count</label>
            <input
              type="number"
              min={1}
              max={20}
              value={draft.default_round_count}
              onChange={(e) => setDraft({ ...draft, default_round_count: Number(e.target.value) })}
              className="pixel-input !text-base !py-1.5"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-sm text-[#b3a3c4] block">AI Provider Preference</label>
            <select
              value={draft.ai_provider}
              onChange={(e) => setDraft({ ...draft, ai_provider: e.target.value })}
              className="pixel-input !text-base !py-1.5"
            >
              <option value="auto">Auto (Gemini -&gt; OpenAI -&gt; Semantic Fallback)</option>
              <option value="gemini">Google Gemini API</option>
              <option value="openai">OpenAI Compatible API</option>
            </select>
          </div>
          <div>
            <label className="text-sm text-[#b3a3c4] block">AI Model Identifier</label>
            <input
              type="text"
              value={draft.ai_model}
              onChange={(e) => setDraft({ ...draft, ai_model: e.target.value })}
              className="pixel-input !text-base !py-1.5"
            />
          </div>
        </div>

        <div>
          <label className="text-sm text-[#b3a3c4] block">Global Announcement Banner (leave empty to hide)</label>
          <input
            type="text"
            value={draft.announcement_banner}
            onChange={(e) => setDraft({ ...draft, announcement_banner: e.target.value })}
            placeholder="e.g. Weekend Double Points Event Live Now!"
            className="pixel-input !text-base !py-1.5"
          />
        </div>

        <div className="flex flex-wrap gap-4 pt-1">
          {[
            { key: 'allowGuestPlay' as const, label: 'Allow Guest Gameplay' },
            { key: 'requireAccount' as const, label: 'Require Registered Account to Play' },
            { key: 'enableCursedMode' as const, label: 'Enable Cursed Game Mode' },
            { key: 'enableChat' as const, label: 'Enable In-Room Chat' },
            { key: 'maintenanceMode' as const, label: 'Maintenance Mode (Block Non-Dev Play)' },
          ].map((flag) => (
            <label key={flag.key} className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#241a31] border border-[#45345c] cursor-pointer text-base">
              <input
                type="checkbox"
                checked={draft.feature_flags[flag.key]}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    feature_flags: {
                      ...draft.feature_flags,
                      [flag.key]: e.target.checked,
                    },
                  })
                }
              />
              <span>{flag.label}</span>
            </label>
          ))}
        </div>
      </form>

      {/* Daily Challenge Manager */}
      <div className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-3">
        <h3 className="font-display text-xs text-[#d6a4ff]">DAILY CHALLENGE SCHEDULER</h3>
        <form onSubmit={(e) => void handleCreateDaily(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="pixel-input !text-base !py-1.5"
          />
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Challenge Title"
            className="pixel-input !text-base !py-1.5 sm:col-span-2"
          />
          {[
            { val: q1, set: setQ1 },
            { val: q2, set: setQ2 },
            { val: q3, set: setQ3 },
          ].map((slot, idx) => (
            <select
              key={idx}
              value={slot.val}
              onChange={(e) => slot.set(e.target.value)}
              className="pixel-input !text-sm !py-1.5"
            >
              {allQuestions.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.prompt}
                </option>
              ))}
            </select>
          ))}
          <button type="submit" className="pixel-btn pixel-btn--purple !py-2 !text-[9px] sm:col-span-3">
            <CalendarPlus className="w-3.5 h-3.5" /> SAVE / OVERWRITE DAILY CHALLENGE FOR DATE
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
          {challenges.slice(0, 6).map((c) => (
            <div key={c.id} className="p-2.5 bg-[#241a31] border border-[#45345c] text-base flex justify-between">
              <div>
                <div className="font-bold text-[#f6ecd4]">{c.title}</div>
                <div className="text-xs text-[#b3a3c4]">{c.challenge_date}</div>
              </div>
              <span className="font-display text-[9px] text-[#b6f24a]">{c.completions} runs</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
