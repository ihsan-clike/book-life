import React, { useState, useEffect, useRef } from 'react';
import { Notebook, NotebookPage } from '../types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, ArrowLeft, Plus, FileMinus, StickyNote, Type, Palette, X } from 'lucide-react';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';

interface NotebookViewProps {
  notebook: Notebook;
  userId: string;
  onClose: () => void;
}

type PageImage = NonNullable<NotebookPage['images']>[number];

export default function NotebookView({ notebook, userId, onClose }: NotebookViewProps) {
  const [pages, setPages] = useState<NotebookPage[]>([]);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [content, setContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [showPageDeleteConfirm, setShowPageDeleteConfirm] = useState(false);
  const [savedTextVisible, setSavedTextVisible] = useState(false);

  const [activePanel, setActivePanel] = useState<string | null>(null);
  const togglePanel = (panel: string) => {
    setActivePanel((prev) => (prev === panel ? null : panel));
  };

  const [showStickyNote, setShowStickyNote] = useState(false);
  const [stickyNoteContent, setStickyNoteContent] = useState('');

  const [draggingImage, setDraggingImage] = useState<string | null>(null);
  const [resizingImage, setResizingImage] = useState<string | null>(null);
  const dragStart = useRef({ x: 0, y: 0, startX: 0, startY: 0, startW: 0, startH: 0 });

  const [paperColor, setPaperColor] = useState('light');
  const [fontStyle, setFontStyle] = useState('serif-vintage');

  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pagesRef = useRef<NotebookPage[]>([]);
  const currentPageIndexRef = useRef(0);

  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  useEffect(() => {
    currentPageIndexRef.current = currentPageIndex;
  }, [currentPageIndex]);

  useEffect(() => {
    const path = `notebooks/${notebook.id}/pages`;
    try {
      const q = query(collection(db, path), where('userId', '==', userId));
      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          let docs = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as NotebookPage));
          docs = docs.sort((a, b) => a.pageNumber - b.pageNumber);

          setPages((currentPages) => {
            const newPages = docs.map((d) => ({
              ...d,
              images: d.images || [],
            }));

            if (newPages.length > 0 && currentPages.length === 0) {
              setTimeout(() => {
                setContent(newPages[0].content || '');
                setCurrentPageIndex(0);
              }, 0);
            }
            return newPages;
          });

          if (docs.length === 0) {
            createNewPage(1);
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, path);
        }
      );
      return () => unsubscribe();
    } catch (err) {
      console.error(err);
    }
  }, [notebook.id, userId]);

  useEffect(() => {
    if (pages[currentPageIndex]) {
      setContent(pages[currentPageIndex].content || '');
    }
  }, [currentPageIndex, pages.length]);

  const persistPageImages = async (pageId: string, nextImages: PageImage[]) => {
    try {
      setIsSaving(true);
      await updateDoc(doc(db, `notebooks/${notebook.id}/pages`, pageId), {
        images: nextImages,
        updatedAt: serverTimestamp(),
      });
      setIsSaving(false);
      setSavedTextVisible(true);
      setTimeout(() => setSavedTextVisible(false), 1200);
    } catch (err) {
      console.error('Image save error:', err);
      setIsSaving(false);
      toast.error('Görsel kaydedilemedi');
    }
  };

  // Image Drag & Resize Handlers with Firestore persistence on mouseup
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const idx = currentPageIndexRef.current;
      const activePage = pagesRef.current[idx];
      if (!activePage) return;

      if (draggingImage) {
        const dx = e.clientX - dragStart.current.x;
        const dy = e.clientY - dragStart.current.y;
        const newImages = (activePage.images || []).map((img) =>
          img.id === draggingImage
            ? { ...img, x: dragStart.current.startX + dx, y: dragStart.current.startY + dy }
            : img
        );
        setPages((prev) => prev.map((p, i) => (i === idx ? { ...p, images: newImages } : p)));
      } else if (resizingImage) {
        const dx = e.clientX - dragStart.current.x;
        const dy = e.clientY - dragStart.current.y;
        const newImages = (activePage.images || []).map((img) =>
          img.id === resizingImage
            ? {
                ...img,
                width: Math.max(100, dragStart.current.startW + dx),
                height: Math.max(100, dragStart.current.startH + dy),
              }
            : img
        );
        setPages((prev) => prev.map((p, i) => (i === idx ? { ...p, images: newImages } : p)));
      }
    };

    const handleMouseUp = () => {
      const idx = currentPageIndexRef.current;
      const activePage = pagesRef.current[idx];
      if (activePage && (draggingImage || resizingImage)) {
        persistPageImages(activePage.id, activePage.images || []);
      }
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
  }, [draggingImage, resizingImage, notebook.id]);

  const handleImageImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const activePage = pages[currentPageIndex];
    if (!file || !activePage) return;
    setActivePanel(null);
    e.target.value = '';

    const reader = new FileReader();
    reader.onload = (event) => {
      const src = event.target?.result as string;
      if (!src) return;
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const MAX_DIM = 800;
        let width = img.width;
        let height = img.height;
        if (width > height && width > MAX_DIM) {
          height *= MAX_DIM / width;
          width = MAX_DIM;
        } else if (height > MAX_DIM) {
          width *= MAX_DIM / height;
          height = MAX_DIM;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.78);

        const existingCount = activePage.images?.length || 0;
        const newImages: PageImage[] = [
          ...(activePage.images || []),
          {
            id: Date.now().toString(),
            url: compressedUrl,
            x: 50 + (existingCount * 20) % 200,
            y: 50 + (existingCount * 20) % 200,
            width: 240,
            height: Math.max(140, Math.round((240 * height) / Math.max(1, width))),
          },
        ];
        setPages((prev) => prev.map((p, i) => (i === currentPageIndex ? { ...p, images: newImages } : p)));
        await persistPageImages(activePage.id, newImages);
        toast.success('Resim eklendi!');
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  const deleteImage = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const activePage = pages[currentPageIndex];
    if (!activePage) return;
    const newImages = (activePage.images || []).filter((img) => img.id !== id);
    setPages((prev) => prev.map((p, i) => (i === currentPageIndex ? { ...p, images: newImages } : p)));
    await persistPageImages(activePage.id, newImages);
  };

  useEffect(() => {
    setStickyNoteContent(notebook.stickyNote || '');
    if (notebook.stickyNote) setShowStickyNote(true);
  }, [notebook]);

  const createNewPage = async (pageNumber: number) => {
    try {
      await addDoc(collection(db, `notebooks/${notebook.id}/pages`), {
        notebookId: notebook.id,
        userId,
        pageNumber,
        content: '',
        images: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      toast.error('Sayfa açılamadı');
    }
  };

  const handleContentChange = (val: string, isSticky: boolean = false) => {
    if (isSticky) {
      setStickyNoteContent(val);
    } else {
      setContent(val);
    }

    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    setSavedTextVisible(false);
    setIsSaving(true);

    saveTimeoutRef.current = setTimeout(async () => {
      if (!pages[currentPageIndex]) return;
      try {
        if (isSticky) {
          await updateDoc(doc(db, 'notebooks', notebook.id), { stickyNote: val });
        } else {
          await updateDoc(doc(db, `notebooks/${notebook.id}/pages`, pages[currentPageIndex].id), {
            content: val,
            updatedAt: serverTimestamp(),
          });
        }

        setIsSaving(false);
        setSavedTextVisible(true);
        setTimeout(() => setSavedTextVisible(false), 1200);
      } catch {
        console.error('Save error');
        setIsSaving(false);
      }
    }, 1000);
  };

  const [direction, setDirection] = useState(1);

  const turnNext = () => {
    if (currentPageIndex < pages.length - 1) {
      setDirection(1);
      setCurrentPageIndex((prev) => prev + 1);
    }
  };

  const turnPrev = () => {
    if (currentPageIndex > 0) {
      setDirection(-1);
      setCurrentPageIndex((prev) => prev - 1);
    }
  };

  const handleDeletePage = async () => {
    if (pages.length <= 1) {
      toast.error('Defterin en az bir sayfası olmalı.');
      setShowPageDeleteConfirm(false);
      return;
    }

    try {
      await deleteDoc(doc(db, `notebooks/${notebook.id}/pages`, pages[currentPageIndex].id));
      toast.success('Sayfa silindi');
      setShowPageDeleteConfirm(false);
      if (currentPageIndex >= pages.length - 1) {
        setCurrentPageIndex(Math.max(0, pages.length - 2));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'notebook_pages');
      toast.error('Sayfa silinemedi');
    }
  };

  const paperHex =
    paperColor === 'light'
      ? '#faf8f3'
      : paperColor === 'pink'
      ? '#fdf2f8'
      : paperColor === 'blue'
      ? '#eff6ff'
      : paperColor === 'green'
      ? '#f0fdf4'
      : '#fef3c7';

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-4 pt-20 pb-10 transition-colors duration-200 apple-canvas">
      {/* Back Button */}
      <button
        onClick={onClose}
        className="absolute top-5 left-5 flex items-center gap-2 px-3.5 py-2 rounded-xl transition-colors font-semibold text-xs z-[110] apple-glass text-neutral-800 dark:text-neutral-100 hover:bg-white/90 dark:hover:bg-white/14 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" strokeWidth={1.65} />
        Defterlerim
      </button>

      {/* Header Info & Toolbar */}
      <div className="absolute top-5 right-5 flex items-center gap-2.5 z-20">
        <div className="flex items-center gap-1 apple-glass p-1.5 rounded-2xl">
          <button
            onClick={() => setShowStickyNote(!showStickyNote)}
            className={cn(
              'p-2 rounded-xl transition-colors cursor-pointer',
              showStickyNote
                ? 'apple-btn-primary'
                : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10'
            )}
            title="Yapışkan Not Ekle"
          >
            <StickyNote className="w-4 h-4" strokeWidth={1.65} />
          </button>

          {/* Image Import */}
          <div className="relative">
            <button
              onClick={() => togglePanel('import')}
              className={cn(
                'p-2 rounded-xl transition-colors cursor-pointer',
                activePanel === 'import'
                  ? 'apple-btn-primary'
                  : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10'
              )}
              title="Görsel Ekle"
            >
              <Plus className="w-4 h-4" strokeWidth={1.65} />
            </button>
            {activePanel === 'import' && (
              <div className="absolute top-12 right-0 apple-glass rounded-2xl p-1.5 flex flex-col gap-1 z-[120] w-40">
                <button
                  onClick={() => {
                    document.getElementById('image-upload-notebook')?.click();
                    setActivePanel(null);
                  }}
                  className="text-left px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-neutral-800 dark:text-neutral-200 text-xs font-medium cursor-pointer"
                >
                  Resim Ekle
                </button>
              </div>
            )}
            <input
              type="file"
              id="image-upload-notebook"
              className="hidden"
              accept=".jpg,.jpeg,.png,.gif,.webp"
              onChange={handleImageImport}
            />
          </div>

          {/* Paper Color Picker */}
          <div className="relative">
            <button
              onClick={() => togglePanel('palette')}
              className={cn(
                'p-2 rounded-xl transition-colors cursor-pointer',
                activePanel === 'palette'
                  ? 'apple-btn-primary'
                  : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10'
              )}
              title="Kağıt Rengi Seç"
            >
              <Palette className="w-4 h-4" strokeWidth={1.65} />
            </button>
            {activePanel === 'palette' && (
              <div className="absolute top-12 right-0 apple-glass rounded-2xl p-3 flex gap-2 z-[120]">
                {['light', 'pink', 'blue', 'green', 'sepia'].map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      setPaperColor(c);
                      setActivePanel(null);
                    }}
                    className={cn(
                      'w-6 h-6 rounded-full border-2 transition-transform cursor-pointer',
                      paperColor === c
                        ? 'border-[#0071e3] dark:border-white scale-110'
                        : 'border-neutral-300 dark:border-white/20 opacity-85'
                    )}
                    style={{
                      background:
                        c === 'light'
                          ? '#faf8f3'
                          : c === 'pink'
                          ? '#fdf2f8'
                          : c === 'blue'
                          ? '#eff6ff'
                          : c === 'green'
                          ? '#f0fdf4'
                          : '#fef3c7',
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Font Style Toggle */}
          <div className="relative">
            <button
              onClick={() => togglePanel('font')}
              className={cn(
                'p-2 rounded-xl transition-colors cursor-pointer',
                activePanel === 'font'
                  ? 'apple-btn-primary'
                  : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10'
              )}
              title="Yazı Tipi Seç"
            >
              <Type className="w-4 h-4" strokeWidth={1.65} />
            </button>
            {activePanel === 'font' && (
              <div className="absolute top-12 right-0 apple-glass rounded-2xl p-1.5 flex flex-col gap-1 z-[120] w-40">
                <button
                  onClick={() => {
                    setFontStyle('serif-vintage');
                    setActivePanel(null);
                  }}
                  className={cn(
                    'text-left px-3 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 font-serif-vintage text-sm cursor-pointer',
                    fontStyle === 'serif-vintage'
                      ? 'text-[#0071e3] dark:text-[#60a5fa] font-semibold bg-[#0071e3]/10'
                      : 'text-neutral-700 dark:text-neutral-300'
                  )}
                >
                  Antika El
                </button>
                <button
                  onClick={() => {
                    setFontStyle('sans');
                    setActivePanel(null);
                  }}
                  className={cn(
                    'text-left px-3 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 font-sans text-sm cursor-pointer',
                    fontStyle === 'sans'
                      ? 'text-[#0071e3] dark:text-[#60a5fa] font-semibold bg-[#0071e3]/10'
                      : 'text-neutral-700 dark:text-neutral-300'
                  )}
                >
                  Modern
                </button>
                <button
                  onClick={() => {
                    setFontStyle('mono');
                    setActivePanel(null);
                  }}
                  className={cn(
                    'text-left px-3 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 font-mono text-sm cursor-pointer',
                    fontStyle === 'mono'
                      ? 'text-[#0071e3] dark:text-[#60a5fa] font-semibold bg-[#0071e3]/10'
                      : 'text-neutral-700 dark:text-neutral-300'
                  )}
                >
                  Daktilo
                </button>
              </div>
            )}
          </div>
        </div>

        <span className="font-semibold text-neutral-700 dark:text-neutral-200 text-xs tracking-wide hidden md:inline-block max-w-[180px] truncate px-3 py-2 rounded-xl apple-glass">
          {notebook.title}
        </span>

        {isSaving && (
          <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
            Kaydediliyor...
          </span>
        )}
        {savedTextVisible && !isSaving && (
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            Kaydedildi
          </span>
        )}

        {/* Page Delete Button */}
        <div className="relative">
          <button
            onClick={() =>
              pages.length > 1 ? setShowPageDeleteConfirm(true) : toast.error('Son sayfa silinemez')
            }
            className={cn(
              'w-9 h-9 flex items-center justify-center rounded-xl transition-colors apple-glass',
              pages.length > 1
                ? 'text-neutral-600 dark:text-neutral-300 hover:text-red-600 dark:hover:text-red-400 cursor-pointer'
                : 'opacity-40 cursor-not-allowed'
            )}
            title={pages.length > 1 ? 'Sayfayı Sil' : 'Son sayfa silinemez'}
          >
            <FileMinus className="w-4 h-4" strokeWidth={1.65} />
          </button>

          {showPageDeleteConfirm && (
            <div className="absolute top-12 right-0 apple-glass p-4 rounded-2xl text-sm z-[150] w-56">
              <p className="font-semibold mb-3 text-neutral-900 dark:text-white text-xs">
                Bu sayfayı silmek istiyor musun?
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowPageDeleteConfirm(false)}
                  className="flex-1 py-1.5 apple-glass-subtle rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-neutral-700 dark:text-neutral-200 text-xs font-medium cursor-pointer"
                >
                  İptal
                </button>
                <button
                  onClick={handleDeletePage}
                  className="flex-1 py-1.5 bg-red-600 text-white rounded-xl hover:bg-red-700 text-xs font-semibold cursor-pointer"
                >
                  Sil
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Book Container */}
      <div className="relative shadow-[0_25px_60px_rgba(0,0,0,0.28)] dark:shadow-[0_30px_60px_rgba(0,0,0,0.65)] transition-all duration-500 w-full max-w-[680px] aspect-[1/1.3] min-h-[540px] max-h-[82vh]">
        {/* Navigation Buttons */}
        <button
          onClick={turnPrev}
          disabled={currentPageIndex === 0}
          className="absolute top-1/2 -translate-y-1/2 left-2 lg:-left-16 w-10 h-10 lg:w-11 lg:h-11 flex items-center justify-center rounded-full apple-glass hover:scale-105 active:scale-95 disabled:opacity-0 lg:disabled:opacity-30 disabled:pointer-events-none transition-all z-50 text-neutral-700 dark:text-neutral-200 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" strokeWidth={1.65} />
        </button>

        <button
          onClick={turnNext}
          disabled={currentPageIndex >= pages.length - 1}
          className="absolute top-1/2 -translate-y-1/2 right-2 lg:-right-16 w-10 h-10 lg:w-11 lg:h-11 flex items-center justify-center rounded-full apple-glass hover:scale-105 active:scale-95 disabled:opacity-0 lg:disabled:opacity-30 disabled:pointer-events-none transition-all z-50 text-neutral-700 dark:text-neutral-200 cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" strokeWidth={1.65} />
        </button>

        {/* The Book */}
        <div className="w-full h-full relative flex perspective-[1200px]">
          {/* Left Cover edge */}
          <div
            className="absolute top-[-4px] bottom-[-4px] left-[-8px] w-12 rounded-l-md z-0 book-cover-edge"
            style={{ backgroundColor: notebook.color || '#1e293b' }}
          >
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(45deg, transparent, transparent 2px, rgba(0,0,0,0.5) 2px, rgba(0,0,0,0.5) 4px)',
              }}
            />
          </div>

          {/* Main Paper Area */}
          <div
            className="flex-1 h-full relative flex flex-col notebook-inner z-10 rounded-r-md border-l border-black/10 transition-colors duration-500"
            style={{ backgroundColor: paperHex }}
          >
            {/* Folded Corner Effect */}
            <div
              className="absolute top-0 right-0 w-12 h-12 z-30 pointer-events-none"
              style={{
                background:
                  'linear-gradient(225deg, transparent 50%, rgba(0,0,0,0.05) 50%, rgba(0,0,0,0.15) 100%)',
                boxShadow: '-2px 2px 3px rgba(0,0,0,0.05)',
              }}
            />

            {/* Crease shadow */}
            <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-black/20 via-black/5 to-transparent z-10 pointer-events-none mix-blend-multiply opacity-50" />

            {/* Stitches */}
            <div className="absolute left-[3px] top-4 bottom-4 w-1 flex flex-col justify-around opacity-40 z-10 pointer-events-none">
              {Array.from({ length: 20 }).map((_, i) => (
                <div key={i} className="w-full h-2 border-b-2 border-y-black/60 rounded" />
              ))}
            </div>

            {/* Page Content area */}
            <div className="flex-1 relative flex flex-col z-10 overflow-hidden">
              <AnimatePresence mode="popLayout" custom={direction}>
                <motion.div
                  key={currentPageIndex}
                  custom={direction}
                  variants={{
                    initial: (d: number) => ({
                      opacity: 0,
                      rotateY: d > 0 ? 180 : -180,
                      scaleX: 0.85,
                      transformOrigin: 'left center',
                    }),
                    animate: (d: number) => ({
                      opacity: [0, 0.5, 1],
                      rotateY: [d > 0 ? 180 : -180, d > 0 ? 90 : -90, 0],
                      scaleX: [0.85, 0.9, 1],
                      boxShadow: '0 0 0 rgba(0,0,0,0)',
                      filter: 'sepia(0)',
                    }),
                    exit: (d: number) => ({
                      opacity: [1, 0.5, 0],
                      rotateY: [0, d > 0 ? -90 : 90, d > 0 ? -180 : 180],
                      scaleX: [1, 0.9, 0.85],
                      boxShadow:
                        d > 0 ? '20px 0 50px rgba(0,0,0,0.3)' : '-20px 0 50px rgba(0,0,0,0.3)',
                      filter: 'sepia(0.3)',
                    }),
                  }}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  transition={{ duration: 0.55, ease: [0.645, 0.045, 0.355, 1.0] }}
                  className="absolute inset-0 flex flex-col pt-10 px-12 md:px-16 pb-14 z-10 origin-left"
                  style={{ backgroundColor: paperHex, backfaceVisibility: 'hidden' }}
                >
                  {/* Fountain pen watermark */}
                  <div className="absolute top-4 right-12 opacity-10 pointer-events-none text-neutral-800">
                    <svg
                      width="36"
                      height="36"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 19l7-7 3 3-7 7-3-3z" />
                      <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
                      <path d="M2 2l7.586 7.586" />
                      <circle cx="11" cy="11" r="2" />
                    </svg>
                  </div>

                  {/* Page Date Header */}
                  {pages[currentPageIndex] && (
                    <div className="mb-6 text-[#8b8373] italic text-sm md:text-base px-2 font-serif-vintage relative z-10">
                      {new Date(
                        (pages[currentPageIndex].createdAt as any)?.toMillis?.() || Date.now()
                      ).toLocaleDateString('tr-TR', {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </div>
                  )}

                  {/* Floating Images */}
                  {(pages[currentPageIndex]?.images || []).map((img) => (
                    <div
                      key={img.id}
                      className="absolute z-[80] group shadow-xl rounded-xl overflow-hidden border border-black/10 bg-white"
                      style={{
                        left: img.x,
                        top: img.y,
                        width: img.width,
                        height: img.height,
                      }}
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
                        alt="Sayfa görseli"
                        className="w-full h-full object-cover pointer-events-none"
                        draggable={false}
                      />

                      <button
                        onClick={(e) => deleteImage(img.id, e)}
                        className="absolute top-2 right-2 bg-black/65 hover:bg-red-600 text-white rounded-full p-1.5 opacity-0 group-hover:opacity-100 transition-opacity z-[81]"
                      >
                        <X className="w-3 h-3" />
                      </button>

                      <div
                        className="absolute bottom-0 right-0 w-6 h-6 cursor-nwse-resize z-[81]"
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
                      >
                        <svg
                          className="absolute bottom-1 right-1 text-gray-800/40 w-3 h-3 group-hover:text-gray-800/80"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="21 8 21 3 16 3" />
                          <polyline points="3 16 3 21 8 21" />
                        </svg>
                      </div>
                    </div>
                  ))}

                  <textarea
                    value={content}
                    onChange={(e) => handleContentChange(e.target.value)}
                    placeholder="Bu sayfaya ne yazmak istersin?"
                    className={cn(
                      'w-full h-full bg-transparent border-none outline-none resize-none z-10 px-2 focus:ring-0 scrollbar-hide placeholder:text-black/25 text-lg md:text-xl text-[#24221f]',
                      fontStyle === 'serif-vintage'
                        ? 'font-serif-vintage'
                        : fontStyle === 'sans'
                        ? 'font-sans'
                        : 'font-mono'
                    )}
                    style={{
                      lineHeight: '30px',
                      backgroundAttachment: 'local',
                      backgroundImage: 'linear-gradient(transparent, transparent 29px, rgba(0,0,0,0.06) 29px)',
                      backgroundSize: '100% 30px',
                    }}
                  />

                  {/* Red left margin line */}
                  <div className="absolute left-8 md:left-12 top-0 bottom-0 w-[1px] bg-red-400/40 pointer-events-none z-0" />
                </motion.div>
              </AnimatePresence>

              {/* Global Sticky Note */}
              {showStickyNote && (
                <motion.div
                  initial={{ opacity: 0, y: -20, rotate: -2 }}
                  animate={{ opacity: 1, y: 0, rotate: 2 }}
                  drag
                  dragMomentum={false}
                  className="absolute top-4 right-12 md:right-16 w-36 h-36 md:w-48 md:h-48 bg-[#fef08a] shadow-[2px_10px_20px_rgba(0,0,0,0.18)] p-4 z-[100] group hover:shadow-[4px_15px_30px_rgba(0,0,0,0.24)] transition-shadow cursor-grab active:cursor-grabbing"
                >
                  <div className="absolute top-[-10px] left-1/2 -translate-x-1/2 w-12 h-5 bg-white/40 backdrop-blur-sm -rotate-3 shadow-sm border border-white/50" />

                  <button
                    onClick={() => {
                      setShowStickyNote(false);
                      if (!stickyNoteContent) handleContentChange('', true);
                    }}
                    className="absolute -top-2 -right-2 w-6 h-6 bg-white rounded-full shadow border flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-black hover:bg-gray-100 z-50 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>

                  <textarea
                    value={stickyNoteContent}
                    onChange={(e) => handleContentChange(e.target.value, true)}
                    onPointerDown={(e) => e.stopPropagation()}
                    placeholder="Yapışkan not..."
                    className="w-full h-full bg-transparent border-none outline-none resize-none font-sans text-sm md:text-base text-[#5f5123] placeholder:text-[#5f5123]/40 leading-tight p-1 cursor-text"
                  />
                </motion.div>
              )}
            </div>
          </div>

          {/* Right edge pages effect & Back Cover */}
          <div className="relative w-6 h-full right-[2px] z-0 flex flex-col justify-center perspective-[1000px]">
            <div
              className="absolute inset-y-[2px] left-0 right-0 bg-[#fdfbf7] rounded-r-md shadow-[-4px_0_10px_rgba(0,0,0,0.05)_inset]"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(90deg, transparent, transparent 1px, rgba(0,0,0,0.08) 1px, rgba(0,0,0,0.08) 2px)',
              }}
            />

            <div
              className="absolute top-[-4px] bottom-[-4px] right-[-4px] w-6 rounded-r-md z-[-1] book-cover-edge drop-shadow-[5px_5px_10px_rgba(0,0,0,0.45)]"
              style={{ backgroundColor: notebook.color || '#1e293b' }}
            >
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(45deg, transparent, transparent 2px, rgba(0,0,0,0.5) 2px, rgba(0,0,0,0.5) 4px)',
                }}
              />
            </div>

            {/* Page Tabs */}
            <div className="absolute top-16 bottom-16 right-[-24px] w-[24px] z-10 flex flex-col gap-1 items-end pl-2 overflow-y-auto scrollbar-hide py-4">
              <div className="flex flex-col gap-1 w-full items-end min-h-max">
                {pages.map((p, idx) => (
                  <button
                    key={p.id}
                    onClick={() => setCurrentPageIndex(idx)}
                    className={cn(
                      'h-8 rounded-r-md shadow-md border-y border-r transition-all duration-200 font-bold text-[10px] flex items-center justify-center shrink-0 tabular-nums cursor-pointer',
                      idx === currentPageIndex
                        ? 'bg-[#0071e3] border-[#005bb5] text-white w-[24px]'
                        : 'bg-neutral-800 border-neutral-900 text-white/70 w-[16px] hover:w-[20px]'
                    )}
                  >
                    {idx + 1}
                  </button>
                ))}

                <button
                  onClick={() => createNewPage(pages.length + 1)}
                  className="w-[18px] h-8 rounded-r-md bg-neutral-700 hover:bg-[#0071e3] border-y border-r border-neutral-900 text-white transition-all flex items-center justify-center mt-2 group shrink-0 cursor-pointer"
                  title="Yeni Sayfa Oluştur"
                >
                  <Plus className="w-3 h-3 group-hover:scale-125 transition-transform" strokeWidth={1.85} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
