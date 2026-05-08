import React, { useEffect, useRef, useState } from 'react';

// Searchable ingredient picker — replaces a flat <select> with a typeahead
// that supports multi-word AND search (e.g. "cas lit" → Castle Lite).
// Pattern matches Butchery-POS-Tenant's StockCount product search.
//
// Props:
//   ingredients   — array of { id, name, unit, store_stock?, ... }
//   value         — currently selected ingredient_id (string or number)
//   onChange(ing) — called with the picked ingredient object, or { id: '' } when cleared
//   placeholder   — text when nothing is picked
//   showUnit      — append unit in the row (default true)
//   minWidth      — outer width hint
export default function IngredientPicker({
  ingredients = [], value, onChange,
  placeholder = '— Select —',
  showUnit = true,
  minWidth = 160,
}) {
  const [open, setOpen]               = useState(false);
  const [query, setQuery]             = useState('');
  const [highlighted, setHighlighted] = useState(-1);
  const wrapRef  = useRef(null);
  const inputRef = useRef(null);

  const selected = value !== '' && value != null
    ? ingredients.find(i => String(i.id) === String(value)) || null
    : null;

  // Keep the visible text in sync with the selection when the dropdown isn't open
  useEffect(() => {
    if (!open) setQuery(selected ? selected.name : '');
  }, [value, ingredients, open, selected]);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setQuery(selected ? selected.name : '');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [selected]);

  const filtered = (() => {
    const q = query.trim().toLowerCase();
    if (!q || (selected && q === selected.name.toLowerCase())) {
      return ingredients.slice(0, 20);
    }
    const words = q.split(/\s+/).filter(Boolean);
    return ingredients
      .filter(i => words.every(w => i.name.toLowerCase().includes(w)))
      .slice(0, 20);
  })();

  const pick = (ing) => {
    onChange(ing);
    setQuery(ing.name);
    setOpen(false);
    setHighlighted(-1);
  };

  const clear = () => {
    onChange({ id: '' });
    setQuery('');
    setHighlighted(-1);
    inputRef.current?.focus();
    setOpen(true);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHighlighted(h => Math.min(h + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlighted(h => Math.max(h - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlighted >= 0 && filtered[highlighted]) pick(filtered[highlighted]);
      else if (filtered.length === 1) pick(filtered[0]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery(selected ? selected.name : '');
      setHighlighted(-1);
    }
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative', minWidth }}>
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true); setHighlighted(-1); }}
        onFocus={() => { setOpen(true); setHighlighted(-1); }}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        style={{ width: '100%', padding: `8px ${selected ? 28 : 12}px 8px 12px`, border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', boxSizing: 'border-box', background: '#fff' }}
      />
      {selected && (
        <button
          type="button"
          onMouseDown={(e) => { e.preventDefault(); clear(); }}
          title="Clear"
          aria-label="Clear selection"
          style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 16, padding: '2px 6px', lineHeight: 1 }}
        >×</button>
      )}
      {open && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,0.12)', maxHeight: 240, overflowY: 'auto', zIndex: 200 }}>
          {filtered.length === 0 && (
            <div style={{ padding: '12px', fontSize: 13, color: '#94a3b8', textAlign: 'center' }}>
              {query.trim() ? 'No matches' : 'No ingredients'}
            </div>
          )}
          {filtered.map((ing, idx) => {
            const active = highlighted === idx;
            return (
              <div
                key={ing.id}
                onMouseDown={(e) => { e.preventDefault(); pick(ing); }}
                onMouseEnter={() => setHighlighted(idx)}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', fontSize: 13, cursor: 'pointer', background: active ? '#f1f5f9' : 'transparent', borderBottom: idx < filtered.length - 1 ? '1px solid #f8fafc' : 'none' }}
              >
                <span style={{ fontWeight: 500, color: '#1e293b' }}>{ing.name}</span>
                {showUnit && <span style={{ color: '#64748b', fontSize: 12 }}>{ing.unit || ''}</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
