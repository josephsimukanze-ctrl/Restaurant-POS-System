import React, { useEffect, useState, useCallback, useMemo } from 'react';
import axios from 'axios';
import { MdAdd, MdEdit, MdClose, MdSave, MdRefresh, MdPrint, MdShowChart } from 'react-icons/md';
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, PieChart, Pie, Cell,
} from 'recharts';
import { openPrint, a4, header, footer } from '../../utils/print';
import toast from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';
import PVModal from '../../components/PVModal';

const API = process.env.REACT_APP_API_URL || '/api';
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
  warning:      '#B45309',
  warningBg:    '#FEF3C7',
  warningBdr:   '#FDE68A',
  danger:       '#DC2626',
  dangerBg:     '#FEF2F2',
  dangerBdr:    '#FECACA',
  blue:         '#2563EB',
  blueBg:       '#DBEAFE',
  cyan:         '#0891B2',
};

const STATUS_STYLE = {
  OK:               { bg: C.successBg, color: C.success },
  'Slight Surplus': { bg: C.blueBg,    color: C.blue },
  Surplus:          { bg: C.blueBg,    color: C.blue },
  'Slight Short':   { bg: C.warningBg, color: C.warning },
  Short:            { bg: C.dangerBg,  color: C.danger },
};

const PIE_COLORS = [C.success, C.blue, C.warning, C.danger, C.primary];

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
const inputSt = {
  width: '100%', height: 40, boxSizing: 'border-box',
  padding: '0 14px',
  border: `1.5px solid ${C.border}`, borderRadius: 10,
  fontSize: 13.5, outline: 'none', background: '#fff', color: C.textMain,
  fontFamily: 'inherit',
};
const labelSt = {
  fontSize: 11.5, fontWeight: 700, color: C.textMuted,
  display: 'block', marginBottom: 5,
  textTransform: 'uppercase', letterSpacing: '0.04em',
};

// Column widths — 11 columns
const COLS = {
  date:     110,
  cashier:  140,
  float:    110,
  cash:     110,
  expenses: 100,
  expected: 110,
  counted:  110,
  diff:     110,
  status:   130,
  comment:  'auto',
  actions:  60,
};

