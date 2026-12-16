import React, { useState } from 'react';
import { Notebook } from '../types';
import { Plus, Book, X, Image as ImageIcon, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, addDoc, serverTimestamp, deleteDoc, doc, query, getDocs } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';

interface NotebookDashboardProps {
  notebooks: Notebook[];
  userId: string;
  userName: string;
  onSelect: (id: string) => void;
}

export default function NotebookDashboard({
  notebooks,
  userId,
  userName,
  onSelect,
}: NotebookDashboardProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [color, setColor] = useState('#1e293b');
  const [isCreating, setIsCreating] = useState(false);
  const [confirmDeleteNotebook, setConfirmDeleteNotebook] = useState<Notebook | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDeleteNotebook = async () => {
    if (!confirmDeleteNotebook) return;
    const notebookId = confirmDeleteNotebook.id;

    setDeletingId(notebookId);
    try {
      const pagesQ = query(collection(db, `notebooks/${notebookId}/pages`));
      const pagesSnapshot = await getDocs(pagesQ);
      const deletePromises = pagesSnapshot.docs.map((pageDoc) =>
        deleteDoc(doc(db, `notebooks/${notebookId}/pages`, pageDoc.id))
      );
      await Promise.all(deletePromises);

      await deleteDoc(doc(db, 'notebooks', notebookId));
      toast.success('Defter silindi');
      setConfirmDeleteNotebook(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'notebooks');
      toast.error('Silinemedi');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    setIsCreating(true);
    try {
      const docRef = await addDoc(collection(db, 'notebooks'), {
        userId,
        title: newTitle.trim(),
        coverImageUrl: coverUrl.trim(),
        color,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      toast.success('Yeni defter oluşturuldu!');
      setShowCreate(false);
      setNewTitle('');
      setCoverUrl('');
      onSelect(docRef.id);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'notebooks');
      toast.error('Defter oluşturulamadı');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col pt-4 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-500 dark:text-neutral-400 mb-1.5">
            Kişisel Kütüphane · <span className="tabular-nums">{notebooks.length}</span> Defter
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-neutral-900 dark:text-white">
            Defterlerim
          </h1>
          <p className="text-neutral-600 dark:text-neutral-400 text-sm mt-1">
            Uzun düşünceler, günlükler ve kitap projeleri için sakin çalışma alanın.
          </p>
        </div>

        <button
          onClick={() => setShowCreate(true)}
          className="apple-btn-primary px-5 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={1.85} />
          Yeni Defter
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-8">
        {notebooks.map((notebook, i) => (
          <motion.div
            key={notebook.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04 }}
            onClick={() => onSelect(notebook.id)}
            className="group cursor-pointer [perspective:1000px]"
          >
            {/* 3D Book styling */}
            <div className="relative w-full aspect-[1/1.4] transition-transform duration-500 ease-out group-hover:[transform:rotateY(-10deg)_scale(1.04)] [transform-style:preserve-3d]">
              {/* Back cover */}
              <div className="absolute inset-0 bg-neutral-950 rounded-r-xl rounded-l-sm [transform:translateZ(-10px)]" />

              {/* Pages edge */}
              <div className="absolute top-1 bottom-1 right-1 left-2 bg-gradient-to-r from-[#d2c9b4] to-[#f4ecd8] rounded-r-lg border border-[#a89f8d]" />

              {/* Front cover */}
              <div
                className="absolute inset-0 rounded-r-xl rounded-l-[4px] shadow-xl overflow-hidden flex flex-col justify-between [transform:translateZ(1px)] origin-left transition-transform duration-500 border border-white/15"
                style={{
                  backgroundColor: notebook.color || '#1e293b',
                  backgroundImage: notebook.coverImageUrl
                    ? `url(${notebook.coverImageUrl})`
                    : `linear-gradient(135deg, rgba(255,255,255,0.12) 0%, rgba(0,0,0,0.32) 100%), repeating-linear-gradient(45deg, transparent, transparent 2px, rgba(0,0,0,0.03) 2px, rgba(0,0,0,0.03) 4px)`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  boxShadow:
                    'inset 8px 0 16px rgba(0,0,0,0.4), inset -2px 0 4px rgba(255,255,255,0.1), 6px 8px 18px rgba(0,0,0,0.22)',
                }}
              >
                {/* Book spine lighting/crease */}
                <div className="absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-black/60 via-white/10 to-transparent z-10" />
                <div className="absolute left-[10px] top-0 bottom-0 w-[1px] bg-black/30 z-10" />
                <div className="absolute left-[11px] top-0 bottom-0 w-[1px] bg-white/10 z-10" />

                {/* Book elastic band */}
                <div className="absolute right-4 top-0 bottom-0 w-2.5 bg-black/30 shadow-[1px_0_2px_rgba(255,255,255,0.1)_inset,-1px_0_2px_rgba(0,0,0,0.5)_inset] z-20" />

                <div className="absolute top-6 right-8 left-8 z-20 pointer-events-none">
                  <div
                    className="absolute inset-0 border border-white/15 rounded pointer-events-none bottom-auto h-24"
                    style={{ mixBlendMode: 'overlay' }}
                  />
                </div>

                <div className="relative z-20 mt-auto bg-gradient-to-t from-black/90 via-black/65 to-transparent p-5 pt-12 flex justify-between items-end gap-2">
                  <div className="min-w-0">
                    <h3 className="text-white font-display tracking-wide font-bold text-lg leading-snug line-clamp-2 drop-shadow-md">
                      {notebook.title}
                    </h3>
                    <div className="flex items-center gap-2 mt-2.5">
                      <div className="w-4 h-[1px] bg-white/40 shrink-0" />
                      <p className="text-white/70 text-[10px] uppercase tracking-[0.18em] font-sans font-medium truncate">
                        {userName}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmDeleteNotebook(notebook);
                    }}
                    disabled={deletingId === notebook.id}
                    className="opacity-0 group-hover:opacity-100 transition-opacity p-2 bg-red-500/25 hover:bg-red-500/45 text-red-100 rounded-full shrink-0"
                    title="Defteri Sil"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        ))}

        {notebooks.length === 0 && !showCreate && (
          <div className="col-span-full py-20 px-6 flex flex-col items-center text-center rounded-3xl apple-glass-card">
            <Book className="w-14 h-14 text-neutral-400 dark:text-neutral-500 mb-4" strokeWidth={1.5} />
            <p className="text-lg font-display font-semibold text-neutral-900 dark:text-white">
              Henüz hiçbir defterin yok
            </p>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1 mb-5 max-w-sm">
              Günlük tutmak, notlarını toplamak veya kitap yazmak için ilk defterini oluştur.
            </p>
            <button
              onClick={() => setShowCreate(true)}
              className="apple-btn-primary px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={1.85} />
              İlk Defteri Oluştur
            </button>
          </div>
        )}
      </div>

      {/* Create Notebook Modal */}
      <AnimatePresence>
        {showCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              className="apple-glass rounded-3xl p-6 md:p-8 w-full max-w-md relative"
            >
              <button
                onClick={() => setShowCreate(false)}
                className="absolute top-5 right-5 p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <h2 className="text-2xl font-display font-bold mb-6 text-neutral-900 dark:text-white">
                Yeni Defter
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
                    Defter Adı
                  </label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && newTitle.trim() && handleCreate()}
                    className="w-full apple-glass-subtle text-neutral-900 dark:text-white rounded-xl p-3 outline-none focus:border-[#0071e3] dark:focus:border-[#0a84ff] transition-all font-medium"
                    placeholder="Örn: 2026 Günlüğü"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
                    Kapak Fotoğrafı (Opsiyonel)
                  </label>
                  <div className="flex gap-3 items-center">
                    <div className="flex-1">
                      <input
                        type="file"
                        id="cover-upload"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              const img = new Image();
                              img.onload = () => {
                                const canvas = document.createElement('canvas');
                                const MAX_WIDTH = 800;
                                const MAX_HEIGHT = 800;
                                let width = img.width;
                                let height = img.height;

                                if (width > height) {
                                  if (width > MAX_WIDTH) {
                                    height *= MAX_WIDTH / width;
                                    width = MAX_WIDTH;
                                  }
                                } else {
                                  if (height > MAX_HEIGHT) {
                                    width *= MAX_HEIGHT / height;
                                    height = MAX_HEIGHT;
                                  }
                                }
                                canvas.width = width;
                                canvas.height = height;
                                const ctx = canvas.getContext('2d');
                                ctx?.drawImage(img, 0, 0, width, height);
                                const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
                                setCoverUrl(dataUrl);
                              };
                              img.src = reader.result as string;
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="hidden"
                      />
                      <label
                        htmlFor="cover-upload"
                        className="flex items-center justify-center gap-2 w-full apple-glass-subtle hover:border-[#0071e3] dark:hover:border-[#0a84ff] text-neutral-700 dark:text-neutral-200 rounded-xl p-3 cursor-pointer transition-all text-sm font-medium"
                      >
                        <ImageIcon className="w-4 h-4" strokeWidth={1.65} />
                        Bilgisayardan Seç
                      </label>
                    </div>
                    {coverUrl && (
                      <div className="w-12 h-12 rounded-lg bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-white/10 overflow-hidden shrink-0 relative group">
                        <img src={coverUrl} alt="Kapak önizleme" className="w-full h-full object-cover" />
                        <button
                          onClick={() => setCoverUrl('')}
                          className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="w-4 h-4 text-white" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
                    Kapak Rengi
                  </label>
                  <div className="flex gap-2.5">
                    {['#1e293b', '#451a03', '#14532d', '#7f1d1d', '#581c87', '#171717'].map((c) => (
                      <button
                        key={c}
                        onClick={() => setColor(c)}
                        className={cn(
                          'w-8 h-8 rounded-full border-2 transition-transform hover:scale-110 shadow-inner cursor-pointer',
                          color === c
                            ? 'border-[#0071e3] dark:border-white scale-110 ring-2 ring-[#0071e3]/30'
                            : 'border-transparent'
                        )}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex gap-3 mt-8">
                <button
                  onClick={() => setShowCreate(false)}
                  className="flex-1 py-2.5 rounded-xl font-semibold text-sm text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors"
                >
                  İptal
                </button>
                <button
                  onClick={handleCreate}
                  disabled={isCreating || !newTitle.trim()}
                  className="flex-[2] py-2.5 rounded-xl apple-btn-primary font-semibold text-sm disabled:opacity-50 cursor-pointer"
                >
                  {isCreating ? 'Oluşturuluyor...' : 'Oluştur'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Inline/Modal Delete Confirmation (replaces window.confirm) */}
      <AnimatePresence>
        {confirmDeleteNotebook && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              className="apple-glass rounded-3xl p-6 w-full max-w-sm"
            >
              <h3 className="text-lg font-bold text-neutral-900 dark:text-white mb-2">
                Defteri silmek istediğine emin misin?
              </h3>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
                <span className="font-semibold text-neutral-900 dark:text-neutral-200">
                  {confirmDeleteNotebook.title}
                </span>{' '}
                ve içindeki tüm sayfalar kalıcı olarak silinecek.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmDeleteNotebook(null)}
                  disabled={deletingId === confirmDeleteNotebook.id}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-neutral-700 dark:text-neutral-200 apple-glass-subtle hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  onClick={handleDeleteNotebook}
                  disabled={deletingId === confirmDeleteNotebook.id}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  {deletingId === confirmDeleteNotebook.id ? 'Siliniyor...' : 'Evet, Sil'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
