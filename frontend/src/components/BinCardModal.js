import React, { useState } from 'react';
import axios from 'axios';
import { MdSearch, MdClose } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
const todayStr     = new Date().toISOString().slice(0, 10);

// ── UNIFIED PALETTE ─────────────────────────────────────────────────────
const C = {
  primary:    '#0F766E',
  primaryDk:  '#115E59',
  textMain:   '#0F172A',
  textMuted:  '#64748B',
  textLight:  '#94A3B8',
  textFaint:  '#CBD5E1',
  bgApp:      '#F1F5F9',
  bgRow:      '#F8FAFC',
  border:     '#E2E8F0',
  borderSoft: '#F1F5F9',
  success:    '#059669',
  successBg:  '#ECFDF5',
  successBdr: '#A7F3D0',
  warning:    '#D97706',
  warningBg:  '#FEF3C7',
  warningBdr: '#FDE68A',
  danger:     '#DC2626',
  dangerBg:   '#FEF2F2',
  dangerBdr:  '#FECACA',
  blue:       '#2563EB',
  blueBg:     '#EFF6FF',
  blueBdr:    '#BFDBFE',
  purple:     '#7C3AED',
  purpleBg:   '#EDE9FE',
  cyan:       '#0891B2',
  cyanBg:     '#E0F2FE',
};

