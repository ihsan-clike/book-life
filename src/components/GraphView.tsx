import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Network, BrainCircuit, BookOpen, LocateFixed } from 'lucide-react';
import { Thought } from '../types';
import { getConceptColor, normalizeConceptLabel } from '../lib/utils';

interface NodeData {
  id: string;
  name: string;
  type: string;
  x: number;
  y: number;
}

interface LinkData {
  id: string;
  source: string;
  target: string;
}

const NUM_STARS = 80;
const stars = Array.from({ length: NUM_STARS }).map((_, i) => ({
  id: i,
  x: Math.random() * 100,
  y: Math.random() * 100,
  size: Math.random() * 2 + 0.5,
  duration: Math.random() * 3 + 2,
  delay: Math.random() * 2,
}));

const STORAGE_KEY = 'cognitive_nodes';

function readSavedPositions(): Record<string, { x: number; y: number }> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return {};
    const map: Record<string, { x: number; y: number }> = {};
    parsed.forEach((item: any) => {
      if (item && typeof item.id === 'string' && typeof item.x === 'number' && typeof item.y === 'number') {
        map[item.id] = { x: item.x, y: item.y };
      }
    });
    return map;
  } catch {
    return {};
  }
}

function getDefaultPosition(index: number, total: number, width: number, height: number) {
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const ringRadius = Math.max(135, Math.min(minDim * 0.34, 280));
  const angle = (index / Math.max(1, total)) * Math.PI * 2 - Math.PI / 2;
  const layerOffset = Math.floor(index / 8) * 65;
  return {
    x: Math.round(cx + Math.cos(angle) * (ringRadius + layerOffset)),
    y: Math.round(cy + Math.sin(angle) * (ringRadius + layerOffset)),
  };
}

