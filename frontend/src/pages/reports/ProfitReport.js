import React, { useEffect, useState, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  ComposedChart,
  BarChart,
  Bar,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
  Cell,
  LabelList,
} from 'recharts';
import {
  MdRefresh,
  MdPrint,
  MdFileDownload,
  MdAttachMoney,
  MdShoppingCart,
  MdTrendingUp,
  MdAccountBalanceWallet,
  MdShowChart,
} from 'react-icons/md';
import { openPrint, a4, header, footer } from '../../utils/print';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';
const PAGE_SIZE = 31;

// ── PALETTE: one teal accent + neutral slate (matches Dashboard / Sales Report) ──
const C = {
  primary:    '#0F766E',
  primaryDk:  '#115E59',
  primaryLt:  '#F0FDFA',
  primaryMd:  '#5EEAD4',
  textMain:   '#0F172A',
  textMuted:  '#64748B',
  textLight:  '#94A3B8',
  slate:      '#CBD5E1',
  bgApp:      '#F1F5F9',
  bgRow:      '#F8FAFC',
  border:     '#E2E8F0',
  borderSoft: '#F1F5F9',
  danger:     '#DC2626',
  dangerBg:   '#FEF2F2',
  warning:    '#F59E0B',
  warningBg:  '#FFFBEB',
};

// ── Helpers ──────────────────────────────────────────────────────────────────
const num = (v) => parseFloat(v) || 0;
const money = (v) => `K${num(v).toFixed(2)}`;
const signed = (v) => `${v >= 0 ? '+' : '−'}K${Math.abs(v).toFixed(2)}`;
const axisMoney = (v) => {
  const a = Math.abs(v);
  return `${v < 0 ? '-' : ''}K${a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a}`;
};

