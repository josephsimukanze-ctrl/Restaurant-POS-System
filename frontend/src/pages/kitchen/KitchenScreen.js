import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import axios from 'axios';
import {
  MdCheck,
  MdRefresh,
  MdKitchen,
  MdErrorOutline,
  MdVolumeUp,
  MdVolumeOff,
  MdFullscreen,
  MdFullscreenExit,
  MdClose,
  MdAccessTime,
  MdCalendarToday,
  MdOutlinePayments,
  MdUndo,
  MdTrendingUp,
  MdReceipt,
  MdFileDownload,
  MdSearch,
} from 'react-icons/md';
import { io } from 'socket.io-client';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

const API = process.env.REACT_APP_API_URL || '/api';
const SOCKET = process.env.REACT_APP_API_URL
  ? process.env.REACT_APP_API_URL.replace('/api', '')
  : '';

// Wait-time thresholds (minutes) and timings
const WARN_MIN = 10;
const LATE_MIN = 20;
const POLL_MS = 30000;
const TICK_MS = 10000;
const NEW_HIGHLIGHT_MS = 12000;
const SOUND_KEY = 'kds_sound_kitchen';

/* -------------------------------------------------------------------------- */
/*                               Sales settings                               */
/* -------------------------------------------------------------------------- */

/*
 * The Sales tab reads from this endpoint:
 *
 *   GET {API}/kitchen/sales?from=YYYY-MM-DD&to=YYYY-MM-DD
 *
 * It should return PAID kitchen (food) sales for that date range AND the reversed
 * ones (cancelled / voided / refunded orders), as an array, or an object holding
 * one of `transactions`, `sales`, `orders` or `data`. Each transaction can have:
 *   id, order_number, status, paid_at | closed_at | created_at, table_number,
 *   guest_name, payment_method, total_amount, cancel_reason | void_reason,
 *   cancelled_at | voided_at | refunded_at, cashier_name,
 *   items: [{ item_name, qty, line_total, item_type, bar_product_id, voided_at }]
 *
 * Bar items inside an order are ignored here (they belong to the bar screen).
 * Unpaid statuses (open / pending / unpaid) are ignored. If your API uses a
 * different path, change SALES_ENDPOINT below.
 */
const SALES_ENDPOINT = `${API}/kitchen/sales`;

// Roles allowed to see money figures. Set to null to show the Sales tab to everyone.
const SALES_ROLES = ['administrator', 'manager'];

const REVERSED_STATUSES = ['cancelled', 'canceled', 'voided', 'void', 'refunded', 'reversed'];
const UNPAID_STATUSES = ['open', 'pending', 'unpaid', 'draft'];

/* -------------------------------------------------------------------------- */
/*              Theme: one teal accent + neutral slate, amber/red for urgency */
/* -------------------------------------------------------------------------- */

const THEME = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  primaryLight: '#F0FDFA',
  primaryBdr:   '#A7F3D0',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  bgRow:        '#F8FAFC',
  border:       '#E2E8F0',
  warning:      '#B45309',
  warningLight: '#FFFBEB',
  warningBdr:   '#FDE68A',
  danger:       '#DC2626',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  success:      '#10B981',
  successLight: '#ECFDF5',
  successBdr:   '#A7F3D0',
  blue:         '#3B82F6',
  blueLight:    '#EFF6FF',
};

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

function authHeaders() {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Server timestamps are UTC. "YYYY-MM-DD HH:MM:SS" has no zone, so it must be
// read as UTC (reading it as local time makes every order look hours old).
function parseTs(v) {
  if (!v) return new Date(NaN);
  if (v instanceof Date) return v;
  const s = String(v);
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  return new Date(hasTz ? s : s.replace(' ', 'T') + 'Z');
}

function secondsSince(v, now) {
  const t = parseTs(v).getTime();
  return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((now - t) / 1000));
}

