export interface Notebook {
  id: string;
  userId: string;
  title: string;
  description?: string;
  tags?: string[];
  stickyNote?: string;
  coverImageUrl?: string;
  color?: string;
  createdAt: any;
  updatedAt: any;
}

export interface NotebookPage {
  id: string;
  notebookId: string;
  userId: string;
  pageNumber: number;
  content: string;
  images?: { id: string, url: string, x: number, y: number, width: number, height: number }[];
  stickyNote?: string;
  createdAt: any;
  updatedAt: any;
}

export interface ThoughtVersion {
  content: string;
  date: number;
}

export interface Thought {
  id: string;
  userId: string;
  content: string; // The original raw content
  title: string;
  type: string;
  tags: string[];
  notes: string;
  isImportant: boolean;
  reminderDate?: any;
  
  // Cognitive Layer
  ai?: {
    insights: string;
    possibleUses: string;
    risks: string;
    isExaggerated?: boolean;
  };
  links: string[]; // Array of related thought IDs
  embedding?: number[]; // Vector representation
  status: 'unexplored' | 'connected' | 'developed';
  versions: ThoughtVersion[];
  
  // Visual Styles
  paperColor?: 'light' | 'pink' | 'blue' | 'green' | 'sepia';
  fontStyle?: 'hand' | 'hand-sketch' | 'hand-journal' | 'serif-vintage' | 'serif-playfair' | 'mono-space' | 'sans';
  writingMode?: 'normal' | 'focus' | 'candy';
  images?: { id: string, url: string, x: number, y: number, width: number, height: number }[];
  
  createdAt: any;
  updatedAt: any;
}

export interface Connection {
  id: string;
  userId: string;
  sourceId: string;
  targetId: string;
  reason: string;
  strength: number;
}

export interface Message {
  role: 'user' | 'assistant';
  content: string;
}
