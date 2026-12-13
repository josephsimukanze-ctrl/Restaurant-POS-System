import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import {
  MdTableRestaurant,
  MdShoppingCart,
  MdHotel,
  MdWarning,
  MdArrowForward,
  MdTrendingUp,
  MdAttachMoney,
  MdRestaurant,
  MdLocalBar,
} from 'react-icons/md';
import { FiAlertTriangle } from 'react-icons/fi';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import {
  ComposedChart,
  BarChart,
  Bar,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

const API =
  process.env.REACT_APP_API_URL ||
  `${window.location.protocol}//${window.location.hostname}:5000/api`;

// Sends the login token only when there is one (avoids "Bearer null")
const authHeaders = () => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// ── UNIFIED THEME (matches SIDAN Hub + Profit Report) ──────────────────
const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  successBorder:'#A7F3D0',
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  blue:         '#3B82F6',
  blueLight:    '#EFF6FF',
  purple:       '#8B5CF6',
  purpleLight:  '#F5F3FF',
};

const PIE_COLORS = [
  THEME.primary,
  THEME.blue,
  THEME.warning,
  THEME.purple,
  '#06B6D4',
  '#F97316',
  THEME.danger,
];

// Department colours: teal shades + slate, same family as the reports
const DEPT = {
  kitchen: '#0F766E',
  bar:     '#14B8A6',
  lodge:   '#64748B',
};

// ── Date helpers ───────────────────────────────────────────────────────
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n) => String(n).padStart(2, '0');
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (k) => new Date(k + 'T00:00:00');
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const fmtShort = (d) =>
  d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// ── Range presets for the Sales Trend dropdown ─────────────────────────
const PRESETS = [
  { key: '7d', label: '7 days',   title: 'Last 7 Days',   days: 7 },
  { key: '1m', label: '1 month',  title: 'Last 1 Month',  days: 30 },
  { key: '3m', label: '3 months', title: 'Last 3 Months', days: 90 },
  { key: '6m', label: '6 months', title: 'Last 6 Months', days: 180 },
  { key: '1y', label: '1 year',   title: 'Last 1 Year',   days: 365 },
];

const rangeFor = (days) => {
  const end = new Date();
  return { from: toKey(addDays(end, -(days - 1))), to: toKey(end) };
};

/**
 * Turns raw [{date, total}] rows into chart buckets for the chosen range.
 * - up to 31 days  → one point per day
 * - up to ~6 months → one point per week (Monday start)
 * - longer          → one point per month
 * Days with no sales are filled with 0 so the line never skips.
 */
function buildTrend(rows, fromKey, toKeyStr) {
  const byDate = {};
  rows.forEach((r) => {
    const k = String(r.date).slice(0, 10);
    byDate[k] = (byDate[k] || 0) + (parseFloat(r.total) || 0);
  });

  const start = parseKey(fromKey);
  const end = parseKey(toKeyStr);
  const days = [];
  for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
    const key = toKey(d);
    days.push({ d: new Date(d), key, total: byDate[key] || 0 });
  }

  const span = days.length;
  const gran = span <= 31 ? 'day' : span <= 200 ? 'week' : 'month';
  const todayKey = toKey(new Date());

  let buckets = [];
  if (gran === 'day') {
    buckets = days.map(({ d, key, total }) => ({
      date: key,
      total,
      label:
        span <= 7
          ? key === todayKey
            ? 'Today'
            : DAY_LABELS[d.getDay()]
          : fmtShort(d),
      full: d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    }));
  } else {
    const map = new Map();
    days.forEach(({ d, total }) => {
      let k;
      let label;
      let full;
      if (gran === 'week') {
        const ws = addDays(d, -((d.getDay() + 6) % 7));
        k = toKey(ws);
        label = fmtShort(ws);
        full = `Week of ${fmtShort(ws)}, ${ws.getFullYear()}`;
      } else {
        k = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
        label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
        full = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      }
      if (!map.has(k)) map.set(k, { date: k, total: 0, label, full });
      map.get(k).total += total;
    });
    buckets = Array.from(map.values());
  }

  return { buckets, gran, span };
}

// ── Category helpers ───────────────────────────────────────────────────
const capFirst = (s) => {
  const str = String(s || 'Uncategorized').trim();
  return str.charAt(0).toUpperCase() + str.slice(1);
};

const fmtPct = (p) => (p >= 1 ? `${Math.round(p)}%` : p > 0 ? '<1%' : '0%');

