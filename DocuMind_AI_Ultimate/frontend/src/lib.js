export const API_BASE = import.meta.env.VITE_API_URL || '';

export async function api(path, options = {}) {
  const res = await fetch(API_BASE + '/api' + path, options);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof body.detail === 'string' ? body.detail : 'Request failed. Check the backend.');
  }
  return body;
}

export function uploadDocument(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', API_BASE + '/api/documents');
    xhr.responseType = 'json';
    xhr.upload.onprogress = e => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      const body = xhr.response || {};
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new Error(typeof body.detail === 'string' ? body.detail : 'Upload failed. Check the file and backend.'));
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check the backend connection.'));
    const form = new FormData();
    form.append('file', file);
    xhr.send(form);
  });
}

export const MODES = [
  { id: 'instant', name: 'Instant RAG', desc: 'Exact source passages from the prepared index. No AI generation.' },
  { id: 'quick', name: 'Quick RAG', desc: 'Dense semantic search and one streamed model call.' },
  { id: 'fast', name: 'Fast AI', desc: 'Adaptive search: strong keyword match first, semantic fallback. Streamed.' },
  { id: 'extract', name: 'Excerpts', desc: 'Original retrieved passages only. No answer generation.' },
  { id: 'advanced', name: 'Advanced RAG', desc: 'Query rewrite, hybrid search, reranking, grounding checks and repair.' },
  { id: 'custom', name: 'Custom LLM', desc: 'Local PyTorch transformer with strict source-span validation.' }
];
export const MODE_IDS = MODES.map(m => m.id);
export function modeName(id) {
  return (MODES.find(m => m.id === id) || MODES[0]).name;
}

export const PROMPTS = [
  { id: 'summarize', title: 'Summarize documents', description: 'Get the core takeaways', question: 'Summarize the key points from the selected documents.' },
  { id: 'facts', title: 'Find specific information', description: 'Locate facts, numbers and dates', question: 'What are the most important facts, numbers, and dates in these documents?' },
  { id: 'compare', title: 'Compare documents', description: 'See similarities and differences', question: 'Compare the selected documents and highlight differences and common themes.' },
  { id: 'faq', title: 'Generate FAQs', description: 'Turn the content into questions', question: 'Generate five useful FAQs with answers from the selected documents.' },
  { id: 'insights', title: 'Extract key insights', description: 'Find conclusions and recommendations', question: 'Extract the most important insights and recommendations from these documents.' },
  { id: 'notes', title: 'Create study notes', description: 'Headings, definitions and key points', question: 'Create concise study notes with headings and key definitions from these documents.' },
  { id: 'tables', title: 'Analyze tables and data', description: 'Explain numbers and trends', question: 'Analyze the tables and numeric data in these documents and explain the main trends.' },
  { id: 'complex', title: 'Ask complex questions', description: 'Deep reasoning over the sources', question: 'Using only these documents, reason step by step through the most complex question they can answer.' }
];

export const SHORTCUTS = [
  ['Send question', ['Enter']],
  ['New line in the question', ['Shift', 'Enter']],
  ['Open command palette', ['Ctrl', 'K']],
  ['Focus the question box', ['/']],
  ['Close a panel, menu or drawer', ['Esc']]
];

export const STOP_WORDS = new Set(['what', 'which', 'where', 'when', 'that', 'this', 'these', 'those', 'with', 'from', 'have', 'does', 'about', 'document', 'documents', 'selected', 'please', 'show', 'tell', 'their', 'there', 'they', 'them', 'will', 'would', 'could', 'should', 'into', 'using', 'only', 'most', 'important']);

export function followUps(question) {
  if (!question) return [];
  const words = question.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 3 && !STOP_WORDS.has(w.toLowerCase()));
  const topic = words.slice(0, 3).join(' ') || 'this topic';
  return [
    `Give a short summary of the key points about ${topic}.`,
    `What examples or details in the documents support ${topic}?`,
    `List the most important facts about ${topic} with citations.`
  ];
}

export function highlightParts(text, question) {
  if (!text) return [];
  const terms = Array.from(new Set((question || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 3 && !STOP_WORDS.has(w.toLowerCase())))).slice(0, 8);
  if (!terms.length) return [{ text, hit: false }];
  const escaped = terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const re = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(re);
  return parts.filter(Boolean).map(part => ({ text: part, hit: terms.some(t => t.toLowerCase() === part.toLowerCase()) }));
}

export function readStored(key, fallback) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
export function writeStored(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage can be full or blocked */ }
}

export function readLegacyHistory() {
  try {
    const data = JSON.parse(localStorage.getItem('documind-chat') || '[]');
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

export function newThread() {
  return { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: 'New conversation', pinned: false, updatedAt: Date.now(), messages: [] };
}

export function shortTitle(text) {
  return (text || 'New conversation').replace(/\s+/g, ' ').trim().slice(0, 52) || 'New conversation';
}

export function initChat() {
  let saved = [];
  try {
    const raw = JSON.parse(localStorage.getItem('documind-conversations') || '[]');
    if (Array.isArray(raw)) {
      saved = raw.filter(t => t && Array.isArray(t.messages) && t.messages.length).map(t => ({
        id: t.id || newThread().id,
        title: t.title || 'Saved conversation',
        pinned: !!t.pinned,
        updatedAt: t.updatedAt || Date.now(),
        messages: t.messages
      }));
    }
  } catch { /* ignore bad stored data */ }
  if (!saved.length) {
    const legacy = readLegacyHistory();
    if (legacy.length) saved = [{ ...newThread(), title: shortTitle(legacy.find(m => m.role === 'user')?.content), messages: legacy }];
  }
  if (!saved.length) saved = [newThread()];
  const active = readStored('documind-active', '');
  return { threads: saved, activeId: saved.some(t => t.id === active) ? active : saved[0].id };
}

export function formatSize(n) {
  if (!Number.isFinite(n)) return '—';
  return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
}

export function fileExt(name) {
  const m = /\.([a-z0-9]+)$/i.exec(name || '');
  return m ? m[1].toLowerCase() : '';
}

export function formatDate(value) {
  if (!value) return '';
  const d = new Date(String(value).replace(' ', 'T') + (String(value).includes('Z') ? '' : 'Z'));
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function prefersReduced() {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
