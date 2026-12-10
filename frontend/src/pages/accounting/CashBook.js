
import React, { useEffect, useState, useMemo } from 'react';
import axios from 'axios';
import {
  MdRefresh, MdArrowUpward, MdArrowDownward, MdEdit, MdSave, MdClose,
  MdPrint, MdShowChart, MdAttachMoney,
} from 'react-icons/md';
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, PieChart, Pie, Cell,
} from 'recharts';
import { openPrint, a4, header, footer } from '../../utils/print';
import { useAuth } from '../../context/AuthContext';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';
const CURRENCY = 'K';

const money = (value) =>
  `${CURRENCY}${(Number.parseFloat(value) || 0).toFixed(2)}`;

const todayStr = () => new Date().toISOString().slice(0, 10);

// ── UNIFIED PALETTE ─────────────────────────────────────────────────────
const C = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  bgRow:        '#F8FAFC',
  border:       '#E2E8F0',
  borderSoft:   '#F1F5F9',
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
  blueBdr:      '#BFDBFE',
};

const TYPE_STYLE = {
  CR: { bg: C.successBg, color: C.success },
  PV: { bg: C.dangerBg, color: C.danger },
  AP: { bg: C.successBg, color: C.primary },
};

const PIE_COLORS = [C.success, C.danger];

// ── SHARED STYLES ───────────────────────────────────────────────────────
const btnGhost = {
  display: 'flex', alignItems: 'center', gap: 6,
  background: '#fff', border: `1.5px solid ${C.border}`,
  borderRadius: 10, padding: '0 16px', height: 40,
  fontSize: 13.5, fontWeight: 600, color: C.textMain,
  cursor: 'pointer', transition: 'background 0.15s',
};

const btnPrimary = {
  ...btnGhost,
  background: C.primary, borderColor: C.primary,
  color: '#fff', fontWeight: 700,
  boxShadow: '0 4px 12px rgba(15,118,110,0.25)',
};

const ctlSt = {
  height: 40, boxSizing: 'border-box',
  padding: '0 14px', border: `1.5px solid ${C.border}`,
  borderRadius: 10, fontSize: 13.5, outline: 'none',
  background: '#fff', color: C.textMain, fontFamily: 'inherit',
};

const pageSt = {
  padding: '28px 32px', background: C.bgApp, minHeight: '100%',
  fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
};

const tableWrap = {
  background: '#fff', borderRadius: 16,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  border: `1px solid ${C.border}`, overflow: 'hidden',
};

const chartCard = {
  background: '#fff', borderRadius: 16, padding: '20px 22px',
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  border: `1px solid ${C.border}`, minWidth: 0,
};

// Column widths — 7 columns
const COLS = {
  date:    110,
  desc:    'auto',
  ref:     140,
  type:    80,
  in:      120,
  out:     120,
  balance: 130,
};

// ── UI PIECES ───────────────────────────────────────────────────────────
function StatCard({ icon, label, value, sub, color, extra }) {
  return (
    <div style={{
      background: '#fff', borderRadius: 14, padding: '16px 18px',
      flex: '1 1 0', minWidth: 185,
      border: `1px solid ${C.border}`,
      boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
      display: 'flex', alignItems: 'center', gap: 14,
      position: 'relative', overflow: 'hidden',
    }}>
      <div style={{
        position: 'absolute', left: 0, top: 0, bottom: 0,
        width: 4, background: color,
      }} />

      <div style={{
        width: 42, height: 42, borderRadius: 12,
        background: `${color}15`, color,
        display: 'flex', alignItems: 'center',
        justifyContent: 'center',
        fontSize: 20, flexShrink: 0,
      }}>
        {icon}
      </div>

      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{
          fontSize: 21, fontWeight: 800, color,
          lineHeight: 1.15, fontVariantNumeric: 'tabular-nums',
        }}>
          {value}
        </div>

        <div style={{
          fontSize: 12, color: C.textMuted,
          fontWeight: 500, marginTop: 2,
        }}>
          {label}
        </div>

        {sub && (
          <div style={{ fontSize: 11, color: C.textLight, marginTop: 2 }}>
            {sub}
          </div>
        )}
      </div>

      {extra}
    </div>
  );
}

