import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { MdAdd, MdSearch, MdPrint, MdAttachMoney, MdReceipt } from 'react-icons/md';
import { openPrint, a4, header, footer } from '../../utils/print';
import { useLanguage } from '../../context/LanguageContext';
import PVModal from '../../components/PVModal';

const API = process.env.REACT_APP_API_URL || '/api';

// ── UNIFIED PALETTE ─────────────────────────────────────────────────────
const C = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  bgRow:        '#F8FAFC',
  border:       '#E2E8F0',
  borderSoft:   '#F1F5F9',
  danger:       '#DC2626',
  dangerBg:     '#FEF2F2',
  warning:      '#B45309',
  warningBg:    '#FEF3C7',
  warningSoft:  '#FFFBEB',
};

// ── DATE HELPERS ────────────────────────────────────────────────────────
const isoToday = () => new Date().toISOString().slice(0, 10);
const shiftDay = (key, n) => {
  const d = new Date(key + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const rangeFor = (presetKey) => {
  const today = isoToday();
  if (presetKey === 'today') return { from: today, to: today };
  const days = { '7d': 7, '1m': 30, '3m': 90, '6m': 180, '1y': 365 }[presetKey] || 30;
  return { from: shiftDay(today, -(days - 1)), to: today };
};
const PRESETS = [
  { key: 'today', label: 'Today' },
  { key: '7d',    label: '7 days' },
  { key: '1m',    label: '1 month' },
  { key: '3m',    label: '3 months' },
  { key: '6m',    label: '6 months' },
  { key: '1y',    label: '1 year' },
];

// ── SHARED STYLES ───────────────────────────────────────────────────────
const btnGhost = {
  display: 'flex', alignItems: 'center', gap: 6,
  background: '#fff', border: `1.5px solid ${C.border}`,
  borderRadius: 10, padding: '0 16px', height: 40,
  fontSize: 13.5, fontWeight: 600, color: C.textMain,
  cursor: 'pointer', transition: 'background 0.15s',
};
const btnPrimary = {
  ...btnGhost,
  background: C.primary, borderColor: C.primary,
  color: '#fff', fontWeight: 700,
  boxShadow: '0 4px 12px rgba(15,118,110,0.25)',
};
const ctlSt = {
  height: 40, boxSizing: 'border-box',
  padding: '0 14px', border: `1.5px solid ${C.border}`,
  borderRadius: 10, fontSize: 13.5, outline: 'none',
  background: '#fff', color: C.textMain, fontFamily: 'inherit',
};
const pageSt = {
  padding: '28px 32px', background: C.bgApp, minHeight: '100%',
  fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
};
const tableWrap = {
  background: '#fff', borderRadius: 16,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  border: `1px solid ${C.border}`, overflow: 'hidden',
};
const warnBox = {
  marginBottom: 16, padding: '10px 14px',
  background: C.warningSoft, color: '#92400E',
  border: `1px solid ${C.warningBg}`,
  borderRadius: 10, fontSize: 13, fontWeight: 500,
};

const COLS = { pv: 160, date: 140, payee: 'auto', reason: 'auto', amount: 140 };

function StatCard({ icon, label, value, sub, tone }) {
  const color = tone === 'danger' ? C.danger : C.primary;
  return (
    <div style={{
      background: '#fff', borderRadius: 14, padding: '16px 18px',
      flex: '1 1 0', minWidth: 185,
      border: `1px solid ${C.border}`,
      boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
      display: 'flex', alignItems: 'center', gap: 14,
      position: 'relative', overflow: 'hidden',
    }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />
      <div style={{ width: 42, height: 42, borderRadius: 12, background: tone === 'danger' ? C.dangerBg : C.primaryLight, color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 21, fontWeight: 800, color, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 500, marginTop: 2 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: C.textLight, marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

export default function PaymentVouchers() {
  const { t } = useLanguage();
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);

  // Date range state
  const initial = rangeFor('1m');
  const [from, setFrom] = useState(initial.from);
  const [to, setTo]     = useState(initial.to);
  const [preset, setPreset] = useState('1m');
  const rangeValid = Boolean(from && to && from <= to);

  const load = useCallback(() => {
    if (!rangeValid) return;
    setLoading(true);
    axios.get(`${API}/payment-vouchers`, { params: { from, to } })
      .then((r) => setRows(Array.isArray(r.data) ? r.data : []))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [from, to, rangeValid]);

  useEffect(() => { load(); }, [load]);

  const handlePreset = (e) => {
    const v = e.target.value;
    setPreset(v);
    if (v === 'custom') return;
    const r = rangeFor(v);
    setFrom(r.from);
    setTo(r.to);
  };

  const filtered = rows.filter(
    (r) =>
      (r.payee || '').toLowerCase().includes(search.toLowerCase()) ||
      (r.reason || '').toLowerCase().includes(search.toLowerCase()) ||
      (r.pv_number || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalAmount = filtered.reduce((s, r) => s + parseFloat(r.amount || 0), 0);

  const rangeLabel = from === to ? from : `${from} → ${to}`;

  const handlePrint = () => {
    const fmt = (v) => parseFloat(v || 0).toFixed(2);
    const tRows = filtered.map((r, i) => `
      <tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
        <td>${r.pv_number}</td><td>${r.payment_date}</td>
        <td style="font-weight:600">${r.payee}</td>
        <td>${r.reason || '—'}</td>
        <td style="text-align:right;font-weight:700;color:${C.danger}">$${fmt(r.amount)}</td>
      </tr>`).join('');
    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('Payment Vouchers', 'Accounting', rangeLabel)}
      <div class="stats" style="grid-template-columns:repeat(2,1fr)">
        <div class="stat"><div class="stat-lbl">Total Vouchers</div><div class="stat-val">${filtered.length}</div></div>
        <div class="stat"><div class="stat-lbl">Total Amount</div><div class="stat-val" style="color:${C.danger}">$${fmt(totalAmount)}</div></div>
      </div>
      <table><thead><tr><th>PV Number</th><th>Date</th><th>Payee</th><th>Reason</th><th style="text-align:right">Amount</th></tr></thead>
      <tbody>${tRows}</tbody>
      <tfoot><tr class="tot"><td colspan="4" style="text-align:right">Total</td><td style="text-align:right;color:${C.danger}">$${fmt(totalAmount)}</td></tr></tfoot>
      </table>${footer()}</body></html>`);
  };

  return (
    <div style={pageSt}>

      {/* Sticky header */}
      <div style={{
        position: 'sticky', top: 0, zIndex: 10,
        background: C.bgApp, paddingBottom: 12, marginBottom: 20,
        display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
        gap: 12, flexWrap: 'wrap',
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: C.textMain, letterSpacing: '-0.02em' }}>
            {t('Payment Vouchers')}
          </h2>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 4 }}>
            {t('Cash paid out to suppliers and vendors')}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button onClick={handlePrint} style={btnGhost}><MdPrint size={16} /> {t('Print')}</button>
          <button onClick={() => setShowModal(true)} style={btnPrimary}><MdAdd size={16} /> {t('New Voucher')}</button>
        </div>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
        <StatCard
          icon={<MdAttachMoney />}
          label={`Total · ${rangeLabel}`}
          value={`$${totalAmount.toFixed(2)}`}
          tone="danger"
          sub={`${filtered.length} voucher${filtered.length !== 1 ? 's' : ''}`}
        />
        <StatCard
          icon={<MdReceipt />}
          label={t('Vouchers')}
          value={filtered.length}
          sub={`${rows.length} total in range`}
        />
      </div>

      {/* Date range + search filters */}
      <div style={{
        background: '#fff', border: `1px solid ${C.border}`,
        borderRadius: 12, padding: '12px 14px',
        marginBottom: 16, display: 'flex', gap: 12,
        alignItems: 'center', flexWrap: 'wrap',
      }}>
        <select
          value={preset}
          onChange={handlePreset}
          aria-label={t('Date range')}
          style={{ ...ctlSt, fontWeight: 600, minWidth: 130, cursor: 'pointer' }}
        >
          {PRESETS.map((p) => (
            <option key={p.key} value={p.key}>{t(p.label)}</option>
          ))}
          <option value="custom">{t('Custom range')}</option>
        </select>

        <input
          type="date"
          value={from}
          max={to || isoToday()}
          onChange={(e) => { if (e.target.value) { setFrom(e.target.value); setPreset('custom'); } }}
          aria-label={t('From')}
          style={ctlSt}
        />
        <span style={{ color: C.textLight, fontSize: 13 }}>{t('to')}</span>
        <input
          type="date"
          value={to}
          min={from}
          max={isoToday()}
          onChange={(e) => { if (e.target.value) { setTo(e.target.value); setPreset('custom'); } }}
          aria-label={t('To')}
          style={ctlSt}
        />

        <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
          <MdSearch style={{
            position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
            color: C.textLight, fontSize: 18,
          }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search payee, reason or PV #…')}
            style={{ ...ctlSt, width: '100%', paddingLeft: 38 }}
          />
        </div>
      </div>

      {!rangeValid && (
        <div style={warnBox}>
          {t('"From" date must be on or before the "To" date.')}
        </div>
      )}

      {/* Table */}
      <div style={tableWrap}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: COLS.pv }} />
              <col style={{ width: COLS.date }} />
              <col style={{ width: COLS.payee }} />
              <col style={{ width: COLS.reason }} />
              <col style={{ width: COLS.amount }} />
            </colgroup>
            <thead>
              <tr style={{ background: C.textMain }}>
                {[
                  { label: 'PV Number', align: 'left' },
                  { label: 'Date', align: 'left' },
                  { label: 'Payee', align: 'left' },
                  { label: 'Reason', align: 'left' },
                  { label: 'Amount', align: 'right' },
                ].map((h, i) => (
                  <th key={i} style={{
                    padding: '13px 16px', textAlign: h.align,
                    fontSize: 10.5, fontWeight: 700,
                    color: C.textLight, letterSpacing: '0.05em',
                    textTransform: 'uppercase', whiteSpace: 'nowrap',
                  }}>{t(h.label)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={5} style={{ padding: '40px', textAlign: 'center', color: C.textMuted, fontSize: 13.5 }}>{t('Loading...')}</td></tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr><td colSpan={5} style={{ padding: '40px', textAlign: 'center', color: C.textMuted, fontSize: 13.5 }}>
                  {rows.length === 0 ? t('No vouchers in this date range') : t('No vouchers match your search')}
                </td></tr>
              )}
              {filtered.map((row, i) => (
                <tr
                  key={row.id}
                  style={{
                    borderBottom: `1px solid ${C.borderSoft}`,
                    background: i % 2 === 0 ? '#fff' : C.bgRow,
                    transition: 'background 0.12s',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = '#F1F5F9'}
                  onMouseLeave={(e) => e.currentTarget.style.background = i % 2 === 0 ? '#fff' : C.bgRow}
                >
                  <td style={{ padding: '12px 16px', fontSize: 12.5, fontWeight: 600, color: C.textMain, fontFamily: 'ui-monospace, monospace', verticalAlign: 'middle' }}>
                    {row.pv_number}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: C.textMuted, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                    {row.payment_date}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600, color: C.textMain, verticalAlign: 'middle', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {row.payee}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151', verticalAlign: 'middle', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {row.reason || '—'}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 14.5, fontWeight: 700, color: C.danger, textAlign: 'right', fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                    ${parseFloat(row.amount).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
            {filtered.length > 0 && (
              <tfoot>
                <tr style={{ background: C.textMain }}>
                  <td colSpan={4} style={{ padding: '14px 16px', fontSize: 11, fontWeight: 700, color: C.textLight, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {t('Total')} · {filtered.length} voucher{filtered.length !== 1 ? 's' : ''}
                  </td>
                  <td style={{ padding: '14px 16px', fontSize: 15, fontWeight: 800, color: '#F87171', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    ${totalAmount.toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {showModal && (
        <PVModal
          onSaved={() => { setShowModal(false); load(); }}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  );
}