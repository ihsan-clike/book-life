import React, { useState, useEffect, useRef } from 'react';
import { Thought } from '../types';
import { db, OperationType, handleFirestoreError } from '../lib/firebase';
import { updateDoc, doc, Timestamp, serverTimestamp } from 'firebase/firestore';
import {
  Sparkles, Book, Save, Clock, Lock, History, Loader2, Network, Zap,
  Settings, Palette, StickyNote, X, Pin, Compass, AlertTriangle, Target,
  AlignLeft, RefreshCw, Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatDate, getConceptColor, normalizeConceptLabel } from '../lib/utils';
import { toast } from 'react-hot-toast';

interface ThoughtViewProps {
  thought?: Thought;
  userId: string;
  onSelected: (id: string) => void;
  onDelete: (id: string) => Promise<void>;
  allThoughts: Thought[];
  isAssistantOpen?: boolean;
  onOpenAssistant?: () => void;
}

type PaperColor = 'light' | 'pink' | 'blue' | 'green' | 'sepia';
type FontStyle = 'hand' | 'hand-sketch' | 'hand-journal' | 'serif-vintage' | 'sans' | 'serif-playfair' | 'mono-space';
type WritingMode = 'normal' | 'focus' | 'candy';

export default function ThoughtView({
  thought,
  onSelected,
  onDelete,
  allThoughts,
  isAssistantOpen = false,
  onOpenAssistant,
}: ThoughtViewProps) {
  const [notes, setNotes] = useState(thought?.notes || '');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [isEditingContent, setIsEditingContent] = useState(false);
  const [editedContent, setEditedContent] = useState(thought?.content || '');
  const [showSettings, setShowSettings] = useState(false);
  const [paperColor, setPaperColor] = useState<PaperColor>(thought?.paperColor || 'light');
  const [fontStyle, setFontStyle] = useState<FontStyle>(thought?.fontStyle || 'serif-vintage');
  const [writingMode, setWritingMode] = useState<WritingMode>(thought?.writingMode || 'normal');
  const [stickyNote, setStickyNote] = useState<string | null>(null);
  const [showStickyInput, setShowStickyInput] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const stickyInputRef = useRef<HTMLTextAreaElement>(null);

  const [floatingImages, setFloatingImages] = useState(thought?.images || []);
  const [draggingImage, setDraggingImage] = useState<string | null>(null);
  const [resizingImage, setResizingImage] = useState<string | null>(null);
  const dragStart = useRef({ x: 0, y: 0, startX: 0, startY: 0, startW: 0, startH: 0 });

  useEffect(() => {
    setNotes(thought?.notes || '');
    setPaperColor(thought?.paperColor || 'light');
    setFontStyle((thought?.fontStyle as FontStyle) || 'serif-vintage');
    setWritingMode(thought?.writingMode || 'normal');
    setEditedContent(thought?.content || '');
    setFloatingImages(thought?.images || []);
    setIsEditingContent(false);
    setShowDeleteConfirm(false);
  }, [thought]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (draggingImage) {
        const dx = e.clientX - dragStart.current.x;
        const dy = e.clientY - dragStart.current.y;
        setFloatingImages((prev) =>
          prev.map((img) =>
            img.id === draggingImage
              ? { ...img, x: dragStart.current.startX + dx, y: dragStart.current.startY + dy }
              : img
          )
        );
      } else if (resizingImage) {
        const dx = e.clientX - dragStart.current.x;
        const dy = e.clientY - dragStart.current.y;
        setFloatingImages((prev) =>
          prev.map((img) =>
            img.id === resizingImage
              ? {
                  ...img,
                  width: Math.max(100, dragStart.current.startW + dx),
                  height: Math.max(100, dragStart.current.startH + dy),
                }
              : img
          )
        );
      }
    };

    const handleMouseUp = async () => {
      if (draggingImage || resizingImage) {
        setDraggingImage(null);
        setResizingImage(null);
        if (thought) {
          try {
            await updateDoc(doc(db, 'thoughts', thought.id), {
              images: floatingImages,
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            console.error(error);
          }
        }
      }
    };

    if (draggingImage || resizingImage) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingImage, resizingImage, floatingImages, thought]);

  const deleteImage = async (id: string) => {
    if (!thought) return;
    const newImages = floatingImages.filter((img) => img.id !== id);
    setFloatingImages(newImages);
    try {
      await updateDoc(doc(db, 'thoughts', thought.id), {
        images: newImages,
        updatedAt: serverTimestamp(),
      });
    } catch (e) {
      console.error(e);
    }
  };

  if (!thought) return null;

  const conceptLabel = normalizeConceptLabel(thought.type);
  const conceptColor = getConceptColor(conceptLabel);

  const saveContentEdit = async () => {
    if (!thought || !editedContent.trim() || editedContent === thought.content) {
      setIsEditingContent(false);
      return;
    }
    try {
      const newVersions = [...(thought.versions || []), { content: editedContent, date: Date.now() }];
      await updateDoc(doc(db, 'thoughts', thought.id), {
        content: editedContent,
        versions: newVersions,
        updatedAt: serverTimestamp(),
      });
      setIsEditingContent(false);
      toast.success('Düşünce güncellendi.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `thoughts/${thought.id}`);
    }
  };

  const linkedThoughts = allThoughts.filter((t) => thought.links?.includes(t.id));
  const hasInsights = Boolean(thought.ai?.insights);

  const exploreThought = async () => {
    if (!thought) return;
    setIsAnalyzing(true);
    try {
      const res = await fetch('/api/ai/explore-thought', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: thought.content, title: thought.title }),
      });
      const aiData = await res.json();
      if (!res.ok) throw new Error(aiData.error || 'Analiz başarısız');

      await updateDoc(doc(db, 'thoughts', thought.id), {
        ai: aiData,
        status: 'developed',
        updatedAt: serverTimestamp(),
      });
      toast.success('Derin içgörü oluşturuldu.');
    } catch (error) {
      console.error(error);
      toast.error('Bilişsel keşif başarısız oldu.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const updateStyle = async (newColor?: PaperColor, newFont?: FontStyle, newMode?: WritingMode) => {
    if (!thought) return;
    try {
      await updateDoc(doc(db, 'thoughts', thought.id), {
        paperColor: newColor || paperColor,
        fontStyle: newFont || fontStyle,
        writingMode: newMode || writingMode,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `thoughts/${thought.id}`);
    }
  };

  const updateNotes = async (newNotes: string) => {
    if (!thought) return;
    try {
      await updateDoc(doc(db, 'thoughts', thought.id), {
        notes: newNotes,
        updatedAt: serverTimestamp(),
      });
      toast.success('Sentez notu kaydedildi.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `thoughts/${thought.id}`);
    }
  };

  const toggleImportant = async () => {
    if (!thought) return;
    try {
      await updateDoc(doc(db, 'thoughts', thought.id), {
        isImportant: !thought.isImportant,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `thoughts/${thought.id}`);
    }
  };

  const setReminder = async () => {
    if (!thought) return;
    const date = new Date();
    date.setDate(date.getDate() + 3);
    try {
      await updateDoc(doc(db, 'thoughts', thought.id), {
        reminderDate: thought.reminderDate ? null : Timestamp.fromDate(date),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `thoughts/${thought.id}`);
    }
  };

  const handleAddSticky = () => {
    const val = stickyInputRef.current?.value;
    if (val) {
      setStickyNote(val);
      setShowStickyInput(false);
    }
  };

  const getFontClass = () => {
    if (writingMode === 'focus') return 'font-mono tracking-tight';
    switch (fontStyle) {
      case 'hand-sketch':
        return 'font-hand-sketch';
      case 'hand-journal':
        return 'font-hand-journal';
      case 'serif-vintage':
        return 'font-serif-vintage';
      case 'serif-playfair':
        return 'font-serif-playfair';
      case 'mono-space':
        return 'font-mono-space';
      case 'sans':
        return 'font-sans';
      default:
        return 'font-hand';
    }
  };

  const getPaperClass = () => {
    if (writingMode === 'focus') {
      return 'bg-[#07090b] text-emerald-400 border-emerald-900/40';
    }
    if (writingMode === 'candy') {
      return 'dream-glass text-purple-950 rounded-3xl';
    }
    switch (paperColor) {
      case 'pink':
        return 'bg-paper-pink dark:bg-[#1d141b] text-ink-pink dark:text-pink-200 border-pink-200/60 dark:border-pink-500/20';
      case 'blue':
        return 'bg-paper-blue dark:bg-[#121824] text-ink-blue dark:text-blue-200 border-blue-200/60 dark:border-blue-500/20';
      case 'green':
        return 'bg-paper-green dark:bg-[#121c18] text-ink-green dark:text-emerald-200 border-emerald-200/60 dark:border-emerald-500/20';
      case 'sepia':
        return 'bg-paper-sepia dark:bg-[#1c1812] text-ink-sepia dark:text-amber-200 border-amber-200/60 dark:border-amber-500/20';
      default:
        return 'apple-glass-card text-neutral-900 dark:text-neutral-100';
    }
  };

  return (
    <div
      className={cn(
        'w-full h-full flex flex-col relative transition-all duration-300 pb-8',
        writingMode === 'focus'
          ? 'fixed inset-0 z-[100] bg-[#07090b] px-4 md:px-24 lg:px-48 pt-10'
          : 'max-w-4xl'
      )}
    >
      {/* Candy Backdrop */}
      {writingMode === 'candy' && (
        <div className="fixed inset-0 bg-[#fff6fa] -z-10 pointer-events-none overflow-hidden">
          <div className="absolute -top-20 -left-20 w-96 h-96 bg-pink-200/45 rounded-full blur-[120px]" />
          <div className="absolute -bottom-20 -right-20 w-96 h-96 bg-purple-200/45 rounded-full blur-[120px]" />
        </div>
      )}

      {/* Collapsed Assistant Trigger (Bottom Right Circle) */}
      {!isAssistantOpen && writingMode !== 'focus' && onOpenAssistant && (
        <button
          onClick={onOpenAssistant}
          className="fixed bottom-6 right-6 z-40 w-12 h-12 rounded-full apple-btn-primary flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer"
          title="Zihinsel Asistanı Aç"
        >
          <Sparkles className="w-5 h-5" strokeWidth={1.65} />
        </button>
      )}

      {/* Sticky Note */}
      <AnimatePresence>
        {stickyNote && (
          <motion.div
            drag
            dragConstraints={{ left: -300, right: 300, top: -200, bottom: 300 }}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            className="absolute top-16 right-4 z-40 w-48 min-h-40 bg-amber-100 dark:bg-amber-200 shadow-lg p-4 cursor-move border border-amber-300/70 rounded-xl"
          >
            <div className="flex items-center justify-between mb-2">
              <Pin className="w-3.5 h-3.5 text-red-500 fill-red-500 -rotate-45" />
              <button
                onClick={() => setStickyNote(null)}
                className="text-amber-800 hover:text-black transition-colors"
                title="Kapat"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="font-hand-journal text-sm text-amber-950 leading-snug break-words">{stickyNote}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Page Header */}
      <div className="mb-5 flex flex-wrap justify-between items-end gap-4">
        <div className={cn(writingMode === 'focus' && 'opacity-0 pointer-events-none h-0 overflow-hidden')}>
          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 mb-2">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {formatDate(thought.createdAt)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: conceptColor }}>
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: conceptColor }} />
              {conceptLabel}
            </span>
            {thought.tags && thought.tags.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-neutral-400 dark:text-neutral-500">
                  {thought.tags.slice(0, 4).map((t) => `#${t}`).join(' ')}
                </span>
              </>
            )}
          </div>
          <h2 className="font-display font-bold text-2xl md:text-3xl text-neutral-900 dark:text-white tracking-tight text-balance">
            {thought.title || 'Adsız Düşünce'}
          </h2>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-2 flex-wrap">
          {writingMode === 'focus' && (
            <button
              onClick={() => {
                setWritingMode('normal');
                updateStyle(undefined, undefined, 'normal');
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-950/60 text-emerald-400 border border-emerald-800/60 text-xs font-medium hover:bg-emerald-900/60 transition-colors"
            >
              Odak Modundan Çık
            </button>
          )}
          <button
            onClick={() => setShowStickyInput(!showStickyInput)}
            className={cn(
              'px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer',
              writingMode === 'focus'
                ? 'bg-emerald-950/40 text-emerald-400 border-emerald-900/50'
                : 'apple-glass-subtle text-neutral-700 dark:text-neutral-200 hover:bg-white/80 dark:hover:bg-white/10'
            )}
          >
            <StickyNote className="w-3.5 h-3.5" strokeWidth={1.65} />
            <span>Yapışkan</span>
          </button>

          <div className="relative">
            <button
              onClick={() => setShowSettings(!showSettings)}
              className={cn(
                'px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer',
                writingMode === 'focus'
                  ? 'bg-emerald-950/40 border-emerald-900/50 text-emerald-400'
                  : showSettings
                  ? 'apple-btn-primary border-transparent'
                  : 'apple-glass-subtle text-neutral-700 dark:text-neutral-200 hover:bg-white/80 dark:hover:bg-white/10'
              )}
            >
              <Palette className="w-3.5 h-3.5" strokeWidth={1.65} />
              <span>Stil</span>
            </button>

            <AnimatePresence>
              {showSettings && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 mt-2 w-56 apple-glass rounded-2xl p-3.5 z-50 space-y-3.5"
                >
                  <div>
                    <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5 block">
                      Kağıt Atmosferi
                    </label>
                    <div className="flex gap-2">
                      {(['light', 'sepia', 'pink', 'blue', 'green'] as PaperColor[]).map((c) => (
                        <button
                          key={c}
                          onClick={() => {
                            setPaperColor(c);
                            updateStyle(c, undefined);
                          }}
                          className={cn(
                            'w-6 h-6 rounded-full border transition-transform',
                            paperColor === c
                              ? 'border-[#2557d6] scale-110 ring-2 ring-[#2557d6]/25'
                              : 'border-neutral-200 dark:border-white/15',
                            c === 'light'
                              ? 'bg-white'
                              : c === 'sepia'
                              ? 'bg-[#f7eedc]'
                              : c === 'pink'
                              ? 'bg-[#ffe8ef]'
                              : c === 'blue'
                              ? 'bg-[#e6f0ff]'
                              : 'bg-[#e6faef]'
                          )}
                          title={c}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5 block">
                      Yazım Tipi
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['serif-vintage', 'Edebi'],
                          ['sans', 'Modern'],
                          ['hand', 'El Yazısı'],
                          ['hand-journal', 'Günlük'],
                          ['serif-playfair', 'Klasik'],
                          ['mono-space', 'Teknik'],
                        ] as [FontStyle, string][]
                      ).map(([f, label]) => (
                        <button
                          key={f}
                          onClick={() => {
                            setFontStyle(f);
                            updateStyle(undefined, f);
                          }}
                          className={cn(
                            'px-2 py-1.5 rounded-lg text-xs border transition-colors text-left cursor-pointer',
                            fontStyle === f
                              ? 'apple-btn-primary border-transparent'
                              : 'apple-glass-subtle text-neutral-700 dark:text-neutral-200 hover:bg-white/80 dark:hover:bg-white/10'
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5 block">
                      Okuma Modu
                    </label>
                    <div className="grid grid-cols-3 gap-1 bg-neutral-100 dark:bg-white/5 p-1 rounded-lg">
                      {(['normal', 'focus', 'candy'] as WritingMode[]).map((m) => (
                        <button
                          key={m}
                          onClick={() => {
                            setWritingMode(m);
                            updateStyle(undefined, undefined, m);
                          }}
                          className={cn(
                            'flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition-colors',
                            writingMode === m
                              ? 'bg-white dark:bg-[#222633] text-neutral-900 dark:text-white shadow-2xs'
                              : 'text-neutral-500 dark:text-neutral-400'
                          )}
                        >
                          {m === 'normal' && <AlignLeft className="w-3 h-3" />}
                          {m === 'focus' && <Target className="w-3 h-3" />}
                          {m === 'candy' && <Sparkles className="w-3 h-3" />}
                          <span>{m === 'normal' ? 'Normal' : m === 'focus' ? 'Odak' : 'Hayal'}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Sticky Input Modal */}
      <AnimatePresence>
        {showStickyInput && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/30 backdrop-blur-xs z-50 flex items-center justify-center p-4"
            onClick={() => setShowStickyInput(false)}
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              className="bg-amber-100 p-6 rounded-2xl shadow-xl w-full max-w-sm border border-amber-200"
              onClick={(e) => e.stopPropagation()}
            >
              <h4 className="font-semibold text-amber-900 mb-3 flex items-center gap-2 text-sm">
                <StickyNote className="w-4 h-4" /> Hızlı Yapışkan Not
              </h4>
              <textarea
                ref={stickyInputRef}
                autoFocus
                className="w-full h-28 bg-transparent border-none outline-none font-hand-journal text-lg text-amber-950 resize-none placeholder:text-amber-700/40"
                placeholder="Buraya kısa bir hatırlatma bırak..."
              />
              <div className="flex justify-end gap-2 mt-4">
                <button
                  onClick={() => setShowStickyInput(false)}
                  className="px-3.5 py-1.5 text-amber-900 text-xs font-semibold"
                >
                  İptal
                </button>
                <button
                  onClick={handleAddSticky}
                  className="px-4 py-1.5 bg-amber-400 hover:bg-amber-500 text-amber-950 rounded-lg text-xs font-semibold"
                >
                  Yapıştır
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Paper Surface */}
      <div
        className={cn(
          'flex-1 rounded-2xl border relative overflow-hidden flex flex-col transition-colors duration-300 shadow-xs',
          getPaperClass()
        )}
      >
        <div className={cn('flex-1 overflow-y-auto p-6 md:p-10 relative scrollbar-hide', writingMode === 'normal' && 'paper-texture')}>
          {/* Floating Images */}
          {floatingImages.map((img) => (
            <div
              key={img.id}
              className="absolute z-30 group shadow-lg rounded-xl overflow-hidden border border-neutral-200/70 bg-white"
              style={{ left: img.x, top: img.y, width: img.width, height: img.height }}
            >
              <div
                className="absolute inset-0 cursor-move"
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  setDraggingImage(img.id);
                  dragStart.current = {
                    x: e.clientX,
                    y: e.clientY,
                    startX: img.x,
                    startY: img.y,
                    startW: img.width,
                    startH: img.height,
                  };
                }}
              />
              <img
                src={img.url}
                alt="Eklenen görsel"
                className="w-full h-full object-cover pointer-events-none"
                draggable={false}
              />
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deleteImage(img.id);
                }}
                className="absolute top-2 right-2 bg-black/65 hover:bg-red-600 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity z-30"
              >
                <X className="w-3 h-3" />
              </button>
              <div
                className="absolute bottom-0 right-0 w-5 h-5 cursor-nwse-resize z-30"
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setResizingImage(img.id);
                  dragStart.current = {
                    x: e.clientX,
                    y: e.clientY,
                    startX: img.x,
                    startY: img.y,
                    startW: img.width,
                    startH: img.height,
                  };
                }}
              />
            </div>
          ))}

          <div className="max-w-3xl mx-auto space-y-10 pb-12">
            {/* Connected Thoughts */}
            {linkedThoughts.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-black/[0.06] dark:border-white/[0.08]">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5 mr-1">
                  <Network className="w-3.5 h-3.5 text-[#8c7aff]" strokeWidth={1.65} /> Bağlantılı düşünceler:
                </span>
                {linkedThoughts.map((t) => (
                  <div key={t.id} className="inline-flex items-center group">
                    <button
                      onClick={() => onSelected(t.id)}
                      className="px-3 py-1 rounded-xl apple-glass-subtle hover:bg-[#0071e3]/10 dark:hover:bg-[#0a84ff]/15 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:text-[#0071e3] dark:hover:text-[#60a5fa] transition-colors cursor-pointer"
                    >
                      {t.title}
                    </button>
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        try {
                          const updatedLinks = (thought.links || []).filter((id) => id !== t.id);
                          await updateDoc(doc(db, 'thoughts', thought.id), {
                            links: updatedLinks,
                            updatedAt: serverTimestamp(),
                          });
                          toast.success('Bağlantı kaldırıldı.');
                        } catch (error) {
                          handleFirestoreError(error, OperationType.UPDATE, `thoughts/${thought.id}`);
                        }
                      }}
                      className="ml-1 p-1 rounded text-neutral-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title="Bağlantıyı Kaldır"
                    >
                      <X className="w-3 h-3" strokeWidth={1.65} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Thought Content */}
            <section className="group relative">
              <div className="flex justify-end mb-2 opacity-0 group-hover:opacity-100 transition-opacity">
                {!isEditingContent && (
                  <button
                    onClick={() => setIsEditingContent(true)}
                    className="px-2.5 py-1 rounded-lg apple-glass-subtle text-neutral-600 dark:text-neutral-300 hover:text-[#0071e3] dark:hover:text-[#60a5fa] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" strokeWidth={1.65} /> Düzenle
                  </button>
                )}
              </div>

              {isEditingContent ? (
                <div className="flex flex-col gap-3">
                  <textarea
                    autoFocus
                    className={cn(
                      'w-full min-h-[220px] rounded-2xl p-5 outline-none text-xl leading-relaxed resize-y apple-glass-subtle',
                      getFontClass()
                    )}
                    value={editedContent}
                    onChange={(e) => setEditedContent(e.target.value)}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setIsEditingContent(false)}
                      className="px-4 py-2 text-xs font-semibold text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
                    >
                      İptal
                    </button>
                    <button
                      onClick={saveContentEdit}
                      className="px-4 py-2 apple-btn-primary rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" strokeWidth={1.65} /> Kaydet
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={cn(
                    'text-xl md:text-2xl leading-[1.7] whitespace-pre-wrap',
                    getFontClass()
                  )}
                >
                  {thought.content}
                </div>
              )}

              {thought.versions && thought.versions.length > 1 && !isEditingContent && (
                <div className="mt-4 flex items-center gap-1.5 text-xs text-neutral-400">
                  <History className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{thought.versions.length} versiyon kaydedildi</span>
                </div>
              )}
            </section>

            {/* AI Insights Section */}
            <section className="pt-8 border-t border-neutral-200/70 dark:border-white/8">
              {!hasInsights ? (
                <div className="apple-glass-subtle rounded-2xl p-8 text-center flex flex-col items-center">
                  <div className="w-11 h-11 rounded-2xl bg-[#0071e3]/10 dark:bg-[#0a84ff]/15 flex items-center justify-center mb-3">
                    <Compass className="w-5 h-5 text-[#0071e3] dark:text-[#60a5fa]" strokeWidth={1.65} />
                  </div>
                  <h3 className="font-semibold text-base text-neutral-900 dark:text-white mb-1.5">
                    Derin İçgörü Henüz Oluşturulmadı
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-5 max-w-md leading-relaxed">
                    Bu düşüncenin altındaki duygusal katmanları, kolaydan zora pratik adımları ve görünmez kör noktaları keşfetmek için analiz başlatabilirsin.
                  </p>
                  <button
                    onClick={exploreThought}
                    disabled={isAnalyzing}
                    className="apple-btn-primary px-5 py-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" strokeWidth={1.65} />}
                    <span>Derinlemesine Keşfet</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#0071e3] dark:text-[#60a5fa]">
                      <Sparkles className="w-4 h-4" strokeWidth={1.65} />
                      <span>Bilişsel Analiz Raporu</span>
                    </div>
                    <button
                      onClick={exploreThought}
                      disabled={isAnalyzing}
                      className="text-xs text-neutral-500 hover:text-[#0071e3] dark:text-neutral-400 dark:hover:text-[#60a5fa] flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isAnalyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.65} />}
                      <span>Yeniden Analiz Et</span>
                    </button>
                  </div>

                  {/* Derin İçgörü */}
                  <div className="apple-glass-subtle p-6 rounded-2xl">
                    <div className="flex items-center gap-2.5 mb-3">
                      <h4 className="font-semibold text-sm text-neutral-900 dark:text-white">Derin İçgörü</h4>
                      {thought.ai?.isExaggerated !== undefined && (
                        <span
                          className={cn(
                            'text-xs font-bold',
                            thought.ai.isExaggerated
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          )}
                        >
                          {thought.ai.isExaggerated ? '(Abartılı)' : '(Gerçekçi)'}
                        </span>
                      )}
                    </div>
                    <div className="text-neutral-700 dark:text-neutral-300 leading-relaxed text-sm space-y-3">
                      {thought.ai!.insights.split('\n').filter(Boolean).map((p, idx) => (
                        <p key={idx}>{p}</p>
                      ))}
                    </div>
                  </div>

                  {/* Potansiyel Uygulamalar & Görünmez Riskler */}
                  <div className="grid md:grid-cols-2 gap-4">
                    {thought.ai?.possibleUses && (
                      <div className="apple-glass-subtle p-6 rounded-2xl">
                        <h4 className="font-semibold text-sm text-emerald-700 dark:text-emerald-400 mb-3 flex items-center gap-2">
                          <Zap className="w-4 h-4" strokeWidth={1.65} /> Potansiyel Uygulamalar
                        </h4>
                        <div className="text-neutral-700 dark:text-neutral-300 leading-relaxed text-sm space-y-3">
                          {thought.ai.possibleUses.split('\n').filter(Boolean).map((p, idx) => (
                            <p key={idx}>{p}</p>
                          ))}
                        </div>
                      </div>
                    )}
                    {thought.ai?.risks && (
                      <div className="apple-glass-subtle p-6 rounded-2xl">
                        <h4 className="font-semibold text-sm text-amber-700 dark:text-amber-400 mb-3 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4" strokeWidth={1.65} /> Görünmez Riskler
                        </h4>
                        <div className="text-neutral-700 dark:text-neutral-300 leading-relaxed text-sm space-y-3">
                          {thought.ai.risks.split('\n').filter(Boolean).map((p, idx) => (
                            <p key={idx}>{p}</p>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Personal Synthesis Notes */}
            <section className="pt-8 border-t border-black/[0.06] dark:border-white/[0.08]">
              <div className="flex justify-between items-center mb-3">
                <h3 className="font-semibold text-base text-neutral-900 dark:text-white">Kişisel Sentez</h3>
                <button
                  onClick={() => {
                    if (isEditingNotes) {
                      updateNotes(notes);
                      setIsEditingNotes(false);
                    } else {
                      setIsEditingNotes(true);
                    }
                  }}
                  className="text-xs font-semibold text-[#0071e3] dark:text-[#60a5fa] hover:underline cursor-pointer"
                >
                  {isEditingNotes ? 'Kaydet' : 'Düzenle'}
                </button>
              </div>

              {isEditingNotes ? (
                <textarea
                  autoFocus
                  className={cn(
                    'w-full h-48 rounded-2xl p-4 outline-none text-base leading-relaxed resize-y apple-glass-subtle',
                    getFontClass()
                  )}
                  placeholder="Düşüncelerin üzerine kendi sentezini buraya yaz..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  onBlur={() => {
                    updateNotes(notes);
                    setIsEditingNotes(false);
                  }}
                />
              ) : (
                <div
                  onClick={() => setIsEditingNotes(true)}
                  className={cn(
                    'w-full min-h-[100px] cursor-text whitespace-pre-wrap text-base leading-relaxed rounded-2xl p-4 apple-glass-subtle border border-dashed',
                    getFontClass(),
                    !notes && 'italic text-neutral-400'
                  )}
                >
                  {notes || 'Kişisel sentez notu eklemek için buraya tıkla...'}
                </div>
              )}
            </section>

            {/* Danger Zone with inline confirm */}
            <section className="pt-8 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
              <div className="text-xs text-neutral-400 flex items-center gap-3">
                <span className="flex items-center gap-1"><Lock className="w-3.5 h-3.5" strokeWidth={1.65} /> Kişisel Hafıza</span>
                <span className="flex items-center gap-1 tabular-nums"><Book className="w-3.5 h-3.5" strokeWidth={1.65} /> {thought.id.slice(0, 8)}</span>
              </div>

              {!showDeleteConfirm ? (
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="text-xs font-medium text-neutral-400 hover:text-red-600 dark:hover:text-red-400 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.65} />
                  <span>Düşünceyi Sil</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-red-600 dark:text-red-400 font-medium">Emin misin?</span>
                  <button
                    onClick={() => setShowDeleteConfirm(false)}
                    className="px-2.5 py-1 rounded-lg text-xs apple-glass-subtle text-neutral-600 dark:text-neutral-300 cursor-pointer"
                  >
                    Vazgeç
                  </button>
                  <button
                    onClick={() => onDelete(thought.id)}
                    className="px-2.5 py-1 rounded-lg text-xs bg-red-600 text-white font-semibold hover:bg-red-700 cursor-pointer"
                  >
                    Kalıcı Sil
                  </button>
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Bottom Footer Controls */}
        {writingMode !== 'focus' && (
          <div className="px-6 py-3 border-t border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-black/20 flex items-center justify-end gap-2 shrink-0">
            <button
              onClick={setReminder}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors border cursor-pointer',
                thought.reminderDate
                  ? 'text-[#0071e3] dark:text-[#60a5fa] bg-[#0071e3]/12 border-[#0071e3]/25'
                  : 'text-neutral-500 dark:text-neutral-400 border-transparent hover:bg-black/5 dark:hover:bg-white/6'
              )}
            >
              <Clock className="w-3.5 h-3.5" strokeWidth={1.65} />
              <span>{thought.reminderDate ? 'Hatırlatıcı Aktif' : 'Hatırlatıcı'}</span>
            </button>
            <button
              onClick={toggleImportant}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors border cursor-pointer',
                thought.isImportant
                  ? 'text-amber-600 dark:text-amber-400 bg-amber-500/12 border-amber-500/25'
                  : 'text-neutral-500 dark:text-neutral-400 border-transparent hover:bg-black/5 dark:hover:bg-white/6'
              )}
            >
              <Sparkles className="w-3.5 h-3.5" strokeWidth={1.65} />
              <span>{thought.isImportant ? 'Önemli Not' : 'Önemli İşaretle'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
