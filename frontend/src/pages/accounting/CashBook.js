import React, { useEffect, useState, useMemo } from 'react';
import axios from 'axios';
import {
  MdRefresh,
  MdArrowUpward,
  MdArrowDownward,
  MdEdit,
  MdSave,
  MdClose,
  MdPrint,
  MdShowChart,
} from 'react-icons/md';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { openPrint, a4, header, footer } from '../../utils/print';
import { useAuth } from '../../context/AuthContext';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';
const todayStr = () => new Date().toISOString().slice(0, 10);

const THEME = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#059669',
  successBg:    '#ECFDF5',
  successBdr:   '#A7F3D0',
  danger:       '#DC2626',
  dangerBg:     '#FEF2F2',
  dangerBdr:    '#FECACA',
  warning:      '#B45309',
  warningBg:    '#FEF3C7',
  blue:         '#2563EB',
  blueBg:       '#DBEAFE',
};

const TYPE_STYLE = {
  CR: { bg: THEME.successBg, color: THEME.success },
  PV: { bg: THEME.dangerBg, color: THEME.danger },
  AP: { bg: THEME.successBg, color: THEME.primary },
};

const PIE_COLORS = [THEME.success, THEME.danger];

function SummaryCard({ label, value, color, borderColor, icon }) {
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: '18px 22px',
        flex: 1,
        minWidth: 160,
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        border: `1px solid ${THEME.border}`,
        borderLeft: `4px solid ${borderColor}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 18, color: borderColor }}>{icon}</span>
        <span
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: THEME.textMuted,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          {label}
        </span>
      </div>
      <div style={{ fontSize: 26, fontWeight: 800, color }}>{value}</div>
    </div>
  );
}

export default function CashBook() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const canEdit = user && ['manager', 'administrator', 'admin'].includes((user.role || '').toLowerCase());

  const [data, setData] = useState(null);
  const [from, setFrom] = useState(todayStr());
  const [to, setTo] = useState(todayStr());
  const [loading, setLoading] = useState(true);
  const [editingOB, setEditingOB] = useState(false);
  const [obInput, setObInput] = useState('');
  const [savingOB, setSavingOB] = useState(false);

  const load = (f = from, toVal = to) => {
    setLoading(true);
    const params = [];
    if (f) params.push(`from=${f}`);
    if (toVal) params.push(`to=${toVal}`);
    axios
      .get(`${API}/cash-book${params.length ? '?' + params.join('&') : ''}`)
      .then((r) => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []); // eslint-disable-line

  const handleDateChange = (field, val) => {
    const next = { from, to, [field]: val };
    if (field === 'from') setFrom(val);
    else setTo(val);
    load(next.from, next.to);
  };

  const saveOB = async () => {
    const val = parseFloat(obInput);
    if (isNaN(val)) {
      toast.warning('Enter a valid number');
      return;
    }
    setSavingOB(true);
    try {
      await axios.put(`${API}/cash-book/opening-balance`, { value: val });
      toast.success('Opening balance updated');
      setEditingOB(false);
      load();
    } catch {
      toast.error('Failed to update opening balance');
    } finally {
      setSavingOB(false);
    }
  };

  const dateInputStyle = {
    padding: '8px 12px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 8,
    fontSize: 13,
    outline: 'none',
    cursor: 'pointer',
  };

  const storedOB = parseFloat(data?.stored_opening || 0);
  const ob = parseFloat(data?.opening_balance || 0);
  const totalIn = parseFloat(data?.total_in || 0);
  const totalOut = parseFloat(data?.total_out || 0);
  const balance = parseFloat(data?.current_balance || 0);

  const chartData = useMemo(() => {
    if (!data?.entries?.length) return [];
    const map = {};
    let running = ob;

    data.entries.forEach((e) => {
      const day = e.date;
      if (!map[day]) map[day] = { date: day, cashIn: 0, cashOut: 0, balance: 0 };
      const inAmt = parseFloat(e.receipt_amount || 0);
      const outAmt = parseFloat(e.payment_amount || 0);
      map[day].cashIn += inAmt;
      map[day].cashOut += outAmt;
      running += inAmt - outAmt;
      map[day].balance = running;
    });

    return Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
  }, [data, ob]);

  const pieData = useMemo(
    () => [
      { name: 'Cash In', value: totalIn },
      { name: 'Cash Out', value: totalOut },
    ].filter((d) => d.value > 0),
    [totalIn, totalOut]
  );

  const hasEntries = data?.entries?.length > 0;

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
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 16,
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
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain }}>{t('Cash Book')}</h2>
            <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 4 }}>
              {t('Auto-generated from Cash Receipts, Payment Vouchers & AP Payments')}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={() => {
                if (!data) return;
                const fmt = (v) => parseFloat(v || 0).toFixed(2);
                const tRows = (data.entries || [])
                  .map((e, i) => {
                    const ts = { CR: THEME.success, PV: THEME.danger, AP: THEME.primary }[e.type] || '#374151';
                    return `<tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
                <td>${e.date}</td><td>${e.description}</td><td style="font-size:9px;color:#9ca3af">${e.ref}</td>
                <td style="text-align:center;font-weight:700;color:${ts}">${e.type}</td>
                <td style="text-align:right;color:${THEME.success}">${
                      parseFloat(e.receipt_amount) > 0 ? '$' + fmt(e.receipt_amount) : ''
                    }</td>
                <td style="text-align:right;color:${THEME.danger}">${
                      parseFloat(e.payment_amount) > 0 ? '$' + fmt(e.payment_amount) : ''
                    }</td>
                <td style="text-align:right;font-weight:600">$${fmt(e.balance)}</td>
              </tr>`;
                  })
                  .join('');
                openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
              ${header('Cash Book', 'Accounting', `${from} — ${to}`)}
              <div class="stats" style="grid-template-columns:repeat(4,1fr)">
                <div class="stat"><div class="stat-lbl">Opening Balance</div><div class="stat-val" style="color:${THEME.blue}">$${fmt(ob)}</div></div>
                <div class="stat"><div class="stat-lbl">Total In (CR)</div><div class="stat-val" style="color:${THEME.success}">$${fmt(totalIn)}</div></div>
                <div class="stat"><div class="stat-lbl">Total Out (PV+AP)</div><div class="stat-val" style="color:${THEME.danger}">$${fmt(totalOut)}</div></div>
                <div class="stat"><div class="stat-lbl">Current Balance</div><div class="stat-val" style="color:${
                  balance >= 0 ? THEME.success : THEME.danger
                }">$${fmt(balance)}</div></div>
              </div>
              <table><thead><tr><th>Date</th><th>Description</th><th>Reference</th><th style="text-align:center">Type</th><th style="text-align:right">Cash In</th><th style="text-align:right">Cash Out</th><th style="text-align:right">Balance</th></tr></thead>
              <tbody><tr style="background:#EFF6FF"><td>—</td><td style="font-weight:700">Opening Balance</td><td style="font-size:9px">OB</td><td style="text-align:center;font-weight:700;color:${THEME.blue}">OB</td><td style="text-align:right;font-weight:700;color:${THEME.blue}">$${fmt(ob)}</td><td></td><td style="text-align:right;font-weight:700">$${fmt(ob)}</td></tr>${tRows}</tbody>
              <tfoot><tr class="tot"><td colspan="4">TOTALS · ${(data.entries || []).length} entries</td><td style="text-align:right;color:${THEME.success}">$${fmt(totalIn)}</td><td style="text-align:right;color:${THEME.danger}">$${fmt(totalOut)}</td><td style="text-align:right">$${fmt(balance)}</td></tr></tfoot>
              </table>${footer()}</body></html>`);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '9px 16px',
                background: '#fff',
                border: `1px solid ${THEME.border}`,
                borderRadius: 10,
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 600,
                color: THEME.textMain,
              }}
            >
              <MdPrint /> {t('Print')}
            </button>
            <button
              onClick={() => load()}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '9px 16px',
                background: '#fff',
                border: `1px solid ${THEME.border}`,
                borderRadius: 10,
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 600,
                color: THEME.textMain,
              }}
            >
              <MdRefresh /> {t('Refresh')}
            </button>
          </div>
        </div>

        {/* Date filter */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            marginBottom: 24,
            background: '#fff',
            padding: '14px 18px',
            borderRadius: 12,
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            border: `1px solid ${THEME.border}`,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: THEME.textMuted }}>{t('Date:')}</span>
          <input
            type="date"
            value={from}
            onChange={(e) => handleDateChange('from', e.target.value)}
            style={dateInputStyle}
          />
          <span style={{ color: THEME.textLight }}>{t('to')}</span>
          <input type="date" value={to} onChange={(e) => handleDateChange('to', e.target.value)} style={dateInputStyle} />
          <button
            onClick={() => {
              setFrom('');
              setTo('');
              load('', '');
            }}
            style={{
              padding: '8px 14px',
              background: THEME.warningBg,
              border: 'none',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              color: THEME.warning,
            }}
          >
            {t('Clear')}
          </button>
        </div>

        {loading && (
          <div style={{ padding: 40, textAlign: 'center', color: THEME.textLight }}>{t('Loading...')}</div>
        )}

        {!loading && data && (
          <>
            {/* Summary cards */}
            <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
              <div
                style={{
                  background: '#fff',
                  borderRadius: 14,
                  padding: '18px 22px',
                  flex: 1,
                  minWidth: 180,
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  border: `1px solid ${THEME.border}`,
                  borderLeft: `4px solid ${THEME.primary}`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <div style={{ flex: 1 }}>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: THEME.textMuted,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                      }}
                    >
                      {t('Opening Balance')}
                    </span>
                    {ob !== storedOB && (
                      <div style={{ fontSize: 10, color: THEME.textLight, marginTop: 2 }}>
                        Stored: ${storedOB.toFixed(2)} + prior transactions
                      </div>
                    )}
                  </div>
                  {canEdit && !editingOB && !from && !to && (
                    <button
                      onClick={() => {
                        setObInput(String(storedOB));
                        setEditingOB(true);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: THEME.textMuted,
                        cursor: 'pointer',
                        fontSize: 16,
                        padding: 2,
                      }}
                    >
                      <MdEdit />
                    </button>
                  )}
                </div>
                {editingOB ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 700, color: THEME.primary }}>$</span>
                    <input
                      type="number"
                      step="0.01"
                      value={obInput}
                      onChange={(e) => setObInput(e.target.value)}
                      autoFocus
                      style={{
                        flex: 1,
                        padding: '6px 8px',
                        border: `1.5px solid ${THEME.primary}`,
                        borderRadius: 8,
                        fontSize: 16,
                        fontWeight: 700,
                        outline: 'none',
                        width: 100,
                      }}
                    />
                    <button
                      onClick={saveOB}
                      disabled={savingOB}
                      style={{ background: 'none', border: 'none', color: THEME.success, cursor: 'pointer', fontSize: 20 }}
                    >
                      <MdSave />
                    </button>
                    <button
                      onClick={() => setEditingOB(false)}
                      style={{ background: 'none', border: 'none', color: THEME.danger, cursor: 'pointer', fontSize: 20 }}
                    >
                      <MdClose />
                    </button>
                  </div>
                ) : (
                  <div style={{ fontSize: 26, fontWeight: 800, color: THEME.primary }}>${ob.toFixed(2)}</div>
                )}
              </div>

              <SummaryCard
                label={t('Total In (CR)')}
                value={`$${totalIn.toFixed(2)}`}
                color={THEME.success}
                borderColor={THEME.success}
                icon={<MdArrowUpward />}
              />
              <SummaryCard
                label={t('Total Out (PV+AP)')}
                value={`$${totalOut.toFixed(2)}`}
                color={THEME.danger}
                borderColor={THEME.danger}
                icon={<MdArrowDownward />}
              />

              <div
                style={{
                  background: balance >= 0 ? THEME.successBg : THEME.dangerBg,
                  borderRadius: 14,
                  padding: '18px 22px',
                  flex: 1,
                  minWidth: 160,
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  border: `1px solid ${balance >= 0 ? THEME.successBdr : THEME.dangerBdr}`,
                  borderLeft: `4px solid ${balance >= 0 ? THEME.success : THEME.danger}`,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: THEME.textMuted,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: 8,
                  }}
                >
                  {t('Current Balance')}
                </div>
                <div style={{ fontSize: 26, fontWeight: 800, color: balance >= 0 ? THEME.success : THEME.danger }}>
                  {balance >= 0 ? '' : '-'}${Math.abs(balance).toFixed(2)}
                </div>
                <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 4 }}>{t('OB + In − Out')}</div>
              </div>
            </div>

            {/* Charts */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 16, marginBottom: 24 }}>
              {/* Cash Flow Trend */}
              <div
                style={{
                  background: '#fff',
                  borderRadius: 16,
                  padding: '20px 24px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  border: `1px solid ${THEME.border}`,
                }}
              >
                <h3
                  style={{
                    margin: '0 0 16px',
                    fontSize: 16,
                    fontWeight: 700,
                    color: THEME.textMain,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <MdShowChart style={{ color: THEME.primary }} /> Cash Flow Trend
                </h3>
                {hasEntries && chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={THEME.border} />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: THEME.textMuted }} />
                      <YAxis tick={{ fontSize: 12, fill: THEME.textMuted }} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 10,
                          border: `1px solid ${THEME.border}`,
                          boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                        }}
                        formatter={(value) => [`$${Number(value).toFixed(2)}`, '']}
                      />
                      <Legend />
                      <Bar dataKey="cashIn" name="Cash In" fill={THEME.success} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="cashOut" name="Cash Out" fill={THEME.danger} radius={[4, 4, 0, 0]} />
                      <Line
                        type="monotone"
                        dataKey="balance"
                        name="Running Balance"
                        stroke={THEME.primary}
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                        activeDot={{ r: 5 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div
                    style={{
                      height: 220,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: THEME.textMuted,
                      background: THEME.bgApp,
                      borderRadius: 12,
                      border: `1px dashed ${THEME.border}`,
                    }}
                  >
                    <MdShowChart size={48} style={{ opacity: 0.3, marginBottom: 12 }} />
                    <div style={{ fontSize: 15, fontWeight: 600 }}>No transactions in this period</div>
                    <div style={{ fontSize: 13, marginTop: 4 }}>Cash flow chart will appear once there is activity</div>
                  </div>
                )}
              </div>

              {/* Cash In vs Out pie */}
              <div
                style={{
                  background: '#fff',
                  borderRadius: 16,
                  padding: '20px 24px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  border: `1px solid ${THEME.border}`,
                }}
              >
                <h3 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700, color: THEME.textMain }}>
                  Cash In vs Cash Out
                </h3>
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={90}
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      >
                        {pieData.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => [`$${Number(value).toFixed(2)}`, '']} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div
                    style={{
                      height: 220,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: THEME.textMuted,
                    }}
                  >
                    No cash movement
                  </div>
                )}
              </div>
            </div>

            {/* Transaction table */}
            <div
              style={{
                background: '#fff',
                borderRadius: 16,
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
                <div style={{ fontWeight: 700, fontSize: 15, color: THEME.textMain }}>{t('Transactions')}</div>
                <div style={{ fontSize: 12, color: THEME.textMuted }}>
                  {(data.entries || []).length} {t('entries')}
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: THEME.textMain }}>
                      {[t('Date'), t('Description'), t('Reference'), t('Type'), t('Cash In'), t('Cash Out'), t('Balance')].map(
                        (h, i) => (
                          <th
                            key={h}
                            style={{
                              padding: '11px 14px',
                              textAlign: i >= 4 ? 'right' : 'left',
                              fontSize: 11,
                              fontWeight: 700,
                              color: THEME.textLight,
                              letterSpacing: '0.05em',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {h}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ background: THEME.blueBg, borderBottom: `1px solid ${THEME.border}` }}>
                      <td style={{ padding: '10px 14px', color: THEME.textMuted }}>—</td>
                      <td style={{ padding: '10px 14px', fontWeight: 700, color: THEME.textMain }}>
                        {t('Opening Balance')}
                      </td>
                      <td style={{ padding: '10px 14px', color: THEME.textLight, fontSize: 11 }}>OB</td>
                      <td style={{ padding: '10px 14px' }}>
                        <span
                          style={{
                            background: THEME.blueBg,
                            color: THEME.blue,
                            padding: '2px 9px',
                            borderRadius: 20,
                            fontSize: 11,
                            fontWeight: 700,
                            border: '1px solid #BFDBFE',
                          }}
                        >
                          OB
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: THEME.blue }}>
                        ${ob.toFixed(2)}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right' }}></td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: THEME.blue }}>
                        ${ob.toFixed(2)}
                      </td>
                    </tr>

                    {!hasEntries && (
                      <tr>
                        <td colSpan={7} style={{ padding: '40px', textAlign: 'center', color: THEME.textMuted }}>
                          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>No transactions for selected period</div>
                          <div style={{ fontSize: 13 }}>Try a different date range or record some receipts / payments</div>
                        </td>
                      </tr>
                    )}

                    {(data.entries || []).map((e, i) => {
                      const ts = TYPE_STYLE[e.type] || TYPE_STYLE.CR;
                      return (
                        <tr
                          key={i}
                          style={{
                            borderBottom: '1px solid #F1F5F9',
                            background: i % 2 === 0 ? '#fff' : '#F8FAFC',
                          }}
                        >
                          <td style={{ padding: '10px 14px', color: '#475569', whiteSpace: 'nowrap' }}>{e.date}</td>
                          <td style={{ padding: '10px 14px', fontWeight: 500, color: '#1E293B' }}>{e.description}</td>
                          <td style={{ padding: '10px 14px', color: THEME.textLight, fontSize: 11 }}>{e.ref}</td>
                          <td style={{ padding: '10px 14px' }}>
                            <span
                              style={{
                                background: ts.bg,
                                color: ts.color,
                                padding: '2px 9px',
                                borderRadius: 20,
                                fontSize: 11,
                                fontWeight: 700,
                              }}
                            >
                              {e.type}
                            </span>
                          </td>
                          <td
                            style={{
                              padding: '10px 14px',
                              textAlign: 'right',
                              color: THEME.success,
                              fontWeight: parseFloat(e.receipt_amount) > 0 ? 600 : 400,
                            }}
                          >
                            {parseFloat(e.receipt_amount) > 0 ? `$${parseFloat(e.receipt_amount).toFixed(2)}` : ''}
                          </td>
                          <td
                            style={{
                              padding: '10px 14px',
                              textAlign: 'right',
                              color: e.type === 'AP' ? THEME.primary : THEME.danger,
                              fontWeight: parseFloat(e.payment_amount) > 0 ? 600 : 400,
                            }}
                          >
                            {parseFloat(e.payment_amount) > 0 ? `$${parseFloat(e.payment_amount).toFixed(2)}` : ''}
                          </td>
                          <td
                            style={{
                              padding: '10px 14px',
                              textAlign: 'right',
                              fontWeight: 700,
                              color: parseFloat(e.balance) >= 0 ? THEME.textMain : THEME.danger,
                            }}
                          >
                            ${parseFloat(e.balance).toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  {hasEntries && (
                    <tfoot>
                      <tr style={{ background: '#F8FAFC', borderTop: `2px solid ${THEME.border}` }}>
                        <td
                          colSpan={4}
                          style={{ padding: '12px 14px', fontWeight: 700, color: '#374151', fontSize: 13 }}
                        >
                          TOTALS · {data.entries.length} entries
                        </td>
                        <td
                          style={{
                            padding: '12px 14px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: THEME.success,
                            fontSize: 15,
                          }}
                        >
                          ${totalIn.toFixed(2)}
                        </td>
                        <td
                          style={{
                            padding: '12px 14px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: THEME.danger,
                            fontSize: 15,
                          }}
                        >
                          ${totalOut.toFixed(2)}
                        </td>
                        <td
                          style={{
                            padding: '12px 14px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: balance >= 0 ? THEME.success : THEME.danger,
                            fontSize: 15,
                          }}
                        >
                          ${balance.toFixed(2)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}