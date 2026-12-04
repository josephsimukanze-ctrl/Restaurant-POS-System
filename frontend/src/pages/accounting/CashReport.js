import React, { useEffect, useState, useCallback, useMemo } from 'react';
import axios from 'axios';
import { MdAdd, MdEdit, MdClose, MdSave, MdRefresh, MdPrint, MdShowChart } from 'react-icons/md';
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
import toast from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';
import PVModal from '../../components/PVModal';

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
  danger:       '#DC2626',
  dangerBg:     '#FEF2F2',
  warning:      '#B45309',
  warningBg:    '#FEF3C7',
  blue:         '#2563EB',
  blueBg:       '#DBEAFE',
  purple:       '#0F766E',
  cyan:         '#0891B2',
};

const STATUS_STYLE = {
  OK:             { bg: THEME.successBg, color: THEME.success },
  'Slight Surplus': { bg: THEME.blueBg, color: THEME.blue },
  Surplus:        { bg: THEME.blueBg, color: THEME.blue },
  'Slight Short': { bg: THEME.warningBg, color: THEME.warning },
  Short:          { bg: THEME.dangerBg, color: THEME.danger },
};

const PIE_COLORS = [THEME.success, THEME.blue, THEME.warning, THEME.danger, THEME.purple];

const inputStyle = {
  width: '100%',
  padding: '10px 12px',
  border: `1.5px solid ${THEME.border}`,
  borderRadius: 10,
  fontSize: 14,
  outline: 'none',
  boxSizing: 'border-box',
};
const labelStyle = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 };