/** Sorts categories by revenue, keeps the top 5 and groups the rest as "Other". */
function buildCategories(rows) {
  const cleaned = (rows || [])
    .map((c) => ({
      category: capFirst(c.category),
      total: parseFloat(c.total) || 0,
    }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);

  const sum = cleaned.reduce((s, c) => s + c.total, 0);
  const top = cleaned.slice(0, 5);
  const rest = cleaned.slice(5);
  if (rest.length > 0) {
    top.push({
      category: 'Other',
      total: rest.reduce((s, c) => s + c.total, 0),
    });
  }

  return {
    data: top.map((c) => ({ ...c, pct: sum > 0 ? (c.total / sum) * 100 : 0 })),
    sum,
  };
}

// ── Department (Kitchen / Bar / Lodge) helpers ─────────────────────────
// These use the UTC calendar date, like the report pages, so figures match.
const num = (v) => parseFloat(v) || 0;
const K = (v) => `K${num(v).toFixed(2)}`;
const axisK = (v) => {
  const a = Math.abs(v);
  return `K${a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a}`;
};
const truncate = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

const utcToday = () => new Date().toISOString().slice(0, 10);
const shiftUtc = (key, n) => {
  const d = new Date(key + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const utcDate = (k) => new Date(k + 'T00:00:00Z');
const fmtShortUtc = (k) =>
  utcDate(k).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fmtLongUtc = (k) =>
  utcDate(k).toLocaleDateString('en-GB', {
    weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
const dayKey = (v) => (v ? String(v).slice(0, 10) : null);
const fmtHour = (h) => `${h % 12 === 0 ? 12 : h % 12}${h % 24 < 12 ? 'am' : 'pm'}`;

// Server timestamps are UTC ("YYYY-MM-DD HH:MM:SS" or full ISO)
const parseTs = (d) => {
  if (!d) return new Date(NaN);
  if (d instanceof Date) return d;
  const s = String(d);
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  return new Date(hasTz ? s : s.replace(' ', 'T') + 'Z');
};
const tsDayKey = (v) => {
  const x = parseTs(v);
  return isNaN(x) ? null : x.toISOString().slice(0, 10);
};

const DEPT_PRESETS = [
  { key: 'today', label: 'Today',    title: 'Today' },
  { key: '7d',    label: '7 days',   title: 'Last 7 Days',   days: 7 },
  { key: '1m',    label: '1 month',  title: 'Last 1 Month',  days: 30 },
  { key: '3m',    label: '3 months', title: 'Last 3 Months', days: 90 },
  { key: '6m',    label: '6 months', title: 'Last 6 Months', days: 180 },
  { key: '1y',    label: '1 year',   title: 'Last 1 Year',   days: 365 },
];
const deptRangeFor = (key) => {
  const today = utcToday();
  if (key === 'today') return { from: today, to: today };
  const p = DEPT_PRESETS.find((x) => x.key === key);
  return { from: shiftUtc(today, -((p?.days || 1) - 1)), to: today };
};

/** Revenue per day for Kitchen, Bar and Lodge (room charges), bucketed like the sales trend. */
function buildDeptTrend(kTx, bTx, bookings, from, to) {
  const kBy = {};
  const bBy = {};
  const lBy = {};
  kTx.forEach((r) => { const k = tsDayKey(r.created_at); if (k) kBy[k] = (kBy[k] || 0) + num(r.total_amount); });
  bTx.forEach((r) => { const k = tsDayKey(r.created_at); if (k) bBy[k] = (bBy[k] || 0) + num(r.total_amount); });
  bookings.forEach((b) => {
    const k = dayKey(b.check_out_date) || dayKey(b.check_in_date);
    if (k) lBy[k] = (lBy[k] || 0) + num(b.room_charge);
  });

  const days = [];
  let k = from;
  let guard = 0;
  while (k <= to && guard < 800) {
    days.push({ key: k, kitchen: kBy[k] || 0, bar: bBy[k] || 0, lodge: lBy[k] || 0 });
    k = shiftUtc(k, 1);
    guard += 1;
  }

  const span = days.length;
  const gran = span <= 31 ? 'day' : span <= 200 ? 'week' : 'month';

  if (gran === 'day') {
    return days.map((d) => {
      const dt = utcDate(d.key);
      return {
        ...d,
        label: span <= 7 ? `${DAY_LABELS[dt.getUTCDay()]} ${dt.getUTCDate()}` : fmtShortUtc(d.key),
        full: fmtLongUtc(d.key),
      };
    });
  }

  const map = new Map();
  days.forEach((d) => {
    const dt = utcDate(d.key);
    let bk;
    let label;
    let full;
    if (gran === 'week') {
      const ws = shiftUtc(d.key, -((dt.getUTCDay() + 6) % 7));
      bk = ws;
      label = fmtShortUtc(ws);
      full = `Week of ${fmtShortUtc(ws)}, ${ws.slice(0, 4)}`;
    } else {
      bk = d.key.slice(0, 7);
      label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
      full = dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    }
    if (!map.has(bk)) map.set(bk, { key: bk, label, full, kitchen: 0, bar: 0, lodge: 0 });
    const b = map.get(bk);
    b.kitchen += d.kitchen;
    b.bar += d.bar;
    b.lodge += d.lodge;
  });
  return Array.from(map.values());
}

/** Single-day view: Kitchen and Bar sales per hour (local time). */
function buildDeptHourly(kTx, bTx) {
  const hours = Array.from({ length: 24 }, (_, h) => ({
    h, label: fmtHour(h), full: `${fmtHour(h)} – ${fmtHour(h + 1)}`, kitchen: 0, bar: 0, lodge: 0,
  }));
  const add = (rows, field) =>
    rows.forEach((r) => {
      const d = parseTs(r.created_at);
      if (!isNaN(d)) hours[d.getHours()][field] += num(r.total_amount);
    });
  add(kTx, 'kitchen');
  add(bTx, 'bar');
  const active = hours.filter((x) => x.kitchen > 0 || x.bar > 0).map((x) => x.h);
  if (active.length === 0) return [];
  return hours.slice(Math.min(...active), Math.max(...active) + 1);
}

// ── Tiny responsive hook (added, no logic change) ──────────────────────
function useMediaQuery(query) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia(query);
    const handler = (e) => setMatches(e.matches);
    // Older Safari support
    if (mq.addEventListener) mq.addEventListener('change', handler);
    else mq.addListener(handler);
    setMatches(mq.matches);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', handler);
      else mq.removeListener(handler);
    };
  }, [query]);

  return matches;
}

function StatCard({ icon, label, value, color, bg, sub, onClick }) {
  const [hov, setHov] = useState(false);

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: bg || '#fff',
        borderRadius: 14,
        padding: '18px 20px',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        boxShadow: hov && onClick
          ? '0 10px 25px -5px rgba(0,0,0,0.08)'
          : '0 1px 3px rgba(0,0,0,0.04)',
        cursor: onClick ? 'pointer' : 'default',
        flex: '1 1 0',
        minWidth: 170,
        transform: hov && onClick ? 'translateY(-2px)' : 'none',
        transition: 'all 0.2s ease',
        border: `1px solid ${THEME.border}`,
        position: 'relative',
        overflow: 'hidden',
        minHeight: 0,
      }}
    >
      {/* Left accent bar */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 4,
          background: color,
          borderRadius: '14px 0 0 14px',
        }}
      />

      <div
        style={{
          width: 46,
          height: 46,
          borderRadius: 12,
          background: `${color}18`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 22,
          color,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 22,
            fontWeight: 800,
            color: THEME.textMain,
            lineHeight: 1.15,
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {value}
        </div>
        <div
          style={{
            fontSize: 12.5,
            color: THEME.textMuted,
            marginTop: 3,
            fontWeight: 500,
          }}
        >
          {label}
        </div>
        {sub && (
          <div
            style={{
              fontSize: 11,
              color,
              marginTop: 3,
              fontWeight: 600,
            }}
          >
            {sub}
          </div>
        )}
      </div>

      {onClick && (
        <MdArrowForward
          style={{
            color: THEME.textLight,
            fontSize: 18,
            flexShrink: 0,
            opacity: hov ? 1 : 0,
            transition: 'opacity 0.15s',
          }}
        />
      )}
    </div>
  );
}

/** One department (Kitchen / Bar / Lodge) at a glance. */
function DeptCard({ icon, title, color, value, share, rows, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: '#fff',
        borderRadius: 14,
        border: `1px solid ${THEME.border}`,
        boxShadow: hov && onClick ? '0 10px 25px -5px rgba(0,0,0,0.08)' : '0 1px 3px rgba(0,0,0,0.04)',
        transform: hov && onClick ? 'translateY(-2px)' : 'none',
        transition: 'all 0.2s ease',
        padding: '18px 20px',
        position: 'relative',
        overflow: 'hidden',
        minWidth: 0,
        cursor: onClick ? 'pointer' : 'default',
      }}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: `${color}1F`, color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>
            {icon}
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textMain, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {title}
          </div>
        </div>
        {share !== null && (
          <span style={{ background: THEME.bgApp, color: THEME.textMuted, fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 20, whiteSpace: 'nowrap' }}>
            {fmtPct(share)}
          </span>
        )}
      </div>

      <div style={{ fontSize: 26, fontWeight: 800, color: THEME.textMain, marginTop: 12, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {value}
      </div>

      <div style={{ marginTop: 12, borderTop: `1px solid ${THEME.border}`, paddingTop: 10 }}>
        {rows.map(([label, val]) => (
          <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12.5, padding: '3px 0' }}>
            <span style={{ color: THEME.textMuted }}>{label}</span>
            <strong style={{ color: THEME.textMain, fontVariantNumeric: 'tabular-nums' }}>{val}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Donut with live centre label + legend (Revenue by Department). */
function DeptDonut({ data, isMobile }) {
  const [hover, setHover] = useState(null);
  const items = data.filter((d) => d.value > 0);
  const total = items.reduce((s, d) => s + d.value, 0);
  const hv = hover !== null ? items[hover] : null;

  if (items.length === 0) {
    return (
      <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: THEME.textMuted, fontSize: 14 }}>
        No revenue in this period
      </div>
    );
  }

  return (
    <>
      <div style={{ position: 'relative', height: isMobile ? 170 : 180 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={items}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={isMobile ? 50 : 58}
              outerRadius={isMobile ? 72 : 82}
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
          <div style={{ fontSize: 11, fontWeight: 600, color: THEME.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {hv ? hv.name : 'Total'}
          </div>
          <div style={{ fontSize: isMobile ? 17 : 19, fontWeight: 800, color: THEME.textMain, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
            {K(hv ? hv.value : total)}
          </div>
          {hv && <div style={{ fontSize: 12, fontWeight: 700, color: THEME.primary, marginTop: 1 }}>{fmtPct((hv.value / total) * 100)}</div>}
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
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: d.color, flexShrink: 0 }} />
                  <span style={{ fontWeight: 600, color: THEME.textMain }}>{d.name}</span>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                  <span style={{ fontSize: 12, color: THEME.textMuted, fontVariantNumeric: 'tabular-nums' }}>{K(d.value)}</span>
                  <span style={{ fontWeight: 800, color: THEME.textMain, minWidth: 34, textAlign: 'right' }}>{fmtPct(pct)}</span>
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
  );
}

function DeptTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const p = payload[0].payload;
  const total = (p.kitchen || 0) + (p.bar || 0) + (p.lodge || 0);
  const row = (label, value, color) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 22, marginTop: 4, alignItems: 'center' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: THEME.textMuted }}>
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />
        {label}
      </span>
      <span style={{ fontWeight: 700, color: THEME.textMain, fontVariantNumeric: 'tabular-nums' }}>{K(value)}</span>
    </div>
  );
  return (
    <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${THEME.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '10px 14px', fontSize: 13, minWidth: 180 }}>
      <div style={{ fontWeight: 700, color: THEME.textMain }}>{p.full}</div>
      {row('Kitchen', p.kitchen || 0, DEPT.kitchen)}
      {row('Bar', p.bar || 0, DEPT.bar)}
      {p.lodge !== undefined && p.lodge > 0 && row('Lodge', p.lodge, DEPT.lodge)}
      <div style={{ borderTop: `1px solid ${THEME.border}`, marginTop: 8, paddingTop: 6, display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ color: THEME.textMuted }}>Total</span>
        <span style={{ fontWeight: 800, color: THEME.primary, fontVariantNumeric: 'tabular-nums' }}>{K(total)}</span>
      </div>
    </div>
  );
}

