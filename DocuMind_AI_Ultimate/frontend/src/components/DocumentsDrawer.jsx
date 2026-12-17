import React, { useMemo, useState } from 'react';
import { X, UploadCloud, Search, Trash2, FileText, FileType, FileSpreadsheet, FileCode, Check, Loader2, ChevronDown, RefreshCw, AlertCircle } from 'lucide-react';
import { formatSize, formatDate, fileExt } from '../lib.js';

function TypeIcon({ name }) {
  const ext = fileExt(name);
  if (ext === 'pdf') return <FileText size={18} />;
  if (ext === 'csv') return <FileSpreadsheet size={18} />;
  if (ext === 'docx') return <FileType size={18} />;
  return <FileCode size={18} />;
}

export default function DocumentsDrawer({
  open, onClose, docs, selected, onToggleDoc, onSelectAll, onClearDocs, onDelete, onUploadFiles, onUploadClick,
  loading, tasks, failed, onRetryFailed, onDismissFailed, preparing, preparedStatus
}) {
  const [query, setQuery] = useState('');
  const [collection, setCollection] = useState('all');
  const [over, setOver] = useState(false);
  const [expanded, setExpanded] = useState(null);
  if (!open) return null;

  const collections = useMemo(() => Array.from(new Set(docs.map(d => fileExt(d.name)).filter(Boolean))).sort(), [docs]);
  const q = query.trim().toLowerCase();
  const shown = docs.filter(d => (collection === 'all' || fileExt(d.name) === collection) && (!q || d.name.toLowerCase().includes(q)));

  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <aside className="docs-drawer" aria-label="Document management">
        <div className="drawer-header">
          <div><h2>Documents</h2><small>{docs.length} document{docs.length === 1 ? '' : 's'} · {preparedStatus ? `${preparedStatus.prepared}/${preparedStatus.total} ready for instant search` : 'Not prepared'}</small></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close documents"><X size={18} /></button>
        </div>
        <div className="drawer-body">
          <div className={'doc-drop ' + (over ? 'over' : '')}
            onDragOver={e => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={e => { e.preventDefault(); e.stopPropagation(); setOver(false); if (e.dataTransfer.files?.length) onUploadFiles(e.dataTransfer.files); }}>
            <UploadCloud size={20} />
            <div><strong>Drop files here</strong><small>PDF · DOCX · TXT · CSV · up to 20 MB</small></div>
            <button className="btn-secondary" onClick={onUploadClick}>Choose files</button>
          </div>

          {tasks.length > 0 && (
            <div className="upload-tasks" aria-live="polite">
              {tasks.map(t => (
                <div className="upload-task" key={t.id}>
                  <div className="upload-task-top">
                    <span className="upload-name">{t.name}</span>
                    <span>{t.status === 'uploading' ? `${t.progress}%` : t.status === 'done' ? 'Indexed' : 'Failed'}</span>
                  </div>
                  <div className={'upload-bar ' + t.status}><span style={{ width: (t.status === 'uploading' ? t.progress : 100) + '%' }} /></div>
                  {t.error && <small className="upload-error">{t.error}</small>}
                </div>
              ))}
            </div>
          )}

          {failed.length > 0 && (
            <div className="failed-list">
              <div className="failed-head"><AlertCircle size={14} /> Failed uploads</div>
              {failed.map(f => (
                <div className="failed-row" key={f.id}>
                  <span title={f.error}>{f.name} — {f.error}</span>
                  <div>
                    <button className="icon-btn" onClick={() => onRetryFailed(f.id)} aria-label={'Retry ' + f.name} data-tip="Retry upload"><RefreshCw size={14} /></button>
                    <button className="icon-btn" onClick={() => onDismissFailed(f.id)} aria-label={'Dismiss ' + f.name} data-tip="Dismiss"><X size={14} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="doc-filters">
            <div className="doc-search"><Search size={14} /><input type="search" placeholder="Search documents" aria-label="Search documents" value={query} onChange={e => setQuery(e.target.value)} /></div>
            <div className="collection-row" role="group" aria-label="Collections">
              <button className={'chip-btn ' + (collection === 'all' ? 'active' : '')} onClick={() => setCollection('all')}>All</button>
              {collections.map(c => <button key={c} className={'chip-btn ' + (collection === c ? 'active' : '')} onClick={() => setCollection(c)}>{c.toUpperCase()}</button>)}
            </div>
            <div className="doc-bulk">
              <span>{selected.length} selected</span>
              <div>
                <button className="text-btn" onClick={onSelectAll} disabled={!docs.length || selected.length === docs.length}>Select all</button>
                <button className="text-btn" onClick={onClearDocs} disabled={!selected.length}>Deselect all</button>
              </div>
            </div>
          </div>

          {loading && !docs.length && <div className="docs-skeleton">{[0, 1, 2].map(i => <div className="skeleton-row" key={i}><span className="skeleton sk-badge" /><div><span className="skeleton sk-line" /><span className="skeleton sk-line short" /></div></div>)}</div>}
          {!loading && docs.length === 0 && <div className="empty-state"><FileText size={22} /><strong>No documents yet</strong><span>Upload a PDF, DOCX, TXT or CSV file to build your knowledge base.</span></div>}
          {!loading && docs.length > 0 && shown.length === 0 && <div className="empty-state"><Search size={22} /><strong>No matching documents</strong><span>Try another search or collection.</span></div>}

          <div className="doc-manage-list">
            {shown.map(d => (
              <div className={'doc-manage-item ' + (selected.includes(d.id) ? 'active' : '')} key={d.id}>
                <div className="doc-manage-main">
                  <input type="checkbox" checked={selected.includes(d.id)} onChange={() => onToggleDoc(d.id)} aria-label={'Select ' + d.name} />
                  <span className="type-badge" data-type={fileExt(d.name)}><TypeIcon name={d.name} /></span>
                  <div className="doc-manage-info">
                    <strong title={d.name}>{d.name}</strong>
                    <small>{formatSize(d.size)} · {d.chunks} chunks · {formatDate(d.created_at)}</small>
                  </div>
                  <span className="status-chip ready"><Check size={12} /> Indexed</span>
                  <button className="icon-btn" onClick={() => setExpanded(expanded === d.id ? null : d.id)} aria-label={'Preview ' + d.name} data-tip="Details"><ChevronDown size={15} /></button>
                  <button className="icon-btn delete" onClick={() => onDelete(d)} aria-label={'Delete ' + d.name} data-tip="Delete"><Trash2 size={15} /></button>
                </div>
                {expanded === d.id && (
                  <div className="doc-preview">
                    <dl>
                      <dt>Type</dt><dd>{fileExt(d.name).toUpperCase() || 'TXT'}</dd>
                      <dt>Size</dt><dd>{formatSize(d.size)}</dd>
                      <dt>Chunks</dt><dd>{d.chunks}</dd>
                      <dt>Uploaded</dt><dd>{formatDate(d.created_at) || '—'}</dd>
                      <dt>Document ID</dt><dd>{d.id}</dd>
                    </dl>
                    {preparing && <p className="preview-note"><Loader2 size={12} className="spin" /> Index preparation is running.</p>}
                    <p className="preview-note">Full document text preview is not provided by the backend. Ask a question to view cited passages.</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </aside>
    </>
  );
}
