import React, { useEffect, useState } from 'react';
import {
  Plus,
  Search,
  Copy,
  Trash2,
  Edit3,
  Download,
  Upload,
  Sparkles,
  Check,
  X,
  Eye,
  FolderPlus,
  RefreshCw,
  Database,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useApp } from '../../context/AppContext';

interface AdminQuestion {
  id: string;
  category_id: string;
  category_name: string;
  category_color: string;
  prompt: string;
  hint: string;
  rules_note: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'niche';
  tags: string[];
  is_enabled: boolean;
  family_friendly: boolean;
  times_played: number;
  sample_common_answers: string[];
  sample_rare_answers: string[];
  generated_count?: number;
  latest_job_status?: string | null;
}

interface GeneratedAnswerRow {
  id: string;
  original_answer: string;
  normalized_answer: string;
  explanation: string;
  rarity_score: number;
  rarity_category: string;
  confidence: number;
  alternative_spellings: string[];
  status: 'approved' | 'pending' | 'rejected';
  is_manual: boolean;
}

interface AdminCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  color: string;
  is_enabled: number | boolean;
  question_count: number;
}

export const AdminQuestionsTab: React.FC = () => {
  const { refreshBootstrap, subscribeWsMessage } = useApp();
  const [questions, setQuestions] = useState<AdminQuestion[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('');
  const [filterDiff, setFilterDiff] = useState('');
  const [editing, setEditing] = useState<Partial<AdminQuestion> | null>(null);
  const [previewQ, setPreviewQ] = useState<AdminQuestion | null>(null);
  const [showCatManager, setShowCatManager] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#659BFF');
  const [jobBanner, setJobBanner] = useState('');

  // Generated Answers Drawer state
  const [inspectQ, setInspectQ] = useState<AdminQuestion | null>(null);
  const [genAnswers, setGenAnswers] = useState<GeneratedAnswerRow[]>([]);
  const [genStats, setGenStats] = useState<Array<any>>([]);
  const [genLoading, setGenLoading] = useState(false);
  const [manualAns, setManualAns] = useState({ normalized_answer: '', rarity_score: 65, explanation: '' });

  const loadAll = async () => {
    const [qRes, cRes] = await Promise.all([
      apiFetch<{ questions: AdminQuestion[] }>(
        `/api/admin/questions?q=${encodeURIComponent(search)}&categoryId=${encodeURIComponent(filterCat)}&difficulty=${encodeURIComponent(filterDiff)}`
      ),
      apiFetch<{ categories: AdminCategory[] }>('/api/admin/categories'),
    ]);
    setQuestions(qRes.questions);
    setCategories(cRes.categories);
  };

  useEffect(() => {
    void loadAll();
  }, [search, filterCat, filterDiff]);

  const loadGeneratedForQuestion = async (q: AdminQuestion) => {
    setInspectQ(q);
    setGenLoading(true);
    try {
      const res = await apiFetch<{ answers: GeneratedAnswerRow[]; stats: Array<any> }>(
        `/api/admin/questions/${q.id}/generated-answers`
      );
      setGenAnswers(res.answers);
      setGenStats(res.stats);
    } finally {
      setGenLoading(false);
    }
  };

  useEffect(() => {
    return subscribeWsMessage((msg) => {
      if (msg.type === 'ai_job_updated') {
        void loadAll();
        if (inspectQ && msg.questionId === inspectQ.id && msg.status === 'completed') {
          void loadGeneratedForQuestion(inspectQ);
        }
        if (msg.status === 'completed') {
          setJobBanner(`AI generation completed: ${msg.generatedCount} diverse answers saved!`);
        }
      }
    });
  }, [subscribeWsMessage, inspectQ]);

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.prompt || !editing?.category_id) return;
    if (editing.id) {
      await apiFetch(`/api/admin/questions/${editing.id}`, {
        method: 'PUT',
        body: JSON.stringify(editing),
      });
    } else {
      await apiFetch('/api/admin/questions', {
        method: 'POST',
        body: JSON.stringify(editing),
      });
      setJobBanner('Question created & background AI answer generation job started!');
    }
    setEditing(null);
    await loadAll();
  };

  const handleTriggerGenerate = async (q: AdminQuestion, regenerate = false) => {
    await apiFetch(`/api/admin/questions/${q.id}/generate-answers`, {
      method: 'POST',
      body: JSON.stringify({ regenerate }),
    });
    setJobBanner(`AI ${regenerate ? 'regeneration' : 'generation'} job queued for "${q.prompt}"...`);
    await loadAll();
  };

  const handleAddManualAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectQ || !manualAns.normalized_answer.trim()) return;
    await apiFetch(`/api/admin/questions/${inspectQ.id}/generated-answers`, {
      method: 'POST',
      body: JSON.stringify(manualAns),
    });
    setManualAns({ normalized_answer: '', rarity_score: 65, explanation: '' });
    await loadGeneratedForQuestion(inspectQ);
    await loadAll();
  };

  const handleUpdateGenerated = async (ansId: string, patch: Record<string, unknown>) => {
    await apiFetch(`/api/admin/generated-answers/${ansId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (inspectQ) await loadGeneratedForQuestion(inspectQ);
  };

  const handleDeleteGenerated = async (ansId: string) => {
    await apiFetch(`/api/admin/generated-answers/${ansId}`, { method: 'DELETE' });
    if (inspectQ) await loadGeneratedForQuestion(inspectQ);
    await loadAll();
  };

  const handleDuplicate = async (id: string) => {
    await apiFetch(`/api/admin/questions/${id}/duplicate`, { method: 'POST' });
    await loadAll();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/admin/questions/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const handleToggleEnabled = async (q: AdminQuestion) => {
    await apiFetch(`/api/admin/questions/${q.id}`, {
      method: 'PUT',
      body: JSON.stringify({ is_enabled: !q.is_enabled }),
    });
    await loadAll();
  };

  const handleExport = async () => {
    const res = await apiFetch<{ questions: unknown[] }>('/api/admin/questions/export');
    const blob = new Blob([JSON.stringify(res.questions, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'duo-questions-export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const items = Array.isArray(parsed) ? parsed : parsed.questions ?? [];
        const res = await apiFetch<{ imported: number }>('/api/admin/questions/import', {
          method: 'POST',
          body: JSON.stringify({ items }),
        });
        alert(`Imported ${res.imported} questions!`);
        await loadAll();
      } catch {
        alert('Invalid JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await apiFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCatName.trim(), color: newCatColor }),
    });
    setNewCatName('');
    await loadAll();
    await refreshBootstrap();
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#16101d] p-3 border-2 border-[#0e0a14]">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-[#b3a3c4] absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search prompts or tags..."
              className="pixel-input !text-base !py-1.5 !pl-9"
            />
          </div>

          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="pixel-input !w-auto !text-base !py-1.5"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.question_count})
              </option>
            ))}
          </select>

          <select
            value={filterDiff}
            onChange={(e) => setFilterDiff(e.target.value)}
            className="pixel-input !w-auto !text-base !py-1.5"
          >
            <option value="">All Difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
            <option value="niche">Niche</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowCatManager((v) => !v)}
            className="pixel-btn pixel-btn--purple !py-2 !px-3 !text-[9px]"
          >
            <FolderPlus className="w-3.5 h-3.5" /> CATEGORIES
          </button>
          <button
            type="button"
            onClick={() => void handleExport()}
            className="pixel-btn pixel-btn--dark !py-2 !px-3 !text-[9px]"
          >
            <Download className="w-3.5 h-3.5" /> EXPORT
          </button>
          <label className="pixel-btn pixel-btn--dark !py-2 !px-3 !text-[9px] cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> IMPORT
            <input type="file" accept=".json" onChange={handleImportFile} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() =>
              setEditing({
                category_id: categories[0]?.id ?? '',
                prompt: '',
                hint: '',
                rules_note: '',
                difficulty: 'medium',
                tags: [],
                is_enabled: true,
                sample_common_answers: [],
                sample_rare_answers: [],
              })
            }
            className="pixel-btn pixel-btn--primary !py-2 !px-3 !text-[9px]"
          >
            <Plus className="w-3.5 h-3.5" /> NEW QUESTION
          </button>
        </div>
      </div>

      {/* Category Manager Drawer */}
      {showCatManager && (
        <div className="p-4 bg-[#16101d] border-2 border-[#7d38c0] space-y-3">
          <h4 className="font-display text-[10px] text-[#d6a4ff]">EXPANDABLE CATEGORY MANAGER</h4>
          <form onSubmit={(e) => void handleCreateCategory(e)} className="flex flex-wrap gap-2">
            <input
              type="text"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name (e.g. Anime & Manga)"
              className="pixel-input !text-base !py-1.5 flex-1"
            />
            <input
              type="color"
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              className="w-10 h-10 bg-transparent border-0 cursor-pointer"
            />
            <button type="submit" className="pixel-btn pixel-btn--primary !py-1.5 !px-3 !text-[9px]">
              ADD CATEGORY
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <div key={c.id} className="inline-flex items-center gap-2 px-3 py-1 bg-[#241a31] border border-[#45345c] text-base">
                <span className="w-2.5 h-2.5 inline-block" style={{ backgroundColor: c.color }} />
                <span>{c.name}</span>
                <span className="text-xs text-[#b3a3c4]">({c.question_count})</span>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/categories/${c.id}`, {
                      method: 'PUT',
                      body: JSON.stringify({ is_enabled: !c.is_enabled }),
                    });
                    await loadAll();
                    await refreshBootstrap();
                  }}
                  className={`font-display text-[8px] px-1.5 py-0.5 ${c.is_enabled ? 'bg-[#b6f24a] text-[#14200a]' : 'bg-[#4a1824] text-white'}`}
                >
                  {c.is_enabled ? 'ON' : 'OFF'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Question Editor Modal/Form */}
      {editing && (
        <form onSubmit={(e) => void handleSaveQuestion(e)} className="p-4 bg-[#1b1326] border-2 border-[#ffd43b] space-y-3">
          <div className="flex justify-between items-center">
            <h4 className="font-display text-xs text-[#ffd43b]">
              {editing.id ? 'EDIT QUESTION' : 'CREATE NEW QUESTION'}
            </h4>
            <button type="button" onClick={() => setEditing(null)} className="text-[#b3a3c4] hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm text-[#b3a3c4] block">Question Prompt</label>
              <input
                type="text"
                required
                value={editing.prompt ?? ''}
                onChange={(e) => setEditing({ ...editing, prompt: e.target.value })}
                placeholder="e.g. Name an animal with stripes"
                className="pixel-input !text-lg !py-1.5"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-sm text-[#b3a3c4] block">Category</label>
                <select
                  value={editing.category_id ?? ''}
                  onChange={(e) => setEditing({ ...editing, category_id: e.target.value })}
                  className="pixel-input !text-base !py-1.5"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm text-[#b3a3c4] block">Difficulty</label>
                <select
                  value={editing.difficulty ?? 'medium'}
                  onChange={(e) => setEditing({ ...editing, difficulty: e.target.value as any })}
                  className="pixel-input !text-base !py-1.5"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                  <option value="niche">Niche</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm text-[#b3a3c4] block">Subtitle / Hint</label>
              <input
                type="text"
                value={editing.hint ?? ''}
                onChange={(e) => setEditing({ ...editing, hint: e.target.value })}
                className="pixel-input !text-base !py-1.5"
              />
            </div>
            <div>
              <label className="text-sm text-[#b3a3c4] block">Tags (comma separated)</label>
              <input
                type="text"
                value={(editing.tags ?? []).join(', ')}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                className="pixel-input !text-base !py-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm text-[#b3a3c4] block">Sample Common Answers (comma separated)</label>
              <input
                type="text"
                value={(editing.sample_common_answers ?? []).join(', ')}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    sample_common_answers: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                className="pixel-input !text-base !py-1.5"
              />
            </div>
            <div>
              <label className="text-sm text-[#b3a3c4] block">Sample Rare Answers (comma separated)</label>
              <input
                type="text"
                value={(editing.sample_rare_answers ?? []).join(', ')}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    sample_rare_answers: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                className="pixel-input !text-base !py-1.5"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="pixel-btn pixel-btn--dark !py-2 !px-3 !text-[10px]">
              CANCEL
            </button>
            <button type="submit" className="pixel-btn pixel-btn--primary !py-2 !px-4 !text-[10px]">
              SAVE QUESTION
            </button>
          </div>
        </form>
      )}

      {/* Question Preview Modal */}
      {previewQ && (
        <div className="p-4 bg-[#241a31] border-2 border-[#b6f24a] flex items-center justify-between">
          <div>
            <span className="font-display text-[9px] px-2 py-0.5 bg-[#b6f24a] text-[#14200a]">{previewQ.category_name}</span>
            <div className="text-2xl font-bold mt-1">{previewQ.prompt}</div>
            <div className="text-base text-[#b3a3c4]">Hint: {previewQ.hint || '—'} · Common: {previewQ.sample_common_answers.join(', ')}</div>
          </div>
          <button type="button" onClick={() => setPreviewQ(null)} className="pixel-btn pixel-btn--dark !p-2">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {jobBanner && (
        <div className="p-3 rounded-xl bg-[#659BFF]/15 border border-[#72E5FF]/40 text-sm text-[#F5F7FF] flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#72E5FF]" /> {jobBanner}
          </span>
          <button type="button" onClick={() => setJobBanner('')} className="text-[#A5AEC5] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Generated Answers Inspector Drawer */}
      {inspectQ && (
        <div className="p-4 rounded-2xl bg-[#0B1020]/90 border border-[#659BFF]/45 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <div className="text-xs font-display uppercase tracking-wider text-[#72E5FF]">
                AI Generated &amp; Curated Answer Pool
              </div>
              <div className="text-lg font-semibold text-[#F5F7FF]">{inspectQ.prompt}</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleTriggerGenerate(inspectQ, true)}
                className="glass-btn glass-btn--purple !py-1.5 !px-3 !text-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Regenerate AI Pool
              </button>
              <button
                type="button"
                onClick={() => setInspectQ(null)}
                className="glass-btn glass-btn--dark !p-1.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <form onSubmit={(e) => void handleAddManualAnswer(e)} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              required
              placeholder="Add manual answer (e.g. Koenigsegg)"
              value={manualAns.normalized_answer}
              onChange={(e) => setManualAns({ ...manualAns, normalized_answer: e.target.value })}
              className="glass-input sm:col-span-4 !py-1.5 !text-sm"
            />
            <input
              type="number"
              min={0}
              max={100}
              value={manualAns.rarity_score}
              onChange={(e) => setManualAns({ ...manualAns, rarity_score: Number(e.target.value) })}
              className="glass-input sm:col-span-2 !py-1.5 !text-sm"
              title="Rarity score 0-100"
            />
            <input
              type="text"
              placeholder="Short explanation"
              value={manualAns.explanation}
              onChange={(e) => setManualAns({ ...manualAns, explanation: e.target.value })}
              className="glass-input sm:col-span-4 !py-1.5 !text-sm"
            />
            <button type="submit" className="glass-btn glass-btn--primary sm:col-span-2 !py-1.5 !text-xs">
              + Add
            </button>
          </form>

          {genLoading ? (
            <div className="text-sm text-[#A5AEC5] py-4 text-center">Loading generated answers...</div>
          ) : genAnswers.length === 0 ? (
            <div className="text-sm text-[#A5AEC5] py-4 text-center">
              No answers generated yet. Click &ldquo;Regenerate AI Pool&rdquo; to generate diverse answers asynchronously.
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {genAnswers.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-sm"
                >
                  <div className="min-w-[180px] flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#F5F7FF]">{a.normalized_answer}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-[#72E5FF]">
                        {a.rarity_category}
                      </span>
                      <span className="text-[11px] text-[#A5AEC5]">
                        {Math.round(a.confidence * 100)}% conf
                      </span>
                    </div>
                    <div className="text-xs text-[#A5AEC5]">{a.explanation}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={a.rarity_score}
                      onBlur={(e) => {
                        const val = Number(e.target.value);
                        if (val !== a.rarity_score) void handleUpdateGenerated(a.id, { rarity_score: val });
                      }}
                      className="glass-input !w-16 !py-1 !px-2 !text-xs text-center font-mono-num"
                      title="Edit rarity score (0-100)"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdateGenerated(a.id, {
                          status: a.status === 'approved' ? 'rejected' : 'approved',
                        })
                      }
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                        a.status === 'approved'
                          ? 'bg-[#659BFF]/20 border-[#659BFF]/50 text-[#72E5FF]'
                          : 'bg-[#FF6B8A]/20 border-[#FF6B8A]/50 text-[#FFD8E0]'
                      }`}
                    >
                      {a.status}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteGenerated(a.id)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-[#FF6B8A]/20 text-[#FF6B8A]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {genStats.length > 0 && (
            <div className="pt-2 border-t border-white/10">
              <div className="text-xs font-display uppercase text-[#A5AEC5] mb-1.5">
                Historical Rarity Calibration (Unique Players)
              </div>
              <div className="flex flex-wrap gap-2">
                {genStats.slice(0, 8).map((s) => (
                  <span key={s.id} className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 text-xs">
                    <strong>{s.normalized_answer}</strong> · {s.unique_players} player(s) · Calibrated: {s.calibrated_rarity}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Questions Table */}
      <div className="bg-[#0B1020]/60 border border-white/10 rounded-2xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-white/10 font-display text-[11px] uppercase tracking-wider text-[#A5AEC5]">
              <th className="p-3">Prompt</th>
              <th className="p-3">Category</th>
              <th className="p-3">AI Pool</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] text-sm">
            {questions.map((q) => (
              <tr key={q.id} className="hover:bg-white/[0.03]">
                <td className="p-3">
                  <div className="font-semibold text-[#F5F7FF]">{q.prompt}</div>
                  {q.tags.length > 0 && (
                    <div className="text-xs text-[#A5AEC5] mt-0.5">#{q.tags.join(' #')}</div>
                  )}
                </td>
                <td className="p-3">
                  <span
                    className="inline-block whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-semibold"
                    style={{ backgroundColor: `${q.category_color}25`, color: q.category_color, border: `1px solid ${q.category_color}55` }}
                  >
                    {q.category_name}
                  </span>
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void loadGeneratedForQuestion(q)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#659BFF]/15 hover:bg-[#659BFF]/25 border border-[#659BFF]/40 text-xs text-[#72E5FF] cursor-pointer whitespace-nowrap"
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>{q.generated_count ?? 0} answers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTriggerGenerate(q, (q.generated_count ?? 0) > 0)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-[#9B7BFF]/25 border border-white/10 text-[#9B7BFF]"
                      title="Generate / Regenerate AI Answers"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </button>
                    {q.latest_job_status && (
                      <span className="text-[10px] uppercase text-[#A5AEC5]">{q.latest_job_status}</span>
                    )}
                  </div>
                </td>
                <td className="p-3">
                  <button
                    type="button"
                    onClick={() => void handleToggleEnabled(q)}
                    className={`text-[11px] font-medium px-2.5 py-1 rounded-full border cursor-pointer ${
                      q.is_enabled
                        ? 'bg-[#659BFF]/20 border-[#659BFF]/45 text-[#72E5FF]'
                        : 'bg-[#FF6B8A]/15 border-[#FF6B8A]/45 text-[#FFD8E0]'
                    }`}
                  >
                    {q.is_enabled ? 'Active' : 'Inactive'}
                  </button>
                </td>
                <td className="p-3">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewQ(q)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10"
                      title="Preview"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#72E5FF]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(q)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10"
                      title="Edit"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#659BFF]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDuplicate(q.id)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10"
                      title="Duplicate"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#9B7BFF]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(q.id)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-[#FF6B8A]/20 border border-white/10"
                      title="Soft Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#FF6B8A]" />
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

export const AdminAiGeneratorTab: React.FC = () => {
  const { categories } = useApp();
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [count, setCount] = useState(4);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard' | 'niche'>('medium');
  const [style, setStyle] = useState('niche and creative');
  const [loading, setLoading] = useState(false);
  const [drafts, setDrafts] = useState<
    Array<{
      prompt: string;
      hint: string;
      rules_note: string;
      difficulty: string;
      tags: string[];
      sample_common_answers: string[];
      sample_rare_answers: string[];
      approved?: boolean;
    }>
  >([]);

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiFetch<{ drafts: typeof drafts }>('/api/admin/ai/generate-questions', {
        method: 'POST',
        body: JSON.stringify({ categoryId, count, difficulty, style }),
      });
      setDrafts(res.drafts);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const approveDraft = async (idx: number) => {
    const d = drafts[idx];
    await apiFetch('/api/admin/questions', {
      method: 'POST',
      body: JSON.stringify({
        category_id: categoryId || categories[0]?.id,
        prompt: d.prompt,
        hint: d.hint,
        rules_note: d.rules_note,
        difficulty: d.difficulty,
        tags: d.tags,
        sample_common_answers: d.sample_common_answers,
        sample_rare_answers: d.sample_rare_answers,
        is_enabled: true,
      }),
    });
    setDrafts(drafts.map((item, i) => (i === idx ? { ...item, approved: true } : item)));
  };

  const rejectDraft = (idx: number) => {
    setDrafts(drafts.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-4">
      <form onSubmit={(e) => void generate(e)} className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-3">
        <h3 className="font-display text-xs text-[#ffd43b]">AI QUESTION GENERATOR (REVIEW BEFORE PUBLISHING)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="text-sm text-[#b3a3c4] block">Category</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="pixel-input !text-base !py-1.5"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-sm text-[#b3a3c4] block">Count</label>
            <input
              type="number"
              min={1}
              max={15}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="pixel-input !text-base !py-1.5"
            />
          </div>

          <div>
            <label className="text-sm text-[#b3a3c4] block">Difficulty</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as any)}
              className="pixel-input !text-base !py-1.5"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
              <option value="niche">Niche / Deep Cut</option>
            </select>
          </div>

          <div>
            <label className="text-sm text-[#b3a3c4] block">Question Style</label>
            <input
              type="text"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              placeholder="e.g. unusual & specific"
              className="pixel-input !text-base !py-1.5"
            />
          </div>
        </div>

        <button type="submit" disabled={loading} className="pixel-btn pixel-btn--purple !py-2.5 !px-4 !text-xs">
          <Sparkles className="w-4 h-4" />
          <span>{loading ? 'GENERATING DRAFTS...' : 'GENERATE CANDIDATE QUESTIONS'}</span>
        </button>
      </form>

      {drafts.length > 0 && (
        <div className="space-y-3">
          <div className="font-display text-[10px] text-[#b3a3c4]">
            GENERATED DRAFTS — EDIT &amp; APPROVE TO ADD TO LIVE DATABASE
          </div>
          {drafts.map((d, idx) => (
            <div key={idx} className="p-4 bg-[#16101d] border-2 border-[#0e0a14] space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2 justify-between">
                <input
                  type="text"
                  value={d.prompt}
                  onChange={(e) =>
                    setDrafts(drafts.map((it, i) => (i === idx ? { ...it, prompt: e.target.value } : it)))
                  }
                  className="pixel-input !text-xl !py-1.5 flex-1"
                />
                <div className="flex gap-2 shrink-0">
                  {d.approved ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#1f2e1b] border border-[#b6f24a] font-display text-[9px] text-[#b6f24a]">
                      <Check className="w-3.5 h-3.5" /> SAVED TO DB
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void approveDraft(idx)}
                        className="pixel-btn pixel-btn--primary !py-1.5 !px-3 !text-[9px]"
                      >
                        <Check className="w-3.5 h-3.5" /> APPROVE
                      </button>
                      <button
                        type="button"
                        onClick={() => rejectDraft(idx)}
                        className="pixel-btn pixel-btn--danger !py-1.5 !px-3 !text-[9px]"
                      >
                        <X className="w-3.5 h-3.5" /> REJECT
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-[#b3a3c4]">
                <div>Common examples: {d.sample_common_answers.join(', ') || '—'}</div>
                <div>Rare examples: {d.sample_rare_answers.join(', ') || '—'}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
