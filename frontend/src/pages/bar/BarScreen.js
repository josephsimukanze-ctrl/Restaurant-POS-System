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
  MdLocalBar,
  MdInventory2,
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
import toast from '../../utils/toast';

const API = process.env.REACT_APP_API_URL || '/api';

const SOCKET = /^https?:\/\//i.test(API)
  ? API.replace(/\/api\/?$/, '')
  : window.location.origin;

/* -------------------------------------------------------------------------- */
/*                               Sales settings                               */
/* -------------------------------------------------------------------------- */

/*
 * The Sales tab reads from this endpoint:
 *
 *   GET {API}/bar/sales?from=YYYY-MM-DD&to=YYYY-MM-DD
 *
 * It should return PAID bar sales for that date range AND the reversed ones
 * (cancelled / voided / refunded orders), as an array, or an object holding one of
 * `transactions`, `sales`, `orders` or `data`. Each transaction can have:
 *   id, order_number, status, paid_at | closed_at | created_at, table_number,
 *   guest_name, payment_method, total_amount, cancel_reason | void_reason,
 *   cancelled_at | voided_at | refunded_at, cashier_name,
 *   items: [{ item_name, qty, line_total, item_type, bar_product_id, voided_at }]
 *
 * Unpaid statuses (open / pending / unpaid) are ignored. If your API uses a
 * different path, change SALES_ENDPOINT below.
 */
const SALES_ENDPOINT = `${API}/bar/sales`;

// Roles allowed to see money figures. Set to null to show the Sales tab to everyone.
const SALES_ROLES = ['administrator', 'manager'];

const REVERSED_STATUSES = ['cancelled', 'canceled', 'voided', 'void', 'refunded', 'reversed'];
const UNPAID_STATUSES = ['open', 'pending', 'unpaid', 'draft'];

/* -------------------------------------------------------------------------- */
/*                             Unified theme                                  */
/* -------------------------------------------------------------------------- */

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  primaryBdr:   '#A7F3D0',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  successBdr:   '#A7F3D0',
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  warningBdr:   '#FDE68A',
  warningText:  '#B45309',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  dangerText:   '#B91C1C',
  blue:         '#3B82F6',
  blueLight:    '#EFF6FF',
};

/* -------------------------------------------------------------------------- */
/*                                Helpers                                     */
/* -------------------------------------------------------------------------- */

function parseTs(v) {
  if (!v) return new Date(NaN);
  if (v instanceof Date) return v;
  const s = String(v);
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  return new Date(hasTz ? s : s.replace(' ', 'T') + 'Z');
}