function ReportForm({ date, cashierId, cashierName, onSaved, onCancel, existing }) {
  const [openingFloat, setOpeningFloat] = useState(existing?.opening_float ?? '');
  const [cashSales, setCashSales] = useState(0);
  const [cardSales, setCardSales] = useState(0);
  const [mobileSales, setMobileSales] = useState(0);
  const [tableCash, setTableCash] = useState(0);
  const [roomServiceCash, setRoomServiceCash] = useState(0);
  const [lodgeCash, setLodgeCash] = useState(0);
  const [tillExpenses, setTillExpenses] = useState(0);
  const [pvList, setPvList] = useState([]);
  const [showPVModal, setShowPVModal] = useState(false);
  const [physicalCount, setPhysicalCount] = useState(existing?.physical_count ?? '');
  const [comment, setComment] = useState(existing?.comment ?? '');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadPVs = () => {
    axios
      .get(`${API}/payment-vouchers?date=${date}&cashier_id=${cashierId}`)
      .then((r) => {
        setPvList(r.data || []);
        setTillExpenses((r.data || []).reduce((s, p) => s + parseFloat(p.amount || 0), 0));
      })
      .catch(() => {});
  };

  useEffect(() => {
    axios
      .get(`${API}/cash-reports/daily?date=${date}&cashier_id=${cashierId}`)
      .then((r) => {
        setCashSales(r.data.cash_sales || 0);
        setCardSales(r.data.card_sales || 0);
        setMobileSales(r.data.mobile_sales || 0);
        setTableCash(r.data.table_cash || 0);
        setRoomServiceCash(r.data.room_service_cash || 0);
        setLodgeCash(r.data.lodge_cash || 0);
        setTillExpenses(r.data.till_expenses || 0);
        if (r.data.existing && !existing) {
          setOpeningFloat(r.data.existing.opening_float ?? '');
          setPhysicalCount(r.data.existing.physical_count ?? '');
          setComment(r.data.existing.comment ?? '');
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    loadPVs();
  }, [date, cashierId]); // eslint-disable-line

  const float_ = parseFloat(openingFloat || 0);
  const expenses_ = parseFloat(tillExpenses || 0);
  const count_ = parseFloat(physicalCount || 0);
  const expected = float_ + cashSales - expenses_;
  const difference = count_ - expected;

  const getStatus = (d) => {
    if (d === 0) return 'OK';
    if (d > 0 && d < 10) return 'Slight Surplus';
    if (d >= 10) return 'Surplus';
    if (d < 0 && d > -10) return 'Slight Short';
    return 'Short';
  };
  const status = physicalCount !== '' ? getStatus(difference) : '—';
  const statusSt = STATUS_STYLE[status] || { bg: THEME.bgApp, color: THEME.textMuted };

  const save = async () => {
    if (openingFloat === '') {
      toast.warning('Enter opening float');
      return;
    }
    if (physicalCount === '') {
      toast.warning('Enter physical closing count');
      return;
    }
    setSaving(true);
    try {
      await axios.post(`${API}/cash-reports`, {
        date,
        cashier_id: cashierId,
        opening_float: float_,
        cash_sales: cashSales,
        card_sales: cardSales,
        mobile_sales: mobileSales,
        till_expenses: tillExpenses,
        physical_count: count_,
        comment,
      });
      toast.success('Cash report saved');
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error saving');
    } finally {
      setSaving(false);
    }
  };

  const row = (label, value, color) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid #F1F5F9' }}>
      <span style={{ fontSize: 13, color: THEME.textMuted }}>{label}</span>
      <span style={{ fontSize: 14, fontWeight: 600, color: color || THEME.textMain }}>
        ${parseFloat(value || 0).toFixed(2)}
      </span>
    </div>
  );

  if (loading) return <div style={{ padding: 40, textAlign: 'center', color: THEME.textLight }}>Loading POS data...</div>;

  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 16,
        padding: 28,
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        border: `1px solid ${THEME.border}`,
        marginBottom: 24,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: THEME.textMain }}>
            {existing ? 'Edit' : 'New'} Cash Report
          </h3>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 3 }}>
            {cashierName} · {date}
          </div>
        </div>
        <button
          onClick={onCancel}
          style={{
            background: THEME.bgApp,
            border: 'none',
            width: 32,
            height: 32,
            borderRadius: '50%',
            cursor: 'pointer',
            color: THEME.textMuted,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MdClose size={18} />
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        <div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: THEME.textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              marginBottom: 14,
            }}
          >
            Manual Entry
          </div>
          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Opening Float ($) *</label>
            <input
              type="number"
              min="0"
              step="0.01"
              autoFocus
              value={openingFloat}
              onChange={(e) => setOpeningFloat(e.target.value)}
              placeholder="Cash put in till at start of shift"
              style={inputStyle}
            />
          </div>
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <label style={{ ...labelStyle, marginBottom: 0 }}>Till Expenses (from PVs)</label>
              <button
                onClick={() => setShowPVModal(true)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '4px 10px',
                  background: THEME.primary,
                  color: '#fff',
                  border: 'none',
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <MdAdd size={14} /> Add
              </button>
            </div>
            <div
              style={{
                background: '#F8FAFC',
                borderRadius: 8,
                padding: '8px 12px',
                fontSize: 14,
                fontWeight: 700,
                color: THEME.danger,
                border: `1.5px solid ${THEME.border}`,
              }}
            >
              ${parseFloat(tillExpenses || 0).toFixed(2)}
            </div>
            {pvList.length > 0 && (
              <div style={{ marginTop: 8, border: `1px solid ${THEME.border}`, borderRadius: 8, overflow: 'hidden' }}>
                {pvList.map((pv) => (
                  <div
                    key={pv.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '6px 10px',
                      borderBottom: '1px solid #F8FAFC',
                      fontSize: 12,
                    }}
                  >
                    <span style={{ color: '#374151', fontWeight: 600 }}>{pv.payee}</span>
                    <span style={{ color: THEME.textMuted, flex: 1, marginLeft: 8 }}>{pv.reason || '—'}</span>
                    <span style={{ color: THEME.danger, fontWeight: 700 }}>${parseFloat(pv.amount).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Physical Closing Count ($) *</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={physicalCount}
              onChange={(e) => setPhysicalCount(e.target.value)}
              placeholder="Actual cash counted in till"
              style={{ ...inputStyle, borderColor: THEME.primary, fontWeight: 700, fontSize: 16 }}
            />
          </div>
          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Comment</label>
            <input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Optional note"
              style={inputStyle}
            />
          </div>
        </div>

        <div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: THEME.textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              marginBottom: 14,
            }}
          >
            Auto-populated from POS
            <span
              style={{
                marginLeft: 6,
                background: THEME.successBg,
                color: THEME.success,
                padding: '1px 7px',
                borderRadius: 10,
                fontSize: 10,
                fontWeight: 600,
              }}
            >
              Live
            </span>
          </div>
          <div style={{ background: '#F8FAFC', borderRadius: 10, padding: '4px 16px', marginBottom: 20 }}>
            {row('Opening Float', openingFloat || 0, THEME.blue)}
            {row('Tables (Rest./Bar)', tableCash, THEME.success)}
            {row('Room Service', roomServiceCash, THEME.success)}
            {row('Rooms (Lodge)', lodgeCash, THEME.success)}
            {row('Card Sales', cardSales, THEME.purple)}
            {row('Mobile / Transfer', mobileSales, THEME.cyan)}
            {row('Till Expenses', expenses_, THEME.danger)}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '10px 0',
                borderBottom: '1px solid #F1F5F9',
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 700, color: '#374151' }}>Expected in Till</span>
              <span style={{ fontSize: 15, fontWeight: 800, color: THEME.textMain }}>${expected.toFixed(2)}</span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '10px 0',
                borderBottom: '1px solid #F1F5F9',
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 700, color: '#374151' }}>Physical Count</span>
              <span style={{ fontSize: 15, fontWeight: 800, color: THEME.primary }}>
                {physicalCount !== '' ? `$${count_.toFixed(2)}` : '—'}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0' }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: '#374151' }}>Difference</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {physicalCount !== '' && (
                  <>
                    <span
                      style={{
                        fontSize: 16,
                        fontWeight: 800,
                        color: difference >= 0 ? THEME.success : THEME.danger,
                      }}
                    >
                      {difference >= 0 ? '+' : ''}${difference.toFixed(2)}
                    </span>
                    <span
                      style={{
                        background: statusSt.bg,
                        color: statusSt.color,
                        padding: '2px 10px',
                        borderRadius: 20,
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      {status}
                    </span>
                  </>
                )}
                {physicalCount === '' && (
                  <span style={{ color: THEME.textLight, fontSize: 13 }}>Enter count above</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 10,
          justifyContent: 'flex-end',
          paddingTop: 16,
          borderTop: `1px solid ${THEME.border}`,
        }}
      >
        <button
          onClick={onCancel}
          style={{
            padding: '11px 22px',
            background: THEME.bgApp,
            border: 'none',
            borderRadius: 10,
            fontSize: 14,
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
        <button
          onClick={save}
          disabled={saving}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            padding: '11px 24px',
            background: THEME.primary,
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            fontSize: 14,
            fontWeight: 700,
            cursor: saving ? 'not-allowed' : 'pointer',
          }}
        >
          <MdSave /> {saving ? 'Saving...' : 'Save Report'}
        </button>
      </div>

      {showPVModal && (
        <PVModal
          defaultDate={date}
          onSaved={() => {
            setShowPVModal(false);
            loadPVs();
          }}
          onClose={() => setShowPVModal(false)}
        />
      )}
    </div>
  );
}

