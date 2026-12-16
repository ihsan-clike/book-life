import React, { useState, useEffect, useRef } from 'react';
import { Thought, Notebook } from '../types';
import {
  Sparkles, Link2, ShieldAlert, PanelRightClose, ArrowUp, ArrowUpRight,
  Loader2, RotateCcw
} from 'lucide-react';
import { cn, getConceptColor, normalizeConceptLabel } from '../lib/utils';
import ReactMarkdown from 'react-markdown';
import { toast } from 'react-hot-toast';

interface AssistantPanelProps {
  thought: Thought;
  allThoughts: Thought[];
  allNotebooks: Notebook[];
  onSelectThought: (id: string) => void;
  onCollapse: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  relatedIds?: string[];
}

export default function AssistantPanel({
  thought,
  allThoughts,
  allNotebooks,
  onSelectThought,
  onCollapse,
}: AssistantPanelProps) {
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isAiLoading]);

  const handleDevilsAdvocate = async () => {
    if (!thought || isAiLoading) return;
    setIsAiLoading(true);
    setChatHistory((prev) => [
      ...prev,
      { id: `${Date.now()}-u`, role: 'user', content: 'Bu düşünceme karşı Şeytanın Avukatı ol.' },
    ]);
    try {
      const res = await fetch('/api/ai/devils-advocate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: thought.title, content: thought.content }),
      });
      const data = await res.json();
      setChatHistory((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: data.text || 'Şu an farklı bir açı göremedim dostum.',
        },
      ]);
    } catch {
      toast.error('Şeytanın Avukatı yanıt veremedi.');
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleMemoryLinks = async () => {
    if (!thought || isAiLoading) return;
    setIsAiLoading(true);
    setChatHistory((prev) => [
      ...prev,
      { id: `${Date.now()}-u`, role: 'user', content: 'Geçmiş notlarımla hafıza bağlantısı kur.' },
    ]);
    try {
      const res = await fetch('/api/ai/memory-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          thoughtId: thought.id,
          title: thought.title,
          content: thought.content,
          allThoughts,
        }),
      });
      const data = await res.json();
      setChatHistory((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: data.text || 'Bağlantılar tarandı.',
          relatedIds: data.relevantIds,
        },
      ]);
    } catch {
      toast.error('Hafıza bağlantıları kurulamadı.');
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleSendChat = async (text: string) => {
    if (!text.trim() || !thought || isAiLoading) return;

    const userMessage: ChatMessage = { id: Date.now().toString(), role: 'user', content: text };
    setChatHistory((prev) => [...prev, userMessage]);
    setChatInput('');
    setIsAiLoading(true);

    try {
      const chatRes = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: text,
          history: chatHistory.map((h) => ({ role: h.role, content: h.content })),
          thoughtContext: `${thought.title}: ${thought.content}`,
          allThoughts,
          allNotebooks,
        }),
      });
      const chatData = await chatRes.json();

      setChatHistory((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: chatData.text || 'Düşüncelerini inceledim dostum.',
          relatedIds: chatData.relevantIds,
        },
      ]);
    } catch {
      toast.error('Asistanla bağlantı koptu.');
    } finally {
      setIsAiLoading(false);
    }
  };

  const quickPrompts = [
    'Sinirlendiğim şeyler neler?',
    'Bugün neler öğrendim?',
    'Buna benzer başka ne yazmıştım?',
  ];

  return (
    <aside className="w-80 lg:w-96 h-full apple-glass rounded-2xl flex flex-col shrink-0 z-20 overflow-hidden transition-colors">
      {/* Panel Header */}
      <div className="h-13 px-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-[#0071e3]/12 dark:bg-[#0a84ff]/18 text-[#0071e3] dark:text-[#60a5fa] flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5" strokeWidth={1.65} />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-neutral-900 dark:text-white truncate">
              Zihinsel Asistan
            </h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate tabular-nums">
              {allThoughts.length} not · {allNotebooks.length} defter
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {chatHistory.length > 0 && (
            <button
              onClick={() => setChatHistory([])}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
              title="Sohbeti Temizle"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.65} />
            </button>
          )}
          <button
            onClick={onCollapse}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-[#0071e3] dark:hover:text-[#60a5fa] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            title="Paneli Küçült"
          >
            <PanelRightClose className="w-4 h-4" strokeWidth={1.65} />
          </button>
        </div>
      </div>

      {/* Persistent Action Strip */}
      <div className="px-3.5 py-2.5 border-b border-black/[0.05] dark:border-white/[0.07] bg-black/[0.02] dark:bg-black/15 flex gap-2 shrink-0">
        <button
          onClick={handleMemoryLinks}
          disabled={isAiLoading}
          className="flex-1 apple-glass-subtle hover:bg-[#0071e3]/10 dark:hover:bg-[#0a84ff]/15 text-[#0071e3] dark:text-[#60a5fa] font-semibold text-[11px] py-2 px-2.5 rounded-xl transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
        >
          <Link2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.65} />
          <span>Hafıza Bağlantıları</span>
        </button>
        <button
          onClick={handleDevilsAdvocate}
          disabled={isAiLoading}
          className="flex-1 apple-glass-subtle hover:bg-amber-500/12 dark:hover:bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold text-[11px] py-2 px-2.5 rounded-xl transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
        >
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" strokeWidth={1.65} />
          <span>Şeytanın Avukatı</span>
        </button>
      </div>

      {/* Chat Stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm scrollbar-hide">
        {chatHistory.length === 0 ? (
          <div className="space-y-4">
            <div className="apple-glass-subtle p-4 rounded-2xl">
              <p className="text-xs text-neutral-700 dark:text-neutral-200 leading-relaxed">
                Selam dostum 👋 Şu an{' '}
                <strong className="text-neutral-900 dark:text-white">"{thought.title}"</strong> üzerine
                bakıyoruz. Tüm notların, etiketlerin ve defterlerin hafızamda. İstersen gizli bağlantıları
                tarayalım ya da aklındaki bir soruyu sor!
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 px-1">
                Hızlı sorular
              </p>
              {quickPrompts.map((q) => (
                <button
                  key={q}
                  onClick={() => handleSendChat(q)}
                  disabled={isAiLoading}
                  className="w-full text-left text-xs px-3.5 py-2.5 rounded-xl apple-glass-subtle hover:bg-white/80 dark:hover:bg-white/10 text-neutral-700 dark:text-neutral-200 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="truncate">{q}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" strokeWidth={1.65} />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {chatHistory.map((msg) => (
              <div
                key={msg.id}
                className={cn('flex flex-col gap-2', msg.role === 'user' ? 'items-end' : 'items-start')}
              >
                <div
                  className={cn(
                    'max-w-[92%] px-3.5 py-2.5 rounded-2xl text-[13px] leading-relaxed',
                    msg.role === 'user'
                      ? 'apple-btn-primary text-white rounded-tr-xs'
                      : 'apple-glass-subtle text-neutral-800 dark:text-neutral-200 rounded-tl-xs'
                  )}
                >
                  <div className="markdown-body text-[13px] space-y-2">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                </div>

                {msg.relatedIds && msg.relatedIds.length > 0 && (
                  <div className="flex flex-col gap-1.5 w-full pl-1">
                    <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      Şu notlarına baktım:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.relatedIds.map((rid) => {
                        const relatedThought = allThoughts.find((t) => t.id === rid);
                        if (!relatedThought) return null;
                        const label = normalizeConceptLabel(relatedThought.type);
                        const color = getConceptColor(label);
                        const shortTitle = relatedThought.title.split(' ').slice(0, 3).join(' ');
                        return (
                          <button
                            key={rid}
                            onClick={() => onSelectThought(rid)}
                            className="flex items-center gap-1.5 apple-glass-subtle hover:border-[#0071e3] dark:hover:border-[#0a84ff] transition-colors px-2.5 py-1 rounded-xl text-[11px] font-medium text-neutral-800 dark:text-neutral-100 cursor-pointer"
                            title={relatedThought.title}
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: color }}
                            />
                            <span className="truncate max-w-[110px]">{shortTitle}</span>
                            <ArrowUpRight className="w-3 h-3 text-neutral-400 shrink-0" strokeWidth={1.65} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {isAiLoading && (
              <div className="flex justify-start">
                <div className="apple-glass-subtle rounded-2xl rounded-tl-xs px-3.5 py-2.5 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0071e3] dark:text-[#60a5fa]" />
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    Notlarını inceliyorum...
                  </span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Chat Input */}
      <div className="p-3 border-t border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-black/20 shrink-0">
        <div className="relative flex items-center">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSendChat(chatInput);
            }}
            placeholder="Asistana sor veya konuş..."
            className="w-full apple-glass-subtle rounded-xl pl-3.5 pr-10 py-2.5 text-xs text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none focus:border-[#0071e3] dark:focus:border-[#0a84ff] transition-colors"
          />
          <button
            onClick={() => handleSendChat(chatInput)}
            disabled={!chatInput.trim() || isAiLoading}
            className="absolute right-1.5 w-7 h-7 flex items-center justify-center rounded-lg apple-btn-primary disabled:opacity-40 cursor-pointer"
            title="Gönder"
          >
            <ArrowUp className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>
      </div>
    </aside>
  );
}