/** Friendly relative time — s/m/h/d — with optional localized suffix. */
function elapsed(createdAt, now, t) {
  const date = parseTs(createdAt);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Math.max(0, Math.floor((now - date.getTime()) / 1000));
  const ago = t ? t('ago') : 'ago';
  if (diff < 60) return `${diff}${t ? t('s') : 's'} ${ago}`;
  if (diff < 3600) return `${Math.floor(diff / 60)}${t ? t('m') : 'm'} ${ago}`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}${t ? t('h') : 'h'} ${ago}`;
  return `${Math.floor(diff / 86400)}${t ? t('d') : 'd'} ${ago}`;
}

function urgencyColor(createdAt, now) {
  const date = parseTs(createdAt);
  if (Number.isNaN(date.getTime())) return THEME.success;
  const mins = (now - date.getTime()) / 60000;
  if (mins > 15) return THEME.danger;
  if (mins > 8) return THEME.warning;
  return THEME.success;
}

function fmtClock(v) {
  const d = parseTs(v);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function fmtDate(v) {
  const d = parseTs(v);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

function fmtFullStamp(v) {
  const d = parseTs(v);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString('en-GB', {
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

function itemQuantity(item) {
  const n = Number(item?.qty);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function getItemName(item) {
  return item.item_name || item.name || item.product_name || '—';
}

function formatMoney(value) {
  const n = Number(value);
  return `K${(Number.isFinite(n) ? n : 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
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

const warnedImages = new Set();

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

const toNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const isBarItem = (i) =>
  i.item_type === 'bar' ||
  i.item_type === 'bar_product' ||
  (i.bar_product_id != null && i.bar_product_id !== '');

const isVoidedItem = (i) =>
  Boolean(i.voided_at) || String(i.status || '').toLowerCase() === 'voided';

const lineTotal = (i) => {
  const direct = Number(i.line_total);
  if (Number.isFinite(direct)) return direct;
  return itemQuantity(i) * toNum(i.unit_price ?? i.price ?? i.selling_price);
};

function normalizeTransaction(raw) {
  if (!raw) return null;

  const status = String(raw.status || raw.payment_status || '').toLowerCase();
  if (UNPAID_STATUSES.includes(status)) return null;

  const items = Array.isArray(raw.items) ? raw.items : [];
  const hasTypes = items.some(
    (i) => i.item_type != null || i.bar_product_id != null
  );
  const sold = hasTypes ? items.filter(isBarItem) : items;

  // Food-only order returned by the API: not bar money
  if (hasTypes && sold.length === 0) return null;

  const explicit = toNum(
    raw.bar_total ?? raw.amount ?? raw.total_amount ?? raw.total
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
  params: { from, to, _t: Date.now() },
  signal,
  headers: {
    'Cache-Control': 'no-cache',
    'Pragma': 'no-cache'
  }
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
  link.download = `bar-sales_${from}_to_${to}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/* -------------------------------------------------------------------------- */
/*                              Shared styles                                 */
/* -------------------------------------------------------------------------- */

const cardStyle = {
  background: '#fff',
  borderRadius: 16,
  padding: '22px 24px',
  border: `1px solid ${THEME.border}`,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  minWidth: 0,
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

const Spinner = ({ size = 20 }) => (
  <div
    style={{
      width: size,
      height: size,
      border: `3px solid ${THEME.border}`,
      borderTopColor: THEME.primary,
      borderRadius: '50%',
      animation: 'barSpin 0.7s linear infinite',
      flexShrink: 0,
    }}
  />
);

/* -------------------------------------------------------------------------- */
/*                              Stat components                               */
/* -------------------------------------------------------------------------- */

function StatPill({ icon, label, value, color, bg, compact }) {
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
          borderRadius: '14px 0 0 14px',
        }}
      />
      {icon && (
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
      )}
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

function MiniStat({ label, value, color, accent, compact }) {
  return (
    <div
      style={{
        background: '#fff',
        border: `1px solid ${THEME.border}`,
        borderRadius: 12,
        padding: compact ? '10px 12px' : '14px 16px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {accent && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: 3,
            background: accent,
          }}
        />
      )}
      <div
        style={{
          fontSize: compact ? 10.5 : 11.5,
          color: THEME.textMuted,
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {label}
      </div>
      <div
        aria-live="polite"
        style={{
          fontSize: compact ? 20 : 23,
          fontWeight: 800,
          color: color || THEME.textMain,
          marginTop: 5,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Product card                                  */
/* -------------------------------------------------------------------------- */

const ProductCard = memo(function ProductCard({ product, imageUrl, onImageError, isMobile, t }) {
  const stock = Number(product.stock_quantity || 0);
  const isOut = stock <= 0;
  const isLow = !isOut && stock <= 5;

  const badgeKey = isOut ? 'OUT OF STOCK' : isLow ? 'LOW STOCK' : 'IN STOCK';
  const badgeColor = isOut
    ? THEME.dangerText
    : isLow
    ? THEME.warningText
    : '#047857';
  const badgeBg = isOut
    ? THEME.dangerLight
    : isLow
    ? THEME.warningLight
    : THEME.successLight;
  const badgeBdr = isOut
    ? THEME.dangerBdr
    : isLow
    ? THEME.warningBdr
    : THEME.successBdr;

  const [hov, setHov] = useState(false);

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: '#fff',
        border: `1px solid ${THEME.border}`,
        borderRadius: 15,
        overflow: 'hidden',
        boxShadow: hov
          ? '0 10px 25px -5px rgba(0,0,0,0.08)'
          : '0 1px 3px rgba(0,0,0,0.04)',
        transform: hov ? 'translateY(-2px)' : 'none',
        transition: 'box-shadow 0.2s ease, transform 0.2s ease',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      <div
        style={{
          height: isMobile ? 120 : 155,
          background: THEME.bgApp,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          position: 'relative',
          flexShrink: 0,
        }}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={product.name}
            loading="lazy"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              onImageError?.();
            }}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <MdLocalBar size={isMobile ? 40 : 50} color={THEME.textLight} />
        )}
        <div
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            padding: '5px 9px',
            borderRadius: 8,
            fontSize: 10.5,
            fontWeight: 800,
            letterSpacing: '0.04em',
            background: badgeBg,
            color: badgeColor,
            border: `1px solid ${badgeBdr}`,
          }}
        >
          {t(badgeKey)}
        </div>
      </div>

      <div style={{ padding: isMobile ? 12 : 15, flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            fontSize: isMobile ? 14 : 15,
            fontWeight: 800,
            color: THEME.textMain,
            wordBreak: 'break-word',
            minHeight: 22,
          }}
        >
          {product.name}
        </div>
        <div
          style={{
            fontSize: 12,
            color: THEME.textMuted,
            marginTop: 5,
            marginBottom: 13,
          }}
        >
          {product.category_name || t('Uncategorised')}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 10,
            marginTop: 'auto',
          }}
        >
          <span style={{ fontSize: 12, color: THEME.textMuted }}>{t('Selling Price')}</span>
          <span style={{ fontSize: 15, fontWeight: 800, color: THEME.primary }}>
            {formatMoney(product.selling_price)}
          </span>
        </div>

        {!isOut && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderTop: `1px solid ${THEME.border}`,
              paddingTop: 11,
            }}
          >
            <span style={{ fontSize: 12, color: THEME.textMuted }}>{t('Available Stock')}</span>
            <span
              style={{
                fontSize: 13,
                fontWeight: 800,
                color: isLow ? THEME.warning : THEME.textMain,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {stock}{' '}
              {product.base_unit
                ? t(product.base_unit)
                : t('units')}
            </span>
          </div>
        )}
      </div>
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/*                               Order card                                   */
/* -------------------------------------------------------------------------- */

const OrderCard = memo(function OrderCard({
  order,
  now,
  isMarkingAll,
  isItemBusy,
  onMarkReady,
  onMarkAll,
  onRemove,
  isMobile,
  t,
}) {
  const items = order.items || [];

  const totalQty = items.reduce((s, i) => s + itemQuantity(i), 0);

  const readyQty = items
    .filter((i) => i.status === 'ready')
    .reduce((s, i) => s + itemQuantity(i), 0);

  const allReady =
    items.length > 0 &&
    items.every((i) => i.status === 'ready');

  const urgency = urgencyColor(order.created_at, now);

  const progressPct =
    totalQty > 0
      ? Math.round((readyQty / totalQty) * 100)
      : 0;

  const clockText = fmtClock(order.created_at);
  const dateText = fmtDate(order.created_at);
  const fullStamp = fmtFullStamp(order.created_at);

 // Order location
const locationLabel = order.table_number
  ? `${t('Table')} ${order.table_number}`
  : order.type === 'room'
  ? t('Room')
  : order.guest_name
  ? t('Room')
  : t('Order');

// Customer name
const customerName =
  order.customer_name ||
  order.guest_name ||
  t('Name not recorded');
  return (
    <div
      aria-label={`${order.order_number}, ${locationLabel}, ${fullStamp}, ${readyQty}/${totalQty} ${t('ready')}, ${elapsed(order.created_at, now, t)}`}
      style={{
        background: '#fff',
        borderRadius: 16,
        overflow: 'hidden',
        border: `1px solid ${allReady ? THEME.primaryBdr : THEME.border}`,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      <div style={{ height: 5, background: THEME.bgApp }}>
        <div
          style={{
            height: '100%',
            width: `${progressPct}%`,
            background: allReady ? THEME.success : urgency,
            transition: 'width 0.3s ease',
          }}
        />
      </div>

      <div
        style={{
          padding: isMobile ? '12px 14px' : '16px 18px',
          background: allReady ? THEME.successLight : THEME.bgApp,
          borderBottom: `1px solid ${THEME.border}`,
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontSize: isMobile ? 16 : 18,
              fontWeight: 800,
              color: THEME.textMain,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {order.order_number}
          </div>

          <div
            title={fullStamp}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginTop: 4,
              fontSize: 11.5,
              color: THEME.textMuted,
              fontWeight: 600,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <MdCalendarToday size={11} />
              {dateText || '—'}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <MdAccessTime size={11} />
              {clockText || '—'}
            </span>
          </div>

         {/* Order location */}
<div
  style={{
    fontSize: 13,
    color: THEME.textMuted,
    marginTop: 4,
    fontWeight: 700,
  }}
>
  {locationLabel}
</div>

{/* Customer name */}
<div
  style={{
    fontSize: 12,
    color: THEME.textMuted,
    marginTop: 5,
    overflowWrap: 'anywhere',
  }}
>
  <span style={{ fontWeight: 700 }}>
    {t('Customer')}:
  </span>{' '}
  {customerName}
</div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: allReady ? THEME.success : urgency,
            }}
          >
            {elapsed(order.created_at, now, t)}
          </div>
          <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 3 }}>
            {readyQty}/{totalQty} {t('ready')}
          </div>
        </div>
      </div>

      <div style={{ padding: isMobile ? '12px 14px' : '16px 18px', flex: 1 }}>
        {items.map((item) => {
          const itemReady = item.status === 'ready';
          const itemBusy = isItemBusy(item.id);
          return (
            <div
              key={item.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: isMobile ? 10 : 14,
                marginBottom: 14,
                opacity: itemReady ? 0.55 : 1,
              }}
            >
              <div
                style={{
                  width: isMobile ? 36 : 40,
                  height: isMobile ? 36 : 40,
                  borderRadius: 12,
                  background: THEME.bgApp,
                  border: `1px solid ${THEME.border}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: isMobile ? 13 : 14,
                  fontWeight: 800,
                  color: THEME.primary,
                  flexShrink: 0,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {item.qty}×
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: isMobile ? 14 : 15,
                    fontWeight: 700,
                    textDecoration: itemReady ? 'line-through' : 'none',
                    color: itemReady ? THEME.textMuted : THEME.textMain,
                    wordBreak: 'break-word',
                  }}
                >
                  {getItemName(item)}
                </div>
                {(item.item_type === 'bar' || item.bar_product_id) && (
                  <div
                    style={{
                      fontSize: 11,
                      color: THEME.blue,
                      fontWeight: 700,
                      marginTop: 3,
                      letterSpacing: '0.04em',
                    }}
                  >
                    {t('BAR PRODUCT')}
                  </div>
                )}
                {item.modifier_summary && (
                  <div style={{ fontSize: 12.5, color: THEME.warning, marginTop: 3 }}>
                    {item.modifier_summary}
                  </div>
                )}
                {item.notes && (
                  <div
                    style={{
                      fontSize: 12.5,
                      color: THEME.textMuted,
                      fontStyle: 'italic',
                      marginTop: 3,
                    }}
                  >
                    {item.notes}
                  </div>
                )}
              </div>

              {itemReady ? (
                <div
                  style={{
                    width: isMobile ? 36 : 40,
                    height: isMobile ? 36 : 40,
                    borderRadius: '50%',
                    background: THEME.successLight,
                    border: `1px solid ${THEME.primaryBdr}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                  aria-label={t('Ready')}
                >
                  <MdCheck size={isMobile ? 18 : 20} style={{ color: THEME.success }} />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onMarkReady(item.id)}
                  disabled={itemBusy || isMarkingAll}
                  aria-busy={itemBusy}
                  title={t('Mark ready')}
                  aria-label={`${t('Mark ready')}: ${getItemName(item)}`}
                  style={{
                    width: isMobile ? 36 : 40,
                    height: isMobile ? 36 : 40,
                    borderRadius: '50%',
                    background: itemBusy ? THEME.textLight : THEME.primary,
                    border: 'none',
                    color: '#fff',
                    cursor: itemBusy || isMarkingAll ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    transition: 'background 0.15s',
                  }}
                >
                  <MdCheck size={isMobile ? 18 : 20} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {!allReady && items.length > 0 ? (
        <div style={{ padding: isMobile ? '0 14px 14px' : '0 18px 18px' }}>
          <button
            type="button"
            onClick={() => onMarkAll(order)}
            disabled={isMarkingAll}
            style={{
              ...buttonBase,
              width: '100%',
              padding: isMobile ? 12 : 13,
              background: isMarkingAll ? THEME.textLight : THEME.primary,
              color: '#fff',
              fontSize: isMobile ? 13.5 : 14.5,
              fontWeight: 700,
              cursor: isMarkingAll ? 'not-allowed' : 'pointer',
              boxShadow: isMarkingAll
                ? 'none'
                : '0 4px 12px rgba(15, 118, 110, 0.22)',
            }}
          >
            <MdCheck size={18} />
            {isMarkingAll ? t('Updating…') : t('Mark All Ready')}
          </button>
        </div>
    ) : items.length > 0 ? (
  <div
    style={{
      padding: isMobile ? '12px 14px' : '12px 18px 18px',
      background: THEME.successLight,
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
        fontSize: 13,
        color: THEME.success,
        fontWeight: 700,
        textAlign: isMobile ? 'center' : 'left',
      }}
    >
      ✓ {t('All drinks ready — waiting for service')}
    </div>

    <button
      type="button"
      onClick={() => onRemove(order)}
      style={{
        ...buttonBase,
        width: isMobile ? '100%' : 'auto',
        background: THEME.dangerLight,
        color: THEME.dangerText,
        border: `1px solid ${THEME.dangerBdr}`,
        padding: '9px 16px',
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

function StatusBadge({ status, t }) {
  const map = {
    paid: { bg: THEME.successLight, color: '#047857', bdr: THEME.successBdr, label: 'Paid' },
    reversed: { bg: THEME.dangerLight, color: THEME.dangerText, bdr: THEME.dangerBdr, label: 'Reversed' },
    partial: { bg: THEME.warningLight, color: THEME.warningText, bdr: THEME.warningBdr, label: 'Partial reversal' },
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

  const rangeInvalid =
    !range.from || !range.to || range.from > range.to;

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
      console.error('Failed to load bar sales:', err);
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

  const rowGrid = isMobile
    ? '1fr'
    : '110px 1.1fr 1.6fr 100px 130px 140px';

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
            {t('Bar Sales')}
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

        <div
          style={{
            display: 'flex',
            gap: 10,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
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
            color: THEME.warningText,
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
            color: THEME.dangerText,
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
              color: THEME.dangerText,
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
          <Spinner size={22} />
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
              <StatPill
                icon={<MdTrendingUp />}
                label={t('Net Sales (money made)')}
                value={formatMoney(summary.net)}
                color={THEME.success}
                bg={THEME.successLight}
                compact={isMobile}
              />
              <StatPill
                icon={<MdOutlinePayments />}
                label={t('Gross Sales')}
                value={formatMoney(summary.gross)}
                color={THEME.primary}
                bg={THEME.primaryLight}
                compact={isMobile}
              />
              <StatPill
                icon={<MdUndo />}
                label={`${t('Reversed')} (${summary.reversalCount})`}
                value={formatMoney(summary.reversed)}
                color={THEME.danger}
                bg={THEME.dangerLight}
                compact={isMobile}
              />
              <StatPill
                icon={<MdReceipt />}
                label={`${t('Transactions')} · ${t('Avg')} ${formatMoney(summary.avg)}`}
                value={summary.saleCount}
                color={THEME.blue}
                bg={THEME.blueLight}
                compact={isMobile}
              />
            </div>

            {/* Statement + top products */}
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
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 800,
                    color: THEME.textMuted,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: 6,
                  }}
                >
                  {t('Sales Statement')}
                </div>

                <StatementRow
                  label={t('Gross sales')}
                  sub={`${summary.itemsSold} ${t('drinks sold')}`}
                  value={formatMoney(summary.gross)}
                />
                <StatementRow
                  label={t('Less: reversals')}
                  sub={`${summary.reversalCount} ${t('reversed or partly reversed')}`}
                  value={`− ${formatMoney(summary.reversed)}`}
                  color={summary.reversed > 0 ? THEME.dangerText : THEME.textMuted}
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
                    <div
                      style={{
                        fontSize: 11.5,
                        fontWeight: 800,
                        color: THEME.textMuted,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        marginBottom: 4,
                      }}
                    >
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
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 800,
                    color: THEME.textMuted,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: 10,
                  }}
                >
                  {t('Top Selling Drinks')}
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
            <div style={{ ...cardStyle, marginBottom: isMobile ? 18 : 24, padding: isMobile ? 14 : '22px 24px' }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: THEME.textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  marginBottom: 12,
                }}
              >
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
                              color: day.reversed > 0 ? THEME.dangerText : THEME.textMuted,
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
                              color: summary.reversed > 0 ? THEME.dangerText : THEME.textMuted,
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
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 800,
                      color: THEME.textMuted,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                    }}
                  >
                    {t('Transactions')}
                  </div>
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
                          ...buttonBase,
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
                      placeholder={t('Search order, table, drink…')}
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
                                  color: i.voided ? THEME.dangerText : THEME.textMain,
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
                                color: THEME.dangerText,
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
                                  color: THEME.dangerText,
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
                                <div style={{ fontSize: 11.5, color: THEME.dangerText }}>
                                  − {formatMoney(tx.reversed)} {t('reversed')}
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        <div style={{ textAlign: isMobile ? 'left' : 'right' }}>
                          <StatusBadge status={tx.status} t={t} />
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
                          ...buttonBase,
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

export default function BarScreen() {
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
      localStorage.getItem('sidan_dismissed_bar_orders') || '[]'
    );
  } catch {
    return [];
  }
});
  const [loading, setLoading] = useState(true);
  const [ordersError, setOrdersError] = useState('');
  const [lastManualUpdate, setLastManualUpdate] = useState(null);

  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [failedImages, setFailedImages] = useState({});

  const [busyItems, setBusyItems] = useState([]);
  const [markingAll, setMarkingAll] = useState([]);

  const [socketConnected, setSocketConnected] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const [salesTick, setSalesTick] = useState(0);
  const [todaySummary, setTodaySummary] = useState(null);

  const socketRef = useRef(null);
  const mountedRef = useRef(true);
  const ordersAbortRef = useRef(null);
  const productsAbortRef = useRef(null);
  const todayAbortRef = useRef(null);
  const busyItemsRef = useRef(busyItems);
  const markingAllRef = useRef(markingAll);
  const productsErrorRef = useRef(productsError);
  
  const removeCompletedOrder = (order) => {
  const confirmed = window.confirm(
    `Remove completed order ${order.order_number} from Active Bar Orders?\n\nThis will not delete the order, sales history, or stock records.`
  );

  if (!confirmed) return;

  const orderId = String(order.id);

  setDismissedOrderIds((previous) => {
    const updated = [...new Set([...previous, orderId])];

    try {
      localStorage.setItem(
        'sidan_dismissed_bar_orders',
        JSON.stringify(updated)
      );
    } catch (error) {
      console.error('Could not save dismissed bar orders:', error);
    }

    return updated;
  });
};

const visibleOrders = orders.filter(
  (order) => !dismissedOrderIds.includes(String(order.id))
);

  useEffect(() => {
    busyItemsRef.current = busyItems;
  }, [busyItems]);
  useEffect(() => {
    markingAllRef.current = markingAll;
  }, [markingAll]);
  useEffect(() => {
    productsErrorRef.current = productsError;
  }, [productsError]);

  /* -------------------------------- Loaders ------------------------------- */

  const load = useCallback(async ({ manual = false } = {}) => {
    ordersAbortRef.current?.abort();
    const controller = new AbortController();
    ordersAbortRef.current = controller;

    try {
      const response = await axios.get(`${API}/bar/orders`, {
        signal: controller.signal,
      });
      if (!mountedRef.current) return;

      const data = Array.isArray(response.data) ? response.data : [];
      const debugOrder = data.find(
  (order) => order.order_number === 'ORD-2026-83BD4B-0038'
);

console.log('[BAR FRONTEND API DEBUG]', debugOrder);
      const normalised = data.map((order) => ({
        ...order,
        items: (Array.isArray(order.items) ? order.items : []).map((item) => ({
          ...item,
          item_name: getItemName(item),
          qty: itemQuantity(item),
        })),
      }));

      setOrders(normalised);
      setOrdersError('');
      if (manual) setLastManualUpdate(new Date());
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      // eslint-disable-next-line no-console
      console.error('Failed to load bar orders:', err);
      if (mountedRef.current) {
        setOrdersError(
          err.response?.data?.error || t('Unable to load bar orders. Please refresh.')
        );
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [t]);

  const loadProducts = useCallback(async () => {
    productsAbortRef.current?.abort();
    const controller = new AbortController();
    productsAbortRef.current = controller;

    if (productsErrorRef.current) setProductsLoading(true);
    try {
      setProductsError('');
      const response = await axios.get(`${API}/bar-management/products`, {
        signal: controller.signal,
      });
      if (!mountedRef.current) return;

      const data = Array.isArray(response.data) ? response.data : [];
      setProducts(
        data.filter(
          (product) => String(product.status || '').toLowerCase() === 'active'
        )
      );
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      // eslint-disable-next-line no-console
      console.error('Failed to load bar products:', err);
      if (mountedRef.current) {
        setProductsError(
          err.response?.data?.error || t('Unable to load bar products. Please refresh.')
        );
      }
    } finally {
      if (mountedRef.current) setProductsLoading(false);
    }
  }, [t]);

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

  const refreshAll = useCallback(() => {
    load({ manual: true });
    loadProducts();
    setSalesTick((x) => x + 1);
  }, [load, loadProducts]);

  /* --------------------------- Effects & sockets -------------------------- */

  useEffect(() => {
    mountedRef.current = true;
    load();
    loadProducts();

    if (SOCKET) {
      socketRef.current = io(SOCKET);

      socketRef.current.emit('join-bar');

      socketRef.current.on('connect', () => {
        if (mountedRef.current) setSocketConnected(true);
      });
      socketRef.current.on('disconnect', () => {
        if (mountedRef.current) setSocketConnected(false);
      });

      socketRef.current.on('new-order', () => {
        load();
        if (mountedRef.current) setSalesTick((x) => x + 1);
      });
      socketRef.current.on('item-ready', () => load());
      socketRef.current.on('bar-stock-updated', loadProducts);
    }

    const pollTimer = setInterval(() => {
      load();
      loadProducts();
      if (mountedRef.current) setSalesTick((x) => x + 1);
    }, 30000);

    const clockTimer = setInterval(() => {
      if (mountedRef.current) setNow(Date.now());
    }, 10000);

    return () => {
      mountedRef.current = false;
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      clearInterval(pollTimer);
      clearInterval(clockTimer);
      ordersAbortRef.current?.abort();
      productsAbortRef.current?.abort();
      todayAbortRef.current?.abort();
    };
  }, [load, loadProducts]);

  // Today's money for the live-tab tile (only for people allowed to see sales)
  useEffect(() => {
    if (canViewSales) loadToday();
  }, [canViewSales, loadToday, salesTick]);

  // If the user loses access (role change), fall back to the live tab
  useEffect(() => {
    if (!canViewSales && tab !== 'live') setTab('live');
  }, [canViewSales, tab]);

  /* ------------------------------ Order actions --------------------------- */

  const markReady = useCallback(
    async (itemId) => {
      if (!itemId || busyItemsRef.current.includes(itemId)) return;

      setBusyItems((prev) => [...prev, itemId]);

      try {
        await axios.patch(`${API}/bar/items/${itemId}/ready`);
        if (mountedRef.current) load();
      } catch (err) {
        if (!mountedRef.current) return;
        // eslint-disable-next-line no-console
        console.error('Failed to mark item ready:', err);
        toast.error(
          err.response?.data?.error ||
            t('Unable to mark this item as ready. Please try again.')
        );
      } finally {
        if (mountedRef.current) {
          setBusyItems((prev) => prev.filter((id) => id !== itemId));
        }
      }
    },
    [load, t]
  );

  const markAllReady = useCallback(
    async (order) => {
      if (!order?.id || markingAllRef.current.includes(order.id)) return;

      const pending = (order.items || []).filter((i) => i.status !== 'ready');
      if (pending.length === 0) return;

      setMarkingAll((prev) => [...prev, order.id]);

      try {
        const results = await Promise.allSettled(
          pending.map((item) =>
            axios.patch(`${API}/bar/items/${item.id}/ready`)
          )
        );

        if (!mountedRef.current) return;

        const failed = results.filter((r) => r.status === 'rejected');
        if (failed.length > 0) {
          toast.error(
            `${failed.length} ${t('of')} ${pending.length} ${t('items could not be marked ready. Please refresh.')}`
          );
        }

        load();
      } catch (err) {
        if (!mountedRef.current) return;
        // eslint-disable-next-line no-console
        console.error('Failed to mark all items ready:', err);
        toast.error(
          err.response?.data?.error ||
            t('Some items could not be marked ready. Please refresh.')
        );
        if (mountedRef.current) load();
      } finally {
        if (mountedRef.current) {
          setMarkingAll((prev) => prev.filter((id) => id !== order.id));
        }
      }
    },
    [load, t]
  );

  /* ------------------------------ Image URLs ----------------------------- */

  const getProductImage = useCallback((image) => {
    if (!image) return null;
    if (/^https?:\/\//i.test(image)) return image;
    if (!SOCKET) {
      if (process.env.NODE_ENV !== 'production' && !warnedImages.has(image)) {
        warnedImages.add(image);
        // eslint-disable-next-line no-console
        console.warn(
          '[BarScreen] No SOCKET origin configured; image URL will not resolve:',
          image
        );
      }
      return null;
    }
    return `${SOCKET}${image.startsWith('/') ? image : `/${image}`}`;
  }, []);

  /* ------------------------------ Derived data --------------------------- */

  const { totalStock, outOfStock, lowStock } = useMemo(() => {
    let total = 0;
    let out = 0;
    let low = 0;
    for (const p of products) {
      const stock = Math.max(0, Number(p.stock_quantity || 0));
      total += stock;
      if (stock <= 0) out += 1;
      else if (stock <= 5) low += 1;
    }
    return { totalStock: total, outOfStock: out, lowStock: low };
  }, [products]);

  const { totalDrinks, readyDrinks } = useMemo(() => {
    let total = 0;
    let ready = 0;
    for (const order of orders) {
      for (const item of order.items || []) {
        const q = itemQuantity(item);
        total += q;
        if (item.status === 'ready') ready += q;
      }
    }
    return { totalDrinks: total, readyDrinks: ready };
  }, [orders]);

  const isItemBusy = useCallback(
    (id) => busyItemsRef.current.includes(id),
    []
  );

  const timeStr = useMemo(
    () => new Date(now).toLocaleTimeString(),
    [now]
  );

  /* -------------------------------- Render ------------------------------- */

  const tabButton = (key, label) => {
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

  return (
    <div
      style={{
        minHeight: '100vh',
        background: THEME.bgApp,
        color: THEME.textMain,
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        padding: isMobile ? '16px 14px' : isTablet ? '22px 20px' : '28px 32px',
        boxSizing: 'border-box',
        width: '100%',
        overflowX: 'hidden',
      }}
    >
      <style>{`@keyframes barSpin { to { transform: rotate(360deg); } }`}</style>
      <div style={{ maxWidth: 1400, margin: '0 auto' }}>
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
              <MdLocalBar style={{ fontSize: isMobile ? 24 : 28, color: THEME.primary }} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h1
                style={{
                  margin: 0,
                  fontSize: isMobile ? 20 : 24,
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                }}
              >
                {t('Bar Screen')}
              </h1>
              <div
                style={{
                  fontSize: isMobile ? 12 : 13.5,
                  color: THEME.textMuted,
                  marginTop: 4,
                  fontWeight: 500,
                }}
                aria-live="polite"
              >
                {lastManualUpdate
                  ? `${t('Updated')} ${elapsed(lastManualUpdate, now, t)}`
                  : t('Loading…')}
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            {SOCKET && (
              <div
                title={
                  socketConnected
                    ? t('Live updates active')
                    : t('Live updates disconnected')
                }
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12,
                  color: socketConnected ? '#047857' : THEME.warningText,
                  fontWeight: 600,
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: socketConnected ? THEME.success : THEME.warning,
                    boxShadow: socketConnected
                      ? '0 0 0 3px rgba(16,185,129,0.15)'
                      : '0 0 0 3px rgba(245,158,11,0.15)',
                  }}
                />
                {socketConnected ? t('Live') : t('Offline')}
              </div>
            )}

            <div
              style={{
                background: '#fff',
                borderRadius: 10,
                padding: '10px 16px',
                fontSize: isMobile ? 12.5 : 13.5,
                color: THEME.textMuted,
                border: `1px solid ${THEME.border}`,
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
              }}
            >
              {timeStr}
            </div>
            <button
              type="button"
              onClick={refreshAll}
              style={{
                ...buttonBase,
                background: '#fff',
                border: `1px solid ${THEME.border}`,
                color: THEME.textMain,
              }}
              onMouseEnter={(e) => (e.currentTarget.style.borderColor = THEME.textLight)}
              onMouseLeave={(e) => (e.currentTarget.style.borderColor = THEME.border)}
            >
              <MdRefresh size={18} />
              {!isMobile && t('Refresh')}
            </button>
          </div>
        </div>

        {/* Tabs (only when this user may see sales) */}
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
            {tabButton('live', t('Live Orders & Stock'))}
            {tabButton('sales', t('Sales & Transactions'))}
          </div>
        )}

        {/* ------------------------------ SALES TAB ------------------------------ */}
        {tab === 'sales' && canViewSales && (
          <SalesPanel isMobile={isMobile} t={t} refreshKey={salesTick} />
        )}

        {/* ------------------------------ LIVE TAB ------------------------------- */}
        {tab === 'live' && (
          <>
            {/* Bar order stats */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile
                  ? 'repeat(2, 1fr)'
                  : 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: isMobile ? 10 : 14,
                marginBottom: isMobile ? 20 : 28,
              }}
            >
              <StatPill
                icon={<MdLocalBar />}
                label={t('Active Orders')}
                value={visibleOrders.length}
                color={THEME.primary}
                bg={THEME.primaryLight}
                compact={isMobile}
              />
              <StatPill
                icon={<MdInventory2 />}
                label={t('Total Drinks')}
                value={totalDrinks}
                color={THEME.warning}
                bg={THEME.warningLight}
                compact={isMobile}
              />
              <StatPill
                icon={<MdCheck />}
                label={t('Ready')}
                value={readyDrinks}
                color={THEME.success}
                bg={THEME.successLight}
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
                    icon={<MdTrendingUp />}
                    label={
                      todaySummary && todaySummary.reversed > 0
                        ? `${t("Today's Net Sales")} (− ${formatMoney(todaySummary.reversed)} ${t('reversed')})`
                        : t("Today's Net Sales")
                    }
                    value={todaySummary ? formatMoney(todaySummary.net) : '—'}
                    color={THEME.blue}
                    bg={THEME.blueLight}
                    compact={isMobile}
                  />
                </div>
              )}
            </div>

            {/* Products */}
            <div style={{ marginBottom: isMobile ? 20 : 28 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginBottom: 18,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: isMobile ? 36 : 42,
                      height: isMobile ? 36 : 42,
                      borderRadius: 12,
                      background: THEME.blueLight,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <MdInventory2 size={isMobile ? 20 : 23} color={THEME.blue} />
                  </div>
                  <div>
                    <h2
                      style={{
                        margin: 0,
                        fontSize: isMobile ? 18 : 21,
                        fontWeight: 800,
                        letterSpacing: '-0.01em',
                      }}
                    >
                      {t('Bar Products')}
                    </h2>
                    <div
                      style={{
                        fontSize: isMobile ? 12 : 13,
                        color: THEME.textMuted,
                        marginTop: 3,
                        fontWeight: 500,
                      }}
                    >
                      {t('Products and available stock')}
                    </div>
                  </div>
                </div>
                <div
                  style={{
                    background: THEME.primaryLight,
                    border: `1px solid ${THEME.primaryBdr}`,
                    color: THEME.primary,
                    borderRadius: 10,
                    padding: '8px 14px',
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  {productsLoading
                    ? '…'
                    : `${products.length} ${t('Products')}`}
                </div>
              </div>

              {/* Product stats */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile
                    ? 'repeat(2, 1fr)'
                    : 'repeat(auto-fit, minmax(160px, 1fr))',
                  gap: isMobile ? 10 : 12,
                  marginBottom: isMobile ? 14 : 20,
                }}
              >
                <MiniStat
                  label={t('Total Products')}
                  value={productsLoading ? '…' : products.length}
                  accent={THEME.primary}
                  compact={isMobile}
                />
                <MiniStat
                  label={t('Total Stock Units')}
                  value={productsLoading ? '…' : totalStock}
                  accent={THEME.blue}
                  compact={isMobile}
                />
                <MiniStat
                  label={t('Low Stock')}
                  value={productsLoading ? '…' : lowStock}
                  color={THEME.warning}
                  accent={THEME.warning}
                  compact={isMobile}
                />
                <MiniStat
                  label={t('Out of Stock')}
                  value={productsLoading ? '…' : outOfStock}
                  color={THEME.danger}
                  accent={THEME.danger}
                  compact={isMobile}
                />
              </div>

              {productsLoading && (
                <div
                  style={{
                    ...cardStyle,
                    padding: 50,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 12,
                    color: THEME.textMuted,
                  }}
                  role="status"
                  aria-live="polite"
                >
                  <Spinner size={24} />
                  <div style={{ fontWeight: 500, fontSize: 14 }}>
                    {t('Loading bar products…')}
                  </div>
                </div>
              )}

              {!productsLoading && productsError && (
                <div
                  style={{
                    background: THEME.dangerLight,
                    border: `1px solid ${THEME.dangerBdr}`,
                    color: THEME.dangerText,
                    borderRadius: 12,
                    padding: 16,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                  role="alert"
                >
                  <span style={{ fontWeight: 500 }}>{productsError}</span>
                  <button
                    type="button"
                    onClick={loadProducts}
                    style={{
                      ...buttonBase,
                      background: '#fff',
                      color: THEME.dangerText,
                      padding: '8px 14px',
                      border: `1px solid ${THEME.dangerBdr}`,
                    }}
                  >
                    {t('Retry')}
                  </button>
                </div>
              )}

              {!productsLoading && !productsError && products.length === 0 && (
                <div
                  style={{
                    textAlign: 'center',
                    padding: 55,
                    color: THEME.textMuted,
                    background: '#fff',
                    borderRadius: 16,
                    border: `1px dashed ${THEME.border}`,
                  }}
                  role="status"
                >
                  <div
                    style={{
                      width: 75,
                      height: 75,
                      borderRadius: '50%',
                      background: THEME.bgApp,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      margin: '0 auto 16px',
                    }}
                  >
                    <MdLocalBar style={{ fontSize: 40, color: THEME.textLight }} />
                  </div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: THEME.textMain }}>
                    {t('No bar products available')}
                  </div>
                  <div style={{ fontSize: 13, marginTop: 6 }}>
                    {t('Add products through Bar Management → Bar Products.')}
                  </div>
                </div>
              )}

              {!productsLoading && !productsError && products.length > 0 && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile
                      ? '1fr'
                      : 'repeat(auto-fill, minmax(min(100%, 200px), 1fr))',
                    gap: isMobile ? 12 : 16,
                  }}
                >
                  {products.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      imageUrl={
                        failedImages[product.id]
                          ? null
                          : getProductImage(product.image)
                      }
                      onImageError={() =>
                        setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                      }
                      isMobile={isMobile}
                      t={t}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Active orders */}
            <div style={{ borderTop: `1px solid ${THEME.border}`, paddingTop: 26 }}>
              <div style={{ marginBottom: isMobile ? 14 : 20 }}>
                <h2
                  style={{
                    margin: 0,
                    fontSize: isMobile ? 18 : 21,
                    fontWeight: 800,
                    letterSpacing: '-0.01em',
                  }}
                >
                  {t('Active Bar Orders')}
                </h2>
                <div
                  style={{
                    color: THEME.textMuted,
                    fontSize: isMobile ? 12 : 13,
                    marginTop: 4,
                    fontWeight: 500,
                  }}
                >
                  {t('Monitor incoming drink orders and preparation status')}
                </div>
              </div>

              {ordersError && (
                <div
                  style={{
                    background: THEME.dangerLight,
                    border: `1px solid ${THEME.dangerBdr}`,
                    color: THEME.dangerText,
                    borderRadius: 12,
                    padding: 16,
                    marginBottom: 16,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                  role="alert"
                >
                  <span style={{ fontWeight: 500 }}>{ordersError}</span>
                  <button
                    type="button"
                    onClick={() => load({ manual: true })}
                    style={{
                      ...buttonBase,
                      background: '#fff',
                      color: THEME.dangerText,
                      padding: '8px 14px',
                      border: `1px solid ${THEME.dangerBdr}`,
                    }}
                  >
                    {t('Retry')}
                  </button>
                </div>
              )}

              {loading && (
                <div
                  style={{
                    padding: 60,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 12,
                    color: THEME.textMuted,
                  }}
                  role="status"
                  aria-live="polite"
                >
                  <Spinner size={20} />
                  <span style={{ fontWeight: 500, fontSize: 14 }}>
                    {t('Loading orders…')}
                  </span>
                </div>
              )}

             {!loading && visibleOrders.length === 0 && !ordersError && (
                <div
                  style={{
                    textAlign: 'center',
                    padding: isMobile ? 45 : 65,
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
                    <MdLocalBar style={{ fontSize: 44, color: THEME.textLight }} />
                  </div>
                  <div
                    style={{
                      fontSize: 18,
                      fontWeight: 700,
                      color: THEME.textMain,
                      marginBottom: 6,
                    }}
                  >
                    {t('No active bar orders')}
                  </div>
                  <div style={{ fontSize: 14 }}>
                    {t('New drink orders will appear here automatically')}
                  </div>
                </div>
              )}

              {!loading && visibleOrders.length > 0 && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile
                      ? '1fr'
                      : 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
                    gap: isMobile ? 12 : 16,
                    alignItems: 'start',
                  }}
                >
                  {visibleOrders.map((order) => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      now={now}
                      isMarkingAll={markingAll.includes(order.id)}
                      isItemBusy={isItemBusy}
                      onMarkReady={markReady}
                      onMarkAll={markAllReady}
                      onRemove={removeCompletedOrder}
                      isMobile={isMobile}
                      t={t}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}