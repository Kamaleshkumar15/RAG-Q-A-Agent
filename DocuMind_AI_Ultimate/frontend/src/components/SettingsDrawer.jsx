import React from 'react';
import { X, Sun, Moon, Zap, RefreshCw, Loader2, Database, Check, AlertCircle } from 'lucide-react';
import { MODES, formatSize } from '../lib.js';

const TABS = [
  ['general', 'General'],
  ['models', 'AI Models'],
  ['rag', 'RAG'],
  ['knowledge', 'Knowledge'],
  ['system', 'System']
];

export default function SettingsDrawer({
  open, onClose, tab, setTab, theme, onSetTheme, reduceMotion, onToggleReduceMotion, collapsed, onToggleCollapsed,
  health, checking, onRefresh, onWarm, warming, warmStatus, docs, selected, preparedStatus, mode, onModeChange, modeDisabled, onOpenDocuments
}) {
  if (!open) return null;
  const online = !!health;
  const totalChunks = docs.reduce((n, d) => n + (Number(d.chunks) || 0), 0);
  const totalBytes = docs.reduce((n, d) => n + (Number(d.size) || 0), 0);
  const pct = preparedStatus && preparedStatus.total > 0 ? Math.round((preparedStatus.prepared / preparedStatus.total) * 100) : 0;
  const customReady = !!(health?.custom_model?.checkpoint_exists && health?.custom_model?.torch_installed);

  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <aside className="settings-drawer" aria-label="Settings">
        <div className="drawer-header">
          <div><h2>Settings</h2><small>Preferences and system information</small></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close settings"><X size={18} /></button>
        </div>
        <div className="settings-tabs" role="tablist">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={'settings-tab ' + (tab === id ? 'active' : '')} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        <div className="drawer-body settings-body">
          {tab === 'general' && <>
            <section className="set-section">
              <h3>Theme</h3>
              <div className="segmented">
                <button className={theme === 'light' ? 'active' : ''} onClick={() => onSetTheme('light')}><Sun size={15} /> White</button>
                <button className={theme === 'dark' ? 'active' : ''} onClick={() => onSetTheme('dark')}><Moon size={15} /> Black</button>
              </div>
            </section>
            <section className="set-section">
              <h3>Appearance</h3>
              <label className="set-row">
                <span><b>Reduce motion</b><small>Turn off background movement, tilt and entrance animations.</small></span>
                <input type="checkbox" role="switch" checked={reduceMotion} onChange={onToggleReduceMotion} />
              </label>
              <label className="set-row">
                <span><b>Collapse sidebar</b><small>Use the compact icon rail on desktop.</small></span>
                <input type="checkbox" role="switch" checked={collapsed} onChange={onToggleCollapsed} />
              </label>
            </section>
          </>}

          {tab === 'models' && <>
            <section className="set-section">
              <h3>Connected model</h3>
              {!online && <div className="notice"><AlertCircle size={14} /> Backend offline. Start the server to see model information.</div>}
              {online && (
                <dl className="kv">
                  <dt>Provider</dt><dd>{health.provider}</dd>
                  <dt>Chat model</dt><dd>{health.model}</dd>
                  <dt>Embedding provider</dt><dd>{health.embedding}</dd>
                </dl>
              )}
            </section>
            <section className="set-section">
              <h3>Warm-up</h3>
              <p className="set-note">Load the chat model into memory before your first generated answer. Instant mode does not need it.</p>
              <button className="btn-primary" onClick={onWarm} disabled={!online || warming}>
                {warming ? <Loader2 size={15} className="spin" /> : <Zap size={15} />}{warming ? 'Loading model…' : warmStatus || 'Warm up model'}
              </button>
            </section>
            <section className="set-section">
              <h3>Custom transformer</h3>
              <div className={'status-box ' + (customReady ? 'ok' : '')}>
                <span className={'health-dot ' + (customReady ? 'online' : 'offline')} />
                {customReady ? 'Custom checkpoint available' : 'Custom model not installed'}
                <small>{health?.custom_model?.checkpoint_exists ? 'Checkpoint found' : 'Checkpoint missing'}{health?.custom_model?.torch_installed ? ' · PyTorch installed' : ' · PyTorch missing'}</small>
              </div>
            </section>
          </>}

          {tab === 'rag' && <>
            <section className="set-section">
              <h3>Default RAG mode</h3>
              <p className="set-note">This mode is used for new questions. You can change it any time from the top bar.</p>
              <div className="mode-cards">
                {MODES.map(m => (
                  <button key={m.id} className={'mode-card ' + (mode === m.id ? 'active' : '')} onClick={() => onModeChange(m.id)} disabled={modeDisabled} aria-pressed={mode === m.id}>
                    <span className="mode-card-head"><b>{m.name}</b>{mode === m.id && <Check size={14} />}</span>
                    <small>{m.desc}</small>
                  </button>
                ))}
              </div>
            </section>
            <section className="set-section">
              <h3>Retrieval configuration</h3>
              <p className="set-note">Top-K, candidate count, reranker and grounding settings are read from backend/.env. They are not exposed by the backend API, so they can only be changed on the server.</p>
            </section>
          </>}

          {tab === 'knowledge' && <>
            <section className="set-section">
              <h3>Knowledge base</h3>
              <dl className="kv">
                <dt>Documents</dt><dd>{docs.length}</dd>
                <dt>Selected documents</dt><dd>{selected.length}</dd>
                <dt>Indexed chunks</dt><dd>{totalChunks}</dd>
                <dt>Storage used</dt><dd>{formatSize(totalBytes)}</dd>
                <dt>Instant search index</dt><dd>{preparedStatus ? `${preparedStatus.prepared} / ${preparedStatus.total}` : '—'}</dd>
              </dl>
              <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Indexing health"><span style={{ width: pct + '%' }} /></div>
              <button className="btn-secondary" onClick={onOpenDocuments}><Database size={15} /> Manage documents</button>
            </section>
          </>}

          {tab === 'system' && <>
            <section className="set-section">
              <h3>Backend</h3>
              <div className={'status-box ' + (online ? 'ok' : '')}>
                <span className={'health-dot ' + (online ? 'online' : 'offline')} />
                {online ? 'Backend connected' : 'Backend disconnected'}
                <button className="text-btn" onClick={onRefresh} disabled={checking}><RefreshCw size={13} className={checking ? 'spin' : ''} /> Refresh</button>
              </div>
              {!online && <p className="set-note">Start FastAPI on port 8000 and refresh. The app retries with the Refresh button.</p>}
            </section>
            <section className="set-section">
              <h3>API health</h3>
              <dl className="kv">
                <dt>Status</dt><dd>{online ? health.status || 'ok' : 'unavailable'}</dd>
                <dt>Provider</dt><dd>{online ? health.provider : '—'}</dd>
                <dt>Model</dt><dd>{online ? health.model : '—'}</dd>
                <dt>Embedding</dt><dd>{online ? health.embedding : '—'}</dd>
                <dt>Prepared index</dt><dd>{preparedStatus ? `${preparedStatus.prepared} / ${preparedStatus.total}` : '—'}</dd>
                <dt>Cache</dt><dd>Managed by the backend (API does not expose counters)</dd>
              </dl>
            </section>
            <section className="set-section">
              <h3>Diagnostics</h3>
              <details className="diag"><summary>Raw health response</summary><pre>{health ? JSON.stringify(health, null, 2) : 'No response from /api/health'}</pre></details>
            </section>
          </>}
        </div>
      </aside>
    </>
  );
}
