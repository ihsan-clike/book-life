import React, { useState, useEffect, useRef } from 'react';
import { db } from '../lib/firebase';
import { collection, addDoc, serverTimestamp, updateDoc, doc, arrayUnion } from 'firebase/firestore';
import {
  Sparkles, Brain, Loader2, Palette, StickyNote, X, Pin,
  Target, AlignLeft, FileUp, Image as ImageIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { Thought } from '../types';
import { toast } from 'react-hot-toast';
import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.js`;

interface FloatingImage {
  id: string;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CreateThoughtProps {
  userId: string;
  onCreated: (id: string) => void;
  allThoughts: Thought[];
}

export default function CreateThought({ userId, onCreated, allThoughts }: CreateThoughtProps) {
  const [content, setContent] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [paperColor, setPaperColor] = useState<'light' | 'pink' | 'blue' | 'green' | 'sepia'>('light');
  const [fontStyle, setFontStyle] = useState<'hand' | 'hand-sketch' | 'hand-journal' | 'serif-vintage' | 'sans' | 'serif-playfair' | 'mono-space'>('serif-vintage');
  const [writingMode, setWritingMode] = useState<'normal' | 'focus' | 'candy'>('normal');
  const [stickyNote, setStickyNote] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<string | null>(null);
  const [floatingImages, setFloatingImages] = useState<FloatingImage[]>([]);
  const stickyInputRef = useRef<HTMLTextAreaElement>(null);

  const [draggingImage, setDraggingImage] = useState<string | null>(null);
  const [resizingImage, setResizingImage] = useState<string | null>(null);
  const dragStart = useRef({ x: 0, y: 0, startX: 0, startY: 0, startW: 0, startH: 0 });

  const togglePanel = (panel: string) => {
    setActivePanel((prev) => (prev === panel ? null : panel));
  };

  const handleCapture = async () => {
    const trimmed = content.trim();
    if (!trimmed || isProcessing) return;

    const isDuplicate = allThoughts.some(
      (t) => t.content.trim().toLowerCase() === trimmed.toLowerCase() && t.userId === userId
    );
    if (isDuplicate) {
      toast.error('Bu düşünce zihninde zaten kayıtlı!');
      return;
    }

    setIsProcessing(true);

    try {
      const res = await fetch('/api/ai/process-thought', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: trimmed }),
      });
      const aiData = await res.json();
      if (!res.ok) {
        toast.error(aiData.error || 'Yapay zeka etiketleme başarısız oldu.');
      }

      let connections: string[] = [];
      try {
        const simRes = await fetch('/api/ai/check-similarity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            embedding: aiData.embedding || null,
            content: trimmed,
            others: allThoughts.map((t) => ({
              id: t.id,
              title: t.title,
              type: t.type,
              content: t.content,
              embedding: t.embedding || null,
            })),
          }),
        });
        if (simRes.ok) {
          const simData = await simRes.json();
          connections = simData.connections || [];
        }
      } catch (e) {
        console.warn('Similarity check skipped:', e);
      }

      const newThought = {
        userId,
        content: trimmed,
        images: floatingImages,
        title: aiData.title || 'Yeni Düşünce',
        type: aiData.type || 'Farkındalık',
        tags: aiData.tags || [],
        notes: '',
        isImportant: false,
        paperColor,
        fontStyle,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        embedding: aiData.embedding || null,
        links: connections,
        status: connections.length > 0 ? 'connected' : 'unexplored',
        writingMode,
        versions: [{ content: trimmed, date: Date.now() }],
      };

      const docRef = await addDoc(collection(db, 'thoughts'), newThought);

      if (connections.length > 0) {
        for (const targetId of connections) {
          try {
            await updateDoc(doc(db, 'thoughts', targetId), {
              links: arrayUnion(docRef.id),
              status: 'connected',
              updatedAt: serverTimestamp(),
            });
          } catch (e) {
            console.error('Failed to link back to', targetId, e);
          }
        }
      }

      toast.success('Düşünce işlendi ve Bilişsel Evren’e eklendi!');
      onCreated(docRef.id);
    } catch (error) {
      console.error(error);
      toast.error('Düşünce kaydedilemedi.');
      setIsProcessing(false);
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setActivePanel(null);
    setIsProcessing(true);

    const promise = new Promise<string>(async (resolve, reject) => {
      try {
        let extractedText = '';
        if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
          const arrayBuffer = await file.arrayBuffer();
          const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map((item: any) => item.str).join(' ');
            extractedText += pageText + '\n\n';
          }
        } else {
          extractedText = await file.text();
        }
        if (!extractedText || !extractedText.trim()) {
          throw new Error('Dosya boş veya okunamadı.');
        }
        setContent(extractedText);
        resolve(extractedText);
      } catch (err: any) {
        reject(new Error(err.message || 'Dosya okunurken bir hata oluştu'));
      }
    });

    toast.promise(promise, {
      loading: 'Dosya okunuyor...',
      success: 'Dosya aktarıldı, şimdi düzenleyip geliştirebilirsin.',
      error: (err: any) => err.message || 'Dosya okunurken bir hata oluştu.',
    });

    try {
      await promise;
    } catch (err) {
      console.error(err);
    } finally {
      setIsProcessing(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleImageImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setActivePanel(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        setFloatingImages((prev) => [
          ...prev,
          {
            id: Date.now().toString(),
            url: dataUrl,
            x: 40 + ((prev.length * 20) % 160),
            y: 40 + ((prev.length * 20) % 160),
            width: 240,
            height: 240,
          },
        ]);
        toast.success('Resim eklendi.');
      }
    };
    reader.readAsDataURL(file);
  };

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
    const handleMouseUp = () => {
      setDraggingImage(null);
      setResizingImage(null);
    };
    if (draggingImage || resizingImage) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingImage, resizingImage]);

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
    if (writingMode === 'focus') return 'bg-[#07090b] text-emerald-400 border-emerald-900/40';
    if (writingMode === 'candy') return 'dream-glass text-purple-950 rounded-3xl';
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

  const handleAddSticky = () => {
    const val = stickyInputRef.current?.value;
    if (val) {
      setStickyNote(val);
      setActivePanel(null);
    }
  };

  return (
    <div
      className={cn(
        'max-w-3xl w-full h-full flex flex-col items-center pt-2 pb-8 relative transition-all duration-300',
        writingMode === 'focus' && 'fixed inset-0 z-[100] bg-[#07090b] px-4 md:px-32 lg:px-56 max-w-none pt-12'
      )}
    >
      {writingMode === 'candy' && (
        <div className="fixed inset-0 bg-[#fff6fa] -z-10 pointer-events-none overflow-hidden">
          <div className="absolute -top-20 -left-20 w-96 h-96 bg-pink-200/45 rounded-full blur-[120px]" />
          <div className="absolute -bottom-20 -right-20 w-96 h-96 bg-purple-200/45 rounded-full blur-[120px]" />
        </div>
      )}

      {stickyNote && (
        <motion.div
          drag
          dragConstraints={{ left: -300, right: 300, top: -200, bottom: 300 }}
          className="fixed top-28 right-8 z-50 w-48 min-h-40 bg-amber-100 shadow-xl p-4 cursor-move border border-amber-200 rounded-xl"
        >
          <div className="flex items-center justify-between mb-2">
            <Pin className="w-3.5 h-3.5 text-red-500 fill-red-500 -rotate-45" />
            <button onClick={() => setStickyNote(null)} className="text-amber-900 hover:text-black">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="font-hand-journal text-sm text-amber-950 leading-snug">{stickyNote}</p>
        </motion.div>
      )}

      {/* Header & Controls */}
      <div className="w-full flex flex-wrap items-center justify-between gap-4 mb-5">
        <div className={cn(writingMode === 'focus' && 'opacity-0 pointer-events-none')}>
          <h2 className="font-display font-bold text-2xl text-neutral-900 dark:text-white flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#0071e3]/12 dark:bg-[#0a84ff]/18 flex items-center justify-center shrink-0">
              <Brain className="w-4 h-4 text-[#0071e3] dark:text-[#60a5fa]" strokeWidth={1.65} />
            </span>
            <span>Düşünce Aktarımı</span>
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Serbestçe yaz. Yapay zeka başlıklandırıp otomatik etiketlesin ve Bilişsel Evren’e eklesin.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {writingMode === 'focus' && (
            <button
              onClick={() => setWritingMode('normal')}
              className="px-3 py-1.5 rounded-lg bg-emerald-950/60 text-emerald-400 border border-emerald-800/60 text-xs font-medium"
            >
              Odak Modundan Çık
            </button>
          )}
          <button
            onClick={() => togglePanel('sticky')}
            className="px-3 py-1.5 rounded-xl apple-glass-subtle text-neutral-700 dark:text-neutral-200 hover:bg-white/80 dark:hover:bg-white/10 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <StickyNote className="w-3.5 h-3.5" strokeWidth={1.65} />
            <span>Yapışkan</span>
          </button>

          <div className="relative">
            <button
              onClick={() => togglePanel('import')}
              disabled={isProcessing}
              className="px-3 py-1.5 rounded-xl apple-glass-subtle text-neutral-700 dark:text-neutral-200 hover:bg-white/80 dark:hover:bg-white/10 text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" strokeWidth={1.65} />
              <span>İçe Aktar</span>
            </button>
            <AnimatePresence>
              {activePanel === 'import' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 mt-2 w-48 apple-glass rounded-2xl p-1.5 z-50"
                >
                  <button
                    onClick={() => document.getElementById('file-upload')?.click()}
                    className="w-full text-left px-3 py-2 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 rounded-xl flex items-center gap-2 text-neutral-700 dark:text-neutral-200 cursor-pointer"
                  >
                    <FileUp className="w-3.5 h-3.5 text-emerald-500" strokeWidth={1.65} /> Metin / PDF Aktar
                  </button>
                  <button
                    onClick={() => document.getElementById('image-upload')?.click()}
                    className="w-full text-left px-3 py-2 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 rounded-xl flex items-center gap-2 text-neutral-700 dark:text-neutral-200 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#0071e3] dark:text-[#60a5fa]" strokeWidth={1.65} /> Resim Ekle
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
            <input
              type="file"
              id="file-upload"
              className="hidden"
              accept=".txt,.md,.pdf,.json"
              onChange={handleFileImport}
            />
            <input
              type="file"
              id="image-upload"
              className="hidden"
              accept=".jpg,.jpeg,.png,.gif,.webp"
              onChange={handleImageImport}
            />
          </div>

          <div className="relative">
            <button
              onClick={() => togglePanel('settings')}
              className="px-3 py-1.5 rounded-xl apple-glass-subtle text-neutral-700 dark:text-neutral-200 hover:bg-white/80 dark:hover:bg-white/10 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5" strokeWidth={1.65} />
              <span>Stil</span>
            </button>

            <AnimatePresence>
              {activePanel === 'settings' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 mt-2 w-56 apple-glass rounded-2xl p-3.5 z-50 space-y-3.5"
                >
                  <div>
                    <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5 block">
                      Kağıt Atmosferi
                    </label>
                    <div className="flex gap-2">
                      {(['light', 'sepia', 'pink', 'blue', 'green'] as const).map((c) => (
                        <button
                          key={c}
                          onClick={() => setPaperColor(c)}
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
                        ] as const
                      ).map(([f, label]) => (
                        <button
                          key={f}
                          onClick={() => setFontStyle(f)}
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
                      Yazma Modu
                    </label>
                    <div className="grid grid-cols-3 gap-1 bg-neutral-100 dark:bg-white/5 p-1 rounded-lg">
                      {(['normal', 'focus', 'candy'] as const).map((m) => (
                        <button
                          key={m}
                          onClick={() => setWritingMode(m)}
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

      {/* Sticky Input Overlay */}
      <AnimatePresence>
        {activePanel === 'sticky' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/30 backdrop-blur-xs z-50 flex items-center justify-center p-4"
            onClick={() => setActivePanel(null)}
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              className="bg-amber-100 p-6 rounded-2xl shadow-xl w-full max-w-sm border border-amber-200"
              onClick={(e) => e.stopPropagation()}
            >
              <h4 className="font-semibold text-amber-900 mb-3 flex items-center gap-2 text-sm">
                <StickyNote className="w-4 h-4" /> Hızlı Referans
              </h4>
              <textarea
                ref={stickyInputRef}
                autoFocus
                className="w-full h-28 bg-transparent border-none outline-none font-hand-journal text-lg text-amber-950 resize-none placeholder:text-amber-700/40"
                placeholder="Geçici bir not ekle..."
              />
              <div className="flex justify-end gap-2 mt-4">
                <button onClick={() => setActivePanel(null)} className="px-3 py-1.5 text-amber-900 text-xs font-semibold">
                  Kapat
                </button>
                <button onClick={handleAddSticky} className="px-4 py-1.5 bg-amber-400 text-amber-950 rounded-lg text-xs font-semibold">
                  Yapıştır
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Editor Paper */}
      <div className={cn('w-full flex-1 rounded-2xl border relative overflow-hidden flex flex-col shadow-xs', getPaperClass())}>
        <div className={cn('flex-1 relative flex flex-col', writingMode === 'normal' && 'paper-texture')}>
          <textarea
            placeholder={
              writingMode === 'focus'
                ? 'Derin düşüncelere dal...'
                : writingMode === 'candy'
                ? 'Tatlı bir fikir fısılda...'
                : 'Zihninde ne canlanıyor?'
            }
            className={cn(
              'flex-1 w-full bg-transparent border-none outline-none text-xl md:text-2xl leading-[1.7] resize-none z-10 p-6 md:p-10 focus:ring-0',
              writingMode === 'focus'
                ? 'placeholder:text-emerald-800'
                : 'placeholder:text-neutral-300 dark:placeholder:text-neutral-600',
              getFontClass()
            )}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            disabled={isProcessing}
          />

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
              <img src={img.url} alt="Eklenen görsel" className="w-full h-full object-cover pointer-events-none" draggable={false} />
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setFloatingImages((prev) => prev.filter((i) => i.id !== img.id));
                }}
                className="absolute top-2 right-2 bg-black/65 hover:bg-red-600 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity z-30"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>

        <div className="px-6 py-4 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-4 bg-black/[0.02] dark:bg-black/20">
          <span className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
            {content.trim() ? `${content.trim().split(/\s+/).length} kelime` : 'Yazmaya başla'}
          </span>
          <button
            onClick={handleCapture}
            disabled={!content.trim() || isProcessing}
            className="apple-btn-primary px-5 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-2 disabled:opacity-40 cursor-pointer"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Yapılandırılıyor...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" strokeWidth={1.65} />
                <span>Düşünceyi Geliştir</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
