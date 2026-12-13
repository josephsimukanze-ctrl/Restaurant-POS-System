import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  MdSearch,
  MdRefresh,
  MdReceipt,
  MdDateRange,
  MdPerson,
  MdFileDownload,
  MdKeyboardArrowUp,
  MdKeyboardArrowDown,
  MdErrorOutline,
} from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

const THEME = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  primaryLight: '#F0FDFA',
  primarySoft:  '#99F6E4',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  bgRow:        '#F8FAFC',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  warning:      '#F59E0B',
  blue:         '#3B82F6',
  slate:        '#CBD5E1',
};

const PAGE_SIZE = 50;

/* -------------------------------------------------------------------------- */
/*                                Date helpers                                */
/* -------------------------------------------------------------------------- */

const DAY_MS = 86400000;
const KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

// Local calendar date (NOT toISOString, which shifts the day for UTC+2 users)
const pad2 = (n) => String(n).padStart(2, '0');
const toLocalKey = (d) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayISO = () => toLocalKey(new Date());
const isoDaysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toLocalKey(d);
};

const keyOf = (v) => {
  const k = v ? String(v).slice(0, 10) : '';
  return KEY_RE.test(k) ? k : '';
};
const keyToMs = (k) => Date.parse(`${k}T00:00:00Z`);
const msToKey = (ms) => new Date(ms).toISOString().slice(0, 10);
const addKeyDays = (k, n) => msToKey(keyToMs(k) + n * DAY_MS);
const keyDiff = (a, b) => Math.round((keyToMs(b) - keyToMs(a)) / DAY_MS);

const fmtKey = (k) => {
  if (!k) return '—';
  const d = new Date(keyToMs(k));
  return Number.isNaN(d.getTime())
    ? k
    : d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
};

const PRESETS = [
  { id: '7', label: 'Last 7 days' },
  { id: '30', label: 'Last 30 days' },
  { id: '90', label: 'Last 90 days' },
  { id: 'month', label: 'This month' },
  { id: 'year', label: 'This year' },
  { id: 'all', label: 'All time' },
  { id: 'custom', label: 'Custom range' },
];

function presetRange(preset) {
  const today = new Date();
  switch (preset) {
    case '7':
      return { from: isoDaysAgo(6), to: todayISO() };
    case '30':
      return { from: isoDaysAgo(29), to: todayISO() };
    case '90':
      return { from: isoDaysAgo(89), to: todayISO() };
    case 'month':
      return {
        from: toLocalKey(new Date(today.getFullYear(), today.getMonth(), 1)),
        to: todayISO(),
      };
    case 'year':
      return {
        from: toLocalKey(new Date(today.getFullYear(), 0, 1)),
        to: todayISO(),
      };
    case 'all':
      return { from: '', to: '' };
    default:
      return null;
  }
}

/* ------------------------------ Bucketing --------------------------------- */

function pickGranularity(startKey, endKey) {
  const span = keyDiff(startKey, endKey) + 1;
  if (span <= 45) return 'day';
  if (span <= 200) return 'week';
  return 'month';
}

function bucketKey(key, gran) {
  if (gran === 'day') return key;
  if (gran === 'month') return `${key.slice(0, 7)}-01`;
  const ms = keyToMs(key);
  const dow = (new Date(ms).getUTCDay() + 6) % 7; // Monday = 0
  return msToKey(ms - dow * DAY_MS);
}

function nextBucket(key, gran) {
  if (gran === 'day') return addKeyDays(key, 1);
  if (gran === 'week') return addKeyDays(key, 7);
  const d = new Date(keyToMs(key));
  d.setUTCMonth(d.getUTCMonth() + 1);
  return msToKey(d.getTime());
}

function bucketLabel(key, gran) {
  const d = new Date(keyToMs(key));
  if (gran === 'month') {
    return d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  }
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });
}

function bucketTooltip(key, gran) {
  const d = new Date(keyToMs(key));
  if (gran === 'month') {
    return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }
  const full = d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return gran === 'week' ? `Week of ${full}` : full;
}

/* -------------------------------------------------------------------------- */
/*                               Number helpers                               */
/* -------------------------------------------------------------------------- */

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

