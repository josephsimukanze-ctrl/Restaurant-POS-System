import React, { useEffect, useState, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  MdPayment,
  MdClose,
  MdRefresh,
  MdSearch,
  MdPrint,
  MdDelete,
  MdEdit,
  MdFileDownload,
  MdAttachMoney,
  MdAccountBalanceWallet,
  MdWarning,
  MdStore,
} from 'react-icons/md';
import {
  ComposedChart,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
  ResponsiveContainer,
} from 'recharts';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';
import { openPrint, a4, header, footer } from '../../utils/print';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';
const PAGE_SIZE = 25;

// ── Theme: one teal accent + neutral slate (matches Dashboard / reports) ─────
const THEME = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  primaryLight: '#F0FDFA',
  primarySoft:  '#99F6E4',
  primaryMid:   '#5EEAD4',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  bgRow:        '#F8FAFC',
  border:       '#E2E8F0',
  borderSoft:   '#F1F5F9',
  danger:       '#DC2626',
  dangerBg:     '#FEF2F2',
  dangerBdr:    '#FECACA',
  warning:      '#B45309',
  warningBg:    '#FEF3C7',
  warningSoft:  '#FFFBEB',
};

const STATUS_STYLE = {
  Paid:           { bg: THEME.primaryLight, color: THEME.primary },
  Partial:        { bg: THEME.warningBg,    color: THEME.warning },
  Unpaid:         { bg: '#FEE2E2',          color: THEME.danger },
  'No Purchases': { bg: THEME.bgApp,        color: THEME.textMuted },
};
const STATUS_DONUT = {
  Paid:           '#0F766E',
  Partial:        '#5EEAD4',
  Unpaid:         '#DC2626',
  'No Purchases': '#CBD5E1',
};