/** Ranked list used for Top Bar Items / Top Kitchen Items. */
function TopList({ title, accent, rows, emptyText, t }) {
  return (
    <div style={cardStyle}>
      <h3 style={sectionTitle}>
        <span style={{ width: 4, height: 14, background: accent, borderRadius: 2 }} />
        {title}
      </h3>
      {rows.length === 0 ? (
        <div style={{ padding: '28px 0', textAlign: 'center', color: THEME.textMuted, fontSize: 14 }}>{emptyText}</div>
      ) : (
        rows.map((r, i) => (
          <div
            key={`${r.name}-${i}`}
            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 0', borderBottom: i < rows.length - 1 ? `1px solid ${THEME.border}` : 'none' }}
          >
            <div style={{ width: 28, height: 28, borderRadius: 8, background: i === 0 ? THEME.primaryLight : THEME.bgApp, color: i === 0 ? THEME.primary : THEME.textMuted, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, flexShrink: 0 }}>
              {i + 1}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, color: THEME.textMain, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</div>
              <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>{r.qty} {t('sold')}</div>
            </div>
            <div style={{ fontWeight: 800, color: THEME.textMain, fontSize: 14, flexShrink: 0 }}>{K(r.revenue)}</div>
          </div>
        ))
      )}
    </div>
  );
}

const quickActionDefs = [
  { key: 'New Order',      path: '/pos',            bg: THEME.primary, color: '#fff',          isPrimary: true },
  { key: 'Check In Guest', path: '/lodge/check-in', bg: '#fff',        color: THEME.textMain,  isPrimary: false },
  { key: 'Kitchen Screen', path: '/kitchen',        bg: '#fff',        color: THEME.textMain,  isPrimary: false },
  { key: 'Bar Screen',     path: '/bar',            bg: '#fff',        color: THEME.textMain,  isPrimary: false },
  { key: 'New GRN',        path: '/stock/grn',      bg: '#fff',        color: THEME.textMain,  isPrimary: false },
];

const cardStyle = {
  background: '#fff',
  borderRadius: 16,
  padding: '22px 24px',
  border: `1px solid ${THEME.border}`,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  minWidth: 0,
};

const sectionTitle = {
  margin: '0 0 18px',
  fontSize: 13,
  fontWeight: 700,
  color: THEME.textMain,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};

const controlStyle = {
  height: 34,
  padding: '0 10px',
  border: `1px solid ${THEME.border}`,
  borderRadius: 8,
  background: '#fff',
  color: THEME.textMain,
  fontSize: 13,
  fontWeight: 500,
  fontFamily: 'inherit',
  outline: 'none',
  cursor: 'pointer',
};

const controlLabel = {
  fontSize: 12,
  color: THEME.textMuted,
  fontWeight: 600,
};