const money = (v) =>
  `K${num(v).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const compactMoney = (v) => {
  const n = num(v);
  const abs = Math.abs(n);
  if (abs >= 1e6) return `K${(n / 1e6).toFixed(abs >= 1e7 ? 0 : 1)}M`;
  if (abs >= 1e3) return `K${(n / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}k`;
  return `K${Math.round(n)}`;
};

const pct = (a, b) => (b > 0 ? (a / b) * 100 : 0);

function niceScale(maxValue, ticks = 4) {
  if (!(maxValue > 0)) return { max: 4, step: 1 };
  const rough = maxValue / ticks;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const norm = rough / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  return { max: Math.ceil(maxValue / step) * step, step };
}

const natural = (a, b) =>
  String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true });

/* -------------------------------------------------------------------------- */
/*                               Chart helpers                                */
/* -------------------------------------------------------------------------- */

function useWidth(ref) {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const update = () => setWidth(el.clientWidth);
    update();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }

    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [ref]);

  return width;
}

function LineChart({
  labels,
  tooltipLabels,
  series,
  height = 270,
  formatValue,
  formatTick,
}) {
  const wrapRef = useRef(null);
  const width = useWidth(wrapRef);
  const [hover, setHover] = useState(null);
  const gid = useRef(`lc${Math.random().toString(36).slice(2, 8)}`).current;

  const n = labels.length;
  const pad = { l: 58, r: 18, t: 14, b: 32 };
  const plotW = Math.max(10, width - pad.l - pad.r);
  const plotH = height - pad.t - pad.b;

  const maxVal = Math.max(0, ...series.flatMap((s) => s.values));
  const { max, step } = niceScale(maxVal);
  const tickCount = Math.round(max / step);
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => i * step);

  const x = (i) => pad.l + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v) => pad.t + plotH - (v / max) * plotH;

  const labelEvery = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 70))));

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const idx = n <= 1 ? 0 : Math.round((px / plotW) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, idx)));
  };

  const tooltipLeft =
    hover === null ? 0 : Math.max(80, Math.min(width - 80, x(hover)));

  return (
    <div ref={wrapRef} style={{ position: 'relative', width: '100%' }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label="Trend chart"
          style={{ display: 'block', overflow: 'visible' }}
        >
          <defs>
            {series.map((s, si) => (
              <linearGradient key={si} id={`${gid}-${si}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.22" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>

          {/* Grid + y axis */}
          {ticks.map((tv) => (
            <g key={tv}>
              <line
                x1={pad.l}
                x2={pad.l + plotW}
                y1={y(tv)}
                y2={y(tv)}
                stroke={THEME.border}
                strokeDasharray={tv === 0 ? '0' : '4 4'}
              />
              <text
                x={pad.l - 8}
                y={y(tv) + 4}
                textAnchor="end"
                fontSize="11"
                fill={THEME.textMuted}
              >
                {formatTick ? formatTick(tv) : tv}
              </text>
            </g>
          ))}

          {/* X labels */}
          {labels.map((l, i) =>
            i % labelEvery === 0 ? (
              <text
                key={i}
                x={x(i)}
                y={height - 10}
                textAnchor="middle"
                fontSize="11"
                fill={THEME.textMuted}
              >
                {l}
              </text>
            ) : null
          )}

          {/* Areas + lines */}
          {series.map((s, si) => {
            if (s.values.length === 0) return null;
            const line = s.values
              .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(v)}`)
              .join(' ');
            const area = `${line} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`;
            return (
              <g key={s.name}>
                {s.area && <path d={area} fill={`url(#${gid}-${si})`} />}
                <path
                  d={line}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {n <= 45 &&
                  s.values.map((v, i) => (
                    <circle key={i} cx={x(i)} cy={y(v)} r="2.8" fill="#fff" stroke={s.color} strokeWidth="1.6" />
                  ))}
              </g>
            );
          })}

          {/* Hover guide */}
          {hover !== null && (
            <g>
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={pad.t}
                y2={pad.t + plotH}
                stroke={THEME.textLight}
                strokeDasharray="3 3"
              />
              {series.map((s) => (
                <circle
                  key={s.name}
                  cx={x(hover)}
                  cy={y(s.values[hover] ?? 0)}
                  r="5"
                  fill={s.color}
                  stroke="#fff"
                  strokeWidth="2"
                />
              ))}
            </g>
          )}

          {/* Pointer capture */}
          <rect
            x={pad.l}
            y={pad.t}
            width={plotW}
            height={plotH}
            fill="transparent"
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
            style={{ touchAction: 'pan-y' }}
          />
        </svg>
      )}

      {hover !== null && width > 0 && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: tooltipLeft,
            transform: 'translate(-50%, -4px)',
            background: THEME.textMain,
            color: '#fff',
            borderRadius: 10,
            padding: '8px 12px',
            fontSize: 12,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            boxShadow: '0 8px 20px rgba(15,23,42,0.25)',
            zIndex: 3,
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            {(tooltipLabels || labels)[hover]}
          </div>
          {series.map((s) => (
            <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.color }} />
              <span style={{ opacity: 0.85 }}>{s.name}:</span>
              <strong>{formatValue ? formatValue(s.values[hover] ?? 0) : s.values[hover]}</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Donut({ segments, size = 150, stroke = 22, centerTop, centerBottom }) {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const total = segments.reduce((s, x) => s + x.value, 0);
  let acc = 0;

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} role="img" aria-label="Payment status">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={THEME.bgApp}
          strokeWidth={stroke}
        />
        {total > 0 &&
          segments.map((s) => {
            const len = (s.value / total) * C;
            const el = (
              <circle
                key={s.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={stroke}
                strokeDasharray={`${len} ${C - len}`}
                strokeDashoffset={-acc}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            acc += len;
            return el;
          })}
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: 22, fontWeight: 800, color: THEME.textMain, lineHeight: 1.1 }}>
          {centerTop}
        </div>
        <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 2 }}>{centerBottom}</div>
      </div>
    </div>
  );
}