// Date keys use the UTC calendar date, as the original report did.
const isoToday = () => new Date().toISOString().slice(0, 10);
const shiftDay = (key, n) => {
  const d = new Date(key + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const keyToDate = (k) => new Date(k + 'T00:00:00Z');
const rowKey = (r) => String(r.date).slice(0, 10);
const fmtShortKey = (k) =>
  keyToDate(k).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fmtLongKey = (k) =>
  keyToDate(k).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

const PRESETS = [
  { key: '7d', label: '7 days',   title: 'Last 7 Days',   days: 7 },
  { key: '1m', label: '1 month',  title: 'Last 1 Month',  days: 30 },
  { key: '3m', label: '3 months', title: 'Last 3 Months', days: 90 },
  { key: '6m', label: '6 months', title: 'Last 6 Months', days: 180 },
  { key: '1y', label: '1 year',   title: 'Last 1 Year',   days: 365 },
];

const rangeFor = (days) => {
  const today = isoToday();
  return { from: shiftDay(today, -(days - 1)), to: today };
};

/** Per-day maths, identical to the original report. */
const calc = (r) => {
  const rev    = num(r.revenue);
  const cost   = num(r.ingredient_cost);
  const cashD  = num(r.cash_difference);
  const stockV = num(r.stock_variance_value);
  const pvExp  = num(r.pv_expenses);
  const gross  = rev - cost + cashD + stockV;
  const profit = gross - pvExp;
  const mgn    = rev > 0 ? (profit / rev) * 100 : 0;
  return { rev, cost, cashD, stockV, pvExp, gross, profit, mgn };
};

const marginInfo = (m) =>
  m >= 60 ? { color: C.primary, label: 'Excellent' }
  : m >= 40 ? { color: C.textMuted, label: 'Good' }
  : { color: C.danger, label: 'Low' };

/** ≤31 days → daily, ≤~6 months → weekly, longer → monthly. */
function buildBuckets(rowsAsc, spanDays) {
  const gran = spanDays <= 31 ? 'day' : spanDays <= 200 ? 'week' : 'month';
  const map = new Map();

  rowsAsc.forEach((r) => {
    const key = rowKey(r);
    const d = keyToDate(key);
    let bk;
    let label;
    let full;
    if (gran === 'day') {
      bk = key;
      label = fmtShortKey(key);
      full = fmtLongKey(key);
    } else if (gran === 'week') {
      const ws = shiftDay(key, -((d.getUTCDay() + 6) % 7));
      bk = ws;
      label = fmtShortKey(ws);
      full = `Week of ${fmtShortKey(ws)}, ${ws.slice(0, 4)}`;
    } else {
      bk = key.slice(0, 7);
      label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
      full = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    }

    const { rev, cost, profit } = calc(r);
    if (!map.has(bk)) map.set(bk, { key: bk, label, full, revenue: 0, cost: 0, net_profit: 0 });
    const b = map.get(bk);
    b.revenue += rev;
    b.cost += cost;
    b.net_profit += profit;
  });

  return Array.from(map.values()).map((b) => ({
    ...b,
    margin: b.revenue > 0 ? (b.net_profit / b.revenue) * 100 : 0,
  }));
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

// Column widths — 9 columns
const COLS = {
  date:    150,
  revenue: 120,
  cost:    130,
  cash:    110,
  stock:   120,
  gross:   120,
  pv:      120,
  profit:  130,
  margin:  170,
};

// ── UI pieces ────────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, sub, negative }) {
  const color = negative ? C.danger : C.primary;
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: '16px 18px',
        flex: '1 1 0',
        minWidth: 175,
        border: `1px solid ${C.border}`,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />
      <div
        style={{
          width: 42,
          height: 42,
          borderRadius: 12,
          background: negative ? C.dangerBg : C.primaryLt,
          color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 20,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: negative ? C.danger : C.textMain, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>
          {value}
        </div>
        <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 500, marginTop: 2 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: C.textLight, marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

function CardTitle({ children, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: C.textMain, display: 'flex', alignItems: 'center', gap: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        <span style={{ width: 4, height: 14, background: C.primary, borderRadius: 2 }} />
        {children}
      </div>
      {right}
    </div>
  );
}

function TrendTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const p = payload[0].payload;
  const m = marginInfo(p.margin);
  const row = (label, value, color) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 24, marginTop: 4 }}>
      <span style={{ color: C.textMuted }}>{label}</span>
      <span style={{ fontWeight: 700, color: color || C.textMain, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
    </div>
  );
  return (
    <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${C.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '12px 16px', fontSize: 13, minWidth: 190 }}>
      <div style={{ fontWeight: 700, color: C.textMain, marginBottom: 4 }}>{p.full}</div>
      {row('Revenue', money(p.revenue))}
      {row('COGS', money(p.cost))}
      {row('Net profit', money(p.net_profit), p.net_profit < 0 ? C.danger : C.primary)}
      <div style={{ borderTop: `1px solid ${C.borderSoft}`, marginTop: 8, paddingTop: 6 }}>
        {row('Net margin', `${p.margin.toFixed(1)}%`, m.color)}
      </div>
    </div>
  );
}

function WaterfallTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const p = payload[0].payload;
  return (
    <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${C.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '12px 16px', fontSize: 13 }}>
      <div style={{ fontWeight: 700, color: C.textMain, marginBottom: 4 }}>{p.full}</div>
      <div style={{ fontWeight: 800, color: p.delta < 0 && p.kind !== 'final' ? C.textMuted : p.delta < 0 ? C.danger : C.primary, fontVariantNumeric: 'tabular-nums' }}>
        {p.kind === 'total' || p.kind === 'final' ? money(p.delta) : signed(p.delta)}
      </div>
      {p.kind !== 'total' && p.kind !== 'final' && (
        <div style={{ color: C.textMuted, marginTop: 4 }}>Running total: {money(p.end)}</div>
      )}
    </div>
  );
}

