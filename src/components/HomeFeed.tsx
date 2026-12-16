import React, { useState, useMemo } from 'react';
import { Thought } from '../types';
import {
  Brain, Clock, Sparkles, Loader2, ArrowUpRight, ArrowUp, Link2,
  Compass, LayoutGrid, List, Plus, X
} from 'lucide-react';
import { formatDate, cn, getConceptColor, normalizeConceptLabel } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

interface HomeFeedProps {
  thoughts: Thought[];
  notebooksCount: number;
  searchQuery?: string;
  onSelect: (id: string) => void;
  onNew: () => void;
}

export default function HomeFeed({
  thoughts,
  notebooksCount,
  searchQuery = '',
  onSelect,
  onNew,
}: HomeFeedProps) {
  const [query, setQuery] = useState('');
  const [isQuerying, setIsQuerying] = useState(false);
  const [queryResult, setQueryResult] = useState<{ text: string; relevantIds: string[] } | null>(null);
  const [activeConcept, setActiveConcept] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const stats = useMemo(() => {
    const totalLinks = thoughts.reduce((acc, t) => acc + (t.links?.length || 0), 0);
    const developed = thoughts.filter((t) => t.status === 'developed' || Boolean(t.ai?.insights)).length;
    return {
      total: thoughts.length,
      links: Math.floor(totalLinks / 2) || totalLinks,
      developed,
      notebooks: notebooksCount,
    };
  }, [thoughts, notebooksCount]);

  const conceptFilters = useMemo(() => {
    const counts = new Map<string, number>();
    thoughts.forEach((t) => {
      const label = normalizeConceptLabel(t.type);
      counts.set(label, (counts.get(label) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label]) => label);
  }, [thoughts]);

  const filteredThoughts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return thoughts.filter((t) => {
      const concept = normalizeConceptLabel(t.type);
      if (activeConcept !== 'all' && concept !== activeConcept) return false;
      if (!q) return true;
      return (
        t.title?.toLowerCase().includes(q) ||
        t.content?.toLowerCase().includes(q) ||
        concept.toLowerCase().includes(q) ||
        t.tags?.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [thoughts, activeConcept, searchQuery]);

  const dashboardItems = useMemo(() => {
    if (!thoughts || thoughts.length === 0) return [];
    const items: Array<{
      id: string;
      type: string;
      icon: React.ReactNode;
      iconBg: string;
      label: string;
      message: string;
      actionText: string;
    }> = [];
    const now = Date.now();

    const oldThoughts = thoughts.filter((t) => {
      const time = t.createdAt?.toMillis
        ? t.createdAt.toMillis()
        : t.createdAt?.seconds
        ? t.createdAt.seconds * 1000
        : now;
      return (now - time) / (1000 * 60 * 60 * 24) >= 2;
    });

    if (oldThoughts.length > 0) {
      const pick = oldThoughts[0];
      const time = pick.createdAt?.toMillis
        ? pick.createdAt.toMillis()
        : pick.createdAt?.seconds
        ? pick.createdAt.seconds * 1000
        : now;
      const days = Math.floor((now - time) / (1000 * 60 * 60 * 24));
      items.push({
        id: pick.id,
        type: 'resurface',
        icon: <Clock className="w-4 h-4 text-amber-500" strokeWidth={1.65} />,
        iconBg: 'bg-amber-500/12 border-amber-500/20',
        label: 'Hafızadan Yüzeye Çıktı',
        message: `${days} gün önce "${pick.title || 'Adsız'}" hakkında yazmıştın.`,
        actionText: 'Tekrar İncele',
      });
    }

    const unexplored = thoughts.find((t) => !t.ai?.insights);
    if (unexplored) {
      items.push({
        id: unexplored.id,
        type: 'unexplored',
        icon: <Compass className="w-4 h-4 text-[#0071e3] dark:text-[#60a5fa]" strokeWidth={1.65} />,
        iconBg: 'bg-[#0071e3]/12 border-[#0071e3]/20',
        label: 'Derinleştirilmeyi Bekliyor',
        message: `"${unexplored.title || 'Adsız'}" düşüncen henüz analiz edilmedi.`,
        actionText: 'Keşfe Çık',
      });
    }

    const connected = thoughts.filter((t) => t.links && t.links.length > 0);
    if (connected.length > 0) {
      const top = [...connected].sort((a, b) => (b.links?.length || 0) - (a.links?.length || 0))[0];
      items.push({
        id: top.id,
        type: 'connection',
        icon: <Link2 className="w-4 h-4 text-emerald-500" strokeWidth={1.65} />,
        iconBg: 'bg-emerald-500/12 border-emerald-500/20',
        label: 'Merkez Düğüm',
        message: `"${top.title}" fikrin ${top.links.length} farklı düşünceyle bağ kuruyor.`,
        actionText: 'Düşünceye Git',
      });
    }

    return items.slice(0, 3);
  }, [thoughts]);

  const handleQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setIsQuerying(true);
    setQueryResult(null);
    try {
      const res = await fetch('/api/ai/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, allThoughts: thoughts }),
      });
      const data = await res.json();
      setQueryResult(data);
    } catch (err) {
      console.error(err);
      setQueryResult({ text: 'Hafıza sorgusu sırasında bağlantı kurulamadı.', relevantIds: [] });
    } finally {
      setIsQuerying(false);
    }
  };

  return (
    <div className="max-w-5xl w-full flex flex-col gap-6 pb-20">
      {/* Header & Glass Metrics Tile */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pt-1">
        <div>
          <h1 className="font-display font-bold text-3xl md:text-4xl text-neutral-900 dark:text-white tracking-tight text-balance">
            Dijital Hafızan
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1.5 max-w-xl">
            Düşüncelerini kaydet, yapay zeka ile gizli örüntüleri yakala ve bilişsel evrenini büyüt.
          </p>
        </div>

        <div className="apple-glass-card rounded-2xl px-5 py-3 flex items-center gap-5 sm:gap-6 self-start lg:self-auto">
          <div>
            <div className="text-lg font-bold tabular-nums text-neutral-900 dark:text-white">{stats.total}</div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Düşünce</div>
          </div>
          <div className="h-7 w-px bg-black/8 dark:bg-white/10" />
          <div>
            <div className="text-lg font-bold tabular-nums text-neutral-900 dark:text-white">{stats.links}</div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Bağlantı</div>
          </div>
          <div className="h-7 w-px bg-black/8 dark:bg-white/10" />
          <div>
            <div className="text-lg font-bold tabular-nums text-neutral-900 dark:text-white">{stats.developed}</div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Analiz</div>
          </div>
          <div className="h-7 w-px bg-black/8 dark:bg-white/10" />
          <div>
            <div className="text-lg font-bold tabular-nums text-neutral-900 dark:text-white">{stats.notebooks}</div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Defter</div>
          </div>
        </div>
      </section>

      {/* Apple Spotlight-Style Semantic Ask Bar */}
      <section className="flex flex-col gap-3">
        <form
          onSubmit={handleQuery}
          className="apple-glass rounded-2xl p-1.5 flex items-center gap-2 transition-shadow focus-within:ring-2 focus-within:ring-[#0071e3]/25 dark:focus-within:ring-[#0a84ff]/30"
        >
          <div className="w-9 h-9 rounded-xl bg-[#0071e3]/10 dark:bg-[#0a84ff]/15 flex items-center justify-center shrink-0 ml-0.5">
            <Sparkles className="w-4 h-4 text-[#0071e3] dark:text-[#60a5fa]" strokeWidth={1.65} />
          </div>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Hafızana sor: 'Son günlerde beni en çok ne düşündürdü?'"
            className="flex-1 bg-transparent py-2 px-1 text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none text-sm"
          />
          <button
            type="submit"
            disabled={isQuerying || !query.trim()}
            className="apple-btn-primary px-4 py-2 rounded-xl font-semibold text-xs disabled:opacity-40 flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            {isQuerying ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <>
                <span>Hatırla</span>
                <ArrowUp className="w-3.5 h-3.5" strokeWidth={2} />
              </>
            )}
          </button>
        </form>

        <AnimatePresence>
          {queryResult && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="apple-glass rounded-2xl p-5 relative"
            >
              <button
                onClick={() => setQueryResult(null)}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                title="Kapat"
              >
                <X className="w-4 h-4" strokeWidth={1.65} />
              </button>
              <div className="flex items-center gap-2 text-[#0071e3] dark:text-[#60a5fa] font-semibold text-xs mb-2.5">
                <Sparkles className="w-4 h-4" strokeWidth={1.65} />
                <span>Hafıza Sentezi</span>
              </div>
              <p className="text-neutral-800 dark:text-neutral-200 text-sm leading-relaxed whitespace-pre-wrap">
                {queryResult.text}
              </p>
              {queryResult.relevantIds && queryResult.relevantIds.length > 0 && (
                <div className="mt-4 pt-3.5 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center gap-2">
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 mr-1">İlgili notlar:</span>
                  {queryResult.relevantIds.map((id) => {
                    const t = thoughts.find((th) => th.id === id);
                    if (!t) return null;
                    return (
                      <button
                        key={id}
                        onClick={() => onSelect(id)}
                        className="px-3 py-1.5 rounded-xl apple-glass-subtle hover:bg-[#0071e3]/10 dark:hover:bg-[#0a84ff]/15 text-neutral-800 dark:text-neutral-100 hover:text-[#0071e3] dark:hover:text-[#60a5fa] text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>{t.title}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.65} />
                      </button>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Proactive Glass Insights */}
      {dashboardItems.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {dashboardItems.map((item) => (
            <button
              key={item.id + item.type}
              onClick={() => onSelect(item.id)}
              className="text-left apple-glass-card hover:bg-white/85 dark:hover:bg-white/[0.08] p-5 rounded-2xl transition-all duration-150 group flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div>
                <div className="flex items-center gap-2.5 mb-3">
                  <div className={cn('w-7 h-7 rounded-lg border flex items-center justify-center shrink-0', item.iconBg)}>
                    {item.icon}
                  </div>
                  <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                    {item.label}
                  </span>
                </div>
                <p className="text-sm text-neutral-800 dark:text-neutral-100 leading-relaxed font-medium">
                  {item.message}
                </p>
              </div>
              <div className="flex items-center gap-1 text-xs font-semibold text-[#0071e3] dark:text-[#60a5fa] group-hover:translate-x-0.5 transition-transform">
                <span>{item.actionText}</span>
                <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </div>
            </button>
          ))}
        </section>
      )}

      {/* Apple Segmented Concept Filter & View Switcher */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl apple-glass-subtle overflow-x-auto scrollbar-hide max-w-full">
            <button
              onClick={() => setActiveConcept('all')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer',
                activeConcept === 'all'
                  ? 'bg-white dark:bg-white/14 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              )}
            >
              Tümü ({thoughts.length})
            </button>
            {conceptFilters.map((concept) => (
              <button
                key={concept}
                onClick={() => setActiveConcept(concept)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer',
                  activeConcept === concept
                    ? 'bg-white dark:bg-white/14 text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                )}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: getConceptColor(concept) }}
                />
                <span>{concept}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center p-1 rounded-xl apple-glass-subtle shrink-0">
            <button
              onClick={() => setViewMode('grid')}
              className={cn(
                'p-1.5 rounded-lg transition-all duration-150 cursor-pointer',
                viewMode === 'grid'
                  ? 'bg-white dark:bg-white/14 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              )}
              title="Izgara Görünümü"
            >
              <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.65} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={cn(
                'p-1.5 rounded-lg transition-all duration-150 cursor-pointer',
                viewMode === 'list'
                  ? 'bg-white dark:bg-white/14 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              )}
              title="Liste Görünümü"
            >
              <List className="w-3.5 h-3.5" strokeWidth={1.65} />
            </button>
          </div>
        </div>

        {/* Thoughts Library */}
        {filteredThoughts.length === 0 ? (
          <div className="py-16 text-center apple-glass-card rounded-2xl">
            <div className="w-12 h-12 mx-auto mb-3 rounded-2xl apple-glass-subtle flex items-center justify-center">
              <Brain className="w-6 h-6 text-neutral-400" strokeWidth={1.65} />
            </div>
            <p className="font-semibold text-base text-neutral-900 dark:text-white">
              {thoughts.length === 0 ? 'Zihnin henüz tertemiz bir sayfa.' : 'Bu filtreyle eşleşen düşünce yok.'}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 mb-5">
              {thoughts.length === 0
                ? 'İlk düşünceni yazarak yapay zeka etiketlerini ve bağlantıları başlat.'
                : 'Arama kriterini veya kavram filtresini değiştirebilirsin.'}
            </p>
            <button
              onClick={onNew}
              className="inline-flex items-center gap-1.5 apple-btn-primary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={1.85} />
              <span>İlk Düşünceyi Yaz</span>
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredThoughts.map((thought) => {
              const concept = normalizeConceptLabel(thought.type);
              const color = getConceptColor(concept);
              return (
                <button
                  key={thought.id}
                  onClick={() => onSelect(thought.id)}
                  className="text-left apple-glass-card hover:bg-white/85 dark:hover:bg-white/[0.08] p-5 rounded-2xl transition-all duration-150 group flex flex-col justify-between gap-4 hover:-translate-y-0.5 cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400 mb-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                        <span className="font-semibold truncate" style={{ color }}>
                          {concept}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate tabular-nums">{formatDate(thought.createdAt)}</span>
                      </div>
                      {thought.isImportant && (
                        <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" strokeWidth={1.65} />
                      )}
                    </div>

                    <h3 className="font-semibold text-base text-neutral-900 dark:text-white group-hover:text-[#0071e3] dark:group-hover:text-[#60a5fa] transition-colors line-clamp-2 mb-2">
                      {thought.title || 'Adsız Düşünce'}
                    </h3>

                    <p className="text-sm text-neutral-600 dark:text-neutral-300/85 line-clamp-3 leading-relaxed font-serif-vintage">
                      {thought.content}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-black/[0.05] dark:border-white/[0.07] flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                    <span className="truncate">
                      {thought.tags && thought.tags.length > 0
                        ? thought.tags.slice(0, 3).map((t) => `#${t}`).join(' ')
                        : 'Etiketsiz'}
                    </span>
                    <span className="tabular-nums shrink-0 ml-2">
                      {thought.links?.length || 0} bağ
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="apple-glass-card rounded-2xl divide-y divide-black/[0.05] dark:divide-white/[0.07] overflow-hidden">
            {filteredThoughts.map((thought) => {
              const concept = normalizeConceptLabel(thought.type);
              const color = getConceptColor(concept);
              return (
                <button
                  key={thought.id}
                  onClick={() => onSelect(thought.id)}
                  className="w-full text-left px-5 py-3.5 hover:bg-white/60 dark:hover:bg-white/[0.05] transition-colors flex items-center justify-between gap-4 group cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-neutral-900 dark:text-white group-hover:text-[#0071e3] dark:group-hover:text-[#60a5fa] truncate">
                          {thought.title || 'Adsız Düşünce'}
                        </span>
                        <span className="text-xs font-medium shrink-0" style={{ color }}>
                          {concept}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                        {thought.content}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-neutral-400 dark:text-neutral-500 shrink-0 tabular-nums">
                    <span>{thought.links?.length || 0} bağ</span>
                    <span>{formatDate(thought.createdAt)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
