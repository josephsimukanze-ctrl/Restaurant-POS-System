import React, { useState } from 'react';
import axios from 'axios';
import { MdSearch, MdClose } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
const todayStr     = new Date().toISOString().slice(0, 10);

export const MOVEMENT_META = {
  grn:              { label: 'GRN',           color: '#10b981', bg: '#dcfce7' },
  siv_in:           { label: 'SIV In',        color: '#3b82f6', bg: '#dbeafe' },
  siv_out:          { label: 'SIV Out',       color: '#f97316', bg: '#ffedd5' },
  bom_deduction:    { label: 'BOM',           color: '#ef4444', bg: '#fee2e2' },
  opening_balance:  { label: 'Opening Bal.',  color: '#8b5cf6', bg: '#ede9fe' },
  adjustment:       { label: 'Adjustment',    color: '#0891b2', bg: '#e0f2fe' },
  consumption:      { label: 'Consumption',   color: '#dc2626', bg: '#fee2e2' },
};

export function refLabel(m) {
  if (m.reference_label) {
    if (m.reference_type === 'order_item') {
      const dest = m.table_number ? `Table ${m.table_number}` : m.guest_name ? `Room · ${m.guest_name}` : '';
      const item = m.menu_item_name ? ` · ${m.menu_item_name}` : '';
      return m.reference_label + (dest ? ` · ${dest}` : '') + item;
    }
    return m.reference_label;
  }
  return m.notes || '—';
}