export default function GraphView({
  onClose,
  thoughts = [],
  onSelect,
}: {
  onClose: () => void;
  thoughts?: Thought[];
  onSelect?: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [nodes, setNodes] = useState<NodeData[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);

  // Sync nodes reactively from Firestore thoughts while preserving dragged positions
  useEffect(() => {
    const vw = containerRef.current?.clientWidth || window.innerWidth;
    const vh = containerRef.current?.clientHeight || window.innerHeight;
    const saved = readSavedPositions();

    setNodes((prev) => {
      const prevMap: Record<string, { x: number; y: number }> = {};
      prev.forEach((n) => {
        prevMap[n.id] = { x: n.x, y: n.y };
      });

      const centerPos = prevMap['center'] || saved['center'] || { x: vw / 2, y: vh / 2 };
      const synced: NodeData[] = [
        {
          id: 'center',
          name: 'Bilişsel Çekirdek',
          type: 'center',
          x: centerPos.x,
          y: centerPos.y,
        },
      ];

      const seenIds = new Set<string>(['center']);
      thoughts.forEach((t, idx) => {
        if (!t?.id || seenIds.has(t.id)) return;
        seenIds.add(t.id);

        const pos =
          prevMap[t.id] ||
          saved[t.id] ||
          getDefaultPosition(idx, thoughts.length, vw, vh);

        synced.push({
          id: t.id,
          name: t.title || 'İsimsiz Düşünce',
          type: t.type || 'İlham',
          x: pos.x,
          y: pos.y,
        });
      });

      return synced;
    });
  }, [thoughts]);

  // Persist positions whenever nodes change
  useEffect(() => {
    if (nodes.length === 0) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nodes));
    } catch {
      // Ignore storage quota errors
    }
  }, [nodes]);

  // Derive deduplicated semantic links strictly from thoughts
  const links = useMemo<LinkData[]>(() => {
    const validIds = new Set(nodes.map((n) => n.id));
    const pairSet = new Set<string>();
    const result: LinkData[] = [];

    thoughts.forEach((t) => {
      if (!t?.id || !Array.isArray(t.links)) return;
      t.links.forEach((targetId) => {
        if (!targetId || targetId === t.id) return;
        if (!validIds.has(t.id) || !validIds.has(targetId)) return;
        const [a, b] = t.id < targetId ? [t.id, targetId] : [targetId, t.id];
        const key = `${a}--${b}`;
        if (!pairSet.has(key)) {
          pairSet.add(key);
          result.push({ id: key, source: a, target: b });
        }
      });
    });

    return result;
  }, [thoughts, nodes]);

  const handleRecenterLayout = () => {
    const vw = containerRef.current?.clientWidth || window.innerWidth;
    const vh = containerRef.current?.clientHeight || window.innerHeight;
    const nonCenter = nodes.filter((n) => n.id !== 'center');
    setNodes(
      nodes.map((n) => {
        if (n.id === 'center') return { ...n, x: vw / 2, y: vh / 2 };
        const idx = nonCenter.findIndex((item) => item.id === n.id);
        const pos = getDefaultPosition(idx, nonCenter.length, vw, vh);
        return { ...n, x: pos.x, y: pos.y };
      })
    );
  };

  const handleMouseDown = () => {
    setSelectedNodeId(null);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!draggingNodeId) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = Math.max(40, Math.min(rect.width - 40, e.clientX - rect.left));
    const y = Math.max(96, Math.min(rect.height - 60, e.clientY - rect.top));

    setNodes((prev) => prev.map((n) => (n.id === draggingNodeId ? { ...n, x, y } : n)));
  };

  const handleMouseUp = () => {
    setDraggingNodeId(null);
  };

  const handleNodeMouseDown = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    setDraggingNodeId(nodeId);
  };

  const handleNodeClick = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    setSelectedNodeId(nodeId);
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;
  const containerWidth = containerRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1200);
  const containerHeight = containerRef.current?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 800);

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#04060e] text-white font-sans">
      <style>{`
        .space-grid {
          background-size: 44px 44px;
          background-image:
            linear-gradient(to right, rgba(140, 122, 255, 0.045) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(140, 122, 255, 0.045) 1px, transparent 1px);
        }

        .hud-corner {
          position: absolute;
          width: 18px;
          height: 18px;
          border-color: rgba(140, 122, 255, 0.38);
          pointer-events: none;
        }
      `}</style>

      {/* Ambient cosmic glow + grid */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 22% 20%, rgba(10, 132, 255, 0.12), transparent 45%), radial-gradient(circle at 78% 75%, rgba(140, 122, 255, 0.11), transparent 48%)',
        }}
      />
      <div className="absolute inset-0 space-grid" />

      {/* Stars */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {stars.map((star) => (
          <motion.div
            key={star.id}
            className="absolute bg-white rounded-full"
            style={{
              left: `${star.x}%`,
              top: `${star.y}%`,
              width: star.size,
              height: star.size,
            }}
            animate={{ opacity: [0.12, 0.85, 0.12] }}
            transition={{
              duration: star.duration,
              repeat: Infinity,
              delay: star.delay,
              ease: 'easeInOut',
            }}
          />
        ))}
      </div>

      {/* Subtle HUD Corners */}
      <div className="hud-corner top-22 left-5 border-t border-l rounded-tl-sm" />
      <div className="hud-corner top-22 right-5 border-t border-r rounded-tr-sm" />
      <div className="hud-corner bottom-5 left-5 border-b border-l rounded-bl-sm" />
      <div className="hud-corner bottom-5 right-5 border-b border-r rounded-br-sm" />

      {/* Floating Apple Liquid Glass Top Bar */}
      <div className="absolute top-3 left-3 right-3 h-14 rounded-2xl bg-[#0c101d]/70 backdrop-blur-2xl backdrop-saturate-150 border border-white/12 shadow-[0_12px_36px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.12)] flex items-center justify-between px-5 md:px-7 z-40">
        <div
          className="italic text-2xl text-white tracking-wide opacity-95"
          style={{ fontFamily: "'Crimson Pro', serif" }}
        >
          Bilişsel Evren
        </div>

        <div className="flex items-center gap-4 md:gap-5">
          <div className="flex items-center gap-2 text-white/65 text-xs tabular-nums">
            <BrainCircuit className="w-4 h-4 text-[#0a84ff]" strokeWidth={1.65} />
            <strong className="text-white text-sm font-semibold">{nodes.length}</strong> Düğüm
          </div>
          <div className="flex items-center gap-2 text-white/65 text-xs tabular-nums">
            <Network className="w-4 h-4 text-[#ffb347]" strokeWidth={1.65} />
            <strong className="text-white text-sm font-semibold">{links.length}</strong> Bağlantı
          </div>

          <div className="h-5 w-px bg-white/12" />

          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/6 hover:bg-white/14 border border-white/10 text-white/70 hover:text-white transition-colors cursor-pointer"
            title="Kapat"
          >
            <X className="w-4 h-4" strokeWidth={1.65} />
          </button>
        </div>
      </div>

      {/* Floating Recenter Pill */}
      <button
        onClick={handleRecenterLayout}
        className="absolute bottom-6 right-6 z-40 px-3.5 py-2 rounded-xl bg-[#0c101d]/75 backdrop-blur-2xl border border-white/12 shadow-[0_8px_24px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.1)] text-xs font-medium text-white/80 hover:text-white hover:bg-white/12 transition-colors flex items-center gap-1.5 cursor-pointer"
        title="Düğümleri Merkeze Hizala"
      >
        <LocateFixed className="w-3.5 h-3.5 text-[#0a84ff]" strokeWidth={1.65} />
        <span>Hizala</span>
      </button>

      {/* Interactive Area */}
      <div
        ref={containerRef}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        {/* SVG Links Layer — Strict center-to-center quadratic Beziers */}
        <svg className="absolute inset-0 pointer-events-none w-full h-full z-10">
          <defs>
            {links.map((link) => {
              const source = nodes.find((n) => n.id === link.source);
              const target = nodes.find((n) => n.id === link.target);
              if (!source || !target) return null;
              const sColor = source.type === 'center' ? '#ffffff' : getConceptColor(normalizeConceptLabel(source.type));
              const tColor = target.type === 'center' ? '#ffffff' : getConceptColor(normalizeConceptLabel(target.type));
              return (
                <linearGradient
                  id={`grad-${link.id}`}
                  key={`grad-${link.id}`}
                  gradientUnits="userSpaceOnUse"
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                >
                  <stop offset="0%" stopColor={sColor} />
                  <stop offset="100%" stopColor={tColor} />
                </linearGradient>
              );
            })}
          </defs>

          {links.map((link) => {
            const source = nodes.find((n) => n.id === link.source);
            const target = nodes.find((n) => n.id === link.target);
            if (!source || !target) return null;

            const dx = target.x - source.x;
            const dy = target.y - source.y;
            const cx = (source.x + target.x) / 2 - dy * 0.18;
            const cy = (source.y + target.y) / 2 + dx * 0.18;
            const pathData = `M ${source.x} ${source.y} Q ${cx} ${cy} ${target.x} ${target.y}`;

            return (
              <g key={link.id}>
                <path
                  d={pathData}
                  fill="none"
                  stroke={`url(#grad-${link.id})`}
                  strokeWidth="1.6"
                  className="opacity-60"
                  strokeLinecap="round"
                />
                <circle
                  r="2.5"
                  fill="#ffffff"
                  filter="drop-shadow(0 0 4px rgba(255,255,255,0.85))"
                >
                  <animateMotion dur="2.2s" repeatCount="indefinite" path={pathData} />
                </circle>
              </g>
            );
          })}
        </svg>

        {/* Nodes Layer */}
        {nodes.map((node) => {
          const isCenter = node.type === 'center';
          const conceptLabel = isCenter ? 'Bilişsel Merkez' : normalizeConceptLabel(node.type);
          const color = isCenter ? '#ffffff' : getConceptColor(conceptLabel);
          const isSelected = selectedNodeId === node.id;

          return (
            <div
              key={node.id}
              className="absolute select-none group"
              style={{
                left: node.x,
                top: node.y,
                transform: 'translate(-50%, -50%)',
                zIndex: isSelected ? 30 : 20,
              }}
              onMouseDown={(e) => handleNodeMouseDown(e, node.id)}
              onClick={(e) => handleNodeClick(e, node.id)}
            >
              <motion.div
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: color,
                  boxShadow: isSelected
                    ? `inset 0 2px 4px rgba(255,255,255,0.5), 0 0 28px ${color}`
                    : `inset 0 2px 4px rgba(255,255,255,0.4), 0 0 18px ${color}65`,
                  border: isSelected ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.35)',
                }}
                whileHover={{ scale: 1.15 }}
                transition={{ duration: 0.14 }}
              >
                {isCenter && <div className="w-3 h-3 bg-black/45 rounded-full" />}
              </motion.div>

              {/* AI Concept Tag Chip + Hover Title directly under the centered node */}
              <div className="absolute left-1/2 -translate-x-1/2 top-11 flex flex-col items-center gap-1 pointer-events-none">
                {!isCenter && (
                  <span
                    className="px-2.5 py-0.5 rounded-lg text-[10px] font-semibold tracking-wide whitespace-nowrap border backdrop-blur-md shadow-sm"
                    style={{
                      backgroundColor: `${color}24`,
                      color: color,
                      borderColor: `${color}55`,
                    }}
                  >
                    {conceptLabel}
                  </span>
                )}
                <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-[#0b0e18]/85 backdrop-blur-xl px-2.5 py-1 rounded-lg text-[11px] font-medium text-white/95 whitespace-nowrap border border-white/12 max-w-[180px] truncate shadow-lg">
                  {node.name}
                </span>
              </div>
            </div>
          );
        })}

        {/* Apple Glass Detail Inspector Panel */}
        <AnimatePresence>
          {selectedNode && (
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 6 }}
              transition={{ duration: 0.14 }}
              className="absolute p-5 rounded-2xl border border-white/14 bg-[#0c101d]/82 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_24px_48px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.14)] z-50 flex flex-col gap-3.5 w-68 pointer-events-auto"
              style={{
                left: Math.min(Math.max(24, selectedNode.x + 36), Math.max(24, containerWidth - 296)),
                top: Math.min(Math.max(88, selectedNode.y - 90), Math.max(88, containerHeight - 250)),
              }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {(() => {
                const isCenter = selectedNode.type === 'center';
                const label = isCenter ? 'Bilişsel Merkez' : normalizeConceptLabel(selectedNode.type);
                const color = isCenter ? '#ffffff' : getConceptColor(label);
                const linkCount = links.filter(
                  (l) => l.source === selectedNode.id || l.target === selectedNode.id
                ).length;

                return (
                  <>
                    <div className="flex justify-between items-center">
                      <span
                        className="text-[11px] px-2.5 py-0.5 rounded-lg font-semibold"
                        style={{
                          backgroundColor: `${color}22`,
                          color: color,
                          border: `1px solid ${color}45`,
                        }}
                      >
                        {label}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-white/40 text-[10px] font-mono tabular-nums">
                          #{selectedNode.id.slice(-4)}
                        </span>
                        <button
                          onClick={() => setSelectedNodeId(null)}
                          className="p-1 rounded-lg text-white/45 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                          title="Paneli Kapat"
                        >
                          <X className="w-3.5 h-3.5" strokeWidth={1.65} />
                        </button>
                      </div>
                    </div>

                    <div
                      className="italic text-[22px] text-white break-words leading-snug"
                      style={{ fontFamily: "'Crimson Pro', serif" }}
                    >
                      {selectedNode.name}
                    </div>

                    <div className="flex gap-4 text-xs text-white/65 border-t border-white/10 pt-3 tabular-nums">
                      <div className="flex items-center gap-1.5">
                        <Network className="w-3.5 h-3.5 text-white/50" strokeWidth={1.65} />
                        <strong className="text-white font-semibold">{linkCount}</strong> Bağlantı
                      </div>
                    </div>

                    {!isCenter && thoughts.some((t) => t.id === selectedNode.id) && (
                      <button
                        onClick={() => onSelect?.(selectedNode.id)}
                        className="w-full py-2.5 rounded-xl apple-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" strokeWidth={1.65} />
                        Oku
                      </button>
                    )}
                  </>
                );
              })()}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
