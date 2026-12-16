import React, { useState, useMemo } from 'react';
import { User } from 'firebase/auth';
import { Thought } from '../types';
import {
  Search, Plus, LogOut, User as UserIcon, Home, BookOpen,
  SlidersHorizontal, PanelLeftClose, PanelLeftOpen, Orbit
} from 'lucide-react';
import { cn, getConceptColor, normalizeConceptLabel } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

interface SidebarProps {
  thoughts: Thought[];
  selectedId: string | null;
  currentView: string;
  onSelect: (id: string) => void;
  onNavigateGraph: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onNew: () => void;
  user: User;
  onSignOut: () => void;
  onHome: () => void;
  isOpen: boolean;
  onToggle: () => void;
}

export default function Sidebar({
  thoughts,
  selectedId,
  currentView,
  onSelect,
  onNavigateGraph,
  searchQuery,
  onSearchChange,
  onNew,
  user,
  onSignOut,
  onHome,
  isOpen,
  onToggle,
}: SidebarProps) {
  const [showFilters, setShowFilters] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [conceptFilter, setConceptFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  const allConcepts = useMemo(() => {
    const concepts = new Set<string>();
    thoughts.forEach((t) => {
      if (t.type) concepts.add(normalizeConceptLabel(t.type));
    });
    return Array.from(concepts).sort();
  }, [thoughts]);

  const filteredAndSortedThoughts = useMemo(() => {
    let result = thoughts.filter((t) => {
      const q = searchQuery.toLowerCase();
      return (
        !q ||
        t.title?.toLowerCase().includes(q) ||
        t.content?.toLowerCase().includes(q) ||
        normalizeConceptLabel(t.type).toLowerCase().includes(q) ||
        (t.tags && t.tags.some((tag) => tag.toLowerCase().includes(q)))
      );
    });

    if (statusFilter !== 'all') {
      result = result.filter((t) => t.status === statusFilter);
    }

    if (conceptFilter !== 'all') {
      result = result.filter((t) => normalizeConceptLabel(t.type) === conceptFilter);
    }

    result.sort((a, b) => {
      const dateA = a.createdAt?.toMillis?.() || a.versions?.[0]?.date || 0;
      const dateB = b.createdAt?.toMillis?.() || b.versions?.[0]?.date || 0;
      return sortOrder === 'newest' ? dateB - dateA : dateA - dateB;
    });

    return result;
  }, [thoughts, searchQuery, statusFilter, conceptFilter, sortOrder]);

  if (!isOpen) {
    return (
      <aside className="w-13 h-full flex flex-col items-center py-3 apple-glass rounded-2xl shrink-0 transition-all duration-150 z-20">
        <button
          onClick={onToggle}
          className="w-9 h-9 flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors mb-3 cursor-pointer"
          title="Kütüphaneyi Aç"
        >
          <PanelLeftOpen className="w-4 h-4" strokeWidth={1.65} />
        </button>

        {/* Compact mobile-only nav icons */}
        <div className="flex sm:hidden flex-col items-center gap-1.5 mb-3">
          <button
            onClick={onHome}
            className={cn(
              'w-9 h-9 rounded-xl flex items-center justify-center transition-colors',
              currentView === 'home'
                ? 'bg-[#0071e3] text-white'
                : 'text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10'
            )}
            title="Ana Akış"
          >
            <Home className="w-4 h-4" strokeWidth={1.65} />
          </button>
          <button
            onClick={() => onSelect('notebooks')}
            className={cn(
              'w-9 h-9 rounded-xl flex items-center justify-center transition-colors',
              currentView === 'notebooks' || currentView === 'notebook'
                ? 'bg-[#0071e3] text-white'
                : 'text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10'
            )}
            title="Defterlerim"
          >
            <BookOpen className="w-4 h-4" strokeWidth={1.65} />
          </button>
          <button
            onClick={onNavigateGraph}
            className={cn(
              'w-9 h-9 rounded-xl flex items-center justify-center transition-colors',
              currentView === 'graph'
                ? 'bg-[#0071e3] text-white'
                : 'text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10'
            )}
            title="Bilişsel Evren"
          >
            <Orbit className="w-4 h-4" strokeWidth={1.65} />
          </button>
        </div>

        <button
          onClick={onNew}
          className="w-9 h-9 rounded-xl apple-btn-primary flex items-center justify-center mb-3 cursor-pointer"
          title="Yeni Düşünce"
        >
          <Plus className="w-4 h-4" strokeWidth={1.85} />
        </button>

        <div className="flex-1 w-full overflow-y-auto flex flex-col items-center gap-1 px-1.5 py-2 border-t border-black/[0.06] dark:border-white/[0.08] scrollbar-hide">
          {filteredAndSortedThoughts.map((t) => {
            const color = getConceptColor(normalizeConceptLabel(t.type));
            const active = selectedId === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onSelect(t.id)}
                className={cn(
                  'w-9 h-9 rounded-xl flex shrink-0 items-center justify-center transition-colors relative cursor-pointer',
                  active
                    ? 'bg-white/80 dark:bg-white/14 shadow-2xs'
                    : 'hover:bg-black/5 dark:hover:bg-white/8'
                )}
                title={t.title || 'Adsız Düşünce'}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                />
              </button>
            );
          })}
        </div>
      </aside>
    );
  }

  return (
    <aside className="w-64 lg:w-72 h-full flex flex-col apple-glass rounded-2xl shrink-0 transition-all duration-150 z-20 overflow-hidden">
      {/* Sidebar Header — Zero duplicate nav clutter */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0">
        <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-200 tracking-tight">
          Not Kütüphanesi
        </span>
        <button
          onClick={onToggle}
          className="p-1.5 hover:bg-black/5 dark:hover:bg-white/10 rounded-lg transition-colors text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
          title="Kütüphaneyi Küçült"
        >
          <PanelLeftClose className="w-4 h-4" strokeWidth={1.65} />
        </button>
      </div>

      {/* Mobile-only quick nav row */}
      <div className="flex sm:hidden items-center gap-1 px-3 pb-2">
        <button
          onClick={onHome}
          className={cn(
            'flex-1 py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1',
            currentView === 'home' ? 'bg-white/80 dark:bg-white/12 text-neutral-900 dark:text-white' : 'text-neutral-500'
          )}
        >
          <Home className="w-3.5 h-3.5" strokeWidth={1.65} />
          Akış
        </button>
        <button
          onClick={() => onSelect('notebooks')}
          className={cn(
            'flex-1 py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1',
            currentView === 'notebooks' ? 'bg-white/80 dark:bg-white/12 text-neutral-900 dark:text-white' : 'text-neutral-500'
          )}
        >
          <BookOpen className="w-3.5 h-3.5" strokeWidth={1.65} />
          Defter
        </button>
        <button
          onClick={onNavigateGraph}
          className={cn(
            'flex-1 py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1',
            currentView === 'graph' ? 'bg-white/80 dark:bg-white/12 text-neutral-900 dark:text-white' : 'text-neutral-500'
          )}
        >
          <Orbit className="w-3.5 h-3.5" strokeWidth={1.65} />
          Evren
        </button>
      </div>

      {/* Spotlight-style Search + Filter */}
      <div className="px-3.5 pb-3 flex flex-col gap-2 shrink-0">
        <div className="flex gap-1.5">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400 pointer-events-none"
              strokeWidth={1.65}
            />
            <input
              type="text"
              placeholder="Notlarda ara..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pl-8.5 pr-3 py-2 apple-glass-subtle rounded-xl outline-none focus:border-[#0071e3]/50 dark:focus:border-[#0a84ff]/50 text-xs transition-colors placeholder:text-neutral-400 text-neutral-900 dark:text-neutral-100"
            />
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={cn(
              'w-8 h-8 rounded-xl border transition-colors flex items-center justify-center shrink-0 cursor-pointer',
              showFilters || statusFilter !== 'all' || conceptFilter !== 'all' || sortOrder !== 'newest'
                ? 'bg-[#0071e3]/12 border-[#0071e3]/30 text-[#0071e3] dark:bg-[#0a84ff]/18 dark:border-[#0a84ff]/35 dark:text-[#60a5fa]'
                : 'apple-glass-subtle text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            )}
            title="Filtrele"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.65} />
          </button>
        </div>

        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="overflow-hidden"
            >
              <div className="p-2.5 apple-glass-subtle rounded-xl space-y-2 mt-0.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    Sıralama
                  </label>
                  <select
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
                    className="w-full text-xs p-1.5 rounded-lg bg-white/80 dark:bg-[#1a1d27] border border-black/8 dark:border-white/10 text-neutral-800 dark:text-neutral-200 outline-none"
                  >
                    <option value="newest">En Yeni</option>
                    <option value="oldest">En Eski</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    Durum
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full text-xs p-1.5 rounded-lg bg-white/80 dark:bg-[#1a1d27] border border-black/8 dark:border-white/10 text-neutral-800 dark:text-neutral-200 outline-none"
                  >
                    <option value="all">Tümü</option>
                    <option value="unexplored">Keşfedilmemiş</option>
                    <option value="connected">Bağlantılı</option>
                    <option value="developed">Geliştirilmiş</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    Kavram
                  </label>
                  <select
                    value={conceptFilter}
                    onChange={(e) => setConceptFilter(e.target.value)}
                    className="w-full text-xs p-1.5 rounded-lg bg-white/80 dark:bg-[#1a1d27] border border-black/8 dark:border-white/10 text-neutral-800 dark:text-neutral-200 outline-none"
                  >
                    <option value="all">Tümü ({allConcepts.length})</option>
                    {allConcepts.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Section Header */}
      <div className="px-4 py-2 flex items-center justify-between text-[11px] font-medium text-neutral-500 dark:text-neutral-400 border-t border-black/[0.06] dark:border-white/[0.08]">
        <span>Düşünceler</span>
        <span className="tabular-nums">{filteredAndSortedThoughts.length}</span>
      </div>

      {/* Thought List */}
      <div className="flex-1 overflow-y-auto px-2 space-y-0.5 pb-2 scrollbar-hide">
        {filteredAndSortedThoughts.length === 0 ? (
          <div className="text-center py-10 px-4">
            <p className="text-xs text-neutral-400">Eşleşen düşünce bulunamadı.</p>
          </div>
        ) : (
          filteredAndSortedThoughts.map((thought) => {
            const label = normalizeConceptLabel(thought.type);
            const dotColor = getConceptColor(label);
            const active = selectedId === thought.id;
            return (
              <button
                key={thought.id}
                onClick={() => onSelect(thought.id)}
                className={cn(
                  'w-full text-left px-3 py-2.5 rounded-xl flex items-start gap-2.5 transition-all duration-150 relative cursor-pointer',
                  active
                    ? 'bg-white/85 dark:bg-white/12 text-neutral-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.04)]'
                    : 'text-neutral-700 dark:text-neutral-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                )}
              >
                <span
                  className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                  style={{ backgroundColor: dotColor }}
                />
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-xs truncate">
                    {thought.title || 'Adsız Düşünce'}
                  </h3>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                    {label} · {thought.content.slice(0, 34)}
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Account Footer */}
      <div className="p-3 border-t border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-black/20 mt-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center overflow-hidden shrink-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Kullanıcı'}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <UserIcon className="w-4 h-4 text-neutral-500 dark:text-neutral-300" strokeWidth={1.65} />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate text-neutral-900 dark:text-neutral-100">
                {user.displayName || user.email?.split('@')[0]}
              </p>
              <p className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                Kişisel Alan
              </p>
            </div>
          </div>
          <button
            onClick={onSignOut}
            className="p-2 rounded-xl text-neutral-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-black/5 dark:hover:bg-white/8 transition-colors shrink-0 cursor-pointer"
            title="Çıkış Yap"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.65} />
          </button>
        </div>
      </div>
    </aside>
  );
}