export default function BinCardModal({ ingredient, location, color, onClose }) {
  const [from, setFrom]             = useState(firstOfMonth);
  const [to, setTo]                 = useState(todayStr);
  const [movements, setMovements]   = useState([]);
  const [openingBal, setOpeningBal] = useState(0);
  const [loading, setLoading]       = useState(false);
  const [searched, setSearched]     = useState(false);

  const stockField = location + '_stock';
  const locLabel   = location.charAt(0).toUpperCase() + location.slice(1);

  const handleShow = () => {
    setLoading(true);
    setSearched(true);
    axios.get(`${API}/inventory/${ingredient.id}/movements?location=${location}&from=${from}&to=${to}`)
      .then(r => { setMovements(r.data.rows || []); setOpeningBal(parseFloat(r.data.opening_balance || 0)); })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  let running = openingBal;
  const rows = movements.map(m => { running += m.qty; return { ...m, balance: running }; });

  const totalOut    = movements.filter(m => m.qty < 0).reduce((s, m) => s + Math.abs(m.qty), 0);
  const totalInOnly = movements.filter(m => m.movement_type === 'grn' || m.movement_type === 'siv_in').reduce((s, m) => s + m.qty, 0);
  const closingBal  = rows.length > 0 ? rows[rows.length - 1].balance : openingBal;
  const currentStock = parseFloat(ingredient[stockField] || 0);

  const inputStyle = { padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, outline: 'none' };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: '#fff', borderRadius: 14, width: '92vw', maxWidth: 980, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.25)' }}>

        {/* Header */}
        <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 }}>Bin Card · {locLabel}</div>
              <h2 style={{ margin: 0, fontSize: 20, color: '#0f172a', fontWeight: 800 }}>{ingredient.name}</h2>
              <div style={{ fontSize: 13, color: '#64748b', marginTop: 3 }}>Unit: <b>{ingredient.unit}</b> · Category: <b>{ingredient.category_name || '—'}</b></div>
            </div>
            <button onClick={onClose} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, width: 36, height: 36, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: 20, flexShrink: 0 }}><MdClose /></button>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>From</div>
              <input type="date" value={from} onChange={e => setFrom(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>To</div>
              <input type="date" value={to} onChange={e => setTo(e.target.value)} style={inputStyle} />
            </div>
            <button onClick={handleShow} disabled={loading}
              style={{ display: 'flex', alignItems: 'center', gap: 6, background: loading ? '#94a3b8' : color, border: 'none', borderRadius: 8, padding: '8px 20px', color: '#fff', fontSize: 13, fontWeight: 700, cursor: loading ? 'not-allowed' : 'pointer' }}>
              <MdSearch /> {loading ? 'Loading…' : 'Show'}
            </button>
          </div>
        </div>

        {/* Stat cards */}
        {searched && !loading && (
          <div style={{ display: 'flex', gap: 12, padding: '16px 24px', flexWrap: 'wrap', borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
            {[
              { label: 'Opening Balance', value: openingBal.toFixed(3),  c: '#1d4ed8', bg: '#eff6ff',  border: '#bfdbfe' },
              { label: 'Total In',        value: totalInOnly.toFixed(3), c: '#10b981', bg: '#dcfce7',  border: '#86efac' },
              { label: 'Total Out',       value: totalOut.toFixed(3),    c: '#ef4444', bg: '#fee2e2',  border: '#fca5a5' },
              { label: 'Closing Balance', value: closingBal.toFixed(3),  c: color,     bg: '#fff',     border: '#e2e8f0' },
            ].map(s => (
              <div key={s.label} style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: 10, padding: '12px 18px', minWidth: 130 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: s.c, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>{s.label}</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: s.c }}>{s.value}</div>
                <div style={{ fontSize: 11, color: s.c, opacity: 0.7, marginTop: 1 }}>{ingredient.unit}</div>
              </div>
            ))}
            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 18px', minWidth: 130 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>Current Stock</div>
              <div style={{ fontSize: 20, fontWeight: 800, color }}>{currentStock.toFixed(3)}</div>
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>{ingredient.unit}</div>
            </div>
          </div>
        )}

        {/* Table */}
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {!searched && <div style={{ padding: '48px', textAlign: 'center', color: '#94a3b8' }}>Select a date range and click <b>Show</b> to load movements.</div>}
          {searched && loading && <div style={{ padding: '48px', textAlign: 'center', color: '#94a3b8' }}>Loading movements...</div>}
          {searched && !loading && (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                <tr style={{ background: '#1e293b' }}>
                  {['#', 'Date', 'Time', 'Type', 'Reference / Details', 'In', 'Out', 'Balance'].map((h, i) => (
                    <th key={h} style={{ padding: '11px 14px', textAlign: i >= 5 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr style={{ background: '#eff6ff', borderBottom: '1px solid #dbeafe' }}>
                  <td style={{ padding: '10px 14px', color: '#9ca3af', fontSize: 11 }}>—</td>
                  <td style={{ padding: '10px 14px', color: '#374151', whiteSpace: 'nowrap' }}>{new Date(from).toLocaleDateString()}</td>
                  <td style={{ padding: '10px 14px', color: '#9ca3af' }}>—</td>
                  <td style={{ padding: '10px 14px' }}><span style={{ background: '#dbeafe', color: '#1d4ed8', padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>Opening Bal.</span></td>
                  <td style={{ padding: '10px 14px', color: '#6b7280' }}>—</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: '#10b981' }}>{openingBal > 0 ? openingBal.toFixed(3) : '—'}</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', color: '#9ca3af' }}>—</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: '#1d4ed8' }}>{openingBal.toFixed(3)}</td>
                </tr>
                {rows.length === 0 && <tr><td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No movements in this period.</td></tr>}
                {rows.map((m, i) => {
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
              </tbody>
              {rows.length > 0 && (
                <tfoot>
                  <tr style={{ background: '#1e293b', borderTop: '2px solid #334155' }}>
                    <td colSpan={5} style={{ padding: '12px 14px', fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>Totals · {rows.length} movement{rows.length !== 1 ? 's' : ''}</td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#10b981', fontFamily: 'monospace' }}>{totalInOnly.toFixed(3)}</td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#ef4444', fontFamily: 'monospace' }}>{totalOut.toFixed(3)}</td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color, fontFamily: 'monospace' }}>{closingBal.toFixed(3)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
