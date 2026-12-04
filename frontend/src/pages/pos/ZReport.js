import React, { useEffect, useState, useCallback, useMemo } from 'react';
import axios from 'axios';
import {
  MdPrint,
  MdRefresh,
  MdReceipt,
  MdAttachMoney,
  MdWarning,
  MdCreditCard,
  MdPhone,
  MdLocalAtm,
} from 'react-icons/md';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import toast from '../../utils/toast';

const API = process.env.REACT_APP_API_URL || '/api';
const todayStr = () => new Date().toISOString().slice(0, 10);

const fmt = (d) => new Date(d + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

const THEME = {
  primary:    '#0F766E',
  textMain:   '#0F172A',
  textMuted:  '#64748B',
  textLight:  '#94A3B8',
  bgApp:      '#F1F5F9',
  border:     '#E2E8F0',
  success:    '#059669',
  successBg:  '#ECFDF5',
  danger:     '#DC2626',
  dangerBg:   '#FEF2F2',
  blue:       '#2563EB',
  purple:     '#0F766E',
  rowAlt:     '#F8FAFC',
};

const METHOD_COLOR = {
  Cash:           THEME.success,
  Card:           THEME.blue,
  'Mobile Money': THEME.purple,
};

const METHOD_ICON = {
  Cash:           <MdLocalAtm />,
  Card:           <MdCreditCard />,
  'Mobile Money': <MdPhone />,
};

const PIE_COLORS = [THEME.success, THEME.blue, THEME.purple, THEME.danger];

function StatCard({ icon, label, value, sub, accent }) {
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: '18px 20px',
        flex: 1,
        minWidth: 150,
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        border: `1px solid ${THEME.border}`,
        display: 'flex',
        alignItems: 'center',
        gap: 14,
      }}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: accent }} />
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 11,
          background: `${accent}15`,
          color: accent,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 22,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 10.5,
            fontWeight: 700,
            color: THEME.textMuted,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          {label}
        </div>
        <div style={{ fontSize: 24, fontWeight: 800, color: accent, lineHeight: 1.1, marginTop: 2 }}>
          {value}
        </div>
        {sub && <div style={{ fontSize: 11, color: THEME.textLight, marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

export default function ZReport() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const isManager = user && ['Administrator', 'Manager'].includes(user.role);

  const [date, setDate] = useState(todayStr());
  const [cashierId, setCashierId] = useState(user?.id || '');
  const [cashiers, setCashiers] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    (d = date, cid = cashierId) => {
      setLoading(true);
      const params = cid ? `?date=${d}&cashier_id=${cid}` : `?date=${d}`;
      axios
        .get(`${API}/reports/z-report${params}`)
        .then((r) => setData(r.data))
        .catch(() => {})
        .finally(() => setLoading(false));
    },
    [date, cashierId]
  );

  const loadCashiers = (d) => {
    axios
      .get(`${API}/reports/cashiers?from=${d}&to=${d}`)
      .then((r) => setCashiers(r.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
    if (isManager) loadCashiers(date);
  }, []); // eslint-disable-line

  const handleDateChange = (d) => {
    setDate(d);
    load(d, cashierId);
    if (isManager) loadCashiers(d);
  };

  const handleCashierChange = (cid) => {
    setCashierId(cid);
    load(date, cid);
  };

  const print = async () => {
    if (!data) return;
    try {
      const params = cashierId ? `?date=${date}&cashier_id=${cashierId}` : `?date=${date}`;
      await axios.post(`${API}/reports/z-report/print${params}`);
      toast.success('Z-Report sent to printer');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to print Z-Report');
    }
  };

  const inputSt = {
    padding: '9px 12px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 8,
    fontSize: 13,
    outline: 'none',
    background: '#fff',
  };

  const closed = (data?.orders || []).filter((o) => o.status === 'closed');
  const reversed = (data?.orders || []).filter((o) => o.status === 'reversed');

  // Chart data
  const paymentPieData = useMemo(() => {
    if (!data?.payments) return [];
    return data.payments.map((p) => ({
      name: p.method,
      value: parseFloat(p.total || 0),
    }));
  }, [data]);

  const hourlyData = useMemo(() => {
    if (!data?.orders) return [];
    const map = {};
    data.orders.forEach((o) => {
      const hour = new Date(o.created_at + 'Z').getHours();
      const key = `${String(hour).padStart(2, '0')}:00`;
      if (!map[key]) map[key] = { hour: key, orders: 0, revenue: 0 };
      map[key].orders += 1;
      if (o.status === 'closed') map[key].revenue += parseFloat(o.total_amount || 0);
    });
    return Object.values(map).sort((a, b) => a.hour.localeCompare(b.hour));
  }, [data]);

  return (
    <div
      style={{
        padding: '28px 32px',
        background: THEME.bgApp,
        minHeight: '100%',
        fontFamily: 'Inter, system-ui, sans-serif',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div style={{ width: '100%', maxWidth: 1400 }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            marginBottom: 18,
            position: 'sticky',
            top: 0,
            zIndex: 10,
            background: THEME.bgApp,
            paddingBottom: 12,
            flexWrap: 'wrap',
            gap: 12,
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
              {t('Z-Report')}
            </h2>
            <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 3 }}>
              {t('End-of-shift sales summary')}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={() => load()}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '10px 16px',
                background: '#fff',
                border: `1px solid ${THEME.border}`,
                borderRadius: 10,
                cursor: 'pointer',
                fontSize: 13.5,
                fontWeight: 600,
                color: THEME.textMain,
              }}
            >
              <MdRefresh /> {t('Refresh')}
            </button>
            <button
              onClick={print}
              disabled={!data}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '10px 20px',
                background: THEME.primary,
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                cursor: data ? 'pointer' : 'not-allowed',
                fontSize: 13.5,
                fontWeight: 700,
                opacity: data ? 1 : 0.6,
                boxShadow: data ? '0 4px 12px rgba(15,118,110,0.25)' : 'none',
              }}
            >
              <MdPrint /> {t('Print Z-Report')}
            </button>
          </div>
        </div>

        {/* Filters */}
        <div
          style={{
            display: 'flex',
            gap: 14,
            marginBottom: 24,
            background: '#fff',
            padding: '14px 18px',
            borderRadius: 12,
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            border: `1px solid ${THEME.border}`,
            flexWrap: 'wrap',
            alignItems: 'flex-end',
          }}
        >
          <div>
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                color: THEME.textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                marginBottom: 5,
              }}
            >
              {t('Date')}
            </div>
            <input type="date" value={date} onChange={(e) => handleDateChange(e.target.value)} style={inputSt} />
          </div>
          {isManager && (
            <div>
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: THEME.textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  marginBottom: 5,
                }}
              >
                {t('Cashier')}
              </div>
              <select
                value={cashierId}
                onChange={(e) => handleCashierChange(e.target.value)}
                style={{ ...inputSt, minWidth: 180 }}
              >
                {cashiers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
                  </option>
                ))}
                {cashiers.length === 0 && (
                  <option value={user?.id}>
                    {user?.firstName} {user?.lastName}
                  </option>
                )}
              </select>
            </div>
          )}
          <button
            onClick={() => {
              const tt = todayStr();
              setDate(tt);
              load(tt, cashierId);
              if (isManager) loadCashiers(tt);
            }}
            style={{
              padding: '9px 16px',
              background: THEME.bgApp,
              border: `1px solid ${THEME.border}`,
              borderRadius: 8,
              fontSize: 12.5,
              fontWeight: 600,
              cursor: 'pointer',
              color: THEME.textMain,
            }}
          >
            {t('Today')}
          </button>
        </div>

        {loading && (
          <div style={{ padding: 40, textAlign: 'center', color: THEME.textLight }}>{t('Loading...')}</div>
        )}

        {!loading && data && (
          <>
            {/* Summary cards */}
            <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
              <StatCard
                icon={<MdReceipt />}
                label={t('Orders')}
                value={data.summary.total_orders}
                accent={THEME.textMain}
                sub={`${closed.length} closed`}
              />
              <StatCard
                icon={<MdAttachMoney />}
                label={t('Net Revenue')}
                value={`$${data.summary.total_revenue.toFixed(2)}`}
                accent={THEME.success}
                sub="After voids"
              />
              {(data.payments || []).map((p) => (
                <StatCard
                  key={p.method}
                  icon={METHOD_ICON[p.method] || <MdAttachMoney />}
                  label={p.method}
                  value={`$${parseFloat(p.total).toFixed(2)}`}
                  accent={METHOD_COLOR[p.method] || THEME.textMuted}
                  sub={`${p.count} payment${p.count !== 1 ? 's' : ''}`}
                />
              ))}
              {data.summary.total_reversals > 0 && (
                <StatCard
                  icon={<MdWarning />}
                  label={t('Voids')}
                  value={data.summary.total_reversals}
                  accent={THEME.danger}
                  sub="Reversed orders"
                />
              )}
            </div>

            {/* Charts */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 16, marginBottom: 24 }}>
              {/* Orders & Revenue by hour */}
              <div
                style={{
                  background: '#fff',
                  borderRadius: 16,
                  padding: '18px 20px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  border: `1px solid ${THEME.border}`,
                }}
              >
                <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700, color: THEME.textMain }}>
                  Orders & Revenue by Hour
                </h3>
                {hourlyData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={hourlyData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={THEME.border} />
                      <XAxis dataKey="hour" tick={{ fontSize: 11, fill: THEME.textMuted }} />
                      <YAxis yAxisId="left" tick={{ fontSize: 11, fill: THEME.textMuted }} />
                      <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: THEME.textMuted }} />
                      <Tooltip
                        contentStyle={{ borderRadius: 8, border: `1px solid ${THEME.border}` }}
                        formatter={(value, name) =>
                          name === 'revenue' ? [`$${Number(value).toFixed(2)}`, 'Revenue'] : [value, 'Orders']
                        }
                      />
                      <Legend />
                      <Bar yAxisId="left" dataKey="orders" name="Orders" fill={THEME.blue} radius={[4, 4, 0, 0]} />
                      <Bar yAxisId="right" dataKey="revenue" name="Revenue" fill={THEME.success} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: THEME.textMuted }}>
                    No hourly data
                  </div>
                )}
              </div>

              {/* Payment methods pie */}
              <div
                style={{
                  background: '#fff',
                  borderRadius: 16,
                  padding: '18px 20px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  border: `1px solid ${THEME.border}`,
                }}
              >
                <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700, color: THEME.textMain }}>
                  Cash & Payments
                </h3>
                {paymentPieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={240}>
                    <PieChart>
                      <Pie
                        data={paymentPieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      >
                        {paymentPieData.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => [`$${Number(value).toFixed(2)}`, '']} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: THEME.textMuted }}>
                    No payment data
                  </div>
                )}
              </div>
            </div>

            {/* Cashier info */}
            {data.cashier && (
              <div
                style={{
                  background: '#fff',
                  borderRadius: 12,
                  padding: '14px 20px',
                  marginBottom: 20,
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  border: `1px solid ${THEME.border}`,
                  display: 'flex',
                  gap: 28,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: '50%',
                      background: `linear-gradient(135deg, ${THEME.primary}, #115E59)`,
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 13,
                      fontWeight: 800,
                    }}
                  >
                    {(data.cashier.full_name || '?')
                      .split(' ')
                      .map((s) => s[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()}
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        color: THEME.textMuted,
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      Cashier
                    </div>
                    <div style={{ fontWeight: 700, color: THEME.textMain, fontSize: 14 }}>
                      {data.cashier.full_name}
                    </div>
                  </div>
                </div>
                <div style={{ width: 1, height: 32, background: THEME.border }} />
                <div>
                  <div
                    style={{
                      fontSize: 11,
                      color: THEME.textMuted,
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}
                  >
                    Date
                  </div>
                  <div style={{ fontWeight: 600, color: THEME.textMain, fontSize: 14 }}>{fmtDate(date)}</div>
                </div>
                <div style={{ width: 1, height: 32, background: THEME.border }} />
                <div>
                  <div
                    style={{
                      fontSize: 11,
                      color: THEME.textMuted,
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}
                  >
                    Role
                  </div>
                  <div style={{ fontWeight: 600, color: THEME.textMuted, fontSize: 13 }}>{data.cashier.role}</div>
                </div>
              </div>
            )}

            {/* Transactions */}
            <div
              style={{
                background: '#fff',
                borderRadius: 14,
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                border: `1px solid ${THEME.border}`,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  padding: '14px 20px',
                  borderBottom: `1px solid ${THEME.border}`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 15, color: THEME.textMain }}>Transactions</div>
                <div style={{ fontSize: 12, color: THEME.textMuted }}>
                  {data.orders.length} total · {closed.length} closed · {reversed.length} voided
                </div>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: THEME.textMain }}>
                    {['Time', 'Order #', 'Location', 'Items', 'Total', 'Status'].map((h, i) => (
                      <th
                        key={h}
                        style={{
                          padding: '10px 16px',
                          textAlign: i >= 3 ? 'right' : 'left',
                          fontSize: 11,
                          fontWeight: 700,
                          color: THEME.textLight,
                          letterSpacing: '0.05em',
                          textTransform: 'uppercase',
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.orders.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: THEME.textLight }}>
                        {t('No transactions for this date')}
                      </td>
                    </tr>
                  )}
                  {data.orders.map((o, i) => {
                    const isRev = o.status === 'reversed';
                    const loc = o.table_number
                      ? `Table ${o.table_number}`
                      : o.guest_name
                      ? `Room — ${o.guest_name}`
                      : '—';
                    return (
                      <tr
                        key={o.id}
                        style={{
                          borderBottom: `1px solid #F1F5F9`,
                          background: isRev ? THEME.dangerBg : i % 2 === 0 ? '#fff' : THEME.rowAlt,
                          opacity: isRev ? 0.75 : 1,
                        }}
                      >
                        <td style={{ padding: '10px 16px', color: THEME.textMuted, fontSize: 12 }}>{fmt(o.created_at)}</td>
                        <td style={{ padding: '10px 16px', fontWeight: 700, color: THEME.textMain }}>{o.order_number}</td>
                        <td style={{ padding: '10px 16px', color: '#374151' }}>{loc}</td>
                        <td style={{ padding: '10px 16px', textAlign: 'right', color: THEME.textMuted }}>{o.item_count}</td>
                        <td
                          style={{
                            padding: '10px 16px',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: isRev ? THEME.textLight : THEME.success,
                            textDecoration: isRev ? 'line-through' : 'none',
                          }}
                        >
                          ${parseFloat(o.total_amount || 0).toFixed(2)}
                        </td>
                        <td style={{ padding: '10px 16px', textAlign: 'right' }}>
                          <span
                            style={{
                              background: isRev ? THEME.dangerBg : THEME.successBg,
                              color: isRev ? THEME.danger : THEME.success,
                              padding: '3px 10px',
                              borderRadius: 20,
                              fontSize: 11,
                              fontWeight: 700,
                            }}
                          >
                            {isRev ? 'Voided' : 'Closed'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {closed.length > 0 && (
                  <tfoot>
                    <tr style={{ background: THEME.rowAlt, borderTop: `2px solid ${THEME.border}` }}>
                      <td colSpan={4} style={{ padding: '12px 16px', fontWeight: 700, color: '#374151' }}>
                        Total · {closed.length} orders
                      </td>
                      <td
                        style={{
                          padding: '12px 16px',
                          textAlign: 'right',
                          fontWeight: 800,
                          color: THEME.success,
                          fontSize: 15,
                        }}
                      >
                        ${data.summary.total_revenue.toFixed(2)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}