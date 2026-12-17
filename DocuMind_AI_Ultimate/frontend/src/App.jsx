import React, { useEffect, useRef, useState, lazy, Suspense } from 'react';
import {
  Plus, Upload, Sun, Moon, Database, Download, Settings, Keyboard, Check, Layers3,
  MessageSquare, FolderOpen, X, AlertCircle, RefreshCw, ArrowDown, UploadCloud, Pencil, Search, ListChecks, WifiOff
} from 'lucide-react';
import { streamChat } from './stream.js';
import {
  api, uploadDocument, MODES, MODE_IDS, PROMPTS, SHORTCUTS, readStored, writeStored, newThread, shortTitle,
  initChat, prefersReduced
} from './lib.js';
import { useMediaQuery } from './ui.js';
import Sidebar from './components/Sidebar.jsx';
import TopBar from './components/TopBar.jsx';
import Welcome from './components/Welcome.jsx';
import Composer from './components/Composer.jsx';
const MessageList = lazy(() => import('./components/MessageList.jsx'));
const SourceDrawer = lazy(() => import('./components/SourceDrawer.jsx'));
const DocumentsDrawer = lazy(() => import('./components/DocumentsDrawer.jsx'));
const SettingsDrawer = lazy(() => import('./components/SettingsDrawer.jsx'));
const CommandPalette = lazy(() => import('./components/CommandPalette.jsx'));

