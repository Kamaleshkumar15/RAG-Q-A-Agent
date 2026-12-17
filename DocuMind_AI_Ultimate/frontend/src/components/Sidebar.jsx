import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Plus, Search, Trash2, MoreHorizontal, Pin, PinOff, Pencil, Settings, Upload, X } from 'lucide-react';
import { useFocusTrap, useSwipeClose } from '../ui.js';

function useDismiss(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDown = e => { if (ref.current && !ref.current.contains(e.target)) close(); };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open, close]);
  return ref;
}

export default function Sidebar({
  collapsed, mobileOpen, onCloseMobile,
  threads, activeId, onSelectThread, onNewThread, onRenameThread, onDeleteThread, onTogglePin,
  docs, selected, loading, onToggleDoc, onSelectAllDocs, onClearDocs, onUploadClick, onOpenDocuments,
  onOpenSettings, online, preparing
}) {
  const [query, setQuery] = useState('');
  const [menuId, setMenuId] = useState(null);
  const menuRef = useDismiss(!!menuId, () => setMenuId(null));
  const asideRef = useRef(null);
  useFocusTrap(!!mobileOpen, asideRef, onCloseMobile);
  useSwipeClose(!!mobileOpen, asideRef, onCloseMobile, { axis: 'x', threshold: 70, handleOnly: false });

  const sorted = threads.filter(t => t.messages.length || t.id === activeId).slice().sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (b.updatedAt - a.updatedAt));
  const q = query.trim().toLowerCase();
  const matches = q ? sorted.filter(t => t.title.toLowerCase().includes(q) || t.messages.some(m => String(m.content || '').toLowerCase().includes(q))) : sorted;
  const pinned = matches.filter(t => t.pinned);
  const recent = matches.filter(t => !t.pinned);

  const chatRow = t => (
    <div className={'chat-item ' + (t.id === activeId ? 'active' : '')} key={t.id}>
      <button className="chat-open" onClick={() => onSelectThread(t.id)} title={t.title}>
        {t.pinned && <Pin size={12} className="pin-mark" />}
        <span>{t.title}</span>
      </button>
      <button className="icon-btn row-menu-btn" aria-label={'Actions for ' + t.title} onClick={() => setMenuId(menuId === t.id ? null : t.id)}>
        <MoreHorizontal size={14} />
      </button>
      {menuId === t.id && (
        <div className="context-menu" ref={menuRef} role="menu">
          <button role="menuitem" onClick={() => { setMenuId(null); onRenameThread(t.id); }}><Pencil size={13} /> Rename</button>
          <button role="menuitem" onClick={() => { setMenuId(null); onTogglePin(t.id); }}>{t.pinned ? <><PinOff size={13} /> Unpin</> : <><Pin size={13} /> Pin</>}</button>
          <button role="menuitem" className="danger" onClick={() => { setMenuId(null); onDeleteThread(t.id); }}><Trash2 size={13} /> Delete</button>
        </div>
      )}
    </div>
  );

  if (collapsed && !mobileOpen) {
    return (
      <aside className="sidebar rail" aria-label="Sidebar">
        <span className="brand-icon rail-brand" title="DocuMind AI"><BookOpen size={20} /></span>
        <button className="rail-btn primary" onClick={onNewThread} aria-label="New conversation" data-tip="New conversation"><Plus size={18} /></button>
        <button className="rail-btn" onClick={onUploadClick} aria-label="Upload documents" data-tip="Add documents"><Upload size={17} /></button>
        <div className="rail-sep" />
        <div className="rail-chats">
          {sorted.slice(0, 6).map(t => (
            <button key={t.id} className={'rail-chat ' + (t.id === activeId ? 'active' : '')} onClick={() => onSelectThread(t.id)} aria-label={t.title} data-tip={t.title}>
              {(t.title || 'C').trim().charAt(0).toUpperCase()}
            </button>
          ))}
        </div>
        <div className="rail-bottom">
          <button className="rail-btn" onClick={onOpenSettings} aria-label="Settings" data-tip="Settings"><Settings size={17} /></button>
          <span className={'rail-dot ' + (online ? 'online' : 'offline')} data-tip={online ? 'Backend connected' : 'Backend offline'} />
        </div>
      </aside>
    );
  }

  return (
    <>
      {mobileOpen && <div className="overlay" onClick={onCloseMobile} />}
      <aside
        ref={asideRef}
        className={'sidebar ' + (mobileOpen ? 'open' : '')}
        aria-label="Conversations and navigation"
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen ? 'true' : undefined}
      >
        <div className="drawer-grab" aria-hidden="true" />
        <div className="brand">
          <span className="brand-icon"><BookOpen size={20} /></span>
          <div><strong>DocuMind<span> AI</span></strong><small>Document workspace</small></div>
          <button className="mobile-close icon-btn" onClick={onCloseMobile} aria-label="Close navigation" data-autofocus><X size={18} /></button>
        </div>
        <button className="new-chat" onClick={onNewThread}><Plus size={17} /> New conversation</button>
        <div className="side-search">
          <Search size={14} />
          <input type="search" placeholder="Search conversations" aria-label="Search conversations" value={query} onChange={e => setQuery(e.target.value)} enterKeyHint="search" />
          {query && <button className="icon-btn" onClick={() => setQuery('')} aria-label="Clear search"><X size={12} /></button>}
        </div>
        <div className="side-scroll">
          {pinned.length > 0 && <>
            <div className="section-label"><span><Pin size={13} /> PINNED</span><span className="count">{pinned.length}</span></div>
            {pinned.map(chatRow)}
          </>}
          <div className="section-label"><span>RECENT</span><span className="count">{recent.length}</span></div>
          {recent.length === 0 && pinned.length === 0 && <div className="empty-note">{q ? `No conversations match “${query.trim()}”.` : 'No saved conversations yet.'}</div>}
          {recent.map(chatRow)}
        </div>
        <div className="side-bottom">
          <button className="side-settings" onClick={onOpenSettings}><Settings size={15} /> Settings</button>
          <div className="health-mini" title={online ? 'Backend connected' : 'Backend disconnected'}>
            <span className={'health-dot ' + (online ? 'online' : 'offline')} />
            <span>{preparing ? 'Preparing index…' : online ? 'System online' : 'Backend offline'}</span>
          </div>
        </div>
      </aside>
    </>
  );
}