// ── MOVEMENT TYPE META ─────────────────────────────────────────────────
// Semantic colors matching the rest of the app — movement types use
// distinct hues (green=in, blue=transfer, orange=out, red=consumption, etc.)
export const MOVEMENT_META = {
  grn:             { label: 'GRN',          color: C.success, bg: C.successBg },
  siv_in:          { label: 'SIV In',       color: C.blue,    bg: C.blueBg    },
  siv_out:         { label: 'SIV Out',      color: C.warning, bg: C.warningBg },
  bom_deduction:   { label: 'BOM',          color: C.danger,  bg: C.dangerBg  },
  opening_balance: { label: 'Opening Bal.', color: C.primary, bg: C.successBg },
  adjustment:      { label: 'Adjustment',   color: C.cyan,    bg: C.cyanBg    },
  consumption:     { label: 'Consumption',  color: C.danger,  bg: C.dangerBg  },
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

// Column widths — 8 columns
const BC_COLS = {
  num:     40,
  date:    100,
  time:    80,
  type:    120,
  ref:     'auto',
  in:      100,
  out:     100,
  balance: 110,
};

export default function BinCardModal({ ingredient, location, color, onClose }) {
  const [from, setFrom]             = useState(firstOfMonth);
  const [to, setTo]                 = useState(todayStr);
  const [movements, setMovements]   = useState([]);
  const [openingBal, setOpeningBal] = useState(0);
  const [loading, setLoading]       = useState(false);
  const [searched, setSearched]     = useState(false);

  const stockField = location + '_stock';
  const locLabel   = location.charAt(0).toUpperCase() + location.slice(1);
  const accent     = color || C.primary;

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

  const inputStyle = {
    height: 40, boxSizing: 'border-box',
    padding: '0 12px',
    border: `1.5px solid ${C.border}`,
    borderRadius: 8, fontSize: 13, outline: 'none',
    background: '#fff', color: C.textMain,
  };

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'rgba(15,23,42,0.6)',
      backdropFilter: 'blur(2px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: 20,
      fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
    }}>
      <div style={{
        background: '#fff', borderRadius: 16,
        width: '92vw', maxWidth: 1000, maxHeight: '92vh',
        display: 'flex', flexDirection: 'column',
        boxShadow: '0 24px 80px rgba(0,0,0,0.30)',
      }}>

        {/* Header */}
        <div style={{ padding: '22px 26px 18px', borderBottom: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: accent, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 }}>
                Bin Card · {locLabel}
              </div>
              <h2 style={{ margin: 0, fontSize: 22, color: C.textMain, fontWeight: 800, letterSpacing: '-0.02em' }}>
                {ingredient.name}
              </h2>
              <div style={{ fontSize: 13, color: C.textMuted, marginTop: 3 }}>
                Unit: <b style={{ color: C.textMain }}>{ingredient.unit}</b> · Category: <b style={{ color: C.textMain }}>{ingredient.category_name || '—'}</b>
              </div>
            </div>
            <button
              onClick={onClose}
              style={{
                background: C.bgApp, border: 'none', borderRadius: 10,
                width: 38, height: 38, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: C.textMuted, fontSize: 20, flexShrink: 0,
                transition: 'all 0.15s',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = '#E2E8F0'; e.currentTarget.style.color = C.textMain; }}
              onMouseLeave={e => { e.currentTarget.style.background = C.bgApp; e.currentTarget.style.color = C.textMuted; }}
            >
              <MdClose />
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: C.textMuted, marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.04em' }}>From</div>
              <input type="date" value={from} onChange={e => setFrom(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: C.textMuted, marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.04em' }}>To</div>
              <input type="date" value={to} onChange={e => setTo(e.target.value)} style={inputStyle} />
            </div>
            <button
              onClick={handleShow}
              disabled={loading}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                background: loading ? C.textLight : accent,
                border: 'none', borderRadius: 8, padding: '0 22px', height: 40,
                color: '#fff', fontSize: 13.5, fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer',
                boxShadow: loading ? 'none' : '0 4px 12px rgba(15,118,110,0.25)',
                transition: 'all 0.15s',
              }}
              onMouseEnter={e => { if (!loading) e.currentTarget.style.background = C.primaryDk; }}
              onMouseLeave={e => { if (!loading) e.currentTarget.style.background = accent; }}
            >
              <MdSearch /> {loading ? 'Loading…' : 'Show'}
            </button>
          </div>
        </div>

        {/* Stat cards */}
        {searched && !loading && (
          <div style={{ display: 'flex', gap: 12, padding: '18px 26px', flexWrap: 'wrap', borderBottom: `1px solid ${C.border}`, background: C.bgRow }}>
            {[
              { label: 'Opening Balance', value: openingBal.toFixed(3),  c: C.blue },
              { label: 'Total In',        value: totalInOnly.toFixed(3), c: C.success },
              { label: 'Total Out',       value: totalOut.toFixed(3),    c: C.danger },
              { label: 'Closing Balance', value: closingBal.toFixed(3),  c: accent },
              { label: 'Current Stock',   value: currentStock.toFixed(3), c: C.textMuted },
            ].map(s => (
              <div
                key={s.label}
                style={{
                  background: '#fff', border: `1px solid ${C.border}`,
                  borderRadius: 10, padding: '12px 18px',
                  flex: '1 1 0', minWidth: 150,
                  position: 'relative', overflow: 'hidden',
                }}
              >
                <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, background: s.c }} />
                <div style={{ fontSize: 10.5, fontWeight: 700, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                  {s.label}
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: s.c, fontVariantNumeric: 'tabular-nums' }}>
                  {s.value}
                </div>
                <div style={{ fontSize: 10.5, color: C.textLight, marginTop: 1 }}>{ingredient.unit}</div>
              </div>
            ))}
          </div>
        )}

        {/* Table */}
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {!searched && (
            <div style={{ padding: '60px 24px', textAlign: 'center', color: C.textMuted, fontSize: 13.5 }}>
              Select a date range and click <b style={{ color: accent }}>Show</b> to load movements.
            </div>
          )}
          {searched && loading && (
            <div style={{ padding: '60px 24px', textAlign: 'center', color: C.textMuted, fontSize: 13.5 }}>
              Loading movements…
            </div>
          )}
          {searched && !loading && (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: BC_COLS.num }} />
                <col style={{ width: BC_COLS.date }} />
                <col style={{ width: BC_COLS.time }} />
                <col style={{ width: BC_COLS.type }} />
                <col style={{ width: BC_COLS.ref }} />
                <col style={{ width: BC_COLS.in }} />
                <col style={{ width: BC_COLS.out }} />
                <col style={{ width: BC_COLS.balance }} />
              </colgroup>
              <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                <tr style={{ background: C.textMain }}>
                  {[
                    { label: '#', align: 'left' },
                    { label: 'Date', align: 'left' },
                    { label: 'Time', align: 'left' },
                    { label: 'Type', align: 'left' },
                    { label: 'Reference / Details', align: 'left' },
                    { label: 'In', align: 'right' },
                    { label: 'Out', align: 'right' },
                    { label: 'Balance', align: 'right' },
                  ].map((h, i) => (
                    <th key={i} style={{
                      padding: '11px 14px',
                      textAlign: h.align,
                      fontSize: 10.5, fontWeight: 700, color: C.textLight,
                      letterSpacing: '0.05em', textTransform: 'uppercase',
                      whiteSpace: 'nowrap', background: C.textMain,
                    }}>{h.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr style={{ background: C.blueBg, borderBottom: `1px solid ${C.blueBdr}` }}>
                  <td style={{ padding: '10px 14px', color: C.textLight, fontSize: 11, verticalAlign: 'middle' }}>—</td>
                  <td style={{ padding: '10px 14px', color: '#374151', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>{new Date(from).toLocaleDateString()}</td>
                  <td style={{ padding: '10px 14px', color: C.textLight, verticalAlign: 'middle' }}>—</td>
                  <td style={{ padding: '10px 14px', verticalAlign: 'middle' }}>
                    <span style={{ background: C.blueBg, color: C.blue, border: `1px solid ${C.blueBdr}`, padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700, display: 'inline-block' }}>
                      Opening Bal.
                    </span>
                  </td>
                  <td style={{ padding: '10px 14px', color: C.textMuted, verticalAlign: 'middle' }}>—</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: C.success, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                    {openingBal > 0 ? openingBal.toFixed(3) : '—'}
                  </td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', color: C.textLight, verticalAlign: 'middle' }}>—</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: C.blue, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                    {openingBal.toFixed(3)}
                  </td>
                </tr>
                {rows.length === 0 && (
                  <tr><td colSpan={8} style={{ padding: '40px', textAlign: 'center', color: C.textMuted, fontSize: 13 }}>No movements in this period.</td></tr>
                )}
                {rows.map((m, i) => {
                  const meta = MOVEMENT_META[m.movement_type] || { label: m.movement_type, color: C.textMuted, bg: C.bgRow };
                  const isIn = m.qty > 0;
                  return (
                    <tr
                      key={m.id}
                      style={{ background: i % 2 === 0 ? '#fff' : C.bgRow, borderBottom: `1px solid ${C.borderSoft}` }}
                    >
                      <td style={{ padding: '10px 14px', color: C.textLight, fontSize: 11, fontWeight: 600, verticalAlign: 'middle' }}>{i + 1}</td>
                      <td style={{ padding: '10px 14px', color: '#475569', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>{new Date(m.created_at + 'Z').toLocaleDateString()}</td>
                      <td style={{ padding: '10px 14px', color: C.textLight, fontSize: 12, whiteSpace: 'nowrap', verticalAlign: 'middle' }}>{new Date(m.created_at + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                      <td style={{ padding: '10px 14px', verticalAlign: 'middle' }}>
                        <span style={{ background: meta.bg, color: meta.color, padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', display: 'inline-block' }}>
                          {meta.label}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', color: '#374151', overflow: 'hidden', verticalAlign: 'middle' }}>
                        <div style={{ fontWeight: 600, color: C.textMain, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{refLabel(m)}</div>
                        {m.notes && m.movement_type !== 'opening_balance' && (
                          <div style={{ fontSize: 11, color: C.textLight, marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.notes}</div>
                        )}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: C.success, fontFamily: 'ui-monospace, monospace', fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                        {isIn ? m.qty.toFixed(3) : '—'}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: C.danger, fontFamily: 'ui-monospace, monospace', fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                        {!isIn ? Math.abs(m.qty).toFixed(3) : '—'}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: m.balance < 0 ? C.danger : accent, fontFamily: 'ui-monospace, monospace', fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                        {m.balance.toFixed(3)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {rows.length > 0 && (
                <tfoot>
                  <tr style={{ background: C.textMain, borderTop: `2px solid ${C.border}` }}>
                    <td colSpan={5} style={{ padding: '12px 14px', fontSize: 11, fontWeight: 700, color: C.textLight, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Totals · {rows.length} movement{rows.length !== 1 ? 's' : ''}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#10B981', fontFamily: 'ui-monospace, monospace', fontVariantNumeric: 'tabular-nums' }}>{totalInOnly.toFixed(3)}</td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#F87171', fontFamily: 'ui-monospace, monospace', fontVariantNumeric: 'tabular-nums' }}>{totalOut.toFixed(3)}</td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#5EEAD4', fontFamily: 'ui-monospace, monospace', fontVariantNumeric: 'tabular-nums' }}>{closingBal.toFixed(3)}</td>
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