// ── Helpers ──────────────────────────────────────────────────────────────────
const num = (v) => parseFloat(v) || 0;
const fmt = (v) => num(v).toFixed(2);
const money = (v) => `K${fmt(v)}`;
const axisMoney = (v) => {
  const a = Math.abs(v);
  return `${v < 0 ? '-' : ''}$${a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a}`;
};
const truncate = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Dates use the UTC calendar date, as the original page did.
const isoToday = () => new Date().toISOString().slice(0, 10);
const shiftDay = (key, n) => {
  const d = new Date(key + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const keyToDate = (k) => new Date(k + 'T00:00:00Z');
const dateKey = (v) => (v ? String(v).slice(0, 10) : null);
const fmtDate = (d) => {
  const k = dateKey(d);
  if (!k) return '—';
  const x = keyToDate(k);
  return isNaN(x) ? String(d) : x.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
const fmtShortKey = (k) =>
  keyToDate(k).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const PRESETS = [
  { key: 'today', label: 'Today',    title: 'Today' },
  { key: '7d',    label: '7 days',   title: 'Last 7 Days',   days: 7 },
  { key: '1m',    label: '1 month',  title: 'Last 1 Month',  days: 30 },
  { key: '3m',    label: '3 months', title: 'Last 3 Months', days: 90 },
  { key: '6m',    label: '6 months', title: 'Last 6 Months', days: 180 },
  { key: '1y',    label: '1 year',   title: 'Last 1 Year',   days: 365 },
];
const rangeFor = (key) => {
  const today = isoToday();
  if (key === 'today') return { from: today, to: today };
  const p = PRESETS.find((x) => x.key === key);
  return { from: shiftDay(today, -((p?.days || 1) - 1)), to: today };
};

/** ≤31 days → daily, ≤~6 months → weekly, longer → monthly. Gaps filled with 0. */
function buildTrend(totalsByDay, from, to) {
  const days = [];
  let k = from;
  let guard = 0;
  while (k <= to && guard < 800) {
    days.push({ key: k, total: totalsByDay[k] || 0 });
    k = shiftDay(k, 1);
    guard += 1;
  }
  const span = days.length;
  const gran = span <= 31 ? 'day' : span <= 200 ? 'week' : 'month';

  if (gran === 'day') {
    return days.map(({ key, total }) => {
      const d = keyToDate(key);
      return {
        key,
        total,
        label: span <= 7 ? `${DAY_LABELS[d.getUTCDay()]} ${d.getUTCDate()}` : fmtShortKey(key),
        full: fmtDate(key),
      };
    });
  }

  const map = new Map();
  days.forEach(({ key, total }) => {
    const d = keyToDate(key);
    let bk;
    let label;
    let full;
    if (gran === 'week') {
      const ws = shiftDay(key, -((d.getUTCDay() + 6) % 7));
      bk = ws;
      label = fmtShortKey(ws);
      full = `Week of ${fmtShortKey(ws)}, ${ws.slice(0, 4)}`;
    } else {
      bk = key.slice(0, 7);
      label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
      full = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    }
    if (!map.has(bk)) map.set(bk, { key: bk, total: 0, label, full });
    map.get(bk).total += total;
  });
  return Array.from(map.values());
}

const downloadCsv = (filename, headers, rows) => {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

function useEscape(onClose) {
  useEffect(() => {
    const h = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
}

const sortList = (list, sort, cols) => {
  if (!sort.key) return list;
  const col = cols.find((c) => c.key === sort.key);
  return [...list].sort((a, b) => {
    let cmp;
    if (col?.num) cmp = num(a[sort.key]) - num(b[sort.key]);
    else cmp = String(a[sort.key] ?? '').localeCompare(String(b[sort.key] ?? ''), undefined, { numeric: true });
    return sort.dir === 'asc' ? cmp : -cmp;
  });
};

// ── Shared styles ────────────────────────────────────────────────────────────
const inputSt = {
  width: '100%',
  padding: '10px 12px',
  border: `1.5px solid ${THEME.border}`,
  borderRadius: 10,
  fontSize: 14,
  outline: 'none',
  boxSizing: 'border-box',
  fontFamily: 'inherit',
};
const labelSt = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 };
const CHART_CARD = {
  background: '#fff',
  borderRadius: 16,
  padding: '20px 22px',
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  border: `1px solid ${THEME.border}`,
  minWidth: 0,
};
const overlay = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(15,23,42,0.55)',
  backdropFilter: 'blur(2px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 16,
};
const closeBtn = {
  background: THEME.bgApp,
  border: 'none',
  width: 32,
  height: 32,
  borderRadius: '50%',
  cursor: 'pointer',
  color: THEME.textMuted,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

// ── UI pieces ────────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, sub, tone }) {
  const color = tone === 'danger' ? THEME.danger : THEME.primary;
  return (
    <div style={{ background: '#fff', borderRadius: 14, padding: '16px 18px', flex: '1 1 0', minWidth: 185, border: `1px solid ${THEME.border}`, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', display: 'flex', alignItems: 'center', gap: 14, position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />
      <div style={{ width: 42, height: 42, borderRadius: 12, background: tone === 'danger' ? THEME.dangerBg : THEME.primaryLight, color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 21, fontWeight: 800, color: tone === 'danger' ? THEME.danger : THEME.textMain, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        <div style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 500, marginTop: 2 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: THEME.textLight, marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

function CardTitle({ children, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: THEME.textMain, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        <span style={{ width: 4, height: 14, background: THEME.primary, borderRadius: 2 }} />
        {children}
      </div>
      {right}
    </div>
  );
}

function Pager({ page, pageCount, total, onPage, t }) {
  if (total <= PAGE_SIZE) return null;
  const btn = (disabled) => ({
    background: '#fff', border: `1.5px solid ${THEME.border}`, borderRadius: 10, height: 32, padding: '0 12px',
    fontSize: 12.5, fontWeight: 600, color: THEME.textMain, opacity: disabled ? 0.5 : 1, cursor: disabled ? 'not-allowed' : 'pointer',
  });
  return (
    <div style={{ padding: '12px 20px', borderTop: `1px solid ${THEME.borderSoft}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <div style={{ fontSize: 12, color: THEME.textMuted }}>
        {t('Showing')} {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} {t('of')} {total}
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <button onClick={() => onPage(page - 1)} disabled={page <= 1} style={btn(page <= 1)}>{t('Previous')}</button>
        <span style={{ fontSize: 12, fontWeight: 700, color: THEME.textMain, padding: '0 6px' }}>{page} / {pageCount}</span>
        <button onClick={() => onPage(page + 1)} disabled={page >= pageCount} style={btn(page >= pageCount)}>{t('Next')}</button>
      </div>
    </div>
  );
}

/** Donut with live centre label + legend. */
function DonutCard({ title, data, centerLabel = 'Total', format = money }) {
  const [hover, setHover] = useState(null);
  const items = data.filter((d) => d.value > 0);
  const total = items.reduce((s, d) => s + d.value, 0);
  const hv = hover !== null ? items[hover] : null;

  return (
    <div style={CHART_CARD}>
      <CardTitle>{title}</CardTitle>
      {items.length === 0 ? (
        <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: THEME.textMuted, fontSize: 14 }}>No data</div>
      ) : (
        <>
          <div style={{ position: 'relative', height: 180 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={items}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={82}
                  paddingAngle={items.length > 1 ? 3 : 0}
                  stroke="none"
                  onMouseEnter={(_, i) => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                >
                  {items.map((d, i) => (
                    <Cell key={d.name} fill={d.color} opacity={hover === null || hover === i ? 1 : 0.35} style={{ transition: 'opacity 0.15s', outline: 'none' }} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', textAlign: 'center' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: THEME.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em', maxWidth: 100, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {hv ? hv.name : centerLabel}
              </div>
              <div style={{ fontSize: 19, fontWeight: 800, color: THEME.textMain, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                {format(hv ? hv.value : total)}
              </div>
              {hv && <div style={{ fontSize: 12, fontWeight: 700, color: THEME.primary, marginTop: 1 }}>{((hv.value / total) * 100).toFixed(0)}%</div>}
            </div>
          </div>

          <div style={{ marginTop: 10 }}>
            {items.map((d, i) => {
              const pct = total > 0 ? (d.value / total) * 100 : 0;
              return (
                <div
                  key={d.name}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  style={{ padding: '7px 10px', margin: '0 -10px', borderRadius: 10, background: hover === i ? THEME.bgApp : 'transparent', transition: 'background 0.15s' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: d.color, flexShrink: 0 }} />
                      <span style={{ fontWeight: 600, color: THEME.textMain, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.name}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexShrink: 0 }}>
                      <span style={{ fontSize: 12, color: THEME.textMuted, fontVariantNumeric: 'tabular-nums' }}>{format(d.value)}</span>
                      <span style={{ fontWeight: 800, color: THEME.textMain, minWidth: 34, textAlign: 'right' }}>{pct >= 1 ? Math.round(pct) : '<1'}%</span>
                    </div>
                  </div>
                  <div style={{ height: 5, borderRadius: 3, background: THEME.bgApp, marginTop: 6, overflow: 'hidden' }}>
                    <div style={{ width: `${Math.max(pct, pct > 0 ? 2 : 0)}%`, height: '100%', background: d.color, borderRadius: 3 }} />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/** Tooltip for supplier bars: { name, purchases, paid, balance } or { name, total, count }. */
function SupplierTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const p = payload[0].payload;
  const row = (l, v, strong) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, marginTop: 4 }}>
      <span style={{ color: THEME.textMuted }}>{l}</span>
      <span style={{ fontWeight: strong ? 800 : 700, color: strong ? THEME.danger : THEME.textMain, fontVariantNumeric: 'tabular-nums' }}>{v}</span>
    </div>
  );
  return (
    <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${THEME.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '10px 14px', fontSize: 13, minWidth: 180 }}>
      <div style={{ fontWeight: 700, color: THEME.textMain }}>{p.name}</div>
      {p.balance !== undefined ? (
        <>
          {row('Purchases', money(p.purchases))}
          {row('Paid', money(p.paid))}
          {row('Outstanding', money(p.balance), true)}
        </>
      ) : (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, marginTop: 4 }}>
            <span style={{ color: THEME.textMuted }}>Paid</span>
            <span style={{ fontWeight: 800, color: THEME.primary }}>{money(p.total)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, marginTop: 4 }}>
            <span style={{ color: THEME.textMuted }}>Payments</span>
            <span style={{ fontWeight: 700, color: THEME.textMain }}>{p.count}</span>
          </div>
        </>
      )}
    </div>
  );
}

// ── Modals ───────────────────────────────────────────────────────────────────
function PayModal({ supplier, onPaid, onClose }) {
  const { t } = useLanguage();
  const balance = num(supplier.balance);
  const [amount, setAmount] = useState(balance > 0 ? balance.toFixed(2) : '');
  const [date, setDate] = useState(isoToday());
  const [description, setDescription] = useState(`Payment to ${supplier.supplier_name}`);
  const [saving, setSaving] = useState(false);

  useEscape(onClose);

  const over = num(amount) > balance + 0.004 && balance > 0;

  const save = async (e) => {
    if (e) e.preventDefault();
    if (!amount || num(amount) <= 0) {
      toast.warning('Enter a valid amount');
      return;
    }
    setSaving(true);
    try {
      await axios.post(`${API}/account-payables/pay`, {
        supplier_id: supplier.id,
        amount: parseFloat(amount),
        payment_date: date,
        description,
      });
      toast.success('Payment recorded — applied FIFO to oldest GRNs');
      onPaid();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error recording payment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div onClick={onClose} style={{ ...overlay, zIndex: 1100 }}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 16, padding: 28, width: 440, maxWidth: '100%', boxShadow: '0 24px 64px rgba(0,0,0,0.25)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <h3 style={{ margin: 0, color: THEME.textMain, fontSize: 17 }}>{t('Record Payment')}</h3>
          <button type="button" onClick={onClose} style={closeBtn}><MdClose size={18} /></button>
        </div>

        <div style={{ background: THEME.bgRow, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: '10px 14px', marginBottom: 18 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: THEME.textMain }}>{supplier.supplier_name}</div>
          <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 4, display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            <span>Total: <strong style={{ color: THEME.textMain }}>{money(supplier.total_purchases)}</strong></span>
            <span>Paid: <strong style={{ color: THEME.primary }}>{money(supplier.total_paid)}</strong></span>
            <span>Balance: <strong style={{ color: THEME.danger }}>{money(supplier.balance)}</strong></span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={labelSt}>Amount ($) *</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} style={inputSt} placeholder="0.00" autoFocus />
              {balance > 0 && (
                <button type="button" onClick={() => setAmount(balance.toFixed(2))} style={{ whiteSpace: 'nowrap', padding: '0 14px', background: THEME.primaryLight, color: THEME.primary, border: `1px solid ${THEME.primary}33`, borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                  Full balance
                </button>
              )}
            </div>
            {over && (
              <div style={{ marginTop: 6, fontSize: 12, color: THEME.warning, background: THEME.warningSoft, border: `1px solid ${THEME.warningBg}`, borderRadius: 8, padding: '6px 10px' }}>
                This is more than the outstanding balance ({money(balance)}).
              </div>
            )}
          </div>
          <div>
            <label style={labelSt}>Payment Date *</label>
            <input type="date" value={date} max={isoToday()} onChange={(e) => setDate(e.target.value)} style={inputSt} />
          </div>
          <div>
            <label style={labelSt}>Description</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} style={inputSt} />
          </div>
        </div>

        <div style={{ background: THEME.primaryLight, border: `1px solid ${THEME.primary}22`, borderRadius: 8, padding: '8px 12px', marginTop: 14, fontSize: 12, color: THEME.primary }}>
          {t('Payment will be applied to oldest unpaid GRNs first (FIFO)')}
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button type="submit" disabled={saving} style={{ flex: 1, padding: '12px', background: saving ? '#94A3B8' : THEME.primary, color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer' }}>
            {saving ? t('Loading...') : t('Record Payment')}
          </button>
          <button type="button" onClick={onClose} style={{ padding: '12px 20px', background: THEME.bgApp, border: 'none', borderRadius: 10, fontSize: 14, cursor: 'pointer' }}>{t('Cancel')}</button>
        </div>
      </form>
    </div>
  );
}

function EditPaymentModal({ payment, supplier, onSaved, onClose }) {
  const { t } = useLanguage();
  const [amount, setAmount] = useState(num(payment.amount).toFixed(2));
  const [date, setDate] = useState(dateKey(payment.payment_date) || isoToday());
  const [description, setDescription] = useState(payment.description || '');
  const [saving, setSaving] = useState(false);

  useEscape(onClose);

  const save = async (e) => {
    if (e) e.preventDefault();
    if (!amount || num(amount) <= 0) {
      toast.warning('Enter a valid amount');
      return;
    }
    setSaving(true);
    try {
      await axios.put(`${API}/account-payables/payment/${payment.id}`, {
        amount: parseFloat(amount),
        payment_date: date,
        description,
      });
      toast.success('Payment updated');
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div onClick={onClose} style={{ ...overlay, zIndex: 1200 }}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 16, padding: 26, width: 420, maxWidth: '100%', boxShadow: '0 24px 64px rgba(0,0,0,0.3)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <h3 style={{ margin: 0, color: THEME.textMain, fontSize: 16 }}>Edit Payment · {payment.payment_number}</h3>
          <button type="button" onClick={onClose} style={closeBtn}><MdClose size={18} /></button>
        </div>
        <div style={{ background: THEME.bgRow, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: '8px 12px', marginBottom: 16, fontSize: 13, color: THEME.textMain, fontWeight: 600 }}>
          {supplier.supplier_name}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
          <div>
            <label style={labelSt}>Amount ($) *</label>
            <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} style={inputSt} autoFocus />
          </div>
          <div>
            <label style={labelSt}>Payment Date *</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inputSt} />
          </div>
          <div>
            <label style={labelSt}>Description</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} style={inputSt} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button type="submit" disabled={saving} style={{ flex: 1, padding: '11px', background: saving ? '#94A3B8' : THEME.primary, color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer' }}>
            {saving ? t('Loading...') : t('Save Changes')}
          </button>
          <button type="button" onClick={onClose} style={{ padding: '11px 20px', background: THEME.bgApp, border: 'none', borderRadius: 10, fontSize: 14, cursor: 'pointer' }}>{t('Cancel')}</button>
        </div>
      </form>
    </div>
  );
}

function BreakdownModal({ supplier, onClose, onRefresh }) {
  const { t } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [editPayment, setEditPayment] = useState(null);
  const [paying, setPaying] = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();

  // Escape closes this dialog only when no child dialog is open
  useEscape(() => { if (!editPayment && !paying) onClose(); });

  const load = useCallback(() => {
    setLoading(true);
    setError(false);
    axios.get(`${API}/account-payables/breakdown/${supplier.id}`)
      .then((r) => setData(r.data))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [supplier.id]);

  useEffect(() => { load(); }, [load]);

  const grns = data?.grns || [];
  const pays = data?.payments || [];
  const totalPurchases = grns.reduce((s, g) => s + num(g.total_amount), 0);
  const totalPaid = pays.reduce((s, p) => s + num(p.amount), 0);
  const balance = totalPurchases - totalPaid;
  const paidPct = totalPurchases > 0 ? Math.min(100, (totalPaid / totalPurchases) * 100) : 0;

  const deletePayment = async (pmt) => {
    if (!(await confirm(`Delete payment of $${fmt(pmt.amount)} on ${fmtDate(pmt.payment_date)}?`, { confirmText: 'Delete', danger: true }))) return;
    try {
      await axios.delete(`${API}/account-payables/payment/${pmt.id}`);
      toast.success(t('Payment deleted'));
      load();
      onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error');
    }
  };

  const printBreakdown = () => {
    if (!data) return;
    const grnRows = grns.map((g, i) => `
      <tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
        <td style="padding:7px 10px">${esc(g.grn_number)}</td>
        <td style="padding:7px 10px">${fmtDate(g.date)}</td>
        <td style="padding:7px 10px;text-align:right;font-weight:600">${money(g.total_amount)}</td>
      </tr>`).join('');

    const pmtRows = pays.map((p, i) => `
      <tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
        <td style="padding:7px 10px">${esc(p.payment_number)}</td>
        <td style="padding:7px 10px">${fmtDate(p.payment_date)}</td>
        <td style="padding:7px 10px">${esc(p.description || '—')}</td>
        <td style="padding:7px 10px;text-align:right;color:#0f766e;font-weight:600">${money(p.amount)}</td>
      </tr>`).join('');

    const sigs = ['Prepared By', 'Checked By', 'Printed By'].map((l) => `
      <div style="text-align:center">
        <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:4px">${l}</div>
        <div style="min-height:16px;font-size:11px;font-weight:600;margin-bottom:4px"></div>
        <div style="height:30px;border-bottom:1.5px solid #000;margin-bottom:3px"></div>
        <div style="font-size:9px;text-align:center">Name / Signature / Date</div>
      </div>`).join('');

    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header(`AP — ${esc(supplier.supplier_name)}`, 'Supplier Breakdown', new Date().toLocaleDateString())}
      <h3 style="font-size:11px;font-weight:700;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1.5px solid #000;padding-bottom:4px">Purchases (GRN)</h3>
      <table style="margin-bottom:18px"><thead><tr><th>GRN #</th><th>Date</th><th style="text-align:right">Amount</th></tr></thead>
      <tbody>${grnRows}</tbody>
      <tfoot><tr class="tot"><td colspan="2" style="text-align:right">Total Purchases:</td><td style="text-align:right">${money(totalPurchases)}</td></tr></tfoot>
      </table>
      <h3 style="font-size:11px;font-weight:700;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1.5px solid #000;padding-bottom:4px">Payments Made</h3>
      <table style="margin-bottom:18px"><thead><tr><th>Ref #</th><th>Date</th><th>Description</th><th style="text-align:right">Amount</th></tr></thead>
      <tbody>${pmtRows}</tbody>
      <tfoot><tr class="tot"><td colspan="3" style="text-align:right">Total Paid:</td><td style="text-align:right;color:#0f766e">${money(totalPaid)}</td></tr></tfoot>
      </table>
      <div style="border:2px solid #000;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;margin-bottom:24px">
        <span style="font-weight:700;font-size:14px">Outstanding Balance:</span>
        <span style="font-weight:800;font-size:18px;color:${balance > 0 ? '#DC2626' : '#0f766e'}">${money(balance)}</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:24px;margin-top:28px">${sigs}</div>
      ${footer()}</body></html>`);
  };

  const th = (align) => ({ padding: '8px 12px', textAlign: align, fontSize: 11, fontWeight: 700, color: THEME.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em' });
  const secTitle = { fontSize: 13, fontWeight: 700, color: THEME.textMain, margin: '0 0 10px', textTransform: 'uppercase', letterSpacing: '0.05em' };

  return (
    <>
      {ConfirmDialog}
      {editPayment && (
        <EditPaymentModal
          payment={editPayment}
          supplier={supplier}
          onSaved={() => { setEditPayment(null); load(); onRefresh(); }}
          onClose={() => setEditPayment(null)}
        />
      )}
      {paying && (
        <PayModal
          supplier={{ ...supplier, total_purchases: totalPurchases, total_paid: totalPaid, balance }}
          onPaid={() => { setPaying(false); load(); onRefresh(); }}
          onClose={() => setPaying(false)}
        />
      )}

      <div onClick={onClose} style={{ ...overlay, zIndex: 1000 }}>
        <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 16, width: '100%', maxWidth: 700, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 64px rgba(0,0,0,0.3)' }}>
          {/* Header */}
          <div style={{ padding: '18px 24px', borderBottom: `1px solid ${THEME.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 17, color: THEME.textMain }}>{supplier.supplier_name}</div>
              <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>{t('Supplier account breakdown')}{supplier.phone ? ` · ${supplier.phone}` : ''}</div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button onClick={printBreakdown} disabled={!data} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 14px', background: '#fff', color: THEME.textMain, border: `1.5px solid ${THEME.border}`, borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                <MdPrint size={14} /> {t('Print')}
              </button>
              <button onClick={onClose} style={closeBtn}><MdClose size={18} /></button>
            </div>
          </div>

          {/* Body */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '18px 24px' }}>
            {loading && <div style={{ textAlign: 'center', color: THEME.textLight, padding: 32 }}>{t('Loading...')}</div>}
            {!loading && error && (
              <div style={{ padding: '10px 14px', background: THEME.dangerBg, color: '#991B1B', border: `1px solid ${THEME.dangerBdr}`, borderRadius: 10, fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>{t("Couldn't load this supplier.")}</span>
                <button onClick={load} style={{ background: '#fff', border: `1px solid ${THEME.dangerBdr}`, color: '#991B1B', borderRadius: 6, padding: '4px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{t('Retry')}</button>
              </div>
            )}

            {!loading && data && (
              <>
                {/* Summary */}
                <div style={{ display: 'flex', gap: 12, marginBottom: 8, flexWrap: 'wrap' }}>
                  {[
                    { l: 'Purchases', v: money(totalPurchases), c: THEME.textMain },
                    { l: 'Paid', v: money(totalPaid), c: THEME.primary },
                    { l: 'Outstanding', v: money(balance), c: balance > 0 ? THEME.danger : THEME.primary },
                  ].map((s) => (
                    <div key={s.l} style={{ flex: '1 1 120px', border: `1px solid ${THEME.border}`, borderRadius: 12, padding: '10px 14px' }}>
                      <div style={{ fontSize: 11, color: THEME.textMuted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{s.l}</div>
                      <div style={{ fontSize: 19, fontWeight: 800, color: s.c, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{s.v}</div>
                    </div>
                  ))}
                </div>
                <div style={{ height: 6, borderRadius: 3, background: THEME.bgApp, overflow: 'hidden', marginBottom: 4 }}>
                  <div style={{ width: `${paidPct}%`, height: '100%', background: THEME.primary, borderRadius: 3 }} />
                </div>
                <div style={{ fontSize: 11, color: THEME.textLight, marginBottom: 20 }}>{paidPct.toFixed(0)}% of purchases paid</div>

                <h3 style={secTitle}>{t('Purchases (GRN) — oldest first')}</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 20 }}>
                  <thead>
                    <tr style={{ background: THEME.bgRow, borderBottom: `1px solid ${THEME.border}` }}>
                      <th style={th('left')}>{t('GRN #')}</th>
                      <th style={th('left')}>{t('Date')}</th>
                      <th style={th('right')}>{t('Amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grns.length === 0 && <tr><td colSpan={3} style={{ padding: 16, textAlign: 'center', color: THEME.textLight }}>{t('No GRNs yet')}</td></tr>}
                    {grns.map((g) => (
                      <tr key={g.id} style={{ borderBottom: `1px solid ${THEME.borderSoft}` }}>
                        <td style={{ padding: '8px 12px', color: THEME.textMuted, fontSize: 12 }}>{g.grn_number}</td>
                        <td style={{ padding: '8px 12px' }}>{fmtDate(g.date)}</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>{money(g.total_amount)}</td>
                      </tr>
                    ))}
                    <tr style={{ background: THEME.bgRow, fontWeight: 700 }}>
                      <td colSpan={2} style={{ padding: '8px 12px', textAlign: 'right', fontSize: 12 }}>{t('Total Purchases:')}</td>
                      <td style={{ padding: '8px 12px', textAlign: 'right' }}>{money(totalPurchases)}</td>
                    </tr>
                  </tbody>
                </table>

                <h3 style={secTitle}>{t('Payments Made')}</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 16 }}>
                  <thead>
                    <tr style={{ background: THEME.bgRow, borderBottom: `1px solid ${THEME.border}` }}>
                      <th style={th('left')}>Ref #</th>
                      <th style={th('left')}>{t('Date')}</th>
                      <th style={th('left')}>Description</th>
                      <th style={th('right')}>{t('Amount')}</th>
                      <th style={th('left')} />
                    </tr>
                  </thead>
                  <tbody>
                    {pays.length === 0 && <tr><td colSpan={5} style={{ padding: 16, textAlign: 'center', color: THEME.textLight }}>{t('No payments yet')}</td></tr>}
                    {pays.map((p) => (
                      <tr key={p.id} style={{ borderBottom: `1px solid ${THEME.borderSoft}` }}>
                        <td style={{ padding: '8px 12px', color: THEME.textMuted, fontSize: 12 }}>{p.payment_number}</td>
                        <td style={{ padding: '8px 12px' }}>{fmtDate(p.payment_date)}</td>
                        <td style={{ padding: '8px 12px', color: THEME.textMuted }}>{p.description || '—'}</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', color: THEME.primary, fontWeight: 700 }}>{money(p.amount)}</td>
                        <td style={{ padding: '8px 12px' }}>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button onClick={() => setEditPayment(p)} title="Edit payment" style={{ background: 'none', border: 'none', color: THEME.textMuted, cursor: 'pointer', fontSize: 16 }}><MdEdit /></button>
                            <button onClick={() => deletePayment(p)} title="Delete payment" style={{ background: 'none', border: 'none', color: THEME.danger, cursor: 'pointer', fontSize: 16 }}><MdDelete /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    <tr style={{ background: THEME.bgRow, fontWeight: 700 }}>
                      <td colSpan={3} style={{ padding: '8px 12px', textAlign: 'right', fontSize: 12 }}>{t('Total Paid:')}</td>
                      <td style={{ padding: '8px 12px', textAlign: 'right', color: THEME.primary }}>{money(totalPaid)}</td>
                      <td />
                    </tr>
                  </tbody>
                </table>

                <div style={{ background: balance > 0 ? THEME.dangerBg : THEME.primaryLight, border: `1px solid ${balance > 0 ? THEME.dangerBdr : `${THEME.primary}33`}`, borderRadius: 10, padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <span style={{ fontWeight: 700, fontSize: 14 }}>{t('Outstanding Balance:')}</span>{' '}
                    <span style={{ fontWeight: 800, fontSize: 18, color: balance > 0 ? THEME.danger : THEME.primary }}>{money(balance)}</span>
                  </div>
                  {balance > 0 && (
                    <button onClick={() => setPaying(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: THEME.primary, color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                      <MdPayment size={15} /> {t('Record Payment')}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ── Column definitions (sortable) ────────────────────────────────────────────
const SUPPLIER_COLS = [
  { label: 'Supplier',        key: 'supplier_name' },
  { label: 'Phone',           key: 'phone' },
  { label: 'GRNs',            key: 'grn_count',       num: true, align: 'center' },
  { label: 'Total Purchases', key: 'total_purchases', num: true, align: 'right' },
  { label: 'Total Paid',      key: 'total_paid',      num: true, align: 'right' },
  { label: 'Balance',         key: 'balance',         num: true, align: 'right' },
  { label: 'Paid %',          key: 'paidPct',         num: true },
  { label: 'Last GRN',        key: 'last_grn_date' },
  { label: 'Status',          key: 'status' },
  { label: '',                key: null },
];
const PAYMENT_COLS = [
  { label: 'Ref #',       key: 'payment_number' },
  { label: 'Supplier',    key: 'supplier_name' },
  { label: 'Date',        key: 'payment_date' },
  { label: 'Description', key: 'description' },
  { label: 'Amount',      key: 'amount', num: true, align: 'right' },
];

// ── Main ─────────────────────────────────────────────────────────────────────
export default function AccountPayables() {
  const { t } = useLanguage();
  const [tab, setTab] = useState('suppliers');

  // Suppliers
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState({ key: null, dir: 'desc' });
  const [page, setPage] = useState(1);
  const [payModal, setPayModal] = useState(null);
  const [breakdown, setBreakdown] = useState(null);

  // Payments
  const initialRange = rangeFor('1m');
  const [payments, setPayments] = useState([]);
  const [pmtLoading, setPmtLoading] = useState(false);
  const [pmtError, setPmtError] = useState(false);
  const [pmtPreset, setPmtPreset] = useState('1m');
  const [pmtFrom, setPmtFrom] = useState(initialRange.from);
  const [pmtTo, setPmtTo] = useState(initialRange.to);
  const [pmtSearch, setPmtSearch] = useState('');
  const [pmtSort, setPmtSort] = useState({ key: null, dir: 'desc' });
  const [pmtPage, setPmtPage] = useState(1);

  const reqId = useRef(0);
  const pmtReq = useRef(0);
  const todayKey = isoToday();
  const pmtRangeValid = Boolean(pmtFrom && pmtTo && pmtFrom <= pmtTo);

  const load = useCallback(() => {
    const id = ++reqId.current;
    setLoading(true);
    setError(false);
    Promise.all([axios.get(`${API}/account-payables`), axios.get(`${API}/account-payables/stats`)])
      .then(([r, s]) => {
        if (id !== reqId.current) return;
        setRows(Array.isArray(r.data) ? r.data : []);
        setStats(s.data || null);
      })
      .catch(() => { if (id === reqId.current) { setRows([]); setError(true); } })
      .finally(() => { if (id === reqId.current) setLoading(false); });
  }, []);

  const loadPayments = useCallback(() => {
    if (!pmtRangeValid) return;
    const id = ++pmtReq.current;
    setPmtLoading(true);
    setPmtError(false);
    axios.get(`${API}/account-payables/payments`, { params: { from: pmtFrom, to: pmtTo } })
      .then((r) => { if (id === pmtReq.current) setPayments(Array.isArray(r.data) ? r.data : []); })
      .catch(() => { if (id === pmtReq.current) { setPayments([]); setPmtError(true); } })
      .finally(() => { if (id === pmtReq.current) setPmtLoading(false); });
  }, [pmtFrom, pmtTo, pmtRangeValid]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (tab === 'payments') loadPayments(); }, [tab, loadPayments]);
  useEffect(() => { setPage(1); }, [rows, search, filter, sort]);
  useEffect(() => { setPmtPage(1); }, [payments, pmtSearch, pmtSort]);

  const refresh = () => { if (tab === 'suppliers') load(); else loadPayments(); };

  const handlePmtPreset = (e) => {
    const v = e.target.value;
    setPmtPreset(v);
    if (v === 'custom') return;
    const r = rangeFor(v);
    setPmtFrom(r.from);
    setPmtTo(r.to);
  };
  const toggleSort = (setter) => (key) => {
    if (!key) return;
    setter((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }));
  };

  // ── Suppliers: derived ──
  const enriched = rows.map((r) => ({
    ...r,
    status: r.status || 'No Purchases',
    paidPct: num(r.total_purchases) > 0 ? Math.min(100, (num(r.total_paid) / num(r.total_purchases)) * 100) : 0,
  }));
  const statusCount = (s) => enriched.filter((r) => r.status === s).length;

  const sq = search.trim().toLowerCase();
  const filtered = enriched.filter((r) => {
    if (sq && !String(r.supplier_name || '').toLowerCase().includes(sq)) return false;
    if (filter !== 'all' && r.status.toLowerCase() !== filter) return false;
    return true;
  });
  const sorted = sortList(filtered, sort, SUPPLIER_COLS);
  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const sumRows = (list, k) => list.reduce((s, r) => s + num(r[k]), 0);
  const kpiPurchases = stats && stats.total_purchases !== undefined ? num(stats.total_purchases) : sumRows(enriched, 'total_purchases');
  const kpiPaid = stats && stats.total_paid !== undefined ? num(stats.total_paid) : sumRows(enriched, 'total_paid');
  const kpiOutstanding = stats && stats.outstanding !== undefined ? num(stats.outstanding) : sumRows(enriched, 'balance');
  const kpiSuppliers = stats && stats.suppliers !== undefined ? stats.suppliers : enriched.length;
  const owingCount = enriched.filter((r) => num(r.balance) > 0).length;
  const paidShare = kpiPurchases > 0 ? (kpiPaid / kpiPurchases) * 100 : 0;

  const fPurchases = sumRows(filtered, 'total_purchases');
  const fPaid = sumRows(filtered, 'total_paid');
  const fBalance = sumRows(filtered, 'balance');

  // Charts (suppliers)
  const owedData = enriched
    .filter((r) => num(r.balance) > 0)
    .sort((a, b) => num(b.balance) - num(a.balance))
    .slice(0, 8)
    .map((r) => ({ name: r.supplier_name, balance: num(r.balance), purchases: num(r.total_purchases), paid: num(r.total_paid) }));
  const statusData = ['Paid', 'Partial', 'Unpaid', 'No Purchases'].map((s) => ({ name: s, value: statusCount(s), color: STATUS_DONUT[s] }));

  // ── Payments: derived ──
  const pq = pmtSearch.trim().toLowerCase();
  const filteredPayments = payments.filter(
    (p) =>
      !pq ||
      String(p.supplier_name || '').toLowerCase().includes(pq) ||
      String(p.payment_number || '').toLowerCase().includes(pq) ||
      String(p.description || '').toLowerCase().includes(pq)
  );
  const sortedPayments = sortList(filteredPayments, pmtSort, PAYMENT_COLS);
  const pmtPageCount = Math.max(1, Math.ceil(sortedPayments.length / PAGE_SIZE));
  const safePmtPage = Math.min(pmtPage, pmtPageCount);
  const pmtPageRows = sortedPayments.slice((safePmtPage - 1) * PAGE_SIZE, safePmtPage * PAGE_SIZE);
  const pmtTotal = filteredPayments.reduce((s, p) => s + num(p.amount), 0);

  const totalsByDay = {};
  payments.forEach((p) => {
    const k = dateKey(p.payment_date);
    if (k) totalsByDay[k] = (totalsByDay[k] || 0) + num(p.amount);
  });
  const pmtTrend = pmtRangeValid && pmtFrom !== pmtTo ? buildTrend(totalsByDay, pmtFrom, pmtTo) : [];
  const bySupplierMap = {};
  payments.forEach((p) => {
    const k = p.supplier_name || '—';
    if (!bySupplierMap[k]) bySupplierMap[k] = { name: k, total: 0, count: 0 };
    bySupplierMap[k].total += num(p.amount);
    bySupplierMap[k].count += 1;
  });
  const paidBySupplier = Object.values(bySupplierMap).sort((a, b) => b.total - a.total).slice(0, 8);
  const hasPayments = payments.length > 0 && payments.some((p) => num(p.amount) > 0);

  // ── Export / print ──
  const handleExport = () => {
    if (tab === 'suppliers') {
      downloadCsv(
        `account-payables_${todayKey}.csv`,
        ['Supplier', 'Phone', 'GRNs', 'Total Purchases', 'Total Paid', 'Balance', 'Paid %', 'Last GRN', 'Status'],
        sorted.map((r) => [r.supplier_name, r.phone || '', r.grn_count, fmt(r.total_purchases), fmt(r.total_paid), fmt(r.balance), r.paidPct.toFixed(0), dateKey(r.last_grn_date) || '', r.status])
      );
    } else {
      downloadCsv(
        `ap-payments_${pmtFrom}_${pmtTo}.csv`,
        ['Ref #', 'Supplier', 'Date', 'Description', 'Amount'],
        sortedPayments.map((p) => [p.payment_number, p.supplier_name, dateKey(p.payment_date) || '', p.description || '', fmt(p.amount)])
      );
    }
  };

  const handlePrint = () => {
    if (tab === 'suppliers') {
      const tRows = sorted.map((r, i) => `
        <tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
          <td style="padding:8px 10px;font-weight:700">${esc(r.supplier_name)}</td>
          <td style="padding:8px 10px;text-align:center">${esc(r.grn_count)}</td>
          <td style="padding:8px 10px;text-align:right">${money(r.total_purchases)}</td>
          <td style="padding:8px 10px;text-align:right;color:#0f766e;font-weight:600">${money(r.total_paid)}</td>
          <td style="padding:8px 10px;text-align:right;font-weight:700;color:${num(r.balance) > 0 ? '#DC2626' : '#0f766e'}">${money(r.balance)}</td>
          <td style="padding:8px 10px;font-weight:700">${esc(r.status)}</td>
        </tr>`).join('');
      openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
        ${header('Account Payables', 'Supplier Ledger', new Date().toLocaleDateString())}
        <div class="stats" style="grid-template-columns:repeat(4,1fr)">
          <div class="stat"><div class="stat-lbl">Total Purchases</div><div class="stat-val">${money(kpiPurchases)}</div></div>
          <div class="stat"><div class="stat-lbl">Total Paid</div><div class="stat-val" style="color:#0f766e">${money(kpiPaid)}</div></div>
          <div class="stat"><div class="stat-lbl">Outstanding</div><div class="stat-val" style="color:#DC2626">${money(kpiOutstanding)}</div></div>
          <div class="stat"><div class="stat-lbl">Suppliers</div><div class="stat-val">${esc(kpiSuppliers)}</div></div>
        </div>
        <table><thead><tr><th>Supplier</th><th style="text-align:center">GRNs</th><th style="text-align:right">Purchases</th><th style="text-align:right">Paid</th><th style="text-align:right">Balance</th><th>Status</th></tr></thead>
        <tbody>${tRows}</tbody>
        <tfoot><tr class="tot"><td>TOTAL — ${sorted.length} supplier${sorted.length !== 1 ? 's' : ''}</td><td></td><td style="text-align:right">${money(fPurchases)}</td><td style="text-align:right;color:#0f766e">${money(fPaid)}</td><td style="text-align:right;color:#DC2626">${money(fBalance)}</td><td></td></tr></tfoot>
        </table>${footer()}</body></html>`);
    } else {
      const tRows = sortedPayments.map((p, i) => `
        <tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
          <td style="padding:8px 10px;font-size:11px;color:#9ca3af">${esc(p.payment_number)}</td>
          <td style="padding:8px 10px;font-weight:600">${esc(p.supplier_name)}</td>
          <td style="padding:8px 10px">${fmtDate(p.payment_date)}</td>
          <td style="padding:8px 10px;color:#64748B">${esc(p.description || '—')}</td>
          <td style="padding:8px 10px;text-align:right;font-weight:700;color:#0f766e">${money(p.amount)}</td>
        </tr>`).join('');
      openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
        ${header('AP Payments', 'Account Payables', `${pmtFrom} — ${pmtTo}`)}
        <div class="stats" style="grid-template-columns:repeat(2,1fr)">
          <div class="stat"><div class="stat-lbl">Total Payments</div><div class="stat-val">${sortedPayments.length}</div></div>
          <div class="stat"><div class="stat-lbl">Total Amount</div><div class="stat-val" style="color:#0f766e">${money(pmtTotal)}</div></div>
        </div>
        <table><thead><tr><th>Ref #</th><th>Supplier</th><th>Date</th><th>Description</th><th style="text-align:right">Amount</th></tr></thead>
        <tbody>${tRows}</tbody>
        <tfoot><tr class="tot"><td colspan="4">Total · ${sortedPayments.length} payment${sortedPayments.length !== 1 ? 's' : ''}</td><td style="text-align:right;color:#0f766e">${money(pmtTotal)}</td></tr></tfoot>
        </table>${footer()}</body></html>`);
    }
  };

  // ── Styles ──
  const btnGhost = {
    display: 'flex', alignItems: 'center', gap: 6, background: '#fff', border: `1.5px solid ${THEME.border}`,
    borderRadius: 10, padding: '0 16px', height: 40, fontSize: 13.5, fontWeight: 600, color: THEME.textMain,
  };
  const ctlSt = {
    height: 40, boxSizing: 'border-box', padding: '0 14px', border: `1.5px solid ${THEME.border}`, borderRadius: 10,
    fontSize: 13.5, outline: 'none', background: '#fff', color: THEME.textMain, fontFamily: 'inherit',
  };
  const chip = (active) => ({
    padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer',
    border: `1px solid ${active ? THEME.primary : THEME.border}`,
    background: active ? THEME.primaryLight : '#fff',
    color: active ? THEME.primary : THEME.textMuted,
  });
  const tabStyle = (active) => ({
    padding: '10px 22px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 700,
    color: active ? THEME.primary : THEME.textMuted,
    borderBottom: active ? `3px solid ${THEME.primary}` : '3px solid transparent', marginBottom: -2,
  });
  const thSt = (c, active) => ({
    padding: '13px 16px', textAlign: c.align || 'left', fontSize: 11, fontWeight: 700,
    color: active ? THEME.textMain : THEME.textMuted, letterSpacing: '0.04em', textTransform: 'uppercase',
    whiteSpace: 'nowrap', cursor: c.key ? 'pointer' : 'default', userSelect: 'none',
  });
  const tdSt = (extra) => ({ padding: '12px 16px', fontSize: 13, verticalAlign: 'middle', ...extra });
  const tableWrap = { background: '#fff', borderRadius: 16, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', border: `1px solid ${THEME.border}`, overflow: 'hidden' };
  const errBox = { margin: '14px 20px 0', padding: '10px 14px', background: THEME.dangerBg, color: '#991B1B', border: `1px solid ${THEME.dangerBdr}`, borderRadius: 10, fontSize: 13, fontWeight: 500, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 };
  const retryBtn = { background: '#fff', border: `1px solid ${THEME.dangerBdr}`, color: '#991B1B', borderRadius: 6, padding: '4px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' };

  const exportDisabled = tab === 'suppliers' ? sorted.length === 0 : sortedPayments.length === 0;
  const statusChips = [
    ['all', t('All'), enriched.length],
    ['unpaid', t('Unpaid'), statusCount('Unpaid')],
    ['partial', t('Partial'), statusCount('Partial')],
    ['paid', t('Paid'), statusCount('Paid')],
    ['no purchases', t('No Purchases'), statusCount('No Purchases')],
  ].filter(([k, , n]) => k === 'all' || n > 0 || filter === k);
  const activePmtPreset = PRESETS.find((p) => p.key === pmtPreset);

  return (
    <div style={{ padding: '28px 32px', background: THEME.bgApp, minHeight: '100%', fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      {/* ── Header (only this stays sticky) ── */}
      <div style={{ position: 'sticky', top: 0, zIndex: 10, background: THEME.bgApp, paddingBottom: 12, marginBottom: 8, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain, letterSpacing: '-0.02em' }}>{t('Account Payables')}</h2>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 4 }}>
            {t('What you owe suppliers, and what you have paid')}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button onClick={refresh} style={{ ...btnGhost, cursor: 'pointer' }}><MdRefresh size={18} /> {t('Refresh')}</button>
          <button onClick={handleExport} disabled={exportDisabled} style={{ ...btnGhost, cursor: exportDisabled ? 'not-allowed' : 'pointer', opacity: exportDisabled ? 0.5 : 1 }}>
            <MdFileDownload size={18} /> {t('Export CSV')}
          </button>
          <button onClick={handlePrint} disabled={exportDisabled} style={{ ...btnGhost, background: THEME.primary, borderColor: THEME.primary, color: '#fff', fontWeight: 700, cursor: exportDisabled ? 'not-allowed' : 'pointer', opacity: exportDisabled ? 0.5 : 1 }}>
            <MdPrint size={18} /> {t('Print')}
          </button>
        </div>
      </div>

      {/* ── KPI cards ── */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
        <StatCard icon={<MdAttachMoney />} label="Total Purchases" value={money(kpiPurchases)} sub="All GRNs" />
        <StatCard icon={<MdAccountBalanceWallet />} label="Total Paid" value={money(kpiPaid)} sub={kpiPurchases > 0 ? `${paidShare.toFixed(0)}% of purchases` : null} />
        <StatCard icon={<MdWarning />} label="Outstanding" value={money(kpiOutstanding)} tone={kpiOutstanding > 0 ? 'danger' : undefined} sub={owingCount > 0 ? `${owingCount} supplier${owingCount !== 1 ? 's' : ''} owed` : 'Nothing owed'} />
        <StatCard icon={<MdStore />} label="Suppliers" value={kpiSuppliers} sub={`${statusCount('Paid')} fully paid`} />
      </div>

      {error && (
        <div style={{ ...errBox, margin: '0 0 16px' }}>
          <span>{t("Couldn't load account payables.")}</span>
          <button onClick={load} style={retryBtn}>{t('Retry')}</button>
        </div>
      )}

      {/* ── Charts ── */}
      {tab === 'suppliers' && enriched.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 20, marginBottom: 20 }}>
          <div style={CHART_CARD}>
            <CardTitle>{t('Who You Owe Most')}</CardTitle>
            {owedData.length === 0 ? (
              <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: THEME.primary, fontSize: 14, fontWeight: 600 }}>
                ✓ {t('No outstanding balances')}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={Math.max(240, owedData.length * 40 + 20)}>
                <BarChart data={owedData} layout="vertical" margin={{ top: 4, right: 70, bottom: 0, left: 0 }} barCategoryGap="24%">
                  <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke={THEME.border} />
                  <XAxis type="number" hide domain={[0, 'auto']} />
                  <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12, fill: THEME.textMain, fontWeight: 500 }} tickFormatter={(v) => truncate(v, 18)} axisLine={false} tickLine={false} />
                  <Tooltip content={<SupplierTooltip />} cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }} />
                  <Bar dataKey="balance" fill={THEME.primary} radius={[0, 6, 6, 0]} maxBarSize={22}>
                    <LabelList dataKey="balance" position="right" formatter={(v) => money(v)} style={{ fontSize: 11, fontWeight: 700, fill: THEME.textMuted }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
          <DonutCard title={t('Supplier Status')} data={statusData} centerLabel="Suppliers" format={(v) => String(Math.round(v))} />
        </div>
      )}

      {tab === 'payments' && hasPayments && (
        <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 20, marginBottom: 20 }}>
          <div style={CHART_CARD}>
            <CardTitle>{t('Payments Trend')}</CardTitle>
            {pmtTrend.length > 1 ? (
              <ResponsiveContainer width="100%" height={260}>
                <ComposedChart data={pmtTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="apFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={THEME.primary} stopOpacity={0.25} />
                      <stop offset="100%" stopColor={THEME.primary} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="4 4" vertical={false} stroke={THEME.border} />
                  <XAxis dataKey="label" fontSize={12} tick={{ fill: THEME.textMuted, fontWeight: 500 }} axisLine={false} tickLine={false} dy={8} minTickGap={14} />
                  <YAxis fontSize={12} tick={{ fill: THEME.textMuted }} tickFormatter={axisMoney} axisLine={false} tickLine={false} width={56} allowDecimals={false} domain={[0, 'auto']} />
                  <Tooltip
                    formatter={(v) => [money(v), 'Paid']}
                    labelFormatter={(label, payload) => (payload && payload[0] ? payload[0].payload.full : label)}
                    labelStyle={{ color: THEME.textMain, fontWeight: 700, marginBottom: 4 }}
                    contentStyle={{ borderRadius: 12, border: `1px solid ${THEME.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '10px 14px' }}
                    cursor={{ stroke: THEME.primary, strokeWidth: 1, strokeDasharray: '4 4' }}
                  />
                  <Area type="monotone" dataKey="total" stroke="none" fill="url(#apFill)" />
                  <Line
                    type="monotone"
                    dataKey="total"
                    stroke={THEME.primary}
                    strokeWidth={3}
                    dot={pmtTrend.length > 31 ? false : { fill: THEME.primary, r: 4, strokeWidth: 0 }}
                    activeDot={{ r: 6, fill: '#fff', stroke: THEME.primary, strokeWidth: 2 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center', color: THEME.textMuted, fontSize: 14, textAlign: 'center' }}>
                {t('Pick a longer range to see the trend')}
              </div>
            )}
          </div>

          <div style={CHART_CARD}>
            <CardTitle>{t('Paid by Supplier')}</CardTitle>
            <ResponsiveContainer width="100%" height={Math.max(260, paidBySupplier.length * 40 + 20)}>
              <BarChart data={paidBySupplier} layout="vertical" margin={{ top: 4, right: 64, bottom: 0, left: 0 }} barCategoryGap="24%">
                <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke={THEME.border} />
                <XAxis type="number" hide domain={[0, 'auto']} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12, fill: THEME.textMain, fontWeight: 500 }} tickFormatter={(v) => truncate(v, 16)} axisLine={false} tickLine={false} />
                <Tooltip content={<SupplierTooltip />} cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }} />
                <Bar dataKey="total" fill={THEME.primaryMid} radius={[0, 6, 6, 0]} maxBarSize={22}>
                  <LabelList dataKey="total" position="right" formatter={(v) => money(v)} style={{ fontSize: 11, fontWeight: 700, fill: THEME.textMuted }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ── Tabs ── */}
      <div style={{ display: 'flex', borderBottom: `2px solid ${THEME.border}`, marginBottom: 16 }}>
        <button style={tabStyle(tab === 'suppliers')} onClick={() => setTab('suppliers')}>{t('Suppliers')}</button>
        <button style={tabStyle(tab === 'payments')} onClick={() => setTab('payments')}>{t('Payments')}</button>
      </div>

      {/* ── Suppliers tab ── */}
      {tab === 'suppliers' && (
        <>
          <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${THEME.border}`, padding: '12px 14px', marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
              <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: THEME.textLight, fontSize: 18 }} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Search supplier...')} style={{ ...ctlSt, width: '100%', paddingLeft: 38 }} />
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {statusChips.map(([k, label, n]) => (
                <button key={k} onClick={() => setFilter(k)} style={chip(filter === k)}>{label} ({n})</button>
              ))}
            </div>
          </div>

          <div style={tableWrap}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: 1050, borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: THEME.bgRow, borderBottom: `1px solid ${THEME.border}` }}>
                    {SUPPLIER_COLS.map((c, i) => {
                      const active = sort.key === c.key && c.key;
                      return (
                        <th key={i} onClick={() => toggleSort(setSort)(c.key)} style={thSt(c, active)}>
                          {c.label ? t(c.label) : ''}{active ? (sort.dir === 'desc' ? ' ▼' : ' ▲') : ''}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {loading && <tr><td colSpan={10} style={{ padding: 40, textAlign: 'center', color: THEME.textLight }}>{t('Loading...')}</td></tr>}
                  {!loading && !error && enriched.length === 0 && <tr><td colSpan={10} style={{ padding: 40, textAlign: 'center', color: THEME.textLight }}>{t('No suppliers found')}</td></tr>}
                  {!loading && enriched.length > 0 && sorted.length === 0 && <tr><td colSpan={10} style={{ padding: 40, textAlign: 'center', color: THEME.textLight }}>{t('No suppliers match your search.')}</td></tr>}
                  {!loading && pageRows.map((row, i) => {
                    const st = STATUS_STYLE[row.status] || STATUS_STYLE['No Purchases'];
                    const owing = num(row.balance) > 0;
                    return (
                      <tr key={row.id} style={{ borderBottom: `1px solid ${THEME.borderSoft}`, background: i % 2 === 0 ? '#fff' : THEME.bgRow }}>
                        <td style={tdSt()}>
                          <button onClick={() => setBreakdown(row)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700, color: THEME.primary, fontSize: 14, padding: 0, textAlign: 'left' }}>
                            {row.supplier_name} →
                          </button>
                        </td>
                        <td style={tdSt({ color: THEME.textMuted })}>{row.phone || '—'}</td>
                        <td style={tdSt({ textAlign: 'center', color: '#374151' })}>{row.grn_count}</td>
                        <td style={tdSt({ textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' })}>{money(row.total_purchases)}</td>
                        <td style={tdSt({ textAlign: 'right', color: THEME.primary, fontWeight: 600, fontVariantNumeric: 'tabular-nums' })}>{money(row.total_paid)}</td>
                        <td style={tdSt({ textAlign: 'right', fontWeight: 800, color: owing ? THEME.danger : THEME.primary, fontVariantNumeric: 'tabular-nums' })}>{money(row.balance)}</td>
                        <td style={tdSt({ minWidth: 120 })}>
                          {num(row.total_purchases) > 0 ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ flex: 1, height: 6, borderRadius: 3, background: THEME.bgApp, overflow: 'hidden' }}>
                                <div style={{ width: `${row.paidPct}%`, height: '100%', background: THEME.primary, borderRadius: 3 }} />
                              </div>
                              <span style={{ fontSize: 11, fontWeight: 700, color: THEME.textMuted, minWidth: 30, textAlign: 'right' }}>{row.paidPct.toFixed(0)}%</span>
                            </div>
                          ) : '—'}
                        </td>
                        <td style={tdSt({ color: THEME.textMuted, whiteSpace: 'nowrap' })}>{fmtDate(row.last_grn_date)}</td>
                        <td style={tdSt()}>
                          <span style={{ background: st.bg, color: st.color, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>{row.status}</span>
                        </td>
                        <td style={tdSt()}>
                          {row.status !== 'Paid' && row.status !== 'No Purchases' && (
                            <button onClick={() => setPayModal(row)} style={{ display: 'flex', alignItems: 'center', gap: 5, background: THEME.primary, color: '#fff', border: 'none', borderRadius: 8, padding: '7px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                              <MdPayment size={14} /> Pay
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {sorted.length > 0 && (
                  <tfoot>
                    <tr style={{ background: THEME.bgRow, borderTop: `2px solid ${THEME.border}` }}>
                      <td colSpan={3} style={{ padding: '14px 16px', fontWeight: 700, fontSize: 13, color: THEME.textMain }}>
                        Total{(sq || filter !== 'all') ? ` (${t('filtered')})` : ''} · {sorted.length} supplier{sorted.length !== 1 ? 's' : ''}
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: 800, fontSize: 13, color: THEME.textMain, fontVariantNumeric: 'tabular-nums' }}>{money(fPurchases)}</td>
                      <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: 800, fontSize: 13, color: THEME.primary, fontVariantNumeric: 'tabular-nums' }}>{money(fPaid)}</td>
                      <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: 800, fontSize: 15, color: fBalance > 0 ? THEME.danger : THEME.primary, fontVariantNumeric: 'tabular-nums' }}>{money(fBalance)}</td>
                      <td colSpan={4} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <Pager page={safePage} pageCount={pageCount} total={sorted.length} onPage={setPage} t={t} />
          </div>
        </>
      )}

      {/* ── Payments tab ── */}
      {tab === 'payments' && (
        <>
          <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${THEME.border}`, padding: '14px 16px', marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <select value={pmtPreset} onChange={handlePmtPreset} aria-label={t('Date range')} style={{ ...ctlSt, fontWeight: 600, minWidth: 130, cursor: 'pointer' }}>
              {PRESETS.map((p) => <option key={p.key} value={p.key}>{t(p.label)}</option>)}
              <option value="custom">{t('Custom range')}</option>
            </select>
            <input type="date" value={pmtFrom} max={pmtTo || todayKey} onChange={(e) => { if (e.target.value) { setPmtFrom(e.target.value); setPmtPreset('custom'); } }} aria-label={t('From')} style={ctlSt} />
            <span style={{ color: THEME.textLight, fontSize: 13 }}>{t('to')}</span>
            <input type="date" value={pmtTo} min={pmtFrom} max={todayKey} onChange={(e) => { if (e.target.value) { setPmtTo(e.target.value); setPmtPreset('custom'); } }} aria-label={t('To')} style={ctlSt} />
            <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
              <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: THEME.textLight, fontSize: 18 }} />
              <input value={pmtSearch} onChange={(e) => setPmtSearch(e.target.value)} placeholder={t('Search supplier, ref or description…')} style={{ ...ctlSt, width: '100%', paddingLeft: 38 }} />
            </div>
          </div>

          {!pmtRangeValid && (
            <div style={{ marginBottom: 16, padding: '10px 14px', background: THEME.warningSoft, color: '#92400E', border: `1px solid ${THEME.warningBg}`, borderRadius: 10, fontSize: 13, fontWeight: 500 }}>
              {t('"From" date must be on or before the "To" date.')}
            </div>
          )}

          <div style={tableWrap}>
            <div style={{ padding: '14px 20px', borderBottom: `1px solid ${THEME.borderSoft}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15, color: THEME.textMain }}>{t('AP Payments')}</div>
                <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>
                  {activePmtPreset ? t(activePmtPreset.title) : t('Custom range')} ({pmtFrom === pmtTo ? pmtFrom : `${pmtFrom} → ${pmtTo}`})
                </div>
              </div>
              <div style={{ fontSize: 12, color: THEME.textMuted }}>
                {filteredPayments.length} payment{filteredPayments.length !== 1 ? 's' : ''} · Total: <strong style={{ color: THEME.primary }}>{money(pmtTotal)}</strong>
              </div>
            </div>

            {pmtError && (
              <div style={errBox}>
                <span>{t("Couldn't load payments.")}</span>
                <button onClick={loadPayments} style={retryBtn}>{t('Retry')}</button>
              </div>
            )}

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: THEME.bgRow, borderBottom: `1px solid ${THEME.border}` }}>
                    {PAYMENT_COLS.map((c, i) => {
                      const active = pmtSort.key === c.key && c.key;
                      return (
                        <th key={i} onClick={() => toggleSort(setPmtSort)(c.key)} style={thSt(c, active)}>
                          {t(c.label)}{active ? (pmtSort.dir === 'desc' ? ' ▼' : ' ▲') : ''}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {pmtLoading && <tr><td colSpan={5} style={{ padding: 40, textAlign: 'center', color: THEME.textLight }}>{t('Loading...')}</td></tr>}
                  {!pmtLoading && !pmtError && payments.length === 0 && <tr><td colSpan={5} style={{ padding: 40, textAlign: 'center', color: THEME.textLight }}>{t('No payments for selected period')}</td></tr>}
                  {!pmtLoading && payments.length > 0 && sortedPayments.length === 0 && <tr><td colSpan={5} style={{ padding: 40, textAlign: 'center', color: THEME.textLight }}>{t('No payments match your search.')}</td></tr>}
                  {!pmtLoading && pmtPageRows.map((p, i) => (
                    <tr key={p.id} style={{ borderBottom: `1px solid ${THEME.borderSoft}`, background: i % 2 === 0 ? '#fff' : THEME.bgRow }}>
                      <td style={tdSt({ fontSize: 12, color: THEME.textLight, fontFamily: 'monospace' })}>{p.payment_number}</td>
                      <td style={tdSt({ fontWeight: 600, color: THEME.textMain })}>{p.supplier_name}</td>
                      <td style={tdSt({ color: '#374151', whiteSpace: 'nowrap' })}>{fmtDate(p.payment_date)}</td>
                      <td style={tdSt({ color: THEME.textMuted })}>{p.description || '—'}</td>
                      <td style={tdSt({ textAlign: 'right', fontWeight: 800, color: THEME.primary, fontSize: 14, fontVariantNumeric: 'tabular-nums' })}>{money(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                {sortedPayments.length > 0 && (
                  <tfoot>
                    <tr style={{ background: THEME.bgRow, borderTop: `2px solid ${THEME.border}` }}>
                      <td colSpan={4} style={{ padding: '14px 16px', fontWeight: 700, color: THEME.textMain, fontSize: 13 }}>
                        Total{pq ? ` (${t('filtered')})` : ''} · {sortedPayments.length} payment{sortedPayments.length !== 1 ? 's' : ''}
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: 800, color: THEME.primary, fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>{money(pmtTotal)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <Pager page={safePmtPage} pageCount={pmtPageCount} total={sortedPayments.length} onPage={setPmtPage} t={t} />
          </div>
        </>
      )}

      {payModal && <PayModal supplier={payModal} onPaid={() => { setPayModal(null); load(); }} onClose={() => setPayModal(null)} />}
      {breakdown && <BreakdownModal supplier={breakdown} onClose={() => setBreakdown(null)} onRefresh={load} />}
    </div>
  );
}