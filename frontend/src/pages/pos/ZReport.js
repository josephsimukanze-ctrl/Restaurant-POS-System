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
  MdTrendingUp,
  MdShoppingCart,
  MdCalendarToday,
  MdPerson,
  MdErrorOutline,
  MdCheckCircle,
  MdSearch,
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
const CURRENCY = 'K';

const todayStr = () => {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const money = (value) =>
  `${CURRENCY}${Number(value || 0).toLocaleString('en-ZM', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const safeNumber = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const fmt = (value) => {
  if (!value) return '—';
  const d = new Date(
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(value)
      ? `${value.replace(' ', 'T')}Z`
      : value
  );
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const fmtDate = (value) => {
  if (!value) return '—';
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
};

const THEME = {
  primary: '#0F766E',
  primaryDark: '#115E59',
  textMain: '#0F172A',
  textMuted: '#64748B',
  textLight: '#94A3B8',
  bgApp: '#F1F5F9',
  border: '#E2E8F0',
  success: '#059669',
  successBg: '#ECFDF5',
  danger: '#DC2626',
  dangerBg: '#FEF2F2',
  blue: '#2563EB',
  purple: '#7C3AED',
  orange: '#D97706',
  rowAlt: '#F8FAFC',
};

const METHOD_COLOR = {
  Cash: THEME.success,
  Card: THEME.blue,
  'Mobile Money': THEME.purple,
};

const METHOD_ICON = {
  Cash: <MdLocalAtm />,
  Card: <MdCreditCard />,
  'Mobile Money': <MdPhone />,
};

const PIE_COLORS = [
  THEME.success,
  THEME.blue,
  THEME.purple,
  THEME.orange,
  THEME.danger,
];

const cardStyle = {
  background: '#fff',
  border: `1px solid ${THEME.border}`,
  borderRadius: 14,
  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
};

// Hoisted here (was at the bottom of the file)
const labelStyle = {
  display: 'block',
  fontSize: 10,
  fontWeight: 800,
  color: THEME.textMuted,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  marginBottom: 6,
};

function StatCard({ icon, label, value, sub, accent }) {
  return (
    <div
      style={{
        ...cardStyle,
        padding: '18px 20px',
        flex: '1 1 190px',
        minWidth: 0,
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 4,
          background: accent,
        }}
      />

      <div
        style={{
          width: 46,
          height: 46,
          borderRadius: 12,
          background: `${accent}15`,
          color: accent,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 23,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>

      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            fontSize: 10,
            fontWeight: 800,
            color: THEME.textMuted,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
          }}
        >
          {label}
        </div>

        <div
          style={{
            fontSize: 23,
            fontWeight: 800,
            color: accent,
            lineHeight: 1.25,
            marginTop: 3,
            overflowWrap: 'anywhere',
          }}
        >
          {value}
        </div>

        {sub && (
          <div
            style={{
              fontSize: 11,
              color: THEME.textLight,
              marginTop: 3,
            }}
          >
            {sub}
          </div>
        )}
      </div>
    </div>
  );
}

function Section({ title, children, right }) {
  return (
    <div style={{ ...cardStyle, overflow: 'hidden', minWidth: 0 }}>
      <div
        style={{
          padding: '16px 20px',
          borderBottom: `1px solid ${THEME.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <h3 style={{ margin: 0, fontSize: 15, color: THEME.textMain }}>
          {title}
        </h3>
        {right}
      </div>
      <div style={{ padding: 18 }}>{children}</div>
    </div>
  );
}

function EmptyState({ message }) {
  return (
    <div
      style={{
        minHeight: 200,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: THEME.textMuted,
        gap: 10,
        textAlign: 'center',
      }}
    >
      <MdReceipt size={38} style={{ color: THEME.textLight }} />
      <span>{message}</span>
    </div>
  );
}

