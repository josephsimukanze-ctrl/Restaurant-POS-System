import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  MdArrowBack,
  MdExpandMore,
  MdExpandLess,
  MdLogout,
  MdRestaurant,
  MdLocalBar,
  MdHotel,
  MdReceipt,
  MdRefresh,
  MdErrorOutline,
} from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';
const CURRENCY = 'K';

// ── UNIFIED PALETTE ─────────────────────────────────────────────────────
const C = {
  primary:    '#0F766E',
  primaryDk:  '#115E59',
  textMain:   '#0F172A',
  textMuted:  '#64748B',
  textLight:  '#94A3B8',
  textFaint:  '#CBD5E1',
  bgApp:      '#F1F5F9',
  bgRow:      '#F8FAFC',
  border:     '#E2E8F0',
  borderSoft: '#F1F5F9',
  success:    '#059669',
  successBg:  '#ECFDF5',
  successBdr: '#A7F3D0',
  danger:     '#DC2626',
  dangerBg:   '#FEF2F2',
  dangerBdr:  '#FECACA',
  warning:    '#D97706',
  warningBg:  '#FEF3C7',
  warningBdr: '#FDE68A',
  dark:       '#0F172A',
  darkText:   '#F8FAFC',
  darkMuted:  '#94A3B8',
};

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const safeNumber = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

