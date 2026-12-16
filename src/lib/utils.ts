import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: any) {
  if (!date) return '';
  const d = date.toDate ? date.toDate() : new Date(date);
  return d.toLocaleDateString('tr-TR', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const CONCEPT_PALETTE = [
  '#8c7aff', // mor
  '#ffb347', // amber
  '#4dffc3', // nane yeşili
  '#60a5fa', // gök mavisi
  '#f472b6', // gül
  '#fb923c', // mercan
  '#34d399', // zümrüt
  '#a78bfa', // lavanta
  '#facc15', // altın
  '#38bdf8', // turkuaz
];

export function getConceptColor(label: string): string {
  if (!label) return '#8c7aff';
  if (label === 'center') return '#ffffff';
  let hash = 0;
  for (let i = 0; i < label.length; i++) {
    hash = label.charCodeAt(i) + ((hash << 5) - hash);
  }
  return CONCEPT_PALETTE[Math.abs(hash) % CONCEPT_PALETTE.length];
}

export function normalizeConceptLabel(type?: string): string {
  if (!type) return 'Fikir';
  const map: Record<string, string> = {
    idea: 'İlham',
    learning: 'Keşif',
    link: 'Bağlantı',
    reflection: 'Farkındalık',
  };
  return map[type.toLowerCase()] || (type.charAt(0).toUpperCase() + type.slice(1));
}
