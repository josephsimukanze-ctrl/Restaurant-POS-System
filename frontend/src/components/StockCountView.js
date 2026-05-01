import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdSave, MdCheck, MdHistory, MdExpandMore, MdExpandLess, MdTableChart } from 'react-icons/md';
import toast from '../utils/toast';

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
  const [binCard, setBinCard]     = useState([]);
  const [bcLoading, setBcLoading] = useState(false);
  const [bcFrom, setBcFrom]       = useState('');
  const [bcTo, setBcTo]           = useState('');
  const locationLabel = location.charAt(0).toUpperCase() + location.slice(1);
  const stockField    = location + '_stock';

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

  useEffect(() => { loadIngredients(); loadHistory(); }, [location]); // eslint-disable-line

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

  const loadBinCard = (f = bcFrom, t = bcTo) => {
    setBcLoading(true);
    const params = [`location=${location}`];
    if (f) params.push(`from=${f}`);
    if (t) params.push(`to=${t}`);
    axios.get(`${API}/stock-counts/bin-card?${params.join('&')}`)
      .then(r => setBinCard(r.data)).catch(() => {})
      .finally(() => setBcLoading(false));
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
        <button style={tabStyle(tab === 'bincard')} onClick={() => { setTab('bincard'); loadBinCard(); }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><MdTableChart size={15} /> Bin Card</span>
        </button>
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
                  {['Ingredient', 'Unit', 'System Qty', 'Physical Count', 'Variance'].map(h => (
                    <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ingredients.length === 0 && <tr><td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No active ingredients for {locationLabel}</td></tr>}
                {ingredients.map(ing => {
                  const systemQty   = parseFloat(ing[stockField] || 0);
                  const hasEntry    = counts[ing.id] !== '';
                  const physicalQty = hasEntry ? parseFloat(counts[ing.id] || 0) : systemQty;
                  const variance    = physicalQty - systemQty;
                  return (
                    <tr key={ing.id} style={{ borderBottom: '1px solid #f1f5f9', background: hasEntry && variance !== 0 ? (variance < 0 ? '#fff7ed' : '#f0fdf4') : 'transparent' }}>
                      <td style={{ padding: '10px 16px', fontWeight: 600, color: '#0d1b4b', fontSize: 14 }}>{ing.name}</td>
                      <td style={{ padding: '10px 16px', fontSize: 13, color: '#64748b' }}>{ing.unit}</td>
                      <td style={{ padding: '10px 16px', fontSize: 14, fontWeight: 500 }}>{systemQty.toFixed(3)}</td>
                      <td style={{ padding: '10px 16px' }}>
                        <input type="number" min="0" step="0.001"
                          value={counts[ing.id]}
                          onChange={e => setCounts(p => ({ ...p, [ing.id]: e.target.value }))}
                          placeholder={systemQty.toFixed(3)}
                          style={{ width: 110, padding: '7px 10px', border: `1.5px solid ${hasEntry ? color : '#e2e8f0'}`, borderRadius: 8, fontSize: 14, outline: 'none' }}
                        />
                      </td>
                      <td style={{ padding: '10px 16px', fontSize: 14, fontWeight: 700, color: !hasEntry ? '#94a3b8' : variance < 0 ? '#dc2626' : variance > 0 ? '#16a34a' : '#64748b' }}>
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
      {/* Bin Card tab */}
      {tab === 'bincard' && (
        <>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 16, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>Date:</span>
            <input type="date" value={bcFrom} onChange={e => { setBcFrom(e.target.value); loadBinCard(e.target.value, bcTo); }}
              style={{ padding: '7px 10px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none' }} />
            <span style={{ color: '#94a3b8' }}>to</span>
            <input type="date" value={bcTo} onChange={e => { setBcTo(e.target.value); loadBinCard(bcFrom, e.target.value); }}
              style={{ padding: '7px 10px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none' }} />
            <button onClick={() => { setBcFrom(''); setBcTo(''); loadBinCard('', ''); }}
              style={{ padding: '7px 12px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
              All Time
            </button>
          </div>
          <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
            {bcLoading && <div style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</div>}
            {!bcLoading && (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#1e293b' }}>
                    {['Ingredient', 'Unit', 'Opening Balance', 'Qty In (SIV)', 'Qty Used', 'Adjustments', 'Closing Balance'].map((h, i) => (
                      <th key={h} style={{ padding: '11px 14px', textAlign: i >= 2 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', letterSpacing: 0.5 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {binCard.length === 0 && <tr><td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No data</td></tr>}
                  {binCard.map((row, i) => (
                    <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 600, color: '#0d1b4b' }}>{row.name}</td>
                      <td style={{ padding: '10px 14px', color: '#64748b' }}>{row.unit}</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', color: '#2563eb', fontWeight: 600 }}>{parseFloat(row.opening_balance).toFixed(3)}</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', color: '#15803d', fontWeight: 600 }}>{parseFloat(row.qty_in).toFixed(3)}</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', color: '#dc2626', fontWeight: 600 }}>{parseFloat(row.qty_used).toFixed(3)}</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', color: parseFloat(row.adjustments) >= 0 ? '#15803d' : '#dc2626', fontWeight: 600 }}>
                        {parseFloat(row.adjustments) >= 0 ? '+' : ''}{parseFloat(row.adjustments).toFixed(3)}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: parseFloat(row.closing_balance) < 0 ? '#dc2626' : '#0d1b4b' }}>
                        {parseFloat(row.closing_balance).toFixed(3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
