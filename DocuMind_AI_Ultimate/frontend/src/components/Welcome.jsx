import React, { useState } from 'react';
import { FileText, Search, Layers3, CircleHelp, Lightbulb, BookOpen, Table, ChevronRight, UploadCloud, X, Sparkles } from 'lucide-react';
import { PROMPTS } from '../lib.js';
import RobotFace from './RobotFace.jsx';

const ICONS = { summarize: FileText, facts: Search, compare: Layers3, faq: CircleHelp, insights: Lightbulb, notes: BookOpen, tables: Table, complex: Sparkles };

export default function Welcome({
  docs, selected, uploading, busy, onPrompt, onUploadClick, pendingPrompt, onCancelPending, tiltMove, tiltLeave,
  online = true, error = false, preparing = false, stage = '', streaming = false, listening = false, completedAt = 0, reduceMotion = false
}) {
  const [showMore, setShowMore] = useState(false);
  const shown = showMore ? PROMPTS : PROMPTS.slice(0, 4);
  return (
    <div className="welcome">
      <RobotFace
        online={online} error={error} uploading={uploading} preparing={preparing} busy={busy}
        stage={stage} streaming={streaming} listening={listening} completedAt={completedAt} reduceMotion={reduceMotion}
      />
      <h1>What do you want to know?</h1>
      <p>Ask questions across your documents and get answers backed by the exact source passages.</p>
      {pendingPrompt && (
        <div className="pending-prompt">
          <UploadCloud size={15} />
          <span>Upload a document to run “{pendingPrompt.title}”.</span>
          <button className="icon-btn" onClick={onCancelPending} aria-label="Cancel pending prompt"><X size={13} /></button>
        </div>
      )}
      <div className="bento-prompt-grid">
        {shown.map((p, i) => {
          const Icon = ICONS[p.id] || FileText;
          return (
            <button key={p.id} className="prompt-tile" disabled={busy || uploading} onClick={() => onPrompt(p)} onPointerMove={tiltMove} onPointerLeave={tiltLeave}>
              <span className="prompt-icon"><Icon size={18} /></span>
              <span className="prompt-copy"><strong>{p.title}</strong><small>{p.description}</small></span>
              <ChevronRight size={16} className="prompt-arrow" />
            </button>
          );
        })}
      </div>
      <div className="welcome-foot">
        {PROMPTS.length > 4 && (
          <button className="text-btn more-prompts" onClick={() => setShowMore(s => !s)}>{showMore ? 'Show fewer suggestions' : 'More suggestions'}</button>
        )}
        {docs.length === 0 && (
          <button className="btn-secondary" onClick={onUploadClick} disabled={uploading}><UploadCloud size={15} />{uploading ? 'Reading & preparing…' : 'Add your first document'}</button>
        )}
      </div>
    </div>
  );
}
