import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, signIn, logOut, db, OperationType, handleFirestoreError } from './lib/firebase';
import { deleteDoc, doc, collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { Thought, Notebook } from './types';
import Sidebar from './components/Sidebar';
import ThoughtView from './components/ThoughtView';
import AssistantPanel from './components/AssistantPanel';
import HomeFeed from './components/HomeFeed';
import CreateThought from './components/CreateThought';
import GraphView from './components/GraphView';
import AuthWall from './components/AuthWall';
import NotebookDashboard from './components/NotebookDashboard';
import NotebookView from './components/NotebookView';
import { Moon, Sun, Sparkles, Plus, PanelRightClose } from 'lucide-react';
import { Toaster } from 'react-hot-toast';
import { cn } from './lib/utils';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [thoughts, setThoughts] = useState<Thought[]>([]);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [selectedThoughtId, setSelectedThoughtId] = useState<string | null>(null);
  const [selectedNotebookId, setSelectedNotebookId] = useState<string | null>(null);
  const [currentView, setCurrentView] = useState<'home' | 'create' | 'thought' | 'graph' | 'notebooks' | 'notebook'>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [darkMode, setDarkMode] = useState(false);

  // Mutual exclusion: left Sidebar & right Assistant Panel never open simultaneously
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);

  const handleToggleAssistant = () => {
    setIsAssistantOpen((prev) => {
      const next = !prev;
      if (next) setIsSidebarOpen(false);
      else setIsSidebarOpen(true);
      return next;
    });
  };

  const handleToggleSidebar = () => {
    setIsSidebarOpen((prev) => {
      const next = !prev;
      if (next) setIsAssistantOpen(false);
      return next;
    });
  };

  useEffect(() => {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setDarkMode(true);
    }
  }, []);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) {
      setThoughts([]);
      setNotebooks([]);
      return;
    }

    const path = 'thoughts';
    try {
      const q = query(
        collection(db, path),
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc')
      );

      const thoughtsUnsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const docs = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Thought));
          setThoughts(docs);
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, path);
        }
      );

      const notebooksPath = 'notebooks';
      const nq = query(
        collection(db, notebooksPath),
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc')
      );

      const notebooksUnsubscribe = onSnapshot(
        nq,
        (snapshot) => {
          const docs = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Notebook));
          setNotebooks(docs);
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, notebooksPath);
        }
      );

      return () => {
        thoughtsUnsubscribe();
        notebooksUnsubscribe();
      };
    } catch (error) {
      console.error(error);
    }
  }, [user]);

  const deleteThought = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'thoughts', id));
      setSelectedThoughtId(null);
      setCurrentView('home');
    } catch (error) {
      console.error('Error deleting thought:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center apple-canvas text-neutral-700 dark:text-neutral-200 font-display text-base font-medium">
        Zihne Giriliyor...
      </div>
    );
  }
  if (!user) return <AuthWall login={signIn} />;

  const selectedThought = thoughts.find((t) => t.id === selectedThoughtId);
  const selectedNotebook = notebooks.find((n) => n.id === selectedNotebookId);

  const navigateTo = (view: 'home' | 'create' | 'thought' | 'graph' | 'notebooks' | 'notebook', id?: string) => {
    setCurrentView(view);
    if (view === 'thought' && id) {
      setSelectedThoughtId(id);
      setIsAssistantOpen(true);
      setIsSidebarOpen(false);
    } else if (view === 'notebook' && id) {
      setSelectedNotebookId(id);
      setIsAssistantOpen(false);
    } else if (view !== 'thought' && view !== 'notebook') {
      setSelectedThoughtId(null);
      setSelectedNotebookId(null);
      setIsAssistantOpen(false);
    }
  };

  return (
    <div className="flex h-screen w-full apple-canvas text-neutral-900 dark:text-neutral-100 overflow-hidden font-sans p-2 md:p-3 gap-2 md:gap-3 transition-colors duration-150">
      <Toaster
        position="bottom-right"
        toastOptions={{
          className: '!rounded-xl !text-xs !font-medium !shadow-lg !backdrop-blur-xl',
        }}
      />

      {/* Left Floating Glass Library Sidebar */}
      <Sidebar
        thoughts={thoughts}
        selectedId={currentView === 'notebooks' ? 'notebooks' : selectedThoughtId}
        currentView={currentView}
        onSelect={(id) => {
          if (id === 'notebooks') navigateTo('notebooks');
          else navigateTo('thought', id);
        }}
        onNavigateGraph={() => navigateTo('graph')}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNew={() => navigateTo('create')}
        user={user}
        onSignOut={logOut}
        onHome={() => navigateTo('home')}
        isOpen={isSidebarOpen}
        onToggle={handleToggleSidebar}
      />

      {/* Main Content Shell */}
      <main className="flex-1 flex flex-col relative overflow-hidden min-w-0 gap-2 md:gap-3">
        {/* Top Bar Contract: Brand — Nav Links — Primary Action */}
        <header className="h-13 apple-glass rounded-2xl flex items-center justify-between gap-8 px-5 shrink-0 transition-colors">
          <button
            onClick={() => navigateTo('home')}
            className="text-sm font-bold tracking-tight text-neutral-900 dark:text-white whitespace-nowrap shrink-0 hover:opacity-75 transition-opacity cursor-pointer"
          >
            İkinci Beyin AI
          </button>

          <nav className="hidden sm:flex items-center gap-6 text-xs font-medium text-neutral-500 dark:text-neutral-400">
            <button
              onClick={() => navigateTo('home')}
              className={cn(
                'py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer',
                currentView === 'home'
                  ? 'text-neutral-900 dark:text-white border-[#0071e3] dark:border-[#0a84ff]'
                  : 'border-transparent hover:text-neutral-900 dark:hover:text-white'
              )}
            >
              Ana Akış
            </button>
            <button
              onClick={() => navigateTo('notebooks')}
              className={cn(
                'py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer',
                currentView === 'notebooks' || currentView === 'notebook'
                  ? 'text-neutral-900 dark:text-white border-[#0071e3] dark:border-[#0a84ff]'
                  : 'border-transparent hover:text-neutral-900 dark:hover:text-white'
              )}
            >
              Defterlerim
            </button>
            <button
              onClick={() => navigateTo('graph')}
              className={cn(
                'py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer',
                currentView === 'graph'
                  ? 'text-neutral-900 dark:text-white border-[#0071e3] dark:border-[#0a84ff]'
                  : 'border-transparent hover:text-neutral-900 dark:hover:text-white'
              )}
            >
              Bilişsel Evren
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 text-neutral-600 dark:text-neutral-300 transition-colors shrink-0 cursor-pointer"
              title={darkMode ? 'Açık Tema' : 'Koyu Tema'}
            >
              {darkMode ? <Sun className="w-4 h-4" strokeWidth={1.65} /> : <Moon className="w-4 h-4" strokeWidth={1.65} />}
            </button>

            {currentView === 'thought' && selectedThought ? (
              <button
                onClick={handleToggleAssistant}
                className={cn(
                  'px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer',
                  isAssistantOpen
                    ? 'apple-glass-subtle text-neutral-900 dark:text-white hover:bg-black/8 dark:hover:bg-white/10'
                    : 'apple-btn-primary'
                )}
              >
                {isAssistantOpen ? (
                  <PanelRightClose className="w-3.5 h-3.5" strokeWidth={1.65} />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" strokeWidth={1.65} />
                )}
                <span>{isAssistantOpen ? 'Asistanı Küçült' : 'Asistanı Aç'}</span>
              </button>
            ) : (
              <button
                onClick={() => navigateTo('create')}
                className="apple-btn-primary px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.85} />
                <span>Yeni Düşünce</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <div className="flex-1 overflow-y-auto px-2 sm:px-4 md:px-8 py-4 flex justify-center scrollbar-hide">
          {currentView === 'graph' && (
            <GraphView
              thoughts={thoughts}
              onClose={() => navigateTo('home')}
              onSelect={(id) => navigateTo('thought', id)}
            />
          )}
          {currentView === 'home' && (
            <HomeFeed
              thoughts={thoughts}
              notebooksCount={notebooks.length}
              searchQuery={searchQuery}
              onSelect={(id) => navigateTo('thought', id)}
              onNew={() => navigateTo('create')}
            />
          )}
          {currentView === 'create' && (
            <CreateThought
              userId={user.uid}
              onCreated={(id) => navigateTo('thought', id)}
              allThoughts={thoughts}
            />
          )}
          {currentView === 'thought' && (
            <ThoughtView
              thought={selectedThought}
              userId={user.uid}
              onSelected={(id) => navigateTo('thought', id)}
              onDelete={deleteThought}
              allThoughts={thoughts}
              isAssistantOpen={isAssistantOpen}
              onOpenAssistant={handleToggleAssistant}
            />
          )}
          {currentView === 'notebooks' && (
            <NotebookDashboard
              notebooks={notebooks}
              userId={user.uid}
              userName={user.displayName || 'Yazar'}
              onSelect={(id) => navigateTo('notebook', id)}
            />
          )}
          {currentView === 'notebook' && selectedNotebook && (
            <NotebookView
              notebook={selectedNotebook}
              userId={user.uid}
              onClose={() => navigateTo('notebooks')}
            />
          )}
        </div>
      </main>

      {/* Docked Right Glass AI Assistant Panel */}
      {currentView === 'thought' && selectedThought && isAssistantOpen && (
        <AssistantPanel
          thought={selectedThought}
          allThoughts={thoughts}
          allNotebooks={notebooks}
          onSelectThought={(id) => navigateTo('thought', id)}
          onCollapse={handleToggleAssistant}
        />
      )}
    </div>
  );
}
