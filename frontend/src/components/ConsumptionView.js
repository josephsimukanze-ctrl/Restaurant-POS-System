import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import axios from 'axios';
import {
  MdRefresh,
  MdExpandMore,
  MdExpandLess,
  MdInventory2,
  MdWarning,
  MdErrorOutline,
} from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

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
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  warningBdr:   '#FDE68A',
  warningText:  '#B45309',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  dangerText:   '#B91C1C',
};

// Single source of truth for "low" threshold — used by the summary card
// and the row badge so they never disagree.
const LOW_STOCK_THRESHOLD = 1;

const localISODate = (d = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const safeNumber = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

const fmtQty = (v) => safeNumber(v).toFixed(3);

function StatCard({ icon, label, value, color, bg }) {
  return (
    <div
      style={{
        background: bg || '#fff',
        borderRadius: 14,
        padding: '16px 18px',
        minWidth: 0,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        border: `1px solid ${THEME.border}`,
        display: 'flex',
        alignItems: 'center',
        gap: 14,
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
          borderRadius: '14px 0 0 14px',
        }}
      />
      <div
        style={{
          width: 42,
          height: 42,
          borderRadius: 12,
          background: `${color}18`,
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
        <div
          style={{
            fontSize: 22,
            fontWeight: 800,
            color: THEME.textMain,
            lineHeight: 1.15,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {value}
        </div>
        <div
          style={{
            fontSize: 12.5,
            color: THEME.textMuted,
            fontWeight: 500,
            marginTop: 3,
          }}
        >
          {label}
        </div>
      </div>
    </div>
  );
}

export default function ConsumptionView({ location, endpoint, color }) {
  const [rows, setRows] = useState([]);
  const [date, setDate] = useState(() => localISODate());
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [breakdown, setBreakdown] = useState({});

  const abortRef = useRef(null);
  const breakdownAbortRef = useRef(null);
  const mountedRef = useRef(true);

  /* ------------------------------ Loaders -------------------------------- */

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    try {
      const r = await axios.get(
        `${API}/${endpoint}/consumption?date=${date}`,
        { signal: controller.signal }
      );
      if (!mountedRef.current) return;
      setRows(Array.isArray(r.data) ? r.data : []);
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      // eslint-disable-next-line no-console
      console.error('Failed to load consumption:', err);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [endpoint, date]);

  // Reload when date, endpoint or location changes.
  useEffect(() => {
    mountedRef.current = true;
    // Reset stale UI state BEFORE fetching.
    setExpanded(null);
    setBreakdown({});
    load();
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      breakdownAbortRef.current?.abort();
    };
    // location is not used in the URL but may be swapped by the parent —
    // including it forces a clean reload when the page switches.
  }, [load, location]);

  /* ------------------------------ Actions -------------------------------- */

  const toggleExpand = async (row) => {
    if (expanded === row.id) {
      setExpanded(null);
      return;
    }
    setExpanded(row.id);

    if (breakdown[row.id]) return;

    breakdownAbortRef.current?.abort();
    const controller = new AbortController();
    breakdownAbortRef.current = controller;

    try {
      const r = await axios.get(
        `${API}/${endpoint}/consumption/breakdown?ingredient_id=${row.id}&date=${date}`,
        { signal: controller.signal }
      );
      if (!mountedRef.current) return;
      setBreakdown((p) => ({ ...p, [row.id]: Array.isArray(r.data) ? r.data : [] }));
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      if (mountedRef.current) {
        setBreakdown((p) => ({ ...p, [row.id]: [] }));
      }
    }
  };

  /* ------------------------------ Derived -------------------------------- */

  const locationLabel =
    String(location || '').charAt(0).toUpperCase() + String(location || '').slice(1);
  const accentColor = color || THEME.primary;

  const { outOfStock, runningLow } = useMemo(() => {
    let out = 0;
    let low = 0;
    for (const r of rows) {
      const remaining = safeNumber(r.remaining);
      if (remaining <= 0) out += 1;
      else if (remaining < LOW_STOCK_THRESHOLD) low += 1;
    }
    return { outOfStock: out, runningLow: low };
  }, [rows]);

  const formattedDate = useMemo(() => {
    // Parse as LOCAL date to avoid UTC drift shifting the weekday.
    return new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', {
      weekday: 'long',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, [date]);

  /* -------------------------------- Render ------------------------------- */

  return (
    <div
      style={{
        background: THEME.bgApp,
        minHeight: '100vh',
        fontFamily: 'Inter, system-ui, sans-serif',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 1400,
          padding: '28px 32px',
          boxSizing: 'border-box',
          minWidth: 0,
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            marginBottom: 24,
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h2
              style={{
                margin: 0,
                fontSize: 24,
                fontWeight: 800,
                color: THEME.textMain,
                letterSpacing: '-0.02em',
              }}
            >
              {locationLabel} Consumption
            </h2>
            <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 4 }}>
              Daily ingredient usage from orders · {formattedDate}
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value || localISODate())}
              aria-label="Consumption date"
              style={{
                padding: '9px 14px',
                border: `1.5px solid ${THEME.border}`,
                borderRadius: 10,
                fontSize: 13.5,
                outline: 'none',
                background: '#fff',
                color: THEME.textMain,
                height: 40,
              }}
            />
            <button
              onClick={load}
              disabled={loading}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: '#fff',
                border: `1px solid ${THEME.border}`,
                borderRadius: 10,
                padding: '0 16px',
                height: 40,
                fontSize: 13.5,
                cursor: loading ? 'not-allowed' : 'pointer',
                color: THEME.textMain,
                fontWeight: 600,
                opacity: loading ? 0.6 : 1,
              }}
            >
              <MdRefresh
                style={{
                  animation: loading ? 'consumptionSpin 0.9s linear infinite' : 'none',
                }}
              />
              {loading ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </div>

        {/* Summary Cards — responsive grid, no forced min width */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 14,
            marginBottom: 24,
          }}
        >
          <StatCard
            icon={<MdInventory2 />}
            label="Ingredients Used"
            value={rows.length}
            color={accentColor}
            bg={THEME.primaryLight}
          />
          <StatCard
            icon={<MdErrorOutline />}
            label="Out of Stock"
            value={outOfStock}
            color={THEME.danger}
            bg={THEME.dangerLight}
          />
          <StatCard
            icon={<MdWarning />}
            label="Running Low"
            value={runningLow}
            color={THEME.warning}
            bg={THEME.warningLight}
          />
        </div>

        {/* Table — horizontal scroll on narrow screens */}
        <div
          style={{
            background: '#fff',
            borderRadius: 16,
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            border: `1px solid ${THEME.border}`,
            overflow: 'hidden',
          }}
        >
          <div style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                minWidth: 760,
              }}
            >
              <thead>
                <tr style={{ background: '#fff' }}>
                  {[
                    'Ingredient',
                    'Unit',
                    'Used Today',
                    `${locationLabel} Stock Remaining`,
                    'Usage',
                    '',
                  ].map((label, i) => (
                    <th
                      key={i}
                      style={{
                        padding: '13px 16px',
                        textAlign: i === 2 || i === 3 ? 'right' : i === 4 ? 'left' : 'left',
                        fontSize: 11,
                        fontWeight: 700,
                        color: THEME.textMuted,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                        borderBottom: `1px solid ${THEME.border}`,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td
                      colSpan={6}
                      style={{
                        padding: '48px',
                        textAlign: 'center',
                        color: THEME.textMuted,
                      }}
                    >
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <div
                          style={{
                            width: 18,
                            height: 18,
                            border: `3px solid ${THEME.border}`,
                            borderTopColor: THEME.primary,
                            borderRadius: '50%',
                            animation: 'consumptionSpin 0.7s linear infinite',
                          }}
                        />
                        Loading…
                      </div>
                    </td>
                  </tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      style={{
                        padding: '48px',
                        textAlign: 'center',
                        color: THEME.textMuted,
                      }}
                    >
                      No consumption data for {formattedDate}
                    </td>
                  </tr>
                )}
                {!loading &&
                  rows.map((row) => {
                    const used = safeNumber(row.used_today);
                    const remaining = safeNumber(row.remaining);
                    const total = used + remaining;
                    const usedPct =
                      total > 0 ? Math.min(100, (used / total) * 100) : 0;
                    const isLow = remaining <= 0;
                    const isWarn =
                      !isLow && remaining < LOW_STOCK_THRESHOLD;
                    const isOpen = expanded === row.id;
                    const orders = breakdown[row.id] || [];

                    return (
                      <React.Fragment key={row.id}>
                        <tr
                          onClick={() => toggleExpand(row)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleExpand(row);
                            }
                          }}
                          tabIndex={0}
                          role="button"
                          aria-expanded={isOpen}
                          aria-label={`${row.name}: ${used.toFixed(3)} ${row.unit} used, ${remaining.toFixed(3)} ${row.unit} remaining. Press Enter to view breakdown.`}
                          style={{
                            borderBottom: isOpen
                              ? 'none'
                              : `1px solid ${THEME.border}`,
                            background: isLow
                              ? THEME.dangerLight
                              : isOpen
                              ? '#F8FAFC'
                              : 'transparent',
                            cursor: 'pointer',
                            outline: 'none',
                          }}
                        >
                          <td
                            style={{
                              padding: '14px 16px',
                              fontWeight: 600,
                              fontSize: 14,
                              color: THEME.textMain,
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                              }}
                            >
                              <span>{row.name}</span>
                              {isLow && (
                                <span
                                  style={{
                                    fontSize: 10,
                                    background: THEME.dangerLight,
                                    color: THEME.dangerText,
                                    border: `1px solid ${THEME.dangerBdr}`,
                                    padding: '2px 8px',
                                    borderRadius: 20,
                                    fontWeight: 700,
                                  }}
                                >
                                  OUT
                                </span>
                              )}
                              {isWarn && (
                                <span
                                  style={{
                                    fontSize: 10,
                                    background: THEME.warningLight,
                                    color: THEME.warningText,
                                    border: `1px solid ${THEME.warningBdr}`,
                                    padding: '2px 8px',
                                    borderRadius: 20,
                                    fontWeight: 700,
                                  }}
                                >
                                  LOW
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            style={{
                              padding: '14px 16px',
                              fontSize: 13,
                              color: THEME.textMuted,
                            }}
                          >
                            {row.unit}
                          </td>
                          <td
                            style={{
                              padding: '14px 16px',
                              fontSize: 14,
                              fontWeight: 700,
                              color: accentColor,
                              textAlign: 'right',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {used.toFixed(3)}
                          </td>
                          <td
                            style={{
                              padding: '14px 16px',
                              fontSize: 14,
                              fontWeight: 700,
                              textAlign: 'right',
                              color: isLow
                                ? THEME.danger
                                : isWarn
                                ? THEME.warning
                                : THEME.textMain,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {remaining.toFixed(3)}
                          </td>
                          <td style={{ padding: '14px 16px', minWidth: 120 }}>
                            <div
                              style={{
                                background: THEME.bgApp,
                                borderRadius: 6,
                                height: 8,
                                overflow: 'hidden',
                              }}
                            >
                              <div
                                style={{
                                  width: `${Math.max(
                                    usedPct,
                                    usedPct > 0 ? 2 : 0
                                  )}%`,
                                  height: '100%',
                                  background: isLow
                                    ? THEME.danger
                                    : isWarn
                                    ? THEME.warning
                                    : accentColor,
                                  borderRadius: 6,
                                  transition: 'width 0.3s ease',
                                }}
                              />
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                color: THEME.textLight,
                                marginTop: 4,
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {usedPct.toFixed(0)}% used
                            </div>
                          </td>
                          <td
                            style={{
                              padding: '14px 16px',
                              textAlign: 'center',
                              color: THEME.textMuted,
                            }}
                          >
                            {isOpen ? <MdExpandLess /> : <MdExpandMore />}
                          </td>
                        </tr>

                        {isOpen && (
                          <tr>
                            <td
                              colSpan={6}
                              style={{
                                padding: 0,
                                background: '#F8FAFC',
                              }}
                            >
                              <div
                                style={{
                                  padding: '16px 20px 20px 32px',
                                  borderLeft: `3px solid ${accentColor}`,
                                }}
                              >
                                <div
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    color: THEME.textMuted,
                                    textTransform: 'uppercase',
                                    marginBottom: 12,
                                  }}
                                >
                                  Order breakdown
                                </div>
                                {orders.length === 0 && (
                                  <div
                                    style={{
                                      padding: '12px 0',
                                      color: THEME.textMuted,
                                      fontSize: 13,
                                    }}
                                  >
                                    No orders recorded for this ingredient today.
                                  </div>
                                )}
                                {orders.map((o, i) => (
                                  <div
                                    key={i}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: 12,
                                      padding: '10px 14px',
                                      fontSize: 13,
                                      background: '#fff',
                                      borderRadius: 10,
                                      marginBottom: 6,
                                      border: `1px solid ${THEME.border}`,
                                      flexWrap: 'wrap',
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 10,
                                        flexWrap: 'wrap',
                                        minWidth: 0,
                                      }}
                                    >
                                      <span
                                        style={{
                                          fontWeight: 800,
                                          color: accentColor,
                                          fontSize: 12,
                                          background: `${accentColor}15`,
                                          padding: '3px 9px',
                                          borderRadius: 6,
                                          whiteSpace: 'nowrap',
                                        }}
                                      >
                                        {o.order_number}
                                      </span>
                                      <span
                                        style={{
                                          color: THEME.textMuted,
                                          fontSize: 12,
                                        }}
                                      >
                                        {o.table_number
                                          ? `Table ${o.table_number}`
                                          : o.guest_name
                                          ? `Room — ${o.guest_name}`
                                          : ''}
                                      </span>
                                      <span
                                        style={{
                                          color: THEME.textMain,
                                          fontWeight: 500,
                                        }}
                                      >
                                        {o.item_name} × {o.order_qty}
                                      </span>
                                    </div>
                                    <span
                                      style={{
                                        fontWeight: 800,
                                        color: accentColor,
                                        whiteSpace: 'nowrap',
                                        fontVariantNumeric: 'tabular-nums',
                                      }}
                                    >
                                      {safeNumber(o.qty_used).toFixed(3)}{' '}
                                      {row.unit}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>

        {rows.length > 0 && (
          <div
            style={{
              marginTop: 16,
              fontSize: 12,
              color: THEME.textLight,
              textAlign: 'center',
            }}
          >
            Showing consumption for{' '}
            <strong style={{ color: THEME.textMuted }}>{locationLabel}</strong>{' '}
            on <strong style={{ color: THEME.textMuted }}>{formattedDate}</strong>{' '}
            · Click an ingredient to see order breakdown
          </div>
        )}
      </div>

      <style>{`
        @keyframes consumptionSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}