function BarList({ items, formatValue, emptyText }) {
  const top = Math.max(...items.map((i) => i.value), 0);

  if (items.length === 0 || top <= 0) {
    return (
      <div style={{ color: THEME.textMuted, fontSize: 13.5, padding: '18px 0' }}>
        {emptyText || 'No data for this period'}
      </div>
    );
  }

  return (
    <div>
      {items.map((item) => (
        <div key={item.label} style={{ marginBottom: 11 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 10,
              fontSize: 13,
              marginBottom: 4,
            }}
          >
            <span style={{ fontWeight: 700, color: THEME.textMain, minWidth: 0, overflowWrap: 'anywhere' }}>
              {item.label}
              {item.sub && (
                <span style={{ color: THEME.textMuted, fontWeight: 500 }}> · {item.sub}</span>
              )}
            </span>
            <span style={{ fontWeight: 800, color: THEME.textMain, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
              {formatValue ? formatValue(item.value) : item.value}
            </span>
          </div>
          <div style={{ height: 7, background: THEME.bgApp, borderRadius: 4, overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.max(3, (item.value / top) * 100)}%`,
                height: '100%',
                background: item.color || THEME.primary,
                borderRadius: 4,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                               Small pieces                                 */
/* -------------------------------------------------------------------------- */

function StatCard({ label, value, color = THEME.textMain, sub, delta }) {
  const showDelta = delta !== null && delta !== undefined && Number.isFinite(delta);
  const up = showDelta && delta >= 0;

  return (
    <div
      style={{
        background: '#fff',
        border: `1px solid ${THEME.border}`,
        borderRadius: 14,
        padding: '16px 18px',
        flex: '1 1 0',
        minWidth: 150,
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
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
          fontSize: 11,
          color: THEME.textMuted,
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          fontWeight: 700,
          marginBottom: 6,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 22,
          color,
          fontWeight: 800,
          fontVariantNumeric: 'tabular-nums',
          lineHeight: 1.15,
          overflowWrap: 'anywhere',
        }}
      >
        {value}
      </div>
      {(sub || showDelta) && (
        <div style={{ fontSize: 11.5, marginTop: 5, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {showDelta && (
            <span
              style={{
                fontWeight: 800,
                color: up ? '#047857' : THEME.danger,
                background: up ? THEME.successLight : THEME.dangerLight,
                borderRadius: 10,
                padding: '1px 7px',
              }}
            >
              {up ? '▲' : '▼'} {Math.abs(delta).toFixed(0)}%
            </span>
          )}
          {sub && <span style={{ color: THEME.textMuted }}>{sub}</span>}
        </div>
      )}
    </div>
  );
}

const cardStyle = {
  background: '#fff',
  border: `1px solid ${THEME.border}`,
  borderRadius: 16,
  padding: '20px 22px',
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  minWidth: 0,
};

const cardTitle = {
  fontSize: 12,
  fontWeight: 800,
  color: THEME.textMuted,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
};

const btn = {
  background: '#fff',
  color: THEME.textMain,
  border: `1px solid ${THEME.border}`,
  borderRadius: 10,
  padding: '9px 14px',
  fontSize: 12.5,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  fontFamily: 'inherit',
};

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

const COLUMNS = [
  { id: 'booking', label: 'Booking #', align: 'left', get: (s) => s.bookingNo },
  { id: 'guest', label: 'Guest', align: 'left', get: (s) => s.guest },
  { id: 'phone', label: 'Phone', align: 'left', get: (s) => s.phone },
  { id: 'room', label: 'Room', align: 'left', get: (s) => s.room },
  { id: 'in', label: 'Check-in', align: 'left', get: (s) => s.inKey },
  { id: 'out', label: 'Check-out', align: 'left', get: (s) => s.outKey },
  { id: 'nights', label: 'Nights', align: 'right', get: (s) => s.nights },
  { id: 'charged', label: 'Charged', align: 'right', get: (s) => s.charged },
  { id: 'paid', label: 'Paid', align: 'right', get: (s) => s.paid },
  { id: 'balance', label: 'Balance', align: 'right', get: (s) => s.balance },
  { id: 'bill', label: 'Bill', align: 'center', get: null },
];

export default function GuestHistory() {
  const navigate = useNavigate();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [preset, setPreset] = useState('30');
  const [from, setFrom] = useState(isoDaysAgo(29));
  const [to, setTo] = useState(todayISO());
  const [search, setSearch] = useState('');
  const [searchFocus, setSearchFocus] = useState(false);
  const [payFilter, setPayFilter] = useState('all');
  const [metric, setMetric] = useState('revenue');

  const [sortKey, setSortKey] = useState('out');
  const [sortDir, setSortDir] = useState('desc');
  const [shown, setShown] = useState(PAGE_SIZE);

  const tableScrollRef = useRef(null);
  const abortRef = useRef(null);

  const load = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError('');

    axios
      .get(`${API}/bookings`, {
        params: { status: 'checked_out' },
        signal: controller.signal,
      })
      .then((r) => setBookings(Array.isArray(r.data) ? r.data : []))
      .catch((err) => {
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        setBookings([]);
        setError(err.response?.data?.error || 'Could not load guest history. Please try again.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
  }, []);

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, [load]);

  /* ----------------------------- Normalised rows ----------------------------- */

  const stays = useMemo(
    () =>
      bookings.map((b) => {
        const charged = num(b.total_amount || b.room_charge);
        const paid = num(b.amount_paid);
        return {
          id: b.id,
          raw: b,
          bookingNo: b.booking_number || `#${b.id}`,
          guest: b.guest_name || '',
          phone: b.guest_phone || '',
          room: b.room_number || '',
          inKey: keyOf(b.check_in_date),
          outKey: keyOf(b.check_out_date || b.actual_check_out_date),
          nights: parseInt(b.num_nights || 0, 10) || 0,
          charged,
          paid,
          balance: charged - paid,
          hay: [
            b.guest_name,
            b.guest_phone,
            b.passport_no,
            b.id_number,
            b.booking_number,
            b.room_number,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase(),
        };
      }),
    [bookings]
  );

  const matches = useCallback(
    (s, f, t) => {
      if (f && s.outKey && s.outKey < f) return false;
      if (t && s.outKey && s.outKey > t) return false;
      if (payFilter === 'owing' && !(s.balance > 0.005)) return false;
      if (payFilter === 'paid' && !(s.balance <= 0.005)) return false;
      const q = search.trim().toLowerCase();
      if (q && !s.hay.includes(q)) return false;
      return true;
    },
    [payFilter, search]
  );

  const rangeInvalid = Boolean(from && to && from > to);

  const filtered = useMemo(
    () => (rangeInvalid ? [] : stays.filter((s) => matches(s, from, to))),
    [stays, matches, from, to, rangeInvalid]
  );

  const totals = useMemo(() => {
    const tot = filtered.reduce(
      (a, s) => {
        a.bookings += 1;
        a.nights += s.nights;
        a.charged += s.charged;
        a.paid += s.paid;
        return a;
      },
      { bookings: 0, nights: 0, charged: 0, paid: 0 }
    );
    tot.balance = tot.charged - tot.paid;
    tot.avgStay = tot.bookings > 0 ? tot.nights / tot.bookings : 0;
    tot.collection = pct(tot.paid, tot.charged);
    return tot;
  }, [filtered]);

  // The same totals for the period just before this one (for the ▲ ▼ comparison)
  const previous = useMemo(() => {
    if (!from || !to || rangeInvalid) return null;
    const len = keyDiff(from, to) + 1;
    const prevTo = addKeyDays(from, -1);
    const prevFrom = addKeyDays(prevTo, -(len - 1));
    const rows = stays.filter((s) => s.outKey && matches(s, prevFrom, prevTo));
    return {
      label: `previous ${len} day${len === 1 ? '' : 's'}`,
      bookings: rows.length,
      nights: rows.reduce((a, s) => a + s.nights, 0),
      charged: rows.reduce((a, s) => a + s.charged, 0),
      paid: rows.reduce((a, s) => a + s.paid, 0),
    };
  }, [stays, matches, from, to, rangeInvalid]);

  const delta = (cur, prev) =>
    previous && prev > 0 ? ((cur - prev) / prev) * 100 : null;

  /* ------------------------------ Chart data ------------------------------ */

  const chart = useMemo(() => {
    const dated = filtered.filter((s) => s.outKey);
    if (dated.length === 0) return null;

    const keys = dated.map((s) => s.outKey).sort();
    const start = from || keys[0];
    const end = to || keys[keys.length - 1];
    if (!start || !end || start > end) return null;

    const gran = pickGranularity(start, end);

    const buckets = [];
    const index = {};
    let cursor = bucketKey(start, gran);
    const last = bucketKey(end, gran);
    let guard = 0;
    while (cursor <= last && guard < 1000) {
      index[cursor] = buckets.length;
      buckets.push({ key: cursor, stays: 0, nights: 0, charged: 0, paid: 0 });
      cursor = nextBucket(cursor, gran);
      guard += 1;
    }

    dated.forEach((s) => {
      const i = index[bucketKey(s.outKey, gran)];
      if (i === undefined) return;
      buckets[i].stays += 1;
      buckets[i].nights += s.nights;
      buckets[i].charged += s.charged;
      buckets[i].paid += s.paid;
    });

    return {
      gran,
      labels: buckets.map((b) => bucketLabel(b.key, gran)),
      tips: buckets.map((b) => bucketTooltip(b.key, gran)),
      buckets,
    };
  }, [filtered, from, to]);

  const donut = useMemo(() => {
    let paidFull = 0;
    let owing = 0;
    let credit = 0;
    let owingAmount = 0;
    filtered.forEach((s) => {
      if (s.balance > 0.005) {
        owing += 1;
        owingAmount += s.balance;
      } else if (s.balance < -0.005) credit += 1;
      else paidFull += 1;
    });
    return { paidFull, owing, credit, owingAmount };
  }, [filtered]);

  const topRooms = useMemo(() => {
    const map = {};
    filtered.forEach((s) => {
      const k = s.room || '—';
      if (!map[k]) map[k] = { label: `Room ${k}`, value: 0, stays: 0 };
      map[k].value += s.charged;
      map[k].stays += 1;
    });
    return Object.values(map)
      .sort((a, b) => b.value - a.value)
      .slice(0, 8)
      .map((r) => ({ ...r, sub: `${r.stays} stay${r.stays === 1 ? '' : 's'}` }));
  }, [filtered]);

  const stayLengths = useMemo(() => {
    const groups = [
      { label: '1 night', test: (n) => n <= 1 },
      { label: '2 nights', test: (n) => n === 2 },
      { label: '3 nights', test: (n) => n === 3 },
      { label: '4–6 nights', test: (n) => n >= 4 && n <= 6 },
      { label: '7+ nights', test: (n) => n >= 7 },
    ];
    return groups.map((g) => ({
      label: g.label,
      value: filtered.filter((s) => g.test(s.nights)).length,
      color: THEME.blue,
    }));
  }, [filtered]);

  const lineProps = useMemo(() => {
    if (!chart) return null;
    const b = chart.buckets;
    if (metric === 'stays') {
      return {
        series: [{ name: 'Stays', color: THEME.primary, area: true, values: b.map((x) => x.stays) }],
        formatValue: (v) => `${v}`,
        formatTick: (v) => `${v}`,
      };
    }
    if (metric === 'nights') {
      return {
        series: [{ name: 'Nights', color: THEME.blue, area: true, values: b.map((x) => x.nights) }],
        formatValue: (v) => `${v}`,
        formatTick: (v) => `${v}`,
      };
    }
    return {
      series: [
        { name: 'Charged', color: THEME.primary, area: true, values: b.map((x) => x.charged) },
        { name: 'Collected', color: THEME.success, area: false, values: b.map((x) => x.paid) },
      ],
      formatValue: money,
      formatTick: compactMoney,
    };
  }, [chart, metric]);

  /* ------------------------------ Table data ------------------------------ */

  const sorted = useMemo(() => {
    const col = COLUMNS.find((c) => c.id === sortKey && c.get);
    if (!col) return filtered;
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const va = col.get(a);
      const vb = col.get(b);
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return natural(va, vb) * dir;
    });
  }, [filtered, sortKey, sortDir]);

  useEffect(() => {
    setShown(PAGE_SIZE);
  }, [from, to, search, payFilter, sortKey, sortDir]);

  const toggleSort = (id) => {
    if (sortKey === id) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(id);
      setSortDir(id === 'out' || id === 'in' || id === 'charged' || id === 'paid' || id === 'balance' || id === 'nights' ? 'desc' : 'asc');
    }
  };

  const scrollTable = (dir) => {
    const el = tableScrollRef.current;
    if (!el) return;
    el.scrollBy({ top: dir * Math.max(240, el.clientHeight * 0.8), behavior: 'smooth' });
  };

  const exportCsv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'Booking #', 'Guest', 'Phone', 'Room', 'Check-in', 'Check-out',
      'Nights', 'Charged', 'Paid', 'Balance',
    ];
    const rows = sorted.map((s) => [
      s.bookingNo, s.guest, s.phone, s.room, s.inKey, s.outKey,
      s.nights, s.charged.toFixed(2), s.paid.toFixed(2), s.balance.toFixed(2),
    ]);
    const csv = [header, ...rows].map((r) => r.map(esc).join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `guest-history_${from || 'start'}_to_${to || 'today'}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const onPreset = (id) => {
    setPreset(id);
    const r = presetRange(id);
    if (r) {
      setFrom(r.from);
      setTo(r.to);
    }
  };

  const periodLabel =
    from && to
      ? `${fmtKey(from)} → ${fmtKey(to)}`
      : from
      ? `From ${fmtKey(from)}`
      : to
      ? `Up to ${fmtKey(to)}`
      : 'All time';

  const granLabel = chart
    ? chart.gran === 'day'
      ? 'per day'
      : chart.gran === 'week'
      ? 'per week'
      : 'per month'
    : '';

  /* ------------------------------- Render -------------------------------- */

  const dateInput = {
    padding: '4px 6px',
    border: 'none',
    fontSize: 13,
    outline: 'none',
    background: 'transparent',
    fontFamily: 'inherit',
  };

  return (
    <div
      style={{
        padding: '28px 32px',
        maxWidth: 1500,
        margin: '0 auto',
        fontFamily: 'Inter, system-ui, sans-serif',
        background: THEME.bgApp,
        minHeight: '100%',
        boxSizing: 'border-box',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          marginBottom: 22,
          gap: 12,
          flexWrap: 'wrap',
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
            Guest History
          </h2>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 4 }}>
            Past stays by check-out date · {periodLabel}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            onClick={exportCsv}
            disabled={sorted.length === 0}
            style={{ ...btn, opacity: sorted.length === 0 ? 0.5 : 1, cursor: sorted.length === 0 ? 'not-allowed' : 'pointer' }}
          >
            <MdFileDownload size={17} /> Export CSV
          </button>
          <button
            onClick={load}
            disabled={loading}
            style={{
              background: THEME.primary,
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              padding: '10px 18px',
              fontSize: 13.5,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              cursor: loading ? 'wait' : 'pointer',
              boxShadow: '0 4px 12px rgba(15,118,110,0.25)',
              fontFamily: 'inherit',
              opacity: loading ? 0.7 : 1,
            }}
          >
            <MdRefresh /> {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            background: THEME.dangerLight,
            border: '1px solid #FECACA',
            color: '#B91C1C',
            borderRadius: 12,
            padding: '12px 16px',
            marginBottom: 18,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13.5,
          }}
        >
          <MdErrorOutline size={20} />
          <span style={{ flex: 1 }}>{error}</span>
          <button onClick={load} style={{ ...btn, color: '#B91C1C', borderColor: '#FECACA' }}>
            Retry
          </button>
        </div>
      )}

      {/* Filters */}
      <div
        style={{
          display: 'flex',
          gap: 10,
          marginBottom: 20,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <select
          value={preset}
          onChange={(e) => onPreset(e.target.value)}
          aria-label="Date range"
          style={{
            height: 42,
            border: `1.5px solid ${THEME.border}`,
            borderRadius: 10,
            padding: '0 12px',
            fontSize: 13.5,
            fontWeight: 700,
            background: '#fff',
            color: THEME.textMain,
            fontFamily: 'inherit',
            cursor: 'pointer',
          }}
        >
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: '#fff',
            border: `1.5px solid ${rangeInvalid ? THEME.danger : THEME.border}`,
            borderRadius: 10,
            padding: '6px 10px',
          }}
        >
          <MdDateRange style={{ color: THEME.textMuted, fontSize: 16 }} />
          <input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => {
              setFrom(e.target.value);
              setPreset('custom');
            }}
            style={dateInput}
            title="Check-out date from"
          />
          <span style={{ color: THEME.textLight }}>→</span>
          <input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => {
              setTo(e.target.value);
              setPreset('custom');
            }}
            style={dateInput}
            title="Check-out date to"
          />
        </div>

        <select
          value={payFilter}
          onChange={(e) => setPayFilter(e.target.value)}
          aria-label="Payment status"
          style={{
            height: 42,
            border: `1.5px solid ${THEME.border}`,
            borderRadius: 10,
            padding: '0 12px',
            fontSize: 13.5,
            background: '#fff',
            color: THEME.textMain,
            fontFamily: 'inherit',
            cursor: 'pointer',
          }}
        >
          <option value="all">All payments</option>
          <option value="owing">Owing a balance</option>
          <option value="paid">Fully paid</option>
        </select>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flex: 1,
            minWidth: 260,
            background: '#fff',
            border: `1.5px solid ${searchFocus ? THEME.primary : THEME.border}`,
            borderRadius: 10,
            padding: '0 12px',
            boxShadow: searchFocus ? '0 0 0 3px rgba(15,118,110,0.10)' : 'none',
            transition: 'all 0.15s',
          }}
        >
          <MdSearch style={{ color: THEME.textMuted }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onFocus={() => setSearchFocus(true)}
            onBlur={() => setSearchFocus(false)}
            placeholder="Search name, phone, passport, booking #, room…"
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              padding: '12px 0',
              fontSize: 13,
              background: 'transparent',
              color: THEME.textMain,
              fontFamily: 'inherit',
            }}
          />
        </div>
      </div>

      {rangeInvalid && (
        <div
          role="alert"
          style={{
            background: '#FFFBEB',
            border: '1px solid #FDE68A',
            color: '#92400E',
            borderRadius: 10,
            padding: '10px 14px',
            marginBottom: 18,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          The start date is after the end date. Please fix the date range.
        </div>
      )}

      {/* Stat cards */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <StatCard
          label="Stays"
          value={totals.bookings}
          delta={delta(totals.bookings, previous?.bookings)}
          sub={previous ? `vs ${previous.label}` : undefined}
        />
        <StatCard
          label="Nights"
          value={totals.nights}
          sub={`Avg ${totals.avgStay.toFixed(1)} per stay`}
          delta={delta(totals.nights, previous?.nights)}
        />
        <StatCard
          label="Charged"
          value={money(totals.charged)}
          delta={delta(totals.charged, previous?.charged)}
          sub={previous ? `vs ${previous.label}` : undefined}
        />
        <StatCard
          label="Collected"
          value={money(totals.paid)}
          color={THEME.success}
          delta={delta(totals.paid, previous?.paid)}
          sub={`${totals.collection.toFixed(0)}% of charged`}
        />
        <StatCard
          label="Balance"
          value={money(totals.balance)}
          color={totals.balance > 0.005 ? THEME.danger : THEME.textMain}
          sub={donut.owing > 0 ? `${donut.owing} guest${donut.owing === 1 ? '' : 's'} owing` : 'Nothing owing'}
        />
      </div>

      {/* Charts */}
      {!loading && filtered.length > 0 && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
              gap: 16,
              marginBottom: 16,
            }}
          >
            {/* Trend line chart (wider) */}
            <div style={{ ...cardStyle, gridColumn: 'span 2', minWidth: 0 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                  marginBottom: 14,
                }}
              >
                <div>
                  <div style={cardTitle}>Trend over time</div>
                  <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 3 }}>
                    {metric === 'revenue' ? 'Charged vs collected' : metric === 'stays' ? 'Stays' : 'Nights sold'} {granLabel}
                  </div>
                </div>

                <div
                  style={{
                    display: 'inline-flex',
                    background: THEME.bgApp,
                    borderRadius: 10,
                    padding: 3,
                    gap: 3,
                  }}
                >
                  {[
                    ['revenue', 'Revenue'],
                    ['stays', 'Stays'],
                    ['nights', 'Nights'],
                  ].map(([id, label]) => {
                    const active = metric === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setMetric(id)}
                        aria-pressed={active}
                        style={{
                          border: 'none',
                          borderRadius: 8,
                          padding: '6px 14px',
                          fontSize: 12.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                          background: active ? '#fff' : 'transparent',
                          color: active ? THEME.textMain : THEME.textMuted,
                          boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {chart && lineProps ? (
                <>
                  <LineChart
                    labels={chart.labels}
                    tooltipLabels={chart.tips}
                    series={lineProps.series}
                    formatValue={lineProps.formatValue}
                    formatTick={lineProps.formatTick}
                  />
                  <div style={{ display: 'flex', gap: 18, marginTop: 8, flexWrap: 'wrap', fontSize: 12, color: THEME.textMuted }}>
                    {lineProps.series.map((s) => (
                      <span key={s.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 14, height: 3, borderRadius: 2, background: s.color }} />
                        {s.name}
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <div style={{ color: THEME.textMuted, padding: '40px 0', textAlign: 'center', fontSize: 13.5 }}>
                  Not enough dated stays to draw a trend.
                </div>
              )}
            </div>

            {/* Payment status donut */}
            <div style={cardStyle}>
              <div style={{ ...cardTitle, marginBottom: 14 }}>Payment status</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
                <Donut
                  segments={[
                    { label: 'Fully paid', value: donut.paidFull, color: THEME.success },
                    { label: 'Owing', value: donut.owing, color: THEME.danger },
                    { label: 'Overpaid', value: donut.credit, color: THEME.warning },
                  ]}
                  centerTop={`${pct(donut.paidFull, filtered.length).toFixed(0)}%`}
                  centerBottom="fully paid"
                />
                <div style={{ flex: 1, minWidth: 140 }}>
                  {[
                    ['Fully paid', donut.paidFull, THEME.success],
                    ['Owing', donut.owing, THEME.danger],
                    ['Overpaid', donut.credit, THEME.warning],
                  ].map(([label, count, color]) => (
                    <div
                      key={label}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginBottom: 8 }}
                    >
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: color }} />
                      <span style={{ flex: 1, color: THEME.textMuted }}>{label}</span>
                      <strong style={{ color: THEME.textMain }}>{count}</strong>
                    </div>
                  ))}
                  {donut.owing > 0 && (
                    <div
                      style={{
                        marginTop: 10,
                        paddingTop: 10,
                        borderTop: `1px dashed ${THEME.border}`,
                        fontSize: 12.5,
                        color: THEME.textMuted,
                      }}
                    >
                      Outstanding:{' '}
                      <strong style={{ color: THEME.danger }}>{money(donut.owingAmount)}</strong>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
              gap: 16,
              marginBottom: 24,
            }}
          >
            <div style={cardStyle}>
              <div style={{ ...cardTitle, marginBottom: 14 }}>Top rooms by revenue</div>
              <BarList items={topRooms} formatValue={money} />
            </div>

            <div style={cardStyle}>
              <div style={{ ...cardTitle, marginBottom: 14 }}>Length of stay</div>
              <BarList
                items={stayLengths}
                formatValue={(v) => `${v} stay${v === 1 ? '' : 's'}`}
              />
            </div>
          </div>
        </>
      )}

      {/* Table */}
      <div style={{ position: 'relative' }}>
        <div
          style={{
            background: '#fff',
            border: `1px solid ${THEME.border}`,
            borderRadius: 16,
            overflow: 'hidden',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          }}
        >
          {loading ? (
            <div style={{ padding: 48, textAlign: 'center', color: THEME.textMuted }}>Loading…</div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: 60, textAlign: 'center', color: THEME.textMuted }}>
              <div
                style={{
                  width: 88,
                  height: 88,
                  borderRadius: '50%',
                  background: THEME.bgApp,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 16px',
                }}
              >
                <MdPerson style={{ fontSize: 42, color: THEME.textLight }} />
              </div>
              <div style={{ fontSize: 16, fontWeight: 700, color: THEME.textMain, marginBottom: 4 }}>
                No stays found
              </div>
              <div style={{ fontSize: 13.5 }}>No checked-out guests match the current filters.</div>
            </div>
          ) : (
            <>
              <div
                ref={tableScrollRef}
                style={{
                  overflow: 'auto',
                  maxHeight: 'calc(100vh - 180px)',
                  minHeight: 240,
                  scrollBehavior: 'smooth',
                }}
              >
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 980 }}>
                  <thead>
                    <tr>
                      {COLUMNS.map((h) => {
                        const sortable = Boolean(h.get);
                        const active = sortKey === h.id;
                        return (
                          <th
                            key={h.id}
                            onClick={sortable ? () => toggleSort(h.id) : undefined}
                            aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                            style={{
                              position: 'sticky',
                              top: 0,
                              zIndex: 2,
                              background: THEME.textMain,
                              padding: '13px 14px',
                              textAlign: h.align,
                              color: active ? '#fff' : THEME.textLight,
                              fontSize: 11,
                              textTransform: 'uppercase',
                              letterSpacing: '0.05em',
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                              cursor: sortable ? 'pointer' : 'default',
                              userSelect: 'none',
                            }}
                          >
                            {h.label}
                            {active && <span style={{ marginLeft: 4 }}>{sortDir === 'asc' ? '▲' : '▼'}</span>}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.slice(0, shown).map((s) => {
                      const owed = s.balance > 0.005;
                      const credit = s.balance < -0.005;

                      return (
                        <tr
                          key={s.id}
                          onClick={() => navigate(`/lodge/bill/${s.id}`)}
                          style={{
                            borderBottom: `1px solid ${THEME.border}`,
                            cursor: 'pointer',
                            transition: 'background 0.12s',
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.background = THEME.bgRow)}
                          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                        >
                          <td
                            style={{
                              padding: '12px 14px',
                              color: THEME.primary,
                              fontWeight: 700,
                              fontFamily: 'ui-monospace, monospace',
                              fontSize: 12,
                            }}
                          >
                            {s.bookingNo}
                          </td>
                          <td style={{ padding: '12px 14px', color: THEME.textMain, fontWeight: 600 }}>
                            {s.guest || '—'}
                          </td>
                          <td style={{ padding: '12px 14px', color: THEME.textMuted }}>{s.phone || '—'}</td>
                          <td style={{ padding: '12px 14px', color: THEME.textMain, fontWeight: 500 }}>
                            {s.room || '—'}
                          </td>
                          <td style={{ padding: '12px 14px', color: THEME.textMuted, whiteSpace: 'nowrap' }}>
                            {fmtKey(s.inKey)}
                          </td>
                          <td style={{ padding: '12px 14px', color: THEME.textMuted, whiteSpace: 'nowrap' }}>
                            {fmtKey(s.outKey)}
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'right', color: THEME.textMain }}>
                            {s.nights}
                          </td>
                          <td
                            style={{
                              padding: '12px 14px',
                              textAlign: 'right',
                              color: THEME.textMain,
                              fontWeight: 600,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {money(s.charged)}
                          </td>
                          <td
                            style={{
                              padding: '12px 14px',
                              textAlign: 'right',
                              color: THEME.success,
                              fontWeight: 600,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {money(s.paid)}
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '3px 10px',
                                borderRadius: 20,
                                background: owed ? THEME.dangerLight : credit ? '#FFFBEB' : 'transparent',
                                color: owed ? THEME.danger : credit ? '#B45309' : THEME.textMuted,
                                fontWeight: owed || credit ? 700 : 500,
                                fontSize: owed || credit ? 12 : 13,
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {credit ? `${money(Math.abs(s.balance))} credit` : money(s.balance)}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/lodge/bill/${s.id}`);
                              }}
                              style={{
                                background: THEME.primary,
                                color: '#fff',
                                border: 'none',
                                borderRadius: 8,
                                padding: '6px 12px',
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontFamily: 'inherit',
                              }}
                            >
                              <MdReceipt /> View
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                  padding: '12px 16px',
                  borderTop: `1px solid ${THEME.border}`,
                  background: THEME.bgRow,
                  fontSize: 12.5,
                  color: THEME.textMuted,
                }}
              >
                <span>
                  Showing {Math.min(shown, sorted.length)} of {sorted.length} stays
                </span>
                {sorted.length > shown && (
                  <button onClick={() => setShown((c) => c + PAGE_SIZE)} style={btn}>
                    Show {Math.min(PAGE_SIZE, sorted.length - shown)} more
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {!loading && filtered.length > 0 && (
          <div
            style={{
              position: 'absolute',
              right: 16,
              bottom: 64,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              zIndex: 5,
            }}
          >
            {[
              { dir: -1, Icon: MdKeyboardArrowUp, label: 'Scroll up' },
              { dir: 1, Icon: MdKeyboardArrowDown, label: 'Scroll down' },
            ].map(({ dir, Icon, label }) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                title={label}
                onClick={() => scrollTable(dir)}
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: '50%',
                  border: 'none',
                  background: THEME.primary,
                  color: '#fff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(15,23,42,0.25)',
                }}
              >
                <Icon size={26} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}