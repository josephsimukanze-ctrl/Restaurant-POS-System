import React, { useEffect, useState, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  MdRefresh,
  MdClose,
  MdPrint,
  MdFileDownload,
  MdSearch,
  MdReceiptLong,
  MdAttachMoney,
  MdTrendingUp,
  MdTableRestaurant,
  MdHotel,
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
  Legend,
  LabelList,
  ResponsiveContainer,
} from 'recharts';
import { openPrint, a4, header, footer } from '../../utils/print';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';
const PAGE_SIZE = 25;

// ── Theme (one teal accent + neutral slate, matches Dashboard) ───────────────
const THEME = {
  primary:      '#0F766E',
  primaryDark:  '#115E59',
  primaryLight: '#F0FDFA',
  primarySoft:  '#99F6E4',
  primaryMid:   '#5EEAD4',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  blue:         '#3B82F6',
};

const DONUT_COLORS = ['#0F766E', '#14B8A6', '#5EEAD4', '#94A3B8', '#CBD5E1', '#475569'];

// ── Date helpers ──────────────────────────────────────────────────────────────
// "Today" and range keys use the UTC calendar date, exactly like the original
// report did (toISOString), so they line up with how the server filters by date.
const isoToday = () => new Date().toISOString().slice(0, 10);
const shiftDay = (key, n) => {
  const d = new Date(key + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const keyToDate = (k) => new Date(k + 'T00:00:00Z');
const fmtShortKey = (k) =>
  keyToDate(k).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEK_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// Server timestamps are UTC. Accepts "YYYY-MM-DD HH:MM:SS" and full ISO strings.
const parseTs = (d) => {
  if (!d) return new Date(NaN);
  if (d instanceof Date) return d;
  const s = String(d);
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  return new Date(hasTz ? s : s.replace(' ', 'T') + 'Z');
};
const fmt = (d) => {
  const x = parseTs(d);
  return isNaN(x) ? '—' : x.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
const fmtTime = (d) => {
  const x = parseTs(d);
  return isNaN(x) ? '—' : x.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};
const utcKey = (d) => {
  const x = parseTs(d);
  return isNaN(x) ? null : x.toISOString().slice(0, 10);
};
const fmtHour = (h) => `${h % 12 === 0 ? 12 : h % 12}${h % 24 < 12 ? 'am' : 'pm'}`;

const num = (v) => parseFloat(v) || 0;
const money = (v) => `$${num(v).toFixed(2)}`;
const axisMoney = (v) => {
  const a = Math.abs(v);
  return `${v < 0 ? '-' : ''}$${a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a}`;
};
const truncate = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));
const deltaOf = (cur, prev) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const PRESETS = [
  { key: 'today',     label: 'Today',      title: 'Today' },
  { key: 'yesterday', label: 'Yesterday',  title: 'Yesterday' },
  { key: '7d',        label: '7 days',     title: 'Last 7 Days',   days: 7 },
  { key: '1m',        label: '1 month',    title: 'Last 1 Month',  days: 30 },
  { key: '3m',        label: '3 months',   title: 'Last 3 Months', days: 90 },
  { key: '6m',        label: '6 months',   title: 'Last 6 Months', days: 180 },
  { key: '1y',        label: '1 year',     title: 'Last 1 Year',   days: 365 },
];

const rangeFor = (key) => {
  const today = isoToday();
  if (key === 'today') return { from: today, to: today };
  if (key === 'yesterday') {
    const y = shiftDay(today, -1);
    return { from: y, to: y };
  }
  const p = PRESETS.find((x) => x.key === key);
  return { from: shiftDay(today, -((p?.days || 1) - 1)), to: today };
};

/** Buckets daily totals: ≤31 days → daily, ≤~6 months → weekly, longer → monthly. */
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
        full: d.toLocaleDateString('en-GB', {
          weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
        }),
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

const ITEM_STATUS = {
  pending:    { bg: THEME.bgApp,        color: THEME.textMuted },
  in_kitchen: { bg: THEME.bgApp,        color: THEME.textMuted },
  in_bar:     { bg: THEME.bgApp,        color: THEME.textMuted },
  ready:      { bg: THEME.primaryLight, color: THEME.primary },
  served:     { bg: THEME.bgApp,        color: THEME.textMuted },
};

const CHART_CARD = {
  background: '#fff',
  borderRadius: 14,
  boxShadow: '0 2px 10px rgba(0,0,0,0.06)',
  border: `1px solid ${THEME.border}`,
  padding: '20px 22px',
  minWidth: 0,
};

// ── Summary card (single accent colour, same style as the Dashboard) ─────────
function StatCard({ label, value, sub, icon, delta }) {
  return (
    <div style={{ background: '#fff', borderRadius: 14, padding: '18px 20px', border: `1px solid ${THEME.border}`, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', display: 'flex', alignItems: 'center', gap: 14, position: 'relative', overflow: 'hidden', flex: '1 1 0', minWidth: 190 }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: THEME.primary }} />
      <div style={{ width: 44, height: 44, borderRadius: 12, background: THEME.primaryLight, color: THEME.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>{icon}</div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: THEME.textMain, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 3, fontWeight: 500 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: THEME.textLight, marginTop: 2 }}>{sub}</div>}
        {delta && delta.pct !== null && (
          <div style={{ fontSize: 11, fontWeight: 700, marginTop: 3, color: delta.pct >= 0 ? THEME.primary : THEME.danger }}>
            {delta.pct >= 0 ? '▲' : '▼'} {Math.abs(delta.pct).toFixed(1)}%{' '}
            <span style={{ color: THEME.textLight, fontWeight: 500 }}>{delta.label}</span>
          </div>
        )}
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

/** Tooltip for bars that carry { total, orders } (hours, weekdays, cashiers). */
function MetricTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const p = payload[0].payload;
  const avg = p.orders > 0 ? p.total / p.orders : 0;
  const row = (l, v, strong) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, marginTop: 4 }}>
      <span style={{ color: THEME.textMuted }}>{l}</span>
      <span style={{ fontWeight: strong ? 800 : 700, color: strong ? THEME.primary : THEME.textMain, fontVariantNumeric: 'tabular-nums' }}>{v}</span>
    </div>
  );
  return (
    <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${THEME.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '10px 14px', fontSize: 13, minWidth: 170 }}>
      <div style={{ fontWeight: 700, color: THEME.textMain }}>{p.full || p.label || p.name}</div>
      {row('Revenue', money(p.total), true)}
      {row('Orders', p.orders)}
      {row('Avg order', money(avg))}
    </div>
  );
}