function StatCard({ icon, label, value, sub, color }) {
  return (
    <div style={{
      background: '#fff', borderRadius: 14, padding: '16px 18px',
      flex: '1 1 0', minWidth: 185,
      border: `1px solid ${C.border}`,
      boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
      display: 'flex', alignItems: 'center', gap: 14,
      position: 'relative', overflow: 'hidden',
    }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />
      <div style={{ width: 42, height: 42, borderRadius: 12, background: `${color}15`, color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 21, fontWeight: 800, color, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 500, marginTop: 2 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: C.textLight, marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div style={{
      background: '#fff', borderRadius: 10, border: `1px solid ${C.border}`,
      boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '10px 14px', fontSize: 12,
    }}>
      <div style={{ fontWeight: 700, color: C.textMain, marginBottom: 6 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, marginTop: 3 }}>
          <span style={{ color: C.textMuted, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: p.color }} />
            {p.name}
          </span>
          <span style={{ fontWeight: 700, color: C.textMain, fontVariantNumeric: 'tabular-nums' }}>
            ${Number(p.value).toFixed(2)}
          </span>
        </div>
      ))}
    </div>
  );
}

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
    axios.get(`${API}/payment-vouchers?date=${date}&cashier_id=${cashierId}`)
      .then((r) => {
        setPvList(r.data || []);
        setTillExpenses((r.data || []).reduce((s, p) => s + parseFloat(p.amount || 0), 0));
      })
      .catch(() => {});
  };

  useEffect(() => {
    axios.get(`${API}/cash-reports/daily?date=${date}&cashier_id=${cashierId}`)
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
  const statusSt = STATUS_STYLE[status] || { bg: C.bgApp, color: C.textMuted };

  const save = async () => {
    if (openingFloat === '') { toast.warning('Enter opening float'); return; }
    if (physicalCount === '') { toast.warning('Enter physical closing count'); return; }
    setSaving(true);
    try {
      await axios.post(`${API}/cash-reports`, {
        date, cashier_id: cashierId,
        opening_float: float_, cash_sales: cashSales,
        card_sales: cardSales, mobile_sales: mobileSales,
        till_expenses: tillExpenses, physical_count: count_, comment,
      });
      toast.success('Cash report saved');
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error saving');
    } finally { setSaving(false); }
  };

  const row = (label, value, color) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', borderBottom: `1px solid ${C.borderSoft}` }}>
      <span style={{ fontSize: 13, color: C.textMuted }}>{label}</span>
      <span style={{ fontSize: 14, fontWeight: 600, color: color || C.textMain, fontVariantNumeric: 'tabular-nums' }}>
        ${parseFloat(value || 0).toFixed(2)}
      </span>
    </div>
  );

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: C.textMuted }}>Loading POS data…</div>
    );
  }

  return (
    <div style={{ ...tableWrap, padding: 28, marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: C.textMain }}>
            {existing ? 'Edit' : 'New'} Cash Report
          </h3>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 3 }}>{cashierName} · {date}</div>
        </div>
        <button onClick={onCancel} style={{
          background: C.bgApp, border: 'none', width: 32, height: 32,
          borderRadius: '50%', cursor: 'pointer', color: C.textMuted,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <MdClose size={18} />
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 14 }}>
            Manual Entry
          </div>
          <div style={{ marginBottom: 14 }}>
            <label style={labelSt}>Opening Float ($) *</label>
            <input type="number" min="0" step="0.01" autoFocus
              value={openingFloat} onChange={(e) => setOpeningFloat(e.target.value)}
              placeholder="Cash put in till at start of shift" style={inputSt} />
          </div>
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <label style={{ ...labelSt, marginBottom: 0 }}>Till Expenses (from PVs)</label>
              <button onClick={() => setShowPVModal(true)} style={{
                display: 'flex', alignItems: 'center', gap: 4,
                padding: '4px 10px', background: C.primary, color: '#fff',
                border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer',
              }}>
                <MdAdd size={14} /> Add
              </button>
            </div>
            <div style={{
              background: C.bgRow, borderRadius: 8, padding: '10px 12px',
              fontSize: 14, fontWeight: 700, color: C.danger,
              border: `1.5px solid ${C.border}`, fontVariantNumeric: 'tabular-nums',
            }}>
              ${parseFloat(tillExpenses || 0).toFixed(2)}
            </div>
            {pvList.length > 0 && (
              <div style={{ marginTop: 8, border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden' }}>
                {pvList.map((pv) => (
                  <div key={pv.id} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '6px 10px', borderBottom: `1px solid ${C.borderSoft}`, fontSize: 12,
                  }}>
                    <span style={{ color: '#374151', fontWeight: 600 }}>{pv.payee}</span>
                    <span style={{ color: C.textMuted, flex: 1, marginLeft: 8 }}>{pv.reason || '—'}</span>
                    <span style={{ color: C.danger, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                      ${parseFloat(pv.amount).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div style={{ marginBottom: 14 }}>
            <label style={labelSt}>Physical Closing Count ($) *</label>
            <input type="number" min="0" step="0.01"
              value={physicalCount} onChange={(e) => setPhysicalCount(e.target.value)}
              placeholder="Actual cash counted in till"
              style={{ ...inputSt, borderColor: C.primary, fontWeight: 700, fontSize: 15 }} />
          </div>
          <div style={{ marginBottom: 14 }}>
            <label style={labelSt}>Comment</label>
            <input value={comment} onChange={(e) => setComment(e.target.value)}
              placeholder="Optional note" style={inputSt} />
          </div>
        </div>

        <div>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 14 }}>
            Auto-populated from POS
            <span style={{ marginLeft: 6, background: C.successBg, color: C.success, padding: '2px 8px', borderRadius: 20, fontSize: 10, fontWeight: 700 }}>
              Live
            </span>
          </div>
          <div style={{ background: C.bgRow, borderRadius: 10, padding: '4px 16px', marginBottom: 20 }}>
            {row('Opening Float', openingFloat || 0, C.blue)}
            {row('Tables (Rest./Bar)', tableCash, C.success)}
            {row('Room Service', roomServiceCash, C.success)}
            {row('Rooms (Lodge)', lodgeCash, C.success)}
            {row('Card Sales', cardSales, C.primary)}
            {row('Mobile / Transfer', mobileSales, C.cyan)}
            {row('Till Expenses', expenses_, C.danger)}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: `1px solid ${C.borderSoft}` }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#374151' }}>Expected in Till</span>
              <span style={{ fontSize: 15, fontWeight: 800, color: C.textMain, fontVariantNumeric: 'tabular-nums' }}>
                ${expected.toFixed(2)}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: `1px solid ${C.borderSoft}` }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#374151' }}>Physical Count</span>
              <span style={{ fontSize: 15, fontWeight: 800, color: C.primary, fontVariantNumeric: 'tabular-nums' }}>
                {physicalCount !== '' ? `$${count_.toFixed(2)}` : '—'}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0' }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: '#374151' }}>Difference</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {physicalCount !== '' && (
                  <>
                    <span style={{ fontSize: 16, fontWeight: 800, color: difference >= 0 ? C.success : C.danger, fontVariantNumeric: 'tabular-nums' }}>
                      {difference >= 0 ? '+' : ''}${difference.toFixed(2)}
                    </span>
                    <span style={{ background: statusSt.bg, color: statusSt.color, padding: '2px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>
                      {status}
                    </span>
                  </>
                )}
                {physicalCount === '' && (
                  <span style={{ color: C.textLight, fontSize: 12.5 }}>Enter count above</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
        <button onClick={onCancel} style={{ ...btnGhost, height: 42 }}>Cancel</button>
        <button onClick={save} disabled={saving} style={{ ...btnPrimary, height: 42, opacity: saving ? 0.6 : 1, cursor: saving ? 'not-allowed' : 'pointer' }}>
          <MdSave /> {saving ? 'Saving...' : 'Save Report'}
        </button>
      </div>

      {showPVModal && (
        <PVModal defaultDate={date} onSaved={() => { setShowPVModal(false); loadPVs(); }} onClose={() => setShowPVModal(false)} />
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

  const loadReports = useCallback((from = fromDate, to = toDate) => {
    setLoading(true);
    axios.get(`${API}/cash-reports?from=${from}&to=${to}`)
      .then((r) => setReports(r.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [fromDate, toDate]);

  const loadCashiers = (date) => {
    axios.get(`${API}/cash-reports/cashiers${date ? `?date=${date}` : ''}`)
      .then((r) => setCashiers(r.data || []))
      .catch(() => {});
  };

  useEffect(() => { loadReports(); loadCashiers(todayStr()); }, []); // eslint-disable-line
  useEffect(() => { if (showForm) loadCashiers(formDate); }, [formDate, showForm]);

  const handleDateChange = (field, val) => {
    const next = { from: fromDate, to: toDate, [field]: val };
    if (field === 'from') setFromDate(val);
    else setToDate(val);
    loadReports(next.from, next.to);
  };

  const openNew = () => { setFormDate(todayStr()); setEditTarget(null); setFormCashier(null); setShowForm(true); };
  const openEdit = (rep) => {
    setFormDate(rep.date); setEditTarget(rep);
    setFormCashier({ id: rep.cashier_id, full_name: rep.cashier_name });
    setShowForm(true);
  };

  const statusSt = (s) => STATUS_STYLE[s] || { bg: C.bgApp, color: C.textMuted };

  const chartData = useMemo(() => reports.map((r) => ({
    date: r.date,
    expected: parseFloat(r.expected || 0),
    counted: parseFloat(r.physical_count || 0),
    difference: parseFloat(r.difference || 0),
    cashSales: parseFloat(r.cash_sales || 0),
    expenses: parseFloat(r.till_expenses || 0),
  })), [reports]);

  const statusPieData = useMemo(() => {
    const counts = {};
    reports.forEach((r) => {
      const s = r.status || 'Unknown';
      counts[s] = (counts[s] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [reports]);

  const hasReports = reports.length > 0;
  const totalExpected = chartData.reduce((s, r) => s + r.expected, 0);
  const totalCounted = chartData.reduce((s, r) => s + r.counted, 0);
  const totalDiff = totalCounted - totalExpected;

  const handlePrint = () => {
    const fmt = (v) => parseFloat(v || 0).toFixed(2);
    const tRows = reports.map((r, i) => {
      const diff = parseFloat(r.difference);
      return `<tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
        <td>${r.date}</td><td style="font-weight:600">${r.cashier_name}</td>
        <td style="text-align:right;color:${C.blue}">$${fmt(r.opening_float)}</td>
        <td style="text-align:right;color:${C.success}">$${fmt(r.cash_sales)}</td>
        <td style="text-align:right;color:${C.danger}">$${fmt(r.till_expenses)}</td>
        <td style="text-align:right;font-weight:700">$${fmt(r.expected)}</td>
        <td style="text-align:right;color:${C.primary};font-weight:700">$${fmt(r.physical_count)}</td>
        <td style="text-align:right;font-weight:800;color:${diff >= 0 ? C.success : C.danger}">${diff >= 0 ? '+' : ''}$${fmt(diff)}</td>
        <td style="text-align:center;font-weight:700;font-size:10px">${r.status}</td>
        <td style="font-size:10px;color:#6b7280">${r.comment || '—'}</td>
      </tr>`;
    }).join('');
    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('Cash Reports', 'Accounting — Till Reconciliation', `${fromDate} — ${toDate}`)}
      <table><thead><tr><th>Date</th><th>Cashier</th><th style="text-align:right">Float</th><th style="text-align:right">Cash Sales</th><th style="text-align:right">Expenses</th><th style="text-align:right">Expected</th><th style="text-align:right">Counted</th><th style="text-align:right">Difference</th><th style="text-align:center">Status</th><th>Comment</th></tr></thead>
      <tbody>${tRows}</tbody></table>${footer()}</body></html>`);
  };

  return (
    <div style={pageSt}>
      {/* Sticky header */}
      <div style={{
        position: 'sticky', top: 0, zIndex: 10,
        background: C.bgApp, paddingBottom: 12, marginBottom: 20,
        display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
        gap: 12, flexWrap: 'wrap',
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: C.textMain, letterSpacing: '-0.02em' }}>
            Cash Reports
          </h2>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 4 }}>
            End-of-shift till reconciliation per cashier
          </div>
        </div>
        {!showForm && (
          <button onClick={openNew} style={btnPrimary}>
            <MdAdd size={16} /> New Report
          </button>
        )}
      </div>

      {/* Stat cards */}
      {hasReports && (
        <div style={{ display: 'flex', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
          <StatCard
            icon={<MdShowChart />}
            label="Expected Total"
            value={`$${totalExpected.toFixed(2)}`}
            color={C.blue}
            sub={`${reports.length} report${reports.length !== 1 ? 's' : ''}`}
          />
          <StatCard
            icon={<MdShowChart />}
            label="Counted Total"
            value={`$${totalCounted.toFixed(2)}`}
            color={C.primary}
            sub={`${fromDate === toDate ? fromDate : `${fromDate} → ${toDate}`}`}
          />
          <StatCard
            icon={<MdShowChart />}
            label="Difference"
            value={`${totalDiff >= 0 ? '+' : ''}$${totalDiff.toFixed(2)}`}
            color={totalDiff >= 0 ? C.success : C.danger}
            sub={Math.abs(totalDiff) < 0.01 ? 'Perfect match' : totalDiff >= 0 ? 'Surplus' : 'Shortfall'}
          />
        </div>
      )}

      {/* Date filter */}
      <div style={{
        background: '#fff', border: `1px solid ${C.border}`,
        borderRadius: 12, padding: '12px 14px',
        marginBottom: 16, display: 'flex', gap: 10,
        alignItems: 'center', flexWrap: 'wrap',
      }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: C.textMuted }}>Date:</span>
        <input type="date" value={fromDate} onChange={(e) => handleDateChange('from', e.target.value)} style={ctlSt} />
        <span style={{ color: C.textLight, fontSize: 13 }}>to</span>
        <input type="date" value={toDate} onChange={(e) => handleDateChange('to', e.target.value)} style={ctlSt} />
        <button
          onClick={() => { const t = todayStr(); setFromDate(t); setToDate(t); loadReports(t, t); }}
          style={btnGhost}
        >
          Today
        </button>
        <button onClick={handlePrint} style={btnGhost}>
          <MdPrint size={15} /> Print
        </button>
        <button onClick={() => loadReports()} style={btnGhost}>
          <MdRefresh size={15} /> Refresh
        </button>
      </div>

      {showForm && (
        <>
          <div style={{
            background: '#fff', borderRadius: 12, padding: '14px 18px', marginBottom: 12,
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)', border: `1px solid ${C.border}`,
            display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
          }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: C.textMuted }}>Date:</span>
            <input type="date" value={formDate} onChange={(e) => {
              const d = e.target.value;
              setFormDate(d);
              if (!formCashier) return;
              const existing = reports.find((r) => r.date === d && r.cashier_id === formCashier.id);
              if (existing && !editTarget) toast.info(`${formCashier.full_name} already has a report for ${d} — loaded for edit.`);
              setEditTarget(existing || null);
            }} style={ctlSt} />
            <span style={{ fontSize: 13, fontWeight: 600, color: C.textMuted }}>Cashier:</span>
            <select value={formCashier?.id || ''} onChange={(e) => {
              const c = cashiers.find((c) => c.id === parseInt(e.target.value));
              if (!c) { setFormCashier(null); setEditTarget(null); return; }
              setFormCashier(c);
              const existing = reports.find((r) => r.date === formDate && r.cashier_id === c.id);
              if (existing) toast.info(`${c.full_name} already has a report for ${formDate} — loaded for edit.`);
              setEditTarget(existing || null);
            }} style={{ ...ctlSt, minWidth: 220 }}>
              <option value="">— Pick a cashier —</option>
              {cashiers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name}{c.role ? ` (${c.role})` : ''}
                </option>
              ))}
            </select>
            {!formCashier && (
              <span style={{ fontSize: 12, color: C.textLight, fontStyle: 'italic' }}>Pick a cashier to begin</span>
            )}
          </div>
          {formCashier && (
            <ReportForm
              key={`${formDate}-${formCashier.id}`}
              date={formDate}
              cashierId={formCashier.id}
              cashierName={formCashier.full_name}
              existing={editTarget}
              onSaved={() => { setShowForm(false); loadReports(); }}
              onCancel={() => setShowForm(false)}
            />
          )}
        </>
      )}

      {/* ── Charts ─────────────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 20, marginBottom: 24 }}>
        {/* Expected vs Counted */}
        <div style={chartCard}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18 }}>
            <div style={{ width: 4, height: 16, background: C.primary, borderRadius: 2 }} />
            <div style={{ fontSize: 13, fontWeight: 700, color: C.textMain, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Expected vs Counted
            </div>
          </div>
          {hasReports ? (
            <ResponsiveContainer width="100%" height={300}>
              <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.borderSoft} vertical={false} />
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
                  tickFormatter={(v) => `$${v}`}
                  width={60}
                />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(15,118,110,0.05)' }} />
                <Legend
                  wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
                  iconType="circle"
                  iconSize={8}
                />
                <Bar dataKey="expected" name="Expected" fill={C.blue} radius={[6, 6, 0, 0]} maxBarSize={40} />
                <Bar dataKey="counted" name="Counted" fill={C.primary} radius={[6, 6, 0, 0]} maxBarSize={40} />
                <Line
                  type="monotone"
                  dataKey="difference"
                  name="Difference"
                  stroke={C.danger}
                  strokeWidth={2.5}
                  strokeDasharray="6 3"
                  dot={{ fill: C.danger, r: 4, strokeWidth: 0 }}
                  activeDot={{ r: 6, fill: C.danger, stroke: '#fff', strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div style={{
              height: 280, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              color: C.textMuted, background: C.bgRow, borderRadius: 12, border: `1px dashed ${C.border}`,
            }}>
              <MdShowChart size={48} style={{ opacity: 0.3, marginBottom: 12, color: C.primary }} />
              <div style={{ fontSize: 14, fontWeight: 600, color: C.textMain }}>No cash reports in this period</div>
              <div style={{ fontSize: 12.5, marginTop: 4 }}>Chart will appear once reports are saved</div>
            </div>
          )}
        </div>

        {/* Status pie */}
        <div style={chartCard}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18 }}>
            <div style={{ width: 4, height: 16, background: C.primary, borderRadius: 2 }} />
            <div style={{ fontSize: 13, fontWeight: 700, color: C.textMain, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Status Distribution
            </div>
          </div>
          {statusPieData.length > 0 ? (
            <div style={{ position: 'relative' }}>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={statusPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={64}
                    outerRadius={96}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {statusPieData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              {/* Center label */}
              <div style={{
                position: 'absolute', inset: 0,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                pointerEvents: 'none', top: 0, height: 300,
              }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Reports
                </div>
                <div style={{ fontSize: 26, fontWeight: 800, color: C.textMain, fontVariantNumeric: 'tabular-nums' }}>
                  {reports.length}
                </div>
              </div>
              {/* Legend below */}
              <div style={{ marginTop: 4 }}>
                {statusPieData.map((d, i) => {
                  const pct = reports.length > 0 ? (d.value / reports.length) * 100 : 0;
                  return (
                    <div key={d.name} style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '6px 0', borderTop: i === 0 ? 'none' : `1px solid ${C.borderSoft}`, fontSize: 12.5,
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span style={{ width: 10, height: 10, borderRadius: '50%', background: PIE_COLORS[i % PIE_COLORS.length], flexShrink: 0 }} />
                        <span style={{ fontWeight: 600, color: C.textMain, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.name}</span>
                      </div>
                      <span style={{ fontWeight: 700, color: C.textMain, fontVariantNumeric: 'tabular-nums' }}>
                        {d.value} <span style={{ color: C.textMuted, fontWeight: 500 }}>({pct.toFixed(0)}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div style={{ height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.textMuted, fontSize: 13 }}>
              No data
            </div>
          )}
        </div>
      </div>

      {/* ── History table ──────────────────────────────────────────────── */}
      <div style={tableWrap}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: COLS.date }} />
              <col style={{ width: COLS.cashier }} />
              <col style={{ width: COLS.float }} />
              <col style={{ width: COLS.cash }} />
              <col style={{ width: COLS.expenses }} />
              <col style={{ width: COLS.expected }} />
              <col style={{ width: COLS.counted }} />
              <col style={{ width: COLS.diff }} />
              <col style={{ width: COLS.status }} />
              <col style={{ width: COLS.comment }} />
              <col style={{ width: COLS.actions }} />
            </colgroup>
            <thead>
              <tr style={{ background: C.textMain }}>
                {[
                  { label: 'Date', align: 'left' },
                  { label: 'Cashier', align: 'left' },
                  { label: 'Opening Float', align: 'right' },
                  { label: 'Cash Sales', align: 'right' },
                  { label: 'Expenses', align: 'right' },
                  { label: 'Expected', align: 'right' },
                  { label: 'Physical Count', align: 'right' },
                  { label: 'Difference', align: 'right' },
                  { label: 'Status', align: 'center' },
                  { label: 'Comment', align: 'left' },
                  { label: '', align: 'center' },
                ].map((h, i) => (
                  <th key={i} style={{
                    padding: '13px 14px', textAlign: h.align,
                    fontSize: 10.5, fontWeight: 700,
                    color: C.textLight, whiteSpace: 'nowrap',
                    letterSpacing: '0.05em', textTransform: 'uppercase',
                  }}>{h.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={11} style={{ padding: '40px', textAlign: 'center', color: C.textMuted, fontSize: 13.5 }}>Loading...</td></tr>
              )}
              {!loading && !hasReports && (
                <tr><td colSpan={11} style={{ padding: '40px', textAlign: 'center', color: C.textMuted }}>
                  <div style={{ fontSize: 15, fontWeight: 600, color: C.textMain, marginBottom: 4 }}>No cash reports for selected period</div>
                  <div style={{ fontSize: 13 }}>Create a new report or try a different date range</div>
                </td></tr>
              )}
              {reports.map((r, i) => {
                const ss = statusSt(r.status);
                return (
                  <tr key={r.id} style={{
                    borderBottom: `1px solid ${C.borderSoft}`,
                    background: i % 2 === 0 ? '#fff' : C.bgRow,
                    transition: 'background 0.12s',
                  }}
                    onMouseEnter={(e) => e.currentTarget.style.background = '#F1F5F9'}
                    onMouseLeave={(e) => e.currentTarget.style.background = i % 2 === 0 ? '#fff' : C.bgRow}
                  >
                    <td style={{ padding: '11px 14px', color: '#475569', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>{r.date}</td>
                    <td style={{ padding: '11px 14px', fontWeight: 600, color: C.textMain, verticalAlign: 'middle' }}>{r.cashier_name}</td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', color: C.blue, fontWeight: 600, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                      ${parseFloat(r.opening_float).toFixed(2)}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', color: C.success, fontWeight: 600, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                      ${parseFloat(r.cash_sales).toFixed(2)}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', color: C.danger, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                      ${parseFloat(r.till_expenses).toFixed(2)}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                      ${parseFloat(r.expected).toFixed(2)}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', color: C.primary, fontWeight: 700, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                      ${parseFloat(r.physical_count).toFixed(2)}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 800, color: parseFloat(r.difference) >= 0 ? C.success : C.danger, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' }}>
                      {parseFloat(r.difference) >= 0 ? '+' : ''}${parseFloat(r.difference).toFixed(2)}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'center', verticalAlign: 'middle' }}>
                      <span style={{
                        background: ss.bg, color: ss.color,
                        padding: '3px 10px', borderRadius: 20,
                        fontSize: 11, fontWeight: 700,
                        whiteSpace: 'nowrap', display: 'inline-block',
                      }}>{r.status}</span>
                    </td>
                    <td style={{ padding: '11px 14px', color: C.textMuted, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                      {r.comment || '—'}
                    </td>
                    <td style={{ padding: '11px 14px', verticalAlign: 'middle', textAlign: 'center' }}>
                      <button onClick={() => openEdit(r)} title="Edit report" style={{
                        background: 'none', border: 'none', color: C.blue, cursor: 'pointer', fontSize: 17,
                        padding: 6, borderRadius: 6, transition: 'background 0.15s',
                        display: 'inline-flex', alignItems: 'center',
                      }}
                        onMouseEnter={(e) => e.currentTarget.style.background = C.bgApp}
                        onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                      >
                        <MdEdit />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {hasReports && (
              <tfoot>
                <tr style={{ background: C.textMain }}>
                  <td colSpan={5} style={{ padding: '14px 14px', fontSize: 11, fontWeight: 700, color: C.textLight, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Total · {reports.length} report{reports.length !== 1 ? 's' : ''}
                  </td>
                  <td style={{ padding: '14px 14px', textAlign: 'right', fontSize: 13, fontWeight: 800, color: '#60A5FA', fontVariantNumeric: 'tabular-nums' }}>
                    ${totalExpected.toFixed(2)}
                  </td>
                  <td style={{ padding: '14px 14px', textAlign: 'right', fontSize: 13, fontWeight: 800, color: '#5EEAD4', fontVariantNumeric: 'tabular-nums' }}>
                    ${totalCounted.toFixed(2)}
                  </td>
                  <td style={{ padding: '14px 14px', textAlign: 'right', fontSize: 14, fontWeight: 800, color: totalDiff >= 0 ? '#5EEAD4' : '#F87171', fontVariantNumeric: 'tabular-nums' }}>
                    {totalDiff >= 0 ? '+' : ''}${totalDiff.toFixed(2)}
                  </td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}