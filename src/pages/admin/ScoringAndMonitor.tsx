import React, { useEffect, useState } from 'react';
import { Save, Play, Search, CheckCircle2, XCircle, Edit3, RefreshCw, Cpu } from 'lucide-react';
import { useApp, type ScoringSettings, type ScoringTier } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import { PotionIcon } from '../../components/PixelArt';

export const AdminScoringTab: React.FC = () => {
  const { scoringSettings, refreshBootstrap } = useApp();
  const [draft, setDraft] = useState<ScoringSettings | null>(scoringSettings);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (scoringSettings) setDraft(scoringSettings);
  }, [scoringSettings]);

  if (!draft) return <div className="p-4">Loading scoring settings...</div>;

  const updateTier = (idx: number, patch: Partial<ScoringTier>) => {
    const nextTiers = draft.tiers.map((t, i) => (i === idx ? { ...t, ...patch } : t));
    setDraft({ ...draft, tiers: nextTiers });
  };

  const handleSave = async () => {
    setSaving(true);
    setMsg('');
    try {
      await apiFetch('/api/admin/scoring-settings', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      await refreshBootstrap();
      setMsg('Scoring configuration saved! All future evaluations will use these rules.');
    } catch (err) {
      setMsg(`Error: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#16101d] p-3 border-2 border-[#0e0a14]">
        <div>
          <h3 className="font-display text-xs text-[#ffd43b]">SCORING &amp; DUPLICATE RULES MANAGER</h3>
          <p className="text-base text-[#b3a3c4]">Configure rarity thresholds, point awards, global multipliers, and jinx rules.</p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="pixel-btn pixel-btn--primary !py-2 !px-4 !text-[10px]"
        >
          <Save className="w-3.5 h-3.5" /> {saving ? 'SAVING...' : 'SAVE SCORING RULES'}
        </button>
      </div>

      {msg && <div className="p-3 bg-[#1f2e1b] border-2 border-[#b6f24a] text-[#d8f8a0] text-lg">{msg}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#16101d] p-4 border-2 border-[#0e0a14]">
        <div>
          <label className="text-sm text-[#b3a3c4] block">Duplicate (Jinx) Rule</label>
          <select
            value={draft.duplicate_rule}
            onChange={(e) => setDraft({ ...draft, duplicate_rule: e.target.value as any })}
            className="pixel-input !text-base !py-1.5"
          >
            <option value="split">Split Points Evenly (Jinxed Default)</option>
            <option value="half">50% Point Penalty</option>
            <option value="zero">0 Points on Duplicate</option>
          </select>
        </div>

        <div>
          <label className="text-sm text-[#b3a3c4] block">Global Point Multiplier</label>
          <input
            type="number"
            step="0.1"
            min="0.1"
            max="10"
            value={draft.global_multiplier}
            onChange={(e) => setDraft({ ...draft, global_multiplier: Number(e.target.value) })}
            className="pixel-input !text-base !py-1.5"
          />
        </div>

        <div>
          <label className="text-sm text-[#b3a3c4] block">Top Shelf Bonus Points</label>
          <input
            type="number"
            step="50"
            min="0"
            value={draft.top_shelf_bonus}
            onChange={(e) => setDraft({ ...draft, top_shelf_bonus: Number(e.target.value) })}
            className="pixel-input !text-base !py-1.5"
          />
        </div>

        <div className="flex flex-col justify-center gap-2">
          <label className="inline-flex items-center gap-2 cursor-pointer text-base">
            <input
              type="checkbox"
              checked={draft.ai_enabled}
              onChange={(e) => setDraft({ ...draft, ai_enabled: e.target.checked })}
            />
            <span>Enable Live AI Evaluation</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-base">
            <input
              type="checkbox"
              checked={draft.fallback_enabled}
              onChange={(e) => setDraft({ ...draft, fallback_enabled: e.target.checked })}
            />
            <span>Enable Semantic Fallback</span>
          </label>
        </div>
      </div>

      {/* Rarity Tiers Table */}
      <div className="bg-[#16101d] border-2 border-[#0e0a14] p-4 space-y-2.5">
        <h4 className="font-display text-[10px] text-[#b6f24a]">RARITY TIERS (0–100)</h4>
        <div className="space-y-2">
          {draft.tiers.map((tier, idx) => (
            <div
              key={tier.key}
              className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center p-2.5 bg-[#241a31] border border-[#45345c]"
            >
              <div className="flex items-center gap-2">
                <PotionIcon color={tier.color} size={24} />
                <input
                  type="color"
                  value={tier.color}
                  onChange={(e) => updateTier(idx, { color: e.target.value })}
                  className="w-6 h-6 bg-transparent border-0 cursor-pointer"
                />
              </div>
              <div>
                <label className="text-xs text-[#b3a3c4] block">Rarity Label</label>
                <input
                  type="text"
                  value={tier.label}
                  onChange={(e) => updateTier(idx, { label: e.target.value })}
                  className="pixel-input !text-base !py-1"
                />
              </div>
              <div>
                <label className="text-xs text-[#b3a3c4] block">Potion Name</label>
                <input
                  type="text"
                  value={tier.potionName}
                  onChange={(e) => updateTier(idx, { potionName: e.target.value })}
                  className="pixel-input !text-base !py-1"
                />
              </div>
              <div>
                <label className="text-xs text-[#b3a3c4] block">Min Score</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={tier.min}
                  onChange={(e) => updateTier(idx, { min: Number(e.target.value) })}
                  className="pixel-input !text-base !py-1"
                />
              </div>
              <div>
                <label className="text-xs text-[#b3a3c4] block">Max Score</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={tier.max}
                  onChange={(e) => updateTier(idx, { max: Number(e.target.value) })}
                  className="pixel-input !text-base !py-1"
                />
              </div>
              <div>
                <label className="text-xs text-[#b3a3c4] block">Base Points</label>
                <input
                  type="number"
                  step={50}
                  min={0}
                  value={tier.points}
                  onChange={(e) => updateTier(idx, { points: Number(e.target.value) })}
                  className="pixel-input !text-base !py-1"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const AdminAiMonitorTab: React.FC = () => {
  const { categories, subscribeWsMessage } = useApp();
  const [testQuestion, setTestQuestion] = useState('Name a car brand');
  const [testCategory, setTestCategory] = useState('General Knowledge');
  const [testAnswers, setTestAnswers] = useState('Toyota, Ford, Volvo, Alfa Romeo, Koenigsegg, Spyker, Xyzabc');
  const [testing, setTesting] = useState(false);
  const [testResults, setTestResults] = useState<Array<any>>([]);

  // AI Monitor Telemetry & Background Generation Jobs
  const [monitorSummary, setMonitorSummary] = useState<{
    generatedTotal: number;
    dynamicEvaluated: number;
    avgConfidence: number;
    cachedCount: number;
    cacheHits: number;
    failedJobsCount: number;
  } | null>(null);
  const [jobs, setJobs] = useState<Array<any>>([]);

  // Evaluation History State
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('');
  const [evaluations, setEvaluations] = useState<Array<any>>([]);
  const [editingEval, setEditingEval] = useState<any | null>(null);

  const loadMonitor = async () => {
    const res = await apiFetch<{ summary: NonNullable<typeof monitorSummary>; jobs: Array<any> }>(
      '/api/admin/ai/monitor-summary'
    );
    setMonitorSummary(res.summary);
    setJobs(res.jobs);
  };

  const loadEvaluations = async () => {
    const res = await apiFetch<{ evaluations: Array<any> }>(
      `/api/admin/evaluations?q=${encodeURIComponent(search)}&categoryId=${encodeURIComponent(filterCat)}`
    );
    setEvaluations(res.evaluations);
  };

  useEffect(() => {
    void loadMonitor();
    return subscribeWsMessage((msg) => {
      if (msg.type === 'ai_job_updated') void loadMonitor();
    });
  }, [subscribeWsMessage]);

  useEffect(() => {
    void loadEvaluations();
  }, [search, filterCat]);

  const handleRetryJob = async (jobId: string) => {
    await apiFetch(`/api/admin/ai/jobs/${jobId}/retry`, { method: 'POST' });
    await loadMonitor();
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    try {
      const answers = testAnswers
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiFetch<{ results: Array<any> }>('/api/admin/ai/test', {
        method: 'POST',
        body: JSON.stringify({
          questionPrompt: testQuestion,
          categoryName: testCategory,
          answers,
        }),
      });
      setTestResults(res.results);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setTesting(false);
    }
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEval) return;
    await apiFetch(`/api/admin/evaluations/${editingEval.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        is_valid: editingEval.is_valid,
        rarity_score: Number(editingEval.rarity_score),
        final_points: Number(editingEval.final_points),
        rarity_label: editingEval.rarity_label,
        explanation: editingEval.explanation,
      }),
    });
    setEditingEval(null);
    await loadEvaluations();
  };

  return (
    <div className="space-y-5">
      {/* AI Telemetry & Background Generation Jobs */}
      {monitorSummary && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Generated Answers', val: monitorSummary.generatedTotal, color: '#72E5FF' },
              { label: 'Dynamic Evaluated', val: monitorSummary.dynamicEvaluated, color: '#659BFF' },
              { label: 'Avg AI Confidence', val: `${monitorSummary.avgConfidence}%`, color: '#9B7BFF' },
              { label: 'Cached Evaluations', val: monitorSummary.cachedCount, color: '#4CE0B3' },
              { label: 'Cache Hits Saved', val: monitorSummary.cacheHits, color: '#FFD466' },
              { label: 'Failed Jobs', val: monitorSummary.failedJobsCount, color: monitorSummary.failedJobsCount > 0 ? '#FF6B8A' : '#A5AEC5' },
            ].map((stat) => (
              <div key={stat.label} className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="font-mono-num text-lg font-bold" style={{ color: stat.color }}>
                  {stat.val}
                </div>
                <div className="text-xs text-[#A5AEC5]">{stat.label}</div>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-2xl bg-[#0B1020]/70 border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xs uppercase tracking-wider text-[#72E5FF] flex items-center gap-2">
                <Cpu className="w-4 h-4" /> Background AI Generation Jobs ({jobs.length})
              </h3>
              <button type="button" onClick={() => void loadMonitor()} className="glass-btn glass-btn--dark !py-1 !px-2.5 !text-xs">
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>
            {jobs.length === 0 ? (
              <p className="text-xs text-[#A5AEC5]">Create a question or click Generate Answers to queue background AI jobs.</p>
            ) : (
              <div className="max-h-48 overflow-y-auto space-y-1.5">
                {jobs.map((j) => (
                  <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] text-xs">
                    <div>
                      <span className="font-semibold text-[#F5F7FF]">{j.question_prompt || j.question_id}</span>
                      <span className="ml-2 text-[#A5AEC5]">({j.provider || 'auto'})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[#A5AEC5]">{j.generated_count} answers</span>
                      <span
                        className={`px-2 py-0.5 rounded-full uppercase font-display text-[10px] ${
                          j.status === 'completed'
                            ? 'bg-[#659BFF]/20 text-[#72E5FF]'
                            : j.status === 'failed'
                              ? 'bg-[#FF6B8A]/20 text-[#FF6B8A]'
                              : 'bg-[#9B7BFF]/25 text-[#D4C2FF]'
                        }`}
                      >
                        {j.status}
                      </span>
                      {j.status === 'failed' && (
                        <button
                          type="button"
                          onClick={() => void handleRetryJob(j.id)}
                          className="glass-btn glass-btn--purple !py-0.5 !px-2 !text-[10px]"
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live AI Answer Tester */}
      <div className="p-4 bg-[#16101d] border-2 border-[#b6f24a] space-y-3">
        <h3 className="font-display text-xs text-[#b6f24a]">LIVE AI ANSWER TESTER (SANDBOX)</h3>
        <p className="text-base text-[#b3a3c4]">
          Test any question and comma-separated answers (including typos or duplicates) without starting a game.
        </p>

        <form onSubmit={(e) => void handleRunTest(e)} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="text-sm text-[#b3a3c4] block">Question Prompt</label>
              <input
                type="text"
                required
                value={testQuestion}
                onChange={(e) => setTestQuestion(e.target.value)}
                className="pixel-input !text-lg !py-1.5"
              />
            </div>
            <div>
              <label className="text-sm text-[#b3a3c4] block">Category Context</label>
              <input
                type="text"
                value={testCategory}
                onChange={(e) => setTestCategory(e.target.value)}
                className="pixel-input !text-lg !py-1.5"
              />
            </div>
          </div>

          <div>
            <label className="text-sm text-[#b3a3c4] block">Test Answers (comma or newline separated)</label>
            <textarea
              rows={2}
              value={testAnswers}
              onChange={(e) => setTestAnswers(e.target.value)}
              className="pixel-input !text-lg !py-1.5"
            />
          </div>

          <button type="submit" disabled={testing} className="pixel-btn pixel-btn--primary !py-2 !px-4 !text-[10px]">
            <Play className="w-3.5 h-3.5" /> {testing ? 'EVALUATING...' : 'TEST ANSWERS NOW'}
          </button>
        </form>

        {testResults.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2">
            {testResults.map((r, idx) => (
              <div key={idx} className="p-3 bg-[#241a31] border-2 border-[#0e0a14] flex justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <PotionIcon color={r.tier_color} ruined={!r.valid} size={28} />
                  <div>
                    <div className="text-xl font-bold text-[#f6ecd4] flex items-center gap-2">
                      <span>{r.normalized_answer}</span>
                      {r.is_duplicate && (
                        <span className="px-1.5 py-0.5 bg-[#ff5d73] text-[#140e1c] font-display text-[8px]">
                          DUP ×{r.duplicate_count}
                        </span>
                      )}
                    </div>
                    <div className="text-sm text-[#b3a3c4]">{r.explanation}</div>
                    <div className="text-xs text-[#d6a4ff] mt-0.5">
                      Group: &ldquo;{r.equivalence_group}&rdquo; · Engine: {r.provider}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-display text-xs" style={{ color: r.valid ? r.tier_color : '#ff5d73' }}>
                    {r.points} pts
                  </div>
                  <div className="font-display text-[8px] text-[#b3a3c4]">
                    {r.valid ? `${r.rarity_label} (${r.rarity_score}/100)` : 'INVALID'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Override Editor */}
      {editingEval && (
        <form onSubmit={(e) => void handleSaveOverride(e)} className="p-4 bg-[#1b1326] border-2 border-[#ffd43b] space-y-3">
          <div className="font-display text-xs text-[#ffd43b]">
            MANUAL EVALUATION OVERRIDE — &ldquo;{editingEval.normalized_answer}&rdquo;
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="inline-flex items-center gap-2 text-lg">
              <input
                type="checkbox"
                checked={Boolean(editingEval.is_valid)}
                onChange={(e) => setEditingEval({ ...editingEval, is_valid: e.target.checked })}
              />
              <span>Answer is Valid</span>
            </label>
            <div>
              <label className="text-xs text-[#b3a3c4] block">Rarity Score (0-100)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={editingEval.rarity_score}
                onChange={(e) => setEditingEval({ ...editingEval, rarity_score: e.target.value })}
                className="pixel-input !text-base !py-1"
              />
            </div>
            <div>
              <label className="text-xs text-[#b3a3c4] block">Points</label>
              <input
                type="number"
                value={editingEval.final_points}
                onChange={(e) => setEditingEval({ ...editingEval, final_points: e.target.value })}
                className="pixel-input !text-base !py-1"
              />
            </div>
            <div>
              <label className="text-xs text-[#b3a3c4] block">Classification Label</label>
              <input
                type="text"
                value={editingEval.rarity_label}
                onChange={(e) => setEditingEval({ ...editingEval, rarity_label: e.target.value })}
                className="pixel-input !text-base !py-1"
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-[#b3a3c4] block">Explanation</label>
            <input
              type="text"
              value={editingEval.explanation}
              onChange={(e) => setEditingEval({ ...editingEval, explanation: e.target.value })}
              className="pixel-input !text-base !py-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingEval(null)} className="pixel-btn pixel-btn--dark !py-1.5 !px-3 !text-[9px]">
              CANCEL
            </button>
            <button type="submit" className="pixel-btn pixel-btn--primary !py-1.5 !px-3 !text-[9px]">
              APPLY OVERRIDE &amp; UPDATE CACHE
            </button>
          </div>
        </form>
      )}

      {/* Recorded Evaluations Monitor */}
      <div className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-xs text-[#ffd43b]">EVALUATION HISTORY &amp; MANUAL REVIEW</h3>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[#b3a3c4] absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search answers..."
                className="pixel-input !text-base !py-1 !pl-8"
              />
            </div>
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="pixel-input !w-auto !text-base !py-1"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-[#45345c] font-display text-[9px] text-[#b3a3c4]">
                <th className="p-2.5">QUESTION</th>
                <th className="p-2.5">ANSWER</th>
                <th className="p-2.5">VALID</th>
                <th className="p-2.5">RARITY</th>
                <th className="p-2.5">POINTS</th>
                <th className="p-2.5">EXPLANATION</th>
                <th className="p-2.5 text-right">REVIEW</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#45345c]/40 text-base">
              {evaluations.map((ev) => (
                <tr key={ev.id} className="hover:bg-[#241a31]/60">
                  <td className="p-2.5 text-[#b3a3c4] max-w-[200px] truncate">{ev.question_prompt || '—'}</td>
                  <td className="p-2.5 font-bold text-[#f6ecd4]">
                    {ev.normalized_answer}
                    {ev.manual_override && (
                      <span className="ml-1.5 px-1 bg-[#ffd43b] text-[#140e1c] font-display text-[7px]">OVERRIDDEN</span>
                    )}
                  </td>
                  <td className="p-2.5">
                    {ev.is_valid ? (
                      <CheckCircle2 className="w-4 h-4 text-[#b6f24a]" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#ff5d73]" />
                    )}
                  </td>
                  <td className="p-2.5 text-[#d6a4ff]">
                    {ev.rarity_score}/100 ({ev.rarity_label})
                  </td>
                  <td className="p-2.5 font-display text-[10px] text-[#ffd43b]">{ev.final_points}</td>
                  <td className="p-2.5 text-sm text-[#b3a3c4] max-w-[240px]">{ev.explanation}</td>
                  <td className="p-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setEditingEval(ev)}
                      className="p-1.5 bg-[#241a31] hover:bg-[#302343] border border-[#0e0a14]"
                      title="Override score or validity"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#ffd43b]" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