export default function Dashboard() {
    const getGreeting = () => {
    const hour = new Date().getHours();

    if (hour >= 5 && hour < 12) return 'Good morning';
    if (hour >= 12 && hour < 17) return 'Good afternoon';
    if (hour >= 17 && hour < 21) return 'Good evening';

    return 'Good night';
  };
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  // ── Responsive flags (no logic impact, purely layout) ──
  const isMobile = useMediaQuery('(max-width: 640px)');
  const isTablet = useMediaQuery('(max-width: 1023px)');

  // ── Sales trend range state ──
  const initialRange = rangeFor(7);
  const [preset, setPreset] = useState('7d');
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [trendRows, setTrendRows] = useState(null);
  const [rangeCategories, setRangeCategories] = useState(null);
  const [trendLoading, setTrendLoading] = useState(false);
  const [trendError, setTrendError] = useState(false);

  // ── Category donut hover state ──
  const [hoverCat, setHoverCat] = useState(null);

  // ── Departments (Kitchen / Bar / Lodge) state ──
  const initialDept = deptRangeFor('7d');
  const [deptPreset, setDeptPreset] = useState('7d');
  const [deptFrom, setDeptFrom] = useState(initialDept.from);
  const [deptTo, setDeptTo] = useState(initialDept.to);
  const [dept, setDept] = useState(null);
  const [deptFailed, setDeptFailed] = useState([]);
  const [lodgePayments, setLodgePayments] = useState([]);
  const [deptLoading, setDeptLoading] = useState(true);

  const rangeValid = Boolean(from && to && from <= to);
  const deptRangeValid = Boolean(deptFrom && deptTo && deptFrom <= deptTo);

  useEffect(() => {
    axios
      .get(`${API}/reports/dashboard`, { headers: authHeaders() })
      .then((r) => setStats(r.data))
      .catch((err) => {
        console.error('[Dashboard API] Failed:', {
          url: `${API}/reports/dashboard`,
          status: err.response?.status,
          response: err.response?.data,
          message: err.message,
        });
      })
      .finally(() => setLoading(false));
  }, []);

  // Fetch the trend whenever the range changes.
  // The default "7 days" view uses the data already loaded by /reports/dashboard,
  // so it never needs an extra request.
  useEffect(() => {
    if (preset === '7d') {
      setTrendRows(null);
      setRangeCategories(null);
      setTrendError(false);
      setTrendLoading(false);
      return undefined;
    }
    if (!rangeValid) return undefined;

    let cancelled = false;
    setTrendLoading(true);
    setTrendError(false);

    axios
      .get(`${API}/reports/sales-trend`, { params: { from, to }, headers: authHeaders() })
      .then((r) => {
        if (cancelled) return;
        const data = r.data;
        const rows = Array.isArray(data) ? data : data?.sales_trend || [];
        setTrendRows(rows);
        setRangeCategories(
          !Array.isArray(data) && Array.isArray(data?.sales_by_category)
            ? data.sales_by_category
            : null
        );
      })
      .catch((err) => {
        if (cancelled) return;
        // eslint-disable-next-line no-console
        console.warn(
          `Sales trend request failed (${err?.response?.status || 'network'}): ` +
            `GET ${API}/reports/sales-trend?from=${from}&to=${to}`
        );
        setTrendRows(null);
        setRangeCategories(null);
        setTrendError(true);
      })
      .finally(() => {
        if (!cancelled) setTrendLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [from, to, preset, rangeValid]);

  // Kitchen, Bar and Lodge data for the department section.
  // Uses the same report endpoints as the Sales / Room Revenue pages.

  // Kitchen, Bar and Lodge data for the department section.
  // Uses the same report endpoints as the Sales / Room Revenue pages.
  useEffect(() => {
    if (!deptRangeValid) return undefined;

    let cancelled = false;
    setDeptLoading(true);

    const headers = authHeaders();
    const get = (path, params) =>
      axios.get(`${API}${path}`, { params, headers });

    const base = { from: deptFrom, to: deptTo };

    const names = [
      'Kitchen sales',
      'Bar sales',
      'Room service',
      'Room bookings',
      'Kitchen items',
      'Bar items',
    ];

    Promise.allSettled([
      get('/reports/transactions', { ...base, location: 'kitchen' }),
      get('/reports/transactions', { ...base, location: 'bar' }),
      get('/reports/transactions', { ...base, location: 'lodge' }),
      get('/reports/room-revenue', base),
      get('/reports/item-summary', { ...base, location: 'kitchen' }),
      get('/reports/item-summary', { ...base, location: 'bar' }),
      get('/payments', base),
    ])
      .then((results) => {
        if (cancelled) return;

        const val = (i) =>
          results[i].status === 'fulfilled' &&
          Array.isArray(results[i].value.data)
            ? results[i].value.data
            : null;

        const payments = val(6) || [];

        // Only direct accommodation booking payments.
        // Exclude room-service, bar and restaurant order payments.
        const directBookingPayments = payments.filter((p) =>
          p.booking_id !== null &&
          p.booking_id !== undefined &&
          p.booking_id !== '' &&
          (
            p.order_id === null ||
            p.order_id === undefined ||
            p.order_id === ''
          )
        );

        setLodgePayments(directBookingPayments);

        setDept({
          kitchenTx: val(0) || [],
          barTx: val(1) || [],
          serviceTx: val(2) || [],
          bookings: val(3) || [],
          kitchenItems: val(4) || [],
          barItems: val(5) || [],
        });

        setDeptFailed(names.filter((_, i) => val(i) === null));

        if (val(6) === null) {
          console.error(
            '[Dashboard] Failed to load Lodge payments:',
            results[6].reason
          );
        }
      })
      .finally(() => {
        if (!cancelled) setDeptLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [deptFrom, deptTo, deptRangeValid]);

  const handlePreset = (e) => {
    const value = e.target.value;
    setPreset(value);
    if (value === 'custom') return;
    const p = PRESETS.find((x) => x.key === value);
    if (p) {
      const r = rangeFor(p.days);
      setFrom(r.from);
      setTo(r.to);
    }
  };

  const handleFrom = (e) => {
    if (!e.target.value) return;
    setFrom(e.target.value);
    setPreset('custom');
  };

  const handleTo = (e) => {
    if (!e.target.value) return;
    setTo(e.target.value);
    setPreset('custom');
  };

  const handleDeptPreset = (e) => {
    const value = e.target.value;
    setDeptPreset(value);
    if (value === 'custom') return;
    const r = deptRangeFor(value);
    setDeptFrom(r.from);
    setDeptTo(r.to);
  };
  const handleDeptFrom = (e) => {
    if (!e.target.value) return;
    setDeptFrom(e.target.value);
    setDeptPreset('custom');
  };
  const handleDeptTo = (e) => {
    if (!e.target.value) return;
    setDeptTo(e.target.value);
    setDeptPreset('custom');
  };

  if (loading) {
    return (
      <div
        style={{
          padding: 32,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          color: THEME.textMuted,
        }}
      >
        <div
          style={{
            width: 20,
            height: 20,
            border: `3px solid ${THEME.border}`,
            borderTopColor: THEME.primary,
            borderRadius: '50%',
            animation: 'spin 0.7s linear infinite',
          }}
        />
        <span style={{ fontWeight: 500, fontSize: 14 }}>Loading dashboard…</span>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // ── Sales trend data ──
  const sourceRows =
    trendRows ?? (preset === '7d' ? stats?.sales_trend || [] : []);

  const { buckets: trendData, gran, span } = rangeValid
    ? buildTrend(sourceRows, from, to)
    : { buckets: [], gran: 'day', span: 0 };

  const trendTotal = trendData.reduce((s, d) => s + d.total, 0);
  const avgPerDay = span > 0 ? trendTotal / span : 0;
  const avgPerBucket = trendData.length > 0 ? trendTotal / trendData.length : 0;
  const bestBucket = trendData.reduce(
    (b, d) => (d.total > b.total ? d : b),
    trendData[0] || { total: 0, label: '' }
  );
  const hasTrendSales = trendTotal > 0;
  const bestLabel =
    gran === 'day' ? t('Best day') : gran === 'week' ? t('Best week') : t('Best month');

  const activePreset = PRESETS.find((p) => p.key === preset);
  const trendTitle =
    preset === '7d'
      ? t('Sales Trend — Last 7 Days')
      : activePreset
      ? `${t('Sales Trend')} — ${activePreset.title}`
      : `${t('Sales Trend')} — ${t('Custom Range')}`;

  const rangeUnavailable = trendError && preset !== '7d';
  const todayKey = toKey(new Date());

  const summaryTiles = [
    { label: t('Total'), value: `K${trendTotal.toFixed(2)}`, color: THEME.primary },
    { label: t('Daily average'), value: `K${avgPerDay.toFixed(2)}`, color: THEME.textMain },
    {
      label: bestLabel,
      value: hasTrendSales ? `${bestBucket.label} · K${bestBucket.total.toFixed(2)}` : '—',
      color: THEME.textMain,
    },
  ];

  // ── Sales by category ──
  const { data: catData, sum: catSum } = buildCategories(
    rangeCategories ?? stats?.sales_by_category ?? []
  );
  const hoveredCat = hoverCat !== null ? catData[hoverCat] : null;

  // ── Departments: Kitchen, Bar, Lodge ──
  // Kitchen and Bar are item-based (an order's food and drinks are counted in
  // their own department, including room service). Lodge is room charges from
  // bookings, so the three never overlap.
  const closedOf = (rows) => (rows || []).filter((r) => r.status === 'closed');
  const sumAmount = (rows) => rows.reduce((s, r) => s + num(r.total_amount), 0);

  const kClosed = closedOf(dept?.kitchenTx);
  const bClosed = closedOf(dept?.barTx);
  const sClosed = closedOf(dept?.serviceTx);
  const kRev = sumAmount(kClosed);
  const bRev = sumAmount(bClosed);
  const serviceRev = sumAmount(sClosed);

  const countedBookings = (dept?.bookings || []).filter(
    (b) => b.status !== 'cancelled' && b.status !== 'reversed'
  );
  const lodgeRev = countedBookings.reduce((s, b) => s + num(b.room_charge), 0);
  // Lodge payments received
const validLodgePayments = (lodgePayments || []).filter((p) => {
  const amount = num(p.amount);
  const status = String(p.status || p.payment_status || '').toLowerCase();
  const type = String(p.type || p.payment_type || '').toLowerCase();

  const reversed =
    amount < 0 ||
    /refund|reversal/.test(type) ||
    ['reversed', 'refunded', 'voided', 'cancelled'].includes(status) ||
    Boolean(p.voided_at || p.reversed_at || p.refunded_at || p.cancelled_at);

  return !reversed;
});

const lodgePaymentsReceived = validLodgePayments.reduce(
  (sum, p) => sum + Math.abs(num(p.amount)),
  0
);

const lodgeCashReceived = validLodgePayments
  .filter((p) =>
    String(p.method || p.payment_method || '').toLowerCase().includes('cash')
  )
  .reduce((sum, p) => sum + Math.abs(num(p.amount)), 0);

const lodgeMobileReceived = validLodgePayments
  .filter((p) => {
    const method = String(p.method || p.payment_method || '').toLowerCase();
    return method.includes('mobile') || method.includes('momo');
  })
  .reduce((sum, p) => sum + Math.abs(num(p.amount)), 0);
  const lodgeNights = countedBookings.reduce((s, b) => s + (parseInt(b.num_nights || 0, 10) || 0), 0);

// PASTE THE PAYMENT CALCULATIONS HERE

  const deptTotal = kRev + bRev + lodgeRev;
  const shareOf = (v) => (deptTotal > 0 ? (v / deptTotal) * 100 : null);

  const deptSplit = [
    { name: 'Kitchen', value: kRev,     color: DEPT.kitchen },
    { name: 'Bar',     value: bRev,     color: DEPT.bar },
    { name: 'Lodge',   value: lodgeRev, color: DEPT.lodge },
  ];

  const deptSpan = deptRangeValid
    ? Math.round((utcDate(deptTo) - utcDate(deptFrom)) / 86400000) + 1
    : 0;
  const singleDay = deptSpan === 1;
  const deptChartData = !dept || !deptRangeValid
    ? []
    : singleDay
    ? buildDeptHourly(kClosed, bClosed)
    : buildDeptTrend(kClosed, bClosed, countedBookings, deptFrom, deptTo);
  const deptChartHasData = deptChartData.some((d) => d.kitchen + d.bar + d.lodge > 0);

  const topOf = (rows) =>
    [...(rows || [])]
      .sort((a, b) => num(b.total_revenue) - num(a.total_revenue))
      .filter((r) => num(r.total_revenue) > 0)
      .slice(0, 5)
      .map((r) => ({ name: r.item_name, qty: num(r.total_qty).toFixed(0), revenue: num(r.total_revenue) }));
  const topBar = topOf(dept?.barItems);
  const topKitchen = topOf(dept?.kitchenItems);

  const typeMap = {};
  countedBookings.forEach((b) => {
    const k = b.room_type || 'Unspecified';
    if (!typeMap[k]) typeMap[k] = { name: k, revenue: 0, nights: 0 };
    typeMap[k].revenue += num(b.room_charge);
    typeMap[k].nights += parseInt(b.num_nights || 0, 10) || 0;
  });
  const roomTypes = Object.values(typeMap).sort((a, b) => b.revenue - a.revenue).slice(0, 5);

  const activeDeptPreset = DEPT_PRESETS.find((p) => p.key === deptPreset);
  const deptRangeLabel =
    deptFrom === deptTo ? deptFrom : `${deptFrom} → ${deptTo}`;
  const deptAllFailed = deptFailed.length >= 6;

  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  const displayName =
    fullName ||
    user?.first_name ||
    user?.name ||
    user?.full_name ||
    user?.username ||
    '';
  const greetingName = displayName ? `, ${displayName}` : '';

  return (
    <div
      style={{
        // ── Responsive outer padding: 16px phones / 24px tablets / 28-32px desktop ──
        padding: isMobile ? '16px 14px' : isTablet ? '22px 20px' : '28px 32px',
        background: THEME.bgApp,
        minHeight: '100%',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        boxSizing: 'border-box',
        width: '100%',
        overflowX: 'hidden',
      }}
    >
      {/* ── Header ──────────────────────────────────────────────── */}
      <div
        style={{
          marginBottom: isMobile ? 18 : 28,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: isMobile ? 'flex-start' : 'flex-end',
          flexDirection: isMobile ? 'column' : 'row',
          gap: isMobile ? 10 : 0,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <h2
            style={{
              margin: 0,
              fontSize: isMobile ? 20 : 24,
              fontWeight: 800,
              color: THEME.textMain,
              letterSpacing: '-0.02em',
              wordBreak: 'break-word',
            }}
          >
            {t(getGreeting())}
            {greetingName} 👋
          </h2>
          <p
            style={{
              margin: '6px 0 0',
              color: THEME.textMuted,
              fontSize: isMobile ? 13 : 14,
              fontWeight: 500,
            }}
          >
            {today}
          </p>
        </div>
      </div>

      {/* ── Stat Cards — responsive grid, 1 col phone / 2 col tablet / 4+ col laptop ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile
            ? '1fr'
            : 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: isMobile ? 10 : 14,
          marginBottom: isMobile ? 18 : 24,
        }}
      >
        <StatCard
          icon={<MdAttachMoney />}
          label={t("Today's Sales")}
          value={`K${parseFloat(stats?.today_sales || 0).toFixed(2)}`}
          color={THEME.success}
          bg={THEME.successLight}
        />
        <StatCard
          icon={<MdTrendingUp />}
          label={t('Weekly Revenue')}
          value={`K${parseFloat(stats?.weekly_revenue || 0).toFixed(2)}`}
          color={THEME.primary}
          bg={THEME.primaryLight}
        />
        <StatCard
          icon={<MdShoppingCart />}
          label={t('Open Orders')}
          value={stats?.open_orders || 0}
          color={THEME.blue}
          bg={THEME.blueLight}
          onClick={() => navigate('/pos')}
        />
        <StatCard
          icon={<MdTableRestaurant />}
          label={t('Occupied Tables')}
          value={stats?.occupied_tables || 0}
          color={THEME.warning}
          bg={THEME.warningLight}
          onClick={() => navigate('/pos')}
        />
        <StatCard
          icon={<MdHotel />}
          label={t('Occupied Rooms')}
          value={stats?.occupied_rooms || 0}
          color={THEME.purple}
          bg={THEME.purpleLight}
          onClick={() => navigate('/lodge')}
        />
        {(stats?.low_stock_alerts || 0) > 0 && (
          <StatCard
            icon={<MdWarning />}
            label={t('Low Stock Alerts')}
            value={stats.low_stock_alerts}
            color={THEME.danger}
            bg={THEME.dangerLight}
            sub={t('Tap to view')}
            onClick={() => navigate('/stock/store')}
          />
        )}
      </div>

      {/* ── Charts Row — stacked on phones/tablets, 2:1 on laptop ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isTablet ? '1fr' : '2fr 1fr',
          gap: isMobile ? 14 : 20,
          marginBottom: isMobile ? 18 : 24,
        }}
      >
        {/* Sales Trend */}
        <div style={{ ...cardStyle, padding: isMobile ? '16px 14px' : cardStyle.padding }}>
          <h3 style={{ ...sectionTitle, marginBottom: 14 }}>
            <span
              style={{
                width: 4,
                height: 14,
                background: THEME.primary,
                borderRadius: 2,
              }}
            />
            {trendTitle}
          </h3>

          {/* Range toolbar — wraps naturally, inputs full-width on phone */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: isMobile ? 8 : 10,
              flexWrap: 'wrap',
              padding: isMobile ? '10px' : '10px 12px',
              background: THEME.bgApp,
              borderRadius: 12,
              marginBottom: 16,
            }}
          >
            <select
              value={preset}
              onChange={handlePreset}
              aria-label={t('Date range')}
              style={{
                ...controlStyle,
                fontWeight: 600,
                minWidth: 120,
                flex: isMobile ? '1 1 100%' : '0 0 auto',
              }}
            >
              {PRESETS.map((p) => (
                <option key={p.key} value={p.key}>
                  {t(p.label)}
                </option>
              ))}
              <option value="custom">{t('Custom range')}</option>
            </select>

            {!isMobile && (
              <div style={{ width: 1, height: 22, background: THEME.border }} />
            )}

            <span style={controlLabel}>{t('From')}</span>
            <input
              type="date"
              value={from}
              max={to || todayKey}
              onChange={handleFrom}
              aria-label={t('From')}
              style={{
                ...controlStyle,
                flex: isMobile ? '1 1 40%' : '0 0 auto',
                minWidth: 0,
              }}
            />
            {!isMobile && (
              <MdArrowForward style={{ color: THEME.textLight, fontSize: 16 }} />
            )}
            <span style={controlLabel}>{t('To')}</span>
            <input
              type="date"
              value={to}
              min={from}
              max={todayKey}
              onChange={handleTo}
              aria-label={t('To')}
              style={{
                ...controlStyle,
                flex: isMobile ? '1 1 40%' : '0 0 auto',
                minWidth: 0,
              }}
            />

            {trendLoading && (
              <span style={{ ...controlLabel, marginLeft: isMobile ? 0 : 'auto' }}>
                {t('Loading…')}
              </span>
            )}
          </div>

          {!rangeValid && (
            <div
              style={{
                marginBottom: 14,
                padding: '8px 12px',
                background: THEME.warningLight,
                color: '#92400E',
                border: `1px solid ${THEME.warning}55`,
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              {t('"From" date must be on or before the "To" date.')}
            </div>
          )}

          {/* Summary tiles */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
              gap: 12,
              marginBottom: 16,
            }}
          >
            {summaryTiles.map((s) => (
              <div
                key={s.label}
                style={{
                  minWidth: 0,
                  padding: '12px 14px',
                  border: `1px solid ${THEME.border}`,
                  borderRadius: 12,
                  background: '#fff',
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: THEME.textMuted,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  }}
                >
                  {s.label}
                </div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 800,
                    color: s.color,
                    marginTop: 4,
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {s.value}
                </div>
              </div>
            ))}
          </div>

          {!hasTrendSales ? (
            <div
              style={{
                height: isMobile ? 200 : 240,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                padding: '0 16px',
                color: rangeUnavailable ? '#991B1B' : THEME.textMuted,
                background: rangeUnavailable ? THEME.dangerLight : 'transparent',
                borderRadius: 12,
                fontSize: 14,
              }}
            >
              {trendLoading
                ? t('Loading…')
                : rangeUnavailable
                ? t("Sales for this range aren't available yet.")
                : t('No sales data for this range')}
            </div>
          ) : (
            <div
              style={{
                opacity: trendLoading ? 0.5 : 1,
                transition: 'opacity 0.2s',
                width: '100%',
                minWidth: 0,
              }}
            >
              <ResponsiveContainer width="100%" height={isMobile ? 220 : 280}>
                <ComposedChart
                  data={trendData}
                  margin={{ top: 10, right: 6, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={THEME.primary} stopOpacity={0.25} />
                      <stop offset="100%" stopColor={THEME.primary} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="4 4"
                    vertical={false}
                    stroke={THEME.border}
                  />
                  <XAxis
                    dataKey="label"
                    fontSize={isMobile ? 10 : 12}
                    tick={{ fill: THEME.textMuted, fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                    dy={10}
                    minTickGap={isMobile ? 20 : 14}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    fontSize={isMobile ? 10 : 12}
                    tick={{ fill: THEME.textMuted }}
                    tickFormatter={(v) => `K${v}`}
                    axisLine={false}
                    tickLine={false}
                    width={isMobile ? 44 : 56}
                    allowDecimals={false}
                    domain={[0, 'auto']}
                  />
                  <Tooltip
                    formatter={(v) => [`K${parseFloat(v).toFixed(2)}`, t('Revenue')]}
                    labelFormatter={(label, payload) =>
                      payload && payload[0] && payload[0].payload
                        ? payload[0].payload.full
                        : label
                    }
                    labelStyle={{
                      color: THEME.textMain,
                      fontWeight: 700,
                      marginBottom: 4,
                    }}
                    contentStyle={{
                      borderRadius: 12,
                      border: `1px solid ${THEME.border}`,
                      boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
                      padding: '10px 14px',
                    }}
                    cursor={{ stroke: THEME.primary, strokeWidth: 1, strokeDasharray: '4 4' }}
                  />
                  {trendData.length > 1 && (
                    <ReferenceLine
                      y={avgPerBucket}
                      stroke={THEME.textLight}
                      strokeDasharray="6 4"
                      label={{
                        value: 'Avg',
                        position: 'insideTopRight',
                        fill: THEME.textLight,
                        fontSize: 11,
                      }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="none"
                    fill="url(#trendFill)"
                  />
                  <Line
                    type="monotone"
                    dataKey="total"
                    stroke={THEME.primary}
                    strokeWidth={3}
                    dot={
                      trendData.length > 31 || isMobile
                        ? false
                        : { fill: THEME.primary, r: 4, strokeWidth: 0 }
                    }
                    activeDot={{
                      r: 6,
                      fill: '#fff',
                      stroke: THEME.primary,
                      strokeWidth: 2,
                    }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Sales by Category */}
        <div style={{ ...cardStyle, padding: isMobile ? '16px 14px' : cardStyle.padding }}>
          <h3 style={sectionTitle}>
            <span
              style={{
                width: 4,
                height: 14,
                background: THEME.primary,
                borderRadius: 2,
              }}
            />
            {t('Sales by Category')}
          </h3>

          {catData.length === 0 ? (
            <div
              style={{
                height: 260,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: THEME.textMuted,
                fontSize: 14,
              }}
            >
              No category data yet
            </div>
          ) : (
            <>
              {/* Donut with live centre label */}
              <div style={{ position: 'relative', height: isMobile ? 180 : 190 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={catData}
                      dataKey="total"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={isMobile ? 54 : 62}
                      outerRadius={isMobile ? 76 : 86}
                      paddingAngle={catData.length > 1 ? 3 : 0}
                      stroke="none"
                      onMouseEnter={(_, i) => setHoverCat(i)}
                      onMouseLeave={() => setHoverCat(null)}
                    >
                      {catData.map((_, i) => (
                        <Cell
                          key={i}
                          fill={PIE_COLORS[i % PIE_COLORS.length]}
                          opacity={hoverCat === null || hoverCat === i ? 1 : 0.35}
                          style={{ transition: 'opacity 0.15s', outline: 'none' }}
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>

                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                    textAlign: 'center',
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: THEME.textMuted,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      maxWidth: 110,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {hoveredCat ? hoveredCat.category : t('Total')}
                  </div>
                  <div
                    style={{
                      fontSize: isMobile ? 18 : 20,
                      fontWeight: 800,
                      color: THEME.textMain,
                      marginTop: 2,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    K{(hoveredCat ? hoveredCat.total : catSum).toFixed(2)}
                  </div>
                  {hoveredCat && (
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: PIE_COLORS[hoverCat % PIE_COLORS.length],
                        marginTop: 1,
                      }}
                    >
                      {fmtPct(hoveredCat.pct)}
                    </div>
                  )}
                </div>
              </div>

              {/* Legend with amounts and share bars */}
              <div style={{ marginTop: 14 }}>
                {catData.map((c, i) => {
                  const color = PIE_COLORS[i % PIE_COLORS.length];
                  return (
                    <div
                      key={c.category}
                      onMouseEnter={() => setHoverCat(i)}
                      onMouseLeave={() => setHoverCat(null)}
                      style={{
                        padding: '9px 10px',
                        margin: '0 -10px',
                        borderRadius: 10,
                        background: hoverCat === i ? THEME.bgApp : 'transparent',
                        transition: 'background 0.15s',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          fontSize: 13,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            minWidth: 0,
                          }}
                        >
                          <div
                            style={{
                              width: 9,
                              height: 9,
                              borderRadius: '50%',
                              background: color,
                              flexShrink: 0,
                            }}
                          />
                          <span
                            style={{
                              color: THEME.textMain,
                              fontWeight: 600,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {c.category}
                          </span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'baseline',
                            gap: 8,
                            flexShrink: 0,
                          }}
                        >
                          <span
                            style={{
                              color: THEME.textMuted,
                              fontSize: 12,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            K{c.total.toFixed(2)}
                          </span>
                          <span
                            style={{
                              fontWeight: 800,
                              color: THEME.textMain,
                              minWidth: 34,
                              textAlign: 'right',
                            }}
                          >
                            {fmtPct(c.pct)}
                          </span>
                        </div>
                      </div>
                      <div
                        style={{
                          height: 5,
                          borderRadius: 3,
                          background: THEME.bgApp,
                          marginTop: 7,
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.max(c.pct, c.pct > 0 ? 2 : 0)}%`,
                            height: '100%',
                            background: color,
                            borderRadius: 3,
                            transition: 'width 0.3s ease',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Departments: Kitchen, Bar & Lodge ───────────────────── */}
      <div style={{ marginBottom: isMobile ? 18 : 24 }}>
        {/* Section header + period controls */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: isMobile ? 'flex-start' : 'center',
            flexDirection: isMobile ? 'column' : 'row',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h3 style={{ ...sectionTitle, margin: 0 }}>
              <span style={{ width: 4, height: 14, background: THEME.primary, borderRadius: 2 }} />
              {t('Kitchen, Bar & Lodge')}
            </h3>
            <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 5 }}>
              {activeDeptPreset ? t(activeDeptPreset.title) : t('Custom range')} ({deptRangeLabel})
              {deptTotal > 0 && <> · {t('Combined')}: <strong style={{ color: THEME.textMain }}>{K(deptTotal)}</strong></>}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
              padding: '8px 10px',
              background: '#fff',
              border: `1px solid ${THEME.border}`,
              borderRadius: 12,
              width: isMobile ? '100%' : 'auto',
              boxSizing: 'border-box',
            }}
          >
            <select
              value={deptPreset}
              onChange={handleDeptPreset}
              aria-label={t('Date range')}
              style={{ ...controlStyle, fontWeight: 600, minWidth: 110, flex: isMobile ? '1 1 100%' : '0 0 auto' }}
            >
              {DEPT_PRESETS.map((p) => (
                <option key={p.key} value={p.key}>{t(p.label)}</option>
              ))}
              <option value="custom">{t('Custom range')}</option>
            </select>
            <input
              type="date"
              value={deptFrom}
              max={deptTo || utcToday()}
              onChange={handleDeptFrom}
              aria-label={t('From')}
              style={{ ...controlStyle, flex: isMobile ? '1 1 40%' : '0 0 auto', minWidth: 0 }}
            />
            {!isMobile && <MdArrowForward style={{ color: THEME.textLight, fontSize: 16 }} />}
            <input
              type="date"
              value={deptTo}
              min={deptFrom}
              max={utcToday()}
              onChange={handleDeptTo}
              aria-label={t('To')}
              style={{ ...controlStyle, flex: isMobile ? '1 1 40%' : '0 0 auto', minWidth: 0 }}
            />
            {deptLoading && <span style={controlLabel}>{t('Loading…')}</span>}
          </div>
        </div>

        {!deptRangeValid && (
          <div style={{ marginBottom: 14, padding: '8px 12px', background: THEME.warningLight, color: '#92400E', border: `1px solid ${THEME.warning}55`, borderRadius: 8, fontSize: 13, fontWeight: 500 }}>
            {t('"From" date must be on or before the "To" date.')}
          </div>
        )}

        {deptAllFailed ? (
          <div style={{ ...cardStyle, textAlign: 'center', color: '#991B1B', background: THEME.dangerLight, border: `1px solid ${THEME.danger}33`, fontSize: 14 }}>
            {t("Couldn't load department data. Check your connection and try another range.")}
          </div>
        ) : (
          <>
            {deptFailed.length > 0 && (
              <div style={{ marginBottom: 14, padding: '8px 12px', background: THEME.warningLight, color: '#92400E', border: `1px solid ${THEME.warning}55`, borderRadius: 8, fontSize: 13, fontWeight: 500 }}>
                {t("Some figures couldn't be loaded")}: {deptFailed.join(', ')}.
              </div>
            )}

            <div style={{ opacity: deptLoading ? 0.55 : 1, transition: 'opacity 0.2s' }}>
              {/* Department cards */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: isMobile ? 10 : 14,
                  marginBottom: isMobile ? 14 : 20,
                }}
              >
                <DeptCard
                  icon={<MdRestaurant />}
                  title={t('Kitchen')}
                  color={DEPT.kitchen}
                  value={K(kRev)}
                  share={shareOf(kRev)}
                  onClick={() => navigate('/kitchen')}
                  rows={[
                    [t('Orders'), kClosed.length],
                    [t('Avg order'), K(kClosed.length > 0 ? kRev / kClosed.length : 0)],
                  ]}
                />
                <DeptCard
                  icon={<MdLocalBar />}
                  title={t('Bar')}
                  color={DEPT.bar}
                  value={K(bRev)}
                  share={shareOf(bRev)}
                  onClick={() => navigate('/bar')}
                  rows={[
                    [t('Orders'), bClosed.length],
                    [t('Avg order'), K(bClosed.length > 0 ? bRev / bClosed.length : 0)],
                  ]}
                />
                <DeptCard
                  icon={<MdHotel />}
                  title={t('Lodge')}
                  color={DEPT.lodge}
                  value={K(lodgeRev)}
                  share={shareOf(lodgeRev)}
                  onClick={() => navigate('/lodge')}
                  rows={[
                    [t('Bookings'), countedBookings.length],
                    [t('Nights'), lodgeNights],
                    [t('Payments received'), K(lodgePaymentsReceived)],
[t('Cash received'), K(lodgeCashReceived)],
[t('Mobile Money received'), K(lodgeMobileReceived)],
                    [t('Avg / night'), K(lodgeNights > 0 ? lodgeRev / lodgeNights : 0)],
                    [t('In house now'), stats?.occupied_rooms || 0],
                    [t('Room service'), `${K(serviceRev)} · ${sClosed.length}`],
                  ]}
                />
              </div>

              {/* Charts */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isTablet ? '1fr' : '2fr 1fr',
                  gap: isMobile ? 14 : 20,
                  marginBottom: isMobile ? 14 : 20,
                }}
              >
                <div style={{ ...cardStyle, padding: isMobile ? '16px 14px' : cardStyle.padding }}>
                  <h3 style={{ ...sectionTitle, marginBottom: 6 }}>
                    <span style={{ width: 4, height: 14, background: THEME.primary, borderRadius: 2 }} />
                    {singleDay ? t('Sales by Hour — Kitchen & Bar') : t('Revenue by Department')}
                  </h3>
                  {singleDay && (
                    <div style={{ fontSize: 12, color: THEME.textLight, marginBottom: 10 }}>
                      {t("Room charges aren't time-stamped, so Lodge is shown in the cards only.")}
                    </div>
                  )}
                  {!deptChartHasData ? (
                    <div style={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center', color: THEME.textMuted, fontSize: 14, textAlign: 'center' }}>
                      {deptLoading ? t('Loading…') : t('No sales in this period')}
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={isMobile ? 240 : 290}>
                      <BarChart data={deptChartData} margin={{ top: 8, right: 6, left: 0, bottom: 0 }} barCategoryGap="24%">
                        <CartesianGrid strokeDasharray="4 4" vertical={false} stroke={THEME.border} />
                        <XAxis
                          dataKey="label"
                          fontSize={isMobile ? 10 : 12}
                          tick={{ fill: THEME.textMuted, fontWeight: 500 }}
                          axisLine={false}
                          tickLine={false}
                          dy={8}
                          minTickGap={isMobile ? 18 : 12}
                          interval="preserveStartEnd"
                        />
                        <YAxis
                          fontSize={isMobile ? 10 : 12}
                          tick={{ fill: THEME.textMuted }}
                          tickFormatter={axisK}
                          axisLine={false}
                          tickLine={false}
                          width={isMobile ? 46 : 56}
                          allowDecimals={false}
                          domain={[0, 'auto']}
                        />
                        <Tooltip content={<DeptTooltip />} cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }} />
                        <Legend verticalAlign="top" align="right" height={30} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12.5, fontWeight: 500, color: THEME.textMuted }} />
                        <Bar dataKey="kitchen" name={t('Kitchen')} stackId="dept" fill={DEPT.kitchen} maxBarSize={38} />
                        <Bar dataKey="bar" name={t('Bar')} stackId="dept" fill={DEPT.bar} maxBarSize={38} />
                        {!singleDay && (
                          <Bar dataKey="lodge" name={t('Lodge')} stackId="dept" fill={DEPT.lodge} radius={[4, 4, 0, 0]} maxBarSize={38} />
                        )}
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>

                <div style={{ ...cardStyle, padding: isMobile ? '16px 14px' : cardStyle.padding }}>
                  <h3 style={sectionTitle}>
                    <span style={{ width: 4, height: 14, background: THEME.primary, borderRadius: 2 }} />
                    {t('Revenue Split')}
                  </h3>
                  <DeptDonut data={deptSplit} isMobile={isMobile} />
                </div>
              </div>

              {/* Top items + room types */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(290px, 1fr))',
                  gap: isMobile ? 14 : 20,
                }}
              >
                <TopList
                  title={t('Top Bar Items')}
                  accent={DEPT.bar}
                  rows={topBar}
                  emptyText={t('No bar sales in this period')}
                  t={t}
                />
                <TopList
                  title={t('Top Kitchen Items')}
                  accent={DEPT.kitchen}
                  rows={topKitchen}
                  emptyText={t('No kitchen sales in this period')}
                  t={t}
                />

                <div style={cardStyle}>
                  <h3 style={sectionTitle}>
                    <span style={{ width: 4, height: 14, background: DEPT.lodge, borderRadius: 2 }} />
                    {t('Lodge — Revenue by Room Type')}
                  </h3>
                  {roomTypes.length === 0 ? (
                    <div style={{ padding: '28px 0', textAlign: 'center', color: THEME.textMuted, fontSize: 14 }}>
                      {t('No room bookings in this period')}
                    </div>
                  ) : (
                    roomTypes.map((r) => {
                      const pct = lodgeRev > 0 ? (r.revenue / lodgeRev) * 100 : 0;
                      return (
                        <div key={r.name} style={{ padding: '9px 0' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, fontSize: 13 }}>
                            <div style={{ minWidth: 0 }}>
                              <span style={{ fontWeight: 600, color: THEME.textMain }}>{truncate(r.name, 22)}</span>
                              <span style={{ color: THEME.textMuted, fontSize: 12, marginLeft: 8 }}>{r.nights} {t('nights')}</span>
                            </div>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexShrink: 0 }}>
                              <strong style={{ color: THEME.textMain, fontVariantNumeric: 'tabular-nums' }}>{K(r.revenue)}</strong>
                              <span style={{ color: THEME.textMuted, fontSize: 12, minWidth: 32, textAlign: 'right' }}>{fmtPct(pct)}</span>
                            </div>
                          </div>
                          <div style={{ height: 5, borderRadius: 3, background: THEME.bgApp, marginTop: 6, overflow: 'hidden' }}>
                            <div style={{ width: `${Math.max(pct, pct > 0 ? 2 : 0)}%`, height: '100%', background: DEPT.lodge, borderRadius: 3 }} />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Bottom Row — stacked on phones/tablets, 2-col on laptop ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isTablet ? '1fr' : '1fr 1fr',
          gap: isMobile ? 14 : 20,
          marginBottom: isMobile ? 18 : 24,
        }}
      >
        {/* Top Selling Items */}
        <div style={{ ...cardStyle, padding: isMobile ? '16px 14px' : cardStyle.padding }}>
          <h3 style={sectionTitle}>
            <span
              style={{
                width: 4,
                height: 14,
                background: THEME.primary,
                borderRadius: 2,
              }}
            />
            {t('Top Selling Items — This Week')}
          </h3>

          {(stats?.top_items || []).length === 0 ? (
            <div
              style={{
                padding: '32px 0',
                textAlign: 'center',
                color: THEME.textMuted,
                fontSize: 14,
              }}
            >
              No sales recorded yet
            </div>
          ) : (
            stats.top_items.map((item, i) => (
              <div
                key={i}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '13px 0',
                  borderBottom:
                    i < stats.top_items.length - 1
                      ? `1px solid ${THEME.border}`
                      : 'none',
                }}
              >
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    background:
                      i === 0 ? THEME.primaryLight : THEME.bgApp,
                    color: i === 0 ? THEME.primary : THEME.textMuted,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 12,
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  {i + 1}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      color: THEME.textMain,
                      fontSize: 14,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {item.item_name}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: THEME.textMuted,
                      marginTop: 2,
                    }}
                  >
                    {parseFloat(item.units_sold).toFixed(0)} {t('sold')}
                  </div>
                </div>
                <div
                  style={{
                    fontWeight: 800,
                    color: THEME.success,
                    fontSize: 14,
                    flexShrink: 0,
                  }}
                >
                  K{parseFloat(item.revenue).toFixed(2)}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Low Stock Alerts */}
        <div style={{ ...cardStyle, padding: isMobile ? '16px 14px' : cardStyle.padding }}>
          <h3 style={sectionTitle}>
            <FiAlertTriangle style={{ color: THEME.warning, fontSize: 15 }} />
            Low Stock Alerts
          </h3>

          {(stats?.low_stock_items || []).length === 0 ? (
            <div
              style={{
                padding: '28px 16px',
                textAlign: 'center',
                color: THEME.success,
                fontSize: 14,
                background: THEME.successLight,
                borderRadius: 10,
                border: `1px solid ${THEME.successBorder}`,
                fontWeight: 500,
              }}
            >
              <span style={{ marginRight: 6 }}>✓</span>
              {t('All stock levels are healthy')}
            </div>
          ) : (
            <>
              {stats.low_stock_items.map((item, i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 0',
                    gap: 12,
                    borderBottom:
                      i < stats.low_stock_items.length - 1
                        ? `1px solid ${THEME.border}`
                        : 'none',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        color: THEME.textMain,
                        fontSize: 14,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.name}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: THEME.textMuted,
                        marginTop: 2,
                      }}
                    >
                      {t('Reorder at')} {item.reorder_level} {item.unit}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: 15,
                        color:
                          parseFloat(item.store_stock) <= 0
                            ? THEME.danger
                            : THEME.warning,
                      }}
                    >
                      {parseFloat(item.store_stock).toFixed(2)}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: THEME.textMuted,
                      }}
                    >
                      {item.unit}
                    </div>
                  </div>
                </div>
              ))}
              <button
                onClick={() => navigate('/stock/store')}
                style={{
                  marginTop: 16,
                  width: '100%',
                  padding: '11px',
                  background: THEME.bgApp,
                  border: `1px solid ${THEME.border}`,
                  borderRadius: 10,
                  fontSize: 13,
                  fontWeight: 600,
                  color: THEME.textMain,
                  cursor: 'pointer',
                  transition: 'background 0.2s',
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.background = '#E2E8F0')
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.background = THEME.bgApp)
                }
              >
                {t('View All Inventory')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Quick Actions — full-width buttons on phone ── */}
      <div style={{ ...cardStyle, padding: isMobile ? '16px 14px' : cardStyle.padding }}>
        <h3 style={sectionTitle}>
          <span
            style={{
              width: 4,
              height: 14,
              background: THEME.primary,
              borderRadius: 2,
            }}
          />
          {t('Quick Actions')}
        </h3>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 12,
          }}
        >
          {quickActionDefs.map((a) => (
            <button
              key={a.path}
              onClick={() => navigate(a.path)}
              style={{
                padding: '12px 22px',
                background: a.bg,
                color: a.color,
                border: a.isPrimary ? 'none' : `1px solid ${THEME.border}`,
                borderRadius: 10,
                fontSize: 13.5,
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: a.isPrimary
                  ? '0 4px 12px rgba(15, 118, 110, 0.22)'
                  : '0 1px 2px rgba(0,0,0,0.04)',
                transition: 'all 0.15s ease',
                width: '100%',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)';
                if (a.isPrimary) {
                  e.currentTarget.style.boxShadow =
                    '0 6px 16px rgba(15, 118, 110, 0.3)';
                } else {
                  e.currentTarget.style.borderColor = '#94A3B8';
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'none';
                if (a.isPrimary) {
                  e.currentTarget.style.boxShadow =
                    '0 4px 12px rgba(15, 118, 110, 0.22)';
                } else {
                  e.currentTarget.style.borderColor = THEME.border;
                }
              }}
            >
              {t(a.key)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}