// ── CHART TOOLTIP ───────────────────────────────────────────────────────
function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;

  return (
    <div style={{
      background: '#fff',
      borderRadius: 10,
      border: `1px solid ${C.border}`,
      boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
      padding: '10px 14px',
      fontSize: 12,
    }}>
      <div style={{
        fontWeight: 700,
        color: C.textMain,
        marginBottom: 6,
      }}>
        {label}
      </div>

      {payload.map((p, i) => (
        <div key={i} style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 16,
          marginTop: 3,
        }}>
          <span style={{
            color: C.textMuted,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}>
            <span style={{
              width: 8,
              height: 8,
              borderRadius: 2,
              background: p.color,
            }} />
            {p.name}
          </span>

          <span style={{
            fontWeight: 700,
            color: C.textMain,
            fontVariantNumeric: 'tabular-nums',
          }}>
            {money(p.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── MAIN CASH BOOK ──────────────────────────────────────────────────────
export default function CashBook() {
  const { t } = useLanguage();
  const { user } = useAuth();

  const canEdit = user &&
    ['manager', 'administrator', 'admin'].includes(
      (user.role || '').toLowerCase()
    );

  const [data, setData] = useState(null);
  const [from, setFrom] = useState(todayStr());
  const [to, setTo] = useState(todayStr());
  const [loading, setLoading] = useState(true);
  const [editingOB, setEditingOB] = useState(false);
  const [obInput, setObInput] = useState('');
  const [savingOB, setSavingOB] = useState(false);

  // ── Load cash book ───────────────────────────────────────────────────
  const load = (f = from, toVal = to) => {
    setLoading(true);

    const params = [];
    if (f) params.push(`from=${f}`);
    if (toVal) params.push(`to=${toVal}`);

    axios.get(
      `${API}/cash-book${params.length ? '?' + params.join('&') : ''}`
    )
      .then((r) => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []); // eslint-disable-line

  // ── Date filter ──────────────────────────────────────────────────────
  const handleDateChange = (field, val) => {
    const next = { from, to, [field]: val };

    if (field === 'from') setFrom(val);
    else setTo(val);

    load(next.from, next.to);
  };

  // ── Save opening balance ─────────────────────────────────────────────
  const saveOB = async () => {
    const val = parseFloat(obInput);

    if (isNaN(val)) {
      toast.warning('Enter a valid number');
      return;
    }

    setSavingOB(true);

    try {
      await axios.put(`${API}/cash-book/opening-balance`, {
        value: val,
      });

      toast.success('Opening balance updated');
      setEditingOB(false);
      load();
    } catch {
      toast.error('Failed to update opening balance');
    } finally {
      setSavingOB(false);
    }
  };

  // ── Financial values ─────────────────────────────────────────────────
  const storedOB = parseFloat(data?.stored_opening || 0);
  const ob = parseFloat(data?.opening_balance || 0);
  const totalIn = parseFloat(data?.total_in || 0);
  const totalOut = parseFloat(data?.total_out || 0);
  const balance = parseFloat(data?.current_balance || 0);

  // ── Chart data ───────────────────────────────────────────────────────
  const chartData = useMemo(() => {
    if (!data?.entries?.length) return [];

    const map = {};
    let running = ob;

    data.entries.forEach((e) => {
      const day = e.date;

      if (!map[day]) {
        map[day] = {
          date: day,
          cashIn: 0,
          cashOut: 0,
          balance: 0,
        };
      }

      const inAmt = parseFloat(e.receipt_amount || 0);
      const outAmt = parseFloat(e.payment_amount || 0);

      map[day].cashIn += inAmt;
      map[day].cashOut += outAmt;

      running += inAmt - outAmt;
      map[day].balance = running;
    });

    return Object.values(map).sort(
      (a, b) => a.date.localeCompare(b.date)
    );
  }, [data, ob]);

  const pieData = useMemo(
    () => [
      { name: 'Cash In', value: totalIn },
      { name: 'Cash Out', value: totalOut },
    ].filter((d) => d.value > 0),
    [totalIn, totalOut]
  );

  const hasEntries = data?.entries?.length > 0;

  // ── Print report ─────────────────────────────────────────────────────
  const handlePrint = () => {
    if (!data) return;

    const fmt = (v) => money(v);

    const tRows = (data.entries || []).map((e, i) => {
      const ts = {
        CR: C.success,
        PV: C.danger,
        AP: C.primary,
      }[e.type] || '#374151';

      return `<tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
        <td>${e.date}</td>
        <td>${e.description}</td>
        <td style="font-size:9px;color:#9ca3af">${e.ref}</td>
        <td style="text-align:center;font-weight:700;color:${ts}">${e.type}</td>
        <td style="text-align:right;color:${C.success}">${parseFloat(e.receipt_amount) > 0 ? fmt(e.receipt_amount) : ''}</td>
        <td style="text-align:right;color:${C.danger}">${parseFloat(e.payment_amount) > 0 ? fmt(e.payment_amount) : ''}</td>
        <td style="text-align:right;font-weight:600">${fmt(e.balance)}</td>
      </tr>`;
    }).join('');

    openPrint(`<!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>${a4}</style>
      </head>
      <body>
        ${header('Cash Book', 'Accounting', `${from} — ${to}`)}

        <div class="stats" style="grid-template-columns:repeat(4,1fr)">
          <div class="stat">
            <div class="stat-lbl">Opening Balance</div>
            <div class="stat-val" style="color:${C.blue}">${fmt(ob)}</div>
          </div>

          <div class="stat">
            <div class="stat-lbl">Total In (CR)</div>
            <div class="stat-val" style="color:${C.success}">${fmt(totalIn)}</div>
          </div>

          <div class="stat">
            <div class="stat-lbl">Total Out (PV+AP)</div>
            <div class="stat-val" style="color:${C.danger}">${fmt(totalOut)}</div>
          </div>

          <div class="stat">
            <div class="stat-lbl">Current Balance</div>
            <div class="stat-val" style="color:${balance >= 0 ? C.success : C.danger}">${fmt(balance)}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Description</th>
              <th>Reference</th>
              <th style="text-align:center">Type</th>
              <th style="text-align:right">Cash In</th>
              <th style="text-align:right">Cash Out</th>
              <th style="text-align:right">Balance</th>
            </tr>
          </thead>

          <tbody>
            <tr style="background:#EFF6FF">
              <td>—</td>
              <td style="font-weight:700">Opening Balance</td>
              <td style="font-size:9px">OB</td>
              <td style="text-align:center;font-weight:700;color:${C.blue}">OB</td>
              <td style="text-align:right;font-weight:700;color:${C.blue}">${fmt(ob)}</td>
              <td></td>
              <td style="text-align:right;font-weight:700">${fmt(ob)}</td>
            </tr>
            ${tRows}
          </tbody>

          <tfoot>
            <tr class="tot">
              <td colspan="4">TOTALS · ${(data.entries || []).length} entries</td>
              <td style="text-align:right;color:${C.success}">${fmt(totalIn)}</td>
              <td style="text-align:right;color:${C.danger}">${fmt(totalOut)}</td>
              <td style="text-align:right">${fmt(balance)}</td>
            </tr>
          </tfoot>
        </table>

        ${footer()}
      </body>
      </html>`);
  };

  return (
    <div style={pageSt}>

      {/* ── Sticky header ─────────────────────────────────────────── */}
      <div style={{
        position: 'sticky',
        top: 0,
        zIndex: 10,
        background: C.bgApp,
        paddingBottom: 12,
        marginBottom: 20,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
      }}>
        <div>
          <h2 style={{
            margin: 0,
            fontSize: 24,
            fontWeight: 800,
            color: C.textMain,
            letterSpacing: '-0.02em',
          }}>
            {t('Cash Book')}
          </h2>

          <div style={{
            fontSize: 13,
            color: C.textMuted,
            marginTop: 4,
          }}>
            {t('Auto-generated from Cash Receipts, Payment Vouchers & AP Payments')}
          </div>
        </div>

        <div style={{
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
        }}>
          <button onClick={handlePrint} style={btnGhost}>
            <MdPrint size={15} /> {t('Print')}
          </button>

          <button onClick={() => load()} style={btnGhost}>
            <MdRefresh size={15} /> {t('Refresh')}
          </button>
        </div>
      </div>

      {/* ── Date filter ───────────────────────────────────────────── */}
      <div style={{
        background: '#fff',
        border: `1px solid ${C.border}`,
        borderRadius: 12,
        padding: '12px 14px',
        marginBottom: 20,
        display: 'flex',
        gap: 10,
        alignItems: 'center',
        flexWrap: 'wrap',
      }}>
        <span style={{
          fontSize: 13,
          fontWeight: 600,
          color: C.textMuted,
        }}>
          {t('Date:')}
        </span>

        <input
          type="date"
          value={from}
          onChange={(e) => handleDateChange('from', e.target.value)}
          style={ctlSt}
        />

        <span style={{ color: C.textLight, fontSize: 13 }}>
          {t('to')}
        </span>

        <input
          type="date"
          value={to}
          onChange={(e) => handleDateChange('to', e.target.value)}
          style={ctlSt}
        />

        <button
          onClick={() => {
            setFrom('');
            setTo('');
            load('', '');
          }}
          style={btnGhost}
        >
          {t('Clear')}
        </button>
      </div>

      {loading && (
        <div style={{
          padding: 40,
          textAlign: 'center',
          color: C.textMuted,
        }}>
          {t('Loading...')}
        </div>
      )}

      {!loading && data && (
        <>
          {/* ── Summary cards ────────────────────────────────────── */}
          <div style={{
            display: 'flex',
            gap: 14,
            marginBottom: 24,
            flexWrap: 'wrap',
          }}>

            <StatCard
              icon={<MdAttachMoney />}
              label={t('Opening Balance')}
              value={editingOB ? null : money(ob)}
              color={C.primary}
              sub={ob !== storedOB ? `Stored: ${money(storedOB)} + prior` : null}
              extra={canEdit && !editingOB && !from && !to && (
                <button
                  onClick={() => {
                    setObInput(String(storedOB));
                    setEditingOB(true);
                  }}
                  title="Edit opening balance"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: C.textMuted,
                    cursor: 'pointer',
                    fontSize: 16,
                    padding: 4,
                    borderRadius: 6,
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = C.bgApp}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                >
                  <MdEdit />
                </button>
              )}
            />

            {editingOB && (
              <div style={{
                background: '#fff',
                borderRadius: 14,
                padding: '16px 18px',
                flex: '1 1 0',
                minWidth: 185,
                border: `1px solid ${C.border}`,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
              }}>
                <span style={{
                  fontWeight: 700,
                  color: C.primary,
                }}>
                  {CURRENCY}
                </span>

                <input
                  type="number"
                  step="0.01"
                  value={obInput}
                  onChange={(e) => setObInput(e.target.value)}
                  autoFocus
                  style={{
                    flex: 1,
                    padding: '8px 10px',
                    border: `1.5px solid ${C.primary}`,
                    borderRadius: 8,
                    fontSize: 15,
                    fontWeight: 700,
                    outline: 'none',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                />

                <button
                  onClick={saveOB}
                  disabled={savingOB}
                  style={{
                    background: C.successBg,
                    border: 'none',
                    color: C.success,
                    cursor: 'pointer',
                    fontSize: 18,
                    padding: 6,
                    borderRadius: 6,
                  }}
                >
                  <MdSave />
                </button>

                <button
                  onClick={() => setEditingOB(false)}
                  style={{
                    background: C.dangerBg,
                    border: 'none',
                    color: C.danger,
                    cursor: 'pointer',
                    fontSize: 18,
                    padding: 6,
                    borderRadius: 6,
                  }}
                >
                  <MdClose />
                </button>
              </div>
            )}

            <StatCard
              icon={<MdArrowUpward />}
              label={t('Total In (CR)')}
              value={money(totalIn)}
              color={C.success}
              sub={hasEntries ? `across ${data.entries.length} entries` : null}
            />

            <StatCard
              icon={<MdArrowDownward />}
              label={t('Total Out (PV+AP)')}
              value={money(totalOut)}
              color={C.danger}
            />

            <StatCard
              icon={<MdAttachMoney />}
              label={t('Current Balance')}
              value={`${balance >= 0 ? '' : '-'}${money(Math.abs(balance))}`}
              color={balance >= 0 ? C.success : C.danger}
              sub={t('OB + In − Out')}
            />
          </div>

          {/* ── Charts ─────────────────────────────────────────────── */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1.6fr 1fr',
            gap: 20,
            marginBottom: 24,
          }}>

            {/* Cash Flow Trend */}
            <div style={chartCard}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 18,
              }}>
                <div style={{
                  width: 4,
                  height: 16,
                  background: C.primary,
                  borderRadius: 2,
                }} />

                <div style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: C.textMain,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}>
                  Cash Flow Trend
                </div>
              </div>

              {hasEntries && chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <ComposedChart
                    data={chartData}
                    margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={C.borderSoft}
                      vertical={false}
                    />

                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: C.textMuted }}
                      axisLine={false}
                      tickLine={false}
                      dy={8}
                    />

                    <YAxis
                      tick={{ fontSize: 11, fill: C.textMuted }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${CURRENCY}${v}`}
                      width={60}
                    />

                    <Tooltip
                      content={<CustomTooltip />}
                      cursor={{ fill: 'rgba(15,118,110,0.05)' }}
                    />

                    <Legend
                      wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
                      iconType="circle"
                      iconSize={8}
                    />

                    <Bar
                      dataKey="cashIn"
                      name="Cash In"
                      fill={C.success}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={40}
                    />

                    <Bar
                      dataKey="cashOut"
                      name="Cash Out"
                      fill={C.danger}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={40}
                    />

                    <Line
                      type="monotone"
                      dataKey="balance"
                      name="Running Balance"
                      stroke={C.primary}
                      strokeWidth={2.5}
                      strokeDasharray="6 3"
                      dot={{ fill: C.primary, r: 4, strokeWidth: 0 }}
                      activeDot={{
                        r: 6,
                        fill: C.primary,
                        stroke: '#fff',
                        strokeWidth: 2,
                      }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div style={{
                  height: 280,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: C.textMuted,
                  background: C.bgRow,
                  borderRadius: 12,
                  border: `1px dashed ${C.border}`,
                }}>
                  <MdShowChart
                    size={48}
                    style={{
                      opacity: 0.3,
                      marginBottom: 12,
                      color: C.primary,
                    }}
                  />

                  <div style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: C.textMain,
                  }}>
                    No transactions in this period
                  </div>

                  <div style={{ fontSize: 12.5, marginTop: 4 }}>
                    Cash flow chart will appear once there is activity
                  </div>
                </div>
              )}
            </div>

            {/* Cash In vs Out donut */}
            <div style={chartCard}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 18,
              }}>
                <div style={{
                  width: 4,
                  height: 16,
                  background: C.primary,
                  borderRadius: 2,
                }} />

                <div style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: C.textMain,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}>
                  Cash In vs Cash Out
                </div>
              </div>

              {pieData.length > 0 ? (
                <div style={{ position: 'relative' }}>
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={64}
                        outerRadius={96}
                        paddingAngle={2}
                        stroke="none"
                      >
                        {pieData.map((_, i) => (
                          <Cell
                            key={i}
                            fill={PIE_COLORS[i % PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>

                      <Tooltip content={<CustomTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>

                  {/* Center label */}
                  <div style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: 300,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                  }}>
                    <div style={{
                      fontSize: 10.5,
                      fontWeight: 600,
                      color: C.textMuted,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                    }}>
                      Net Flow
                    </div>

                    <div style={{
                      fontSize: 20,
                      fontWeight: 800,
                      color: balance >= 0 ? C.success : C.danger,
                      fontVariantNumeric: 'tabular-nums',
                    }}>
                      {balance >= 0 ? '+' : '-'}{money(Math.abs(totalIn - totalOut))}
                    </div>
                  </div>

                  {/* Legend below */}
                  <div style={{ marginTop: 4 }}>
                    {pieData.map((d, i) => {
                      const total = pieData.reduce((s, x) => s + x.value, 0);
                      const pct = total > 0 ? (d.value / total) * 100 : 0;

                      return (
                        <div key={d.name} style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 0',
                          borderTop: i === 0 ? 'none' : `1px solid ${C.borderSoft}`,
                          fontSize: 12.5,
                        }}>
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                          }}>
                            <span style={{
                              width: 10,
                              height: 10,
                              borderRadius: '50%',
                              background: PIE_COLORS[i % PIE_COLORS.length],
                            }} />

                            <span style={{
                              fontWeight: 600,
                              color: C.textMain,
                            }}>
                              {d.name}
                            </span>
                          </div>

                          <span style={{
                            fontWeight: 700,
                            color: C.textMain,
                            fontVariantNumeric: 'tabular-nums',
                          }}>
                            {money(d.value)}{' '}
                            <span style={{
                              color: C.textMuted,
                              fontWeight: 500,
                            }}>
                              ({pct.toFixed(0)}%)
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div style={{
                  height: 280,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: C.textMuted,
                  fontSize: 13,
                }}>
                  No cash movement
                </div>
              )}
            </div>
          </div>

          {/* ── Transaction table ──────────────────────────────────── */}
          <div style={tableWrap}>
            <div style={{
              padding: '14px 20px',
              borderBottom: `1px solid ${C.border}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}>
              <div style={{
                fontWeight: 700,
                fontSize: 15,
                color: C.textMain,
              }}>
                {t('Transactions')}
              </div>

              <div style={{
                fontSize: 12,
                color: C.textMuted,
              }}>
                {(data.entries || []).length} {t('entries')}
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{
                width: '100%',
                borderCollapse: 'collapse',
                tableLayout: 'fixed',
              }}>
                <colgroup>
                  <col style={{ width: COLS.date }} />
                  <col style={{ width: COLS.desc }} />
                  <col style={{ width: COLS.ref }} />
                  <col style={{ width: COLS.type }} />
                  <col style={{ width: COLS.in }} />
                  <col style={{ width: COLS.out }} />
                  <col style={{ width: COLS.balance }} />
                </colgroup>

                <thead>
                  <tr style={{ background: C.textMain }}>
                    {[
                      { label: t('Date'), align: 'left' },
                      { label: t('Description'), align: 'left' },
                      { label: t('Reference'), align: 'left' },
                      { label: t('Type'), align: 'center' },
                      { label: t('Cash In'), align: 'right' },
                      { label: t('Cash Out'), align: 'right' },
                      { label: t('Balance'), align: 'right' },
                    ].map((h, i) => (
                      <th key={i} style={{
                        padding: '13px 14px',
                        textAlign: h.align,
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: C.textLight,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        whiteSpace: 'nowrap',
                      }}>
                        {h.label}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {/* Opening balance row */}
                  <tr style={{
                    background: C.blueBg,
                    borderBottom: `1px solid ${C.border}`,
                  }}>
                    <td style={{
                      padding: '10px 14px',
                      color: C.textMuted,
                      fontVariantNumeric: 'tabular-nums',
                      verticalAlign: 'middle',
                    }}>
                      —
                    </td>

                    <td style={{
                      padding: '10px 14px',
                      fontWeight: 700,
                      color: C.textMain,
                      verticalAlign: 'middle',
                    }}>
                      {t('Opening Balance')}
                    </td>

                    <td style={{
                      padding: '10px 14px',
                      color: C.textLight,
                      fontSize: 11,
                      verticalAlign: 'middle',
                    }}>
                      OB
                    </td>

                    <td style={{
                      padding: '10px 14px',
                      textAlign: 'center',
                      verticalAlign: 'middle',
                    }}>
                      <span style={{
                        background: C.blueBg,
                        color: C.blue,
                        padding: '3px 10px',
                        borderRadius: 20,
                        fontSize: 11,
                        fontWeight: 700,
                        border: `1px solid ${C.blueBdr}`,
                        display: 'inline-block',
                      }}>
                        OB
                      </span>
                    </td>

                    <td style={{
                      padding: '10px 14px',
                      textAlign: 'right',
                      fontWeight: 700,
                      color: C.blue,
                      fontVariantNumeric: 'tabular-nums',
                      verticalAlign: 'middle',
                    }}>
                      {money(ob)}
                    </td>

                    <td style={{
                      padding: '10px 14px',
                      textAlign: 'right',
                      verticalAlign: 'middle',
                    }} />

                    <td style={{
                      padding: '10px 14px',
                      textAlign: 'right',
                      fontWeight: 700,
                      color: C.blue,
                      fontVariantNumeric: 'tabular-nums',
                      verticalAlign: 'middle',
                    }}>
                      {money(ob)}
                    </td>
                  </tr>

                  {!hasEntries && (
                    <tr>
                      <td colSpan={7} style={{
                        padding: '40px',
                        textAlign: 'center',
                        color: C.textMuted,
                      }}>
                        <div style={{
                          fontSize: 15,
                          fontWeight: 600,
                          color: C.textMain,
                          marginBottom: 4,
                        }}>
                          No transactions for selected period
                        </div>

                        <div style={{ fontSize: 13 }}>
                          Try a different date range or record some receipts / payments
                        </div>
                      </td>
                    </tr>
                  )}

                  {(data.entries || []).map((e, i) => {
                    const ts = TYPE_STYLE[e.type] || TYPE_STYLE.CR;

                    return (
                      <tr
                        key={i}
                        style={{
                          borderBottom: `1px solid ${C.borderSoft}`,
                          background: i % 2 === 0 ? '#fff' : C.bgRow,
                          transition: 'background 0.12s',
                        }}
                        onMouseEnter={(ev) =>
                          ev.currentTarget.style.background = '#F1F5F9'
                        }
                        onMouseLeave={(ev) =>
                          ev.currentTarget.style.background =
                            i % 2 === 0 ? '#fff' : C.bgRow
                        }
                      >
                        <td style={{
                          padding: '10px 14px',
                          color: '#475569',
                          whiteSpace: 'nowrap',
                          fontVariantNumeric: 'tabular-nums',
                          verticalAlign: 'middle',
                        }}>
                          {e.date}
                        </td>

                        <td style={{
                          padding: '10px 14px',
                          fontWeight: 500,
                          color: '#1E293B',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          verticalAlign: 'middle',
                        }}>
                          {e.description}
                        </td>

                        <td style={{
                          padding: '10px 14px',
                          color: C.textLight,
                          fontSize: 11,
                          verticalAlign: 'middle',
                        }}>
                          {e.ref}
                        </td>

                        <td style={{
                          padding: '10px 14px',
                          textAlign: 'center',
                          verticalAlign: 'middle',
                        }}>
                          <span style={{
                            background: ts.bg,
                            color: ts.color,
                            padding: '3px 10px',
                            borderRadius: 20,
                            fontSize: 11,
                            fontWeight: 700,
                            display: 'inline-block',
                          }}>
                            {e.type}
                          </span>
                        </td>

                        <td style={{
                          padding: '10px 14px',
                          textAlign: 'right',
                          color: C.success,
                          fontWeight: parseFloat(e.receipt_amount) > 0 ? 700 : 400,
                          fontVariantNumeric: 'tabular-nums',
                          verticalAlign: 'middle',
                        }}>
                          {parseFloat(e.receipt_amount) > 0
                            ? money(e.receipt_amount)
                            : ''}
                        </td>

                        <td style={{
                          padding: '10px 14px',
                          textAlign: 'right',
                          color: e.type === 'AP' ? C.primary : C.danger,
                          fontWeight: parseFloat(e.payment_amount) > 0 ? 700 : 400,
                          fontVariantNumeric: 'tabular-nums',
                          verticalAlign: 'middle',
                        }}>
                          {parseFloat(e.payment_amount) > 0
                            ? money(e.payment_amount)
                            : ''}
                        </td>

                        <td style={{
                          padding: '10px 14px',
                          textAlign: 'right',
                          fontWeight: 700,
                          color: parseFloat(e.balance) >= 0 ? C.textMain : C.danger,
                          fontVariantNumeric: 'tabular-nums',
                          verticalAlign: 'middle',
                        }}>
                          {money(e.balance)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {hasEntries && (
                  <tfoot>
                    <tr style={{ background: C.textMain }}>
                      <td colSpan={4} style={{
                        padding: '14px 14px',
                        fontSize: 11,
                        fontWeight: 700,
                        color: C.textLight,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                      }}>
                        TOTALS · {data.entries.length} entries
                      </td>

                      <td style={{
                        padding: '14px 14px',
                        textAlign: 'right',
                        fontWeight: 800,
                        color: '#5EEAD4',
                        fontSize: 14,
                        fontVariantNumeric: 'tabular-nums',
                      }}>
                        {money(totalIn)}
                      </td>

                      <td style={{
                        padding: '14px 14px',
                        textAlign: 'right',
                        fontWeight: 800,
                        color: '#F87171',
                        fontSize: 14,
                        fontVariantNumeric: 'tabular-nums',
                      }}>
                        {money(totalOut)}
                      </td>

                      <td style={{
                        padding: '14px 14px',
                        textAlign: 'right',
                        fontWeight: 800,
                        color: balance >= 0 ? '#5EEAD4' : '#F87171',
                        fontSize: 14,
                        fontVariantNumeric: 'tabular-nums',
                      }}>
                        {money(balance)}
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
  );
}
