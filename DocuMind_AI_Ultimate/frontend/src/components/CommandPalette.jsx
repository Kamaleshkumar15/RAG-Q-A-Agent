import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, CornerDownLeft } from 'lucide-react';

export default function CommandPalette({ open, onClose, groups }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (open) { setQuery(''); setActive(0); setTimeout(() => inputRef.current?.focus(), 0); }
  }, [open]);

  const flat = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = [];
    for (const g of groups) {
      const items = g.items.filter(it => !q || it.label.toLowerCase().includes(q) || (it.desc || '').toLowerCase().includes(q));
      if (items.length) out.push({ name: g.name, items });
    }
    return out;
  }, [groups, query]);

  const flatItems = useMemo(() => flat.flatMap(g => g.items), [flat]);
  useEffect(() => { if (active >= flatItems.length) setActive(0); }, [flatItems.length, active]);
  useEffect(() => { if (open) listRef.current?.querySelector?.('.palette-item.active')?.scrollIntoView({ block: 'nearest' }); }, [active, open]);

  if (!open) return null;

  const run = item => { onClose(); item.run(); };

  const onKeyDown = e => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => flatItems.length ? (a + 1) % flatItems.length : 0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => flatItems.length ? (a - 1 + flatItems.length) % flatItems.length : 0); }
    else if (e.key === 'Enter') { e.preventDefault(); const item = flatItems[active]; if (item) run(item); }
  };

  let cursor = -1;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette" onClick={e => e.stopPropagation()} onKeyDown={onKeyDown}>
        <div className="palette-input">
          <Search size={17} />
          <input ref={inputRef} placeholder="Search commands, modes and conversations…" aria-label="Search commands" value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        <div className="palette-list" ref={listRef}>
          {flat.length === 0 && <div className="palette-empty">No matching commands.</div>}
          {flat.map(g => (
            <div key={g.name} className="palette-group">
              <div className="palette-group-label">{g.name}</div>
              {g.items.map(item => {
                cursor += 1;
                const idx = cursor;
                return (
                  <button key={item.id} className={'palette-item ' + (idx === active ? 'active' : '')} onMouseEnter={() => setActive(idx)} onClick={() => run(item)}>
                    <span className="palette-icon">{item.icon}</span>
                    <span className="palette-copy"><b>{item.label}</b>{item.desc && <small>{item.desc}</small>}</span>
                    {idx === active && <CornerDownLeft size={14} />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="palette-foot"><span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>Enter</kbd> run</span><span><kbd>Esc</kbd> close</span></div>
      </div>
    </div>
  );
}
