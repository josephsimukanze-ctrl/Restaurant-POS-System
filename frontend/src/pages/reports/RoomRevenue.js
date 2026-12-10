import React, { useEffect, useState, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  MdRefresh,
  MdHotel,
  MdUndo,
  MdClose,
  MdCancel,
  MdSearch,
  MdPrint,
  MdFileDownload,
  MdAttachMoney,
  MdNightsStay,
  MdTrendingUp,
} from 'react-icons/md';

import {
  ComposedChart,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
  ResponsiveContainer,
} from 'recharts';

import { openPrint, a4, header, footer } from '../../utils/print';
import toast from '../../utils/toast';

const API = process.env.REACT_APP_API_URL || '/api';
const PAGE_SIZE = 25;

// ── Theme: one teal accent + neutral slate (matches Dashboard / reports) ─────
const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  primarySoft:  '#99F6E4',
  primaryMid:   '#5EEAD4',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  bgRow:        '#F8FAFC',
  border:       '#E2E8F0',
  borderSoft:   '#F1F5F9',
  danger:       '#DC2626',
  dangerLight:  '#FEF2F2',
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
};

const DONUT_COLORS = ['#0F766E', '#14B8A6', '#5EEAD4', '#94A3B8', '#CBD5E1', '#475569'];

const STATUS_STYLE = {
  checked_in:  { bg: THEME.primaryLight, color: THEME.primary,   label: 'Checked In' },
  checked_out: { bg: THEME.bgApp,        color: THEME.textMuted, label: 'Checked Out' },
  cancelled:   { bg: '#FEE2E2',          color: THEME.danger,    label: 'Cancelled' },
  reversed:    { bg: '#FEE2E2',          color: '#B91C1C',       label: 'Reversed' },
};

