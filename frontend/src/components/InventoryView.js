import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdRefresh, MdSearch, MdWarning, MdTableChart } from 'react-icons/md';
import BinCardModal from './BinCardModal';

const API = process.env.REACT_APP_API_URL || '/api';

export default function InventoryView({ location, color, title }) {
  const [rows, setRows]       = useState([]);
  const [search, setSearch]   = useState('');
  const [loading, setLoading] = useState(true);
  const [binCard, setBinCard] = useState(null);
  const [tab, setTab]         = useState('inventory');

  // Aggregate bin card state (store only)
  const [bcRows, setBcRows]       = useState([]);
  const [bcLoading, setBcLoading] = useState(false);
  const [bcFrom, setBcFrom]       = useState('');
  const [bcTo, setBcTo]           = useState('');

  const loadBinCard = (f = bcFrom, t = bcTo) => {
    setBcLoading(true);
    const params = [`location=${location}`];
    if (f) params.push(`from=${f}`);
    if (t) params.push(`to=${t}`);
    axios.get(`${API}/stock-counts/bin-card?${params.join('&')}`)
      .then(r => setBcRows(r.data)).catch(() => {})
      .finally(() => setBcLoading(false));
  };

  const stockField = location + '_stock';

  const load = () => {
    setLoading(true);
    axios.get(`${API}/inventory${location ? `?location=${location}` : ''}`)
      .then(r => setRows(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [location]); // eslint-disable-line

  const filtered  = rows.filter(r =>
    r.name.toLowerCase().includes(search.toLowerCase()) ||
    (r.category_name || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalItems = rows.length;
  const lowStock   = rows.filter(r => r.reorder_level > 0 && r[stockField] <= r.reorder_level);
  const outOfStock = rows.filter(r => r[stockField] <= 0);

  const inputStyle = { padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, outline: 'none' };

  const tabStyle = (active) => ({
    padding: '9px 20px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 14,
    fontWeight: 700, color: active ? color : '#64748b',
    borderBottom: active ? `3px solid ${color}` : '3px solid transparent', marginBottom: -2,
  });

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#1e293b' }}>{title}</h2>
        <button onClick={tab === 'inventory' ? load : () => loadBinCard()} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 14, cursor: 'pointer', color: '#374151' }}>
          <MdRefresh /> Refresh
        </button>
      </div>

      {/* Tabs — Bin Card summary only for store */}
      {location === 'store' && (
        <div style={{ display: 'flex', borderBottom: '2px solid #e2e8f0', marginBottom: 24 }}>
          <button style={tabStyle(tab === 'inventory')} onClick={() => setTab('inventory')}>Inventory</button>
          <button style={tabStyle(tab === 'bincard')} onClick={() => { setTab('bincard'); loadBinCard(); }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><MdTableChart size={15} /> Bin Card</span>
          </button>
        </div>
      )}

      {/* ── Inventory tab ── */}
      {tab === 'inventory' && <>
        {/* Summary cards */}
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

        {/* Low stock alerts */}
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

        {/* Search */}
        <div style={{ position: 'relative', marginBottom: 20, maxWidth: 320 }}>
          <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 18 }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search ingredients..." style={{ ...inputStyle, paddingLeft: 36, width: '100%', boxSizing: 'border-box' }} />
        </div>

        <p style={{ fontSize: 12, color: '#94a3b8', marginBottom: 12 }}>Double-click any ingredient to view its bin card (stock movement history).</p>

        {/* Table */}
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
                  <tr key={row.id}
                    onDoubleClick={() => setBinCard(row)}
                    title="Double-click to view bin card"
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

        {binCard && <BinCardModal ingredient={binCard} location={location} color={color} onClose={() => setBinCard(null)} />}
      </>}

      {/* ── Bin Card summary tab (store only) ── */}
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
                    {['Ingredient', 'Unit', 'Opening Balance', 'Qty In (GRN/SIV)', 'Qty Used', 'Adjustments', 'Closing Balance'].map((h, i) => (
                      <th key={h} style={{ padding: '11px 14px', textAlign: i >= 2 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', letterSpacing: 0.5 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bcRows.length === 0 && <tr><td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No data</td></tr>}
                  {bcRows.map((row, i) => (
                    <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 600, color: '#0d1b4b' }}>{row.name}</td>
                      <td style={{ padding: '10px 14px', color: '#64748b' }}>{row.unit}</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', color: '#2563eb', fontWeight: 600 }}>{parseFloat(row.opening_balance).toFixed(3)}</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', color: '#15803d', fontWeight: 600 }}>{parseFloat(row.qty_in).toFixed(3)}</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', color: '#dc2626', fontWeight: 600 }}>{parseFloat(row.qty_used).toFixed(3)}</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', color: parseFloat(row.adjustments) >= 0 ? '#15803d' : '#dc2626', fontWeight: 600 }}>
                        {parseFloat(row.adjustments) >= 0 ? '+' : ''}{parseFloat(row.adjustments).toFixed(3)}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: parseFloat(row.closing_balance) < 0 ? '#dc2626' : color }}>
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
