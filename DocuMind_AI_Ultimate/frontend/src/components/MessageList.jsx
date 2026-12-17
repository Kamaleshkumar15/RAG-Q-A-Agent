import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Bot, FileText, Copy, Check, RefreshCw, ThumbsUp, ThumbsDown, Pencil, Clock, ChevronDown, Sparkles } from 'lucide-react';
import { modeName, followUps } from '../lib.js';

const KEYWORDS = new Set(['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'class', 'import', 'from', 'def', 'async', 'await', 'try', 'catch', 'new', 'export', 'default', 'True', 'False', 'None', 'null', 'true', 'false', 'elif', 'in', 'not', 'and', 'or', 'pass', 'raise', 'with', 'as', 'yield', 'self', 'public', 'private', 'static', 'void', 'struct', 'interface', 'SELECT', 'FROM', 'WHERE']);

function highlight(code) {
  const re = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\/\/[^\n]*|#[^\n]*|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  const out = [];
  let last = 0, m;
  while ((m = re.exec(code))) {
    if (m.index > last) out.push(code.slice(last, m.index));
    const tok = m[0];
    let cls = '';
    if (/^["'`]/.test(tok)) cls = 'tok-string';
    else if (tok.startsWith('//') || tok.startsWith('#')) cls = 'tok-comment';
    else if (/^\d/.test(tok)) cls = 'tok-number';
    else if (KEYWORDS.has(tok)) cls = 'tok-key';
    out.push(cls ? <span key={m.index} className={cls}>{tok}</span> : tok);
    last = m.index + tok.length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}

function CodeBlock({ lang, code }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setDone(true); setTimeout(() => setDone(false), 1400); } catch { /* clipboard blocked */ }
  };
  return (
    <div className="code-block">
      <div className="code-head"><span>{lang || 'text'}</span><button onClick={copy} aria-label="Copy code">{done ? <Check size={13} /> : <Copy size={13} />}{done ? 'Copied' : 'Copy'}</button></div>
      <pre><code>{highlight(code)}</code></pre>
    </div>
  );
}

function PreNode({ children }) {
  const child = Array.isArray(children) ? children[0] : children;
  const cls = child?.props?.className || '';
  const lang = /language-([\w+-]+)/.exec(cls)?.[1] || 'text';
  const raw = String(child?.props?.children ?? '').replace(/\n$/, '');
  return <CodeBlock lang={lang} code={raw} />;
}

function withCitations(content, sources) {
  if (!Array.isArray(sources) || !sources.length) return content;
  const known = new Set(sources.map(s => s.label));
  return String(content).replace(/\[(S\d+)\]/g, (m, label) => known.has(label) ? `[${label}](#cite-${label})` : m);
}

function Timeline({ stages, live }) {
  if (!stages?.length) return null;
  const latest = stages[stages.length - 1];
  return (
    <details className="timeline" open={live ? false : undefined}>
      <summary>
        {live && <span className="spinner" />}
        <span>{live ? (latest.message || 'Processing…') : 'Processing timeline'}</span>
        <span className="timeline-count">{stages.length} {stages.length === 1 ? 'stage' : 'stages'}</span>
        <ChevronDown size={14} className="tl-chevron" />
      </summary>
      <ol>
        {stages.map((s, i) => (
          <li key={i}>
            <span className="tl-dot" />
            <span>{s.message}</span>
            {typeof s.ms === 'number' && <small>{(s.ms / 1000).toFixed(2)}s</small>}
          </li>
        ))}
      </ol>
    </details>
  );
}

function AnswerMarkdown({ content, sources, onCite }) {
  const components = {
    a: ({ href, children }) => {
      if (href && href.startsWith('#cite-')) {
        const label = decodeURIComponent(href.slice(6));
        return <button type="button" className="cite-ref" onClick={() => onCite(label)} title={'Open source ' + label}>{children}</button>;
      }
      return <span>{children}</span>;
    },
    pre: PreNode,
    table: ({ children }) => <div className="table-wrap"><table>{children}</table></div>,
    img: () => null
  };
  return <ReactMarkdown skipHtml remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]} components={components}>{withCitations(content, sources)}</ReactMarkdown>;
}

export default function MessageList({
  messages, busy, draft, stage, stages, copiedIndex,
  onCopy, onOpenSource, onRetry, onEdit, onFeedback, onSuggestion
}) {
  const lastIndex = messages.length - 1;
  const lastUserIndex = (() => { for (let i = messages.length - 1; i >= 0; i--) if (messages[i].role === 'user') return i; return -1; })();
  const lastAssistantIndex = messages[lastIndex]?.role === 'assistant' ? lastIndex : -1;
  const lastUserQuestion = lastUserIndex >= 0 ? messages[lastUserIndex].content : '';

  return (
    <div className="messages" role="log" aria-label="Conversation">
      {messages.map((m, i) => {
        const prevUser = (() => { for (let j = i - 1; j >= 0; j--) if (messages[j].role === 'user') return messages[j].content; return ''; })();
        if (m.role === 'user') {
          return (
            <article key={i} className="message user">
              <div className="message-body">
                <div className="message-text">{m.content}</div>
                <div className="user-actions">
                  <button className="icon-btn" onClick={() => onCopy(m.content, i)} aria-label="Copy question" title="Copy question">{copiedIndex === i ? <Check size={13} /> : <Copy size={13} />}</button>
                  {i === lastUserIndex && !busy && <button className="icon-btn" onClick={() => onEdit(i)} aria-label="Edit question" title="Edit question"><Pencil size={13} /></button>}
                </div>
              </div>
            </article>
          );
        }
        const isLast = i === lastAssistantIndex;
        return (
          <article key={i} className="message assistant">
            <div className="avatar"><Bot size={17} /></div>
            <div className="message-body">
              <div className="message-label">DocuMind AI</div>
              <div className="message-text">
                <AnswerMarkdown content={m.content} sources={m.sources} onCite={label => { const idx = (m.sources || []).findIndex(s => s.label === label); if (idx >= 0) onOpenSource(m.sources, idx, prevUser); }} />
              </div>
              {m.verification && <div className="answer-flags"><span className="speed-chip">Grounding: {String(m.verification).replaceAll('_', ' ')}</span></div>}
              {m.uncited && <small className="uncited">No verified citation labels in this response. Check the document before relying on it.</small>}
              {m.sources?.length > 0 && (
                <div className="source-list">
                  <p>Sources</p>
                  {m.sources.map((s, si) => (
                    <button key={s.label} className="source-chip" onClick={() => onOpenSource(m.sources, si, prevUser)}>
                      <span>{s.label}</span><FileText size={13} /><b>{s.filename}</b>{s.location && <small>{s.location}</small>}
                    </button>
                  ))}
                </div>
              )}
              <div className="answer-meta">
                {m.mode && <span className="speed-chip">{modeName(m.mode)}</span>}
                {m.retrievalMethod && <span className="speed-chip">{m.retrievalMethod === 'prepared_keyword' ? 'Prepared index' : m.retrievalMethod === 'hybrid' ? 'Hybrid search' : 'Semantic search'}</span>}
                {m.customStatus && <span className="speed-chip">{m.customStatus === 'exact_match' ? 'Exact-source match' : 'Excerpt fallback'}</span>}
                {m.cached && <span className="speed-chip">Cache hit</span>}
                {typeof m.retrieved === 'number' && <small>{m.retrieved} passages</small>}
                {typeof m.firstToken === 'number' && <small>First {(m.firstToken / 1000).toFixed(2)}s</small>}
                {typeof m.latency === 'number' && <small>Total {(m.latency / 1000).toFixed(2)}s</small>}
                <span className="meta-actions">
                  <button className="icon-btn" onClick={() => onCopy(m.content, i)} aria-label="Copy answer" title="Copy answer">{copiedIndex === i ? <Check size={14} /> : <Copy size={14} />}</button>
                  {isLast && !busy && lastUserQuestion && <button className="icon-btn" onClick={() => onRetry(lastUserQuestion)} aria-label="Regenerate answer" title="Regenerate answer"><RefreshCw size={14} /></button>}
                  <button className={'icon-btn ' + (m.feedback === 'up' ? 'active' : '')} onClick={() => onFeedback(i, m.feedback === 'up' ? null : 'up')} aria-label="Helpful" title="Helpful" aria-pressed={m.feedback === 'up'}><ThumbsUp size={14} /></button>
                  <button className={'icon-btn ' + (m.feedback === 'down' ? 'active' : '')} onClick={() => onFeedback(i, m.feedback === 'down' ? null : 'down')} aria-label="Not helpful" title="Not helpful" aria-pressed={m.feedback === 'down'}><ThumbsDown size={14} /></button>
                </span>
              </div>
              {m.stages?.length > 0 && <Timeline stages={m.stages} live={false} />}
              {m.trace?.length > 0 && (
                <details className="timeline trace">
                  <summary><span>Retrieval details</span><ChevronDown size={14} className="tl-chevron" /></summary>
                  <ol>
                    {m.trace.map((t, j) => (
                      <li key={j}>
                        <span className="tl-dot" />
                        <span>
                          <b>{t.stage}</b> {t.status || ''}
                          {t.stage === 'retrieval' && <> · {t.queries?.length} queries · {t.dense_hits} dense · {t.keyword_hits} BM25 · {t.reranked ? 'Neural reranking' : 'Rank fusion'}</>}
                          {t.stage === 'generation' && typeof t.tool_calls === 'number' && <> · {t.tool_calls} extra searches</>}
                          {t.warning && <small> — {t.warning}</small>}
                          {t.feedback && <small> — {t.feedback}</small>}
                        </span>
                      </li>
                    ))}
                  </ol>
                </details>
              )}
              {isLast && !busy && (
                <div className="follow-ups">
                  <Sparkles size={13} />
                  {followUps(lastUserQuestion).slice(0, 3).map((s, k) => <button key={k} onClick={() => onSuggestion(s)}>{s}</button>)}
                </div>
              )}
            </div>
          </article>
        );
      })}
      {busy && (
        <article className="message assistant">
          <div className="avatar"><Bot size={17} /></div>
          <div className="message-body">
            <div className="message-label">DocuMind AI</div>
            {draft
              ? <div className="message-text live-text">{draft}<span className="stream-cursor" /></div>
              : <div className="thinking" role="status" aria-live="polite"><span /><span /><span /> {stage}</div>}
            <Timeline stages={stages} live />
          </div>
        </article>
      )}
    </div>
  );
}
