import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  MdAdd,
  MdRefresh,
  MdHotel,
  MdLogout,
  MdReceipt,
  MdDateRange,
  MdClose,
  MdPeople,
  MdWarning,
  MdCheckCircle,
  MdSearch,
  MdSchedule,
  MdKeyboardArrowUp,
  MdKeyboardArrowDown,
  MdTrendingUp,
  MdUndo,
  MdOutlinePayments,
  MdFileDownload,
} from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

const API = process.env.REACT_APP_API_URL || '/api';

// Change this one line to switch the currency shown on this page (e.g. 'K')
const CURRENCY = 'K';

const REFRESH_MS = 60000;

// Above this many rooms the cards switch to a compact layout so everything fits the screen
const COMPACT_ABOVE = 40;

/* -------------------------------------------------------------------------- */
/*                               Income settings                              */
/* -------------------------------------------------------------------------- */

/*
 * The Income tab reads payments from this endpoint:
 *
 *   GET {API}/payments?from=YYYY-MM-DD&to=YYYY-MM-DD
 *
 * It should return the payments received in that date range AND the reversed ones,
 * as an array, or an object holding one of `payments`, `transactions` or `data`.
 * Each payment can have:
 *   id, amount, method | payment_method, created_at | paid_at | payment_date,
 *   booking_id, guest_name, room_number, notes, cashier_name,
 *   status (cancelled / voided / refunded / reversed marks it as reversed),
 *   type ('refund' marks it as a refund), voided_at | reversed_at | refunded_at,
 *   void_reason | refund_reason | reversal_reason
 *
 * A NEGATIVE amount, or type 'refund', is treated as money paid back to the guest.
 * If your API uses a different path, change PAYMENTS_ENDPOINT below.
 */
const PAYMENTS_ENDPOINT = `${API}/payments`;

// Roles allowed to see money figures. Set to null to show the Income tab to everyone.
const INCOME_ROLES = ['administrator', 'manager'];

const REVERSED_STATUSES = ['cancelled', 'canceled', 'voided', 'void', 'refunded', 'reversed'];

/* -------------------------------------------------------------------------- */
/*              Theme: one teal accent + neutral slate, red for alerts        */
/* -------------------------------------------------------------------------- */

const THEME = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  primaryLight: '#F0FDFA',
  primarySoft:  '#99F6E4',
  primaryBdr:   '#A7F3D0',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  bgRow:        '#F8FAFC',
  border:       '#E2E8F0',
  slate:        '#CBD5E1',
  danger:       '#DC2626',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  warning:      '#B45309',
  warningLight: '#FFFBEB',
  warningBdr:   '#FDE68A',
  success:      '#10B981',
  successLight: '#ECFDF5',
  successBdr:   '#A7F3D0',
  blue:         '#3B82F6',
  blueLight:    '#EFF6FF',
};

const STATUS = {
  available: {
    bg: THEME.primaryLight,
    border: THEME.primarySoft,
    accent: THEME.primary,
    color: THEME.primary,
    label: 'Available',
    pillBg: '#fff',
    pillColor: THEME.primary,
  },
  occupied: {
    bg: '#fff',
    border: THEME.slate,
    accent: THEME.textMain,
    color: THEME.textMain,
    label: 'Occupied',
    pillBg: THEME.textMain,
    pillColor: '#fff',
  },
  maintenance: {
    bg: THEME.bgApp,
    border: THEME.slate,
    accent: THEME.textLight,
    color: THEME.textMuted,
    label: 'Maintenance',
    pillBg: THEME.slate,
    pillColor: '#334155',
  },
};
const STATUS_OTHER = {
  bg: THEME.bgRow,
  border: THEME.border,
  accent: THEME.textLight,
  color: THEME.textMuted,
  pillBg: THEME.slate,
  pillColor: '#334155',
};

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const pad = (n) => String(n).padStart(2, '0');
const toLocalISODate = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseMoney = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const formatMoney = (v) =>
  `${CURRENCY}${parseMoney(v).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

// Booking dates are plain calendar dates ("YYYY-MM-DD"); compare them as such.
const keyOf = (v) => (v ? String(v).slice(0, 10) : '');
const utcMs = (k) => Date.parse(`${k}T00:00:00Z`);
const keyDiff = (a, b) => {
  const x = utcMs(a);
  const y = utcMs(b);
  return Number.isNaN(x) || Number.isNaN(y) ? 0 : Math.round((y - x) / 86400000);
};
const addKeyDays = (k, n) => new Date(utcMs(k) + n * 86400000).toISOString().slice(0, 10);
const fmtKey = (k) => {
  const d = new Date(utcMs(k));
  return Number.isNaN(d.getTime())
    ? k || '—'
    : d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' });
};
const fmtKeyFull = (k) => {
  const d = new Date(utcMs(k));
  return Number.isNaN(d.getTime())
    ? k || '—'
    : d.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
};

// Timestamps from the server are UTC; "YYYY-MM-DD HH:MM:SS" has no zone, so read it as UTC.
function parseTs(v) {
  if (!v) return new Date(NaN);
  if (v instanceof Date) return v;
  const s = String(v);
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  return new Date(hasTz ? s : s.replace(' ', 'T') + 'Z');
}
const fmtClock = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
const fmtShortDate = (ms) =>
  new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });

const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true });
const floorLabel = (f) =>
  f === 0 || f === '0' ? 'Ground floor' : f === null || f === undefined || f === '' ? 'Floor —' : `Floor ${f}`;

/** Everything the UI needs to know about a guest's stay. */
function stayInfo(booking, todayKey) {
  const inKey = keyOf(booking.check_in_date);
  const outKey = keyOf(booking.check_out_date);
  const nights =
    Number(booking.num_nights) > 0 ? Number(booking.num_nights) : Math.max(1, keyDiff(inKey, outKey));
  const overdueDays = Math.max(0, keyDiff(outKey, todayKey));
  const day = Math.min(nights, Math.max(1, keyDiff(inKey, todayKey) + 1));
  return {
    inKey,
    outKey,
    nights,
    day,
    overdueDays,
    isOverdue: overdueDays > 0,
    dueToday: outKey === todayKey,
    pct: overdueDays > 0 ? 100 : Math.min(100, (day / nights) * 100),
  };
}

/* ------------------------------ Range helpers ----------------------------- */

const RANGE_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'week', label: 'Last 7 days' },
  { id: 'month', label: 'This month' },
  { id: 'last30', label: 'Last 30 days' },
  { id: 'custom', label: 'Custom range' },
];

const todayStr = () => toLocalISODate(new Date());

function resolveRange(preset, customFrom, customTo) {
  const today = new Date();
  const key = todayStr();

  switch (preset) {
    case 'yesterday': {
      const y = addKeyDays(key, -1);
      return { from: y, to: y };
    }
    case 'week':
      return { from: addKeyDays(key, -6), to: key };
    case 'month':
      return {
        from: toLocalISODate(new Date(today.getFullYear(), today.getMonth(), 1)),
        to: key,
      };
    case 'last30':
      return { from: addKeyDays(key, -29), to: key };
    case 'custom':
      return { from: customFrom, to: customTo };
    case 'today':
    default:
      return { from: key, to: key };
  }
}

/* ------------------------------ Income helpers ---------------------------- */


function normalizePayment(raw) {
  if (!raw) return null;

  // Front Desk accommodation income:
  // Include direct booking payments only.
  // Exclude table, bar and room-service order payments.
  if (
    raw.booking_id === null ||
    raw.booking_id === undefined ||
    raw.booking_id === '' ||
    (
      raw.order_id !== null &&
      raw.order_id !== undefined &&
      raw.order_id !== ''
    )
  ) {
    return null;
  }

  const amount = parseMoney(raw.amount ?? raw.total ?? raw.amount_paid);
  const status = String(raw.status || raw.payment_status || '').toLowerCase();
  const type = String(raw.type || raw.payment_type || '').toLowerCase();

  const isRefundRow = amount < 0 || /refund|reversal/.test(type);

  const flaggedReversed =
    REVERSED_STATUSES.includes(status) ||
    Boolean(
      raw.voided_at ||
      raw.reversed_at ||
      raw.refunded_at ||
      raw.cancelled_at
    );

  const when = parseTs(
    raw.paid_at || raw.payment_date || raw.created_at || raw.date
  );

  if (Number.isNaN(when.getTime())) return null;

  const abs = Math.abs(amount);

  const gross = isRefundRow ? 0 : abs;
  const reversed = isRefundRow
    ? abs
    : flaggedReversed
    ? abs
    : 0;

  return {
    id: raw.id ?? `${raw.booking_id}-${when.getTime()}-${amount}`,
    bookingId: raw.booking_id,
    orderId: null,
    ts: when.getTime(),
    dateKey: toLocalISODate(when),
    guest: raw.guest_name || raw.customer_name || '',
    room: raw.room_number ? `Room ${raw.room_number}` : '',
    method: String(raw.method || raw.payment_method || '')
      .trim()
      .toLowerCase(),
    cashier: raw.cashier_name || raw.cashier || raw.user_name || '',
    note: raw.notes || raw.reference || '',
    reason:
      raw.void_reason ||
      raw.refund_reason ||
      raw.reversal_reason ||
      raw.cancel_reason ||
      raw.reason ||
      '',
    kind: isRefundRow ? 'refund' : 'payment',
    status: isRefundRow || flaggedReversed ? 'reversed' : 'paid',
    gross,
    reversed,
    net: gross - reversed,
  };
}


async function fetchIncomeRange(from, to, signal) {
  const response = await axios.get(PAYMENTS_ENDPOINT, {
    params: { from, to },
    signal,
  });

  const d = response.data;
  const list = Array.isArray(d)
    ? d
    : Array.isArray(d?.payments)
    ? d.payments
    : Array.isArray(d?.transactions)
    ? d.transactions
    : Array.isArray(d?.data)
    ? d.data
    : [];

  return list
    .map(normalizePayment)
    .filter(Boolean)
    // Keep only rows inside the chosen local dates, whatever the server returned
    .filter((tx) => tx.dateKey >= from && tx.dateKey <= to)
    .sort((a, b) => b.ts - a.ts);
}

function summarizeIncome(txs) {
  const s = {
    gross: 0,
    reversed: 0,
    net: 0,
    paymentCount: 0,
    reversalCount: 0,
    avg: 0,
    methods: [],
    daily: [],
  };

  const methods = {};
  const daily = {};

  txs.forEach((tx) => {
    s.gross += tx.gross;
    s.reversed += tx.reversed;
    s.net += tx.net;

    if (tx.kind === 'payment' && tx.status === 'paid') s.paymentCount += 1;
    if (tx.status === 'reversed') s.reversalCount += 1;

    const m = tx.method || 'other';
    methods[m] = (methods[m] || 0) + tx.net;

    const day = daily[tx.dateKey] || {
      key: tx.dateKey,
      count: 0,
      gross: 0,
      reversed: 0,
      net: 0,
    };
    if (tx.kind === 'payment' && tx.status === 'paid') day.count += 1;
    day.gross += tx.gross;
    day.reversed += tx.reversed;
    day.net += tx.net;
    daily[tx.dateKey] = day;
  });

  s.avg = s.paymentCount > 0 ? s.net / s.paymentCount : 0;
  s.methods = Object.entries(methods)
    .map(([method, amount]) => ({ method, amount }))
    .sort((a, b) => b.amount - a.amount);
  s.daily = Object.values(daily).sort((a, b) => (a.key < b.key ? 1 : -1));

  return s;
}

const methodLabel = (method, t) => {
  if (!method || method === 'other') return t('Other');
  return t(method.charAt(0).toUpperCase() + method.slice(1).replace(/_/g, ' '));
};

const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

function exportIncomeCsv(txs, from, to, t) {
  const header = [
    t('Date'),
    t('Time'),
    t('Guest'),
    t('Room'),
    t('Payment'),
    t('Received'),
    t('Reversed'),
    t('Net'),
    t('Status'),
    t('Reason'),
    t('Notes'),
  ];

  const rows = txs.map((tx) => [
    tx.dateKey,
    fmtClock(tx.ts),
    tx.guest,
    tx.room,
    tx.method,
    tx.gross.toFixed(2),
    tx.reversed.toFixed(2),
    tx.net.toFixed(2),
    tx.status,
    tx.reason,
    tx.note,
  ]);

  const csv = [header, ...rows]
    .map((row) => row.map(csvEscape).join(','))
    .join('\n');

  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `lodge-income_${from}_to_${to}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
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