// ── Helpers ──────────────────────────────────────────────────────────────────
const num = (v) => parseFloat(v) || 0;
const money = (v) => `K${num(v).toFixed(2)}`;
const axisMoney = (v) => {
  const a = Math.abs(v);
  return `${v < 0 ? '-' : ''}K${a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a}`;
};
const truncate = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));
const deltaOf = (cur, prev) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Dates use the UTC calendar date, as the original report did.
const isoToday = () => new Date().toISOString().slice(0, 10);
const shiftDay = (key, n) => {
  const d = new Date(key + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const keyToDate = (k) => new Date(k + 'T00:00:00Z');
const diffDays = (a, b) => Math.round((keyToDate(b) - keyToDate(a)) / 86400000);
const dateKey = (v) => (v ? String(v).slice(0, 10) : null);
const fmtKey = (k) => {
  if (!k) return '—';
  const d = keyToDate(k);
  return isNaN(d)
    ? String(k)
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
const fmtShortKey = (k) =>
  keyToDate(k).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const PRESETS = [
  { key: 'today',     label: 'Today',      title: 'Today' },
  { key: 'yesterday', label: 'Yesterday',  title: 'Yesterday' },
  { key: '7d',        label: '7 days',     title: 'Last 7 Days',   days: 7 },
  { key: '1m',        label: '1 month',    title: 'Last 1 Month',  days: 30 },
  { key: '3m',        label: '3 months',   title: 'Last 3 Months', days: 90 },
  { key: '6m',        label: '6 months',   title: 'Last 6 Months', days: 180 },
  { key: '1y',        label: '1 year',     title: 'Last 1 Year',   days: 365 },
  { key: 'all',       label: 'All time',   title: 'All Time' },
];

const rangeFor = (key) => {
  const today = isoToday();
  if (key === 'all') return { from: '', to: '' };
  if (key === 'today') return { from: today, to: today };
  if (key === 'yesterday') {
    const y = shiftDay(today, -1);
    return { from: y, to: y };
  }
  const p = PRESETS.find((x) => x.key === key);
  return { from: shiftDay(today, -((p?.days || 1) - 1)), to: today };
};

const downloadCsv = (filename, headers, rows) => {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

function useEscape(onClose) {
  useEffect(() => {
    const h = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
}

/** Revenue over time, bucketed from the data itself (by check-out date). */
function buildRevenueTrend(counted) {
  const byKey = {};
  counted.forEach((r) => {
    const k = dateKey(r.check_out_date) || dateKey(r.check_in_date);
    if (k) byKey[k] = (byKey[k] || 0) + num(r.room_charge);
  });
  const keys = Object.keys(byKey).sort();
  if (keys.length === 0) return [];

  const min = keys[0];
  const max = keys[keys.length - 1];
  const span = diffDays(min, max) + 1;
  const gran = span <= 31 ? 'day' : span <= 200 ? 'week' : 'month';

  if (gran === 'day') {
    const out = [];
    for (let i = 0; i < span; i += 1) {
      const key = shiftDay(min, i);
      const d = keyToDate(key);
      out.push({
        key,
        total: byKey[key] || 0,
        label: span <= 7 ? `${DAY_LABELS[d.getUTCDay()]} ${d.getUTCDate()}` : fmtShortKey(key),
        full: fmtKey(key),
      });
    }
    return out;
  }

  const map = new Map();
  keys.forEach((key) => {
    const d = keyToDate(key);
    let bk;
    let label;
    let full;
    if (gran === 'week') {
      const ws = shiftDay(key, -((d.getUTCDay() + 6) % 7));
      bk = ws;
      label = fmtShortKey(ws);
      full = `Week of ${fmtShortKey(ws)}, ${ws.slice(0, 4)}`;
    } else {
      bk = key.slice(0, 7);
      label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
      full = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    }
    if (!map.has(bk)) map.set(bk, { key: bk, total: 0, label, full });
    map.get(bk).total += byKey[key];
  });
  return Array.from(map.values());
}

const CHART_CARD = {
  background: '#fff',
  borderRadius: 16,
  padding: '20px 22px',
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  border: `1px solid ${THEME.border}`,
  minWidth: 0,
};

// ── UI pieces ────────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, sub, delta, tone }) {
  const color = tone === 'danger' ? THEME.danger : THEME.primary;
  return (
    <div style={{ background: '#fff', borderRadius: 14, padding: '16px 18px', flex: '1 1 0', minWidth: 185, border: `1px solid ${THEME.border}`, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', display: 'flex', alignItems: 'center', gap: 14, position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />
      <div style={{ width: 42, height: 42, borderRadius: 12, background: tone === 'danger' ? THEME.dangerLight : THEME.primaryLight, color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 21, fontWeight: 800, color: tone === 'danger' ? THEME.danger : THEME.textMain, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        <div style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 500, marginTop: 2 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: THEME.textLight, marginTop: 2 }}>{sub}</div>}
        {delta && delta.pct !== null && (
          <div style={{ fontSize: 11, fontWeight: 700, marginTop: 3, color: delta.pct >= 0 ? THEME.primary : THEME.danger }}>
            {delta.pct >= 0 ? '▲' : '▼'} {Math.abs(delta.pct).toFixed(1)}%{' '}
            <span style={{ color: THEME.textLight, fontWeight: 500 }}>vs previous period</span>
          </div>
        )}
      </div>
    </div>
  );
}

function CardTitle({ children, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: THEME.textMain, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        <span style={{ width: 4, height: 14, background: THEME.primary, borderRadius: 2 }} />
        {children}
      </div>
      {right}
    </div>
  );
}


/** Donut with live centre label + legend. Shows zero-value statuses in legend. */
function DonutCard({ title, data, centerLabel = 'Total', format = money }) {
  const [hover, setHover] = useState(null);

  // Keep all statuses for the legend.
  const allItems = data || [];

  // Only positive values should create donut slices.
  const chartItems = allItems.filter((d) => Number(d.value) > 0);

  const total = allItems.reduce((s, d) => s + Number(d.value || 0), 0);
  const hv = hover !== null
    ? allItems.find((d) => d.name === hover)
    : null;

  return (
    <div style={CHART_CARD}>
      <CardTitle>{title}</CardTitle>

      {chartItems.length === 0 ? (
        <div style={{
          height: 180,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: THEME.textMuted,
          fontSize: 14
        }}>
          No data
        </div>
      ) : (
        <div style={{ position: 'relative', height: 180 }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartItems}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={58}
                outerRadius={82}
                paddingAngle={chartItems.length > 1 ? 3 : 0}
                stroke="none"
                onMouseEnter={(_, i) =>
                  setHover(chartItems[i]?.name || null)
                }
                onMouseLeave={() => setHover(null)}
              >
                {chartItems.map((d) => (
                  <Cell
                    key={d.name}
                    fill={d.color}
                    opacity={hover === null || hover === d.name ? 1 : 0.35}
                    style={{ transition: 'opacity 0.15s', outline: 'none' }}
                  />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>

          <div style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            textAlign: 'center'
          }}>
            <div style={{
              fontSize: 11,
              fontWeight: 600,
              color: THEME.textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              maxWidth: 100,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}>
              {hv ? hv.name : centerLabel}
            </div>

            <div style={{
              fontSize: 19,
              fontWeight: 800,
              color: THEME.textMain,
              marginTop: 2,
              fontVariantNumeric: 'tabular-nums'
            }}>
              {format(hv ? hv.value : total)}
            </div>

            {hv && total > 0 && (
              <div style={{
                fontSize: 12,
                fontWeight: 700,
                color: THEME.primary,
                marginTop: 1
              }}>
                {((hv.value / total) * 100).toFixed(0)}%
              </div>
            )}
          </div>
        </div>
      )}

      {/* Legend: always show every status, including zero values. */}
      <div style={{ marginTop: 10 }}>
        {allItems.map((d) => {
          const value = Number(d.value || 0);
          const pct = total > 0 ? (value / total) * 100 : 0;

          return (
            <div
              key={d.name}
              onMouseEnter={() => setHover(d.name)}
              onMouseLeave={() => setHover(null)}
              style={{
                padding: '7px 10px',
                margin: '0 -10px',
                borderRadius: 10,
                background: hover === d.name ? THEME.bgApp : 'transparent',
                transition: 'background 0.15s'
              }}
            >
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 13
              }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  minWidth: 0
                }}>
                  <span style={{
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    background: d.color,
                    flexShrink: 0
                  }} />
                  <span style={{
                    fontWeight: 600,
                    color: THEME.textMain,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {d.name}
                  </span>
                </div>

                <div style={{
                  display: 'flex',
                  gap: 8,
                  alignItems: 'baseline',
                  flexShrink: 0
                }}>
                  <span style={{
                    fontSize: 12,
                    color: THEME.textMuted,
                    fontVariantNumeric: 'tabular-nums'
                  }}>
                    {format(value)}
                  </span>

                  <span style={{
                    fontWeight: 800,
                    color: THEME.textMain,
                    minWidth: 34,
                    textAlign: 'right'
                  }}>
                    {Math.round(pct)}%
                  </span>
                </div>
              </div>

              <div style={{
                height: 5,
                borderRadius: 3,
                background: THEME.bgApp,
                marginTop: 6,
                overflow: 'hidden'
              }}>
                <div style={{
                  width: `${pct}%`,
                  height: '100%',
                  background: d.color,
                  borderRadius: 3
                }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


// ── Reverse modal ────────────────────────────────────────────────────────────
function ReverseModal({ booking, onReversed, onClose }) {
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [saving, setSaving] = useState(false);

  useEscape(onClose);

  const submit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast.warning('Reason is required');
      return;
    }
    if (!password) {
      toast.warning('Manager password is required');
      return;
    }
    setSaving(true);
    try {
      await axios.post(`${API}/bookings/${booking.id}/reverse`, {
        manager_password: password,
        reason: reason.trim(),
      });
      toast.success(`Booking ${booking.booking_number || ''} reversed`);
      onReversed();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to reverse booking');
    } finally {
      setSaving(false);
    }
  };

  const inSt = {
    width: '100%',
    padding: '10px 12px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 10,
    fontSize: 14,
    outline: 'none',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
  };
  const lblSt = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 };

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: 16 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 16, padding: 28, width: 460, maxWidth: '100%', boxShadow: '0 24px 64px rgba(0,0,0,0.3)' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <h3 style={{ margin: 0, color: THEME.danger, fontSize: 17 }}>Reverse Booking</h3>
            <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 2 }}>
              {booking.booking_number ? `${booking.booking_number} · ` : ''}Room {booking.room_number} · {booking.guest_name}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: THEME.bgApp, border: 'none', width: 32, height: 32, borderRadius: '50%', cursor: 'pointer', color: THEME.textMuted, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <MdClose size={18} />
          </button>
        </div>

        {/* Booking summary */}
        <div style={{ background: THEME.bgRow, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: 13 }}>
          {[
            ['Stay', `${fmtKey(dateKey(booking.check_in_date))} → ${fmtKey(dateKey(booking.check_out_date))}`],
            ['Nights', booking.num_nights],
            ['Room charge', money(booking.room_charge)],
          ].map(([l, v]) => (
            <div key={l} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
              <span style={{ color: THEME.textMuted }}>{l}</span>
              <strong style={{ color: THEME.textMain }}>{v}</strong>
            </div>
          ))}
        </div>

        <div style={{ background: THEME.dangerLight, border: '1px solid #FECACA', borderRadius: 10, padding: '10px 14px', marginBottom: 18, fontSize: 13, color: '#B91C1C' }}>
          ⚠ Reversal removes this booking's revenue from reports. It cannot be undone without a database edit and requires manager authorisation.
        </div>

        <form onSubmit={submit}>
          <div style={{ marginBottom: 14 }}>
            <label style={lblSt}>Reason for reversal *</label>
            <textarea
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="e.g. Wrong booking entered, refund issued, double entry..."
              style={{ ...inSt, resize: 'vertical' }}
            />
          </div>
          <div style={{ marginBottom: 20 }}>
            <label style={lblSt}>Manager Password *</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPw ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter manager / administrator password"
                style={{ ...inSt, paddingRight: 56 }}
              />
              <button
                type="button"
                onClick={() => setShowPw((p) => !p)}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: THEME.textMuted, fontSize: 13 }}
              >
                {showPw ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="submit"
              disabled={saving}
              style={{ flex: 1, padding: '12px', background: saving ? '#94A3B8' : THEME.danger, color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <MdCancel /> {saving ? 'Reversing...' : 'Confirm Reverse'}
            </button>
            <button type="button" onClick={onClose} style={{ padding: '12px 20px', background: THEME.bgApp, border: 'none', borderRadius: 10, fontSize: 14, cursor: 'pointer' }}>
              Back
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Table columns (sortable) ─────────────────────────────────────────────────
const COLUMNS = [
  { label: 'Room',          key: 'room_number' },
  { label: 'Type',          key: 'room_type' },
  { label: 'Guest',         key: 'guest_name' },
  { label: 'Check In',      key: 'check_in_date' },
  { label: 'Check Out',     key: 'check_out_date' },
  { label: 'Nights',        key: 'num_nights',     num: true, align: 'center' },
  { label: 'Rate/Night',    key: 'rate_per_night', num: true, align: 'right' },
  { label: 'Room Charge',   key: 'room_charge',    num: true, align: 'right' },
  { label: 'Checked In By', key: 'checked_in_by' },
  { label: 'Status',        key: 'status' },
  { label: '',              key: null },
];

// ── Main ─────────────────────────────────────────────────────────────────────
export default function RoomRevenue() {
  const initial = rangeFor('today');
  const [preset, setPreset]       = useState('today');
  const [from, setFrom]           = useState(initial.from);
  const [to, setTo]               = useState(initial.to);
  const [cashierId, setCashierId] = useState('');
  const [cashiers, setCashiers]   = useState([]);

  const [rows, setRows]           = useState([]);
  const [prevRows, setPrevRows]   = useState(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState(false);

  const [search, setSearch]             = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sort, setSort]                 = useState({ key: null, dir: 'desc' });
  const [page, setPage]                 = useState(1);
  const [reverseTarget, setReverseTarget] = useState(null);

  const reqId = useRef(0);
  const prevReq = useRef(0);

  const rangeValid = !from || !to || from <= to;
  const todayKey = isoToday();

  const load = useCallback(() => {
    if (!rangeValid) return;
    const id = ++reqId.current;
    setLoading(true);
    setError(false);
    const params = {};
    if (from) params.from = from;
    if (to) params.to = to;
    if (cashierId) params.cashier_id = cashierId;
    axios
      .get(`${API}/reports/room-revenue`, { params })
      .then((r) => { if (id === reqId.current) setRows(Array.isArray(r.data) ? r.data : []); })
      .catch(() => { if (id === reqId.current) { setRows([]); setError(true); } })
      .finally(() => { if (id === reqId.current) setLoading(false); });
  }, [from, to, cashierId, rangeValid]);

  // Previous period of equal length, for comparison (only for bounded ranges)
  const loadPrevious = useCallback(() => {
    if (!from || !to || !rangeValid) { setPrevRows(null); return; }
    const id = ++prevReq.current;
    const days = diffDays(from, to) + 1;
    const params = { from: shiftDay(from, -days), to: shiftDay(from, -1) };
    if (cashierId) params.cashier_id = cashierId;
    axios
      .get(`${API}/reports/room-revenue`, { params })
      .then((r) => { if (id === prevReq.current) setPrevRows(Array.isArray(r.data) ? r.data : []); })
      .catch(() => { if (id === prevReq.current) setPrevRows(null); });
  }, [from, to, cashierId, rangeValid]);

  useEffect(() => {
    axios.get(`${API}/cash-reports/cashiers`).then((r) => setCashiers(r.data || [])).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadPrevious(); }, [loadPrevious]);
  useEffect(() => { setPage(1); }, [rows, search, statusFilter, sort]);

  // ── Range controls ──
  const handlePreset = (e) => {
    const v = e.target.value;
    setPreset(v);
    if (v === 'custom') return;
    const r = rangeFor(v);
    setFrom(r.from);
    setTo(r.to);
  };
  const handleFrom = (e) => { setFrom(e.target.value); setPreset('custom'); };
  const handleTo   = (e) => { setTo(e.target.value);   setPreset('custom'); };
  const clear = () => {
    const r = rangeFor('today');
    setPreset('today'); setFrom(r.from); setTo(r.to);
    setCashierId(''); setSearch(''); setStatusFilter('all');
  };
  const refresh = () => { load(); loadPrevious(); };

  // ── Derived data ──
  const isCounted = (r) => r.status !== 'cancelled' && r.status !== 'reversed';
  const counted = rows.filter(isCounted);
  const totalRevenue = counted.reduce((s, r) => s + num(r.room_charge), 0);
  const totalNights = counted.reduce((s, r) => s + parseInt(r.num_nights || 0, 10), 0);
  const avgRevPerNight = totalNights > 0 ? totalRevenue / totalNights : 0;
  const avgStay = counted.length > 0 ? totalNights / counted.length : 0;
  const checkedOut = rows.filter((r) => r.status === 'checked_out').length;
  const checkedIn = rows.filter((r) => r.status === 'checked_in').length;
  const reversedCount = rows.filter((r) => r.status === 'reversed').length;
  const cancelledCount = rows.filter((r) => r.status === 'cancelled').length;
  const voidCount = reversedCount + cancelledCount;

  const prevCounted = (prevRows || []).filter(isCounted);
  const prevRevenue = prevCounted.reduce((s, r) => s + num(r.room_charge), 0);
  const prevNights = prevCounted.reduce((s, r) => s + parseInt(r.num_nights || 0, 10), 0);
  const prevAdr = prevNights > 0 ? prevRevenue / prevNights : 0;
  const revenueDelta = prevRows ? { pct: deltaOf(totalRevenue, prevRevenue) } : null;
  const bookingsDelta = prevRows ? { pct: deltaOf(counted.length, prevCounted.length) } : null;
  const nightsDelta = prevRows ? { pct: deltaOf(totalNights, prevNights) } : null;
  const adrDelta = prevRows ? { pct: deltaOf(avgRevPerNight, prevAdr) } : null;

  const q = search.trim().toLowerCase();
  const filtered = rows.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (!q) return true;
    return [r.room_number, r.room_type, r.guest_name, r.booking_number, r.checked_in_by]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  const sorted = [...filtered].sort((a, b) => {
    if (!sort.key) return 0;
    const col = COLUMNS.find((c) => c.key === sort.key);
    let cmp;
    if (col?.num) cmp = num(a[sort.key]) - num(b[sort.key]);
    else cmp = String(a[sort.key] ?? '').localeCompare(String(b[sort.key] ?? ''), undefined, { numeric: true });
    return sort.dir === 'asc' ? cmp : -cmp;
  });

  const fCounted = filtered.filter(isCounted);
  const fRevenue = fCounted.reduce((s, r) => s + num(r.room_charge), 0);
  const fNights = fCounted.reduce((s, r) => s + parseInt(r.num_nights || 0, 10), 0);
  const isFiltered = Boolean(q) || statusFilter !== 'all';

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSort = (key) => {
    if (!key) return;
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }));
  };

  // ── Chart data ──
  const trendData = buildRevenueTrend(counted);

  const typeMap = {};
  counted.forEach((r) => {
    const k = r.room_type || 'Unspecified';
    typeMap[k] = (typeMap[k] || 0) + num(r.room_charge);
  });
  const typeSorted = Object.entries(typeMap).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  const typeData = typeSorted.slice(0, 5).map((d, i) => ({ ...d, color: DONUT_COLORS[i] }));
  if (typeSorted.length > 5) {
    typeData.push({ name: 'Other', value: typeSorted.slice(5).reduce((s, d) => s + d.value, 0), color: DONUT_COLORS[5] });
  }

  const roomMap = {};
  counted.forEach((r) => {
    const k = `Room ${r.room_number}`;
    if (!roomMap[k]) roomMap[k] = { name: k, total: 0, bookings: 0, nights: 0 };
    roomMap[k].total += num(r.room_charge);
    roomMap[k].bookings += 1;
    roomMap[k].nights += parseInt(r.num_nights || 0, 10);
  });
  const topRooms = Object.values(roomMap).sort((a, b) => b.total - a.total).slice(0, 10);

  const staffMap = {};
  counted.forEach((r) => {
    const k = r.checked_in_by || '—';
    if (!staffMap[k]) staffMap[k] = { name: k, total: 0, bookings: 0 };
    staffMap[k].total += num(r.room_charge);
    staffMap[k].bookings += 1;
  });
  const staffData = Object.values(staffMap).sort((a, b) => b.total - a.total).slice(0, 8);

  const statusData = [
    { name: 'Checked Out', value: checkedOut,     color: DONUT_COLORS[0] },
    { name: 'Checked In',  value: checkedIn,      color: DONUT_COLORS[2] },
    { name: 'Cancelled',   value: cancelledCount, color: DONUT_COLORS[4] },
    { name: 'Reversed',    value: reversedCount,  color: THEME.danger },
  ];

  const hasRevenue = counted.length > 0 && totalRevenue > 0;

  // ── Export / print ──
  const handleExport = () => {
    downloadCsv(
      `room-revenue_${from || 'all'}_${to || 'all'}.csv`,
      ['Booking #', 'Room', 'Type', 'Guest', 'Check In', 'Check Out', 'Nights', 'Rate/Night', 'Room Charge', 'Checked In By', 'Status'],
      sorted.map((r) => [
        r.booking_number || '', r.room_number, r.room_type || '', r.guest_name,
        dateKey(r.check_in_date) || '', dateKey(r.check_out_date) || '',
        r.num_nights, num(r.rate_per_night).toFixed(2), num(r.room_charge).toFixed(2),
        r.checked_in_by || '', (STATUS_STYLE[r.status] || STATUS_STYLE.checked_out).label,
      ])
    );
  };

  const handlePrint = () => {
    const tRows = sorted.map((r, i) => {
      const ss = STATUS_STYLE[r.status] || STATUS_STYLE.checked_out;
      const isVoid = !isCounted(r);
      return `<tr style="${isVoid ? 'opacity:.6;background:#fff1f2' : i % 2 === 1 ? 'background:#fafafa' : ''}">
        <td style="font-weight:700">Room ${esc(r.room_number)}</td>
        <td>${esc(r.room_type || '—')}</td>
        <td style="font-weight:600">${esc(r.guest_name)}</td>
        <td>${fmtKey(dateKey(r.check_in_date))}</td>
        <td>${fmtKey(dateKey(r.check_out_date))}</td>
        <td style="text-align:center">${esc(r.num_nights)}</td>
        <td style="text-align:right">${money(r.rate_per_night)}</td>
        <td style="text-align:right;font-weight:700;${isVoid ? 'text-decoration:line-through;color:#9ca3af' : 'color:#0f766e'}">${money(r.room_charge)}</td>
        <td style="font-size:10px">${ss.label}</td>
      </tr>`;
    }).join('');

    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('Room Revenue', 'Reports', from || to ? `${from || '…'} — ${to || '…'}` : 'All time')}
      <div class="stats" style="grid-template-columns:repeat(5,1fr)">
        <div class="stat"><div class="stat-lbl">Total Revenue</div><div class="stat-val" style="color:#0f766e">${money(fRevenue)}</div></div>
        <div class="stat"><div class="stat-lbl">Bookings</div><div class="stat-val">${fCounted.length}</div></div>
        <div class="stat"><div class="stat-lbl">Total Nights</div><div class="stat-val">${fNights}</div></div>
        <div class="stat"><div class="stat-lbl">Avg / Night</div><div class="stat-val">${money(fNights > 0 ? fRevenue / fNights : 0)}</div></div>
        <div class="stat"><div class="stat-lbl">Reversed / Cancelled</div><div class="stat-val" style="color:#dc2626">${filtered.length - fCounted.length}</div></div>
      </div>
      <table><thead><tr><th>Room</th><th>Type</th><th>Guest</th><th>Check In</th><th>Check Out</th><th style="text-align:center">Nights</th><th style="text-align:right">Rate/Night</th><th style="text-align:right">Room Charge</th><th>Status</th></tr></thead>
      <tbody>${tRows}</tbody>
      <tfoot><tr class="tot"><td colspan="5">Total${filtered.length !== fCounted.length ? ' (excludes reversed/cancelled)' : ''}</td><td style="text-align:center">${fNights}</td><td></td><td style="text-align:right;color:#0f766e">${money(fRevenue)}</td><td></td></tr></tfoot>
      </table>${footer()}</body></html>`);
  };

  // ── Styles ──
  const inputSt = {
    height: 40,
    boxSizing: 'border-box',
    padding: '0 14px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 10,
    fontSize: 13.5,
    outline: 'none',
    background: '#fff',
    color: THEME.textMain,
    fontFamily: 'inherit',
  };
  const labelSt = { fontSize: 11, fontWeight: 700, color: THEME.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 5 };
  const btnGhost = {
    display: 'flex', alignItems: 'center', gap: 6, background: '#fff', border: `1.5px solid ${THEME.border}`,
    borderRadius: 10, padding: '0 16px', height: 40, fontSize: 13.5, fontWeight: 600, color: THEME.textMain,
  };
  const chip = (active) => ({
    padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer',
    border: `1px solid ${active ? THEME.primary : THEME.border}`,
    background: active ? THEME.primaryLight : '#fff',
    color: active ? THEME.primary : THEME.textMuted,
  });
  const td = (extra) => ({ padding: '12px 16px', fontSize: 13, verticalAlign: 'middle', ...extra });

  const activePreset = PRESETS.find((p) => p.key === preset);
  const rangeLabel = !from && !to ? 'All bookings' : from === to ? from : `${from || '…'} → ${to || '…'}`;
  const exportDisabled = sorted.length === 0;

  const statusChips = [
    ['all', 'All', rows.length],
    ['checked_in', 'Checked In', checkedIn],
    ['checked_out', 'Checked Out', checkedOut],
    ['reversed', 'Reversed', reversedCount],
    ['cancelled', 'Cancelled', cancelledCount],
  ].filter(([k, , n]) => k === 'all' || n > 0 || statusFilter === k);

  return (
    <div style={{ padding: '28px 32px', background: THEME.bgApp, minHeight: '100%', fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 16, position: 'sticky', top: 0, zIndex: 10, background: THEME.bgApp, paddingBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain, letterSpacing: '-0.02em' }}>Room Revenue</h2>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 4 }}>
            Room charges by booking · <strong style={{ color: THEME.textMain }}>{activePreset ? activePreset.title : 'Custom range'}</strong> ({rangeLabel})
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button onClick={refresh} style={{ ...btnGhost, cursor: 'pointer' }}><MdRefresh size={18} /> Refresh</button>
          <button onClick={handleExport} disabled={exportDisabled} style={{ ...btnGhost, cursor: exportDisabled ? 'not-allowed' : 'pointer', opacity: exportDisabled ? 0.5 : 1 }}>
            <MdFileDownload size={18} /> Export CSV
          </button>
          <button
            onClick={handlePrint}
            disabled={exportDisabled}
            style={{ ...btnGhost, background: THEME.primary, borderColor: THEME.primary, color: '#fff', fontWeight: 700, cursor: exportDisabled ? 'not-allowed' : 'pointer', opacity: exportDisabled ? 0.5 : 1 }}
          >
            <MdPrint size={18} /> Print
          </button>
        </div>
      </div>

      {/* ── Filters ── */}
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-end', marginBottom: 16, flexWrap: 'wrap', background: '#fff', padding: '16px 18px', borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', border: `1px solid ${THEME.border}` }}>
        <div>
          <div style={labelSt}>Date range</div>
          <select value={preset} onChange={handlePreset} style={{ ...inputSt, fontWeight: 600, minWidth: 130, cursor: 'pointer' }}>
            {PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            <option value="custom">Custom range</option>
          </select>
        </div>
        <div>
          <div style={labelSt}>From</div>
          <input type="date" value={from} max={to || todayKey} onChange={handleFrom} style={inputSt} />
        </div>
        <div>
          <div style={labelSt}>To</div>
          <input type="date" value={to} min={from || undefined} max={todayKey} onChange={handleTo} style={inputSt} />
        </div>
        <div>
          <div style={labelSt}>Cashier</div>
          <select value={cashierId} onChange={(e) => setCashierId(e.target.value)} style={{ ...inputSt, minWidth: 180, cursor: 'pointer' }}>
            <option value="">All</option>
            {cashiers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
          </select>
        </div>
        <button onClick={clear} style={{ height: 40, padding: '0 18px', background: THEME.bgApp, border: 'none', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: THEME.textMain }}>
          Reset Today
        </button>
      </div>

      {!rangeValid && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: THEME.warningLight, color: '#92400E', border: `1px solid ${THEME.warning}55`, borderRadius: 10, fontSize: 13, fontWeight: 500 }}>
          "From" date must be on or before the "To" date.
        </div>
      )}

      {error && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: THEME.dangerLight, color: '#991B1B', border: `1px solid ${THEME.danger}40`, borderRadius: 10, fontSize: 13, fontWeight: 500, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span>Couldn't load room revenue.</span>
          <button onClick={load} style={{ background: '#fff', border: `1px solid ${THEME.danger}55`, color: '#991B1B', borderRadius: 6, padding: '4px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Retry</button>
        </div>
      )}

      {/* ── Summary cards ── */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
        <StatCard icon={<MdAttachMoney />} label="Total Revenue" value={money(totalRevenue)} delta={revenueDelta} sub={voidCount > 0 ? 'Excludes reversed / cancelled' : null} />
        <StatCard icon={<MdHotel />} label="Bookings" value={counted.length} delta={bookingsDelta} sub={`${checkedOut} checked out · ${checkedIn} in house`} />
        <StatCard icon={<MdNightsStay />} label="Total Nights" value={totalNights} delta={nightsDelta} sub={counted.length > 0 ? `Avg stay ${avgStay.toFixed(1)} nights` : null} />
        <StatCard icon={<MdTrendingUp />} label="Avg Revenue / Night" value={money(avgRevPerNight)} delta={adrDelta} />
        {voidCount > 0 && (
          <StatCard icon={<MdCancel />} label="Reversed / Cancelled" value={voidCount} tone="danger" sub={`${reversedCount} reversed · ${cancelledCount} cancelled`} />
        )}
      </div>

      {/* ── Charts ── */}
      {hasRevenue && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 20, marginBottom: 20 }}>
            <div style={CHART_CARD}>
              <CardTitle right={<span style={{ fontSize: 12, color: THEME.textLight, fontWeight: 500 }}>by check-out date</span>}>
                Revenue Trend
              </CardTitle>
              {trendData.length > 0 ? (
                <ResponsiveContainer width="100%" height={280}>
                  <ComposedChart data={trendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="rrFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={THEME.primary} stopOpacity={0.25} />
                        <stop offset="100%" stopColor={THEME.primary} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="4 4" vertical={false} stroke={THEME.border} />
                    <XAxis dataKey="label" fontSize={12} tick={{ fill: THEME.textMuted, fontWeight: 500 }} axisLine={false} tickLine={false} dy={8} minTickGap={14} />
                    <YAxis fontSize={12} tick={{ fill: THEME.textMuted }} tickFormatter={axisMoney} axisLine={false} tickLine={false} width={56} allowDecimals={false} domain={[0, 'auto']} />
                    <Tooltip
                      formatter={(v) => [money(v), 'Revenue']}
                      labelFormatter={(label, payload) => (payload && payload[0] ? payload[0].payload.full : label)}
                      labelStyle={{ color: THEME.textMain, fontWeight: 700, marginBottom: 4 }}
                      contentStyle={{ borderRadius: 12, border: `1px solid ${THEME.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '10px 14px' }}
                      cursor={{ stroke: THEME.primary, strokeWidth: 1, strokeDasharray: '4 4' }}
                    />
                    <Area type="monotone" dataKey="total" stroke="none" fill="url(#rrFill)" />
                    <Line
                      type="monotone"
                      dataKey="total"
                      stroke={THEME.primary}
                      strokeWidth={3}
                     dot={{ fill: THEME.primary, r: 5, strokeWidth: 0 }}
                      activeDot={{ r: 6, fill: '#fff', stroke: THEME.primary, strokeWidth: 2 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div style={{ height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', color: THEME.textMuted, fontSize: 14, textAlign: 'center' }}>
                  Pick a longer range to see the revenue trend
                </div>
              )}
            </div>

            <DonutCard title="Revenue by Room Type" data={typeData} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 20, marginBottom: 24 }}>
            <div style={CHART_CARD}>
              <CardTitle>Top Rooms by Revenue</CardTitle>
              <ResponsiveContainer width="100%" height={Math.max(220, topRooms.length * 38 + 20)}>
                <BarChart data={topRooms} layout="vertical" margin={{ top: 4, right: 64, bottom: 0, left: 0 }} barCategoryGap="24%">
                  <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke={THEME.border} />
                  <XAxis type="number" hide domain={[0, 'auto']} />
                  <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 12, fill: THEME.textMain, fontWeight: 500 }} axisLine={false} tickLine={false} />
                  <Tooltip
  formatter={(value) => [money(value), 'Revenue']}
  contentStyle={{
    borderRadius: 12,
    border: `1px solid ${THEME.border}`,
    boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
    padding: '10px 14px',
  }}
  cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }}
/>
                  <Bar dataKey="total" fill={THEME.primary} radius={[0, 6, 6, 0]} maxBarSize={22}>
                    <LabelList dataKey="total" position="right" formatter={(v) => money(v)} style={{ fontSize: 11, fontWeight: 700, fill: THEME.textMuted }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <DonutCard title="Bookings by Status" data={statusData} centerLabel="Bookings" format={(v) => String(Math.round(v))} />

            {staffData.length > 1 && (
              <div style={CHART_CARD}>
                <CardTitle>Revenue by Staff</CardTitle>
                <ResponsiveContainer width="100%" height={Math.max(220, staffData.length * 38 + 20)}>
                  <BarChart data={staffData} layout="vertical" margin={{ top: 4, right: 64, bottom: 0, left: 0 }} barCategoryGap="24%">
                    <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke={THEME.border} />
                    <XAxis type="number" hide domain={[0, 'auto']} />
                    <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12, fill: THEME.textMain, fontWeight: 500 }} tickFormatter={(v) => truncate(v, 16)} axisLine={false} tickLine={false} />
                   <Tooltip
  formatter={(value) => [money(value), 'Revenue']}
  contentStyle={{
    borderRadius: 12,
    border: `1px solid ${THEME.border}`,
    boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
    padding: '10px 14px',
  }}
  cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }}
/>
                    <Bar dataKey="total" fill={THEME.primaryMid} radius={[0, 6, 6, 0]} maxBarSize={22}>
                      <LabelList dataKey="total" position="right" formatter={(v) => money(v)} style={{ fontSize: 11, fontWeight: 700, fill: THEME.textMuted }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      )}

      {/* ── Table ── */}
      <div style={{ background: '#fff', borderRadius: 16, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', border: `1px solid ${THEME.border}`, overflow: 'hidden' }}>
        <div style={{ padding: '14px 20px', borderBottom: `1px solid ${THEME.borderSoft}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: THEME.textMain }}>Bookings</div>
            <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>{rows.length} record{rows.length !== 1 ? 's' : ''} · Click a column to sort</div>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {statusChips.map(([k, label, n]) => (
                <button key={k} onClick={() => setStatusFilter(k)} style={chip(statusFilter === k)}>{label} ({n})</button>
              ))}
            </div>
            <div style={{ position: 'relative' }}>
              <MdSearch size={16} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: THEME.textLight }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search room, guest, booking #…"
                style={{ ...inputSt, height: 36, paddingLeft: 32, width: 240 }}
              />
            </div>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 1100, borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: THEME.bgRow, borderBottom: `1px solid ${THEME.border}` }}>
                {COLUMNS.map((c, i) => {
                  const active = sort.key === c.key && c.key;
                  return (
                    <th
                      key={i}
                      onClick={() => toggleSort(c.key)}
                      style={{ padding: '13px 16px', textAlign: c.align || 'left', fontSize: 11, fontWeight: 700, color: active ? THEME.textMain : THEME.textMuted, letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', cursor: c.key ? 'pointer' : 'default', userSelect: 'none' }}
                    >
                      {c.label}{active ? (sort.dir === 'desc' ? ' ▼' : ' ▲') : ''}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {loading && (
                <tr><td colSpan={11} style={{ padding: 40, textAlign: 'center', color: THEME.textMuted }}>Loading...</td></tr>
              )}
              {!loading && !error && rows.length === 0 && (
                <tr>
                  <td colSpan={11} style={{ padding: 40, textAlign: 'center', color: THEME.textMuted }}>
                    <MdHotel style={{ fontSize: 40, marginBottom: 8, color: THEME.textLight }} />
                    <div>No bookings in this period</div>
                  </td>
                </tr>
              )}
              {!loading && rows.length > 0 && sorted.length === 0 && (
                <tr><td colSpan={11} style={{ padding: 40, textAlign: 'center', color: THEME.textMuted }}>No bookings match your search.</td></tr>
              )}

              {!loading && pageRows.map((row, i) => {
                const ss = STATUS_STYLE[row.status] || STATUS_STYLE.checked_out;
                const isVoid = !isCounted(row);
                const dimmed = isVoid ? { opacity: 0.55, textDecoration: 'line-through' } : {};
                return (
                  <tr
                    key={row.id}
                    style={{ borderBottom: `1px solid ${THEME.borderSoft}`, background: row.status === 'reversed' ? '#FFF1F2' : i % 2 === 0 ? '#fff' : THEME.bgRow }}
                  >
                    <td style={td({ fontWeight: 700, color: THEME.textMain, fontSize: 14, ...dimmed })}>
                      Room {row.room_number}
                      {row.booking_number && <div style={{ fontSize: 11, color: THEME.textLight, fontWeight: 500 }}>{row.booking_number}</div>}
                    </td>
                    <td style={td({ color: '#374151', ...dimmed })}>{row.room_type || '—'}</td>
                    <td style={td({ fontSize: 14, fontWeight: 600, color: THEME.textMain, ...dimmed })}>{row.guest_name}</td>
                    <td style={td({ color: THEME.textMuted, whiteSpace: 'nowrap', ...dimmed })}>{fmtKey(dateKey(row.check_in_date))}</td>
                    <td style={td({ color: THEME.textMuted, whiteSpace: 'nowrap', ...dimmed })}>{fmtKey(dateKey(row.check_out_date))}</td>
                    <td style={td({ color: '#374151', textAlign: 'center', ...dimmed })}>{row.num_nights}</td>
                    <td style={td({ color: '#374151', textAlign: 'right', fontVariantNumeric: 'tabular-nums', ...dimmed })}>{money(row.rate_per_night)}</td>
                    <td style={td({ fontSize: 15, fontWeight: 700, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: isVoid ? THEME.textMuted : THEME.primary, textDecoration: isVoid ? 'line-through' : 'none' })}>
                      {money(row.room_charge)}
                    </td>
                    <td style={td({ color: THEME.textMuted, ...dimmed })}>{row.checked_in_by || '—'}</td>
                    <td style={td()}>
                      <span style={{ background: ss.bg, color: ss.color, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>{ss.label}</span>
                    </td>
                    <td style={td()}>
                      {row.status === 'checked_out' && (
                        <button
                          onClick={() => setReverseTarget(row)}
                          title="Reverse this booking (manager password required)"
                          style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: '1px solid #FCA5A5', color: THEME.danger, borderRadius: 8, padding: '5px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                        >
                          <MdUndo size={14} /> Reverse
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {sorted.length > 0 && (
              <tfoot>
                <tr style={{ background: THEME.bgRow, borderTop: `2px solid ${THEME.border}` }}>
                  <td colSpan={5} style={{ padding: '14px 16px', fontWeight: 700, fontSize: 13, color: THEME.textMain }}>
                    Total{isFiltered ? ' (filtered)' : ''} · {fCounted.length} booking{fCounted.length !== 1 ? 's' : ''}
                    {filtered.length !== fCounted.length ? ' (excludes reversed/cancelled)' : ''}
                  </td>
                  <td style={{ padding: '14px 16px', fontWeight: 700, fontSize: 13, color: THEME.textMain, textAlign: 'center' }}>{fNights}</td>
                  <td />
                  <td style={{ padding: '14px 16px', fontWeight: 800, fontSize: 15, color: THEME.primary, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{money(fRevenue)}</td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {sorted.length > PAGE_SIZE && (
          <div style={{ padding: '12px 20px', borderTop: `1px solid ${THEME.borderSoft}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 12, color: THEME.textMuted }}>
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, sorted.length)} of {sorted.length}
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button onClick={() => setPage(safePage - 1)} disabled={safePage <= 1} style={{ ...btnGhost, height: 32, padding: '0 12px', fontSize: 12.5, opacity: safePage <= 1 ? 0.5 : 1, cursor: safePage <= 1 ? 'not-allowed' : 'pointer' }}>Previous</button>
              <span style={{ fontSize: 12, fontWeight: 700, color: THEME.textMain, padding: '0 6px' }}>{safePage} / {pageCount}</span>
              <button onClick={() => setPage(safePage + 1)} disabled={safePage >= pageCount} style={{ ...btnGhost, height: 32, padding: '0 12px', fontSize: 12.5, opacity: safePage >= pageCount ? 0.5 : 1, cursor: safePage >= pageCount ? 'not-allowed' : 'pointer' }}>Next</button>
            </div>
          </div>
        )}
      </div>

      {reverseTarget && (
        <ReverseModal
          booking={reverseTarget}
          onClose={() => setReverseTarget(null)}
          onReversed={() => {
            setReverseTarget(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}