const money = (v) =>
  `${CURRENCY}${safeNumber(v).toLocaleString('en-ZM', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/** Parse a date that may be a plain YYYY-MM-DD (local) or an ISO timestamp. */
const parseDate = (v) => {
  if (!v) return null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    return new Date(`${v}T00:00:00`);
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

const fmtDayLong = (v) => {
  const d = parseDate(v);
  return d
    ? d.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      })
    : String(v || '—');
};

const fmtTime = (v) => {
  if (!v) return '';
  const d = new Date(
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(v)
      ? `${String(v).replace(' ', 'T')}Z`
      : v
  );
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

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
/*                               Small pieces                                 */
/* -------------------------------------------------------------------------- */

function SummaryRow({ label, amount, muted }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        marginBottom: 10,
        gap: 10,
      }}
    >
      <span
        style={{
          fontSize: 13,
          color: muted ? C.darkMuted : C.darkText,
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: 13,
          color: C.darkText,
          fontVariantNumeric: 'tabular-nums',
          fontWeight: 600,
        }}
      >
        {amount}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

export default function RoomBill() {
  const { bookingId } = useParams();
  const navigate = useNavigate();

  const isMobile = useMediaQuery('(max-width: 640px)');
  const isTablet = useMediaQuery('(max-width: 1023px)');

  const [bill, setBill] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState({});

  const abortRef = useRef(null);
  const mountedRef = useRef(true);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!bookingId) return;

      if (silent) setRefreshing(true);
      else setLoading(true);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setError('');

      try {
        const r = await axios.get(`${API}/room-bill/${bookingId}`, {
          signal: controller.signal,
        });
        if (!mountedRef.current) return;
        setBill(r.data || null);
      } catch (err) {
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        if (!mountedRef.current) return;
        // eslint-disable-next-line no-console
        console.error('Failed to load bill:', err);
        setError(
          err.response?.data?.error ||
            'Unable to load the bill. Please try again.'
        );
        setBill(null);
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [bookingId]
  );

  useEffect(() => {
    mountedRef.current = true;
    load();
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, [load]);

  const toggleDay = useCallback((date) => {
    setExpanded((p) => ({ ...p, [date]: !p[date] }));
  }, []);

  const dailySummary = useMemo(
    () => (Array.isArray(bill?.dailySummary) ? bill.dailySummary : []),
    [bill]
  );
  const payments = useMemo(
    () => (Array.isArray(bill?.payments) ? bill.payments : []),
    [bill]
  );

  /* ------------------------------ Loading -------------------------------- */

  if (loading) {
    return (
      <div
        style={{
          padding: 40,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          color: C.textMuted,
          fontFamily: 'Inter, system-ui, sans-serif',
        }}
        role="status"
        aria-live="polite"
      >
        <div
          style={{
            width: 20,
            height: 20,
            border: `3px solid ${C.border}`,
            borderTopColor: C.primary,
            borderRadius: '50%',
            animation: 'billSpin 0.7s linear infinite',
          }}
        />
        <span style={{ fontWeight: 500, fontSize: 14 }}>Loading bill…</span>
        <style>{`@keyframes billSpin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error) {
    return (
      <div
        style={{
          padding: 40,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
          color: C.danger,
          fontFamily: 'Inter, system-ui, sans-serif',
          textAlign: 'center',
        }}
      >
        <MdErrorOutline size={38} />
        <div style={{ fontSize: 14, fontWeight: 600 }}>{error}</div>
        <button
          onClick={() => load()}
          style={{
            border: 'none',
            background: C.primary,
            color: '#fff',
            padding: '10px 18px',
            borderRadius: 10,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  if (!bill) {
    return (
      <div
        style={{
          padding: 40,
          color: C.danger,
          fontFamily: 'Inter, system-ui, sans-serif',
        }}
      >
        Bill not found.
      </div>
    );
  }

  const { booking = {}, totals = {} } = bill;
  const isCheckedIn = booking.status === 'checked_in';
  const nights = Number(booking.num_nights) || 0;
  const rate = safeNumber(booking.rate_per_night);

  return (
    <div
      style={{
        padding: isMobile ? '16px 14px' : isTablet ? '22px 20px' : 32,
        maxWidth: 720,
        margin: '0 auto',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        boxSizing: 'border-box',
        width: '100%',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: isMobile ? 10 : 14,
          marginBottom: isMobile ? 18 : 24,
          flexWrap: 'wrap',
        }}
      >
        <button
          onClick={() => navigate('/lodge')}
          aria-label="Back to rooms"
          style={{
            background: C.bgApp,
            border: `1px solid ${C.border}`,
            width: 38,
            height: 38,
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: C.textMuted,
            cursor: 'pointer',
            fontSize: 20,
            transition: 'all 0.15s',
            flexShrink: 0,
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#E2E8F0';
            e.currentTarget.style.color = C.textMain;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = C.bgApp;
            e.currentTarget.style.color = C.textMuted;
          }}
        >
          <MdArrowBack />
        </button>

        <div style={{ flex: 1, minWidth: 0 }}>
          <h2
            style={{
              margin: 0,
              fontSize: isMobile ? 18 : 22,
              color: C.textMain,
              fontWeight: 800,
              letterSpacing: '-0.02em',
              wordBreak: 'break-word',
            }}
          >
            Room Bill — {booking.booking_number || '—'}
          </h2>
          <div
            style={{
              fontSize: isMobile ? 12 : 13,
              color: C.textMuted,
              marginTop: 3,
              lineHeight: 1.4,
            }}
          >
            Room {booking.room_number || '—'} · {booking.guest_name || '—'} ·{' '}
            {booking.check_in_date || '—'} → {booking.check_out_date || '—'}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <span
            style={{
              padding: '5px 14px',
              borderRadius: 20,
              fontSize: 11.5,
              fontWeight: 700,
              background: isCheckedIn ? C.successBg : C.bgApp,
              color: isCheckedIn ? C.success : C.textMuted,
              border: `1px solid ${isCheckedIn ? C.successBdr : C.border}`,
              letterSpacing: '0.03em',
              whiteSpace: 'nowrap',
            }}
          >
            {isCheckedIn ? '● Checked In' : '● Checked Out'}
          </span>
          <button
            onClick={() => load({ silent: true })}
            disabled={refreshing}
            aria-label="Refresh bill"
            style={{
              background: C.bgApp,
              border: `1px solid ${C.border}`,
              width: 34,
              height: 34,
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: C.textMuted,
              cursor: refreshing ? 'not-allowed' : 'pointer',
              opacity: refreshing ? 0.6 : 1,
            }}
          >
            <MdRefresh
              style={{
                animation: refreshing ? 'billSpin 0.9s linear infinite' : 'none',
              }}
            />
          </button>
        </div>
      </div>

      {/* Guest info card */}
      <div
        style={{
          background: `linear-gradient(135deg, ${C.primary}, ${C.primaryDk})`,
          color: '#fff',
          borderRadius: 14,
          padding: isMobile ? '16px 18px' : '20px 26px',
          marginBottom: 20,
          display: 'flex',
          gap: isMobile ? 16 : 32,
          flexWrap: 'wrap',
          boxShadow: '0 4px 16px rgba(15,118,110,0.20)',
        }}
      >
        <div style={{ minWidth: isMobile ? '40%' : 140, flex: '1 1 0' }}>
          <div style={guestLabel}>Guest</div>
          <div style={guestValue}>{booking.guest_name || '—'}</div>
          {booking.guest_phone && (
            <div style={guestSub}>{booking.guest_phone}</div>
          )}
        </div>

        {!isMobile && <div style={guestDivider} />}

        <div style={{ minWidth: isMobile ? '40%' : 100, flex: '1 1 0' }}>
          <div style={guestLabel}>Room</div>
          <div style={guestValue}>Room {booking.room_number || '—'}</div>
          <div style={guestSub}>{booking.room_type_name || '—'}</div>
        </div>

        {!isMobile && <div style={guestDivider} />}

        <div style={{ minWidth: isMobile ? '100%' : 120, flex: '1 1 0' }}>
          <div style={guestLabel}>Stay</div>
          <div style={guestValue}>
            {nights} night{nights !== 1 ? 's' : ''}
          </div>
          <div style={guestSub}>{money(rate)}/night</div>
        </div>
      </div>

      {/* Room charge row */}
      <div
        style={{
          background: '#fff',
          borderRadius: 14,
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
          border: `1px solid ${C.border}`,
          marginBottom: 14,
        }}
      >
        <div
          style={{
            padding: isMobile ? '14px 16px' : '16px 22px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              background: C.successBg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <MdHotel style={{ color: C.primary, fontSize: 18 }} />
          </div>
          <div
            style={{
              flex: 1,
              minWidth: 0,
              fontWeight: 600,
              color: C.textMain,
              fontSize: isMobile ? 13 : 14,
            }}
          >
            Room Charge{' '}
            <span style={{ color: C.textMuted, fontWeight: 400 }}>
              · {nights} night{nights !== 1 ? 's' : ''} × {money(rate)}
            </span>
          </div>
          <div
            style={{
              fontWeight: 800,
              fontSize: isMobile ? 15 : 16,
              color: C.textMain,
              fontVariantNumeric: 'tabular-nums',
              flexShrink: 0,
            }}
          >
            {money(totals.room_charge)}
          </div>
        </div>
      </div>

      {/* Daily food & bar breakdown */}
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: C.textMuted,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            marginBottom: 10,
            paddingLeft: 4,
          }}
        >
          Daily Charges
        </div>

        {dailySummary.map((day) => {
          const dayTotal = safeNumber(day.food_total) + safeNumber(day.bar_total);
          const isOpen = expanded[day.date];

          return (
            <div
              key={day.date}
              style={{
                background: '#fff',
                borderRadius: 14,
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                border: `1px solid ${C.border}`,
                marginBottom: 8,
                overflow: 'hidden',
              }}
            >
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isOpen}
                onClick={() => toggleDay(day.date)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleDay(day.date);
                  }
                }}
                style={{
                  padding: isMobile ? '12px 16px' : '14px 22px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  cursor: 'pointer',
                  transition: 'background 0.12s',
                  borderBottom: isOpen ? `1px solid ${C.borderSoft}` : 'none',
                  outline: 'none',
                }}
                onMouseEnter={(e) => {
                  if (!isOpen) e.currentTarget.style.background = C.bgRow;
                }}
                onMouseLeave={(e) => {
                  if (!isOpen) e.currentTarget.style.background = 'transparent';
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      color: C.textMain,
                      fontSize: isMobile ? 13 : 14,
                    }}
                  >
                    {fmtDayLong(day.date)}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      gap: isMobile ? 10 : 16,
                      marginTop: 4,
                      flexWrap: 'wrap',
                    }}
                  >
                    {safeNumber(day.food_total) > 0 && (
                      <span
                        style={{
                          fontSize: 12,
                          color: C.textMuted,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <MdRestaurant size={13} style={{ color: C.primary }} /> Food:{' '}
                        <strong
                          style={{
                            color: C.textMain,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {money(day.food_total)}
                        </strong>
                      </span>
                    )}
                    {safeNumber(day.bar_total) > 0 && (
                      <span
                        style={{
                          fontSize: 12,
                          color: C.textMuted,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <MdLocalBar size={13} style={{ color: C.warning }} /> Bar:{' '}
                        <strong
                          style={{
                            color: C.textMain,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {money(day.bar_total)}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: isMobile ? 14 : 15,
                    color: C.textMain,
                    fontVariantNumeric: 'tabular-nums',
                    flexShrink: 0,
                  }}
                >
                  {money(dayTotal)}
                </div>
                <span
                  style={{
                    color: C.textLight,
                    fontSize: 20,
                    display: 'flex',
                    alignItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  {isOpen ? <MdExpandLess /> : <MdExpandMore />}
                </span>
              </div>

              {isOpen && (
                <div
                  style={{
                    padding: isMobile ? '12px 16px 16px' : '12px 22px 18px',
                    background: C.bgRow,
                  }}
                >
                  {(day.orders || []).map((order) => (
                    <div key={order.id} style={{ marginBottom: 14 }}>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: C.textMuted,
                          marginBottom: 8,
                          paddingBottom: 6,
                          borderBottom: `1px solid ${C.border}`,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          gap: 8,
                        }}
                      >
                        <span
                          style={{
                            fontFamily: 'ui-monospace, monospace',
                            color: C.primary,
                          }}
                        >
                          {order.order_number || '—'}
                        </span>
                        <span
                          style={{ color: C.textLight, fontWeight: 500 }}
                        >
                          {fmtTime(order.created_at)}
                        </span>
                      </div>

                      {(order.items || []).map((item) => (
                        <div
                          key={item.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '6px 0',
                            fontSize: 13,
                            gap: 12,
                          }}
                        >
                          <span
                            style={{
                              color: C.textMain,
                              flex: 1,
                              minWidth: 0,
                              lineHeight: 1.4,
                            }}
                          >
                            <strong>{item.qty}×</strong> {item.item_name}
                            {item.modifier_summary && (
                              <span
                                style={{
                                  color: C.textLight,
                                  fontSize: 11.5,
                                  fontStyle: 'italic',
                                }}
                              >
                                {' '}
                                ({item.modifier_summary})
                              </span>
                            )}{' '}
                            <span
                              style={{
                                marginLeft: 6,
                                fontSize: 10.5,
                                background:
                                  item.routes_to === 'bar'
                                    ? C.warningBg
                                    : C.successBg,
                                color:
                                  item.routes_to === 'bar'
                                    ? C.warning
                                    : C.success,
                                padding: '2px 7px',
                                borderRadius: 20,
                                fontWeight: 700,
                                letterSpacing: '0.02em',
                                textTransform: 'uppercase',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {item.routes_to}
                            </span>
                          </span>
                          <span
                            style={{
                              fontWeight: 700,
                              color: C.textMain,
                              fontVariantNumeric: 'tabular-nums',
                              minWidth: 70,
                              textAlign: 'right',
                              flexShrink: 0,
                            }}
                          >
                            {money(item.line_total)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {dailySummary.length === 0 && (
          <div
            style={{
              background: '#fff',
              borderRadius: 14,
              border: `1px dashed ${C.border}`,
              padding: '40px 20px',
              textAlign: 'center',
              color: C.textMuted,
              fontSize: 14,
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: C.bgApp,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 14px',
              }}
            >
              <MdRestaurant style={{ fontSize: 28, color: C.textFaint }} />
            </div>
            <div
              style={{
                fontWeight: 600,
                color: C.textMain,
                marginBottom: 4,
              }}
            >
              No food or bar charges yet
            </div>
            <div style={{ fontSize: 12.5 }}>
              Room service orders will appear here
            </div>
          </div>
        )}
      </div>

      {/* Grand total */}
      <div
        style={{
          background: C.dark,
          color: C.darkText,
          borderRadius: 14,
          padding: isMobile ? '18px 20px' : '22px 26px',
          marginBottom: 18,
          boxShadow: '0 8px 24px rgba(15,23,42,0.20)',
        }}
      >
        <SummaryRow
          label="Room Charge"
          amount={money(totals.room_charge)}
          muted
        />
        {safeNumber(totals.food_total) > 0 && (
          <SummaryRow
            label="Food Total"
            amount={money(totals.food_total)}
            muted
          />
        )}
        {safeNumber(totals.bar_total) > 0 && (
          <SummaryRow
            label="Bar Total"
            amount={money(totals.bar_total)}
            muted
          />
        )}
        {safeNumber(totals.total_paid) > 0 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: 10,
              gap: 10,
            }}
          >
            <span style={{ fontSize: 13, color: C.darkMuted }}>Paid</span>
            <span
              style={{
                fontSize: 13,
                color: '#5EEAD4',
                fontVariantNumeric: 'tabular-nums',
                fontWeight: 600,
              }}
            >
              −{money(totals.total_paid)}
            </span>
          </div>
        )}

        <div
          style={{ height: 1, background: '#334155', margin: '14px 0' }}
        />

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 16, fontWeight: 700 }}>Balance Due</span>
          <span
            style={{
              fontSize: isMobile ? 22 : 28,
              fontWeight: 800,
              color:
                safeNumber(totals.balance) > 0 ? '#F87171' : '#5EEAD4',
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.02em',
            }}
          >
            {money(totals.balance)}
          </span>
        </div>
      </div>

      {/* Payments history */}
      {payments.length > 0 && (
        <div
          style={{
            background: '#fff',
            borderRadius: 14,
            padding: isMobile ? '16px 18px' : '18px 22px',
            marginBottom: 18,
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: C.textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              marginBottom: 12,
            }}
          >
            Payments Received
          </div>
          {payments.map((p, idx) => (
            <div
              key={p.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 0',
                fontSize: 13,
                borderBottom:
                  idx < payments.length - 1
                    ? `1px solid ${C.borderSoft}`
                    : 'none',
                gap: 10,
              }}
            >
              <span
                style={{
                  color: C.textMuted,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  minWidth: 0,
                  flexWrap: 'wrap',
                }}
              >
                <MdReceipt
                  size={14}
                  style={{ color: C.primary, flexShrink: 0 }}
                />
                <span
                  style={{
                    fontFamily: 'ui-monospace, monospace',
                    fontSize: 12,
                    color: C.textMain,
                    fontWeight: 600,
                  }}
                >
                  {p.payment_number || '—'}
                </span>
                <span style={{ color: C.textLight }}>·</span>
                <span>{p.method || '—'}</span>
              </span>
              <span
                style={{
                  fontWeight: 700,
                  color: C.success,
                  fontVariantNumeric: 'tabular-nums',
                  flexShrink: 0,
                }}
              >
                +{money(p.amount)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Actions */}
      {isCheckedIn && (
        <button
          onClick={() => navigate(`/lodge/check-out/${bookingId}`)}
          style={{
            width: '100%',
            padding: isMobile ? '16px' : '15px',
            background: C.primary,
            color: '#fff',
            border: 'none',
            borderRadius: 12,
            fontSize: 15,
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            boxShadow: '0 4px 14px rgba(15,118,110,0.28)',
            transition: 'background 0.15s',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = C.primaryDk)}
          onMouseLeave={(e) => (e.currentTarget.style.background = C.primary)}
        >
          <MdLogout /> Proceed to Check Out
        </button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                       Static style fragments                               */
/* -------------------------------------------------------------------------- */

const guestLabel = {
  fontSize: 11,
  opacity: 0.75,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  fontWeight: 700,
};
const guestValue = {
  fontSize: 16,
  fontWeight: 700,
  marginTop: 4,
  wordBreak: 'break-word',
};
const guestSub = {
  fontSize: 12.5,
  opacity: 0.85,
  marginTop: 2,
};
const guestDivider = {
  width: 1,
  background: 'rgba(255,255,255,0.2)',
};