export default function CashReport() {
  const { user } = useAuth();
  const [reports, setReports] = useState([]);
  const [cashiers, setCashiers] = useState([]);
  const [fromDate, setFromDate] = useState(todayStr());
  const [toDate, setToDate] = useState(todayStr());
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [formDate, setFormDate] = useState(todayStr());
  const [formCashier, setFormCashier] = useState(null);

  const loadReports = useCallback(
    (from = fromDate, to = toDate) => {
      setLoading(true);
      axios
        .get(`${API}/cash-reports?from=${from}&to=${to}`)
        .then((r) => setReports(r.data || []))
        .catch(() => {})
        .finally(() => setLoading(false));
    },
    [fromDate, toDate]
  );

  const loadCashiers = (date) => {
    const q = date ? `?date=${date}` : '';
    axios
      .get(`${API}/cash-reports/cashiers${q}`)
      .then((r) => setCashiers(r.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadReports();
    loadCashiers(todayStr());
  }, []); // eslint-disable-line

  useEffect(() => {
    if (showForm) loadCashiers(formDate);
  }, [formDate, showForm]);

  const handleDateChange = (field, val) => {
    const next = { from: fromDate, to: toDate, [field]: val };
    if (field === 'from') setFromDate(val);
    else setToDate(val);
    loadReports(next.from, next.to);
  };

  const openNew = () => {
    setFormDate(todayStr());
    setEditTarget(null);
    setFormCashier(null);
    setShowForm(true);
  };

  const openEdit = (rep) => {
    setFormDate(rep.date);
    setEditTarget(rep);
    setFormCashier({ id: rep.cashier_id, full_name: rep.cashier_name });
    setShowForm(true);
  };

  const dateInputStyle = {
    padding: '8px 12px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 8,
    fontSize: 13,
    outline: 'none',
    cursor: 'pointer',
  };

  const statusSt = (s) => STATUS_STYLE[s] || { bg: THEME.bgApp, color: THEME.textMuted };

  const chartData = useMemo(() => {
    return reports.map((r) => ({
      date: r.date,
      expected: parseFloat(r.expected || 0),
      counted: parseFloat(r.physical_count || 0),
      difference: parseFloat(r.difference || 0),
      cashSales: parseFloat(r.cash_sales || 0),
      expenses: parseFloat(r.till_expenses || 0),
    }));
  }, [reports]);

  const statusPieData = useMemo(() => {
    const counts = {};
    reports.forEach((r) => {
      const s = r.status || 'Unknown';
      counts[s] = (counts[s] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [reports]);

  const hasReports = reports.length > 0;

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
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 20,
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain }}>Cash Reports</h2>
            <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 4 }}>
              End-of-shift till reconciliation per cashier
            </div>
          </div>
          {!showForm && (
            <button
              onClick={openNew}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: THEME.primary,
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                padding: '10px 18px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <MdAdd /> New Report
            </button>
          )}
        </div>

        {/* Date filter */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            marginBottom: 20,
            background: '#fff',
            padding: '12px 16px',
            borderRadius: 12,
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            border: `1px solid ${THEME.border}`,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: THEME.textMuted }}>Date:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => handleDateChange('from', e.target.value)}
            style={dateInputStyle}
          />
          <span style={{ color: THEME.textLight }}>to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => handleDateChange('to', e.target.value)}
            style={dateInputStyle}
          />
          <button
            onClick={() => {
              const t = todayStr();
              setFromDate(t);
              setToDate(t);
              loadReports(t, t);
            }}
            style={{
              padding: '8px 14px',
              background: THEME.bgApp,
              border: 'none',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              color: THEME.textMain,
            }}
          >
            Today
          </button>
          <button
            onClick={() => {
              const fmt = (v) => parseFloat(v || 0).toFixed(2);
              const tRows = reports
                .map((r, i) => {
                  const diff = parseFloat(r.difference);
                  return `<tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
              <td>${r.date}</td><td style="font-weight:600">${r.cashier_name}</td>
              <td style="text-align:right;color:${THEME.blue}">$${fmt(r.opening_float)}</td>
              <td style="text-align:right;color:${THEME.success}">$${fmt(r.cash_sales)}</td>
              <td style="text-align:right;color:${THEME.danger}">$${fmt(r.till_expenses)}</td>
              <td style="text-align:right;font-weight:700">$${fmt(r.expected)}</td>
              <td style="text-align:right;color:${THEME.primary};font-weight:700">$${fmt(r.physical_count)}</td>
              <td style="text-align:right;font-weight:800;color:${
                diff >= 0 ? THEME.success : THEME.danger
              }">${diff >= 0 ? '+' : ''}$${fmt(diff)}</td>
              <td style="text-align:center;font-weight:700;font-size:10px">${r.status}</td>
              <td style="font-size:10px;color:#6b7280">${r.comment || '—'}</td>
            </tr>`;
                })
                .join('');
              openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
            ${header('Cash Reports', 'Accounting — Till Reconciliation', `${fromDate} — ${toDate}`)}
            <table><thead><tr><th>Date</th><th>Cashier</th><th style="text-align:right">Float</th><th style="text-align:right">Cash Sales</th><th style="text-align:right">Expenses</th><th style="text-align:right">Expected</th><th style="text-align:right">Counted</th><th style="text-align:right">Difference</th><th style="text-align:center">Status</th><th>Comment</th></tr></thead>
            <tbody>${tRows}</tbody></table>${footer()}</body></html>`);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              padding: '8px 14px',
              background: THEME.bgApp,
              border: 'none',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              color: THEME.textMain,
            }}
          >
            <MdPrint size={14} /> Print
          </button>
          <button
            onClick={() => loadReports()}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              padding: '8px 14px',
              background: THEME.bgApp,
              border: 'none',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              color: THEME.textMain,
            }}
          >
            <MdRefresh size={14} /> Refresh
          </button>
        </div>

        {/* Form */}
        {showForm && (
          <>
            <div
              style={{
                background: '#fff',
                borderRadius: 12,
                padding: '14px 18px',
                marginBottom: 12,
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                border: `1px solid ${THEME.border}`,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 600, color: THEME.textMuted }}>Date:</span>
              <input
                type="date"
                value={formDate}
                onChange={(e) => {
                  const d = e.target.value;
                  setFormDate(d);
                  if (!formCashier) return;
                  const existing = reports.find((r) => r.date === d && r.cashier_id === formCashier.id);
                  if (existing && !editTarget)
                    toast.info(`${formCashier.full_name} already has a report for ${d} — loaded for edit.`);
                  setEditTarget(existing || null);
                }}
                style={{
                  padding: '8px 12px',
                  border: `1.5px solid ${THEME.border}`,
                  borderRadius: 8,
                  fontSize: 13,
                  outline: 'none',
                }}
              />
              <span style={{ fontSize: 13, fontWeight: 600, color: THEME.textMuted }}>Cashier:</span>
              <select
                value={formCashier?.id || ''}
                onChange={(e) => {
                  const c = cashiers.find((c) => c.id === parseInt(e.target.value));
                  if (!c) {
                    setFormCashier(null);
                    setEditTarget(null);
                    return;
                  }
                  setFormCashier(c);
                  const existing = reports.find((r) => r.date === formDate && r.cashier_id === c.id);
                  if (existing) toast.info(`${c.full_name} already has a report for ${formDate} — loaded for edit.`);
                  setEditTarget(existing || null);
                }}
                style={{
                  padding: '8px 12px',
                  border: `1.5px solid ${THEME.border}`,
                  borderRadius: 8,
                  fontSize: 13,
                  outline: 'none',
                  minWidth: 200,
                }}
              >
                <option value="">— Pick a cashier —</option>
                {cashiers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
                    {c.role ? ` (${c.role})` : ''}
                  </option>
                ))}
              </select>
              {!formCashier && (
                <span style={{ fontSize: 12, color: THEME.textLight, fontStyle: 'italic' }}>
                  Pick a cashier to begin
                </span>
              )}
            </div>
            {formCashier && (
              <ReportForm
                key={`${formDate}-${formCashier.id}`}
                date={formDate}
                cashierId={formCashier.id}
                cashierName={formCashier.full_name}
                existing={editTarget}
                onSaved={() => {
                  setShowForm(false);
                  loadReports();
                }}
                onCancel={() => setShowForm(false)}
              />
            )}
          </>
        )}

        {/* Charts */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 16, marginBottom: 24 }}>
          {/* Expected vs Counted */}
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
              <MdShowChart style={{ color: THEME.primary }} /> Expected vs Counted
            </h3>
            {hasReports ? (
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
                  <Bar dataKey="expected" name="Expected" fill={THEME.blue} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="counted" name="Counted" fill={THEME.primary} radius={[4, 4, 0, 0]} />
                  <Line
                    type="monotone"
                    dataKey="difference"
                    name="Difference"
                    stroke={THEME.danger}
                    strokeWidth={2}
                    dot={{ r: 3 }}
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
                <div style={{ fontSize: 15, fontWeight: 600 }}>No cash reports in this period</div>
                <div style={{ fontSize: 13, marginTop: 4 }}>Chart will appear once reports are saved</div>
              </div>
            )}
          </div>

          {/* Status distribution pie */}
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
              Status Distribution
            </h3>
            {statusPieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={statusPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {statusPieData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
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
                No data
              </div>
            )}
          </div>
        </div>

        {/* History table */}
        <div
          style={{
            background: '#fff',
            borderRadius: 16,
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            border: `1px solid ${THEME.border}`,
            overflow: 'hidden',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: THEME.textMain }}>
                {['Date', 'Cashier', 'Opening Float', 'Cash Sales', 'Expenses', 'Expected', 'Physical Count', 'Difference', 'Status', 'Comment', ''].map(
                  (h, i) => (
                    <th
                      key={h}
                      style={{
                        padding: '11px 14px',
                        textAlign: i >= 2 ? 'right' : 'left',
                        fontSize: 11,
                        fontWeight: 700,
                        color: THEME.textLight,
                        whiteSpace: 'nowrap',
                        letterSpacing: '0.04em',
                      }}
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={11} style={{ padding: '32px', textAlign: 'center', color: THEME.textLight }}>
                    Loading...
                  </td>
                </tr>
              )}
              {!loading && !hasReports && (
                <tr>
                  <td colSpan={11} style={{ padding: '40px', textAlign: 'center', color: THEME.textMuted }}>
                    <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>No cash reports for selected period</div>
                    <div style={{ fontSize: 13 }}>Create a new report or try a different date range</div>
                  </td>
                </tr>
              )}
              {reports.map((r, i) => {
                const ss = statusSt(r.status);
                return (
                  <tr
                    key={r.id}
                    style={{
                      borderBottom: '1px solid #F1F5F9',
                      background: i % 2 === 0 ? '#fff' : '#F8FAFC',
                    }}
                  >
                    <td style={{ padding: '11px 14px', color: '#475569', whiteSpace: 'nowrap' }}>{r.date}</td>
                    <td style={{ padding: '11px 14px', fontWeight: 600, color: THEME.textMain }}>{r.cashier_name}</td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', color: THEME.blue, fontWeight: 600 }}>
                      ${parseFloat(r.opening_float).toFixed(2)}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', color: THEME.success, fontWeight: 600 }}>
                      ${parseFloat(r.cash_sales).toFixed(2)}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', color: THEME.danger }}>
                      ${parseFloat(r.till_expenses).toFixed(2)}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 700 }}>
                      ${parseFloat(r.expected).toFixed(2)}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', color: THEME.primary, fontWeight: 700 }}>
                      ${parseFloat(r.physical_count).toFixed(2)}
                    </td>
                    <td
                      style={{
                        padding: '11px 14px',
                        textAlign: 'right',
                        fontWeight: 800,
                        color: parseFloat(r.difference) >= 0 ? THEME.success : THEME.danger,
                      }}
                    >
                      {parseFloat(r.difference) >= 0 ? '+' : ''}${parseFloat(r.difference).toFixed(2)}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                      <span
                        style={{
                          background: ss.bg,
                          color: ss.color,
                          padding: '2px 9px',
                          borderRadius: 20,
                          fontSize: 11,
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: '11px 14px',
                        color: THEME.textMuted,
                        fontSize: 12,
                        maxWidth: 140,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {r.comment || '—'}
                    </td>
                    <td style={{ padding: '11px 14px' }}>
                      <button
                        onClick={() => openEdit(r)}
                        style={{ background: 'none', border: 'none', color: THEME.blue, cursor: 'pointer', fontSize: 17 }}
                      >
                        <MdEdit />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}