/** Vertical bars with the highest bar emphasised. */
function MetricBars({ data, xKey, height = 220 }) {
  const max = data.reduce((m, d) => Math.max(m, d.total), 0);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid strokeDasharray="4 4" vertical={false} stroke={THEME.border} />
        <XAxis dataKey={xKey} fontSize={12} tick={{ fill: THEME.textMuted, fontWeight: 500 }} axisLine={false} tickLine={false} dy={8} interval={0} />
        <YAxis fontSize={12} tick={{ fill: THEME.textMuted }} tickFormatter={axisMoney} axisLine={false} tickLine={false} width={52} allowDecimals={false} domain={[0, 'auto']} />
        <Tooltip content={<MetricTooltip />} cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }} />
        <Bar dataKey="total" radius={[5, 5, 0, 0]} maxBarSize={38}>
          {data.map((d, i) => (
            <Cell key={i} fill={max > 0 && d.total === max ? THEME.primary : THEME.primarySoft} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Donut with live centre label + legend (same look as the Dashboard). */
function DonutCard({ title, data, centerLabel = 'Total' }) {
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
                {money(hv ? hv.value : total)}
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
                      <span style={{ fontSize: 12, color: THEME.textMuted, fontVariantNumeric: 'tabular-nums' }}>{money(d.value)}</span>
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

// ── View Order Modal ──────────────────────────────────────────────────────────
function ViewModal({ orderId, onClose, onReverse, canReverse }) {
  const [order, setOrder]         = useState(null);
  const [loading, setLoading]     = useState(true);
  const [reversing, setReversing] = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();

  useEscape(onClose);

  useEffect(() => {
    axios.get(`${API}/orders/${orderId}`)
      .then(r => setOrder(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [orderId]);

  const handleReverse = async () => {
    if (!await confirm(`Reverse order ${order.order_number}? This will restore all stock and remove the payment record.`, { title: 'Reverse Order', confirmText: 'Reverse', danger: true })) return;
    setReversing(true);
    try {
      await axios.post(`${API}/orders/${orderId}/reverse`);
      onReverse();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to reverse order.');
    } finally { setReversing(false); }
  };

  const printReceipt = () => {
    if (!order) return;
    const rows = (order.items || []).map(i => `
      <tr><td colspan="3" style="font-weight:700;padding-top:6px">${esc(i.item_name)}</td></tr>
      <tr><td style="padding-left:10px;color:#555">${esc(i.qty)}×</td><td style="text-align:right">${money(i.unit_price)}</td><td style="text-align:right;font-weight:700">${money(i.line_total)}</td></tr>
      ${i.modifier_summary ? `<tr><td colspan="3" style="padding-left:10px;font-size:10px;color:#888">${esc(i.modifier_summary)}</td></tr>` : ''}
    `).join('');
    const location = order.table_number ? `Table ${esc(order.table_number)}` : order.guest_name ? `Room — ${esc(order.guest_name)}` : 'Order';
    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
    <style>@page{size:80mm auto;margin:3mm}body{font-family:'Courier New',monospace;font-size:11px;width:74mm}table{width:100%;border-collapse:collapse}.c{text-align:center}.div{text-align:center;margin:4px 0;font-size:10px}</style>
    </head><body>
    <div class="c" style="font-size:14px;font-weight:800">SIDAN Lodge &amp; Restaurant</div>
    <div class="div">========================================</div>
    <div class="c" style="font-size:12px;font-weight:700">RECEIPT</div>
    <div class="div">========================================</div>
    <table>
      <tr><td>Order #</td><td style="text-align:right;font-weight:700">${esc(order.order_number)}</td></tr>
      <tr><td>Date</td><td style="text-align:right">${fmt(order.created_at)}</td></tr>
      <tr><td>Time</td><td style="text-align:right">${fmtTime(order.created_at)}</td></tr>
      <tr><td>Location</td><td style="text-align:right">${location}</td></tr>
    </table>
    <div class="div">----------------------------------------</div>
    <table>${rows}</table>
    <div class="div">----------------------------------------</div>
    <table>
      <tr style="font-size:14px;font-weight:800"><td>TOTAL</td><td style="text-align:right">${money(order.total_amount)}</td></tr>
    </table>
    <div class="div">========================================</div>
    <div class="c">Thank you!</div>
    </body></html>`;
    const w = window.open('', '_blank', 'width=420,height=600');
    if (!w) return;
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 250);
  };

  return (
    <>
    {ConfirmDialog}
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, width: 420, maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(0,0,0,0.35)', display: 'flex', flexDirection: 'column' }}>
        {loading ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#94a3b8' }}>Loading...</div>
        ) : !order ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#ef4444' }}>Order not found</div>
        ) : (
          <>
            <div style={{ padding: '28px 28px 20px', fontFamily: 'monospace' }}>
              {/* Header */}
              <div style={{ textAlign: 'center', marginBottom: 16 }}>
                <div style={{ fontSize: 16, fontWeight: 800, fontFamily: 'sans-serif' }}>SIDAN Lodge &amp; Restaurant</div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Official Receipt</div>
                {order.status === 'reversed' && (
                  <div style={{ marginTop: 8, display: 'inline-block', background: '#fee2e2', color: '#dc2626', borderRadius: 20, padding: '3px 12px', fontSize: 11, fontWeight: 700 }}>✕ REVERSED</div>
                )}
              </div>

              <div style={{ borderTop: '1px dashed #d1d5db', margin: '12px 0' }} />

              {/* Order info */}
              <div style={{ fontSize: 12, marginBottom: 12 }}>
                {[
                  ['Order #',   order.order_number],
                  ['Date',      fmt(order.created_at)],
                  ['Time',      fmtTime(order.created_at)],
                  ['Location',  order.table_number ? `Table ${order.table_number}` : order.guest_name ? `Room — ${order.guest_name}` : '—'],
                  ['Type',      order.type === 'room_service' ? 'Room Service' : 'Table Order'],
                ].map(([l, v]) => (
                  <div key={l} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ color: '#64748b' }}>{l}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px dashed #d1d5db', margin: '12px 0' }} />

              {/* Items */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', fontSize: 11, color: '#64748b', marginBottom: 6, fontWeight: 600 }}>
                  <span style={{ flex: 2 }}>ITEM</span>
                  <span style={{ textAlign: 'center', width: 36 }}>QTY</span>
                  <span style={{ textAlign: 'right', width: 60 }}>PRICE</span>
                  <span style={{ textAlign: 'right', width: 64 }}>TOTAL</span>
                </div>
                {(order.items || []).map((item, i) => {
                  const ss = ITEM_STATUS[item.status] || ITEM_STATUS.pending;
                  return (
                    <div key={i} style={{ marginBottom: 6 }}>
                      <div style={{ display: 'flex', fontSize: 12, alignItems: 'center' }}>
                        <span style={{ flex: 2, fontWeight: 600 }}>{item.item_name}</span>
                        <span style={{ textAlign: 'center', width: 36 }}>{item.qty}</span>
                        <span style={{ textAlign: 'right', width: 60 }}>{money(item.unit_price)}</span>
                        <span style={{ textAlign: 'right', width: 64, fontWeight: 700 }}>{money(item.line_total)}</span>
                      </div>
                      {item.modifier_summary && <div style={{ fontSize: 10, color: THEME.textMuted, paddingLeft: 0 }}>{item.modifier_summary}</div>}
                      <span style={{ fontSize: 10, background: ss.bg, color: ss.color, padding: '1px 6px', borderRadius: 8, fontWeight: 600 }}>
                        {item.status?.replace('_', ' ')}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div style={{ borderTop: '1px dashed #d1d5db', margin: '12px 0' }} />

              {/* Total */}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 800 }}>
                <span>TOTAL</span>
                <span>{money(order.total_amount)}</span>
              </div>

              <div style={{ borderTop: '1px dashed #d1d5db', margin: '16px 0 8px' }} />
              <div style={{ textAlign: 'center', fontSize: 11, color: '#94a3b8' }}>Thank you for your visit!</div>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: 8, padding: '12px 24px 20px', borderTop: '1px solid #f1f5f9', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button onClick={onClose} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', border: '1.5px solid #e2e8f0', borderRadius: 8, background: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#374151' }}>
                <MdClose size={14} /> Close
              </button>
              <button onClick={printReceipt} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', border: 'none', borderRadius: 8, background: THEME.primary, color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>
                <MdPrint size={14} /> Print
              </button>
              {canReverse && order.status !== 'reversed' && (
                <button onClick={handleReverse} disabled={reversing} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', border: 'none', borderRadius: 8, background: reversing ? '#94a3b8' : '#ef4444', color: '#fff', cursor: reversing ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 700 }}>
                  {reversing ? 'Reversing…' : 'Reverse Order'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
    </>
  );
}

// ── Item Breakdown Modal ──────────────────────────────────────────────────────
function BreakdownModal({ item, from, to, onClose }) {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);

  useEscape(onClose);

  useEffect(() => {
    axios.get(`${API}/reports/item-breakdown`, { params: { menu_item_id: item.id, from, to } })
      .then(r => setRows(Array.isArray(r.data) ? r.data : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [item.id, from, to]);

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 700, maxHeight: '88vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 64px rgba(0,0,0,0.35)' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 16, color: '#1e293b' }}>{item.item_name}</div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{item.category_name || '—'} · {from === to ? from : `${from} → ${to}`}</div>
          </div>
          <button onClick={onClose} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '6px 14px', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#374151' }}>Close</button>
        </div>
        <div style={{ flex: 1, overflow: 'auto' }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>Loading...</div>
          ) : rows.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>No sales in this period.</div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc', position: 'sticky', top: 0 }}>
                  {['#', 'Date', 'Time', 'Order #', 'Location', 'Qty', 'Unit Price', 'Total'].map((h, i) => (
                    <th key={h} style={{ padding: '10px 14px', textAlign: i >= 5 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                    <td style={{ padding: '9px 14px', color: '#94a3b8', fontSize: 11 }}>{i + 1}</td>
                    <td style={{ padding: '9px 14px', color: '#475569', whiteSpace: 'nowrap' }}>{fmt(r.created_at)}</td>
                    <td style={{ padding: '9px 14px', color: '#94a3b8', fontSize: 12 }}>{fmtTime(r.created_at)}</td>
                    <td style={{ padding: '9px 14px', fontWeight: 700, color: THEME.primary }}>{r.order_number}</td>
                    <td style={{ padding: '9px 14px', color: '#374151' }}>{r.table_number ? `Table ${r.table_number}` : r.guest_name ? `Room — ${r.guest_name}` : '—'}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 600 }}>{r.qty}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', color: '#374151' }}>{money(r.unit_price)}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 700, color: THEME.primary }}>{money(r.line_total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: '#F8FAFC', borderBottom: `1px solid ${THEME.border}` }}>
                  <td colSpan={5} style={{ padding: '10px 14px', fontWeight: 700, color: '#374151', fontSize: 12 }}>Total · {rows.length} order{rows.length !== 1 ? 's' : ''}</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: THEME.textMain }}>{rows.reduce((s, r) => s + num(r.qty), 0)}</td>
                  <td />
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: THEME.primary }}>{money(rows.reduce((s, r) => s + num(r.line_total), 0))}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Item table columns (sortable) ─────────────────────────────────────────────
const ITEM_COLS = [
  { label: '#',             key: null },
  { label: 'Item',          key: 'item_name' },
  { label: 'Category',      key: 'category_name' },
  { label: 'Routes To',     key: 'routes_to' },
  { label: 'Qty Sold',      key: 'total_qty',     num: true },
  { label: 'Avg Price',     key: 'avg_price',     num: true },
  { label: 'Total Revenue', key: 'total_revenue', num: true },
  { label: 'Unit Cost',     key: 'unit_cost',     num: true },
  { label: 'Total Cost',    key: 'total_cost',    num: true },
  { label: 'Gross Profit',  key: 'gross_profit',  num: true },
  { label: 'Margin %',      key: 'margin',        num: true },
];

// ── Main SalesReport ──────────────────────────────────────────────────────────
export default function SalesReport() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const canReverse = user && (user.role === 'Administrator' || user.role === 'Manager');

  const initial = rangeFor('today');
  const [tab, setTab]             = useState('transactions');
  const [preset, setPreset]       = useState('today');
  const [from, setFrom]           = useState(initial.from);
  const [to, setTo]               = useState(initial.to);
  const [cashierId, setCashierId] = useState('all');
  const [location, setLocation]   = useState('all');
  const [cashiers, setCashiers]   = useState([]);

  const [transactions, setTransactions] = useState([]);
  const [prevTx, setPrevTx]             = useState(null); // previous period, for comparison
  const [txLoading, setTxLoading]       = useState(false);
  const [txError, setTxError]           = useState(false);
  const [itemSummary, setItemSummary]   = useState([]);
  const [itemLoading, setItemLoading]   = useState(false);
  const [itemError, setItemError]       = useState(false);

  const [search, setSearch]             = useState('');
  const [itemSearch, setItemSearch]     = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage]                 = useState(1);
  const [sort, setSort]                 = useState({ key: null, dir: 'desc' });

  const [viewId, setViewId]       = useState(null);
  const [breakdown, setBreakdown] = useState(null);

  const txReq   = useRef(0);
  const prevReq = useRef(0);
  const itemReq = useRef(0);

  const rangeValid = Boolean(from && to && from <= to);
  const todayKey   = isoToday();
  const spanDays   = rangeValid ? Math.round((keyToDate(to) - keyToDate(from)) / 86400000) + 1 : 0;

  // ── Data loading (stale responses are ignored) ──
  const loadCashiers = useCallback(() => {
    if (!rangeValid) return;
    axios.get(`${API}/reports/cashiers`, { params: { from, to } })
      .then(r => {
        const list = Array.isArray(r.data) ? r.data : [];
        setCashiers(list);
        // a hidden cashier filter must never stay active
        setCashierId(cur => (cur === 'all' || list.some(c => String(c.id) === String(cur)) ? cur : 'all'));
      })
      .catch(() => {});
  }, [from, to, rangeValid]);

  const loadTransactions = useCallback(() => {
    if (!rangeValid) return;
    const id = ++txReq.current;
    setTxLoading(true);
    setTxError(false);
    const params = { from, to };
    if (cashierId !== 'all') params.cashier_id = cashierId;
    if (location  !== 'all') params.location = location;
    axios.get(`${API}/reports/transactions`, { params })
      .then(r => { if (id === txReq.current) setTransactions(Array.isArray(r.data) ? r.data : []); })
      .catch(() => { if (id === txReq.current) { setTransactions([]); setTxError(true); } })
      .finally(() => { if (id === txReq.current) setTxLoading(false); });
  }, [from, to, cashierId, location, rangeValid]);

  // Same filters, for the period of equal length right before this one
  const loadPrevious = useCallback(() => {
    if (!rangeValid) return;
    const id = ++prevReq.current;
    const days = Math.round((keyToDate(to) - keyToDate(from)) / 86400000) + 1;
    const params = { from: shiftDay(from, -days), to: shiftDay(from, -1) };
    if (cashierId !== 'all') params.cashier_id = cashierId;
    if (location  !== 'all') params.location = location;
    axios.get(`${API}/reports/transactions`, { params })
      .then(r => { if (id === prevReq.current) setPrevTx(Array.isArray(r.data) ? r.data : []); })
      .catch(() => { if (id === prevReq.current) setPrevTx(null); });
  }, [from, to, cashierId, location, rangeValid]);

  const loadItemSummary = useCallback(() => {
    if (!rangeValid) return;
    const id = ++itemReq.current;
    setItemLoading(true);
    setItemError(false);
    const params = { from, to };
    if (location !== 'all') params.location = location;
    axios.get(`${API}/reports/item-summary`, { params })
      .then(r => { if (id === itemReq.current) setItemSummary(Array.isArray(r.data) ? r.data : []); })
      .catch(() => { if (id === itemReq.current) { setItemSummary([]); setItemError(true); } })
      .finally(() => { if (id === itemReq.current) setItemLoading(false); });
  }, [from, to, location, rangeValid]);

  useEffect(() => { loadCashiers(); }, [loadCashiers]);
  useEffect(() => { loadTransactions(); }, [loadTransactions]);
  useEffect(() => { loadPrevious(); }, [loadPrevious]);
  useEffect(() => { if (tab === 'byItem') loadItemSummary(); }, [tab, loadItemSummary]);
  useEffect(() => { setPage(1); }, [transactions, search, statusFilter]);

  // ── Range controls ──
  const handlePreset = (e) => {
    const v = e.target.value;
    setPreset(v);
    if (v === 'custom') return;
    const r = rangeFor(v);
    setFrom(r.from);
    setTo(r.to);
  };
  const handleFrom = (e) => { if (e.target.value) { setFrom(e.target.value); setPreset('custom'); } };
  const handleTo   = (e) => { if (e.target.value) { setTo(e.target.value);   setPreset('custom'); } };
  const resetFilters = () => {
    const r = rangeFor('today');
    setPreset('today'); setFrom(r.from); setTo(r.to);
    setCashierId('all'); setLocation('all'); setSearch(''); setItemSearch(''); setStatusFilter('all');
  };
  const refresh = () => {
    loadCashiers();
    loadTransactions();
    loadPrevious();
    if (tab === 'byItem') loadItemSummary();
  };

  // ── Derived data ──
  const closed   = transactions.filter(r => r.status === 'closed');
  const reversed = transactions.filter(r => r.status === 'reversed');
  const tableRev = closed.filter(r => r.type === 'table').reduce((s, r) => s + num(r.total_amount), 0);
  const roomRev  = closed.filter(r => r.type === 'room_service').reduce((s, r) => s + num(r.total_amount), 0);
  const totalRev = closed.reduce((s, r) => s + num(r.total_amount), 0);
  const avgOrder = closed.length > 0 ? totalRev / closed.length : 0;
  const tableOrderCount = closed.filter(r => r.type === 'table').length;
  const roomOrderCount  = closed.filter(r => r.type === 'room_service').length;

  // Previous-period comparison
  const prevClosed = (prevTx || []).filter(r => r.status === 'closed');
  const prevRev    = prevClosed.reduce((s, r) => s + num(r.total_amount), 0);
  const prevAvg    = prevClosed.length > 0 ? prevRev / prevClosed.length : 0;
  const cmpLabel   = 'vs previous period';
  const ordersDelta  = prevTx ? { pct: deltaOf(closed.length, prevClosed.length), label: cmpLabel } : null;
  const revenueDelta = prevTx ? { pct: deltaOf(totalRev, prevRev), label: cmpLabel } : null;
  const avgDelta     = prevTx ? { pct: deltaOf(avgOrder, prevAvg), label: cmpLabel } : null;

  const q = search.trim().toLowerCase();
  const visibleTx = transactions.filter(r => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (!q) return true;
    const hay = [
      r.order_number,
      r.table_number ? `table ${r.table_number}` : '',
      r.guest_name,
      r.cashier_name,
      r.type === 'room_service' ? 'room' : 'table',
    ].join(' ').toLowerCase();
    return hay.includes(q);
  });
  const visibleClosed = visibleTx.filter(r => r.status === 'closed');
  const visibleTotal  = visibleClosed.reduce((s, r) => s + num(r.total_amount), 0);

  const pageCount = Math.max(1, Math.ceil(visibleTx.length / PAGE_SIZE));
  const safePage  = Math.min(page, pageCount);
  const pageRows  = visibleTx.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Items
  const iq = itemSearch.trim().toLowerCase();
  const filteredItems = itemSummary.filter(r =>
    !iq || String(r.item_name || '').toLowerCase().includes(iq) || String(r.category_name || '').toLowerCase().includes(iq)
  );
  const sortedItems = [...filteredItems].sort((a, b) => {
    if (!sort.key) return 0;
    const col = ITEM_COLS.find(c => c.key === sort.key);
    const av = col?.num ? num(a[sort.key]) : String(a[sort.key] ?? '');
    const bv = col?.num ? num(b[sort.key]) : String(b[sort.key] ?? '');
    const cmp = col?.num ? av - bv : av.localeCompare(bv);
    return sort.dir === 'asc' ? cmp : -cmp;
  });
  const itemTotRev  = filteredItems.reduce((s, r) => s + num(r.total_revenue), 0);
  const itemTotCost = filteredItems.reduce((s, r) => s + num(r.total_cost), 0);
  const itemTotGP   = filteredItems.reduce((s, r) => s + num(r.gross_profit), 0);
  const itemTotQty  = filteredItems.reduce((s, r) => s + num(r.total_qty), 0);
  const itemTotMgn  = itemTotRev > 0 ? `${(((itemTotRev - itemTotCost) / itemTotRev) * 100).toFixed(1)}%` : '—';

  const toggleSort = (key) => {
    if (!key) return;
    setSort(s => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }));
  };

  // ── Chart data (all built from data already loaded) ──
  const totalsByDay = {};
  closed.forEach(r => {
    const k = utcKey(r.created_at);
    if (k) totalsByDay[k] = (totalsByDay[k] || 0) + num(r.total_amount);
  });
  const multiDay  = from !== to;
  const trendData = rangeValid && multiDay ? buildTrend(totalsByDay, from, to) : [];

  // Sales by hour of day (local time = when customers actually buy)
  const hourBuckets = Array.from({ length: 24 }, (_, h) => ({
    h, label: fmtHour(h), full: `${fmtHour(h)} – ${fmtHour(h + 1)}`, total: 0, orders: 0,
  }));
  closed.forEach(r => {
    const d = parseTs(r.created_at);
    if (isNaN(d)) return;
    const b = hourBuckets[d.getHours()];
    b.total += num(r.total_amount);
    b.orders += 1;
  });
  const activeHours = hourBuckets.filter(b => b.orders > 0).map(b => b.h);
  const hourData = activeHours.length
    ? hourBuckets.slice(Math.min(...activeHours), Math.max(...activeHours) + 1)
    : [];
  const peakHour = hourData.reduce((b, d) => (d.total > (b?.total || 0) ? d : b), null);

  // Sales by weekday (Mon–Sun)
  const weekBuckets = WEEK_LABELS.map((label, i) => ({ label, full: WEEK_FULL[i], total: 0, orders: 0 }));
  closed.forEach(r => {
    const d = parseTs(r.created_at);
    if (isNaN(d)) return;
    const b = weekBuckets[(d.getDay() + 6) % 7];
    b.total += num(r.total_amount);
    b.orders += 1;
  });
  const bestWeekday = weekBuckets.reduce((b, d) => (d.total > b.total ? d : b), weekBuckets[0]);

  // Sales by cashier
  const cashierMap = {};
  closed.forEach(r => {
    const n = r.cashier_name || '—';
    if (!cashierMap[n]) cashierMap[n] = { name: n, total: 0, orders: 0 };
    cashierMap[n].total += num(r.total_amount);
    cashierMap[n].orders += 1;
  });
  const cashierData = Object.values(cashierMap).sort((a, b) => b.total - a.total).slice(0, 8);

  const splitData = [
    { name: 'Table orders', value: tableRev, color: DONUT_COLORS[0] },
    { name: 'Room service', value: roomRev,  color: DONUT_COLORS[2] },
  ];

  const hasSales      = closed.length > 0 && totalRev > 0;
  const showWeekday   = hasSales && spanDays >= 7;
  const showCashier   = hasSales && cashierData.length > 1;
  const showHourExtra = hasSales && multiDay && hourData.length > 0;

  // By-item charts
  const topItemsChart = [...itemSummary]
    .sort((a, b) => num(b.total_revenue) - num(a.total_revenue))
    .slice(0, 10)
    .map(r => ({ name: r.item_name, revenue: num(r.total_revenue), profit: num(r.gross_profit) }));

  const catRevMap = {};
  itemSummary.forEach(r => {
    const c = r.category_name || 'Uncategorized';
    catRevMap[c] = (catRevMap[c] || 0) + num(r.total_revenue);
  });
  const catSorted = Object.entries(catRevMap).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  const catData = catSorted.slice(0, 5).map((c, i) => ({ ...c, color: DONUT_COLORS[i] }));
  if (catSorted.length > 5) {
    catData.push({ name: 'Other', value: catSorted.slice(5).reduce((s, c) => s + c.value, 0), color: DONUT_COLORS[5] });
  }
  const showItemCharts = tab === 'byItem' && topItemsChart.length > 0 && topItemsChart.some(i => i.revenue > 0);

  // ── Export / print ──
  const handleExport = () => {
    if (tab === 'byItem') {
      downloadCsv(
        `sales-by-item_${from}_${to}.csv`,
        ['Item', 'Category', 'Routes To', 'Qty Sold', 'Avg Price', 'Total Revenue', 'Unit Cost', 'Total Cost', 'Gross Profit', 'Margin %'],
        sortedItems.map(r => {
          const hasCost = num(r.unit_cost) > 0;
          return [
            r.item_name, r.category_name || '', r.routes_to,
            num(r.total_qty).toFixed(0), num(r.avg_price).toFixed(2), num(r.total_revenue).toFixed(2),
            hasCost ? num(r.unit_cost).toFixed(2) : '', hasCost ? num(r.total_cost).toFixed(2) : '',
            num(r.gross_profit).toFixed(2), hasCost ? num(r.margin).toFixed(1) : '',
          ];
        })
      );
      return;
    }
    downloadCsv(
      `sales-transactions_${from}_${to}.csv`,
      ['Order #', 'Date', 'Time', 'Type', 'Location', 'Items', 'Total', 'Cashier', 'Status'],
      visibleTx.map(r => [
        r.order_number, fmt(r.created_at), fmtTime(r.created_at),
        r.type === 'room_service' ? 'Room' : 'Table',
        r.table_number ? `Table ${r.table_number}` : r.guest_name || '',
        r.item_count, num(r.total_amount).toFixed(2), r.cashier_name || '',
        r.status === 'reversed' ? 'Reversed' : 'Closed',
      ])
    );
  };

  const handlePrint = () => {
    if (tab === 'byItem') {
      const iRows = sortedItems.map((r, i) => {
        const hasCost = num(r.unit_cost) > 0;
        const mgn = hasCost ? num(r.margin).toFixed(1) + '%' : '—';
        return `<tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
          <td style="text-align:right;color:#9ca3af">${i + 1}</td>
          <td style="font-weight:700">${esc(r.item_name)}</td>
          <td style="color:#6b7280">${esc(r.category_name || '—')}</td>
          <td style="text-transform:capitalize;font-size:10px">${esc(r.routes_to)}</td>
          <td style="text-align:right;font-weight:700">${num(r.total_qty).toFixed(0)}</td>
          <td style="text-align:right;color:#6b7280">${money(r.avg_price)}</td>
          <td style="text-align:right;font-weight:700;color:#0f766e">${money(r.total_revenue)}</td>
          <td style="text-align:right;color:#6b7280">${hasCost ? money(r.unit_cost) : '—'}</td>
          <td style="text-align:right;color:#6b7280">${hasCost ? money(r.total_cost) : '—'}</td>
          <td style="text-align:right;font-weight:700;color:${num(r.gross_profit) >= 0 ? '#0f766e' : '#dc2626'}">${money(r.gross_profit)}</td>
          <td style="text-align:right">${mgn}</td>
        </tr>`;
      }).join('');
      openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}td,th{font-size:11px}th{font-size:10px}</style></head><body>
        ${header('Sales by Item', 'Reports', `${from} — ${to}`)}
        <div class="stats" style="grid-template-columns:repeat(4,1fr)">
          <div class="stat"><div class="stat-lbl">Total Items</div><div class="stat-val">${filteredItems.length}</div></div>
          <div class="stat"><div class="stat-lbl">Total Revenue</div><div class="stat-val" style="color:#0f766e">${money(itemTotRev)}</div></div>
          <div class="stat"><div class="stat-lbl">Total Cost</div><div class="stat-val" style="color:#334155">${money(itemTotCost)}</div></div>
          <div class="stat"><div class="stat-lbl">Gross Profit</div><div class="stat-val" style="color:#0f766e">${money(itemTotGP)}</div></div>
        </div>
        <table><thead><tr><th style="text-align:right">#</th><th>Item</th><th>Category</th><th>Route</th><th style="text-align:right">Qty</th><th style="text-align:right">Avg Price</th><th style="text-align:right">Revenue</th><th style="text-align:right">Unit Cost</th><th style="text-align:right">Total Cost</th><th style="text-align:right">Gross Profit</th><th style="text-align:right">Margin</th></tr></thead>
        <tbody>${iRows}</tbody>
        <tfoot><tr class="tot"><td colspan="4">Total · ${filteredItems.length} items</td><td style="text-align:right">${itemTotQty.toFixed(0)}</td><td></td><td style="text-align:right;color:#0f766e">${money(itemTotRev)}</td><td></td><td style="text-align:right">${money(itemTotCost)}</td><td style="text-align:right;color:#0f766e">${money(itemTotGP)}</td><td style="text-align:right">${itemTotMgn}</td></tr></tfoot>
        </table>${footer()}</body></html>`);
      return;
    }

    const pTable = visibleClosed.filter(r => r.type === 'table').reduce((s, r) => s + num(r.total_amount), 0);
    const pRoom  = visibleClosed.filter(r => r.type === 'room_service').reduce((s, r) => s + num(r.total_amount), 0);
    const pRev   = visibleTx.filter(r => r.status === 'reversed').length;
    const tRows = visibleTx.map((r, i) => {
      const isRev = r.status === 'reversed';
      return `<tr style="${isRev ? 'opacity:.6;background:#fff1f2' : i % 2 === 1 ? 'background:#fafafa' : ''}">
        <td style="font-weight:700">${esc(r.order_number)}</td>
        <td>${fmt(r.created_at)}</td><td style="color:#9ca3af;font-size:10px">${fmtTime(r.created_at)}</td>
        <td>${r.type === 'room_service' ? 'Room' : 'Table'}</td>
        <td>${r.table_number ? 'Table ' + esc(r.table_number) : esc(r.guest_name || '—')}</td>
        <td style="text-align:right">${esc(r.item_count)}</td>
        <td style="text-align:right;font-weight:700;${isRev ? 'text-decoration:line-through;color:#9ca3af' : 'color:#0f766e'}">${money(r.total_amount)}</td>
        <td style="font-size:10px">${esc(r.cashier_name || '—')}</td>
      </tr>`;
    }).join('');
    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('Sales Report', 'Reports', `${from} — ${to}`)}
      <div class="stats" style="grid-template-columns:repeat(5,1fr)">
        <div class="stat"><div class="stat-lbl">Total Orders</div><div class="stat-val">${visibleClosed.length}</div></div>
        <div class="stat"><div class="stat-lbl">Total Revenue</div><div class="stat-val" style="color:#0f766e">${money(visibleTotal)}</div></div>
        <div class="stat"><div class="stat-lbl">Table Revenue</div><div class="stat-val" style="color:#334155">${money(pTable)}</div></div>
        <div class="stat"><div class="stat-lbl">Room Revenue</div><div class="stat-val" style="color:#0f766e">${money(pRoom)}</div></div>
        <div class="stat"><div class="stat-lbl">Reversals</div><div class="stat-val" style="color:#dc2626">${pRev}</div></div>
      </div>
      <table><thead><tr><th>Order #</th><th>Date</th><th>Time</th><th>Type</th><th>Location</th><th style="text-align:right">Items</th><th style="text-align:right">Total</th><th>Cashier</th></tr></thead>
      <tbody>${tRows}</tbody>
      <tfoot><tr class="tot"><td colspan="6">Total · ${visibleClosed.length} orders</td><td style="text-align:right;color:#0f766e">${money(visibleTotal)}</td><td></td></tr></tfoot>
      </table>${footer()}</body></html>`);
  };

  // ── Styles ──
  const inputStyle = { padding: '9px 12px', border: `1.5px solid ${THEME.border}`, borderRadius: 8, fontSize: 13, outline: 'none', background: '#f8fafc', color: THEME.textMain, fontFamily: 'inherit' };
  const labelStyle = { fontSize: 11, fontWeight: 700, color: THEME.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 5 };
  const tabStyle = (active) => ({
    padding: '10px 22px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 14,
    fontWeight: 700, color: active ? THEME.primary : THEME.textMuted,
    borderBottom: active ? `3px solid ${THEME.primary}` : '3px solid transparent', marginBottom: -2,
  });
  const btnGhost = { display: 'flex', alignItems: 'center', gap: 6, background: '#fff', border: `1px solid ${THEME.border}`, borderRadius: 8, padding: '9px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#374151' };
  const cardWrap = { background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.06)', border: `1px solid ${THEME.border}`, overflow: 'hidden' };
  const chip = (active) => ({
    padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer',
    border: `1px solid ${active ? THEME.primary : THEME.border}`,
    background: active ? THEME.primaryLight : '#fff',
    color: active ? THEME.primary : THEME.textMuted,
  });
  const errBox = { margin: '14px 20px 0', padding: '10px 14px', background: THEME.dangerLight, color: '#991B1B', border: `1px solid ${THEME.danger}40`, borderRadius: 10, fontSize: 13, fontWeight: 500, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 };
  const retryBtn = { background: '#fff', border: `1px solid ${THEME.danger}55`, color: '#991B1B', borderRadius: 6, padding: '4px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' };

  const exportDisabled = tab === 'byItem' ? filteredItems.length === 0 : visibleTx.length === 0;
  const activePreset = PRESETS.find(p => p.key === preset);
  const rangeLabel = from === to ? from : `${from} → ${to}`;

  const locationSub =
    location === 'kitchen' ? 'Kitchen items only'
    : location === 'bar' ? 'Bar items only'
    : location === 'lodge' ? 'Lodge only'
    : 'All locations';

  return (
    <div style={{ padding: 32, background: THEME.bgApp, minHeight: '100vh', fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>

      {/* Page header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 16, position: 'sticky', top: 0, zIndex: 10, background: THEME.bgApp, paddingBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: THEME.textMain, letterSpacing: '-0.02em' }}>{t('Sales Report')}</h2>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 2 }}>
            {t('View and filter completed sales transactions')} · <strong style={{ color: THEME.textMain }}>{activePreset ? t(activePreset.title) : t('Custom range')}</strong> ({rangeLabel})
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={refresh} title={t('Refresh')} style={btnGhost}><MdRefresh size={16} /> {t('Refresh')}</button>
          <button onClick={handleExport} disabled={exportDisabled} style={{ ...btnGhost, opacity: exportDisabled ? 0.5 : 1, cursor: exportDisabled ? 'not-allowed' : 'pointer' }}>
            <MdFileDownload size={16} /> {t('Export CSV')}
          </button>
          <button onClick={handlePrint} disabled={exportDisabled} style={{ ...btnGhost, background: THEME.primary, borderColor: THEME.primary, color: '#fff', opacity: exportDisabled ? 0.5 : 1, cursor: exportDisabled ? 'not-allowed' : 'pointer' }}>
            <MdPrint size={16} /> {t('Print')}
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${THEME.border}`, padding: '18px 20px', marginBottom: 14, display: 'flex', gap: 14, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div>
          <div style={labelStyle}>{t('Date range')}</div>
          <select value={preset} onChange={handlePreset} style={{ ...inputStyle, fontWeight: 600, minWidth: 130, cursor: 'pointer' }}>
            {PRESETS.map(p => <option key={p.key} value={p.key}>{t(p.label)}</option>)}
            <option value="custom">{t('Custom range')}</option>
          </select>
        </div>
        <div>
          <div style={labelStyle}>{t('From')}</div>
          <input type="date" value={from} max={to || todayKey} onChange={handleFrom} style={inputStyle} />
        </div>
        <div>
          <div style={labelStyle}>{t('To')}</div>
          <input type="date" value={to} min={from} max={todayKey} onChange={handleTo} style={inputStyle} />
        </div>
        <div>
          <div style={labelStyle}>{t('Location')}</div>
          <select value={location} onChange={e => setLocation(e.target.value)} style={{ ...inputStyle, paddingRight: 28, cursor: 'pointer' }}>
            <option value="all">{t('All Locations')}</option>
            <option value="kitchen">Kitchen</option>
            <option value="bar">Bar</option>
            <option value="lodge">Lodge (Room Service)</option>
          </select>
        </div>
        {cashiers.length > 1 && (
          <div>
            <div style={labelStyle}>{t('Cashier')}</div>
            <select value={cashierId} onChange={e => setCashierId(e.target.value)} style={{ ...inputStyle, paddingRight: 28, cursor: 'pointer' }}>
              <option value="all">{t('All Cashiers')}</option>
              {cashiers.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
            </select>
          </div>
        )}
        <button onClick={resetFilters} style={{ display: 'flex', alignItems: 'center', gap: 6, background: THEME.bgApp, color: '#374151', border: 'none', borderRadius: 8, padding: '10px 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
          {t('Reset Today')}
        </button>
      </div>

      {!rangeValid && (
        <div style={{ marginBottom: 14, padding: '10px 14px', background: THEME.warningLight, color: '#92400E', border: `1px solid ${THEME.warning}55`, borderRadius: 10, fontSize: 13, fontWeight: 500 }}>
          {t('"From" date must be on or before the "To" date.')}
        </div>
      )}

      {/* Summary cards */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 20, flexWrap: 'wrap' }}>
        <StatCard label="Total Orders"    value={closed.length}   sub={`${reversed.length} reversed`} icon={<MdReceiptLong />} delta={ordersDelta} />
        <StatCard label="Total Revenue"   value={money(totalRev)} sub={locationSub} icon={<MdAttachMoney />} delta={revenueDelta} />
        <StatCard label="Avg Order Value" value={money(avgOrder)} sub={`across ${closed.length} order${closed.length !== 1 ? 's' : ''}`} icon={<MdTrendingUp />} delta={avgDelta} />
        <StatCard label={location === 'bar' ? 'Bar Revenue' : location === 'lodge' ? 'Lodge Revenue' : 'Kitchen Revenue'} value={money(tableRev)} sub={`${tableOrderCount} table order${tableOrderCount !== 1 ? 's' : ''}`} icon={<MdTableRestaurant />} />
        <StatCard label="Room Revenue"    value={money(roomRev)}  sub={`${roomOrderCount} room order${roomOrderCount !== 1 ? 's' : ''}`} icon={<MdHotel />} />
      </div>

      {/* ── Charts: transactions ── */}
      {tab === 'transactions' && hasSales && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 20, marginBottom: 20 }}>
            {multiDay ? (
              <div style={CHART_CARD}>
                <CardTitle>{t('Revenue Trend')}</CardTitle>
                <ResponsiveContainer width="100%" height={260}>
                  <ComposedChart data={trendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="srFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={THEME.primary} stopOpacity={0.25} />
                        <stop offset="100%" stopColor={THEME.primary} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="4 4" vertical={false} stroke={THEME.border} />
                    <XAxis dataKey="label" fontSize={12} tick={{ fill: THEME.textMuted, fontWeight: 500 }} axisLine={false} tickLine={false} dy={8} minTickGap={14} />
                    <YAxis fontSize={12} tick={{ fill: THEME.textMuted }} tickFormatter={axisMoney} axisLine={false} tickLine={false} width={56} allowDecimals={false} domain={[0, 'auto']} />
                    <Tooltip
                      formatter={(v) => [money(v), t('Revenue')]}
                      labelFormatter={(label, payload) => (payload && payload[0] ? payload[0].payload.full : label)}
                      labelStyle={{ color: THEME.textMain, fontWeight: 700, marginBottom: 4 }}
                      contentStyle={{ borderRadius: 12, border: `1px solid ${THEME.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '10px 14px' }}
                      cursor={{ stroke: THEME.primary, strokeWidth: 1, strokeDasharray: '4 4' }}
                    />
                    <Area type="monotone" dataKey="total" stroke="none" fill="url(#srFill)" />
                    <Line
                      type="monotone"
                      dataKey="total"
                      stroke={THEME.primary}
                      strokeWidth={3}
                      dot={trendData.length > 31 ? false : { fill: THEME.primary, r: 4, strokeWidth: 0 }}
                      activeDot={{ r: 6, fill: '#fff', stroke: THEME.primary, strokeWidth: 2 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div style={CHART_CARD}>
                <CardTitle right={peakHour && <span style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 600 }}>{t('Peak')}: <strong style={{ color: THEME.primary }}>{peakHour.label}</strong></span>}>
                  {t('Sales by Hour')}
                </CardTitle>
                <MetricBars data={hourData} xKey="label" height={260} />
              </div>
            )}

            <DonutCard title={t('Table vs Room Revenue')} data={splitData} />
          </div>

          {(showHourExtra || showWeekday || showCashier) && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 20, marginBottom: 20 }}>
              {showHourExtra && (
                <div style={CHART_CARD}>
                  <CardTitle right={peakHour && <span style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 600 }}>{t('Peak')}: <strong style={{ color: THEME.primary }}>{peakHour.label}</strong></span>}>
                    {t('Sales by Hour')}
                  </CardTitle>
                  <MetricBars data={hourData} xKey="label" />
                </div>
              )}

              {showWeekday && (
                <div style={CHART_CARD}>
                  <CardTitle right={bestWeekday.total > 0 && <span style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 600 }}>{t('Best')}: <strong style={{ color: THEME.primary }}>{bestWeekday.full}</strong></span>}>
                    {t('Sales by Weekday')}
                  </CardTitle>
                  <MetricBars data={weekBuckets} xKey="label" />
                </div>
              )}

              {showCashier && (
                <div style={CHART_CARD}>
                  <CardTitle>{t('Sales by Cashier')}</CardTitle>
                  <ResponsiveContainer width="100%" height={Math.max(220, cashierData.length * 40 + 20)}>
                    <BarChart data={cashierData} layout="vertical" margin={{ top: 4, right: 64, bottom: 0, left: 0 }} barCategoryGap="24%">
                      <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke={THEME.border} />
                      <XAxis type="number" hide domain={[0, 'auto']} />
                      <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12, fill: THEME.textMain, fontWeight: 500 }} tickFormatter={(v) => truncate(v, 16)} axisLine={false} tickLine={false} />
                      <Tooltip content={<MetricTooltip />} cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }} />
                      <Bar dataKey="total" fill={THEME.primary} radius={[0, 6, 6, 0]} maxBarSize={22}>
                        <LabelList dataKey="total" position="right" formatter={(v) => money(v)} style={{ fontSize: 11, fontWeight: 700, fill: THEME.textMuted }} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ── Charts: by item ── */}
      {showItemCharts && (
        <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 20, marginBottom: 20 }}>
          <div style={CHART_CARD}>
            <CardTitle>{t('Top 10 Items — Revenue vs Profit')}</CardTitle>
            <ResponsiveContainer width="100%" height={Math.max(280, topItemsChart.length * 46 + 50)}>
              <BarChart data={topItemsChart} layout="vertical" margin={{ top: 0, right: 70, bottom: 0, left: 0 }} barCategoryGap="22%" barGap={2}>
                <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke={THEME.border} />
                <XAxis type="number" hide domain={[0, 'auto']} />
                <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 12, fill: THEME.textMain, fontWeight: 500 }} tickFormatter={(v) => truncate(v, 20)} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v, name) => [money(v), name]}
                  labelStyle={{ color: THEME.textMain, fontWeight: 700, marginBottom: 4 }}
                  contentStyle={{ borderRadius: 12, border: `1px solid ${THEME.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '10px 14px' }}
                  cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }}
                />
                <Legend verticalAlign="top" align="right" height={30} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12.5, fontWeight: 500, color: THEME.textMuted }} />
                <Bar dataKey="revenue" name={t('Revenue')} fill={THEME.primary} radius={[0, 5, 5, 0]} maxBarSize={14}>
                  <LabelList dataKey="revenue" position="right" formatter={(v) => money(v)} style={{ fontSize: 11, fontWeight: 700, fill: THEME.textMuted }} />
                </Bar>
                <Bar dataKey="profit" name={t('Gross Profit')} fill={THEME.primarySoft} radius={[0, 5, 5, 0]} maxBarSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <DonutCard title={t('Revenue by Category')} data={catData} />
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: `2px solid ${THEME.border}`, marginBottom: 20 }}>
        <button style={tabStyle(tab === 'transactions')} onClick={() => setTab('transactions')}>{t('Transactions')}</button>
        <button style={tabStyle(tab === 'byItem')} onClick={() => setTab('byItem')}>{t('By Item')}</button>
      </div>

      {/* ── Transactions Tab ── */}
      {tab === 'transactions' && (
        <div style={cardWrap}>
          <div style={{ padding: '14px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, color: '#1e293b' }}>{t('Sales Transactions')}</div>
              <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>{transactions.length} records · {closed.length} active</div>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 6 }}>
                {[
                  ['all',      `${t('All')} (${transactions.length})`],
                  ['closed',   `${t('Closed')} (${closed.length})`],
                  ['reversed', `${t('Reversed')} (${reversed.length})`],
                ].map(([k, label]) => (
                  <button key={k} onClick={() => setStatusFilter(k)} style={chip(statusFilter === k)}>{label}</button>
                ))}
              </div>
              <div style={{ position: 'relative' }}>
                <MdSearch size={16} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: THEME.textLight }} />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder={t('Search order, table, guest, cashier…')}
                  style={{ ...inputStyle, paddingLeft: 32, width: 250 }}
                />
              </div>
            </div>
          </div>

          {txError && (
            <div style={errBox}>
              <span>{t("Couldn't load transactions.")}</span>
              <button onClick={loadTransactions} style={retryBtn}>{t('Retry')}</button>
            </div>
          )}

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#F8FAFC', borderBottom: `1px solid ${THEME.border}` }}>
                  {[t('Order #'), t('Date'), t('Time'), t('Type'), t('Location'), t('Items'), t('Total'), t('Cashier'), t('Status'), ''].map((h, i) => (
                    <th key={i} style={{ padding: '11px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: THEME.textMuted, letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {txLoading && <tr><td colSpan={10} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('Loading...')}</td></tr>}
                {!txLoading && !txError && transactions.length === 0 && <tr><td colSpan={10} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No transactions found.')}</td></tr>}
                {!txLoading && transactions.length > 0 && visibleTx.length === 0 && <tr><td colSpan={10} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No transactions match your search.')}</td></tr>}
                {pageRows.map((row, i) => {
                  const isRev = row.status === 'reversed';
                  return (
                    <tr key={row.id} style={{ background: isRev ? '#fff1f2' : i % 2 === 0 ? '#fff' : '#f8fafc', borderBottom: '1px solid #f1f5f9', opacity: isRev ? 0.75 : 1 }}>
                      <td style={{ padding: '11px 14px', fontWeight: 700, color: '#1e293b' }}>{row.order_number}</td>
                      <td style={{ padding: '11px 14px', color: '#475569', whiteSpace: 'nowrap' }}>{fmt(row.created_at)}</td>
                      <td style={{ padding: '11px 14px', color: '#94a3b8', fontSize: 12 }}>{fmtTime(row.created_at)}</td>
                      <td style={{ padding: '11px 14px', color: '#64748b' }}>{row.type === 'room_service' ? 'Room' : 'Table'}</td>
                      <td style={{ padding: '11px 14px', color: '#374151' }}>{row.table_number ? `Table ${row.table_number}` : row.guest_name || '—'}</td>
                      <td style={{ padding: '11px 14px', color: '#64748b' }}>{row.item_count}</td>
                      <td style={{ padding: '11px 14px', fontWeight: 700, color: isRev ? '#94a3b8' : THEME.primary, fontVariantNumeric: 'tabular-nums' }}>
                        <span style={{ textDecoration: isRev ? 'line-through' : 'none' }}>{money(row.total_amount)}</span>
                      </td>
                      <td style={{ padding: '11px 14px', color: '#64748b', fontSize: 12 }}>{row.cashier_name || '—'}</td>
                      <td style={{ padding: '11px 14px' }}>
                        <span style={{ background: isRev ? '#fee2e2' : '#F0FDFA', color: isRev ? '#dc2626' : '#0f766e', padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>
                          {isRev ? 'Reversed' : 'Closed'}
                        </span>
                      </td>
                      <td style={{ padding: '11px 14px' }}>
                        <button onClick={() => setViewId(row.id)} style={{ background: THEME.primaryLight, color: THEME.primary, border: `1px solid ${THEME.primary}33`, borderRadius: 6, padding: '5px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{t('View')}</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {visibleClosed.length > 0 && (
                <tfoot>
                  <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                    <td colSpan={6} style={{ padding: '12px 14px', fontWeight: 700, color: '#374151', fontSize: 13 }}>
                      Total · {visibleClosed.length} orders{(q || statusFilter !== 'all') ? ` (${t('filtered')})` : ''}
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: 800, color: THEME.primary, fontSize: 15 }}>{money(visibleTotal)}</td>
                    <td colSpan={3} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {visibleTx.length > PAGE_SIZE && (
            <div style={{ padding: '12px 20px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 12, color: THEME.textMuted }}>
                {t('Showing')} {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, visibleTx.length)} {t('of')} {visibleTx.length}
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button onClick={() => setPage(safePage - 1)} disabled={safePage <= 1} style={{ ...btnGhost, padding: '6px 12px', opacity: safePage <= 1 ? 0.5 : 1, cursor: safePage <= 1 ? 'not-allowed' : 'pointer' }}>{t('Previous')}</button>
                <span style={{ fontSize: 12, fontWeight: 700, color: THEME.textMain, padding: '0 6px' }}>{safePage} / {pageCount}</span>
                <button onClick={() => setPage(safePage + 1)} disabled={safePage >= pageCount} style={{ ...btnGhost, padding: '6px 12px', opacity: safePage >= pageCount ? 0.5 : 1, cursor: safePage >= pageCount ? 'not-allowed' : 'pointer' }}>{t('Next')}</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── By Item Tab ── */}
      {tab === 'byItem' && (
        <div style={cardWrap}>
          <div style={{ padding: '14px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, color: '#1e293b' }}>{t('Sales by Item')}</div>
              <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>
                {filteredItems.length}{iq ? ` / ${itemSummary.length}` : ''} menu items · {t('Click a column to sort, a row to see its breakdown')}
              </div>
            </div>
            <div style={{ position: 'relative' }}>
              <MdSearch size={16} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: THEME.textLight }} />
              <input
                value={itemSearch}
                onChange={e => setItemSearch(e.target.value)}
                placeholder={t('Search item or category…')}
                style={{ ...inputStyle, paddingLeft: 32, width: 240 }}
              />
            </div>
          </div>

          {itemError && (
            <div style={errBox}>
              <span>{t("Couldn't load item sales.")}</span>
              <button onClick={loadItemSummary} style={retryBtn}>{t('Retry')}</button>
            </div>
          )}

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#F8FAFC', borderBottom: `1px solid ${THEME.border}` }}>
                  {ITEM_COLS.map((c, i) => {
                    const active = sort.key === c.key && c.key;
                    return (
                      <th
                        key={i}
                        onClick={() => toggleSort(c.key)}
                        style={{ padding: '11px 14px', textAlign: i >= 4 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: active ? THEME.textMain : THEME.textMuted, letterSpacing: 0.5, whiteSpace: 'nowrap', cursor: c.key ? 'pointer' : 'default', userSelect: 'none' }}
                      >
                        {c.key ? t(c.label) : c.label}
                        {active ? (sort.dir === 'desc' ? ' ▼' : ' ▲') : ''}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {itemLoading && <tr><td colSpan={11} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('Loading...')}</td></tr>}
                {!itemLoading && !itemError && itemSummary.length === 0 && <tr><td colSpan={11} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No items sold in this period.')}</td></tr>}
                {!itemLoading && itemSummary.length > 0 && filteredItems.length === 0 && <tr><td colSpan={11} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No items match your search.')}</td></tr>}
                {sortedItems.map((item, i) => {
                  const hasCost = num(item.unit_cost) > 0;
                  const mgn = num(item.margin);
                  return (
                    <tr key={item.id} onClick={() => setBreakdown(item)} style={{ background: i % 2 === 0 ? '#fff' : '#f8fafc', borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
                      onMouseEnter={e => { e.currentTarget.style.background = THEME.primaryLight; }}
                      onMouseLeave={e => { e.currentTarget.style.background = i % 2 === 0 ? '#fff' : '#f8fafc'; }}>
                      <td style={{ padding: '11px 14px', color: '#94a3b8', fontSize: 11 }}>{i + 1}</td>
                      <td style={{ padding: '11px 14px', fontWeight: 700, color: '#1e293b' }}>{item.item_name}</td>
                      <td style={{ padding: '11px 14px', color: '#64748b' }}>{item.category_name || '—'}</td>
                      <td style={{ padding: '11px 14px' }}>
                        <span style={{ background: THEME.bgApp, color: THEME.textMuted, padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700, textTransform: 'capitalize' }}>
                          {item.routes_to}
                        </span>
                      </td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 700 }}>{num(item.total_qty).toFixed(0)}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', color: '#64748b' }}>{money(item.avg_price)}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 800, color: THEME.primary }}>{money(item.total_revenue)}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', color: hasCost ? '#64748b' : '#cbd5e1' }}>{hasCost ? money(item.unit_cost) : '—'}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', color: num(item.total_cost) > 0 ? '#64748b' : '#cbd5e1' }}>{num(item.total_cost) > 0 ? money(item.total_cost) : '—'}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 700, color: num(item.gross_profit) >= 0 ? THEME.primary : '#ef4444' }}>{money(item.gross_profit)}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                        {hasCost
                          ? <span style={{ background: mgn >= 50 ? THEME.primaryLight : mgn >= 25 ? THEME.bgApp : '#fee2e2', color: mgn >= 50 ? THEME.primary : mgn >= 25 ? THEME.textMuted : '#dc2626', padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>{mgn.toFixed(1)}%</span>
                          : <span style={{ color: '#cbd5e1' }}>—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {filteredItems.length > 0 && (
                <tfoot>
                  <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                    <td colSpan={4} style={{ padding: '12px 14px', fontWeight: 700, color: '#374151', fontSize: 13 }}>Total · {filteredItems.length} items</td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800 }}>{itemTotQty.toFixed(0)}</td>
                    <td />
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: THEME.primary, fontSize: 15 }}>{money(itemTotRev)}</td>
                    <td />
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#64748b' }}>{money(itemTotCost)}</td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: THEME.primary }}>{money(itemTotGP)}</td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#64748b' }}>{itemTotMgn}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* Modals */}
      {viewId    && <ViewModal orderId={viewId} onClose={() => setViewId(null)} onReverse={loadTransactions} canReverse={canReverse} />}
      {breakdown && <BreakdownModal item={breakdown} from={from} to={to} onClose={() => setBreakdown(null)} />}
    </div>
  );
}