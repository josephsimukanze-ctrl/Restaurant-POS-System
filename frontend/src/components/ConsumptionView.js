import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdRefresh, MdExpandMore, MdExpandLess, MdInventory2, MdWarning, MdErrorOutline } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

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
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
};

function StatCard({ icon, label, value, color, bg }) {
  return (
    <div
      style={{
        background: bg || '#fff',
        borderRadius: 14,
        padding: '16px 18px',
        flex: '1 1 0',
        minWidth: 180,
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
      <div>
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
        <div style={{ fontSize: 12.5, color: THEME.textMuted, fontWeight: 500, marginTop: 3 }}>
          {label}
        </div>
      </div>
    </div>
  );
}

export default function ConsumptionView({ location, endpoint, color }) {
  const [rows, setRows] = useState([]);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [breakdown, setBreakdown] = useState({});

  const load = () => {
    setLoading(true);
    axios
      .get(`${API}/${endpoint}/consumption?date=${date}`)
      .then((r) => setRows(r.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    setExpanded(null);
    setBreakdown({});
  }, [date]);

  const toggleExpand = async (row) => {
    if (expanded === row.id) {
      setExpanded(null);
      return;
    }
    setExpanded(row.id);
    if (!breakdown[row.id]) {
      try {
        const r = await axios.get(
          `${API}/${endpoint}/consumption/breakdown?ingredient_id=${row.id}&date=${date}`
        );
        setBreakdown((p) => ({ ...p, [row.id]: r.data }));
      } catch (_) {}
    }
  };

  const locationLabel = location.charAt(0).toUpperCase() + location.slice(1);
  const accentColor = color || THEME.primary;

  const outOfStock = rows.filter((r) => r.remaining <= 0).length;
  const runningLow = rows.filter((r) => r.remaining > 0 && r.remaining < 1).length;

  return (
    <div style={{ padding: '28px 32px', background: THEME.bgApp, minHeight: '100%', fontFamily: 'Inter, system-ui, sans-serif' }}>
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
        <div>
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
            Daily ingredient usage from orders ·{' '}
            {new Date(date).toLocaleDateString('en-GB', {
              weekday: 'long',
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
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
              cursor: 'pointer',
              color: THEME.textMain,
              fontWeight: 600,
            }}
          >
            <MdRefresh /> Refresh
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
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

      {/* Table */}
      <div
        style={{
          background: '#fff',
          borderRadius: 16,
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          border: `1px solid ${THEME.border}`,
          overflow: 'hidden',
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: THEME.textMain }}>
              {['Ingredient', 'Unit', 'Used Today', `${locationLabel} Stock Remaining`, 'Usage', ''].map(
                (label, i) => (
                  <th
                    key={i}
                    style={{
                      padding: '13px 16px',
                      textAlign: i === 2 || i === 3 ? 'right' : 'left',
                      fontSize: 11,
                      fontWeight: 700,
                      color: THEME.textLight,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                    }}
                  >
                    {label}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} style={{ padding: '48px', textAlign: 'center', color: THEME.textMuted }}>
                  Loading…
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={6} style={{ padding: '48px', textAlign: 'center', color: THEME.textMuted }}>
                  No consumption data for {date}
                </td>
              </tr>
            )}
            {rows.map((row) => {
              const total = (row.used_today || 0) + (row.remaining || 0);
              const usedPct = total > 0 ? Math.min(100, (row.used_today / total) * 100) : 0;
              const isLow = row.remaining <= 0;
              const isWarn = !isLow && row.remaining < 2;
              const isOpen = expanded === row.id;
              const orders = breakdown[row.id] || [];

              return (
                <React.Fragment key={row.id}>
                  <tr
                    onClick={() => toggleExpand(row)}
                    style={{
                      borderBottom: isOpen ? 'none' : `1px solid ${THEME.border}`,
                      background: isLow ? THEME.dangerLight : isOpen ? '#F8FAFC' : 'transparent',
                      cursor: 'pointer',
                    }}
                  >
                    <td style={{ padding: '14px 16px', fontWeight: 600, fontSize: 14 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span>{row.name}</span>
                        {isLow && (
                          <span
                            style={{
                              fontSize: 10,
                              background: THEME.dangerLight,
                              color: THEME.danger,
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
                              color: THEME.warning,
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
                    <td style={{ padding: '14px 16px', fontSize: 13, color: THEME.textMuted }}>
                      {row.unit}
                    </td>
                    <td
                      style={{
                        padding: '14px 16px',
                        fontSize: 14,
                        fontWeight: 700,
                        color: accentColor,
                        textAlign: 'right',
                      }}
                    >
                      {(row.used_today || 0).toFixed(3)}
                    </td>
                    <td
                      style={{
                        padding: '14px 16px',
                        fontSize: 14,
                        fontWeight: 700,
                        textAlign: 'right',
                        color: isLow ? THEME.danger : isWarn ? THEME.warning : THEME.textMain,
                      }}
                    >
                      {(row.remaining || 0).toFixed(3)}
                    </td>
                    <td style={{ padding: '14px 16px' }}>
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
                            width: `${usedPct}%`,
                            height: '100%',
                            background: isLow ? THEME.danger : isWarn ? THEME.warning : accentColor,
                            borderRadius: 6,
                          }}
                        />
                      </div>
                      <div style={{ fontSize: 11, color: THEME.textLight, marginTop: 4 }}>
                        {usedPct.toFixed(0)}% used
                      </div>
                    </td>
                    <td style={{ padding: '14px 16px', textAlign: 'center', color: THEME.textMuted }}>
                      {isOpen ? <MdExpandLess /> : <MdExpandMore />}
                    </td>
                  </tr>

                  {isOpen && (
                    <tr>
                      <td colSpan={6} style={{ padding: 0, background: '#F8FAFC' }}>
                        <div style={{ padding: '16px 20px 20px 32px', borderLeft: `3px solid ${accentColor}` }}>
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
                            <div style={{ padding: '12px 0', color: THEME.textMuted, fontSize: 13 }}>
                              Loading…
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
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                <span
                                  style={{
                                    fontWeight: 800,
                                    color: accentColor,
                                    fontSize: 12,
                                    background: `${accentColor}15`,
                                    padding: '3px 9px',
                                    borderRadius: 6,
                                  }}
                                >
                                  {o.order_number}
                                </span>
                                <span style={{ color: THEME.textMuted, fontSize: 12 }}>
                                  {o.table_number
                                    ? `Table ${o.table_number}`
                                    : o.guest_name
                                    ? `Room — ${o.guest_name}`
                                    : ''}
                                </span>
                                <span style={{ color: THEME.textMain, fontWeight: 500 }}>
                                  {o.item_name} × {o.order_qty}
                                </span>
                              </div>
                              <span style={{ fontWeight: 800, color: accentColor, whiteSpace: 'nowrap' }}>
                                {parseFloat(o.qty_used).toFixed(3)} {row.unit}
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

      {rows.length > 0 && (
        <div style={{ marginTop: 16, fontSize: 12, color: THEME.textLight, textAlign: 'center' }}>
          Showing consumption for <strong style={{ color: THEME.textMuted }}>{locationLabel}</strong> on{' '}
          <strong style={{ color: THEME.textMuted }}>{date}</strong> · Click an ingredient to see order breakdown
        </div>
      )}
    </div>
  );
}