function fmtWait(sec) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** HH:MM in 24-hour format, local time. */
function fmtClock(v) {
  const d = parseTs(v);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/** Short date — "Mon, 15 Jan" — local time. */
function fmtDate(v) {
  const d = parseTs(v);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString([], {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

/** Full audit timestamp — "Mon, 15 Jan 2024 · 14:23:07". */
function fmtFullStamp(v) {
  const d = parseTs(v);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString([], {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })} · ${d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })}`;
}

function urgencyOf(sec) {
  const mins = sec / 60;
  if (mins >= LATE_MIN)
    return { level: 'late', color: THEME.danger, bg: THEME.dangerLight, bdr: THEME.dangerBdr };
  if (mins >= WARN_MIN)
    return { level: 'warn', color: THEME.warning, bg: THEME.warningLight, bdr: THEME.warningBdr };
  return { level: 'ok', color: THEME.primary, bg: THEME.primaryLight, bdr: THEME.primaryBdr };
}

function playBeep(ctx) {
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') ctx.resume();
    const start = ctx.currentTime;
    [880, 1175].forEach((freq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const at = start + i * 0.2;
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(at);
      o.stop(at + 0.2);
    });
  } catch (_) {
    /* audio is a nice-to-have */
  }
}

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false
  );
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia(query);
    const handler = (e) => setMatches(e.matches);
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

/* ------------------------------ Money helpers ----------------------------- */

const toNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

function formatMoney(value) {
  return `K${toNum(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const itemQuantity = (item) => Math.max(0, toNum(item?.qty));

const getItemName = (item) =>
  item.item_name || item.name || item.product_name || '—';

/* ------------------------------ Date helpers ------------------------------ */

const pad2 = (n) => String(n).padStart(2, '0');

const toDateStr = (d) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const todayStr = () => toDateStr(new Date());

const addDays = (date, n) => {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
};

const dateKeyLabel = (key) => {
  const d = new Date(`${key}T00:00:00`);
  if (Number.isNaN(d.getTime())) return key;
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const RANGE_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'week', label: 'Last 7 days' },
  { id: 'month', label: 'This month' },
  { id: 'last30', label: 'Last 30 days' },
  { id: 'custom', label: 'Custom range' },
];

function resolveRange(preset, customFrom, customTo) {
  const today = new Date();

  switch (preset) {
    case 'yesterday': {
      const y = toDateStr(addDays(today, -1));
      return { from: y, to: y };
    }
    case 'week':
      return { from: toDateStr(addDays(today, -6)), to: toDateStr(today) };
    case 'month':
      return {
        from: toDateStr(new Date(today.getFullYear(), today.getMonth(), 1)),
        to: toDateStr(today),
      };
    case 'last30':
      return { from: toDateStr(addDays(today, -29)), to: toDateStr(today) };
    case 'custom':
      return { from: customFrom, to: customTo };
    case 'today':
    default:
      return { from: toDateStr(today), to: toDateStr(today) };
  }
}

/* ------------------------------ Sales helpers ----------------------------- */

const isBarItem = (i) =>
  i.item_type === 'bar' ||
  i.item_type === 'bar_product' ||
  (i.bar_product_id != null && i.bar_product_id !== '');

const isVoidedItem = (i) =>
  Boolean(i.voided_at) || String(i.status || '').toLowerCase() === 'voided';

const lineTotal = (i) => {
  const direct = Number(i.line_total);
  if (Number.isFinite(direct)) return direct;
  return itemQuantity(i) * toNum(i.unit_price ?? i.price);
};

function normalizeTransaction(raw) {
  if (!raw) return null;

  const status = String(raw.status || raw.payment_status || '').toLowerCase();
  if (UNPAID_STATUSES.includes(status)) return null;

  const items = Array.isArray(raw.items) ? raw.items : [];

  // Kitchen money = everything that is not a bar product
  const sold = items.filter((i) => !isBarItem(i));

  // Bar-only order returned by the API: not kitchen money
  if (items.length > 0 && sold.length === 0) return null;

  const explicit = toNum(
    raw.kitchen_total ?? raw.amount ?? raw.total_amount ?? raw.total
  );
  const gross = sold.length
    ? sold.reduce((sum, i) => sum + lineTotal(i), 0)
    : explicit;

  const voidedTotal = sold
    .filter(isVoidedItem)
    .reduce((sum, i) => sum + lineTotal(i), 0);

  const fullyReversed =
    REVERSED_STATUSES.includes(status) ||
    Boolean(
      raw.cancelled_at || raw.voided_at || raw.refunded_at || raw.reversed_at
    );

  const reversed = fullyReversed ? gross : Math.min(gross, voidedTotal);

  const when = parseTs(
    raw.paid_at || raw.closed_at || raw.completed_at || raw.created_at
  );
  if (Number.isNaN(when.getTime())) return null;

  const methodRaw =
    raw.payment_method ||
    raw.method ||
    (Array.isArray(raw.payments) && raw.payments[0]?.method) ||
    '';

  const txStatus = fullyReversed ? 'reversed' : reversed > 0 ? 'partial' : 'paid';

  const location = raw.table_number
    ? `Table ${raw.table_number}`
    : raw.room_number
    ? `Room ${raw.room_number}`
    : raw.guest_name
    ? `Room — ${raw.guest_name}`
    : raw.customer_name || '';

  return {
    id: raw.id ?? `${raw.order_number}-${when.getTime()}`,
    orderNumber: raw.order_number || `#${raw.id ?? ''}`,
    ts: when.getTime(),
    dateKey: toDateStr(when),
    location,
    method: String(methodRaw || '').trim().toLowerCase(),
    cashier: raw.cashier_name || raw.cashier || raw.user_name || '',
    gross,
    reversed,
    net: gross - reversed,
    status: txStatus,
    reason:
      raw.cancel_reason ||
      raw.void_reason ||
      raw.refund_reason ||
      raw.reversal_reason ||
      raw.reason ||
      '',
    items: sold.map((i) => ({
      name: getItemName(i),
      qty: itemQuantity(i),
      total: lineTotal(i),
      voided: isVoidedItem(i) || fullyReversed,
    })),
  };
}

async function fetchSalesRange(from, to, signal) {
  const response = await axios.get(SALES_ENDPOINT, {
    params: { from, to },
    headers: authHeaders(),
    signal,
  });

  const d = response.data;
  const list = Array.isArray(d)
    ? d
    : Array.isArray(d?.transactions)
    ? d.transactions
    : Array.isArray(d?.sales)
    ? d.sales
    : Array.isArray(d?.orders)
    ? d.orders
    : Array.isArray(d?.data)
    ? d.data
    : [];

  return list
    .map(normalizeTransaction)
    .filter(Boolean)
    // Keep only rows inside the chosen local dates, whatever the server returned
    .filter((tx) => tx.dateKey >= from && tx.dateKey <= to)
    .sort((a, b) => b.ts - a.ts);
}

function summarize(txs) {
  const s = {
    gross: 0,
    reversed: 0,
    net: 0,
    saleCount: 0,
    reversalCount: 0,
    itemsSold: 0,
    avg: 0,
    methods: [],
    daily: [],
    products: [],
  };

  const methods = {};
  const daily = {};
  const products = {};

  txs.forEach((tx) => {
    s.gross += tx.gross;
    s.reversed += tx.reversed;
    s.net += tx.net;

    if (tx.status !== 'reversed') s.saleCount += 1;
    if (tx.status !== 'paid') s.reversalCount += 1;

    const m = tx.method || 'other';
    methods[m] = (methods[m] || 0) + tx.net;

    const day = daily[tx.dateKey] || {
      key: tx.dateKey,
      count: 0,
      gross: 0,
      reversed: 0,
      net: 0,
    };
    day.count += tx.status === 'reversed' ? 0 : 1;
    day.gross += tx.gross;
    day.reversed += tx.reversed;
    day.net += tx.net;
    daily[tx.dateKey] = day;

    if (tx.status !== 'reversed') {
      tx.items
        .filter((i) => !i.voided)
        .forEach((i) => {
          s.itemsSold += i.qty;
          const p = products[i.name] || { name: i.name, qty: 0, total: 0 };
          p.qty += i.qty;
          p.total += i.total;
          products[i.name] = p;
        });
    }
  });

  s.avg = s.saleCount > 0 ? s.net / s.saleCount : 0;
  s.methods = Object.entries(methods)
    .map(([method, amount]) => ({ method, amount }))
    .sort((a, b) => b.amount - a.amount);
  s.daily = Object.values(daily).sort((a, b) => (a.key < b.key ? 1 : -1));
  s.products = Object.values(products)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  return s;
}

const methodLabel = (method, t) => {
  if (!method || method === 'other') return t('Other');
  return t(method.charAt(0).toUpperCase() + method.slice(1).replace(/_/g, ' '));
};

const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

function exportSalesCsv(txs, from, to, t) {
  const header = [
    t('Date'),
    t('Time'),
    t('Order'),
    t('Location'),
    t('Items'),
    t('Payment'),
    t('Gross'),
    t('Reversed'),
    t('Net'),
    t('Status'),
    t('Reason'),
  ];

  const rows = txs.map((tx) => [
    tx.dateKey,
    fmtClock(tx.ts),
    tx.orderNumber,
    tx.location,
    tx.items.map((i) => `${i.qty}x ${i.name}`).join('; '),
    tx.method,
    tx.gross.toFixed(2),
    tx.reversed.toFixed(2),
    tx.net.toFixed(2),
    tx.status,
    tx.reason,
  ]);

  const csv = [header, ...rows]
    .map((row) => row.map(csvEscape).join(','))
    .join('\n');

  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `kitchen-sales_${from}_to_${to}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/* -------------------------------------------------------------------------- */
/*                               Small pieces                                 */
/* -------------------------------------------------------------------------- */

const Clock = memo(function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 12,
        padding: '10px 18px',
        fontSize: 15,
        color: THEME.textMain,
        border: `1px solid ${THEME.border}`,
        fontWeight: 700,
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
      }}
    >
      {now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })}
    </div>
  );
});

function StatPill({ label, value, sub, tone, compact }) {
  const color =
    tone === 'late' ? THEME.danger : tone === 'warn' ? THEME.warning : THEME.primary;

  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: compact ? '12px 14px' : '16px 20px',
        border: `1px solid ${THEME.border}`,
        minWidth: 0,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 4,
          background: color,
        }}
      />
      <div
        style={{
          fontSize: compact ? 22 : 26,
          fontWeight: 800,
          color: tone ? color : THEME.textMain,
          lineHeight: 1.1,
          fontVariantNumeric: 'tabular-nums',
          overflowWrap: 'anywhere',
        }}
      >
        {value}
      </div>
      <div
        style={{
          fontSize: compact ? 11.5 : 12.5,
          color: THEME.textMuted,
          marginTop: 4,
          fontWeight: 500,
        }}
      >
        {label}
      </div>
      {sub && (
        <div style={{ fontSize: 11.5, color: THEME.textLight, marginTop: 2 }}>
          {sub}
        </div>
      )}
    </div>
  );
}

const headerBtn = {
  display: 'flex',
  alignItems: 'center',
  gap: 7,
  background: '#fff',
  border: `1px solid ${THEME.border}`,
  color: THEME.textMain,
  borderRadius: 12,
  padding: '10px 16px',
  cursor: 'pointer',
  fontSize: 14,
  fontWeight: 600,
  fontFamily: 'inherit',
};

/* -------------------------------------------------------------------------- */
/*                                Order card                                  */
/* -------------------------------------------------------------------------- */

const OrderCard = memo(function OrderCard({
  order,
  now,
  isNew,
  busy,
  onMarkReady,
  onMarkAllReady,
  onRemove,
  t,
  isMobile,
}) {
  const { items, allReady, readyCount, urgency, sec } = order;
  const progressPct = items.length > 0 ? Math.round((readyCount / items.length) * 100) : 0;
  const late = !allReady && urgency.level === 'late';

  // Date + time stamp for record keeping (also useful for printing/disputes)
  const clockText = fmtClock(order.created_at);
  const dateText = fmtDate(order.created_at);
  const fullStamp = fmtFullStamp(order.created_at);

  return (
    <div
      aria-label={`Order ${order.order_number}, placed ${fullStamp}, ${readyCount} of ${items.length} ready, waiting ${fmtWait(sec)}`}
      style={{
        background: '#fff',
        borderRadius: 16,
        overflow: 'hidden',
        border: `${late || isNew ? 2 : 1}px solid ${
          allReady
            ? THEME.primaryBdr
            : late
            ? THEME.dangerBdr
            : isNew
            ? THEME.primary
            : THEME.border
        }`,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        display: 'flex',
        flexDirection: 'column',
        animation: isNew
          ? 'kdsPulse 1.6s ease-in-out 3'
          : late
          ? 'kdsLate 2s ease-in-out infinite'
          : 'none',
      }}
    >
      {/* Progress bar */}
      <div style={{ height: 6, background: THEME.bgApp }}>
        <div
          style={{
            height: '100%',
            width: `${progressPct}%`,
            background: allReady ? THEME.primary : urgency.color,
            transition: 'width 0.3s',
          }}
        />
      </div>

      {/* Header */}
      <div
        style={{
          padding: isMobile ? '12px 14px' : '14px 18px',
          background: allReady
            ? THEME.primaryLight
            : urgency.level === 'ok'
            ? THEME.bgRow
            : urgency.bg,
          borderBottom: `1px solid ${THEME.border}`,
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 19, fontWeight: 800 }}>
              {order.order_number}
            </div>
            {isNew && (
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  background: THEME.primary,
                  color: '#fff',
                  padding: '2px 8px',
                  borderRadius: 6,
                  letterSpacing: '0.05em',
                }}
              >
                {t('NEW')}
              </span>
            )}
          </div>

          {/* Date + time stamp — visible for record keeping */}
          <div
            title={fullStamp}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginTop: 5,
              fontSize: 12,
              color: THEME.textMuted,
              fontWeight: 600,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <MdCalendarToday size={12} />
              {dateText || '—'}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <MdAccessTime size={12} />
              {clockText || '—'}
            </span>
          </div>

          {/* Table / Room and Customer Details */}
<div
  style={{
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    marginTop: 7,
  }}
>
  {/* Table or Room */}
  <div
    style={{
      fontSize: 13.5,
      color: THEME.textMain,
      fontWeight: 800,
    }}
  >
    {order.table_number
      ? `${t('Table')} ${order.table_number}`
      : order.room_number
      ? `${t('Room')} ${order.room_number}`
      : t('Order')}
  </div>

  {/* Customer / Guest Name */}
  <div
    style={{
      fontSize: 12.5,
      color: THEME.textMuted,
      fontWeight: 600,
      overflowWrap: 'anywhere',
    }}
  >
    {t('Customer')}:{' '}
    <span style={{ color: THEME.primary, fontWeight: 800 }}>
      {order.customer_name ||
        order.guest_name ||
        order.customer?.name ||
        t('Name not recorded')}
    </span>
  </div>
</div>
        </div>

        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div
            style={{
              fontSize: isMobile ? 18 : 20,
              fontWeight: 800,
              color: allReady ? THEME.primary : urgency.color,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {fmtWait(sec)}
          </div>
          <div
            style={{
              fontSize: 12,
              color: THEME.textMuted,
              marginTop: 2,
            }}
          >
            {readyCount}/{items.length} {t('ready')}
          </div>
        </div>
      </div>

      {/* Items */}
      <div style={{ padding: isMobile ? '12px 14px 4px' : '14px 18px 6px', flex: 1 }}>
        {items.map((item) => {
          const done = item.status === 'ready';
          return (
            <div
              key={item.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: isMobile ? 10 : 14,
                marginBottom: 14,
                opacity: done ? 0.5 : 1,
                transition: 'opacity 0.2s',
              }}
            >
              <div
                style={{
                  minWidth: isMobile ? 40 : 46,
                  height: isMobile ? 40 : 46,
                  padding: '0 6px',
                  boxSizing: 'border-box',
                  borderRadius: 12,
                  background: done ? THEME.bgApp : THEME.primaryLight,
                  border: `1px solid ${done ? THEME.border : THEME.primaryBdr}`,
                  color: done ? THEME.textMuted : THEME.primary,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: isMobile ? 15 : 17,
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                {item.qty}×
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: isMobile ? 14 : 16,
                    fontWeight: 700,
                    textDecoration: done ? 'line-through' : 'none',
                    color: done ? THEME.textMuted : THEME.textMain,
                    wordBreak: 'break-word',
                    lineHeight: 1.25,
                  }}
                >
                  {item.item_name}
                </div>
                {item.modifier_summary && (
                  <div
                    style={{
                      display: 'inline-block',
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: '#92400E',
                      background: THEME.warningLight,
                      border: `1px solid ${THEME.warningBdr}`,
                      borderRadius: 6,
                      padding: '2px 8px',
                      marginTop: 5,
                    }}
                  >
                    {item.modifier_summary}
                  </div>
                )}
                {item.notes && (
                  <div
                    style={{
                      fontSize: 13,
                      color: THEME.textMuted,
                      fontStyle: 'italic',
                      marginTop: 4,
                    }}
                  >
                    “{item.notes}”
                  </div>
                )}
              </div>

              {!done ? (
                <button
                  onClick={() => onMarkReady(order.id, item.id)}
                  disabled={Boolean(busy[item.id])}
                  aria-busy={Boolean(busy[item.id])}
                  aria-label={`${t('Mark ready')}: ${item.item_name}`}
                  style={{
                    width: isMobile ? 42 : 46,
                    height: isMobile ? 42 : 46,
                    borderRadius: '50%',
                    background: THEME.primary,
                    border: 'none',
                    color: '#fff',
                    cursor: busy[item.id] ? 'wait' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    boxShadow: '0 2px 8px rgba(15,118,110,0.3)',
                  }}
                >
                  <MdCheck size={isMobile ? 22 : 24} />
                </button>
              ) : (
                <div
                  style={{
                    width: isMobile ? 42 : 46,
                    height: isMobile ? 42 : 46,
                    borderRadius: '50%',
                    background: THEME.primaryLight,
                    border: `1px solid ${THEME.primaryBdr}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                  aria-label={t('Ready')}
                >
                  <MdCheck size={isMobile ? 22 : 24} style={{ color: THEME.primary }} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      {!allReady && items.length > 0 ? (
        <div style={{ padding: isMobile ? '4px 14px 14px' : '4px 18px 18px' }}>
          <button
            onClick={() => onMarkAllReady(order)}
            style={{
              width: '100%',
              padding: '15px',
              background: THEME.primary,
              border: 'none',
              borderRadius: 12,
              color: '#fff',
              fontSize: 15,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              fontFamily: 'inherit',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = THEME.primaryDk;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = THEME.primary;
            }}
          >
            <MdCheck size={20} /> {t('Mark All Ready')}
          </button>
        </div>
) : items.length > 0 ? (
  <div
    style={{
      padding: isMobile ? '12px 14px' : '14px 18px',
      background: THEME.primaryLight,
      borderTop: `1px solid ${THEME.primaryBdr}`,
      display: 'flex',
      flexDirection: isMobile ? 'column' : 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    }}
  >
    <div
      style={{
        fontSize: 13.5,
        color: THEME.primary,
        fontWeight: 700,
        textAlign: isMobile ? 'center' : 'left',
      }}
    >
      ✓ {t('All items ready — waiting for service')}
    </div>

    <button
      type="button"
      onClick={() => onRemove(order)}
      style={{
        background: THEME.dangerLight,
        color: THEME.danger,
        border: `1px solid ${THEME.dangerBdr}`,
        borderRadius: 10,
        padding: '9px 18px',
        fontSize: 13.5,
        fontWeight: 700,
        cursor: 'pointer',
        fontFamily: 'inherit',
        width: isMobile ? '100%' : 'auto',
      }}
    >
      Remove
    </button>
  </div>
) : null}
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/*                                Sales panel                                 */
/* -------------------------------------------------------------------------- */

const PAGE_SIZE = 25;

const cardStyle = {
  background: '#fff',
  borderRadius: 16,
  padding: '22px 24px',
  border: `1px solid ${THEME.border}`,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  minWidth: 0,
};

const salesBtn = {
  border: 'none',
  borderRadius: 10,
  padding: '10px 16px',
  fontSize: 13.5,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  fontFamily: 'inherit',
};

const fieldStyle = {
  border: `1px solid ${THEME.border}`,
  borderRadius: 10,
  padding: '10px 12px',
  fontSize: 13.5,
  background: '#fff',
  color: THEME.textMain,
  outline: 'none',
  fontFamily: 'inherit',
};

function SalesStat({ icon, label, value, color, bg, compact }) {
  return (
    <div
      style={{
        background: bg || '#fff',
        borderRadius: 14,
        padding: compact ? '12px 14px' : '16px 20px',
        border: `1px solid ${THEME.border}`,
        minWidth: 0,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        gap: compact ? 10 : 14,
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 4,
          background: color,
        }}
      />
      <div
        style={{
          width: compact ? 34 : 44,
          height: compact ? 34 : 44,
          borderRadius: 12,
          background: `${color}18`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: compact ? 18 : 22,
          color,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          aria-live="polite"
          style={{
            fontSize: compact ? 20 : 24,
            fontWeight: 800,
            color: THEME.textMain,
            lineHeight: 1.1,
            fontVariantNumeric: 'tabular-nums',
            overflowWrap: 'anywhere',
          }}
        >
          {value}
        </div>
        <div
          style={{
            fontSize: compact ? 11 : 12.5,
            color: THEME.textMuted,
            marginTop: 4,
            fontWeight: 500,
          }}
        >
          {label}
        </div>
      </div>
    </div>
  );
}

function TxStatusBadge({ status, t }) {
  const map = {
    paid: { bg: THEME.successLight, color: '#047857', bdr: THEME.successBdr, label: 'Paid' },
    reversed: { bg: THEME.dangerLight, color: '#B91C1C', bdr: THEME.dangerBdr, label: 'Reversed' },
    partial: { bg: THEME.warningLight, color: THEME.warning, bdr: THEME.warningBdr, label: 'Partial reversal' },
  };
  const s = map[status] || map.paid;

  return (
    <span
      style={{
        background: s.bg,
        color: s.color,
        border: `1px solid ${s.bdr}`,
        borderRadius: 20,
        padding: '3px 10px',
        fontSize: 11,
        fontWeight: 800,
        whiteSpace: 'nowrap',
      }}
    >
      {t(s.label)}
    </span>
  );
}

function StatementRow({ label, value, color, bold, sub }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        gap: 12,
        padding: '9px 0',
      }}
    >
      <div>
        <div
          style={{
            fontSize: bold ? 15 : 13.5,
            fontWeight: bold ? 800 : 600,
            color: THEME.textMain,
          }}
        >
          {label}
        </div>
        {sub && (
          <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 2 }}>
            {sub}
          </div>
        )}
      </div>
      <div
        style={{
          fontSize: bold ? 20 : 14.5,
          fontWeight: 800,
          color: color || THEME.textMain,
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
        }}
      >
        {value}
      </div>
    </div>
  );
}

const sectionTitle = {
  fontSize: 12,
  fontWeight: 800,
  color: THEME.textMuted,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
};

function SalesPanel({ isMobile, t, refreshKey }) {
  const [preset, setPreset] = useState('today');
  const [customFrom, setCustomFrom] = useState(todayStr());
  const [customTo, setCustomTo] = useState(todayStr());

  const [txs, setTxs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const abortRef = useRef(null);
  const mountedRef = useRef(true);

  const range = useMemo(
    () => resolveRange(preset, customFrom, customTo),
    [preset, customFrom, customTo]
  );

  const rangeInvalid = !range.from || !range.to || range.from > range.to;

  const load = useCallback(async () => {
    if (rangeInvalid) {
      setLoading(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const data = await fetchSalesRange(range.from, range.to, controller.signal);
      if (!mountedRef.current) return;
      setTxs(data);
      setError('');
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      // eslint-disable-next-line no-console
      console.error('Failed to load kitchen sales:', err);
      if (mountedRef.current) {
        setError(
          err.response?.data?.error ||
            t('Unable to load sales. Please check the sales endpoint and try again.')
        );
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [range.from, range.to, rangeInvalid, t]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    setLoading(true);
    setVisibleCount(PAGE_SIZE);
    load();
  }, [load]);

  // Background refresh (new orders / 30s poll) without flashing the spinner
  useEffect(() => {
    if (refreshKey) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  const summary = useMemo(() => summarize(txs), [txs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return txs.filter((tx) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'sales' && tx.status !== 'reversed') ||
        (filter === 'reversed' && tx.status !== 'paid');

      const matchesSearch =
        !q ||
        tx.orderNumber.toLowerCase().includes(q) ||
        tx.location.toLowerCase().includes(q) ||
        tx.items.some((i) => i.name.toLowerCase().includes(q));

      return matchesFilter && matchesSearch;
    });
  }, [txs, filter, search]);

  const rangeLabel =
    range.from === range.to
      ? dateKeyLabel(range.from)
      : `${dateKeyLabel(range.from)} → ${dateKeyLabel(range.to)}`;

  const rowGrid = isMobile ? '1fr' : '110px 1.1fr 1.6fr 100px 130px 140px';

  return (
    <div>
      {/* Range controls */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 14,
          marginBottom: 20,
        }}
      >
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: isMobile ? 18 : 21,
              fontWeight: 800,
              letterSpacing: '-0.01em',
            }}
          >
            {t('Kitchen Sales')}
          </h2>
          <div
            style={{
              fontSize: isMobile ? 12 : 13,
              color: THEME.textMuted,
              marginTop: 4,
              fontWeight: 500,
            }}
          >
            {rangeLabel}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            aria-label={t('Date range')}
            style={{ ...fieldStyle, fontWeight: 700, minWidth: 150 }}
          >
            {RANGE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {t(p.label)}
              </option>
            ))}
          </select>

          {preset === 'custom' && (
            <>
              <input
                type="date"
                value={customFrom}
                max={customTo || todayStr()}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label={t('From date')}
                style={fieldStyle}
              />
              <span style={{ color: THEME.textMuted, fontWeight: 600 }}>→</span>
              <input
                type="date"
                value={customTo}
                min={customFrom}
                max={todayStr()}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label={t('To date')}
                style={fieldStyle}
              />
            </>
          )}

          <button
            type="button"
            onClick={() => exportSalesCsv(txs, range.from, range.to, t)}
            disabled={txs.length === 0}
            style={{
              ...salesBtn,
              background: '#fff',
              border: `1px solid ${THEME.border}`,
              color: THEME.textMain,
              opacity: txs.length === 0 ? 0.5 : 1,
              cursor: txs.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            <MdFileDownload size={18} />
            {!isMobile && t('Export CSV')}
          </button>
        </div>
      </div>

      {rangeInvalid && (
        <div
          role="alert"
          style={{
            background: THEME.warningLight,
            border: `1px solid ${THEME.warningBdr}`,
            color: THEME.warning,
            borderRadius: 12,
            padding: 14,
            marginBottom: 16,
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          {t('Please choose a valid date range (the start date must not be after the end date).')}
        </div>
      )}

      {error && !rangeInvalid && (
        <div
          role="alert"
          style={{
            background: THEME.dangerLight,
            border: `1px solid ${THEME.dangerBdr}`,
            color: THEME.danger,
            borderRadius: 12,
            padding: 16,
            marginBottom: 16,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <span style={{ fontWeight: 500 }}>{error}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              load();
            }}
            style={{
              ...salesBtn,
              background: '#fff',
              color: THEME.danger,
              padding: '8px 14px',
              border: `1px solid ${THEME.dangerBdr}`,
            }}
          >
            {t('Retry')}
          </button>
        </div>
      )}

      {loading ? (
        <div
          style={{
            ...cardStyle,
            padding: 50,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            color: THEME.textMuted,
          }}
          role="status"
        >
          <div
            style={{
              width: 22,
              height: 22,
              border: `3px solid ${THEME.border}`,
              borderTopColor: THEME.primary,
              borderRadius: '50%',
              animation: 'kdsSpin 0.7s linear infinite',
            }}
          />
          <span style={{ fontWeight: 500, fontSize: 14 }}>{t('Loading sales…')}</span>
        </div>
      ) : (
        !rangeInvalid && (
          <>
            {/* KPI tiles */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile
                  ? 'repeat(2, 1fr)'
                  : 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: isMobile ? 10 : 14,
                marginBottom: isMobile ? 18 : 24,
              }}
            >
              <SalesStat
                icon={<MdTrendingUp />}
                label={t('Net Sales (money made)')}
                value={formatMoney(summary.net)}
                color={THEME.success}
                bg={THEME.successLight}
                compact={isMobile}
              />
              <SalesStat
                icon={<MdOutlinePayments />}
                label={t('Gross Sales')}
                value={formatMoney(summary.gross)}
                color={THEME.primary}
                bg={THEME.primaryLight}
                compact={isMobile}
              />
              <SalesStat
                icon={<MdUndo />}
                label={`${t('Reversed')} (${summary.reversalCount})`}
                value={formatMoney(summary.reversed)}
                color={THEME.danger}
                bg={THEME.dangerLight}
                compact={isMobile}
              />
              <SalesStat
                icon={<MdReceipt />}
                label={`${t('Transactions')} · ${t('Avg')} ${formatMoney(summary.avg)}`}
                value={summary.saleCount}
                color={THEME.blue}
                bg={THEME.blueLight}
                compact={isMobile}
              />
            </div>

            {/* Statement + top dishes */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile
                  ? '1fr'
                  : 'repeat(auto-fit, minmax(320px, 1fr))',
                gap: isMobile ? 12 : 16,
                marginBottom: isMobile ? 18 : 24,
              }}
            >
              <div style={cardStyle}>
                <div style={{ ...sectionTitle, marginBottom: 6 }}>
                  {t('Sales Statement')}
                </div>

                <StatementRow
                  label={t('Gross sales')}
                  sub={`${summary.itemsSold} ${t('items sold')}`}
                  value={formatMoney(summary.gross)}
                />
                <StatementRow
                  label={t('Less: reversals')}
                  sub={`${summary.reversalCount} ${t('reversed or partly reversed')}`}
                  value={`− ${formatMoney(summary.reversed)}`}
                  color={summary.reversed > 0 ? THEME.danger : THEME.textMuted}
                />

                <div
                  style={{
                    borderTop: `2px solid ${THEME.textMain}`,
                    marginTop: 4,
                    paddingTop: 4,
                  }}
                >
                  <StatementRow
                    bold
                    label={t('Net sales')}
                    value={formatMoney(summary.net)}
                    color={THEME.success}
                  />
                </div>

                {summary.methods.length > 0 && (
                  <div
                    style={{
                      marginTop: 14,
                      paddingTop: 12,
                      borderTop: `1px dashed ${THEME.border}`,
                    }}
                  >
                    <div style={{ ...sectionTitle, fontSize: 11.5, marginBottom: 4 }}>
                      {t('Net by payment method')}
                    </div>
                    {summary.methods.map((m) => (
                      <StatementRow
                        key={m.method}
                        label={methodLabel(m.method, t)}
                        value={formatMoney(m.amount)}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div style={cardStyle}>
                <div style={{ ...sectionTitle, marginBottom: 10 }}>
                  {t('Top Selling Dishes')}
                </div>

                {summary.products.length === 0 ? (
                  <div style={{ color: THEME.textMuted, fontSize: 13.5, padding: '18px 0' }}>
                    {t('No sales in this period')}
                  </div>
                ) : (
                  summary.products.map((p, index) => {
                    const top = summary.products[0].total || 1;
                    return (
                      <div key={p.name} style={{ marginBottom: 12 }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 10,
                            fontSize: 13.5,
                            marginBottom: 5,
                          }}
                        >
                          <span style={{ fontWeight: 700, minWidth: 0, overflowWrap: 'anywhere' }}>
                            {index + 1}. {p.name}{' '}
                            <span style={{ color: THEME.textMuted, fontWeight: 500 }}>
                              × {p.qty}
                            </span>
                          </span>
                          <span
                            style={{
                              fontWeight: 800,
                              fontVariantNumeric: 'tabular-nums',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {formatMoney(p.total)}
                          </span>
                        </div>
                        <div
                          style={{
                            height: 6,
                            background: THEME.bgApp,
                            borderRadius: 4,
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${Math.max(4, (p.total / top) * 100)}%`,
                              height: '100%',
                              background: THEME.primary,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Daily breakdown */}
            <div
              style={{
                ...cardStyle,
                marginBottom: isMobile ? 18 : 24,
                padding: isMobile ? 14 : '22px 24px',
              }}
            >
              <div style={{ ...sectionTitle, marginBottom: 12 }}>
                {t('Daily Breakdown')}
              </div>

              {summary.daily.length === 0 ? (
                <div style={{ color: THEME.textMuted, fontSize: 13.5, padding: '10px 0' }}>
                  {t('No sales in this period')}
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: 13.5,
                      minWidth: 520,
                    }}
                  >
                    <thead>
                      <tr style={{ textAlign: 'right', color: THEME.textMuted, fontSize: 11.5 }}>
                        <th style={{ textAlign: 'left', padding: '8px 6px', fontWeight: 700 }}>{t('Date')}</th>
                        <th style={{ padding: '8px 6px', fontWeight: 700 }}>{t('Sales')}</th>
                        <th style={{ padding: '8px 6px', fontWeight: 700 }}>{t('Gross')}</th>
                        <th style={{ padding: '8px 6px', fontWeight: 700 }}>{t('Reversed')}</th>
                        <th style={{ padding: '8px 6px', fontWeight: 700 }}>{t('Net')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.daily.map((day) => (
                        <tr key={day.key} style={{ borderTop: `1px solid ${THEME.border}`, textAlign: 'right' }}>
                          <td style={{ textAlign: 'left', padding: '10px 6px', fontWeight: 600 }}>
                            {dateKeyLabel(day.key)}
                          </td>
                          <td style={{ padding: '10px 6px', fontVariantNumeric: 'tabular-nums' }}>{day.count}</td>
                          <td style={{ padding: '10px 6px', fontVariantNumeric: 'tabular-nums' }}>
                            {formatMoney(day.gross)}
                          </td>
                          <td
                            style={{
                              padding: '10px 6px',
                              fontVariantNumeric: 'tabular-nums',
                              color: day.reversed > 0 ? THEME.danger : THEME.textMuted,
                            }}
                          >
                            {day.reversed > 0 ? `− ${formatMoney(day.reversed)}` : formatMoney(0)}
                          </td>
                          <td
                            style={{
                              padding: '10px 6px',
                              fontWeight: 800,
                              fontVariantNumeric: 'tabular-nums',
                              color: '#047857',
                            }}
                          >
                            {formatMoney(day.net)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    {summary.daily.length > 1 && (
                      <tfoot>
                        <tr
                          style={{
                            borderTop: `2px solid ${THEME.textMain}`,
                            textAlign: 'right',
                            fontWeight: 800,
                          }}
                        >
                          <td style={{ textAlign: 'left', padding: '10px 6px' }}>{t('Total')}</td>
                          <td style={{ padding: '10px 6px', fontVariantNumeric: 'tabular-nums' }}>
                            {summary.saleCount}
                          </td>
                          <td style={{ padding: '10px 6px', fontVariantNumeric: 'tabular-nums' }}>
                            {formatMoney(summary.gross)}
                          </td>
                          <td
                            style={{
                              padding: '10px 6px',
                              fontVariantNumeric: 'tabular-nums',
                              color: summary.reversed > 0 ? THEME.danger : THEME.textMuted,
                            }}
                          >
                            {summary.reversed > 0
                              ? `− ${formatMoney(summary.reversed)}`
                              : formatMoney(0)}
                          </td>
                          <td
                            style={{
                              padding: '10px 6px',
                              fontVariantNumeric: 'tabular-nums',
                              color: '#047857',
                            }}
                          >
                            {formatMoney(summary.net)}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              )}
            </div>

            {/* Transactions */}
            <div style={{ ...cardStyle, padding: isMobile ? 14 : '22px 24px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginBottom: 14,
                }}
              >
                <div>
                  <div style={sectionTitle}>{t('Transactions')}</div>
                  <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 3 }}>
                    {filtered.length} {t('shown')} · {txs.length} {t('in period')}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'sales', label: 'Sales' },
                    { id: 'reversed', label: 'Reversed' },
                  ].map((f) => {
                    const active = filter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setFilter(f.id);
                          setVisibleCount(PAGE_SIZE);
                        }}
                        aria-pressed={active}
                        style={{
                          ...salesBtn,
                          padding: '7px 14px',
                          background: active
                            ? f.id === 'reversed'
                              ? THEME.danger
                              : THEME.primary
                            : '#fff',
                          color: active ? '#fff' : THEME.textMain,
                          border: `1px solid ${active ? 'transparent' : THEME.border}`,
                        }}
                      >
                        {t(f.label)}
                      </button>
                    );
                  })}

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      background: '#fff',
                      border: `1px solid ${THEME.border}`,
                      borderRadius: 10,
                      padding: '0 10px',
                    }}
                  >
                    <MdSearch size={18} color={THEME.textLight} />
                    <input
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setVisibleCount(PAGE_SIZE);
                      }}
                      placeholder={t('Search order, table, dish…')}
                      aria-label={t('Search transactions')}
                      style={{
                        border: 'none',
                        outline: 'none',
                        padding: '9px 0',
                        fontSize: 13,
                        width: isMobile ? 140 : 190,
                        background: 'transparent',
                        fontFamily: 'inherit',
                      }}
                    />
                  </div>
                </div>
              </div>

              {filtered.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '40px 10px',
                    color: THEME.textMuted,
                    fontSize: 14,
                  }}
                >
                  {t('No transactions found for this period')}
                </div>
              ) : (
                <>
                  {!isMobile && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: rowGrid,
                        gap: 12,
                        padding: '8px 12px',
                        fontSize: 11,
                        fontWeight: 800,
                        color: THEME.textMuted,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        borderBottom: `1px solid ${THEME.border}`,
                      }}
                    >
                      <div>{t('Time')}</div>
                      <div>{t('Order')}</div>
                      <div>{t('Items')}</div>
                      <div>{t('Payment')}</div>
                      <div style={{ textAlign: 'right' }}>{t('Amount')}</div>
                      <div style={{ textAlign: 'right' }}>{t('Status')}</div>
                    </div>
                  )}

                  {filtered.slice(0, visibleCount).map((tx) => {
                    const isReversed = tx.status === 'reversed';
                    const hasReversal = tx.status !== 'paid';

                    return (
                      <div
                        key={tx.id}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: rowGrid,
                          gap: isMobile ? 6 : 12,
                          padding: isMobile ? '12px 10px' : '12px',
                          borderBottom: `1px solid ${THEME.border}`,
                          background: isReversed ? THEME.dangerLight : 'transparent',
                          alignItems: 'center',
                          borderRadius: isMobile ? 10 : 0,
                          marginBottom: isMobile ? 6 : 0,
                        }}
                      >
                        <div style={{ fontSize: 12.5, color: THEME.textMuted, fontWeight: 600 }}>
                          <div>{fmtClock(tx.ts)}</div>
                          <div style={{ fontSize: 11 }}>{fmtDate(tx.ts)}</div>
                        </div>

                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 800,
                              fontSize: 14,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {tx.orderNumber}
                          </div>
                          <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>
                            {tx.location || '—'}
                            {tx.cashier ? ` · ${tx.cashier}` : ''}
                          </div>
                        </div>

                        <div style={{ minWidth: 0, fontSize: 13 }}>
                          {tx.items.length === 0 ? (
                            <span style={{ color: THEME.textMuted }}>—</span>
                          ) : (
                            tx.items.map((i, index) => (
                              <div
                                key={`${i.name}-${index}`}
                                style={{
                                  textDecoration: i.voided ? 'line-through' : 'none',
                                  color: i.voided ? THEME.danger : THEME.textMain,
                                  overflowWrap: 'anywhere',
                                }}
                              >
                                {i.qty}× {i.name}
                              </div>
                            ))
                          )}
                          {hasReversal && tx.reason && (
                            <div
                              style={{
                                marginTop: 5,
                                fontSize: 12,
                                color: THEME.danger,
                                fontStyle: 'italic',
                              }}
                            >
                              {t('Reason')}: {tx.reason}
                            </div>
                          )}
                        </div>

                        <div style={{ fontSize: 12.5, color: THEME.textMuted, fontWeight: 600 }}>
                          {tx.method ? methodLabel(tx.method, t) : '—'}
                        </div>

                        <div style={{ textAlign: isMobile ? 'left' : 'right' }}>
                          {isReversed ? (
                            <>
                              <div
                                style={{
                                  fontWeight: 800,
                                  color: THEME.danger,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                − {formatMoney(tx.reversed)}
                              </div>
                              <div
                                style={{
                                  fontSize: 11.5,
                                  color: THEME.textMuted,
                                  textDecoration: 'line-through',
                                }}
                              >
                                {formatMoney(tx.gross)}
                              </div>
                            </>
                          ) : (
                            <>
                              <div
                                style={{
                                  fontWeight: 800,
                                  color: '#047857',
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {formatMoney(tx.net)}
                              </div>
                              {tx.status === 'partial' && (
                                <div style={{ fontSize: 11.5, color: THEME.danger }}>
                                  − {formatMoney(tx.reversed)} {t('reversed')}
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        <div style={{ textAlign: isMobile ? 'left' : 'right' }}>
                          <TxStatusBadge status={tx.status} t={t} />
                        </div>
                      </div>
                    );
                  })}

                  {filtered.length > visibleCount && (
                    <div style={{ textAlign: 'center', marginTop: 16 }}>
                      <button
                        type="button"
                        onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                        style={{
                          ...salesBtn,
                          background: '#fff',
                          border: `1px solid ${THEME.border}`,
                          color: THEME.textMain,
                        }}
                      >
                        {t('Show more')} ({filtered.length - visibleCount})
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

export default function KitchenScreen() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const isMobile = useMediaQuery('(max-width: 640px)');
  const isTablet = useMediaQuery('(max-width: 1023px)');

  const role = String(user?.role || '').toLowerCase();
  const canViewSales = !SALES_ROLES || SALES_ROLES.includes(role);

  const [tab, setTab] = useState('live');

  const [orders, setOrders] = useState([]);
  const [dismissedOrderIds, setDismissedOrderIds] = useState(() => {
  try {
    return JSON.parse(
      localStorage.getItem('sidan_dismissed_kitchen_orders') || '[]'
    );
  } catch {
    return [];
  }
});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [socketLive, setSocketLive] = useState(false);
  const [filter, setFilter] = useState('all');
  const [soundOn, setSoundOn] = useState(
    () => localStorage.getItem(SOUND_KEY) !== '0'
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [newIds, setNewIds] = useState({});
  const [busy, setBusy] = useState({});

  const [salesTick, setSalesTick] = useState(0);
  const [todaySummary, setTodaySummary] = useState(null);

  const socketRef = useRef(null);
  const reqRef = useRef(0);
  const abortRef = useRef(null);
  const todayAbortRef = useRef(null);
  const mountedRef = useRef(true);
  const knownRef = useRef(null);
  const soundRef = useRef(soundOn);
  const audioRef = useRef(null);
  const errTimerRef = useRef(null);
  soundRef.current = soundOn;

  const ensureAudio = useCallback(() => {
    if (!audioRef.current) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioRef.current = new AC();
    }
    if (audioRef.current && audioRef.current.state === 'suspended') {
      audioRef.current.resume();
    }
  }, []);

  const flashActionError = useCallback((msg) => {
    setActionError(msg);
    clearTimeout(errTimerRef.current);
    errTimerRef.current = setTimeout(() => setActionError(null), 7000);
  }, []);

  /* ------------------------------ Loading ------------------------------- */

  const load = useCallback(() => {
    const id = ++reqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    return axios
      .get(`${API}/kitchen/orders`, {
        timeout: 8000,
        headers: authHeaders(),
        signal: controller.signal,
      })
      .then((r) => {
        if (id !== reqRef.current) return;
        const list = Array.isArray(r.data) ? r.data : [];

        const ids = new Set(list.map((o) => o.id));
        if (knownRef.current) {
          const fresh = list.filter((o) => !knownRef.current.has(o.id));
          if (fresh.length > 0) {
            const stamp = Date.now();
            setNewIds((prev) => {
              const next = { ...prev };
              fresh.forEach((o) => {
                next[o.id] = stamp;
              });
              return next;
            });
            if (soundRef.current) playBeep(audioRef.current);
          }
        }
        knownRef.current = ids;

        setOrders(list);
        setLastUpdate(new Date());
        setError(null);
      })
      .catch((err) => {
        if (id !== reqRef.current) return;
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        const msg =
          err.response?.data?.error ||
          (err.code === 'ECONNABORTED'
            ? 'Request timed out'
            : err.message || 'Failed to load orders');
        setError(`${err.response?.status || ''} ${msg}`.trim());
      })
      .finally(() => {
        if (id === reqRef.current) setLoading(false);
      });
  }, []);

  const loadToday = useCallback(async () => {
    todayAbortRef.current?.abort();
    const controller = new AbortController();
    todayAbortRef.current = controller;

    try {
      const day = todayStr();
      const data = await fetchSalesRange(day, day, controller.signal);
      if (mountedRef.current) setTodaySummary(summarize(data));
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      if (mountedRef.current) setTodaySummary(null);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    load();

    let socket = null;
    if (SOCKET) {
      socket = io(SOCKET, {
        auth: { token: localStorage.getItem('token') || '' },
      });
      socketRef.current = socket;
      socket.on('connect', () => {
        setSocketLive(true);
        socket.emit('join-kitchen');
      });
      socket.on('disconnect', () => setSocketLive(false));
      socket.on('connect_error', () => setSocketLive(false));
      socket.on('new-order', () => {
        load();
        setSalesTick((x) => x + 1);
      });
      socket.on('item-ready', () => load());
    }

    const poll = setInterval(() => {
      load();
      setSalesTick((x) => x + 1);
    }, POLL_MS);
    const tick = setInterval(() => {
      const n = Date.now();
      setNow(n);
      setNewIds((prev) => {
        const keys = Object.keys(prev);
        if (keys.length === 0) return prev;
        const next = {};
        keys.forEach((k) => {
          if (n - prev[k] < NEW_HIGHLIGHT_MS) next[k] = prev[k];
        });
        return Object.keys(next).length === keys.length ? prev : next;
      });
    }, TICK_MS);

    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    document.addEventListener('pointerdown', ensureAudio);
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);

    return () => {
      mountedRef.current = false;
      if (socket) socket.disconnect();
      clearInterval(poll);
      clearInterval(tick);
      clearTimeout(errTimerRef.current);
      abortRef.current?.abort();
      todayAbortRef.current?.abort();
      document.removeEventListener('visibilitychange', onVisible);
      document.removeEventListener('pointerdown', ensureAudio);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, [load, ensureAudio]);

  // Today's money for the live-tab tile (only for people allowed to see sales)
  useEffect(() => {
    if (canViewSales) loadToday();
  }, [canViewSales, loadToday, salesTick]);

  // If the user loses access (role change), fall back to the live tab
  useEffect(() => {
    if (!canViewSales && tab !== 'live') setTab('live');
  }, [canViewSales, tab]);

  /* ------------------------------ Actions ------------------------------- */

  const setItemStatusLocal = (orderId, itemIds, status) =>
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId && o.items
          ? {
              ...o,
              items: o.items.map((i) =>
                itemIds.includes(i.id) ? { ...i, status } : i
              ),
            }
          : o
      )
    );

  const markReady = async (orderId, itemId) => {
    if (!itemId) return;
    setBusy((b) => ({ ...b, [itemId]: true }));
    setItemStatusLocal(orderId, [itemId], 'ready');
    try {
      await axios.patch(
        `${API}/kitchen/items/${itemId}/ready`,
        {},
        { headers: authHeaders() }
      );
    } catch (err) {
      flashActionError(
        err.response?.data?.error ||
          t("Couldn't mark the item ready. Please try again.")
      );
    } finally {
      setBusy((b) => {
        const next = { ...b };
        delete next[itemId];
        return next;
      });
      load();
    }
  };

  const markAllReady = async (order) => {
    const pending = (order.items || []).filter((i) => i.status !== 'ready');
    if (pending.length === 0) return;
    const ids = pending.map((i) => i.id);

    setBusy((b) => {
      const next = { ...b };
      ids.forEach((id) => {
        next[id] = true;
      });
      return next;
    });
    setItemStatusLocal(order.id, ids, 'ready');

    const results = await Promise.allSettled(
      ids.map((id) =>
        axios.patch(
          `${API}/kitchen/items/${id}/ready`,
          {},
          { headers: authHeaders() }
        )
      )
    );
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0) {
      flashActionError(
        `${failed} ${t('item(s) could not be marked ready. Please try again.')}`
      );
    }

    setBusy((b) => {
      const next = { ...b };
      ids.forEach((id) => {
        delete next[id];
      });
      return next;
    });

    // Refresh AFTER the batch completes so the optimistic state is preserved
    load();
  };
const removeCompletedOrder = (order) => {
  if (!order.allReady) return;

  const confirmed = window.confirm(
    `Remove completed order ${order.order_number} from Active Kitchen Orders?\n\nThis will not delete the order, sales history, or stock records.`
  );

  if (!confirmed) return;

  const orderId = String(order.id);

  setDismissedOrderIds((previous) => {
    const updated = [...new Set([...previous, orderId])];

    try {
      localStorage.setItem(
        'sidan_dismissed_kitchen_orders',
        JSON.stringify(updated)
      );
    } catch (error) {
      console.error('Could not save dismissed kitchen orders:', error);
    }

    return updated;
  });
};
  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    localStorage.setItem(SOUND_KEY, next ? '1' : '0');
    if (next) {
      ensureAudio();
      // AudioContext.resume() is async; delay the beep so it isn't swallowed
      setTimeout(() => playBeep(audioRef.current), 50);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  };

  const refreshAll = () => {
    load();
    setSalesTick((x) => x + 1);
  };

  /* --------------------------- Derived data ----------------------------- */

  const prepared = orders
  .filter((o) => !dismissedOrderIds.includes(String(o.id)))
  .map((o) => {
    const items = [...(o.items || [])].sort(
      (a, b) => (a.status === 'ready') - (b.status === 'ready')
    );
    const readyCount = items.filter((i) => i.status === 'ready').length;
    const allReady = items.length > 0 && readyCount === items.length;
    const sec = secondsSince(o.created_at, now);
    return {
      ...o,
      items,
      readyCount,
      allReady,
      sec,
      urgency: urgencyOf(sec),
    };
  });

  const sortedAll = [...prepared].sort(
    (a, b) => Number(a.allReady) - Number(b.allReady) || b.sec - a.sec
  );
  const cookingOrders = prepared.filter((o) => !o.allReady);
  const readyOrders = prepared.filter((o) => o.allReady);
  const visible =
    filter === 'cooking'
      ? sortedAll.filter((o) => !o.allReady)
      : filter === 'ready'
      ? sortedAll.filter((o) => o.allReady)
      : sortedAll;

  const itemsToCook = prepared.reduce(
    (s, o) => s + (o.items.length - o.readyCount),
    0
  );
  const itemsReady = prepared.reduce((s, o) => s + o.readyCount, 0);
  const longest = cookingOrders.reduce((m, o) => Math.max(m, o.sec), 0);
  const longestTone =
    cookingOrders.length > 0 ? urgencyOf(longest).level : undefined;

  const stale =
    Boolean(error) && lastUpdate && now - lastUpdate.getTime() > 90000;

  const tabBtn = (active) => ({
    padding: isMobile ? '8px 14px' : '9px 18px',
    borderRadius: 24,
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
    border: `1.5px solid ${active ? THEME.primary : THEME.border}`,
    background: active ? THEME.primaryLight : '#fff',
    color: active ? THEME.primary : THEME.textMuted,
    fontFamily: 'inherit',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
  });
  const countBadge = (active) => ({
    fontSize: 12,
    fontWeight: 800,
    background: active ? THEME.primary : THEME.bgApp,
    color: active ? '#fff' : THEME.textMuted,
    borderRadius: 12,
    padding: '1px 8px',
    minWidth: 22,
    textAlign: 'center',
  });

  const hideBtnText = isMobile;

  const mainTab = (key, label) => {
    const active = tab === key;
    return (
      <button
        key={key}
        type="button"
        onClick={() => setTab(key)}
        aria-pressed={active}
        style={{
          border: 'none',
          borderRadius: 10,
          padding: '10px 22px',
          fontSize: 14,
          fontWeight: 700,
          cursor: 'pointer',
          fontFamily: 'inherit',
          background: active ? '#fff' : 'transparent',
          color: active ? THEME.textMain : THEME.textMuted,
          boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
        }}
      >
        {label}
      </button>
    );
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: THEME.bgApp,
        color: THEME.textMain,
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <style>{`
        @keyframes kdsPulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(15,118,110,0.45); } 50% { box-shadow: 0 0 0 7px rgba(15,118,110,0); } }
        @keyframes kdsLate { 0%, 100% { box-shadow: 0 0 0 0 rgba(220,38,38,0.35); } 50% { box-shadow: 0 0 0 6px rgba(220,38,38,0); } }
        @keyframes kdsSpin { to { transform: rotate(360deg); } }
      `}</style>

      <div
        style={{
          width: '100%',
          maxWidth: 1500,
          padding: isMobile ? '16px 14px' : isTablet ? '22px 20px' : '28px 32px',
          boxSizing: 'border-box',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: isMobile ? 18 : 24,
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 10 : 16 }}>
            <div
              style={{
                width: isMobile ? 44 : 52,
                height: isMobile ? 44 : 52,
                borderRadius: 16,
                background: THEME.primaryLight,
                border: `1px solid ${THEME.primaryBdr}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <MdKitchen style={{ fontSize: isMobile ? 24 : 28, color: THEME.primary }} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h1
                style={{
                  margin: 0,
                  fontSize: isMobile ? 20 : 26,
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                }}
              >
                {t('Kitchen Screen')}
              </h1>
              <div
                style={{
                  fontSize: isMobile ? 12 : 13.5,
                  color: THEME.textMuted,
                  marginTop: 4,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <span aria-live="polite">
                  {lastUpdate
                    ? `${t('Updated')} ${fmtWait(secondsSince(lastUpdate, now))} ${t('ago')}`
                    : t('Loading...')}
                </span>
                <span
                  title={
                    socketLive
                      ? t('Orders arrive instantly')
                      : t('Checking for new orders every 30 seconds')
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontWeight: 600,
                    color: socketLive ? THEME.primary : THEME.textLight,
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: socketLive ? THEME.primary : THEME.textLight,
                    }}
                  />
                  {socketLive ? t('Live') : t('Auto-refresh')}
                </span>
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <Clock />
            <button
              onClick={toggleSound}
              style={{
                ...headerBtn,
                color: soundOn ? THEME.primary : THEME.textMuted,
                borderColor: soundOn ? THEME.primaryBdr : THEME.border,
              }}
              aria-pressed={soundOn}
              aria-label={t('New order sound')}
            >
              {soundOn ? <MdVolumeUp size={19} /> : <MdVolumeOff size={19} />}
              {!hideBtnText && (soundOn ? t('Sound on') : t('Sound off'))}
            </button>
            <button
              onClick={toggleFullscreen}
              style={headerBtn}
              aria-label={t('Full screen')}
            >
              {isFullscreen ? (
                <MdFullscreenExit size={19} />
              ) : (
                <MdFullscreen size={19} />
              )}
            </button>
            <button onClick={refreshAll} style={headerBtn}>
              <MdRefresh size={18} /> {!hideBtnText && t('Refresh')}
            </button>
          </div>
        </div>

        {/* Main tabs (only when this user may see sales) */}
        {canViewSales && (
          <div
            style={{
              display: 'inline-flex',
              background: '#E8EEF3',
              padding: 4,
              borderRadius: 12,
              border: `1px solid ${THEME.border}`,
              gap: 4,
              marginBottom: isMobile ? 18 : 24,
            }}
          >
            {mainTab('live', t('Live Orders'))}
            {mainTab('sales', t('Sales & Transactions'))}
          </div>
        )}

        {/* ------------------------------ SALES TAB ------------------------------ */}
        {tab === 'sales' && canViewSales && (
          <SalesPanel isMobile={isMobile} t={t} refreshKey={salesTick} />
        )}

        {/* ------------------------------ LIVE TAB ------------------------------- */}
        {tab === 'live' && (
          <>
            {/* Error banner */}
            {error && (
              <div
                style={{
                  background: THEME.dangerLight,
                  border: `1px solid ${THEME.dangerBdr}`,
                  color: THEME.danger,
                  borderRadius: 14,
                  padding: '14px 18px',
                  marginBottom: 20,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  fontSize: 14,
                }}
                role="alert"
              >
                <MdErrorOutline size={20} style={{ flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, marginBottom: 2 }}>
                    {stale ? t('Orders may be out of date') : t('Failed to load orders')}
                  </div>
                  <div style={{ fontSize: 12.5, opacity: 0.9, wordBreak: 'break-word' }}>
                    {error}
                  </div>
                </div>
                <button
                  onClick={() => load()}
                  style={{
                    background: THEME.danger,
                    color: '#fff',
                    border: 'none',
                    borderRadius: 8,
                    padding: '8px 16px',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                    flexShrink: 0,
                    fontFamily: 'inherit',
                  }}
                >
                  {t('Retry')}
                </button>
              </div>
            )}

            {actionError && (
              <div
                style={{
                  background: THEME.warningLight,
                  border: `1px solid ${THEME.warningBdr}`,
                  color: '#92400E',
                  borderRadius: 12,
                  padding: '12px 16px',
                  marginBottom: 20,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: 14,
                  fontWeight: 500,
                }}
                role="alert"
              >
                <span style={{ flex: 1 }}>{actionError}</span>
                <button
                  onClick={() => setActionError(null)}
                  aria-label={t('Dismiss')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#92400E',
                    cursor: 'pointer',
                    display: 'flex',
                  }}
                >
                  <MdClose size={18} />
                </button>
              </div>
            )}

            {/* Stats */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile
                  ? 'repeat(2, 1fr)'
                  : 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: isMobile ? 10 : 16,
                marginBottom: isMobile ? 18 : 22,
              }}
            >
              <StatPill
                label={t('Active Orders')}
                value={prepared.length}
                sub={`${cookingOrders.length} ${t('cooking')} · ${readyOrders.length} ${t('ready')}`}
                compact={isMobile}
              />
              <StatPill label={t('Items to cook')} value={itemsToCook} compact={isMobile} />
              <StatPill label={t('Items ready')} value={itemsReady} compact={isMobile} />
              <StatPill
                label={t('Longest wait')}
                value={cookingOrders.length > 0 ? fmtWait(longest) : '—'}
                tone={longestTone === 'ok' ? undefined : longestTone}
                sub={`${t('Late after')} ${LATE_MIN} min`}
                compact={isMobile}
              />
              {canViewSales && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setTab('sales')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setTab('sales');
                  }}
                  style={{ cursor: 'pointer', minWidth: 0 }}
                  title={t('View sales and transactions')}
                >
                  <StatPill
                    label={t("Today's Net Sales")}
                    value={todaySummary ? formatMoney(todaySummary.net) : '—'}
                    sub={
                      todaySummary && todaySummary.reversed > 0
                        ? `− ${formatMoney(todaySummary.reversed)} ${t('reversed')}`
                        : t('Tap for details')
                    }
                    compact={isMobile}
                  />
                </div>
              )}
            </div>

            {/* Filters */}
            <div
              style={{
                display: 'flex',
                gap: 10,
                marginBottom: isMobile ? 18 : 22,
                flexWrap: 'wrap',
              }}
            >
              {[
                ['all', t('All'), prepared.length],
                ['cooking', t('Cooking'), cookingOrders.length],
                ['ready', t('Ready'), readyOrders.length],
              ].map(([k, label, n]) => (
                <button
                  key={k}
                  onClick={() => setFilter(k)}
                  style={tabBtn(filter === k)}
                  aria-pressed={filter === k}
                >
                  {label}
                  <span style={countBadge(filter === k)}>{n}</span>
                </button>
              ))}
            </div>

            {loading && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 12,
                  color: THEME.textMuted,
                  padding: 60,
                  fontSize: 15,
                }}
                role="status"
                aria-live="polite"
              >
                <div
                  style={{
                    width: 20,
                    height: 20,
                    border: `3px solid ${THEME.border}`,
                    borderTopColor: THEME.primary,
                    borderRadius: '50%',
                    animation: 'kdsSpin 0.7s linear infinite',
                  }}
                />
                {t('Loading orders...')}
              </div>
            )}

            {!loading && !error && prepared.length === 0 && (
              <div
                style={{
                  textAlign: 'center',
                  padding: isMobile ? 50 : 80,
                  color: THEME.textMuted,
                  background: '#fff',
                  borderRadius: 16,
                  border: `1px dashed ${THEME.border}`,
                  maxWidth: 480,
                  margin: '0 auto',
                }}
                role="status"
                aria-live="polite"
              >
                <div
                  style={{
                    width: 88,
                    height: 88,
                    borderRadius: '50%',
                    background: THEME.bgApp,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 18px',
                  }}
                >
                  <MdKitchen style={{ fontSize: 44, color: THEME.textLight }} />
                </div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 700,
                    color: THEME.textMain,
                    marginBottom: 6,
                  }}
                >
                  {t('No active orders')}
                </div>
                <div style={{ fontSize: 14 }}>
                  {t('New orders will appear here automatically')}
                </div>
              </div>
            )}

            {!loading && prepared.length > 0 && visible.length === 0 && (
              <div
                style={{
                  textAlign: 'center',
                  padding: 50,
                  color: THEME.textMuted,
                  background: '#fff',
                  borderRadius: 16,
                  border: `1px dashed ${THEME.border}`,
                  maxWidth: 480,
                  margin: '0 auto',
                  fontSize: 15,
                }}
                role="status"
                aria-live="polite"
              >
                {filter === 'cooking'
                  ? t('Nothing left to cook — nice work!')
                  : t('No finished orders waiting for service')}
              </div>
            )}

           {/* Order cards */}
<div
  style={{
    display: 'grid',
    gridTemplateColumns: isMobile
      ? '1fr'
      : 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))',
    gap: isMobile ? 12 : 18,
    alignItems: 'start',
  }}
>
  {visible.map((order) => (
    <OrderCard
      key={order.id}
      order={order}
      now={now}
      isNew={Boolean(newIds[order.id])}
      busy={busy}
      onMarkReady={markReady}
      onMarkAllReady={markAllReady}
      onRemove={removeCompletedOrder}
      t={t}
      isMobile={isMobile}
    />
  ))}
</div>
          </>
        )}
      </div>
    </div>
  );
}