/* -------------------------------------------------------------------------- */
/*                             Shared UI styles                               */
/* -------------------------------------------------------------------------- */

const cardStyle = {
  background: '#fff',
  borderRadius: 16,
  padding: '20px 22px',
  border: `1px solid ${THEME.border}`,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  minWidth: 0,
};

const sectionTitle = {
  margin: 0,
  fontSize: 13,
  fontWeight: 700,
  color: THEME.textMain,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};

const sectionBar = {
  width: 4,
  height: 14,
  background: THEME.primary,
  borderRadius: 2,
};

const buttonBase = {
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
  transition: 'all 0.15s ease',
};

const controlStyle = {
  height: 40,
  boxSizing: 'border-box',
  padding: '0 14px',
  border: `1.5px solid ${THEME.border}`,
  borderRadius: 10,
  fontSize: 13.5,
  outline: 'none',
  background: '#fff',
  color: THEME.textMain,
  fontFamily: 'inherit',
};

/* -------------------------------------------------------------------------- */
/*                               Small pieces                                 */
/* -------------------------------------------------------------------------- */

function StatCard({ icon, label, value, color, onClick, active, tone, sub }) {
  const [hov, setHov] = useState(false);
  const interactive = Boolean(onClick);

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      onClick={onClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={(e) => {
        if (!interactive) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: '16px 18px',
        flex: '1 1 0',
        minWidth: 150,
        boxShadow: (hov && interactive) || active ? '0 10px 25px -5px rgba(0,0,0,0.08)' : '0 1px 3px rgba(0,0,0,0.04)',
        border: active ? `2px solid ${color}` : `1px solid ${THEME.border}`,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        position: 'relative',
        overflow: 'hidden',
        cursor: interactive ? 'pointer' : 'default',
        transform: hov && interactive ? 'translateY(-2px)' : 'none',
        transition: 'all 0.2s ease',
      }}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: 10,
          background: tone === 'danger' ? THEME.dangerLight : tone === 'warning' ? THEME.warningLight : THEME.bgApp,
          color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 18,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: THEME.textMain, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
          {value}
        </div>
        <div style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 500, marginTop: 2 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: THEME.textLight, marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

/** Segmented bar: occupied (teal) · available (light teal) · maintenance (slate). */
function OccupancyBar({ occupied, available, maintenance, height = 10 }) {
  const total = occupied + available + maintenance;
  const seg = (n, bg) => (n > 0 ? { width: `${(n / total) * 100}%`, background: bg } : null);
  const parts = [
    seg(occupied, THEME.primary),
    seg(available, THEME.primarySoft),
    seg(maintenance, THEME.slate),
  ].filter(Boolean);
  return (
    <div style={{ display: 'flex', height, borderRadius: height, overflow: 'hidden', background: THEME.bgApp, gap: 2 }}>
      {total > 0 && parts.map((p, i) => <div key={i} style={{ ...p, height: '100%' }} />)}
    </div>
  );
}

function FilterTabs({ value, onChange, counts, t }) {
  const tabs = [
    ['all', t('All'), counts.total],
    ['available', t('Available'), counts.available],
    ['occupied', t('Occupied'), counts.occupied],
    ['due', t('Due out'), counts.due],
    ['maintenance', t('Maintenance'), counts.maintenance],
  ];

  return (
    <div
      role="tablist"
      style={{ display: 'flex', gap: 4, marginBottom: 20, borderBottom: `1px solid ${THEME.border}`, flexWrap: 'wrap' }}
    >
      {tabs.map(([val, label, count]) => {
        const isActive = value === val;
        return (
          <button
            key={val}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(val)}
            style={{
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              borderBottom: isActive ? `3px solid ${THEME.primary}` : '3px solid transparent',
              color: isActive ? THEME.primary : THEME.textMuted,
              fontWeight: isActive ? 700 : 500,
              fontSize: 13.5,
              cursor: 'pointer',
              marginBottom: -1,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              transition: 'color 0.15s',
              fontFamily: 'inherit',
            }}
          >
            {label}
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: isActive ? THEME.primary : THEME.textMuted,
                background: isActive ? THEME.primaryLight : THEME.bgApp,
                borderRadius: 20,
                padding: '1px 7px',
                minWidth: 20,
                textAlign: 'center',
              }}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                Room card                                   */
/* -------------------------------------------------------------------------- */

function RoomAction({ label, icon, onClick, primary }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      aria-label={label}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        flex: 1,
        padding: '7px 6px',
        background: primary ? (hov ? THEME.primaryDk : THEME.primary) : hov ? THEME.bgApp : '#fff',
        border: primary ? 'none' : `1px solid ${THEME.border}`,
        borderRadius: 8,
        fontSize: 11.5,
        fontWeight: 700,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        color: primary ? '#fff' : THEME.textMain,
        transition: 'background 0.15s',
        fontFamily: 'inherit',
      }}
    >
      {icon} {label}
    </button>
  );
}

function RoomCard({ room, booking, todayKey, onOpen, onBill, onExtend, onCheckout, compact, t }) {
  const [hov, setHov] = useState(false);
  const base = STATUS[room.status] || {
    ...STATUS_OTHER,
    label: room.status ? String(room.status).replace(/_/g, ' ') : 'Unknown',
  };
  const stay = booking ? stayInfo(booking, todayKey) : null;
  const overdue = Boolean(stay && stay.isOverdue);
  const isClickable = room.status !== 'maintenance';

  const st = overdue
    ? { ...base, bg: THEME.dangerLight, border: THEME.dangerBdr, accent: THEME.danger }
    : base;

  const tooltip = [
    `${t('Room')} ${room.number}`,
    room.type_name,
    booking?.guest_name,
    stay ? `${t('Out:')} ${fmtKey(stay.outKey)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      onClick={() => isClickable && onOpen(room)}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      title={compact ? tooltip : undefined}
      onKeyDown={(e) => {
        if (!isClickable) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(room);
        }
      }}
      style={{
        background: st.bg,
        backgroundImage:
          room.status === 'maintenance'
            ? 'repeating-linear-gradient(45deg, transparent, transparent 8px, rgba(148,163,184,0.14) 8px, rgba(148,163,184,0.14) 16px)'
            : 'none',
        border: `1.5px solid ${st.border}`,
        borderRadius: compact ? 12 : 14,
        padding: compact ? '12px 12px 11px 14px' : '18px 18px 16px',
        cursor: isClickable ? 'pointer' : 'default',
        transform: hov && isClickable ? 'translateY(-2px)' : 'none',
        boxShadow: hov && isClickable ? '0 8px 20px rgba(0,0,0,0.08)' : '0 1px 2px rgba(0,0,0,0.03)',
        transition: 'all 0.15s ease',
        position: 'relative',
        overflow: 'hidden',
        minWidth: 0,
      }}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: st.accent }} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: compact ? 4 : 8, gap: 6 }}>
        <div style={{ fontSize: compact ? 17 : 20, fontWeight: 800, color: THEME.textMain, letterSpacing: '-0.01em' }}>
          {compact ? room.number : `${t('Room')} ${room.number}`}
        </div>
        <span
          style={{
            fontSize: compact ? 9 : 10,
            fontWeight: 700,
            color: st.pillColor,
            background: st.pillBg,
            border: room.status === 'available' ? `1px solid ${THEME.primarySoft}` : 'none',
            padding: compact ? '2px 7px' : '3px 9px',
            borderRadius: 20,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
          }}
        >
          {st.label}
        </span>
      </div>

      <div
        style={{
          fontSize: compact ? 11.5 : 12.5,
          color: THEME.textMuted,
          marginBottom: compact ? 0 : 4,
          fontWeight: 500,
          whiteSpace: compact ? 'nowrap' : 'normal',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {room.type_name || t('No type')} · {floorLabel(room.floor)}
      </div>

      {!compact && Number(room.rate_per_night) > 0 && (
        <div style={{ fontSize: 13, fontWeight: 700, color: st.color === THEME.textMuted ? THEME.textMuted : THEME.textMain }}>
          {formatMoney(room.rate_per_night)}
          <span style={{ fontWeight: 500, color: THEME.textMuted }}>{t('/night')}</span>
        </div>
      )}

      {booking && stay && compact && (
        <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${overdue ? THEME.dangerBdr : THEME.border}` }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: THEME.textMain, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {booking.guest_name}
          </div>
          <div style={{ fontSize: 11, marginTop: 2, fontWeight: overdue ? 800 : 500, color: overdue ? THEME.danger : stay.dueToday ? THEME.warning : THEME.textMuted }}>
            {overdue
              ? `⚠ ${t('Overdue')} ${stay.overdueDays}${t('d')}`
              : stay.dueToday
              ? t('DUE TODAY')
              : `${t('Out:')} ${fmtKey(stay.outKey)}`}
          </div>
        </div>
      )}

      {booking && stay && !compact && (
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${overdue ? THEME.dangerBdr : THEME.border}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: THEME.textMain, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
              {booking.guest_name}
            </div>
            {overdue && (
              <span
                aria-label="Overdue"
                style={{ fontSize: 10, fontWeight: 800, background: THEME.danger, color: '#fff', padding: '2px 6px', borderRadius: 6, letterSpacing: '0.03em' }}
              >
                OVERDUE
              </span>
            )}
            {!overdue && stay.dueToday && (
              <span
                style={{ fontSize: 10, fontWeight: 800, background: THEME.warningLight, color: THEME.warning, border: `1px solid ${THEME.warningBdr}`, padding: '1px 6px', borderRadius: 6, letterSpacing: '0.03em' }}
              >
                {t('DUE TODAY')}
              </span>
            )}
          </div>

          <div style={{ fontSize: 12, color: overdue ? THEME.danger : THEME.textMuted, marginTop: 4, fontWeight: overdue ? 700 : 500 }}>
            {overdue
              ? `⚠ ${t('Overdue by')} ${stay.overdueDays} ${stay.overdueDays === 1 ? t('day') : t('days')} · ${t('Out:')} ${fmtKey(stay.outKey)}`
              : `${t('Day')} ${stay.day} ${t('of')} ${stay.nights} · ${t('Out:')} ${fmtKey(stay.outKey)}`}
          </div>

          {/* Stay progress */}
          <div style={{ height: 4, borderRadius: 2, background: overdue ? THEME.dangerBdr : THEME.border, marginTop: 8, overflow: 'hidden' }}>
            <div style={{ width: `${stay.pct}%`, height: '100%', background: overdue ? THEME.danger : THEME.primary, borderRadius: 2 }} />
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
            <RoomAction
              label={t('Bill')}
              icon={<MdReceipt size={13} />}
              onClick={(e) => {
                e.stopPropagation();
                onBill(booking);
              }}
            />
            <RoomAction
              label={t('Extend')}
              icon={<MdDateRange size={13} />}
              onClick={(e) => {
                e.stopPropagation();
                onExtend(booking);
              }}
            />
            <RoomAction
              label={t('Out')}
              icon={<MdLogout size={13} />}
              primary={stay.dueToday || overdue}
              onClick={(e) => {
                e.stopPropagation();
                onCheckout(booking);
              }}
            />
          </div>
        </div>
      )}

      {room.status === 'occupied' && !booking && (
        <div style={{ marginTop: compact ? 8 : 12, paddingTop: compact ? 8 : 12, borderTop: `1px solid ${THEME.border}`, fontSize: compact ? 11 : 12, color: THEME.textMuted }}>
          {t('Guest details unavailable')}
        </div>
      )}

      {room.status === 'available' && !compact && (
        <div style={{ marginTop: 14, textAlign: 'center', fontSize: 12.5, color: THEME.primary, fontWeight: 700 }}>
          {t('Click to check in')}
        </div>
      )}

      {room.status === 'maintenance' && !compact && (
        <div style={{ marginTop: 14, textAlign: 'center', fontSize: 12.5, color: THEME.textMuted, fontWeight: 600 }}>
          {t('Not available')}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Extend modal                                  */
/* -------------------------------------------------------------------------- */

function ExtendModal({ booking, roomLabel, onDone, onClose }) {
  const { t } = useLanguage();
  const [nights, setNights] = useState('1');
  const [amountPaid, setAmountPaid] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [saving, setSaving] = useState(false);

  const rate = parseMoney(booking.rate_per_night);
  const currentNights = Number(booking.num_nights) || 0;
  const extra = Math.max(0, parseInt(nights, 10) || 0);
  const paid = parseMoney(amountPaid);
  const additional = extra * rate;
  const newTotal = (currentNights + extra) * rate;
  const balance = Math.max(0, additional - paid);
  const overpaid = additional > 0 && paid > additional + 0.004;
  const currentOut = keyOf(booking.check_out_date);
  const newOut = extra > 0 ? addKeyDays(currentOut, extra) : currentOut;

  const firstInputRef = useRef(null);

  useEffect(() => {
    firstInputRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = original;
    };
  }, [onClose, saving]);

  const save = async (e) => {
    if (e) e.preventDefault();
    if (saving) return;
    if (extra < 1) {
      toast.error(t('Add at least 1 night'));
      return;
    }
    setSaving(true);
    let extended = false;
    try {
      await axios.patch(`${API}/bookings/${booking.id}/extend`, { extra_nights: extra });
      extended = true;
      if (paid > 0) {
        await axios.post(`${API}/payments`, {
          booking_id: booking.id,
          amount: paid,
          method: payMethod,
          notes: 'Extension payment',
        });
      }
      toast.success(`${t('Stay extended by')} ${extra} ${t('night(s)')}`);
      onDone();
    } catch (err) {
      if (extended) {
        // The extension went through; only the payment failed
        toast.warning(t('Stay extended, but the payment was not recorded. Add it from the bill.'));
        onDone();
      } else {
        toast.error(err.response?.data?.error || t('Failed to extend stay'));
      }
    } finally {
      setSaving(false);
    }
  };

  const inputSt = {
    width: '100%',
    padding: '11px 14px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 10,
    fontSize: 14,
    outline: 'none',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
    color: THEME.textMain,
    background: '#fff',
  };
  const labelSt = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 6 };
  const disabled = saving || extra < 1;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,23,42,0.55)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: 18,
      }}
    >
      <form
        onSubmit={save}
        role="dialog"
        aria-modal="true"
        aria-labelledby="extend-modal-title"
        style={{
          background: '#fff',
          borderRadius: 16,
          padding: 28,
          width: '100%',
          maxWidth: 450,
          maxHeight: '92vh',
          overflowY: 'auto',
          boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <h3 id="extend-modal-title" style={{ margin: 0, color: THEME.textMain, fontSize: 17, fontWeight: 800 }}>
              {t('Extend Stay')}
            </h3>
            <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 2 }}>
              {roomLabel ? `${roomLabel} · ` : ''}{booking.guest_name}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t('Close')}
            style={{ background: THEME.bgApp, border: 'none', width: 32, height: 32, borderRadius: '50%', fontSize: 18, cursor: saving ? 'not-allowed' : 'pointer', color: THEME.textMuted, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: saving ? 0.5 : 1, flexShrink: 0 }}
          >
            <MdClose />
          </button>
        </div>

        <div style={{ background: THEME.bgRow, borderRadius: 10, padding: '12px 16px', marginBottom: 18, fontSize: 13, color: '#374151', border: `1px solid ${THEME.border}` }}>
          {t('Current checkout:')} <strong>{fmtKey(currentOut)}</strong> · {currentNights} {t('night(s)')} · {formatMoney(booking.room_charge)}
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelSt} htmlFor="extend-nights">{t('Extra Nights to Add *')}</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              id="extend-nights"
              ref={firstInputRef}
              type="number"
              min="1"
              value={nights}
              onChange={(e) => setNights(e.target.value)}
              style={inputSt}
            />
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setNights(String(n))}
                style={{
                  ...buttonBase,
                  padding: '0 14px',
                  background: extra === n ? THEME.primaryLight : '#fff',
                  color: extra === n ? THEME.primary : THEME.textMuted,
                  border: `1.5px solid ${extra === n ? THEME.primary : THEME.border}`,
                  fontWeight: 700,
                }}
              >
                +{n}
              </button>
            ))}
          </div>
        </div>

        {extra > 0 && (
          <div style={{ background: THEME.primaryLight, border: `1px solid ${THEME.primaryBdr}`, borderRadius: 10, padding: '12px 14px', marginBottom: 16, fontSize: 13, color: THEME.primary, lineHeight: 1.6 }}>
            <div>{t('New checkout:')} <strong>{fmtKey(newOut)}</strong></div>
            <div>{t('Additional charge:')} <strong>{formatMoney(additional)}</strong></div>
            <div>{t('New total:')} <strong>{formatMoney(newTotal)}</strong></div>
            {paid > 0 && (
              <div>
                {t('Paying now:')} <strong>{formatMoney(paid)}</strong>
                {balance > 0 && (
                  <>
                    {' · '}
                    {t('Balance after:')} <strong>{formatMoney(balance)}</strong>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        <div style={{ height: 1, background: THEME.border, margin: '4px 0 16px' }} />

        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textMuted, marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {t('Payment (optional)')}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: overpaid ? 8 : 18 }}>
          <div>
            <label style={labelSt} htmlFor="extend-paid">{t('Amount Paid')} ({CURRENCY})</label>
            <input
              id="extend-paid"
              type="number"
              min="0"
              step="0.01"
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              placeholder="0.00"
              style={inputSt}
            />
          </div>
          <div>
            <label style={labelSt} htmlFor="extend-method">{t('Method')}</label>
            <select id="extend-method" value={payMethod} onChange={(e) => setPayMethod(e.target.value)} style={inputSt}>
              {['Cash', 'Card', 'Mobile Money', 'Bank Transfer'].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>

        {overpaid && (
          <div style={{ marginBottom: 18, fontSize: 12, color: THEME.warning, background: THEME.warningLight, border: `1px solid ${THEME.warningBdr}`, borderRadius: 8, padding: '6px 10px' }}>
            {t('This is more than the additional charge')} ({formatMoney(additional)}).
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="submit"
            disabled={disabled}
            style={{
              ...buttonBase,
              flex: 1,
              padding: 12,
              background: disabled ? THEME.textLight : THEME.primary,
              color: '#fff',
              fontSize: 14,
              fontWeight: 700,
              cursor: disabled ? 'not-allowed' : 'pointer',
              boxShadow: disabled ? 'none' : '0 4px 12px rgba(15, 118, 110, 0.22)',
            }}
          >
            {saving ? t('Saving…') : t('Confirm Extension')}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            style={{ ...buttonBase, padding: '12px 20px', background: THEME.bgApp, border: `1px solid ${THEME.border}`, color: '#374151', opacity: saving ? 0.5 : 1 }}
          >
            {t('Cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                Income panel                                */
/* -------------------------------------------------------------------------- */

const PAGE_SIZE = 25;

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

const smallTitle = {
  fontSize: 12,
  fontWeight: 800,
  color: THEME.textMuted,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
};

function IncomeStat({ icon, label, value, color, bg }) {
  return (
    <div
      style={{
        background: bg || '#fff',
        borderRadius: 14,
        padding: '16px 20px',
        border: `1px solid ${THEME.border}`,
        minWidth: 0,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
      }}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />
      <div
        style={{
          width: 44,
          height: 44,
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
          aria-live="polite"
          style={{
            fontSize: 24,
            fontWeight: 800,
            color: THEME.textMain,
            lineHeight: 1.1,
            fontVariantNumeric: 'tabular-nums',
            overflowWrap: 'anywhere',
          }}
        >
          {value}
        </div>
        <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 4, fontWeight: 500 }}>
          {label}
        </div>
      </div>
    </div>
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
        <div style={{ fontSize: bold ? 15 : 13.5, fontWeight: bold ? 800 : 600, color: THEME.textMain }}>
          {label}
        </div>
        {sub && <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 2 }}>{sub}</div>}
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

function TxBadge({ status, kind, t }) {
  const reversed = status === 'reversed';
  const s = reversed
    ? { bg: THEME.dangerLight, color: '#B91C1C', bdr: THEME.dangerBdr, label: kind === 'refund' ? 'Refund' : 'Reversed' }
    : { bg: THEME.successLight, color: '#047857', bdr: THEME.successBdr, label: 'Received' };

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

function IncomePanel({ isMobile, t, refreshKey, onOpenBill }) {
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
      const data = await fetchIncomeRange(range.from, range.to, controller.signal);
      if (!mountedRef.current) return;
      setTxs(data);
      setError('');
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      // eslint-disable-next-line no-console
      console.error('Failed to load lodge income:', err);
      if (mountedRef.current) {
        setError(
          err.response?.data?.error ||
            t('Unable to load income. Please check the payments endpoint and try again.')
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

  // Background refresh (60s timer) without flashing the spinner
  useEffect(() => {
    if (refreshKey) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  const summary = useMemo(() => summarizeIncome(txs), [txs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return txs.filter((tx) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'received' && tx.status === 'paid') ||
        (filter === 'reversed' && tx.status === 'reversed');

      const matchesSearch =
        !q ||
        tx.guest.toLowerCase().includes(q) ||
        tx.room.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q) ||
        tx.method.includes(q);

      return matchesFilter && matchesSearch;
    });
  }, [txs, filter, search]);

  const rangeLabel =
    range.from === range.to
      ? fmtKeyFull(range.from)
      : `${fmtKeyFull(range.from)} → ${fmtKeyFull(range.to)}`;

  const rowGrid = isMobile ? '1fr' : '110px 1.4fr 1.3fr 110px 130px 130px';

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
          <h3 style={{ margin: 0, fontSize: isMobile ? 18 : 21, fontWeight: 800, letterSpacing: '-0.01em', color: THEME.textMain }}>
            {t('Lodge Income')}
          </h3>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 4, fontWeight: 500 }}>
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
            onClick={() => exportIncomeCsv(txs, range.from, range.to, t)}
            disabled={txs.length === 0}
            style={{
              ...buttonBase,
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
              ...buttonBase,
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
          style={{ ...cardStyle, padding: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, color: THEME.textMuted }}
          role="status"
        >
          <div
            style={{
              width: 22,
              height: 22,
              border: `3px solid ${THEME.border}`,
              borderTopColor: THEME.primary,
              borderRadius: '50%',
              animation: 'spin 0.7s linear infinite',
            }}
          />
          <span style={{ fontWeight: 500, fontSize: 14 }}>{t('Loading income…')}</span>
        </div>
      ) : (
        !rangeInvalid && (
          <>
            {/* KPI tiles */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: isMobile ? 10 : 14,
                marginBottom: 24,
              }}
            >
              <IncomeStat
                icon={<MdTrendingUp />}
                label={t('Net Income (money made)')}
                value={formatMoney(summary.net)}
                color={THEME.success}
                bg={THEME.successLight}
              />
              <IncomeStat
                icon={<MdOutlinePayments />}
                label={t('Payments Received')}
                value={formatMoney(summary.gross)}
                color={THEME.primary}
                bg={THEME.primaryLight}
              />
              <IncomeStat
                icon={<MdUndo />}
                label={`${t('Refunds & Reversals')} (${summary.reversalCount})`}
                value={formatMoney(summary.reversed)}
                color={THEME.danger}
                bg={THEME.dangerLight}
              />
              <IncomeStat
                icon={<MdReceipt />}
                label={`${t('Payments')} · ${t('Avg')} ${formatMoney(summary.avg)}`}
                value={summary.paymentCount}
                color={THEME.blue}
                bg={THEME.blueLight}
              />
            </div>

            {/* Statement + methods */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(320px, 1fr))',
                gap: isMobile ? 12 : 16,
                marginBottom: 24,
              }}
            >
              <div style={cardStyle}>
                <div style={{ ...smallTitle, marginBottom: 6 }}>{t('Income Statement')}</div>

                <StatementRow
                  label={t('Payments received')}
                  sub={`${summary.paymentCount} ${t('payments')}`}
                  value={formatMoney(summary.gross)}
                />
                <StatementRow
                  label={t('Less: refunds & reversals')}
                  sub={`${summary.reversalCount} ${t('entries')}`}
                  value={`− ${formatMoney(summary.reversed)}`}
                  color={summary.reversed > 0 ? THEME.danger : THEME.textMuted}
                />

                <div style={{ borderTop: `2px solid ${THEME.textMain}`, marginTop: 4, paddingTop: 4 }}>
                  <StatementRow
                    bold
                    label={t('Net income')}
                    value={formatMoney(summary.net)}
                    color={THEME.success}
                  />
                </div>
              </div>

              <div style={cardStyle}>
                <div style={{ ...smallTitle, marginBottom: 10 }}>{t('Net by payment method')}</div>

                {summary.methods.length === 0 ? (
                  <div style={{ color: THEME.textMuted, fontSize: 13.5, padding: '18px 0' }}>
                    {t('No payments in this period')}
                  </div>
                ) : (
                  summary.methods.map((m) => {
                    const top = Math.max(...summary.methods.map((x) => Math.abs(x.amount)), 1);
                    return (
                      <div key={m.method} style={{ marginBottom: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13.5, marginBottom: 5 }}>
                          <span style={{ fontWeight: 700 }}>{methodLabel(m.method, t)}</span>
                          <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                            {formatMoney(m.amount)}
                          </span>
                        </div>
                        <div style={{ height: 6, background: THEME.bgApp, borderRadius: 4, overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${Math.max(4, (Math.abs(m.amount) / top) * 100)}%`,
                              height: '100%',
                              background: m.amount < 0 ? THEME.danger : THEME.primary,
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
            <div style={{ ...cardStyle, marginBottom: 24, padding: isMobile ? 14 : '22px 24px' }}>
              <div style={{ ...smallTitle, marginBottom: 12 }}>{t('Daily Breakdown')}</div>

              {summary.daily.length === 0 ? (
                <div style={{ color: THEME.textMuted, fontSize: 13.5, padding: '10px 0' }}>
                  {t('No payments in this period')}
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, minWidth: 520 }}>
                    <thead>
                      <tr style={{ textAlign: 'right', color: THEME.textMuted, fontSize: 11.5 }}>
                        <th style={{ textAlign: 'left', padding: '8px 6px', fontWeight: 700 }}>{t('Date')}</th>
                        <th style={{ padding: '8px 6px', fontWeight: 700 }}>{t('Payments')}</th>
                        <th style={{ padding: '8px 6px', fontWeight: 700 }}>{t('Received')}</th>
                        <th style={{ padding: '8px 6px', fontWeight: 700 }}>{t('Reversed')}</th>
                        <th style={{ padding: '8px 6px', fontWeight: 700 }}>{t('Net')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.daily.map((day) => (
                        <tr key={day.key} style={{ borderTop: `1px solid ${THEME.border}`, textAlign: 'right' }}>
                          <td style={{ textAlign: 'left', padding: '10px 6px', fontWeight: 600 }}>
                            {fmtKeyFull(day.key)}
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
                          <td style={{ padding: '10px 6px', fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: '#047857' }}>
                            {formatMoney(day.net)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    {summary.daily.length > 1 && (
                      <tfoot>
                        <tr style={{ borderTop: `2px solid ${THEME.textMain}`, textAlign: 'right', fontWeight: 800 }}>
                          <td style={{ textAlign: 'left', padding: '10px 6px' }}>{t('Total')}</td>
                          <td style={{ padding: '10px 6px', fontVariantNumeric: 'tabular-nums' }}>
                            {summary.paymentCount}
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
                            {summary.reversed > 0 ? `− ${formatMoney(summary.reversed)}` : formatMoney(0)}
                          </td>
                          <td style={{ padding: '10px 6px', fontVariantNumeric: 'tabular-nums', color: '#047857' }}>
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
                  <div style={smallTitle}>{t('Transactions')}</div>
                  <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 3 }}>
                    {filtered.length} {t('shown')} · {txs.length} {t('in period')}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'received', label: 'Received' },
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
                          ...buttonBase,
                          padding: '7px 14px',
                          background: active ? (f.id === 'reversed' ? THEME.danger : THEME.primary) : '#fff',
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
                      placeholder={t('Search guest, room, method…')}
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
                <div style={{ textAlign: 'center', padding: '40px 10px', color: THEME.textMuted, fontSize: 14 }}>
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
                      <div>{t('Guest')}</div>
                      <div>{t('Details')}</div>
                      <div>{t('Method')}</div>
                      <div style={{ textAlign: 'right' }}>{t('Amount')}</div>
                      <div style={{ textAlign: 'right' }}>{t('Status')}</div>
                    </div>
                  )}

                  {filtered.slice(0, visibleCount).map((tx) => {
                    const isReversed = tx.status === 'reversed';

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
                          <div style={{ fontSize: 11 }}>{fmtShortDate(tx.ts)}</div>
                        </div>

                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 800, fontSize: 14, overflowWrap: 'anywhere' }}>
                            {tx.guest || '—'}
                          </div>
                          <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>
                            {tx.room || t('Lodge')}
                            {tx.cashier ? ` · ${tx.cashier}` : ''}
                          </div>
                        </div>

                        <div style={{ minWidth: 0, fontSize: 13 }}>
                          <div style={{ color: THEME.textMain, overflowWrap: 'anywhere' }}>
                            {tx.note || (tx.kind === 'refund' ? t('Refund') : t('Payment'))}
                          </div>
                          {isReversed && tx.reason && (
                            <div style={{ marginTop: 4, fontSize: 12, color: THEME.danger, fontStyle: 'italic' }}>
                              {t('Reason')}: {tx.reason}
                            </div>
                          )}
                          {tx.bookingId && (
                            <button
                              type="button"
                              onClick={() => onOpenBill(tx.bookingId)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: THEME.primary,
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: 0,
                                marginTop: 4,
                                fontFamily: 'inherit',
                              }}
                            >
                              {t('View bill')} →
                            </button>
                          )}
                        </div>

                        <div style={{ fontSize: 12.5, color: THEME.textMuted, fontWeight: 600 }}>
                          {tx.method ? methodLabel(tx.method, t) : '—'}
                        </div>

                        <div style={{ textAlign: isMobile ? 'left' : 'right' }}>
                          {tx.kind === 'refund' ? (
                            <div style={{ fontWeight: 800, color: THEME.danger, fontVariantNumeric: 'tabular-nums' }}>
                              − {formatMoney(tx.reversed)}
                            </div>
                          ) : isReversed ? (
                            <>
                              <div style={{ fontWeight: 800, color: THEME.danger, fontVariantNumeric: 'tabular-nums' }}>
                                − {formatMoney(tx.reversed)}
                              </div>
                              <div style={{ fontSize: 11.5, color: THEME.textMuted, textDecoration: 'line-through' }}>
                                {formatMoney(tx.gross)}
                              </div>
                            </>
                          ) : (
                            <div style={{ fontWeight: 800, color: '#047857', fontVariantNumeric: 'tabular-nums' }}>
                              {formatMoney(tx.net)}
                            </div>
                          )}
                        </div>

                        <div style={{ textAlign: isMobile ? 'left' : 'right' }}>
                          <TxBadge status={tx.status} kind={tx.kind} t={t} />
                        </div>
                      </div>
                    );
                  })}

                  {filtered.length > visibleCount && (
                    <div style={{ textAlign: 'center', marginTop: 16 }}>
                      <button
                        type="button"
                        onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                        style={{ ...buttonBase, background: '#fff', border: `1px solid ${THEME.border}`, color: THEME.textMain }}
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

export default function FrontDesk() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isMobile = useMediaQuery('(max-width: 640px)');

  const role = String(user?.role || '').toLowerCase();
  const canViewIncome = !INCOME_ROLES || INCOME_ROLES.includes(role);

  const [tab, setTab] = useState('rooms');

  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [floorFilter, setFloorFilter] = useState('');
  const [groupByFloor, setGroupByFloor] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bookingsFailed, setBookingsFailed] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [extendModal, setExtendModal] = useState(null);
  const [showAllDepartures, setShowAllDepartures] = useState(false);

  const [incomeTick, setIncomeTick] = useState(0);
  const [todaySummary, setTodaySummary] = useState(null);

  const abortRef = useRef(null);
  const todayAbortRef = useRef(null);
  const mountedRef = useRef(true);
  const gridScrollRef = useRef(null);
  const tRef = useRef(t);
  tRef.current = t;

  const todayKey = toLocalISODate(new Date());

  const load = useCallback(async ({ silent = false, quiet = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const isCancel = (reason) => reason?.name === 'CanceledError' || reason?.code === 'ERR_CANCELED';

    try {
      const [rRes, bRes] = await Promise.allSettled([
        axios.get(`${API}/rooms`, { signal: controller.signal }),
        axios.get(`${API}/bookings?status=checked_in`, { signal: controller.signal }),
      ]);

      if (!mountedRef.current || controller.signal.aborted) return;

      if (rRes.status === 'fulfilled') {
        setRooms(Array.isArray(rRes.value.data) ? rRes.value.data : []);
      } else if (!isCancel(rRes.reason) && !quiet) {
        toast.error(tRef.current('Failed to load rooms'));
      }

      if (bRes.status === 'fulfilled') {
        setBookings(Array.isArray(bRes.value.data) ? bRes.value.data : []);
        setBookingsFailed(false);
      } else if (!isCancel(bRes.reason)) {
        setBookingsFailed(true);
        if (!quiet) toast.error(tRef.current('Failed to load bookings'));
      }

      if (rRes.status === 'fulfilled' || bRes.status === 'fulfilled') setUpdatedAt(new Date());
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  const loadToday = useCallback(async () => {
    todayAbortRef.current?.abort();
    const controller = new AbortController();
    todayAbortRef.current = controller;

    try {
      const day = todayStr();
      const data = await fetchIncomeRange(day, day, controller.signal);
      if (mountedRef.current) setTodaySummary(summarizeIncome(data));
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      if (mountedRef.current) setTodaySummary(null);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    load();

    // Keep the board fresh without anyone pressing Refresh
    const timer = setInterval(() => {
      if (!document.hidden) {
        load({ silent: true, quiet: true });
        setIncomeTick((x) => x + 1);
      }
    }, REFRESH_MS);
    const onVisible = () => {
      if (!document.hidden) {
        load({ silent: true, quiet: true });
        setIncomeTick((x) => x + 1);
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      mountedRef.current = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      abortRef.current?.abort();
      todayAbortRef.current?.abort();
    };
  }, [load]);

  // Today's money for the stat card (only for people allowed to see income)
  useEffect(() => {
    if (canViewIncome) loadToday();
  }, [canViewIncome, loadToday, incomeTick]);

  // If the user loses access (role change), fall back to the rooms tab
  useEffect(() => {
    if (!canViewIncome && tab !== 'rooms') setTab('rooms');
  }, [canViewIncome, tab]);

  /* --------------------------- Derived state ----------------------------- */

  const roomBookingMap = useMemo(() => {
    const map = {};
    for (const b of bookings) {
      if (map[b.room_id] && process.env.NODE_ENV !== 'production') {
        // eslint-disable-next-line no-console
        console.warn(`[FrontDesk] Multiple active bookings for room ${b.room_id}; using latest`);
      }
      map[b.room_id] = b;
    }
    return map;
  }, [bookings]);

  const roomById = useMemo(() => {
    const map = {};
    rooms.forEach((r) => { map[r.id] = r; });
    return map;
  }, [rooms]);

  const counts = useMemo(() => {
    let available = 0;
    let occupied = 0;
    let maintenance = 0;
    let due = 0;
    let overdue = 0;
    let dueToday = 0;
    for (const r of rooms) {
      if (r.status === 'available') available += 1;
      else if (r.status === 'occupied') occupied += 1;
      else if (r.status === 'maintenance') maintenance += 1;
      const b = roomBookingMap[r.id];
      if (b) {
        const s = stayInfo(b, todayKey);
        if (s.isOverdue) { overdue += 1; due += 1; }
        else if (s.dueToday) { dueToday += 1; due += 1; }
      }
    }
    return { total: rooms.length, available, occupied, maintenance, due, overdue, dueToday };
  }, [rooms, roomBookingMap, todayKey]);

  const sellable = counts.total - counts.maintenance;
  const occupancyPct = sellable > 0 ? (counts.occupied / sellable) * 100 : 0;

  const roomTypes = useMemo(
    () => Array.from(new Set(rooms.map((r) => r.type_name).filter(Boolean))).sort(natural),
    [rooms]
  );
  const floors = useMemo(() => {
    const set = new Set(rooms.map((r) => (r.floor === null || r.floor === undefined ? '' : String(r.floor))));
    return Array.from(set).sort(natural);
  }, [rooms]);

  const floorStats = useMemo(() => {
    const map = {};
    rooms.forEach((r) => {
      const k = r.floor === null || r.floor === undefined ? '' : String(r.floor);
      if (!map[k]) map[k] = { key: k, available: 0, occupied: 0, maintenance: 0 };
      if (map[k][r.status] !== undefined) map[k][r.status] += 1;
    });
    return Object.values(map).sort((a, b) => natural(a.key, b.key));
  }, [rooms]);

  // Guests who should leave today or already should have
  const departures = useMemo(() => {
    return bookings
      .map((b) => ({ booking: b, stay: stayInfo(b, todayKey), room: roomById[b.room_id] }))
      .filter((d) => d.stay.isOverdue || d.stay.dueToday)
      .sort((a, b) => b.stay.overdueDays - a.stay.overdueDays || natural(a.room?.number, b.room?.number));
  }, [bookings, todayKey, roomById]);

  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    return rooms
      .filter((r) => {
        if (filter === 'due') {
          const b = roomBookingMap[r.id];
          if (!b) return false;
          const s = stayInfo(b, todayKey);
          if (!s.isOverdue && !s.dueToday) return false;
        } else if (filter !== 'all' && r.status !== filter) {
          return false;
        }
        if (typeFilter && r.type_name !== typeFilter) return false;
        if (floorFilter !== '' && String(r.floor ?? '') !== floorFilter) return false;
        if (q) {
          const b = roomBookingMap[r.id];
          const hay = [r.number, r.type_name, b?.guest_name].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => natural(a.floor, b.floor) || natural(a.number, b.number));
  }, [rooms, filter, typeFilter, floorFilter, q, roomBookingMap, todayKey]);

  const grouped = useMemo(() => {
    const map = new Map();
    filtered.forEach((r) => {
      const k = r.floor === null || r.floor === undefined ? '' : String(r.floor);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    });
    return Array.from(map.entries());
  }, [filtered]);

  /* ----------------------------- Actions -------------------------------- */

  const handleRoomClick = useCallback(
    (room) => {
      const booking = roomBookingMap[room.id];
      if (room.status === 'occupied' && booking) {
        navigate(`/lodge/bill/${booking.id}`);
      } else if (room.status === 'available') {
        navigate(`/lodge/check-in?roomId=${room.id}`);
      }
    },
    [roomBookingMap, navigate]
  );

  const openBill = useCallback((booking) => navigate(`/lodge/bill/${booking.id}`), [navigate]);
  const openBillById = useCallback((bookingId) => navigate(`/lodge/bill/${bookingId}`), [navigate]);
  const openExtend = useCallback((booking) => setExtendModal(booking), []);
  const openCheckout = useCallback((booking) => navigate(`/lodge/check-out/${booking.id}`), [navigate]);

  const refreshAll = () => {
    load({ silent: true });
    setIncomeTick((x) => x + 1);
  };

  const scrollGrid = (dir) => {
    const el = gridScrollRef.current;
    if (!el) return;
    el.scrollBy({
      top: dir * Math.max(240, el.clientHeight * 0.8),
      behavior: 'smooth',
    });
  };

  const isFilteredEmpty = !loading && filtered.length === 0 && rooms.length > 0;
  const isCompletelyEmpty = !loading && rooms.length === 0;
  const hasActiveFilters = filter !== 'all' || Boolean(q) || Boolean(typeFilter) || floorFilter !== '';
  const clearFilters = () => {
    setFilter('all');
    setSearch('');
    setTypeFilter('');
    setFloorFilter('');
  };

  const compactCards = rooms.length > COMPACT_ABOVE;
  const showGroups = groupByFloor && grouped.length > 1;
  const visibleDepartures = showAllDepartures ? departures : departures.slice(0, 5);

  const renderCard = (room) => (
    <RoomCard
      key={room.id}
      room={room}
      booking={roomBookingMap[room.id]}
      todayKey={todayKey}
      onOpen={handleRoomClick}
      onBill={openBill}
      onExtend={openExtend}
      onCheckout={openCheckout}
      compact={compactCards}
      t={t}
    />
  );

  // Cards fill the full width in rows and columns whatever the screen size
  const gridStyle = {
    display: 'grid',
    gridTemplateColumns: compactCards
      ? 'repeat(auto-fill, minmax(150px, 1fr))'
      : 'repeat(auto-fill, minmax(250px, 1fr))',
    gap: compactCards ? 10 : 16,
  };

  const mainTab = (key, label) => {
    const active = tab === key;
    return (
      <button
        key={key}
        type="button"
        onClick={() => setTab(key)}
        aria-pressed={active}
        style={{
          ...buttonBase,
          padding: '10px 22px',
          background: active ? '#fff' : 'transparent',
          color: active ? THEME.textMain : THEME.textMuted,
          fontWeight: 700,
          fontSize: 14,
          boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
        }}
      >
        {label}
      </button>
    );
  };

  /* ------------------------------ Render -------------------------------- */

  return (
    <div style={{ padding: isMobile ? '18px 14px' : '28px 32px', background: THEME.bgApp, minHeight: '100vh', fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      <div style={{ maxWidth: 1600, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain, letterSpacing: '-0.02em' }}>
              {t('Front Desk')}
            </h2>
            <div style={{ fontSize: 13.5, color: THEME.textMuted, marginTop: 4, fontWeight: 500 }} aria-live="polite">
              {counts.available} {t('available')} · {counts.occupied} {t('occupied')} · {counts.maintenance} {t('maintenance')}
              {updatedAt && (
                <span style={{ color: THEME.textLight }}>
                  {' '}· {t('Updated')} {updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={refreshAll}
              disabled={loading || refreshing}
              style={{ ...buttonBase, background: '#fff', border: `1.5px solid ${THEME.border}`, color: THEME.textMain, opacity: loading || refreshing ? 0.6 : 1 }}
            >
              <MdRefresh size={18} />
              {refreshing ? t('Refreshing…') : t('Refresh')}
            </button>
            <button
              onClick={() => navigate('/lodge/check-in')}
              style={{ ...buttonBase, background: THEME.primary, color: '#fff', fontWeight: 700, boxShadow: '0 4px 12px rgba(15,118,110,0.22)' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)';
                e.currentTarget.style.boxShadow = '0 6px 16px rgba(15,118,110,0.3)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'none';
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(15,118,110,0.22)';
              }}
            >
              <MdAdd size={18} /> {t('Check In Guest')}
            </button>
          </div>
        </div>

        {/* Main tabs (only when this user may see income) */}
        {canViewIncome && (
          <div
            style={{
              display: 'inline-flex',
              background: '#E8EEF3',
              padding: 4,
              borderRadius: 12,
              border: `1px solid ${THEME.border}`,
              gap: 4,
              marginBottom: 22,
            }}
          >
            {mainTab('rooms', t('Rooms'))}
            {mainTab('income', t('Income & Transactions'))}
          </div>
        )}

        {/* ------------------------------ INCOME TAB ------------------------------ */}
        {tab === 'income' && canViewIncome && (
          <IncomePanel
            isMobile={isMobile}
            t={t}
            refreshKey={incomeTick}
            onOpenBill={openBillById}
          />
        )}

        {/* ------------------------------ ROOMS TAB ------------------------------- */}
        {tab === 'rooms' && (
          <>
            {/* Summary cards */}
            <div style={{ display: 'flex', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
              <StatCard
                icon={<MdHotel />}
                label={t('Total Rooms')}
                value={counts.total}
                color={THEME.textMain}
                active={filter === 'all'}
                onClick={() => setFilter('all')}
              />
              <StatCard
                icon={<MdCheckCircle />}
                label={t('Available')}
                value={counts.available}
                color={THEME.primary}
                active={filter === 'available'}
                onClick={() => setFilter((f) => (f === 'available' ? 'all' : 'available'))}
              />
              <StatCard
                icon={<MdPeople />}
                label={t('Occupied')}
                value={counts.occupied}
                color="#475569"
                active={filter === 'occupied'}
                onClick={() => setFilter((f) => (f === 'occupied' ? 'all' : 'occupied'))}
              />
              <StatCard
                icon={<MdSchedule />}
                label={t('Due out today')}
                value={counts.dueToday}
                color={THEME.warning}
                tone="warning"
                active={filter === 'due'}
                onClick={() => setFilter((f) => (f === 'due' ? 'all' : 'due'))}
              />
              {counts.overdue > 0 && (
                <StatCard
                  icon={<MdWarning />}
                  label={t('Overdue')}
                  value={counts.overdue}
                  color={THEME.danger}
                  tone="danger"
                  active={filter === 'due'}
                  onClick={() => setFilter((f) => (f === 'due' ? 'all' : 'due'))}
                />
              )}
              <StatCard
                icon={<MdWarning />}
                label={t('Maintenance')}
                value={counts.maintenance}
                color={THEME.textLight}
                active={filter === 'maintenance'}
                onClick={() => setFilter((f) => (f === 'maintenance' ? 'all' : 'maintenance'))}
              />
              {canViewIncome && (
                <StatCard
                  icon={<MdTrendingUp />}
                  label={t("Today's Net Income")}
                  value={todaySummary ? formatMoney(todaySummary.net) : '—'}
                  sub={
                    todaySummary && todaySummary.reversed > 0
                      ? `− ${formatMoney(todaySummary.reversed)} ${t('reversed')}`
                      : t('Tap for details')
                  }
                  color={THEME.success}
                  onClick={() => setTab('income')}
                />
              )}
            </div>

            {/* Occupancy + departures */}
            {rooms.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: departures.length > 0 ? 'repeat(auto-fit, minmax(340px, 1fr))' : '1fr', gap: 16, marginBottom: 24 }}>
                <div style={cardStyle}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                    <h3 style={sectionTitle}>
                      <span style={sectionBar} />
                      {t('Occupancy')}
                    </h3>
                    <div>
                      <span style={{ fontSize: 26, fontWeight: 800, color: THEME.textMain, fontVariantNumeric: 'tabular-nums' }}>
                        {occupancyPct.toFixed(0)}%
                      </span>
                      <span style={{ fontSize: 12.5, color: THEME.textMuted, marginLeft: 8 }}>
                        {counts.occupied} {t('of')} {sellable} {t('rooms in service')}
                      </span>
                    </div>
                  </div>

                  <OccupancyBar occupied={counts.occupied} available={counts.available} maintenance={counts.maintenance} height={12} />

                  <div style={{ display: 'flex', gap: 16, marginTop: 10, flexWrap: 'wrap', fontSize: 12, color: THEME.textMuted }}>
                    {[
                      [THEME.primary, t('Occupied'), counts.occupied],
                      [THEME.primarySoft, t('Available'), counts.available],
                      [THEME.slate, t('Maintenance'), counts.maintenance],
                    ].map(([c, l, n]) => (
                      <span key={l} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 9, height: 9, borderRadius: '50%', background: c }} />
                        {l} <strong style={{ color: THEME.textMain }}>{n}</strong>
                      </span>
                    ))}
                  </div>

                  {floorStats.length > 1 && (
                    <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${THEME.border}`, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px 18px' }}>
                      {floorStats.map((f) => {
                        const sell = f.available + f.occupied;
                        return (
                          <div key={f.key}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                              <span style={{ fontWeight: 600, color: THEME.textMain }}>{floorLabel(f.key === '' ? null : f.key)}</span>
                              <span style={{ color: THEME.textMuted }}>
                                {f.occupied}/{sell} {sell > 0 ? `· ${Math.round((f.occupied / sell) * 100)}%` : ''}
                              </span>
                            </div>
                            <OccupancyBar occupied={f.occupied} available={f.available} maintenance={f.maintenance} height={7} />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {departures.length > 0 && (
                  <div style={cardStyle}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                      <h3 style={sectionTitle}>
                        <span style={{ ...sectionBar, background: counts.overdue > 0 ? THEME.danger : THEME.warning }} />
                        {t('Departures')}
                      </h3>
                      <span style={{ fontSize: 12, color: THEME.textMuted }}>
                        {counts.dueToday} {t('today')}{counts.overdue > 0 ? ` · ${counts.overdue} ${t('overdue')}` : ''}
                      </span>
                    </div>

                    {visibleDepartures.map(({ booking, stay, room }, i) => (
                      <div
                        key={booking.id}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: i < visibleDepartures.length - 1 ? `1px solid ${THEME.border}` : 'none' }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 700, color: THEME.textMain, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {t('Room')} {room?.number ?? booking.room_number ?? '—'} · {booking.guest_name}
                          </div>
                          <div style={{ fontSize: 12, fontWeight: stay.isOverdue ? 700 : 500, color: stay.isOverdue ? THEME.danger : THEME.warning }}>
                            {stay.isOverdue
                              ? `${t('Overdue by')} ${stay.overdueDays} ${stay.overdueDays === 1 ? t('day') : t('days')}`
                              : t('Due out today')}
                          </div>
                        </div>
                        <button
                          onClick={() => openBill(booking)}
                          style={{ ...buttonBase, padding: '6px 10px', fontSize: 12, background: '#fff', border: `1px solid ${THEME.border}`, color: THEME.textMain }}
                        >
                          <MdReceipt size={13} /> {t('Bill')}
                        </button>
                        <button
                          onClick={() => openCheckout(booking)}
                          style={{ ...buttonBase, padding: '6px 10px', fontSize: 12, background: THEME.primary, color: '#fff', fontWeight: 700 }}
                        >
                          <MdLogout size={13} /> {t('Check out')}
                        </button>
                      </div>
                    ))}

                    {departures.length > 5 && (
                      <button
                        onClick={() => setShowAllDepartures((v) => !v)}
                        style={{ ...buttonBase, marginTop: 10, width: '100%', background: THEME.bgApp, color: THEME.textMain, border: `1px solid ${THEME.border}`, padding: '8px 12px', fontSize: 12.5 }}
                      >
                        {showAllDepartures ? t('Show fewer') : `${t('Show all')} (${departures.length})`}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Search + filters */}
            <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${THEME.border}`, padding: '12px 14px', marginBottom: 16, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
                <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: THEME.textLight, fontSize: 18 }} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('Search room, guest or type…')}
                  style={{ ...controlStyle, width: '100%', paddingLeft: 38 }}
                />
              </div>
              {roomTypes.length > 1 && (
                <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ ...controlStyle, minWidth: 150, cursor: 'pointer' }} aria-label={t('Room type')}>
                  <option value="">{t('All types')}</option>
                  {roomTypes.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              )}
              {floors.length > 1 && (
                <select value={floorFilter} onChange={(e) => setFloorFilter(e.target.value)} style={{ ...controlStyle, minWidth: 140, cursor: 'pointer' }} aria-label={t('Floor')}>
                  <option value="">{t('All floors')}</option>
                  {floors.map((f) => <option key={f === '' ? 'none' : f} value={f}>{floorLabel(f === '' ? null : f)}</option>)}
                </select>
              )}
              {floors.length > 1 && (
                <button
                  onClick={() => setGroupByFloor((v) => !v)}
                  style={{
                    ...buttonBase,
                    height: 40,
                    background: groupByFloor ? THEME.primaryLight : '#fff',
                    color: groupByFloor ? THEME.primary : THEME.textMuted,
                    border: `1.5px solid ${groupByFloor ? THEME.primary : THEME.border}`,
                    fontWeight: 700,
                  }}
                >
                  {t('Group by floor')}
                </button>
              )}
              {hasActiveFilters && (
                <button onClick={clearFilters} style={{ ...buttonBase, height: 40, background: THEME.bgApp, color: THEME.textMain }}>
                  {t('Clear filters')}
                </button>
              )}
            </div>

            {/* Filter tabs */}
            <FilterTabs value={filter} onChange={setFilter} counts={counts} t={t} />

            {bookingsFailed && !loading && (
              <div style={{ marginBottom: 16, padding: '10px 14px', background: THEME.warningLight, color: '#92400E', border: `1px solid ${THEME.warningBdr}`, borderRadius: 10, fontSize: 13, fontWeight: 500, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <span>{t("Guest details couldn't be loaded, so occupied rooms may not show who is staying.")}</span>
                <button
                  onClick={() => load({ silent: true })}
                  style={{ ...buttonBase, padding: '4px 12px', fontSize: 12, background: '#fff', border: `1px solid ${THEME.warningBdr}`, color: '#92400E', fontWeight: 700 }}
                >
                  {t('Retry')}
                </button>
              </div>
            )}

            {/* Loading */}
            {loading && (
              <div style={{ ...cardStyle, padding: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, color: THEME.textMuted }} role="status" aria-live="polite">
                <div style={{ width: 20, height: 20, border: `3px solid ${THEME.border}`, borderTopColor: THEME.primary, borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
                <span style={{ fontWeight: 500, fontSize: 14 }}>{t('Loading rooms…')}</span>
              </div>
            )}

            {/* Completely empty */}
            {isCompletelyEmpty && (
              <div style={{ padding: 60, textAlign: 'center', color: THEME.textMuted, background: '#fff', borderRadius: 16, border: `1px dashed ${THEME.border}` }}>
                <div style={{ width: 88, height: 88, borderRadius: '50%', background: THEME.bgApp, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                  <MdHotel style={{ fontSize: 44, color: THEME.textLight }} />
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, color: THEME.textMain, marginBottom: 6 }}>{t('No rooms set up yet')}</div>
                <div style={{ fontSize: 13.5, marginBottom: 20 }}>{t('Get started by adding your first room type.')}</div>
                <button onClick={() => navigate('/setup/room-types')} style={{ ...buttonBase, background: THEME.primary, color: '#fff', fontWeight: 700 }}>
                  {t('Set Up Rooms')}
                </button>
              </div>
            )}

            {/* Filtered empty */}
            {isFilteredEmpty && (
              <div style={{ padding: 50, textAlign: 'center', color: THEME.textMuted, background: '#fff', borderRadius: 16, border: `1px dashed ${THEME.border}` }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: THEME.textMain }}>{t('No rooms match this filter')}</div>
                <div style={{ fontSize: 13, marginTop: 6 }}>{t('Try a different filter to see rooms.')}</div>
                <button onClick={clearFilters} style={{ ...buttonBase, background: THEME.bgApp, color: THEME.textMain, marginTop: 16, border: `1px solid ${THEME.border}` }}>
                  {t('Clear filters')}
                </button>
              </div>
            )}

            {/* Room grid: fits the screen width, scrolls vertically with up/down buttons */}
            {!loading && filtered.length > 0 && (
              <div style={{ position: 'relative' }}>
                <div
                  ref={gridScrollRef}
                  style={{
                    background: 'linear-gradient(180deg, #ffffff 0%, #F8FAFC 100%)',
                    border: `1.5px solid ${THEME.border}`,
                    borderRadius: 16,
                    padding: compactCards ? 14 : 20,
                    boxSizing: 'border-box',
                    maxHeight: 'calc(100vh - 140px)',
                    minHeight: 320,
                    overflowY: 'auto',
                    overflowX: 'hidden',
                    scrollBehavior: 'smooth',
                  }}
                >
                  {showGroups ? (
                    grouped.map(([floorKey, list]) => {
                      const occ = list.filter((r) => r.status === 'occupied').length;
                      const avail = list.filter((r) => r.status === 'available').length;
                      return (
                        <div key={floorKey === '' ? 'none' : floorKey} style={{ marginBottom: 24 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                            <h3 style={sectionTitle}>
                              <span style={sectionBar} />
                              {floorLabel(floorKey === '' ? null : floorKey)}
                            </h3>
                            <span style={{ fontSize: 12, color: THEME.textMuted }}>
                              {list.length} {list.length === 1 ? t('room') : t('rooms')} · {occ} {t('occupied')} · {avail} {t('available')}
                            </span>
                            <div style={{ flex: 1, height: 1, background: THEME.border, minWidth: 30 }} />
                          </div>
                          <div style={gridStyle}>{list.map(renderCard)}</div>
                        </div>
                      );
                    })
                  ) : (
                    <div style={gridStyle}>{filtered.map(renderCard)}</div>
                  )}
                </div>

                <div
                  style={{
                    position: 'absolute',
                    right: 16,
                    bottom: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    zIndex: 5,
                  }}
                >
                  {[
                    { dir: -1, Icon: MdKeyboardArrowUp, label: 'Scroll up' },
                    { dir: 1, Icon: MdKeyboardArrowDown, label: 'Scroll down' },
                  ].map(({ dir, Icon, label }) => (
                    <button
                      key={label}
                      type="button"
                      aria-label={t(label)}
                      title={t(label)}
                      onClick={() => scrollGrid(dir)}
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: '50%',
                        border: 'none',
                        background: THEME.primary,
                        color: '#fff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 4px 12px rgba(15,23,42,0.25)',
                      }}
                    >
                      <Icon size={26} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Extend modal */}
      {extendModal && (
        <ExtendModal
          booking={extendModal}
          roomLabel={roomById[extendModal.room_id] ? `${t('Room')} ${roomById[extendModal.room_id].number}` : ''}
          onDone={() => {
            setExtendModal(null);
            load({ silent: true });
            setIncomeTick((x) => x + 1);
          }}
          onClose={() => setExtendModal(null)}
        />
      )}
    </div>
  );
}