// ── Main ─────────────────────────────────────────────────────────────────────
export default function ProfitReport() {
  const { t } = useLanguage();

  const initial = rangeFor(30);
  const [preset, setPreset]   = useState('1m');
  const [range, setRange]     = useState(initial);
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(false);
  const [page, setPage]       = useState(1);
  const reqId = useRef(0);

  const rangeValid = Boolean(range.from && range.to && range.from <= range.to);
  const todayKey = isoToday();

  const load = useCallback(() => {
    if (!rangeValid) return;
    const id = ++reqId.current;
    setLoading(true);
    setError(false);
    axios
      .get(`${API}/reports/profit`, { params: { from: range.from, to: range.to } })
      .then((r) => { if (id === reqId.current) setRows(Array.isArray(r.data) ? r.data : []); })
      .catch(() => { if (id === reqId.current) { setRows([]); setError(true); } })
      .finally(() => { if (id === reqId.current) setLoading(false); });
  }, [range.from, range.to, rangeValid]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [rows]);

  const handlePreset = (e) => {
    const v = e.target.value;
    setPreset(v);
    if (v === 'custom') return;
    const p = PRESETS.find((x) => x.key === v);
    if (p) setRange(rangeFor(p.days));
  };
  const handleFrom = (e) => { if (e.target.value) { setRange((p) => ({ ...p, from: e.target.value })); setPreset('custom'); } };
  const handleTo   = (e) => { if (e.target.value) { setRange((p) => ({ ...p, to: e.target.value }));   setPreset('custom'); } };

  // ── Totals ──
  const totalRevenue  = rows.reduce((s, r) => s + num(r.revenue), 0);
  const totalCost     = rows.reduce((s, r) => s + num(r.ingredient_cost), 0);
  const totalCashDiff = rows.reduce((s, r) => s + num(r.cash_difference), 0);
  const totalStockVar = rows.reduce((s, r) => s + num(r.stock_variance_value), 0);
  const totalPVExp    = rows.reduce((s, r) => s + num(r.pv_expenses), 0);
  const totalGross    = totalRevenue - totalCost + totalCashDiff + totalStockVar;
  const totalProfit   = totalGross - totalPVExp;
  const margin        = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;
  const mInfo         = marginInfo(margin);

  // ── Chart data ──
  const rowsAsc  = [...rows].sort((a, b) => rowKey(a).localeCompare(rowKey(b)));
  const rowsDesc = [...rowsAsc].reverse();
  const spanDays = rangeValid
    ? Math.round((keyToDate(range.to) - keyToDate(range.from)) / 86400000) + 1
    : 0;
  const buckets = buildBuckets(rowsAsc, spanDays);
  const gran = spanDays <= 31 ? 'day' : spanDays <= 200 ? 'week' : 'month';

  // Waterfall: Revenue → costs/adjustments → Net profit
  const wfSteps = [
    { name: 'Revenue',  full: 'Revenue',             delta: totalRevenue,   total: true },
    { name: 'COGS',     full: 'Ingredient cost',     delta: -totalCost },
    { name: 'Cash diff', full: 'Cash difference',    delta: totalCashDiff },
    { name: 'Stock var.', full: 'Stock variance',    delta: totalStockVar },
    { name: 'PV exp.',  full: 'PV expenses',         delta: -totalPVExp },
  ].filter((s) => s.total || s.delta !== 0);

  let run = 0;
  const waterfall = wfSteps.map((s) => {
    const start = s.total ? 0 : run;
    const end = s.total ? s.delta : run + s.delta;
    run = end;
    return {
      name: s.name,
      full: s.full,
      delta: s.delta,
      end,
      range: [Math.min(start, end), Math.max(start, end)],
      kind: s.total ? 'total' : s.delta >= 0 ? 'up' : 'down',
      label: s.total ? money(s.delta) : signed(s.delta),
    };
  });
  waterfall.push({
    name: 'Net profit',
    full: 'Net profit',
    delta: run,
    end: run,
    range: [Math.min(0, run), Math.max(0, run)],
    kind: 'final',
    label: money(run),
  });
  const wfColor = (e) =>
    e.kind === 'total' ? C.primary
    : e.kind === 'final' ? (e.delta >= 0 ? C.primaryDk : C.danger)
    : e.kind === 'up' ? C.primaryMd
    : C.textLight;

  // ── Export / print ──
  const handleExport = () => {
    downloadCsv(
      `profit-report_${range.from}_${range.to}.csv`,
      ['Date', 'Revenue', 'Ingredient Cost', 'Cash Diff', 'Stock Variance', 'Gross Profit', 'PV Expenses', 'Net Profit', 'Margin %'],
      rowsDesc.map((r) => {
        const c = calc(r);
        return [rowKey(r), c.rev.toFixed(2), c.cost.toFixed(2), c.cashD.toFixed(2), c.stockV.toFixed(2), c.gross.toFixed(2), c.pvExp.toFixed(2), c.profit.toFixed(2), c.mgn.toFixed(1)];
      })
    );
  };

  const handlePrint = () => {
    const fmt = (v) => num(v).toFixed(2);
    const tint = (v) => (v >= 0 ? C.primary : C.danger);
    const tRows = rowsDesc
      .map((r, i) => {
        const c = calc(r);
        return `<tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
          <td>${fmtLongKey(rowKey(r))}</td>
          <td style="text-align:right;font-weight:700">$${fmt(c.rev)}</td>
          <td style="text-align:right;color:#475569">$${fmt(c.cost)}</td>
          <td style="text-align:right;color:#475569">${c.cashD !== 0 ? signed(c.cashD) : '—'}</td>
          <td style="text-align:right;color:#475569">${c.stockV !== 0 ? signed(c.stockV) : '—'}</td>
          <td style="text-align:right;color:#475569">${c.pvExp > 0 ? '$' + fmt(c.pvExp) : '—'}</td>
          <td style="text-align:right;font-weight:700;color:${tint(c.profit)}">$${fmt(c.profit)}</td>
          <td style="text-align:right;font-weight:700">${c.mgn.toFixed(1)}%</td>
        </tr>`;
      })
      .join('');

    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('Profit Report', 'Reports', `${range.from} — ${range.to}`)}
      <div class="stats" style="grid-template-columns:repeat(5,1fr)">
        <div class="stat"><div class="stat-lbl">Total Revenue</div><div class="stat-val">$${fmt(totalRevenue)}</div></div>
        <div class="stat"><div class="stat-lbl">Ingredient Cost</div><div class="stat-val">$${fmt(totalCost)}</div></div>
        <div class="stat"><div class="stat-lbl">Gross Profit</div><div class="stat-val" style="color:${tint(totalGross)}">$${fmt(totalGross)}</div></div>
        <div class="stat"><div class="stat-lbl">Net Profit</div><div class="stat-val" style="color:${tint(totalProfit)}">$${fmt(totalProfit)}</div></div>
        <div class="stat"><div class="stat-lbl">Net Margin</div><div class="stat-val" style="color:${mInfo.color}">${margin.toFixed(1)}%</div></div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th style="text-align:right">Revenue</th>
            <th style="text-align:right">Cost</th>
            <th style="text-align:right">Cash Diff</th>
            <th style="text-align:right">Stock Var.</th>
            <th style="text-align:right">PV Exp.</th>
            <th style="text-align:right">Net Profit</th>
            <th style="text-align:right">Margin</th>
          </tr>
        </thead>
        <tbody>${tRows}</tbody>
        <tfoot>
          <tr class="tot">
            <td>Total · ${rows.length} days</td>
            <td style="text-align:right">$${fmt(totalRevenue)}</td>
            <td style="text-align:right">$${fmt(totalCost)}</td>
            <td style="text-align:right">${totalCashDiff !== 0 ? signed(totalCashDiff) : '—'}</td>
            <td style="text-align:right">${totalStockVar !== 0 ? signed(totalStockVar) : '—'}</td>
            <td style="text-align:right">${totalPVExp > 0 ? '$' + fmt(totalPVExp) : '—'}</td>
            <td style="text-align:right;color:${tint(totalProfit)}">$${fmt(totalProfit)}</td>
            <td style="text-align:right">${margin.toFixed(1)}%</td>
          </tr>
        </tfoot>
      </table>
      ${footer()}
    </body></html>`);
  };

  // ── Styles ──
  const inputStyle = {
    height: 40,
    boxSizing: 'border-box',
    padding: '0 14px',
    border: `1.5px solid ${C.border}`,
    borderRadius: 10,
    fontSize: 13,
    outline: 'none',
    background: '#fff',
    color: C.textMain,
    fontFamily: 'inherit',
  };
  const btnGhost = {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    background: '#fff',
    border: `1.5px solid ${C.border}`,
    borderRadius: 10,
    padding: '0 16px',
    height: 40,
    fontSize: 13.5,
    fontWeight: 600,
    color: C.textMain,
  };
  const cardStyle = {
    background: '#fff',
    borderRadius: 16,
    padding: '22px 26px 18px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
    border: `1px solid ${C.border}`,
    minWidth: 0,
  };
  const th = (align) => ({
    padding: '13px 16px',
    textAlign: align,
    fontSize: 11,
    fontWeight: 700,
    color: C.textMuted,
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
    whiteSpace: 'nowrap',
  });
  const td = (extra) => ({ padding: '13px 16px', fontSize: 13.5, verticalAlign: 'middle', fontVariantNumeric: 'tabular-nums', ...extra });

  const noData = rows.length === 0;
  const pageCount = Math.max(1, Math.ceil(rowsDesc.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = rowsDesc.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const activePreset = PRESETS.find((p) => p.key === preset);
  const granLabel = gran === 'day' ? 'daily' : gran === 'week' ? 'weekly' : 'monthly';

  return (
    <div style={{ padding: '28px 32px', fontFamily: 'Inter, system-ui, -apple-system, sans-serif', background: C.bgApp, minHeight: '100%' }}>
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: C.textMain, letterSpacing: '-0.02em' }}>
            {t('Profit Report')}
          </h2>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 4 }}>
            {t('Revenue, cost, and net profit by day')} · <strong style={{ color: C.textMain }}>{activePreset ? t(activePreset.title) : t('Custom range')}</strong> ({range.from === range.to ? range.from : `${range.from} → ${range.to}`})
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <select value={preset} onChange={handlePreset} aria-label={t('Date range')} style={{ ...inputStyle, fontWeight: 600, minWidth: 130, cursor: 'pointer' }}>
            {PRESETS.map((p) => <option key={p.key} value={p.key}>{t(p.label)}</option>)}
            <option value="custom">{t('Custom range')}</option>
          </select>
          <input type="date" value={range.from} max={range.to || todayKey} onChange={handleFrom} aria-label={t('From')} style={inputStyle} />
          <span style={{ color: C.textMuted, fontSize: 13 }}>{t('to')}</span>
          <input type="date" value={range.to} min={range.from} max={todayKey} onChange={handleTo} aria-label={t('To')} style={inputStyle} />
          <button
            onClick={load}
            style={{ ...btnGhost, background: C.primary, borderColor: C.primary, color: '#fff', cursor: 'pointer', fontWeight: 700, boxShadow: '0 4px 12px rgba(15,118,110,0.25)' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = C.primaryDk)}
            onMouseLeave={(e) => (e.currentTarget.style.background = C.primary)}
          >
            <MdRefresh size={18} /> {t('Refresh')}
          </button>
          <button onClick={handleExport} disabled={noData} style={{ ...btnGhost, cursor: noData ? 'not-allowed' : 'pointer', opacity: noData ? 0.5 : 1 }}>
            <MdFileDownload size={18} /> {t('Export CSV')}
          </button>
          <button onClick={handlePrint} disabled={noData} style={{ ...btnGhost, cursor: noData ? 'not-allowed' : 'pointer', opacity: noData ? 0.5 : 1 }}>
            <MdPrint size={18} /> {t('Print')}
          </button>
        </div>
      </div>

      {!rangeValid && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: C.warningBg, color: '#92400E', border: `1px solid ${C.warning}55`, borderRadius: 10, fontSize: 13, fontWeight: 500 }}>
          {t('"From" date must be on or before the "To" date.')}
        </div>
      )}

      {error && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: C.dangerBg, color: '#991B1B', border: `1px solid ${C.danger}40`, borderRadius: 10, fontSize: 13, fontWeight: 500, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span>{t("Couldn't load the profit report.")}</span>
          <button onClick={load} style={{ background: '#fff', border: `1px solid ${C.danger}55`, color: '#991B1B', borderRadius: 6, padding: '4px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{t('Retry')}</button>
        </div>
      )}

      {/* ── Summary Cards ──────────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
        <StatCard
          icon={<MdAttachMoney />}
          label={t('Total Revenue')}
          value={money(totalRevenue)}
          sub={`${rows.length} day${rows.length !== 1 ? 's' : ''}`}
        />
        <StatCard
          icon={<MdShoppingCart />}
          label={t('Ingredient Cost')}
          value={money(totalCost)}
          sub={totalRevenue > 0 ? `${((totalCost / totalRevenue) * 100).toFixed(1)}% of revenue` : '—'}
        />
        <StatCard
          icon={<MdTrendingUp />}
          label={t('Gross Profit')}
          value={money(totalGross)}
          negative={totalGross < 0}
        />
        <StatCard
          icon={<MdAccountBalanceWallet />}
          label={t('Net Profit')}
          value={money(totalProfit)}
          sub={t('After PV expenses')}
          negative={totalProfit < 0}
        />
        <StatCard
          icon={<MdShowChart />}
          label={t('Net Margin')}
          value={`${margin.toFixed(1)}%`}
          sub={t(mInfo.label)}
          negative={margin < 40}
        />
      </div>

      {/* ── Charts ─────────────────────────────────────────────────── */}
      {buckets.length > 0 && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 20, marginBottom: 20, opacity: loading ? 0.55 : 1, transition: 'opacity 0.2s' }}>
            {/* Trend */}
            <div style={cardStyle}>
              <CardTitle right={<span style={{ fontSize: 12, color: C.textLight, fontWeight: 500 }}>{t(granLabel)}</span>}>
                {t('Revenue vs Cost vs Profit')}
              </CardTitle>

              <ResponsiveContainer width="100%" height={340}>
                <ComposedChart data={buckets} margin={{ top: 6, right: 12, bottom: 0, left: 0 }} barCategoryGap="28%" barGap={4}>
                  <CartesianGrid strokeDasharray="4 4" stroke={C.border} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: C.textMuted, fontWeight: 500 }} axisLine={false} tickLine={false} dy={10} minTickGap={12} />
                  <YAxis tick={{ fontSize: 12, fill: C.textMuted }} tickFormatter={axisMoney} axisLine={false} tickLine={false} width={56} />
                  <Tooltip content={<TrendTooltip />} cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }} />
                  <Legend verticalAlign="top" align="right" height={34} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12.5, fontWeight: 500, color: C.textMuted, paddingBottom: 8 }} />
                  <ReferenceLine y={0} stroke={C.textLight} strokeWidth={1} />
                  <Bar dataKey="revenue" name={t('Revenue')} fill={C.primary} radius={[5, 5, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="cost" name={t('COGS')} fill={C.slate} radius={[5, 5, 0, 0]} maxBarSize={32} />
                  <Line
                    type="monotone"
                    dataKey="net_profit"
                    name={t('Net Profit')}
                    stroke={C.textMain}
                    strokeWidth={2.5}
                    dot={buckets.length > 31 ? false : { r: 4, fill: C.textMain, stroke: '#fff', strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: C.textMain, stroke: '#fff', strokeWidth: 2 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* Waterfall */}
            <div style={cardStyle}>
              <CardTitle>{t('Where the money goes')}</CardTitle>
              <ResponsiveContainer width="100%" height={340}>
                <BarChart data={waterfall} margin={{ top: 26, right: 8, bottom: 0, left: 0 }} barCategoryGap="18%">
                  <CartesianGrid strokeDasharray="4 4" stroke={C.border} vertical={false} />
                  <XAxis dataKey="name" interval={0} tick={{ fontSize: 11, fill: C.textMuted, fontWeight: 500 }} axisLine={false} tickLine={false} dy={8} />
                  <YAxis tick={{ fontSize: 12, fill: C.textMuted }} tickFormatter={axisMoney} axisLine={false} tickLine={false} width={56} domain={[(min) => Math.min(0, min), 'auto']} />
                  <Tooltip content={<WaterfallTooltip />} cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }} />
                  <ReferenceLine y={0} stroke={C.textLight} strokeWidth={1} />
                  <Bar dataKey="range" radius={[4, 4, 4, 4]} maxBarSize={44}>
                    {waterfall.map((e, i) => <Cell key={i} fill={wfColor(e)} />)}
                    <LabelList
                      dataKey="range"
                      content={(p) => {
                        const e = waterfall[p.index];
                        if (!e) return null;
                        return (
                          <text x={p.x + p.width / 2} y={p.y - 7} textAnchor="middle" fontSize={11} fontWeight={700} fill={e.kind === 'final' && e.delta < 0 ? C.danger : C.textMain}>
                            {e.label}
                          </text>
                        );
                      }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Margin trend */}
          {buckets.length > 1 && (
            <div style={{ ...cardStyle, marginBottom: 24, opacity: loading ? 0.55 : 1, transition: 'opacity 0.2s' }}>
              <CardTitle right={<span style={{ fontSize: 12, color: C.textLight, fontWeight: 500 }}>{t('60%+ excellent · 40–60% good · under 40% low')}</span>}>
                {t('Net Margin Trend')}
              </CardTitle>
              <ResponsiveContainer width="100%" height={200}>
                <ComposedChart data={buckets} margin={{ top: 6, right: 12, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="prMarginFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={C.primary} stopOpacity={0.22} />
                      <stop offset="100%" stopColor={C.primary} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="4 4" stroke={C.border} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: C.textMuted, fontWeight: 500 }} axisLine={false} tickLine={false} dy={8} minTickGap={12} />
                  <YAxis
                    tick={{ fontSize: 12, fill: C.textMuted }}
                    tickFormatter={(v) => `${Math.round(v)}%`}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                    domain={[(min) => Math.min(0, Math.floor(min)), (max) => Math.max(60, Math.ceil(max))]}
                  />
                  <Tooltip
                    formatter={(v) => [`${parseFloat(v).toFixed(1)}%`, t('Net Margin')]}
                    labelFormatter={(label, payload) => (payload && payload[0] ? payload[0].payload.full : label)}
                    labelStyle={{ color: C.textMain, fontWeight: 700, marginBottom: 4 }}
                    contentStyle={{ borderRadius: 12, border: `1px solid ${C.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '10px 14px' }}
                    cursor={{ stroke: C.primary, strokeWidth: 1, strokeDasharray: '4 4' }}
                  />
                  <ReferenceLine y={40} stroke={C.textLight} strokeDasharray="6 4" label={{ value: '40%', position: 'insideTopRight', fill: C.textLight, fontSize: 11 }} />
                  <ReferenceLine y={60} stroke={C.textLight} strokeDasharray="6 4" label={{ value: '60%', position: 'insideTopRight', fill: C.textLight, fontSize: 11 }} />
                  <Area type="monotone" dataKey="margin" stroke="none" fill="url(#prMarginFill)" />
                  <Line
                    type="monotone"
                    dataKey="margin"
                    stroke={C.primary}
                    strokeWidth={3}
                    dot={buckets.length > 31 ? false : { r: 4, fill: C.primary, strokeWidth: 0 }}
                    activeDot={{ r: 6, fill: '#fff', stroke: C.primary, strokeWidth: 2 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </>
      )}

      {/* ── Table ──────────────────────────────────────────────────── */}
      <div style={{ background: '#fff', borderRadius: 16, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', border: `1px solid ${C.border}`, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 1100, borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: COLS.date }} />
              <col style={{ width: COLS.revenue }} />
              <col style={{ width: COLS.cost }} />
              <col style={{ width: COLS.cash }} />
              <col style={{ width: COLS.stock }} />
              <col style={{ width: COLS.gross }} />
              <col style={{ width: COLS.pv }} />
              <col style={{ width: COLS.profit }} />
              <col style={{ width: COLS.margin }} />
            </colgroup>

            <thead>
              <tr style={{ background: C.bgRow, borderBottom: `1px solid ${C.border}` }}>
                <th style={th('left')}>{t('Date')}</th>
                <th style={th('right')}>{t('Revenue')}</th>
                <th style={th('right')}>{t('Ingredient Cost')}</th>
                <th style={th('right')}>{t('Cash Diff')}</th>
                <th style={th('right')}>{t('Stock Variance')}</th>
                <th style={th('right')}>{t('Gross Profit')}</th>
                <th style={th('right')}>{t('PV Expenses')}</th>
                <th style={th('right')}>{t('Net Profit')}</th>
                <th style={th('left')}>{t('Margin')}</th>
              </tr>
            </thead>

            <tbody>
              {loading && (
                <tr><td colSpan={9} style={{ padding: 48, textAlign: 'center', color: C.textMuted, fontSize: 14 }}>{t('Loading...')}</td></tr>
              )}
              {!loading && noData && (
                <tr><td colSpan={9} style={{ padding: 48, textAlign: 'center', color: C.textMuted, fontSize: 14 }}>{t('No data in this period')}</td></tr>
              )}

              {!loading && pageRows.map((row, i) => {
                const c = calc(row);
                const mi = marginInfo(c.mgn);
                return (
                  <tr key={rowKey(row)} style={{ borderBottom: `1px solid ${C.borderSoft}`, background: i % 2 === 0 ? '#fff' : C.bgRow }}>
                    <td style={td({ fontWeight: 600, color: C.textMain })}>{fmtLongKey(rowKey(row))}</td>
                    <td style={td({ fontWeight: 700, color: C.textMain, textAlign: 'right' })}>{money(c.rev)}</td>
                    <td style={td({ color: C.textMuted, textAlign: 'right' })}>{money(c.cost)}</td>
                    <td style={td({ fontSize: 13, fontWeight: 600, color: c.cashD >= 0 ? C.primary : C.danger, textAlign: 'right' })}>
                      {c.cashD !== 0 ? signed(c.cashD) : '—'}
                    </td>
                    <td style={td({ fontSize: 13, fontWeight: 600, color: c.stockV >= 0 ? C.primary : C.danger, textAlign: 'right' })}>
                      {c.stockV !== 0 ? signed(c.stockV) : '—'}
                    </td>
                    <td style={td({ fontWeight: 700, color: c.gross >= 0 ? C.textMain : C.danger, textAlign: 'right' })}>{money(c.gross)}</td>
                    <td style={td({ fontSize: 13, color: C.textMuted, textAlign: 'right' })}>{c.pvExp > 0 ? money(c.pvExp) : '—'}</td>
                    <td style={td({ fontWeight: 800, color: c.profit >= 0 ? C.primary : C.danger, textAlign: 'right' })}>{money(c.profit)}</td>
                    <td style={{ padding: '13px 16px', verticalAlign: 'middle' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ flex: 1, background: C.borderSoft, borderRadius: 4, height: 6, overflow: 'hidden' }}>
                          <div style={{ width: `${Math.max(0, Math.min(100, c.mgn))}%`, height: '100%', background: mi.color, borderRadius: 4 }} />
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: mi.color, minWidth: 46, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                          {c.mgn.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {rows.length > 0 && (
              <tfoot>
                <tr style={{ background: C.bgRow, borderTop: `2px solid ${C.border}` }}>
                  <td style={{ padding: '14px 16px', fontWeight: 800, fontSize: 12, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {t('Total')} · {rows.length} {t('days')}
                  </td>
                  <td style={td({ fontWeight: 800, color: C.textMain, textAlign: 'right' })}>{money(totalRevenue)}</td>
                  <td style={td({ fontWeight: 700, color: C.textMuted, textAlign: 'right' })}>{money(totalCost)}</td>
                  <td style={td({ fontWeight: 700, fontSize: 12.5, color: totalCashDiff >= 0 ? C.primary : C.danger, textAlign: 'right' })}>
                    {totalCashDiff !== 0 ? signed(totalCashDiff) : '—'}
                  </td>
                  <td style={td({ fontWeight: 700, fontSize: 12.5, color: totalStockVar >= 0 ? C.primary : C.danger, textAlign: 'right' })}>
                    {totalStockVar !== 0 ? signed(totalStockVar) : '—'}
                  </td>
                  <td style={td({ fontWeight: 700, color: totalGross >= 0 ? C.textMain : C.danger, textAlign: 'right' })}>{money(totalGross)}</td>
                  <td style={td({ fontWeight: 700, fontSize: 12.5, color: C.textMuted, textAlign: 'right' })}>{totalPVExp > 0 ? money(totalPVExp) : '—'}</td>
                  <td style={td({ fontWeight: 800, fontSize: 14, color: totalProfit >= 0 ? C.primary : C.danger, textAlign: 'right' })}>{money(totalProfit)}</td>
                  <td style={td({ fontWeight: 700, fontSize: 12.5, color: mInfo.color, textAlign: 'left' })}>{margin.toFixed(1)}%</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {rowsDesc.length > PAGE_SIZE && (
          <div style={{ padding: '12px 20px', borderTop: `1px solid ${C.borderSoft}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 12, color: C.textMuted }}>
              {t('Showing')} {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, rowsDesc.length)} {t('of')} {rowsDesc.length} {t('days')}
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button onClick={() => setPage(safePage - 1)} disabled={safePage <= 1} style={{ ...btnGhost, height: 32, padding: '0 12px', fontSize: 12.5, opacity: safePage <= 1 ? 0.5 : 1, cursor: safePage <= 1 ? 'not-allowed' : 'pointer' }}>{t('Previous')}</button>
              <span style={{ fontSize: 12, fontWeight: 700, color: C.textMain, padding: '0 6px' }}>{safePage} / {pageCount}</span>
              <button onClick={() => setPage(safePage + 1)} disabled={safePage >= pageCount} style={{ ...btnGhost, height: 32, padding: '0 12px', fontSize: 12.5, opacity: safePage >= pageCount ? 0.5 : 1, cursor: safePage >= pageCount ? 'not-allowed' : 'pointer' }}>{t('Next')}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}