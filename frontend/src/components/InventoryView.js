import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { MdRefresh, MdSearch, MdWarning } from 'react-icons/md';
import { MOVEMENT_META, refLabel } from './BinCardModal';

const API = process.env.REACT_APP_API_URL || '/api';

const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
const todayStr     = new Date().toISOString().slice(0, 10);

export default function InventoryView({ location, color, title }) {
  const [rows, setRows]       = useState([]);
  const [search, setSearch]   = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab]         = useState('inventory');

  // Bin Card tab state
  const [bcIngredient, setBcIngredient] = useState(null);
  const [bcFrom, setBcFrom]             = useState(firstOfMonth);
  const [bcTo, setBcTo]                 = useState(todayStr);
  const [bcMovements, setBcMovements]   = useState([]);
  const [bcOpeningBal, setBcOpeningBal] = useState(0);
  const [bcLoading, setBcLoading]       = useState(false);
  const [bcSearch, setBcSearch]         = useState('');
  const [bcDropOpen, setBcDropOpen]     = useState(false);

  const stockField = location + '_stock';

  const load = () => {
    setLoading(true);
    axios.get(`${API}/inventory${location ? `?location=${location}` : ''}`)
      .then(r => setRows(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [location]); // eslint-disable-line

  const loadBinCard = useCallback((ingredient, from, to) => {
    if (!ingredient) return;
    setBcLoading(true);
    axios.get(`${API}/inventory/${ingredient.id}/movements?location=${location}&from=${from}&to=${to}`)
      .then(r => { setBcMovements(r.data.rows || []); setBcOpeningBal(parseFloat(r.data.opening_balance || 0)); })
      .catch(() => {})
      .finally(() => setBcLoading(false));
  }, [location]);

  const selectIngredient = (ingredient) => {
    setBcIngredient(ingredient);
    setBcSearch(ingredient.name);
    setBcMovements([]);
    setBcOpeningBal(0);
    loadBinCard(ingredient, bcFrom, bcTo);
  };

  const handleDoubleClick = (row) => {
    setTab('bincard');
    selectIngredient(row);
  };

  const filtered   = rows.filter(r =>
    r.name.toLowerCase().includes(search.toLowerCase()) ||
    (r.category_name || '').toLowerCase().includes(search.toLowerCase())
  );
  const totalItems = rows.length;
  const lowStock   = rows.filter(r => r.reorder_level > 0 && r[stockField] <= r.reorder_level);
  const outOfStock = rows.filter(r => r[stockField] <= 0);

  // Bin card computed values
  let running = bcOpeningBal;
  const bcRows = bcMovements.map(m => { running += m.qty; return { ...m, balance: running }; });
  const totalOut    = bcMovements.filter(m => m.qty < 0).reduce((s, m) => s + Math.abs(m.qty), 0);
  const totalInOnly = bcMovements.filter(m => m.movement_type === 'grn' || m.movement_type === 'siv_in').reduce((s, m) => s + m.qty, 0);
  const closingBal  = bcRows.length > 0 ? bcRows[bcRows.length - 1].balance : bcOpeningBal;
  const currentStock = parseFloat(bcIngredient?.[stockField] || 0);

  const inputStyle = { padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, outline: 'none' };
  const tabStyle = (active) => ({
    padding: '9px 20px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 14,
    fontWeight: 700, color: active ? color : '#64748b',
    borderBottom: active ? `3px solid ${color}` : '3px solid transparent', marginBottom: -2,
  });

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#1e293b' }}>{title}</h2>
        <button onClick={() => tab === 'inventory' ? load() : loadBinCard(bcIngredient, bcFrom, bcTo)}
          style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 14, cursor: 'pointer', color: '#374151' }}>
          <MdRefresh /> Refresh
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '2px solid #e2e8f0', marginBottom: 24 }}>
        <button style={tabStyle(tab === 'inventory')} onClick={() => setTab('inventory')}>Inventory</button>
        <button style={tabStyle(tab === 'bincard')}   onClick={() => setTab('bincard')}>Bin Card</button>
      </div>

      {/* ── Inventory tab ── */}
      {tab === 'inventory' && <>
        <div style={{ display: 'flex', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
          {[
            { label: 'Total Ingredients', value: totalItems,        color: '#374151' },
            { label: 'Low Stock',         value: lowStock.length,   color: '#f59e0b' },
            { label: 'Out of Stock',      value: outOfStock.length, color: '#ef4444' },
          ].map(s => (
            <div key={s.label} style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minWidth: 140 }}>
              <div style={{ fontSize: 26, fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>{s.label}</div>
            </div>
          ))}
        </div>

        {lowStock.length > 0 && (
          <div style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10, padding: '12px 16px', marginBottom: 20, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <MdWarning style={{ color: '#f97316', fontSize: 20, flexShrink: 0, marginTop: 1 }} />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#c2410c', marginBottom: 4 }}>Low Stock Alert</div>
              <div style={{ fontSize: 13, color: '#9a3412' }}>
                {lowStock.map(r => `${r.name} (${parseFloat(r[stockField] || 0).toFixed(2)} ${r.unit})`).join(' · ')}
              </div>
            </div>
          </div>
        )}

        <div style={{ position: 'relative', marginBottom: 20, maxWidth: 320 }}>
          <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 18 }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search ingredients..."
            style={{ ...inputStyle, paddingLeft: 36, width: '100%', boxSizing: 'border-box' }} />
        </div>

        <p style={{ fontSize: 12, color: '#94a3b8', marginBottom: 12 }}>Double-click any ingredient to view its bin card.</p>

        <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8fafc' }}>
                {['Ingredient', 'Category', 'Unit', 'Stock on Hand', 'Avg Cost', 'Stock Value', 'Reorder Level', 'Status'].map(h => (
                  <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</td></tr>}
              {!loading && filtered.length === 0 && <tr><td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No ingredients found</td></tr>}
              {filtered.map(row => {
                const stock   = parseFloat(row[stockField] || 0);
                const avgCost = parseFloat(row.avg_cost || 0);
                const value   = stock * avgCost;
                const isOut   = stock <= 0;
                const isLow   = !isOut && row.reorder_level > 0 && stock <= row.reorder_level;
                return (
                  <tr key={row.id} onDoubleClick={() => handleDoubleClick(row)} title="Double-click to view bin card"
                    style={{ borderBottom: '1px solid #f1f5f9', background: isOut ? '#fff1f2' : isLow ? '#fff7ed' : 'transparent', cursor: 'pointer' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: '#1e293b', fontSize: 14 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {row.name}
                        {isOut && <span style={{ fontSize: 10, background: '#fee2e2', color: '#dc2626', padding: '2px 7px', borderRadius: 10, fontWeight: 700 }}>OUT</span>}
                        {isLow && <span style={{ fontSize: 10, background: '#fef3c7', color: '#b45309', padding: '2px 7px', borderRadius: 10, fontWeight: 700 }}>LOW</span>}
                      </div>
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: 13, color: '#64748b' }}>{row.category_name || '—'}</td>
                    <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.unit}</td>
                    <td style={{ padding: '12px 16px', fontSize: 15, fontWeight: 700, color: isOut ? '#ef4444' : isLow ? '#f59e0b' : color }}>{stock.toFixed(3)}</td>
                    <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>${avgCost.toFixed(4)}</td>
                    <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 600, color: '#374151' }}>${value.toFixed(2)}</td>
                    <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.reorder_level > 0 ? row.reorder_level : '—'}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{ background: row.status === 'Active' ? '#dcfce7' : '#f1f5f9', color: row.status === 'Active' ? '#16a34a' : '#64748b', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                        {row.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {filtered.length > 0 && (
              <tfoot>
                <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                  <td colSpan={5} style={{ padding: '12px 16px', fontSize: 13, fontWeight: 700, color: '#374151' }}>Total Stock Value</td>
                  <td style={{ padding: '12px 16px', fontSize: 15, fontWeight: 800, color }}>
                    ${filtered.reduce((s, r) => s + parseFloat(r[stockField] || 0) * parseFloat(r.avg_cost || 0), 0).toFixed(2)}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </>}

      {/* ── Bin Card tab ── */}
      {tab === 'bincard' && (
        <div>
          {/* Controls */}
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 20 }}>
            <div style={{ position: 'relative' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>Ingredient</div>
              <input
                type="text"
                value={bcSearch}
                placeholder="Type to search..."
                autoComplete="off"
                onChange={e => { setBcSearch(e.target.value); setBcDropOpen(true); }}
                onFocus={() => setBcDropOpen(true)}
                onBlur={() => setTimeout(() => setBcDropOpen(false), 150)}
                style={{ ...inputStyle, minWidth: 240 }}
              />
              {bcDropOpen && (() => {
                const terms = bcSearch.toLowerCase().split(' ').filter(Boolean);
                const matches = rows.filter(r =>
                  terms.length === 0 ||
                  terms.every(t => r.name.toLowerCase().includes(t) || (r.category_name || '').toLowerCase().includes(t))
                );
                return matches.length > 0 ? (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.1)', zIndex: 100, maxHeight: 220, overflowY: 'auto', marginTop: 4 }}>
                    {matches.map(r => (
                      <div key={r.id}
                        onMouseDown={() => { selectIngredient(r); setBcSearch(r.name); setBcDropOpen(false); }}
                        style={{ padding: '9px 14px', cursor: 'pointer', fontSize: 13, color: '#1e293b', fontWeight: bcIngredient?.id === r.id ? 700 : 400, background: bcIngredient?.id === r.id ? '#f0fdf4' : 'transparent' }}
                        onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                        onMouseLeave={e => e.currentTarget.style.background = bcIngredient?.id === r.id ? '#f0fdf4' : 'transparent'}>
                        {r.name}
                        {r.category_name && <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 6 }}>{r.category_name}</span>}
                      </div>
                    ))}
                  </div>
                ) : null;
              })()}
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>From</div>
              <input type="date" value={bcFrom} onChange={e => { setBcFrom(e.target.value); loadBinCard(bcIngredient, e.target.value, bcTo); }} style={inputStyle} />
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>To</div>
              <input type="date" value={bcTo} onChange={e => { setBcTo(e.target.value); loadBinCard(bcIngredient, bcFrom, e.target.value); }} style={inputStyle} />
            </div>
          </div>

          {/* Ingredient header */}
          {bcIngredient && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 2 }}>Bin Card · {location.charAt(0).toUpperCase() + location.slice(1)}</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#0f172a' }}>{bcIngredient.name}</div>
              <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>Unit: <b>{bcIngredient.unit}</b> · Category: <b>{bcIngredient.category_name || '—'}</b></div>
            </div>
          )}

          {/* Stat cards — always visible */}
          <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
            {[
              { label: 'Opening Balance', value: bcOpeningBal.toFixed(3),  c: '#1d4ed8', bg: '#eff6ff',  border: '#bfdbfe' },
              { label: 'Total In',        value: totalInOnly.toFixed(3),   c: '#10b981', bg: '#dcfce7',  border: '#86efac' },
              { label: 'Total Out',       value: totalOut.toFixed(3),      c: '#ef4444', bg: '#fee2e2',  border: '#fca5a5' },
              { label: 'Closing Balance', value: closingBal.toFixed(3),    c: color,     bg: '#fff',     border: '#e2e8f0' },
              { label: 'Current Stock',   value: currentStock.toFixed(3),  c: '#64748b', bg: '#f8fafc',  border: '#e2e8f0' },
            ].map(s => (
              <div key={s.label} style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: 10, padding: '12px 18px', minWidth: 130 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: s.c, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>{s.label}</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: s.c }}>{s.value}</div>
                <div style={{ fontSize: 11, color: s.c, opacity: 0.7, marginTop: 1 }}>{bcIngredient?.unit || '—'}</div>
              </div>
            ))}
          </div>

          {/* Table — always visible */}
          <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                <tr style={{ background: '#1e293b' }}>
                  {['#', 'Date', 'Time', 'Type', 'Reference / Details', 'In', 'Out', 'Balance'].map((h, i) => (
                    <th key={h} style={{ padding: '11px 14px', textAlign: i >= 5 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!bcIngredient && (
                  <tr><td colSpan={8} style={{ padding: '48px', textAlign: 'center', color: '#94a3b8' }}>Select an ingredient above to view its movements.</td></tr>
                )}
                {bcIngredient && bcLoading && (
                  <tr><td colSpan={8} style={{ padding: '48px', textAlign: 'center', color: '#94a3b8' }}>Loading movements...</td></tr>
                )}
                {bcIngredient && !bcLoading && <>
                  {/* Opening balance row */}
                  <tr style={{ background: '#eff6ff', borderBottom: '1px solid #dbeafe' }}>
                    <td style={{ padding: '10px 14px', color: '#9ca3af', fontSize: 11 }}>—</td>
                    <td style={{ padding: '10px 14px', color: '#374151', whiteSpace: 'nowrap' }}>{new Date(bcFrom).toLocaleDateString()}</td>
                    <td style={{ padding: '10px 14px', color: '#9ca3af' }}>—</td>
                    <td style={{ padding: '10px 14px' }}><span style={{ background: '#dbeafe', color: '#1d4ed8', padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>Opening Bal.</span></td>
                    <td style={{ padding: '10px 14px', color: '#6b7280' }}>—</td>
                    <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: '#10b981' }}>{bcOpeningBal > 0 ? bcOpeningBal.toFixed(3) : '—'}</td>
                    <td style={{ padding: '10px 14px', textAlign: 'right', color: '#9ca3af' }}>—</td>
                    <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: '#1d4ed8' }}>{bcOpeningBal.toFixed(3)}</td>
                  </tr>
                  {bcRows.length === 0 && (
                    <tr><td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No movements in this period.</td></tr>
                  )}
                  {bcRows.map((m, i) => {
                    const meta = MOVEMENT_META[m.movement_type] || { label: m.movement_type, color: '#64748b', bg: '#f1f5f9' };
                    const isIn = m.qty > 0;
                    return (
                      <tr key={m.id} style={{ background: i % 2 === 0 ? '#fff' : '#f8fafc', borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 14px', color: '#94a3b8', fontSize: 11, fontWeight: 600 }}>{i + 1}</td>
                        <td style={{ padding: '10px 14px', color: '#475569', whiteSpace: 'nowrap' }}>{new Date(m.created_at + 'Z').toLocaleDateString()}</td>
                        <td style={{ padding: '10px 14px', color: '#94a3b8', fontSize: 12, whiteSpace: 'nowrap' }}>{new Date(m.created_at + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                        <td style={{ padding: '10px 14px' }}><span style={{ background: meta.bg, color: meta.color, padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>{meta.label}</span></td>
                        <td style={{ padding: '10px 14px', color: '#374151', maxWidth: 260 }}>
                          <div style={{ fontWeight: 600, color: '#1e293b' }}>{refLabel(m)}</div>
                          {m.notes && m.movement_type !== 'opening_balance' && <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>{m.notes}</div>}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: '#10b981', fontFamily: 'monospace' }}>{isIn ? m.qty.toFixed(3) : '—'}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: '#ef4444', fontFamily: 'monospace' }}>{!isIn ? Math.abs(m.qty).toFixed(3) : '—'}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: m.balance < 0 ? '#ef4444' : color, fontFamily: 'monospace' }}>{m.balance.toFixed(3)}</td>
                      </tr>
                    );
                  })}
                </>}
              </tbody>
              {bcIngredient && !bcLoading && bcRows.length > 0 && (
                <tfoot>
                  <tr style={{ background: '#1e293b', borderTop: '2px solid #334155' }}>
                    <td colSpan={5} style={{ padding: '12px 14px', fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>Totals · {bcRows.length} movement{bcRows.length !== 1 ? 's' : ''}</td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#10b981', fontFamily: 'monospace' }}>{totalInOnly.toFixed(3)}</td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#ef4444', fontFamily: 'monospace' }}>{totalOut.toFixed(3)}</td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color, fontFamily: 'monospace' }}>{closingBal.toFixed(3)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
