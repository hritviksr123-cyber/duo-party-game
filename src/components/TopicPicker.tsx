import React, { useMemo, useState } from 'react';
import {
  Search,
  ChevronDown,
  ChevronRight,
  Check,
  Sparkles,
  Shuffle,
  Plus,
  X,
  Layers,
} from 'lucide-react';
import type { CategoryItem } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { sfx } from '../lib/audio';

interface TopicPickerProps {
  categories: CategoryItem[];
  selectedIds: string[];
  isHost: boolean;
  roomCode: string;
  playerToken: string;
  familyFriendly: boolean;
  onChangeSelected: (ids: string[]) => void;
  onCustomTopicCreated: (catId: string) => void;
}

const GROUP_ORDER = [
  'General Knowledge',
  'Entertainment',
  'Science & Nature',
  'Geography',
  'Food & Drink',
  'Sports',
  'History',
  'Technology',
  'Special Packs',
  'Custom Packs',
  'More Themes',
];

export const TopicPicker: React.FC<TopicPickerProps> = ({
  categories,
  selectedIds,
  isHost,
  roomCode,
  playerToken,
  familyFriendly,
  onChangeSelected,
  onCustomTopicCreated,
}) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'group' | 'az' | 'selected'>('group');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    'General Knowledge': true,
    Entertainment: true,
    'Science & Nature': true,
    'Custom Packs': true,
  });

  // Custom Topic Modal / Drawer
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customExample, setCustomExample] = useState('');
  const [customDiff, setCustomDiff] = useState<'easy' | 'medium' | 'hard' | 'niche'>('medium');
  const [creatingCustom, setCreatingCustom] = useState(false);
  const [customErr, setCustomErr] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = categories.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q) ||
        (c.exampleQuestion || '').toLowerCase().includes(q) ||
        (c.groupName || '').toLowerCase().includes(q)
      );
    });
    if (sortBy === 'az') return [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === 'selected') {
      return [...list].sort((a, b) => {
        const aSel = selectedIds.includes(a.id) ? 1 : 0;
        const bSel = selectedIds.includes(b.id) ? 1 : 0;
        return bSel - aSel || a.name.localeCompare(b.name);
      });
    }
    return list;
  }, [categories, search, sortBy, selectedIds]);

  const grouped = useMemo(() => {
    const map = new Map<string, CategoryItem[]>();
    for (const c of filtered) {
      const g = c.groupName || 'More Themes';
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(c);
    }
    return Array.from(map.entries()).sort(([a], [b]) => {
      const ia = GROUP_ORDER.indexOf(a);
      const ib = GROUP_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [filtered]);

  const toggleTopic = (id: string) => {
    if (!isHost) return;
    sfx.click();
    if (selectedIds.includes(id)) {
      onChangeSelected(selectedIds.filter((x) => x !== id));
    } else {
      onChangeSelected([...selectedIds, id]);
    }
  };

  const handleSelectAll = () => {
    if (!isHost) return;
    sfx.click();
    onChangeSelected([]); // Empty array = All active packs
  };

  const handleClear = () => {
    if (!isHost) return;
    sfx.click();
    onChangeSelected(categories.length > 0 ? [categories[0].id] : []);
  };

  const handleRandomMix = () => {
    if (!isHost || categories.length === 0) return;
    sfx.click();
    const shuffled = [...categories].sort(() => Math.random() - 0.5);
    onChangeSelected(shuffled.slice(0, Math.min(5, shuffled.length)).map((c) => c.id));
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    setCreatingCustom(true);
    setCustomErr('');
    try {
      const res = await apiFetch<{ category: { id: string } }>(`/api/rooms/${roomCode}/custom-topic`, {
        method: 'POST',
        body: JSON.stringify({
          playerToken,
          name: customName.trim(),
          description: customDesc.trim(),
          exampleQuestion: customExample.trim(),
          difficulty: customDiff,
          familyFriendly,
        }),
      });
      sfx.brewSuccess();
      setCustomName('');
      setCustomDesc('');
      setCustomExample('');
      setShowCustomForm(false);
      setExpandedGroups((prev) => ({ ...prev, 'Custom Packs': true }));
      onCustomTopicCreated(res.category.id);
    } catch (err) {
      sfx.brewError();
      setCustomErr((err as Error).message);
    } finally {
      setCreatingCustom(false);
    }
  };

  const allSelectedMode = selectedIds.length === 0;

  return (
    <div className="space-y-4">
      {/* Header & Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#F5F7FF] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#72E5FF]" />
            <span>Topics &amp; Question Packs</span>
            <span className="text-xs font-normal px-2.5 py-0.5 rounded-full bg-[#659BFF]/15 border border-[#659BFF]/35 text-[#72E5FF]">
              {allSelectedMode ? `All ${categories.length} Packs` : `${selectedIds.length} Selected`}
            </span>
          </h3>
          <p className="text-xs text-[#A5AEC5] mt-0.5">
            Combine multiple categories, explore {categories.length}+ packs, or build a custom AI topic.
          </p>
        </div>

        {isHost && (
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={handleSelectAll} className="glass-btn glass-btn--dark !py-1.5 !px-2.5 !text-xs">
              All Packs
            </button>
            <button type="button" onClick={handleRandomMix} className="glass-btn glass-btn--teal !py-1.5 !px-2.5 !text-xs">
              <Shuffle className="w-3.5 h-3.5" /> Random 5
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="glass-btn glass-btn--dark !py-1.5 !px-2.5 !text-xs"
              title="Select only the first pack"
            >
              Single Pack
            </button>
            <button
              type="button"
              onClick={() => setShowCustomForm((v) => !v)}
              className="glass-btn glass-btn--purple !py-1.5 !px-3 !text-xs"
            >
              <Plus className="w-3.5 h-3.5" /> Custom Topic
            </button>
          </div>
        )}
      </div>

      {/* Custom Topic Creator Drawer */}
      {showCustomForm && isHost && (
        <form
          onSubmit={(e) => void handleCreateCustom(e)}
          className="p-4 rounded-2xl bg-[#0B1020]/85 border border-[#9B7BFF]/45 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="font-display text-sm font-semibold text-[#F5F7FF] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#9B7BFF]" /> Create Custom AI Topic
            </div>
            <button type="button" onClick={() => setShowCustomForm(false)} className="text-[#A5AEC5] hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>

          {customErr && (
            <div className="p-2.5 rounded-xl bg-[#FF6B8A]/15 border border-[#FF6B8A]/45 text-xs text-[#FFD8E0]">
              {customErr}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-[#A5AEC5] block mb-1">Topic Name *</label>
              <input
                type="text"
                required
                maxLength={40}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. Classic 90s Cartoons"
                className="glass-input !py-2 !text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-[#A5AEC5] block mb-1">Difficulty</label>
              <select
                value={customDiff}
                onChange={(e) => setCustomDiff(e.target.value as any)}
                className="glass-input !py-2 !text-sm"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
                <option value="niche">Niche / Expert</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-[#A5AEC5] block mb-1">Short Description</label>
              <input
                type="text"
                maxLength={120}
                value={customDesc}
                onChange={(e) => setCustomDesc(e.target.value)}
                placeholder="What makes this pack fun?"
                className="glass-input !py-2 !text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-[#A5AEC5] block mb-1">Example Question</label>
              <input
                type="text"
                maxLength={120}
                value={customExample}
                onChange={(e) => setCustomExample(e.target.value)}
                placeholder="e.g. Name a 90s Nickelodeon show"
                className="glass-input !py-2 !text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCustomForm(false)} className="glass-btn glass-btn--dark !py-1.5 !px-3 !text-xs">
              Cancel
            </button>
            <button type="submit" disabled={creatingCustom} className="glass-btn glass-btn--primary !py-1.5 !px-4 !text-xs">
              {creatingCustom ? 'Generating Questions & Answers...' : 'Create & Add to Room'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Sort Controls */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#A5AEC5] absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search topics, categories, or example questions..."
            className="glass-input !pl-10 !py-2 !text-sm"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="glass-input sm:!w-44 !py-2 !text-sm"
          aria-label="Sort topics"
        >
          <option value="group">Grouped View</option>
          <option value="az">Sort A – Z</option>
          <option value="selected">Selected First</option>
        </select>
      </div>

      {/* Expandable Category Sections */}
      <div className="space-y-2.5 max-h-[430px] overflow-y-auto pr-1">
        {grouped.map(([groupName, items]) => {
          const isOpen = Boolean(search.trim()) || Boolean(expandedGroups[groupName]);
          const selectedInGroup = allSelectedMode
            ? items.length
            : items.filter((i) => selectedIds.includes(i.id)).length;

          return (
            <div key={groupName} className="rounded-2xl bg-white/[0.025] border border-white/10 overflow-hidden">
              <button
                type="button"
                onClick={() => setExpandedGroups((prev) => ({ ...prev, [groupName]: !isOpen }))}
                className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/[0.04] transition cursor-pointer text-left"
              >
                <div className="flex items-center gap-2.5">
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-[#72E5FF]" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#A5AEC5]" />
                  )}
                  <span className="font-display text-sm font-semibold text-[#F5F7FF]">{groupName}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-white/[0.06] text-[#A5AEC5]">
                    {items.length} packs
                  </span>
                </div>
                <span className="text-xs text-[#72E5FF] font-medium">
                  {selectedInGroup}/{items.length} active
                </span>
              </button>

              {isOpen && (
                <div className="p-3 pt-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {items.map((cat) => {
                    const isSelected = allSelectedMode || selectedIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        disabled={!isHost}
                        onClick={() => toggleTopic(cat.id)}
                        className={`group flex flex-col justify-between text-left p-3.5 rounded-xl border transition h-full min-h-[112px] ${
                          isSelected
                            ? 'bg-gradient-to-br from-[#659BFF]/20 via-[#111A30]/75 to-[#9B7BFF]/15 border-[#72E5FF]/55 shadow-[0_0_20px_rgba(101,155,255,0.16)]'
                            : 'bg-[#0B1020]/55 border-white/10 opacity-75 hover:opacity-100 hover:border-white/25'
                        } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: cat.color || '#659BFF', boxShadow: `0 0 8px ${cat.color || '#659BFF'}` }}
                              />
                              <span className="font-display text-sm font-semibold text-[#F5F7FF] leading-snug">
                                {cat.name}
                              </span>
                            </div>
                            {isSelected && (
                              <span className="w-5 h-5 rounded-full bg-[#72E5FF]/25 border border-[#72E5FF]/60 flex items-center justify-center shrink-0">
                                <Check className="w-3 h-3 text-[#72E5FF]" />
                              </span>
                            )}
                          </div>
                          {cat.description && (
                            <p className="text-xs text-[#A5AEC5] mt-1.5 line-clamp-2 leading-relaxed">
                              {cat.description}
                            </p>
                          )}
                        </div>

                        <div className="mt-2.5 pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-[#72E5FF]/90 truncate">
                            {cat.exampleQuestion ? `“${cat.exampleQuestion}”` : 'Open-ended trivia'}
                          </span>
                          {cat.questionCount !== undefined && (
                            <span className="font-mono-num text-[#A5AEC5] shrink-0">{cat.questionCount}Q</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