export default function ZReport() {
  const { t } = useLanguage();
  const { user } = useAuth();

  const role = (user?.role || '').toLowerCase();
  const isManager = ['administrator', 'manager'].includes(role);

  const [date, setDate] = useState(todayStr());
  const [cashierId, setCashierId] = useState(
    isManager ? '' : String(user?.id || '')
  );
  const [cashiers, setCashiers] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadCashiers = useCallback(async (selectedDate) => {
    try {
      const response = await axios.get(
        `${API}/reports/cashiers`,
        { params: { from: selectedDate, to: selectedDate } }
      );

      setCashiers(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      console.error('Failed to load cashiers:', err);
      setCashiers([]);
    }
  }, []);

  const load = useCallback(async (selectedDate, selectedCashier) => {
    if (!selectedDate) return;

    setLoading(true);
    setError('');

    try {
      const params = { date: selectedDate };

      if (selectedCashier) {
        params.cashier_id = selectedCashier;
      }

      const response = await axios.get(
        `${API}/reports/z-report`,
        { params }
      );

      setData(response.data || null);
    } catch (err) {
      console.error('Failed to load Z-Report:', err);

      setError(
        err.response?.data?.error ||
        'Unable to load the Z-Report. Please check your connection and try again.'
      );

      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;

    const initialCashier = isManager ? cashierId : String(user.id || '');

    load(date, initialCashier);

    if (isManager) {
      loadCashiers(date);
    }
  }, [user, isManager, date, cashierId, load, loadCashiers]);

  const handleDateChange = (value) => {
    setDate(value);
    // Reset transient filters so a stale search doesn't hide new rows
    setSearch('');
    setStatusFilter('all');
    if (isManager) loadCashiers(value);
  };

  const handleCashierChange = (value) => {
    setCashierId(value);
  };

  const handleRefresh = () => {
    load(date, cashierId);
    if (isManager) loadCashiers(date);
  };

  const handleToday = () => {
    const today = todayStr();
    setDate(today);
    setSearch('');
    setStatusFilter('all');
    if (isManager) loadCashiers(today);
  };

  const print = async () => {
    if (!data || printing) return;

    setPrinting(true);

    try {
      const params = { date };

      if (cashierId) {
        params.cashier_id = cashierId;
      }

      await axios.post(
        `${API}/reports/z-report/print`,
        null,
        { params }
      );

      toast.success('Z-Report sent to printer');
    } catch (err) {
      toast.error(
        err.response?.data?.error || 'Failed to print Z-Report'
      );
    } finally {
      setPrinting(false);
    }
  };

  const summary = data?.summary || {};
  const orders = Array.isArray(data?.orders) ? data.orders : [];
  const payments = Array.isArray(data?.payments) ? data.payments : [];

  const closed = useMemo(
    () => orders.filter((o) => o.status === 'closed'),
    [orders]
  );

  const reversed = useMemo(
    () => orders.filter((o) => o.status === 'reversed'),
    [orders]
  );

  const paymentPieData = useMemo(
    () =>
      payments.map((p) => ({
        name: p.method || 'Other',
        value: safeNumber(p.total),
      })).filter((p) => p.value > 0),
    [payments]
  );

  const hourlyData = useMemo(() => {
    const map = {};

    orders.forEach((order) => {
      if (!order.created_at) return;

      const dateValue = new Date(
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(order.created_at)
          ? `${order.created_at.replace(' ', 'T')}Z`
          : order.created_at
      );

      if (Number.isNaN(dateValue.getTime())) return;

      const hour = dateValue.getHours();
      const key = `${String(hour).padStart(2, '0')}:00`;

      if (!map[key]) {
        map[key] = { hour: key, orders: 0, revenue: 0 };
      }

      map[key].orders += 1;

      if (order.status === 'closed') {
        map[key].revenue += safeNumber(order.total_amount);
      }
    });

    return Object.values(map).sort((a, b) =>
      a.hour.localeCompare(b.hour)
    );
  }, [orders]);

  const filteredOrders = useMemo(() => {
    // Strip a leading "#" so "  #45" and "45" behave the same
    const query = search.trim().toLowerCase().replace(/^#/, '');

    return orders.filter((order) => {
      const matchesSearch =
        !query ||
        String(order.order_number || '').toLowerCase().includes(query) ||
        String(order.guest_name || '').toLowerCase().includes(query) ||
        String(order.table_number || '').toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'closed' && order.status === 'closed') ||
        (statusFilter === 'reversed' && order.status === 'reversed');

      return matchesSearch && matchesStatus;
    });
  }, [orders, search, statusFilter]);

  const inputStyle = {
    padding: '10px 12px',
    border: `1px solid ${THEME.border}`,
    borderRadius: 9,
    fontSize: 13,
    outline: 'none',
    background: '#fff',
    color: THEME.textMain,
    minHeight: 40,
  };

  const totalRevenue = safeNumber(summary.total_revenue);
  const totalOrders = safeNumber(summary.total_orders);
  const totalReversals = safeNumber(summary.total_reversals);

  const cashierInitials = (name) => {
    const parts = String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return '?';
    return parts
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  return (
    <div
      style={{
        padding: '24px clamp(14px, 3vw, 32px)',
        background: THEME.bgApp,
        minHeight: '100%',
        fontFamily: 'Inter, system-ui, sans-serif',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div style={{ width: '100%', maxWidth: 1500, minWidth: 0 }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
            marginBottom: 22,
          }}
        >
          <div>
            <h2
              style={{
                margin: 0,
                fontSize: 25,
                fontWeight: 800,
                color: THEME.textMain,
                letterSpacing: '-0.03em',
              }}
            >
              {t('Z-Report')}
            </h2>

            <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 5 }}>
              {t('End-of-shift sales summary')}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={handleRefresh}
              disabled={loading}
              style={{
                ...inputStyle,
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                cursor: loading ? 'not-allowed' : 'pointer',
                fontWeight: 700,
              }}
            >
              <MdRefresh size={18} />
              {t('Refresh')}
            </button>

            <button
              onClick={print}
              disabled={!data || loading || printing}
              style={{
                ...inputStyle,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: THEME.primary,
                color: '#fff',
                border: 'none',
                fontWeight: 700,
                cursor: !data || loading || printing ? 'not-allowed' : 'pointer',
                opacity: !data || loading || printing ? 0.6 : 1,
              }}
            >
              <MdPrint size={18} />
              {printing ? 'Printing...' : t('Print Z-Report')}
            </button>
          </div>
        </div>

        {/* Filters */}
        <div
          style={{
            ...cardStyle,
            padding: 16,
            marginBottom: 22,
            display: 'flex',
            alignItems: 'flex-end',
            gap: 14,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <label style={labelStyle}>{t('Date')}</label>
            <input
              type="date"
              value={date}
              max={todayStr()}
              onChange={(e) => handleDateChange(e.target.value)}
              style={inputStyle}
            />
          </div>

          {isManager && (
            <div>
              <label style={labelStyle}>{t('Cashier')}</label>
              <select
                value={cashierId}
                onChange={(e) => handleCashierChange(e.target.value)}
                style={{ ...inputStyle, minWidth: 200 }}
              >
                <option value="">All Cashiers</option>
                {cashiers.map((cashier) => (
                  <option key={cashier.id} value={cashier.id}>
                    {cashier.full_name || cashier.username || `Cashier ${cashier.id}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={handleToday}
            style={{
              ...inputStyle,
              background: THEME.bgApp,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 7,
            }}
          >
            <MdCalendarToday />
            {t('Today')}
          </button>
        </div>

        {/* Loading */}
        {loading && (
          <div
            style={{
              ...cardStyle,
              padding: 35,
              marginBottom: 20,
              textAlign: 'center',
              color: THEME.textMuted,
            }}
          >
            <MdRefresh size={25} />
            <div style={{ marginTop: 8 }}>{t('Loading...')}</div>
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div
            style={{
              background: THEME.dangerBg,
              border: '1px solid #FECACA',
              borderRadius: 12,
              padding: 16,
              marginBottom: 20,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              color: THEME.danger,
            }}
          >
            <MdErrorOutline size={22} />
            <span style={{ flex: 1 }}>{error}</span>
            <button
              onClick={handleRefresh}
              style={{
                border: 'none',
                background: 'transparent',
                color: THEME.danger,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Retry
            </button>
          </div>
        )}

        {/* Report */}
        {!loading && !error && data && (
          <>
            {/* Summary */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(205px, 1fr))',
                gap: 14,
                marginBottom: 22,
              }}
            >
              <StatCard
                icon={<MdShoppingCart />}
                label={t('Total Orders')}
                value={totalOrders}
                accent={THEME.textMain}
                sub={`${closed.length} closed orders`}
              />

              <StatCard
                icon={<MdTrendingUp />}
                label={t('Net Revenue')}
                value={money(totalRevenue)}
                accent={THEME.success}
                sub="After reversals"
              />

              {payments.map((payment) => (
                <StatCard
                  key={payment.method}
                  icon={METHOD_ICON[payment.method] || <MdAttachMoney />}
                  label={payment.method || 'Other'}
                  value={money(payment.total)}
                  accent={METHOD_COLOR[payment.method] || THEME.textMuted}
                  sub={`${safeNumber(payment.count)} payment(s)`}
                />
              ))}

              {totalReversals > 0 && (
                <StatCard
                  icon={<MdWarning />}
                  label={t('Voids')}
                  value={totalReversals}
                  accent={THEME.danger}
                  sub={`${reversed.length} reversed order(s)`}
                />
              )}
            </div>

            {/* Charts */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))',
                gap: 16,
                marginBottom: 22,
              }}
            >
              <Section title="Orders & Revenue by Hour">
                {hourlyData.length ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart
                      data={hourlyData}
                      margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={THEME.border} />
                      <XAxis
                        dataKey="hour"
                        tick={{ fontSize: 11, fill: THEME.textMuted }}
                      />
                      <YAxis
                        yAxisId="orders"
                        tick={{ fontSize: 11, fill: THEME.textMuted }}
                        allowDecimals={false}
                      />
                      <YAxis
                        yAxisId="revenue"
                        orientation="right"
                        tick={{ fontSize: 10, fill: THEME.textMuted }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 10,
                          border: `1px solid ${THEME.border}`,
                        }}
                        formatter={(value, name) =>
                          name === 'Revenue'
                            ? [money(value), name]
                            : [value, name]
                        }
                      />
                      <Legend />
                      <Bar
                        yAxisId="orders"
                        dataKey="orders"
                        name="Orders"
                        fill={THEME.blue}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        yAxisId="revenue"
                        dataKey="revenue"
                        name="Revenue"
                        fill={THEME.success}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState message="No hourly order data for this date." />
                )}
              </Section>

              <Section title="Payment Breakdown">
                {paymentPieData.length ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie
                        data={paymentPieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={85}
                        innerRadius={48}
                        paddingAngle={3}
                        label={({ name, percent }) =>
                          `${name} ${(percent * 100).toFixed(0)}%`
                        }
                      >
                        {paymentPieData.map((entry, index) => (
                          <Cell
                            key={entry.name || index}
                            fill={PIE_COLORS[index % PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => [money(value), 'Payments']}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState message="No payment data for this date." />
                )}
              </Section>
            </div>

            {/* Cashier */}
            {data.cashier && (
              <div
                style={{
                  ...cardStyle,
                  padding: 18,
                  marginBottom: 22,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 20,
                  flexWrap: 'wrap',
                }}
              >
                <div
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: '50%',
                    background: THEME.primary,
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                  }}
                >
                  {cashierInitials(data.cashier.full_name)}
                </div>

                <div style={{ minWidth: 130 }}>
                  <div style={labelStyle}>{t('Cashier')}</div>
                  <strong style={{ color: THEME.textMain }}>
                    {data.cashier.full_name || 'Unknown'}
                  </strong>
                </div>

                <div style={{ minWidth: 130 }}>
                  <div style={labelStyle}>{t('Report Date')}</div>
                  <strong style={{ color: THEME.textMain }}>
                    {fmtDate(date)}
                  </strong>
                </div>

                <div style={{ minWidth: 100 }}>
                  <div style={labelStyle}>{t('Role')}</div>
                  <strong style={{ color: THEME.textMuted }}>
                    {data.cashier.role || '—'}
                  </strong>
                </div>
              </div>
            )}

            {/* Transactions */}
            <div style={{ ...cardStyle, overflow: 'hidden' }}>
              <div
                style={{
                  padding: '16px 20px',
                  borderBottom: `1px solid ${THEME.border}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, color: THEME.textMain }}>
                    Transactions
                  </h3>
                  <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 4 }}>
                    {orders.length} total · {closed.length} closed · {reversed.length} reversed
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative' }}>
                    <MdSearch
                      style={{
                        position: 'absolute',
                        left: 10,
                        top: 11,
                        color: THEME.textLight,
                      }}
                    />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search orders..."
                      style={{ ...inputStyle, paddingLeft: 32, width: 190 }}
                    />
                  </div>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="all">All statuses</option>
                    <option value="closed">Closed</option>
                    <option value="reversed">Reversed</option>
                  </select>
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table
                  style={{
                    width: '100%',
                    minWidth: 760,
                    borderCollapse: 'collapse',
                    fontSize: 13,
                  }}
                >
                  <thead>
                    <tr style={{ background: THEME.textMain }}>
                      {['Time', 'Order #', 'Location', 'Items', 'Total', 'Status'].map(
                        (heading, index) => (
                          <th
                            key={heading}
                            style={{
                              padding: '12px 16px',
                              textAlign: index >= 3 ? 'right' : 'left',
                              fontSize: 10,
                              fontWeight: 800,
                              color: '#CBD5E1',
                              textTransform: 'uppercase',
                              letterSpacing: '0.06em',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {heading}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>

                  <tbody>
                    {filteredOrders.length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          style={{
                            padding: 35,
                            textAlign: 'center',
                            color: THEME.textMuted,
                          }}
                        >
                          No matching transactions found.
                        </td>
                      </tr>
                    )}

                    {filteredOrders.map((order, index) => {
                      const isReversed = order.status === 'reversed';
                      const isClosed = order.status === 'closed';

                      const location = order.table_number
                        ? `Table ${order.table_number}`
                        : order.guest_name
                        ? `Room — ${order.guest_name}`
                        : order.type === 'room_service'
                        ? 'Room Service'
                        : '—';

                      const statusColor = isReversed
                        ? THEME.danger
                        : isClosed
                        ? THEME.success
                        : THEME.orange;

                      const statusBg = isReversed
                        ? THEME.dangerBg
                        : isClosed
                        ? THEME.successBg
                        : '#FFF7ED';

                      const hasAmount =
                        order.total_amount !== null &&
                        order.total_amount !== undefined;

                      return (
                        <tr
                          key={order.id}
                          style={{
                            borderBottom: `1px solid ${THEME.border}`,
                            background: isReversed
                              ? THEME.dangerBg
                              : index % 2 === 0
                              ? '#fff'
                              : THEME.rowAlt,
                          }}
                        >
                          <td style={{ padding: '12px 16px', color: THEME.textMuted }}>
                            {fmt(order.created_at)}
                          </td>

                          <td style={{ padding: '12px 16px', fontWeight: 700, color: THEME.textMain }}>
                            {order.order_number || '—'}
                          </td>

                          <td style={{ padding: '12px 16px', color: '#374151' }}>
                            {location}
                          </td>

                          <td style={{ padding: '12px 16px', textAlign: 'right', color: THEME.textMuted }}>
                            {safeNumber(order.item_count)}
                          </td>

                          <td
                            style={{
                              padding: '12px 16px',
                              textAlign: 'right',
                              fontWeight: 800,
                              color: isReversed ? THEME.textLight : THEME.success,
                              textDecoration: isReversed ? 'line-through' : 'none',
                            }}
                          >
                            {hasAmount ? money(order.total_amount) : '—'}
                          </td>

                          <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '4px 10px',
                                borderRadius: 20,
                                fontSize: 11,
                                fontWeight: 800,
                                background: statusBg,
                                color: statusColor,
                                textTransform: 'capitalize',
                              }}
                            >
                              {isReversed ? (
                                <MdWarning />
                              ) : isClosed ? (
                                <MdCheckCircle />
                              ) : null}
                              {order.status || 'Unknown'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  <tfoot>
                    <tr style={{ background: THEME.rowAlt, borderTop: `2px solid ${THEME.border}` }}>
                      <td
                        colSpan={4}
                        style={{
                          padding: '14px 16px',
                          fontWeight: 800,
                          color: THEME.textMain,
                        }}
                      >
                        Closed orders · {closed.length}
                      </td>

                      <td
                        style={{
                          padding: '14px 16px',
                          textAlign: 'right',
                          fontWeight: 900,
                          color: THEME.success,
                          fontSize: 15,
                        }}
                      >
                        {money(totalRevenue)}
                      </td>

                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </>
        )}

        {!loading && !error && !data && (
          <div style={{ ...cardStyle, padding: 30, textAlign: 'center', color: THEME.textMuted }}>
            No report data available for the selected date.
          </div>
        )}
      </div>
    </div>
  );
}