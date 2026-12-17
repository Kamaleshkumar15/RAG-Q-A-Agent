import React, { useEffect, useRef, useState } from 'react';
import { Paperclip, Send, Square, Mic, MicOff, AlertCircle } from 'lucide-react';

export default function Composer({
  question, setQuestion, textareaRef, onSend, onStop, busy, uploading, warming, preparing,
  selected, docs, onToggleDoc, onUploadClick, onManageDocs, onListeningChange
}) {
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);
  const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(Math.max(el.scrollHeight, 44), 190) + 'px';
  }, [question, textareaRef]);

  useEffect(() => () => { try { recognitionRef.current?.stop(); } catch { /* ignore */ } }, []);
  useEffect(() => { onListeningChange?.(listening); }, [listening]);
  useEffect(() => () => onListeningChange?.(false), []);

  const toggleVoice = () => {
    if (!SR) return;
    if (listening) { try { recognitionRef.current?.stop(); } catch { /* ignore */ } setListening(false); return; }
    try {
      const rec = new SR();
      rec.lang = 'en-US'; rec.interimResults = false; rec.continuous = false;
      rec.onresult = e => {
        const text = Array.from(e.results).map(r => r[0]?.transcript || '').join(' ').trim();
        if (text) setQuestion(q => (q ? q + ' ' : '') + text);
      };
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch { setListening(false); }
  };

  const selectedDocs = docs.filter(d => selected.includes(d.id));
  const invalid = question.length > 0 && !question.trim();
  const canSend = question.trim() && !uploading && !warming && !preparing && !busy && selected.length > 0;
  const blockedBy = !selected.length ? 'Select at least one document first' : warming ? 'Model is warming up' : preparing ? 'Preparing document index' : uploading ? 'Upload in progress' : null;

  return (
    <div className="composer-wrap">
      <form className="composer" onSubmit={e => { e.preventDefault(); if (canSend) onSend(); }}>
        {selectedDocs.length > 0 && (
          <div className="composer-chips">
            {selectedDocs.slice(0, 2).map(d => (
              <span className="doc-chip" key={d.id}><span className="doc-chip-name">{d.name}</span><button type="button" onClick={() => onToggleDoc(d.id)} aria-label={'Remove ' + d.name}><span aria-hidden="true">×</span></button></span>
            ))}
            {selectedDocs.length > 2 && <button type="button" className="doc-chip more" onClick={onManageDocs}>+{selectedDocs.length - 2} more</button>}
          </div>
        )}
        <textarea
          ref={textareaRef} aria-label="Ask a question" aria-invalid={invalid}
          placeholder="Ask anything about your documents…" value={question}
          onChange={e => setQuestion(e.target.value)} maxLength={4000} rows={1}
          enterKeyHint="send" autoComplete="off" autoCorrect="off" spellCheck="true"
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (canSend) onSend(); } }}
        />
        {invalid && <div className="field-error" role="alert"><AlertCircle size={13} /> Type a question first.</div>}
        <div className="composer-foot">
          <div className="composer-tools">
            <button type="button" className="icon-btn tool-btn" onClick={onUploadClick} disabled={uploading || busy} aria-label="Attach documents" data-tip="Attach documents"><Paperclip size={17} /></button>
          </div>
          <div className="composer-send">
            {SR && (
              <button type="button" className={'icon-btn tool-btn ' + (listening ? 'listening' : '')} onClick={toggleVoice} aria-label={listening ? 'Stop voice input' : 'Start voice input'} aria-pressed={listening} data-tip={listening ? 'Stop voice input' : 'Voice input'}>
                {listening ? <MicOff size={16} /> : <Mic size={16} />}
              </button>
            )}
            {busy
              ? <button type="button" className="send stop" onClick={onStop} aria-label="Stop response" data-tip="Stop response"><Square size={15} fill="currentColor" /></button>
              : <button type="submit" className="send" disabled={!canSend} aria-label="Send question" data-tip={blockedBy || 'Send question'}><Send size={16} /></button>}
          </div>
        </div>
      </form>
      <div className="disclaimer">DocuMind can make mistakes. Check important answers against the cited source passages.</div>
    </div>
  );
}
