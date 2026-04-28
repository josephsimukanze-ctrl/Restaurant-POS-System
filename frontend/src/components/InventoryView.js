import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdRefresh, MdSearch, MdWarning, MdClose } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

const MOVEMENT_LABELS = {
  grn:              { label: 'GRN',              color: '#10b981' },
  siv_in:           { label: 'SIV In',           color: '#3b82f6' },
  siv_out:          { label: 'SIV Out',          color: '#f97316' },
  bom_deduction:    { label: 'BOM Deduction',    color: '#ef4444' },
  opening_balance:  { label: 'Opening Balance',  color: '#8b5cf6' },
  adjustment:       { label: 'Adjustment',       color: '#64748b' },
};

function BinCardModal({ ingredient, location, color, onClose }) {
  const [movements, setMovements] = useState([]);
  const [loading, setLoading]     = useState(true);

  useEffect(() => {
    axios.get(`${API}/inventory/${ingredient.id}/movements`)
      .then(r => setMovements(r.data.filter(m => m.location === location)))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [ingredient.id, location]);

  const stockField = location + '_stock';
  let runningBalance = 0;
  const movementsWithBalance = [...movements].reverse().map(m => {
    runningBalance += m.qty;
    return { ...m, balance: runningBalance };
  }).reverse();

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div style={{ background: '#fff', borderRadius: 12, width: 700, maxHeight: '80vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
        {/* Header */}
        <div style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 17, color: '#1e293b' }}>Bin Card — {ingredient.name}</h3>
            <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>
              {location.charAt(0).toUpperCase() + location.slice(1)} · Unit: {ingredient.unit} · Current Stock: <span style={{ fontWeight: 700, color }}>{parseFloat(ingredient[stockField] || 0).toFixed(3)}</span>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
        </div>

        {/* Table */}
        <div style={{ overflowY: 'auto', flex: 1 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead style={{ position: 'sticky', top: 0, background: '#f8fafc', zIndex: 1 }}>
              <tr>
                {['Date & Time', 'Type', 'Reference', 'Qty In', 'Qty Out', 'Balance'].map(h => (
                  <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</td></tr>}
              {!loading && movementsWithBalance.length === 0 && <tr><td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No movements found</td></tr>}
              {movementsWithBalance.map((m, i) => {
                const ml = MOVEMENT_LABELS[m.movement_type] || { label: m.movement_type, color: '#64748b' };
                const isIn  = m.qty > 0;
                const isOut = m.qty < 0;
                return (
                  <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 16px', fontSize: 12, color: '#64748b' }}>
                      {new Date(m.created_at).toLocaleString()}
                    </td>
                    <td style={{ padding: '10px 16px' }}>
                      <span style={{ background: ml.color + '18', color: ml.color, padding: '2px 8px', borderRadius: 8, fontSize: 12, fontWeight: 600 }}>{ml.label}</span>
                    </td>
                    <td style={{ padding: '10px 16px', fontSize: 12, color: '#64748b' }}>
                      {m.reference_type ? `${m.reference_type} #${m.reference_id}` : m.notes || '—'}
                    </td>
                    <td style={{ padding: '10px 16px', fontSize: 13, fontWeight: 600, color: '#10b981' }}>
                      {isIn ? `+${m.qty.toFixed(3)}` : '—'}
                    </td>
                    <td style={{ padding: '10px 16px', fontSize: 13, fontWeight: 600, color: '#ef4444' }}>
                      {isOut ? `${m.qty.toFixed(3)}` : '—'}
                    </td>
                    <td style={{ padding: '10px 16px', fontSize: 13, fontWeight: 700, color }}>
                      {m.balance.toFixed(3)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function InventoryView({ location, color, title }) {
  const [rows, setRows]       = useState([]);
  const [search, setSearch]   = useState('');
  const [loading, setLoading] = useState(true);
  const [binCard, setBinCard] = useState(null);

  const stockField = location + '_stock';

  const load = () => {
    setLoading(true);
    axios.get(`${API}/inventory${location ? `?location=${location}` : ''}`)
      .then(r => setRows(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [location]);

  const filtered = rows.filter(r =>
    r.name.toLowerCase().includes(search.toLowerCase()) ||
    (r.category_name || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalItems = rows.length;
  const lowStock   = rows.filter(r => r.reorder_level > 0 && r[stockField] <= r.reorder_level);
  const outOfStock = rows.filter(r => r[stockField] <= 0);

  const inputStyle = { padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, outline: 'none' };

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#1e293b' }}>{title}</h2>
        <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 14, cursor: 'pointer', color: '#374151' }}>
          <MdRefresh /> Refresh
        </button>
      </div>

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
                  <td style={{ padding: '12px 16px', fontSize: 15, fontWeight: 700, color: isOut ? '#ef4444' : isLow ? '#f59e0b' : color }}>
                    {stock.toFixed(3)}
                  </td>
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

      {binCard && (
        <BinCardModal
          ingredient={binCard}
          location={location}
          color={color}
          onClose={() => setBinCard(null)}
        />
      )}
    </div>
  );
}
