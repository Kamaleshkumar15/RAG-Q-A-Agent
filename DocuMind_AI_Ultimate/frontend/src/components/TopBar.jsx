import React, { useEffect, useRef, useState } from 'react';
import { PanelLeft, Menu, ChevronDown, Moon, Sun, Check, Zap } from 'lucide-react';
import { MODES } from '../lib.js';

function useDismiss(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDown = e => { if (ref.current && !ref.current.contains(e.target)) close(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open, close]);
  return ref;
}

export default function TopBar({
  title, onToggleSidebar, collapsed, mode, onModeChange, modeDisabled,
  theme, onToggleTheme, isMobile = false, home = false
}) {
  const [openMode, setOpenMode] = useState(false);
  const modeRef = useDismiss(openMode, () => setOpenMode(false));
  const currentMode = MODES.find(m => m.id === mode) || MODES[0];

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          className="icon-btn top-btn menu-btn"
          onClick={onToggleSidebar}
          aria-label={isMobile ? 'Open navigation menu' : collapsed ? 'Open sidebar' : 'Collapse sidebar'}
          data-tip={isMobile ? undefined : collapsed ? 'Open sidebar' : 'Collapse sidebar'}
          aria-expanded={isMobile ? undefined : !collapsed}
        >
          {isMobile ? <Menu size={20} /> : <PanelLeft size={19} />}
        </button>
        <div className="topbar-title">
          {isMobile && home ? (
            <span className="mobile-brand">DocuMind <span>AI</span></span>
          ) : (
            <>
              <span className="crumb">Workspace</span>
              <b title={title}>{title}</b>
            </>
          )}
        </div>
      </div>
      <div className="topbar-right">
        <div className="menu-wrap" ref={modeRef}>
          <button className="top-btn pill-btn mode-btn" onClick={() => setOpenMode(o => !o)} aria-label={'RAG mode: ' + currentMode.name} aria-haspopup="listbox" aria-expanded={openMode} disabled={modeDisabled} title="RAG mode">
            <Zap size={14} /><span>{currentMode.name}</span><ChevronDown size={14} />
          </button>
          {openMode && (
            <div className="dropdown mode-dropdown" role="listbox" aria-label="RAG mode">
              {MODES.map(m => (
                <button key={m.id} role="option" aria-selected={m.id === mode} className={'mode-option ' + (m.id === mode ? 'active' : '')} onClick={() => { onModeChange(m.id); setOpenMode(false); }}>
                  <span className="mode-option-head"><b>{m.name}</b>{m.id === mode && <Check size={14} />}</span>
                  <small>{m.desc}</small>
                </button>
              ))}
            </div>
          )}
        </div>

        <button className="icon-btn top-btn theme-toggle" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} data-tip={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </div>
    </header>
  );
}
