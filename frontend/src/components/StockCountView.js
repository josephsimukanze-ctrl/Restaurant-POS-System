import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { MdSave, MdCheck, MdHistory, MdExpandMore, MdExpandLess, MdTableChart } from 'react-icons/md';
import toast from '../utils/toast';
import { MOVEMENT_META, refLabel } from './BinCardModal';

const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
const todayStr     = new Date().toISOString().slice(0, 10);

const API = process.env.REACT_APP_API_URL || '/api';

export default function StockCountView({ location, color }) {
  const [tab, setTab]             = useState('count');
  const [ingredients, setIngredients] = useState([]);
  const [counts, setCounts]       = useState({});
  const [saving, setSaving]       = useState(false);
  const [posted, setPosted]       = useState(false);
  const [history, setHistory]     = useState([]);
  const [expanded, setExpanded]   = useState(null);
  const [detail, setDetail]       = useState({});
  const [summaryMap, setSummaryMap] = useState({});

  // Bin Card tab state
  const [bcIngredient, setBcIngredient] = useState(null);
  const [bcSearch, setBcSearch]         = useState('');
  const [bcDropOpen, setBcDropOpen]     = useState(false);
  const [bcFrom, setBcFrom]             = useState(firstOfMonth);
  const [bcTo, setBcTo]                 = useState(todayStr);
  const [bcMovements, setBcMovements]   = useState([]);
  const [bcOpeningBal, setBcOpeningBal] = useState(0);
  const [bcLoading, setBcLoading]       = useState(false);
  const locationLabel = location.charAt(0).toUpperCase() + location.slice(1);
  const stockField    = location + '_stock';

  const loadSummary = () => {
    axios.get(`${API}/stock-counts/bin-card?location=${location}`)
      .then(r => {
        const map = {};
        r.data.forEach(row => { map[row.id] = row; });
        setSummaryMap(map);
      }).catch(() => {});
  };

  const loadIngredients = () => {
    axios.get(`${API}/inventory?location=${location}`)
      .then(r => {
        const ing = r.data.filter(i => i.status === 'Active');
        setIngredients(ing);
        const init = {};
        ing.forEach(i => { init[i.id] = ''; });
        setCounts(init);
      }).catch(() => {});
  };

  const loadHistory = () => {
    axios.get(`${API}/stock-counts?location=${location}`)
      .then(r => setHistory(r.data))
      .catch(() => {});
  };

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

  useEffect(() => { loadIngredients(); loadHistory(); loadSummary(); }, [location]); // eslint-disable-line

  const toggleExpand = async (id) => {
    if (expanded === id) { setExpanded(null); return; }
    setExpanded(id);
    if (!detail[id]) {
      const r = await axios.get(`${API}/stock-counts/${id}/items`).catch(() => ({ data: [] }));
      setDetail(p => ({ ...p, [id]: r.data }));
    }
  };

  const submit = async () => {
    setSaving(true);
    try {
      const items = ingredients.map(i => ({
        ingredient_id: i.id,
        physical_qty:  counts[i.id] !== '' ? parseFloat(counts[i.id]) : parseFloat(i[stockField] || 0),
      }));
      await axios.post(`${API}/stock-counts`, { location, items });
      setPosted(true);
      loadHistory();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error posting count');
    } finally { setSaving(false); }
  };

  const tabStyle = (active) => ({
    padding: '9px 20px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 14,
    fontWeight: 700, color: active ? color : '#64748b',
    borderBottom: active ? `3px solid ${color}` : '3px solid transparent',
  });

  if (posted) return (
    <div style={{ padding: 32, textAlign: 'center' }}>
      <MdCheck style={{ fontSize: 64, color: '#10b981', marginBottom: 12 }} />
      <h3 style={{ color: '#1e293b' }}>Stock Count Posted</h3>
      <p style={{ color: '#64748b' }}>{locationLabel} stock adjusted to physical count.</p>
      <button onClick={() => { setPosted(false); setCounts({}); loadIngredients(); setTab('history'); }}
        style={{ marginTop: 16, padding: '10px 24px', background: color, color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
        View History
      </button>
    </div>
  );

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>{locationLabel} Stock Count</h2>
        {tab === 'count' && (
          <button onClick={submit} disabled={saving || ingredients.length === 0}
            style={{ display: 'flex', alignItems: 'center', gap: 6, background: color, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
            <MdSave /> {saving ? 'Posting...' : 'Post Count'}
          </button>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '2px solid #e2e8f0', marginBottom: 20 }}>
        <button style={tabStyle(tab === 'count')}   onClick={() => setTab('count')}>Count</button>
        <button style={tabStyle(tab === 'history')} onClick={() => { setTab('history'); loadHistory(); }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><MdHistory size={15} /> History ({history.length})</span>
        </button>
        {location !== 'store' && (
          <button style={tabStyle(tab === 'bincard')} onClick={() => setTab('bincard')}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><MdTableChart size={15} /> Bin Card</span>
          </button>
        )}
      </div>

      {/* Count tab */}
      {tab === 'count' && (
        <>
          <p style={{ color: '#64748b', fontSize: 14, margin: '0 0 20px' }}>
            Enter the physical count for each ingredient. Leave blank to keep the system quantity.
          </p>
          <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f8fafc' }}>
                  {['Ingredient', 'Unit', 'Opening Bal.', 'Total In', 'Total Out', 'System Qty', 'Physical Count', 'Variance'].map((h, i) => (
                    <th key={h} style={{ padding: '12px 16px', textAlign: i >= 2 ? 'right' : 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ingredients.length === 0 && <tr><td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No active ingredients for {locationLabel}</td></tr>}
                {ingredients.map(ing => {
                  const systemQty   = parseFloat(ing[stockField] || 0);
                  const hasEntry    = counts[ing.id] !== '';
                  const physicalQty = hasEntry ? parseFloat(counts[ing.id] || 0) : systemQty;
                  const variance    = physicalQty - systemQty;
                  const s           = summaryMap[ing.id];
                  return (
                    <tr key={ing.id} style={{ borderBottom: '1px solid #f1f5f9', background: hasEntry && variance !== 0 ? (variance < 0 ? '#fff7ed' : '#f0fdf4') : 'transparent' }}>
                      <td style={{ padding: '10px 16px', fontWeight: 600, color: '#0d1b4b', fontSize: 14 }}>{ing.name}</td>
                      <td style={{ padding: '10px 16px', fontSize: 13, color: '#64748b' }}>{ing.unit}</td>
                      <td style={{ padding: '10px 16px', textAlign: 'right', fontSize: 13, color: '#2563eb', fontWeight: 600 }}>{s ? parseFloat(s.opening_balance).toFixed(3) : '—'}</td>
                      <td style={{ padding: '10px 16px', textAlign: 'right', fontSize: 13, color: '#15803d', fontWeight: 600 }}>{s ? parseFloat(s.qty_in).toFixed(3) : '—'}</td>
                      <td style={{ padding: '10px 16px', textAlign: 'right', fontSize: 13, color: '#dc2626', fontWeight: 600 }}>{s ? parseFloat(s.qty_used).toFixed(3) : '—'}</td>
                      <td style={{ padding: '10px 16px', textAlign: 'right', fontSize: 14, fontWeight: 500 }}>{systemQty.toFixed(3)}</td>
                      <td style={{ padding: '10px 16px' }}>
                        <input type="number" min="0" step="0.001"
                          value={counts[ing.id]}
                          onChange={e => setCounts(p => ({ ...p, [ing.id]: e.target.value }))}
                          placeholder={systemQty.toFixed(3)}
                          style={{ width: 110, padding: '7px 10px', border: `1.5px solid ${hasEntry ? color : '#e2e8f0'}`, borderRadius: 8, fontSize: 14, outline: 'none' }}
                        />
                      </td>
                      <td style={{ padding: '10px 16px', textAlign: 'right', fontSize: 14, fontWeight: 700, color: !hasEntry ? '#94a3b8' : variance < 0 ? '#dc2626' : variance > 0 ? '#16a34a' : '#64748b' }}>
                        {!hasEntry ? '—' : variance === 0 ? '✓ 0' : `${variance > 0 ? '+' : ''}${variance.toFixed(3)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* History tab */}
      {tab === 'history' && (
        <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
          {history.length === 0 && <div style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No stock count history yet</div>}
          {history.map((sc, idx) => {
            const isOpen = expanded === sc.id;
            const det    = detail[sc.id];
            const val    = parseFloat(sc.variance_value || 0);
            return (
              <div key={sc.id} style={{ borderBottom: idx < history.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                <div style={{ display: 'flex', alignItems: 'center', padding: '14px 20px', gap: 16, cursor: 'pointer' }} onClick={() => toggleExpand(sc.id)}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: '#0d1b4b' }}>{sc.count_date}</div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{sc.created_by_name || '—'} · {sc.item_count} items · {sc.variance_count} variances</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: val < 0 ? '#dc2626' : val > 0 ? '#15803d' : '#64748b' }}>
                      {val === 0 ? 'No variance' : `${val >= 0 ? '+' : ''}$${val.toFixed(2)}`}
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>variance value</div>
                  </div>
                  <span style={{ fontSize: 22, color: '#64748b' }}>{isOpen ? <MdExpandLess /> : <MdExpandMore />}</span>
                </div>
                {isOpen && (
                  <div style={{ padding: '0 20px 16px', background: '#fafafa', borderTop: '1px solid #f1f5f9' }}>
                    {!det && <div style={{ padding: '16px 0', color: '#94a3b8', fontSize: 13 }}>Loading...</div>}
                    {det && (
                      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12, fontSize: 13 }}>
                        <thead>
                          <tr>{['Ingredient', 'Unit', 'System', 'Counted', 'Variance', 'Value'].map(h => (
                            <th key={h} style={{ padding: '8px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                          ))}</tr>
                        </thead>
                        <tbody>
                          {det.filter(i => parseFloat(i.variance) !== 0).map(item => {
                            const v = parseFloat(item.variance);
                            const val = v * parseFloat(item.avg_cost || 0);
                            return (
                              <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9', background: v < 0 ? '#fff7ed' : '#f0fdf4' }}>
                                <td style={{ padding: '8px 12px', fontWeight: 600, color: '#0d1b4b' }}>{item.ingredient_name}</td>
                                <td style={{ padding: '8px 12px', color: '#64748b' }}>{item.unit}</td>
                                <td style={{ padding: '8px 12px' }}>{parseFloat(item.system_qty).toFixed(3)}</td>
                                <td style={{ padding: '8px 12px' }}>{parseFloat(item.physical_qty).toFixed(3)}</td>
                                <td style={{ padding: '8px 12px', fontWeight: 700, color: v < 0 ? '#dc2626' : '#15803d' }}>{v > 0 ? '+' : ''}{v.toFixed(3)}</td>
                                <td style={{ padding: '8px 12px', fontWeight: 700, color: val < 0 ? '#dc2626' : '#15803d' }}>{val >= 0 ? '+' : ''}${val.toFixed(2)}</td>
                              </tr>
                            );
                          })}
                          {det.filter(i => parseFloat(i.variance) === 0).length === det.length && (
                            <tr><td colSpan={6} style={{ padding: '16px', textAlign: 'center', color: '#94a3b8' }}>No variances — all counts matched system quantities</td></tr>
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {/* Bin Card tab — inline, same as Store Inventory */}
      {tab === 'bincard' && (() => {
        const inputSt = { padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, outline: 'none' };
        let running = bcOpeningBal;
        const bcRows = bcMovements.map(m => { running += m.qty; return { ...m, balance: running }; });
        const totalOut    = bcMovements.filter(m => m.qty < 0).reduce((s, m) => s + Math.abs(m.qty), 0);
        const totalInOnly = bcMovements.filter(m => m.movement_type === 'grn' || m.movement_type === 'siv_in').reduce((s, m) => s + m.qty, 0);
        const closingBal  = bcRows.length > 0 ? bcRows[bcRows.length - 1].balance : bcOpeningBal;
        const currentStock = parseFloat(bcIngredient?.[stockField] || 0);
        const terms = bcSearch.toLowerCase().split(' ').filter(Boolean);
        const matches = ingredients.filter(r =>
          terms.length === 0 || terms.every(t => r.name.toLowerCase().includes(t) || (r.category_name || '').toLowerCase().includes(t))
        );
        return (
          <div>
            {/* Controls */}
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 20 }}>
              <div style={{ position: 'relative' }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>Ingredient</div>
                <input type="text" value={bcSearch} placeholder="Type to search..." autoComplete="off"
                  onChange={e => { setBcSearch(e.target.value); setBcDropOpen(true); }}
                  onFocus={() => setBcDropOpen(true)}
                  onBlur={() => setTimeout(() => setBcDropOpen(false), 150)}
                  style={{ ...inputSt, minWidth: 240 }} />
                {bcDropOpen && matches.length > 0 && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.1)', zIndex: 100, maxHeight: 220, overflowY: 'auto', marginTop: 4 }}>
                    {matches.map(r => (
                      <div key={r.id} onMouseDown={() => { selectIngredient(r); setBcDropOpen(false); }}
                        style={{ padding: '9px 14px', cursor: 'pointer', fontSize: 13, color: '#1e293b', fontWeight: bcIngredient?.id === r.id ? 700 : 400, background: bcIngredient?.id === r.id ? '#f0fdf4' : 'transparent' }}
                        onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                        onMouseLeave={e => e.currentTarget.style.background = bcIngredient?.id === r.id ? '#f0fdf4' : 'transparent'}>
                        {r.name}
                        {r.category_name && <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 6 }}>{r.category_name}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>From</div>
                <input type="date" value={bcFrom} onChange={e => { setBcFrom(e.target.value); loadBinCard(bcIngredient, e.target.value, bcTo); }} style={inputSt} />
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>To</div>
                <input type="date" value={bcTo} onChange={e => { setBcTo(e.target.value); loadBinCard(bcIngredient, bcFrom, e.target.value); }} style={inputSt} />
              </div>
            </div>

            {bcIngredient && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 2 }}>Bin Card · {locationLabel}</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: '#0f172a' }}>{bcIngredient.name}</div>
                <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>Unit: <b>{bcIngredient.unit}</b> · Category: <b>{bcIngredient.category_name || '—'}</b></div>
              </div>
            )}

            {/* Stat cards */}
            <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
              {[
                { label: 'Opening Balance', value: bcOpeningBal.toFixed(3), c: '#1d4ed8', bg: '#eff6ff',  border: '#bfdbfe' },
                { label: 'Total In',        value: totalInOnly.toFixed(3),  c: '#10b981', bg: '#dcfce7',  border: '#86efac' },
                { label: 'Total Out',       value: totalOut.toFixed(3),     c: '#ef4444', bg: '#fee2e2',  border: '#fca5a5' },
                { label: 'Closing Balance', value: closingBal.toFixed(3),   c: color,     bg: '#fff',     border: '#e2e8f0' },
                { label: 'Current Stock',   value: currentStock.toFixed(3), c: '#64748b', bg: '#f8fafc',  border: '#e2e8f0' },
              ].map(s => (
                <div key={s.label} style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: 10, padding: '12px 18px', minWidth: 130 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: s.c, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>{s.label}</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: s.c }}>{s.value}</div>
                  <div style={{ fontSize: 11, color: s.c, opacity: 0.7, marginTop: 1 }}>{bcIngredient?.unit || '—'}</div>
                </div>
              ))}
            </div>

            {/* Table */}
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
                  {!bcIngredient && <tr><td colSpan={8} style={{ padding: '48px', textAlign: 'center', color: '#94a3b8' }}>Select an ingredient above to view its movements.</td></tr>}
                  {bcIngredient && bcLoading && <tr><td colSpan={8} style={{ padding: '48px', textAlign: 'center', color: '#94a3b8' }}>Loading movements...</td></tr>}
                  {bcIngredient && !bcLoading && <>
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
                    {bcRows.length === 0 && <tr><td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No movements in this period.</td></tr>}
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
        );
      })()}
    </div>
  );
}
