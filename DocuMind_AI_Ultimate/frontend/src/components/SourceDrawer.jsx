import React from 'react';
import { FileText, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { highlightParts } from '../lib.js';

export default function SourceDrawer({ source, onSelect, onClose }) {
  if (!source) return null;
  const { sources, index, question } = source;
  const current = sources[index];
  if (!current) return null;
  const parts = highlightParts(current.excerpt || '', question);
  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <aside className="source-panel" aria-label="Source preview">
        <div className="source-header">
          <h2><FileText size={17} /> Source</h2>
          <div className="source-nav">
            <button className="icon-btn" onClick={() => onSelect(index - 1)} disabled={index <= 0} aria-label="Previous source" data-tip="Previous"><ChevronLeft size={16} /></button>
            <span>{index + 1} / {sources.length}</span>
            <button className="icon-btn" onClick={() => onSelect(index + 1)} disabled={index >= sources.length - 1} aria-label="Next source" data-tip="Next"><ChevronRight size={16} /></button>
            <button className="icon-btn" onClick={onClose} aria-label="Close source" data-tip="Close"><X size={17} /></button>
          </div>
        </div>
        <div className="source-tabs">
          {sources.map((s, i) => (
            <button key={s.label} className={'source-tab ' + (i === index ? 'active' : '')} onClick={() => onSelect(i)}>{s.label}</button>
          ))}
        </div>
        <div className="source-detail">
          <span className="source-label">{current.label}</span>
          <h3>{current.filename}</h3>
          {current.location && <small>{current.location}</small>}
          <div className="source-excerpt">
            {parts.map((p, i) => p.hit ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>)}
          </div>
          <details className="source-meta">
            <summary>Source details</summary>
            <dl>
              <dt>Label</dt><dd>{current.label}</dd>
              {current.document_id && <><dt>Document ID</dt><dd>{current.document_id}</dd></>}
              {current.location && <><dt>Location</dt><dd>{current.location}</dd></>}
              <dt>Passage length</dt><dd>{(current.excerpt || '').length} characters</dd>
            </dl>
          </details>
        </div>
      </aside>
    </>
  );
}
