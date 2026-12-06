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
} from 'react-icons/md';
import { FiAlertTriangle } from 'react-icons/fi';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

const API =
  process.env.REACT_APP_API_URL ||
  `${window.location.protocol}//${window.location.hostname}:5000/api`;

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

  const rangeValid = Boolean(from && to && from <= to);

  
useEffect(() => {
  axios
    .get(`${API}/reports/dashboard`)
    .then((r) => {
      console.log('[Dashboard API] Response:', r.data);
      setStats(r.data);
    })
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
      .get(`${API}/reports/sales-trend`, { params: { from, to } })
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
            {t('Good day')}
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