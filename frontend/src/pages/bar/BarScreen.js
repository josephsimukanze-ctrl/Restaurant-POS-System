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
} from 'react-icons/md';
import { io } from 'socket.io-client';
import { useLanguage } from '../../context/LanguageContext';
import toast from '../../utils/toast';

const API = process.env.REACT_APP_API_URL || '/api';

const SOCKET = /^https?:\/\//i.test(API)
  ? API.replace(/\/api\/?$/, '')
  : window.location.origin;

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
  return `K${(Number.isFinite(n) ? n : 0).toFixed(2)}`;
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
  isMobile,
  t,
}) {
  const items = order.items || [];
  const totalQty = items.reduce((s, i) => s + itemQuantity(i), 0);
  const readyQty = items
    .filter((i) => i.status === 'ready')
    .reduce((s, i) => s + itemQuantity(i), 0);
  const allReady = items.length > 0 && items.every((i) => i.status === 'ready');
  const urgency = urgencyColor(order.created_at, now);
  const progressPct = totalQty > 0 ? Math.round((readyQty / totalQty) * 100) : 0;

  const clockText = fmtClock(order.created_at);
  const dateText = fmtDate(order.created_at);
  const fullStamp = fmtFullStamp(order.created_at);

  const locationLabel = order.table_number
    ? `${t('Table')} ${order.table_number}`
    : order.guest_name
    ? `${t('Room')} — ${order.guest_name}`
    : t('Order');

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

          <div
            style={{
              fontSize: 13,
              color: THEME.textMuted,
              marginTop: 4,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {locationLabel}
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
            padding: '12px 18px 18px',
            textAlign: 'center',
            fontSize: 13.5,
            color: THEME.success,
            fontWeight: 700,
            background: THEME.successLight,
            borderTop: `1px solid ${THEME.primaryBdr}`,
          }}
        >
          ✓ {t('All drinks ready — waiting for service')}
        </div>
      ) : null}
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

export default function BarScreen() {
  const { t } = useLanguage();
  const isMobile = useMediaQuery('(max-width: 640px)');
  const isTablet = useMediaQuery('(max-width: 1023px)');

  const [orders, setOrders] = useState([]);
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

  const socketRef = useRef(null);
  const mountedRef = useRef(true);
  const ordersAbortRef = useRef(null);
  const productsAbortRef = useRef(null);
  const busyItemsRef = useRef(busyItems);
  const markingAllRef = useRef(markingAll);
  const productsErrorRef = useRef(productsError);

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

  const refreshAll = useCallback(() => {
    load({ manual: true });
    loadProducts();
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

      socketRef.current.on('new-order', () => load());
      socketRef.current.on('item-ready', () => load());
      socketRef.current.on('bar-stock-updated', loadProducts);
    }

    const pollTimer = setInterval(() => {
      load();
      loadProducts();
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
    };
  }, [load, loadProducts]);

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
            value={orders.length}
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

          {!loading && orders.length === 0 && !ordersError && (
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

          {!loading && orders.length > 0 && (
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
              {orders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  now={now}
                  isMarkingAll={markingAll.includes(order.id)}
                  isItemBusy={isItemBusy}
                  onMarkReady={markReady}
                  onMarkAll={markAllReady}
                  isMobile={isMobile}
                  t={t}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}