export default function App() {
  const [init] = useState(initChat);
  const [threads, setThreads] = useState(init.threads);
  const [activeId, setActiveId] = useState(init.activeId);
  const activeThread = threads.find(t => t.id === activeId) || threads[0];
  const messages = activeThread?.messages || [];
  const setMessages = updater => setThreads(prev => prev.map(t => t.id !== activeId ? t : { ...t, messages: typeof updater === 'function' ? updater(t.messages) : updater, updatedAt: Date.now() }));

  const [docs, setDocs] = useState([]);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const [preparedStatus, setPreparedStatus] = useState(null);
  const [question, setQuestion] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadTasks, setUploadTasks] = useState([]);
  const [failedUploads, setFailedUploads] = useState([]);
  const [pendingPrompt, setPendingPrompt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [stage, setStage] = useState('');
  const [stages, setStages] = useState([]);
  const [warming, setWarming] = useState(false);
  const [warmStatus, setWarmStatus] = useState('');
  const [drag, setDrag] = useState(false);
  const [copied, setCopied] = useState(-1);
  const [showJump, setShowJump] = useState(false);
  const [listening, setListening] = useState(false);
  const [completedAt, setCompletedAt] = useState(0);
  const [netOnline, setNetOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  const [kbOpen, setKbOpen] = useState(false);

  const [collapsed, setCollapsed] = useState(() => readStored('documind-sidebar', 'open') === 'collapsed');
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [theme, setTheme] = useState(() => { const s = readStored('documind-theme', ''); return s === 'dark' || s === 'light' ? s : (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); });
  const [reduceMotion, setReduceMotion] = useState(() => { const s = readStored('documind-reduce-motion', ''); return s === 'true' ? true : s === 'false' ? false : prefersReduced(); });
  const [mode, setMode] = useState(() => { const m = readStored('documind-mode', 'instant'); return MODE_IDS.includes(m) ? m : 'instant'; });

  const [source, setSource] = useState(null);
  const [docsOpen, setDocsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('general');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [renameState, setRenameState] = useState(null);
  const [toasts, setToasts] = useState([]);

  const isMobile = useMediaQuery('(max-width: 767px)');
  const fileRef = useRef(null), taRef = useRef(null), mainRef = useRef(null), conversationRef = useRef(null);
  const abortRef = useRef(null), uploadRef = useRef(null), sendRef = useRef(null), dragCount = useRef(0), nearBottom = useRef(true);
  const pendingDraft = useRef(''), flushRaf = useRef(0);
  const baseHeight = useRef(0), lastWidth = useRef(0);

  useEffect(() => () => { abortRef.current?.abort(); if (flushRaf.current) cancelAnimationFrame(flushRaf.current); }, []);
  useEffect(() => { writeStored('documind-mode', mode); }, [mode]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    writeStored('documind-theme', theme);
    document.querySelectorAll('meta[name="theme-color"]').forEach(meta => meta.setAttribute('content', theme === 'dark' ? '#020617' : '#F8FAFC'));
  }, [theme]);
  useEffect(() => { writeStored('documind-reduce-motion', String(reduceMotion)); document.documentElement.dataset.reduceMotion = String(reduceMotion); }, [reduceMotion]);
  useEffect(() => { writeStored('documind-sidebar', collapsed ? 'collapsed' : 'open'); }, [collapsed]);
  useEffect(() => { try { localStorage.setItem('documind-conversations', JSON.stringify(threads.filter(t => t.messages.length))); } catch { /* quota */ } }, [threads]);
  useEffect(() => { writeStored('documind-active', activeId); }, [activeId]);
  useEffect(() => { const el = conversationRef.current; if (!el || !nearBottom.current) return; el.scrollTop = el.scrollHeight; }, [messages, busy, draft]);
  useEffect(() => { if (window.matchMedia('(min-width: 768px)').matches) taRef.current?.focus(); }, []);

  // Connection status for the offline banner and the robot.
  useEffect(() => {
    const goOnline = () => setNetOnline(true);
    const goOffline = () => setNetOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => { window.removeEventListener('online', goOnline); window.removeEventListener('offline', goOffline); };
  }, []);

  // Tracks the visual viewport so the layout stays above the mobile keyboard.
  useEffect(() => {
    const vv = window.visualViewport;
    const apply = () => {
      const w = window.innerWidth, h = window.innerHeight;
      const vh = vv ? vv.height : h;
      if (w !== lastWidth.current) { lastWidth.current = w; baseHeight.current = Math.max(h, vh); }
      if (h > baseHeight.current) baseHeight.current = h;
      document.documentElement.style.setProperty('--app-h', Math.round(Math.max(200, vh)) + 'px');
      const keyboard = isMobile && (baseHeight.current - Math.min(h, vh) > 130);
      setKbOpen(prev => prev === keyboard ? prev : keyboard);
    };
    apply();
    window.addEventListener('resize', apply);
    window.addEventListener('orientationchange', apply);
    vv?.addEventListener('resize', apply);
    vv?.addEventListener('scroll', apply);
    return () => {
      window.removeEventListener('resize', apply);
      window.removeEventListener('orientationchange', apply);
      vv?.removeEventListener('resize', apply);
      vv?.removeEventListener('scroll', apply);
    };
  }, [isMobile]);

  useEffect(() => {
    const fine = window.matchMedia?.('(pointer: fine)').matches;
    if (!fine || reduceMotion) { mainRef.current?.style.setProperty('--px', '0'); mainRef.current?.style.setProperty('--py', '0'); return; }
    let raf = 0;
    const onMove = e => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0; const el = mainRef.current; if (!el) return;
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
        el.style.setProperty('--px', (((e.clientX - r.left) / r.width - .5) * 2).toFixed(3));
        el.style.setProperty('--py', (((e.clientY - r.top) / r.height - .5) * 2).toFixed(3));
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => { window.removeEventListener('pointermove', onMove); if (raf) cancelAnimationFrame(raf); };
  }, [reduceMotion]);

  const tiltMove = e => {
    if (reduceMotion || window.matchMedia?.('(pointer: coarse)').matches) return;
    const el = e.currentTarget, r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    el.style.setProperty('--ry', (x * 5).toFixed(2) + 'deg');
    el.style.setProperty('--rx', (-y * 5).toFixed(2) + 'deg');
    el.style.setProperty('--mx', ((x + .5) * 100).toFixed(1) + '%');
    el.style.setProperty('--my', ((y + .5) * 100).toFixed(1) + '%');
  };
  const tiltLeave = e => {
    const el = e.currentTarget;
    el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--mx', '50%'); el.style.setProperty('--my', '0%');
  };

  const notify = (message, kind = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev.slice(-2), { id, message, kind }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 2800);
  };

  const hasLoaded = useRef(false);
  const refresh = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const [h, d] = await Promise.all([api('/health'), api('/documents')]);
      setHealth(h); setDocs(d); setPreparedStatus(h.prepared || null);
      if (h.prepared && h.prepared.prepared < h.prepared.total) {
        setPreparing(true);
        api('/prepare', { method: 'POST' }).then(setPreparedStatus).catch(e => setError(e.message)).finally(() => setPreparing(false));
      }
      setSelected(prev => hasLoaded.current ? prev.filter(id => d.some(x => x.id === id)) : d.map(x => x.id));
      hasLoaded.current = true;
    } catch {
      setHealth(null);
      setError('Backend unavailable. Start FastAPI on port 8000 and retry.');
    } finally { setChecking(false); setLoading(false); }
  };
  useEffect(() => { refresh(); }, []);

  const uploadFiles = async fileList => {
    const files = Array.from(fileList || []);
    if (!files.length || uploading || busy || preparing) return;
    setUploading(true); setError('');
    const added = []; const failures = [];
    for (const file of files) {
      const taskId = Date.now() + Math.random();
      setUploadTasks(prev => [...prev, { id: taskId, name: file.name, progress: 0, status: 'uploading' }]);
      try {
        const d = await uploadDocument(file, p => setUploadTasks(prev => prev.map(t => t.id === taskId ? { ...t, progress: p } : t)));
        setUploadTasks(prev => prev.map(t => t.id === taskId ? { ...t, progress: 100, status: 'done' } : t));
        setDocs(prev => [d, ...prev]); added.push(d);
        setPreparedStatus(prev => prev ? { prepared: prev.prepared + 1, total: prev.total + 1 } : prev);
      } catch (e) {
        setUploadTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: 'error', error: e.message } : t));
        failures.push({ id: taskId, name: file.name, file, error: e.message });
        setFailedUploads(prev => [...prev, { id: taskId, name: file.name, file, error: e.message }]);
      }
    }
    if (added.length) {
      const ids = added.map(d => d.id);
      setSelected(prev => [...new Set([...prev, ...ids])]);
      if (pendingPrompt) {
        const prompt = pendingPrompt; setPendingPrompt(null);
        const merged = [...new Set([...selected, ...ids])];
        setTimeout(() => sendRef.current?.(prompt.question, merged), 0);
      }
      notify(added.length === 1 ? 'Document uploaded and indexed' : `${added.length} documents uploaded and indexed`);
    }
    if (failures.length) setError(failures.map(f => f.name + ': ' + f.error).join('\n'));
    setUploading(false);
    if (fileRef.current) fileRef.current.value = '';
    setTimeout(() => setUploadTasks(prev => prev.filter(t => t.status !== 'done')), 2600);
  };
  uploadRef.current = uploadFiles;

  useEffect(() => {
    const hasFiles = e => Array.from(e.dataTransfer?.types || []).includes('Files');
    const onEnter = e => { if (!hasFiles(e)) return; e.preventDefault(); dragCount.current += 1; setDrag(true); };
    const onOver = e => { if (hasFiles(e)) e.preventDefault(); };
    const onLeave = e => { if (!hasFiles(e)) return; dragCount.current = Math.max(0, dragCount.current - 1); if (!dragCount.current) setDrag(false); };
    const onDrop = e => { if (!hasFiles(e)) return; if (e.defaultPrevented) return; e.preventDefault(); dragCount.current = 0; setDrag(false); uploadRef.current?.(e.dataTransfer.files); };
    window.addEventListener('dragenter', onEnter); window.addEventListener('dragover', onOver); window.addEventListener('dragleave', onLeave); window.addEventListener('drop', onDrop);
    return () => { window.removeEventListener('dragenter', onEnter); window.removeEventListener('dragover', onOver); window.removeEventListener('dragleave', onLeave); window.removeEventListener('drop', onDrop); };
  }, []);

  const closeTopmost = () => {
    if (paletteOpen) { setPaletteOpen(false); return true; }
    if (shortcutsOpen) { setShortcutsOpen(false); return true; }
    if (renameState) { setRenameState(null); return true; }
    if (source) { setSource(null); return true; }
    if (docsOpen) { setDocsOpen(false); return true; }
    if (settingsOpen) { setSettingsOpen(false); return true; }
    if (mobileSidebar) { setMobileSidebar(false); return true; }
    return false;
  };
  const closeTopRef = useRef(null);
  closeTopRef.current = closeTopmost;

  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') { closeTopRef.current?.(); return; }
      if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setPaletteOpen(o => !o); return; }
      if (paletteOpen || shortcutsOpen || renameState || source || docsOpen || settingsOpen || mobileSidebar) return;
      const tag = document.activeElement?.tagName;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || document.activeElement?.isContentEditable;
      if (e.key === '/' && !typing) { e.preventDefault(); taRef.current?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletteOpen, shortcutsOpen, renameState, source, docsOpen, settingsOpen, mobileSidebar]);

  const onScroll = () => { const el = conversationRef.current; if (!el) return; const dist = el.scrollHeight - el.scrollTop - el.clientHeight; nearBottom.current = dist < 120; setShowJump(dist > 260); };
  const jump = () => { nearBottom.current = true; setShowJump(false); conversationRef.current?.scrollTo({ top: conversationRef.current.scrollHeight, behavior: reduceMotion ? 'auto' : 'smooth' }); };
  const toggleSidebar = () => {
    if (window.matchMedia('(max-width: 767px)').matches) { setDocsOpen(false); setSettingsOpen(false); setSource(null); setMobileSidebar(true); return; }
    setCollapsed(c => !c);
  };
  const focusComposer = () => {
    if (window.matchMedia('(min-width: 768px)').matches) taRef.current?.focus();
  };
  const startThread = () => {
    if (busy) return;
    const fresh = newThread();
    setThreads(prev => [...prev.filter(t => t.id === activeId ? t.messages.length > 0 : true), fresh]);
    setActiveId(fresh.id); setQuestion(''); setSource(null); setError(''); setShowJump(false); nearBottom.current = true; setMobileSidebar(false);
    focusComposer();
  };
  const openThread = id => {
    if (busy || id === activeId) { setMobileSidebar(false); return; }
    setActiveId(id); setSource(null); setError(''); setShowJump(false); setQuestion(''); nearBottom.current = true; setMobileSidebar(false);
  };
  const deleteThread = id => {
    if (busy) return;
    const rest = threads.filter(t => t.id !== id);
    if (!rest.length) { const fresh = newThread(); setThreads([fresh]); setActiveId(fresh.id); setSource(null); return; }
    setThreads(rest);
    if (id === activeId) { setActiveId(rest[0].id); setSource(null); nearBottom.current = true; }
  };
  const togglePin = id => {
    let pinned = false;
    setThreads(prev => prev.map(t => { if (t.id !== id) return t; pinned = !t.pinned; return { ...t, pinned }; }));
    notify(pinned ? 'Conversation pinned' : 'Conversation unpinned');
  };
  const askRename = id => { const t = threads.find(x => x.id === (id || activeId)); if (t) setRenameState({ id: t.id, value: t.title }); };
  const saveRename = () => {
    if (!renameState) return;
    const title = renameState.value.trim();
    if (title) setThreads(prev => prev.map(t => t.id === renameState.id ? { ...t, title } : t));
    setRenameState(null);
  };

  const warm = async () => {
    if (busy || warming || uploading) return;
    setWarming(true); setWarmStatus('Loading model…'); setError('');
    try { await api('/warmup', { method: 'POST' }); setWarmStatus('Model ready'); notify('Model warmed up'); }
    catch (e) { setError(e.message); setWarmStatus(''); }
    finally { setWarming(false); }
  };

  const toggleDoc = id => setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  const selectAllDocs = () => setSelected(docs.map(d => d.id));
  const clearDocs = () => setSelected([]);

  const deleteDoc = async d => {
    if (busy || uploading || preparing || !window.confirm('Delete ' + d.name + ' from the knowledge base?')) return;
    setError('');
    try {
      await api('/documents/' + d.id, { method: 'DELETE' });
      setDocs(prev => prev.filter(x => x.id !== d.id));
      setSelected(prev => prev.filter(x => x !== d.id));
      setSource(null);
      setPreparedStatus(prev => prev ? { prepared: Math.max(0, prev.prepared - 1), total: Math.max(0, prev.total - 1) } : prev);
      notify('Document deleted');
    } catch (e) { setError(e.message); }
  };
  const retryFailed = async id => {
    const f = failedUploads.find(x => x.id === id);
    if (!f || uploading) return;
    setFailedUploads(prev => prev.filter(x => x.id !== id));
    await uploadFiles([f.file]);
  };
  const dismissFailed = id => setFailedUploads(prev => prev.filter(x => x.id !== id));

  const send = async (value, docIdsOverride) => {
    const q = (value || question).trim();
    const ids = docIdsOverride ?? selected;
    if (!q || busy || uploading || warming || preparing || abortRef.current) return;
    if (!ids.length) { setError('Upload or select at least one document first.'); return; }
    setQuestion(''); setError(''); setBusy(true); setSource(null); setDraft(''); setStage('Searching selected documents…'); setStages([]);
    nearBottom.current = true; setShowJump(false);
    const startedAt = Date.now(); const collected = [];
    const history = messages.slice(-6).filter(x => ['user', 'assistant'].includes(x.role)).map(x => ({ role: x.role, content: x.content.slice(0, 6000) }));
    setThreads(prev => prev.map(t => t.id !== activeId ? t : { ...t, title: t.messages.length ? t.title : shortTitle(q), messages: [...t.messages, { role: 'user', content: q }], updatedAt: Date.now() }));
    if (mode === 'custom' && health?.custom_model && (!health.custom_model.checkpoint_exists || !health.custom_model.torch_installed)) {
      setError('Custom model is not ready. Install PyTorch and train the model using the README.');
      setQuestion(q); setBusy(false); setStages([]); setMessages(prev => prev.slice(0, -1)); return;
    }
    const controller = new AbortController(); abortRef.current = controller;
    try {
      const result = await streamChat({ question: q, history, document_ids: ids, mode }, controller.signal, event => {
        if (event.type === 'status') { setStage(event.message); const item = { message: event.message, ms: Date.now() - startedAt }; collected.push(item); setStages(prev => [...prev, item]); }
        if (event.type === 'token') {
          // Batch streamed tokens to one paint per frame to keep scrolling smooth.
          pendingDraft.current += event.text;
          if (!flushRaf.current) {
            flushRaf.current = requestAnimationFrame(() => {
              flushRaf.current = 0;
              const chunk = pendingDraft.current; pendingDraft.current = '';
              if (chunk) setDraft(prev => prev + chunk);
            });
          }
        }
      });
      setMessages(prev => [...prev, {
        role: 'assistant', content: result.answer, sources: result.sources, uncited: result.uncited,
        retrieved: result.retrieved_count, mode: result.mode, cached: result.cache_hit, latency: result.latency_ms,
        firstToken: result.first_token_ms, customStatus: result.custom_status, retrievalMethod: result.retrieval_method,
        verification: result.verification, trace: result.trace, stages: collected, feedback: null
      }]);
      setCompletedAt(Date.now());
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message);
      setQuestion(q); setMessages(prev => prev.slice(0, -1));
    } finally {
      if (flushRaf.current) { cancelAnimationFrame(flushRaf.current); flushRaf.current = 0; }
      pendingDraft.current = '';
      setBusy(false); setDraft(''); setStage(''); setStages([]); abortRef.current = null;
    }
  };
  sendRef.current = send;

  const stop = () => abortRef.current?.abort();
  const onPrompt = p => {
    if (docs.length === 0 || selected.length === 0) { setPendingPrompt({ title: p.title, question: p.question }); fileRef.current?.click(); return; }
    send(p.question);
  };
  const editMessage = i => {
    if (busy) return;
    const content = messages[i]?.content || '';
    setMessages(prev => prev.slice(0, i));
    setQuestion(content); setError(''); setSource(null);
    taRef.current?.focus();
  };
  const copy = async (text, i) => {
    try { await navigator.clipboard.writeText(text); setCopied(i); setTimeout(() => setCopied(-1), 1500); notify('Copied to clipboard'); }
    catch { setError('Clipboard unavailable. Select and copy the text manually.'); }
  };
  const openSource = (sources, index, q) => setSource({ sources, index, question: q });
  const exportChat = () => {
    if (!messages.length) return;
    const md = ['# ' + activeThread.title, '', ...messages.map(m => '**' + (m.role === 'user' ? 'You' : 'DocuMind AI') + '**\n\n' + m.content), ''].join('\n\n');
    const name = (activeThread.title || 'documind-chat').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'documind-chat';
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
    const a = document.createElement('a'); a.href = url; a.download = name + '.md'; a.click(); URL.revokeObjectURL(url);
    notify('Conversation exported as Markdown');
  };
  const openDocs = () => { setSource(null); setSettingsOpen(false); setMobileSidebar(false); setDocsOpen(true); };
  const openSettings = (tab = 'general') => { setSource(null); setDocsOpen(false); setMobileSidebar(false); setSettingsTab(tab); setSettingsOpen(true); };
  const chooseFiles = () => fileRef.current?.click();

  const commands = [
    { name: 'Actions', items: [
      { id: 'new', label: 'New conversation', icon: <Plus size={16} />, run: startThread },
      { id: 'upload', label: 'Upload documents', icon: <Upload size={16} />, run: chooseFiles },
      { id: 'kb', label: 'Open knowledge base', icon: <Database size={16} />, run: openDocs },
      { id: 'select-all', label: 'Select all documents', icon: <ListChecks size={16} />, run: selectAllDocs },
      { id: 'clear-docs', label: 'Deselect all documents', icon: <X size={16} />, run: clearDocs },
      { id: 'theme', label: theme === 'dark' ? 'Switch to white theme' : 'Switch to black theme', icon: theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />, run: () => setTheme(t => t === 'dark' ? 'light' : 'dark') },
      { id: 'export', label: 'Export conversation', icon: <Download size={16} />, run: exportChat },
      { id: 'settings', label: 'Open settings', icon: <Settings size={16} />, run: () => openSettings('general') },
      { id: 'shortcuts', label: 'View keyboard shortcuts', icon: <Keyboard size={16} />, run: () => setShortcutsOpen(true) }
    ]},
    { name: 'RAG modes', items: MODES.map(m => ({ id: 'mode-' + m.id, label: 'Mode: ' + m.name, desc: m.desc, icon: <Layers3 size={16} />, run: () => setMode(m.id) })) },
    { name: 'Conversations', items: threads.filter(t => t.messages.length).slice().sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (b.updatedAt - a.updatedAt)).map(t => ({ id: 'chat-' + t.id, label: t.title, desc: t.pinned ? 'Pinned conversation' : 'Conversation', icon: <MessageSquare size={16} />, run: () => openThread(t.id) })) }
  ];

  const online = !!health && netOnline;
  const drawerModal = mobileSidebar || docsOpen || settingsOpen || !!source;

  return (
    <div className={'app-shell ' + (collapsed ? 'collapsed ' : '') + (kbOpen ? 'kb-open' : '')}>
      <input type="file" ref={fileRef} hidden multiple accept=".pdf,.docx,.txt,.csv" onChange={e => uploadFiles(e.target.files)} />
      <Sidebar
        collapsed={collapsed} mobileOpen={mobileSidebar} onCloseMobile={() => setMobileSidebar(false)}
        threads={threads} activeId={activeId} onSelectThread={openThread} onNewThread={startThread}
        onRenameThread={id => askRename(id)} onDeleteThread={deleteThread} onTogglePin={togglePin}
        docs={docs} selected={selected} loading={loading} onToggleDoc={toggleDoc} onSelectAllDocs={selectAllDocs} onClearDocs={clearDocs}
        onUploadClick={chooseFiles} onOpenDocuments={openDocs} onOpenSettings={() => openSettings('general')} online={online} preparing={preparing}
      />
      <main className="main" ref={mainRef} inert={drawerModal ? true : undefined}>
        <div className="mesh" aria-hidden="true"><div className="aurora"><span /><span /><span /></div></div>
        <TopBar
          title={activeThread.title} onToggleSidebar={toggleSidebar} collapsed={collapsed}
          mode={mode} onModeChange={setMode} modeDisabled={busy || preparing}
          theme={theme} onToggleTheme={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
          isMobile={isMobile} home={!messages.length}
        />
        {!netOnline && (
          <div className="offline-bar" role="status">
            <WifiOff size={15} />
            <span>You are offline. AI answers need a connection to the DocuMind server.</span>
          </div>
        )}
        {error && (
          <div className="error" role="alert">
            <AlertCircle size={16} /><span>{error}</span>
            <button className="retry-btn" onClick={() => { setError(''); refresh(); }} disabled={checking}><RefreshCw className={checking ? 'spin' : ''} size={13} /> Retry</button>
            <button className="icon-btn" onClick={() => setError('')} aria-label="Dismiss error"><X size={15} /></button>
          </div>
        )}
        <div className="conversation" ref={conversationRef} onScroll={onScroll}>
          {!messages.length ? (
            <Welcome docs={docs} selected={selected} uploading={uploading} busy={busy} onPrompt={onPrompt} onUploadClick={chooseFiles}
              pendingPrompt={pendingPrompt} onCancelPending={() => setPendingPrompt(null)} tiltMove={tiltMove} tiltLeave={tiltLeave}
              online={online} error={!!error} preparing={preparing} stage={stage} streaming={!!draft} listening={listening}
              completedAt={completedAt} reduceMotion={reduceMotion} />
          ) : (
            <Suspense fallback={<div className="conversation-loading"><span className="spinner" /> Loading conversation…</div>}>
              <MessageList
                messages={messages} busy={busy} draft={draft} stage={stage} stages={stages} copiedIndex={copied}
                onCopy={copy} onOpenSource={openSource} onRetry={q => send(q)} onEdit={editMessage}
                onFeedback={(i, value) => setThreads(prev => prev.map(t => t.id !== activeId ? t : { ...t, messages: t.messages.map((m, idx) => idx === i ? { ...m, feedback: value } : m) }))}
                onSuggestion={text => send(text)}
              />
            </Suspense>
          )}
          {showJump && <button className="jump-btn" onClick={jump} aria-label="Scroll to latest message"><ArrowDown size={15} /> Latest</button>}
        </div>
        <Composer
          question={question} setQuestion={setQuestion} textareaRef={taRef} onSend={() => send()} onStop={stop}
          busy={busy} uploading={uploading} warming={warming} preparing={preparing}
          selected={selected} docs={docs} onToggleDoc={toggleDoc} onSelectAllDocs={selectAllDocs} onClearDocs={clearDocs}
          onUploadClick={chooseFiles} onManageDocs={openDocs} onListeningChange={setListening}
        />
      </main>

      {source && (
        <Suspense fallback={null}>
          <SourceDrawer source={source} onSelect={i => setSource(s => s ? { ...s, index: i } : s)} onClose={() => setSource(null)} />
        </Suspense>
      )}
      {docsOpen && (
        <Suspense fallback={null}>
          <DocumentsDrawer
            open={docsOpen} onClose={() => setDocsOpen(false)} docs={docs} selected={selected} onToggleDoc={toggleDoc}
            onSelectAll={selectAllDocs} onClearDocs={clearDocs} onDelete={deleteDoc} onUploadFiles={files => uploadFiles(files)} onUploadClick={chooseFiles}
            loading={loading} tasks={uploadTasks} failed={failedUploads} onRetryFailed={retryFailed} onDismissFailed={dismissFailed}
            preparing={preparing} preparedStatus={preparedStatus}
          />
        </Suspense>
      )}
      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsDrawer
            open={settingsOpen} onClose={() => setSettingsOpen(false)} tab={settingsTab} setTab={setSettingsTab}
            theme={theme} onSetTheme={setTheme} reduceMotion={reduceMotion} onToggleReduceMotion={() => setReduceMotion(v => !v)}
            collapsed={collapsed} onToggleCollapsed={() => setCollapsed(c => !c)}
            health={health} checking={checking} onRefresh={refresh} onWarm={warm} warming={warming} warmStatus={warmStatus}
            docs={docs} selected={selected} preparedStatus={preparedStatus} mode={mode} onModeChange={setMode} modeDisabled={busy || preparing}
            onOpenDocuments={openDocs}
          />
        </Suspense>
      )}
      {paletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} groups={commands} />
        </Suspense>
      )}

      {renameState && (
        <div className="modal-backdrop" onClick={() => setRenameState(null)}>
          <div className="modal small" role="dialog" aria-modal="true" aria-label="Rename conversation" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><h2><Pencil size={16} /> Rename conversation</h2><button className="icon-btn" onClick={() => setRenameState(null)} aria-label="Close"><X size={17} /></button></div>
            <form onSubmit={e => { e.preventDefault(); saveRename(); }}>
              <input className="text-input" autoFocus value={renameState.value} maxLength={80} onChange={e => setRenameState(s => ({ ...s, value: e.target.value }))} aria-label="Conversation title" />
              <div className="modal-actions"><button type="button" className="btn-secondary" onClick={() => setRenameState(null)}>Cancel</button><button type="submit" className="btn-primary" disabled={!renameState.value.trim()}><Check size={15} /> Save</button></div>
            </form>
          </div>
        </div>
      )}

      {shortcutsOpen && (
        <div className="modal-backdrop" onClick={() => setShortcutsOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><h2><Keyboard size={17} /> Keyboard shortcuts</h2><button className="icon-btn" onClick={() => setShortcutsOpen(false)} aria-label="Close shortcuts"><X size={17} /></button></div>
            <ul className="shortcut-list">
              {SHORTCUTS.map(([label, keys]) => <li key={label}><span>{label}</span><span>{keys.map((k, i) => <React.Fragment key={k}>{i > 0 && ' + '}<kbd>{k}</kbd></React.Fragment>)}</span></li>)}
            </ul>
          </div>
        </div>
      )}

      {drag && <div className="drop-overlay" aria-hidden="true"><div><UploadCloud size={28} /><strong>Drop files to upload</strong><small>PDF · DOCX · TXT · CSV</small></div></div>}

      <div className="toasts" aria-live="polite">
        {toasts.map(t => <div key={t.id} className={'toast ' + t.kind}>{t.kind === 'error' ? <AlertCircle size={15} /> : <Check size={15} />}<span>{t.message}</span></div>)}
      </div>
    </div>
  );
}
