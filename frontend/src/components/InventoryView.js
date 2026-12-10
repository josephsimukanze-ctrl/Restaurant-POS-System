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
  MdSearch,
  MdWarning,
  MdInventory2,
  MdErrorOutline,
  MdTableChart,
  MdArrowDropDown,
  MdFileDownload,
  MdAttachMoney,
  MdChevronRight,
} from 'react-icons/md';
import {
  BarChart,
  Bar,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
  ResponsiveContainer,
} from 'recharts';
import { MOVEMENT_META, refLabel } from './BinCardModal';

const API = process.env.REACT_APP_API_URL || '/api';
const PAGE_SIZE = 50;

// Change this one line to switch the currency shown on this page (e.g. 'K')
const CURRENCY = 'K';

/* -------------------------------------------------------------------------- */
/*              Theme: one teal accent + neutral slate, amber/red for stock   */
/* -------------------------------------------------------------------------- */

const THEME = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  primaryLight: '#F0FDFA',
  primaryBdr:   '#A7F3D0',
  primarySoft:  '#99F6E4',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  bgRow:        '#F8FAFC',
  border:       '#E2E8F0',
  warning:      '#B45309',
  warningLight: '#FFFBEB',
  warningBdr:   '#FDE68A',
  danger:       '#DC2626',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
};

/* -------------------------------------------------------------------------- */
/*                                   Helpers                                  */
/* -------------------------------------------------------------------------- */

const pad = (n) => String(n).padStart(2, '0');
const toLocalISODate = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const firstOfMonth = () => {
  const d = new Date();
  return toLocalISODate(new Date(d.getFullYear(), d.getMonth(), 1));
};
const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toLocalISODate(d);
};

const safeNumber = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const safeLower = (v) => String(v ?? '').toLowerCase();
const formatCurrency = (v) => `${CURRENCY}${safeNumber(v).toFixed(2)}`;
const formatQty = (v) => safeNumber(v).toFixed(3);
const axisMoney = (v) => {
  const a = Math.abs(v);
  return `${CURRENCY}${a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a}`;
};
const truncate = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

// Server timestamps are UTC: "YYYY-MM-DD HH:MM:SS" has no zone, ISO strings already do.
const parseTs = (v) => {
  if (!v) return new Date(NaN);
  if (v instanceof Date) return v;
  const s = String(v);
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  return new Date(hasTz ? s : s.replace(' ', 'T') + 'Z');
};
const formatDateTime = (v) => {
  const d = parseTs(v);
  if (Number.isNaN(d.getTime())) return { date: '—', time: '—', short: '—' };
  return {
    date: d.toLocaleDateString(),
    time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    short: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  };
};
const fmtKeyDate = (k) => {
  const d = new Date(`${k}T00:00:00`);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString();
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

function useDebouncedValue(value, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/* -------------------------------------------------------------------------- */
/*                             Shared UI styles                               */
/* -------------------------------------------------------------------------- */

const cardStyle = {
  background: '#fff',
  borderRadius: 16,
  padding: '20px 22px',
  border: `1px solid ${THEME.border}`,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  minWidth: 0,
};

const buttonBase = {
  border: 'none',
  borderRadius: 10,
  padding: '10px 16px',
  fontSize: 13.5,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  fontFamily: 'inherit',
  transition: 'all 0.15s ease',
};

const inputStyle = {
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

const th = {
  padding: '12px 16px',
  fontSize: 11,
  fontWeight: 700,
  color: THEME.textMuted,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  background: THEME.bgRow,
  borderBottom: `1px solid ${THEME.border}`,
  position: 'sticky',
  top: 0,
  zIndex: 1,
  whiteSpace: 'nowrap',
};

const td = {
  padding: '12px 16px',
  fontSize: 13,
  borderBottom: `1px solid ${THEME.border}`,
  color: THEME.textMain,
  verticalAlign: 'middle',
};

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

function Spinner({ label }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12, color: THEME.textMuted }}>
      <div style={{ width: 20, height: 20, border: `3px solid ${THEME.border}`, borderTopColor: THEME.primary, borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
      <span style={{ fontWeight: 500, fontSize: 14 }}>{label}</span>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

function StatCard({ icon, label, value, sub, color, tone, onClick, active }) {
  const [hov, setHov] = useState(false);
  const interactive = Boolean(onClick);
  const accent = tone === 'danger' ? THEME.danger : tone === 'warning' ? THEME.warning : color;
  const tint = tone === 'danger' ? THEME.dangerLight : tone === 'warning' ? THEME.warningLight : THEME.bgApp;

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      onClick={onClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={(e) => {
        if (!interactive) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: '16px 18px',
        flex: '1 1 0',
        minWidth: 170,
        boxShadow: (hov && interactive) || active ? '0 10px 25px -5px rgba(0,0,0,0.08)' : '0 1px 3px rgba(0,0,0,0.04)',
        border: active ? `2px solid ${accent}` : `1px solid ${THEME.border}`,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        position: 'relative',
        overflow: 'hidden',
        cursor: interactive ? 'pointer' : 'default',
        transform: hov && interactive ? 'translateY(-2px)' : 'none',
        transition: 'all 0.2s ease',
      }}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: accent }} />
      <div style={{ width: 38, height: 38, borderRadius: 10, background: tint, color: accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }}>
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: THEME.textMain, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        <div style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 500, marginTop: 2 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: THEME.textLight, marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

function StatPill({ label, value, color, sub }) {
  return (
    <div style={{ background: '#fff', border: `1px solid ${THEME.border}`, borderRadius: 14, padding: '14px 16px', flex: '1 1 0', minWidth: 150, position: 'relative', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />
      <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800, color: THEME.textMain, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: THEME.textLight, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function Tabs({ value, onChange, accent, counts }) {
  const tabs = [
    { key: 'inventory', label: 'Inventory', icon: <MdInventory2 size={16} />, count: counts.inventory },
    { key: 'bincard', label: 'Bin Card', icon: <MdTableChart size={16} /> },
  ];

  return (
    <div role="tablist" style={{ display: 'flex', gap: 4, borderBottom: `1px solid ${THEME.border}`, marginBottom: 24 }}>
      {tabs.map((tab) => {
        const isActive = value === tab.key;
        return (
          <button
            key={tab.key}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.key)}
            style={{
              padding: '10px 18px',
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              fontSize: 13.5,
              fontWeight: isActive ? 700 : 500,
              color: isActive ? THEME.textMain : THEME.textMuted,
              borderBottom: isActive ? `3px solid ${accent}` : '3px solid transparent',
              marginBottom: -1,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              transition: 'color 0.15s',
              fontFamily: 'inherit',
            }}
          >
            {tab.icon}
            {tab.label}
            {tab.count != null && (
              <span style={{ fontSize: 11, fontWeight: 700, color: isActive ? accent : THEME.textMuted, background: isActive ? THEME.primaryLight : THEME.bgApp, borderRadius: 20, padding: '1px 7px', minWidth: 20, textAlign: 'center' }}>
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                          Ingredient dropdown                               */
/* -------------------------------------------------------------------------- */

function IngredientCombobox({ rows, value, onChange, selectedId }) {
  const [text, setText] = useState(value || '');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);

  useEffect(() => {
    setText(value || '');
  }, [value]);

  const matches = useMemo(() => {
    const terms = safeLower(text).split(/\s+/).filter(Boolean);
    if (terms.length === 0) return rows.slice(0, 50);
    return rows
      .filter((r) => {
        const haystack = `${r.name} ${r.category_name || ''}`.toLowerCase();
        return terms.every((t) => haystack.includes(t));
      })
      .slice(0, 50);
  }, [rows, text]);

  const pick = (r) => {
    onChange(r);
    setText(r.name);
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, matches.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => Math.max(0, h - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (matches[highlight]) pick(matches[highlight]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div style={{ position: 'relative', minWidth: 260 }}>
      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: THEME.textMuted, marginBottom: 6 }}>Ingredient</label>
      <div style={{ position: 'relative' }}>
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls="ingredient-listbox"
          aria-autocomplete="list"
          value={text}
          placeholder="Type to search…"
          autoComplete="off"
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setHighlight(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          style={{ ...inputStyle, width: '100%', paddingRight: 30 }}
        />
        <MdArrowDropDown style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', color: THEME.textLight, fontSize: 20, pointerEvents: 'none' }} />
      </div>

      {open && (
        <div
          id="ingredient-listbox"
          role="listbox"
          style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: '#fff', border: `1px solid ${THEME.border}`, borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.12)', zIndex: 100, maxHeight: 240, overflowY: 'auto', marginTop: 4 }}
        >
          {matches.length === 0 ? (
            <div style={{ padding: '12px 14px', fontSize: 12.5, color: THEME.textMuted }}>No matches</div>
          ) : (
            matches.map((r, i) => {
              const selected = r.id === selectedId;
              return (
                <div
                  key={r.id}
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(r);
                  }}
                  onMouseEnter={() => setHighlight(i)}
                  style={{ padding: '9px 14px', cursor: 'pointer', fontSize: 13, fontWeight: selected ? 700 : 500, background: i === highlight ? THEME.bgApp : 'transparent', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
                  {r.category_name && <span style={{ fontSize: 11, color: THEME.textLight, fontWeight: 500, flexShrink: 0 }}>{r.category_name}</span>}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

export default function InventoryView({ location, color, title }) {
  const accent = color || THEME.primary;
  const locationLabel = location ? location.charAt(0).toUpperCase() + location.slice(1) : 'All locations';

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState('inventory');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all | low | out
  const [catFilter, setCatFilter] = useState('');
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });
  const [page, setPage] = useState(1);

  const [bcIngredient, setBcIngredient] = useState(null);
  const [bcSearch, setBcSearch] = useState('');
  const [bcFrom, setBcFrom] = useState(firstOfMonth);
  const [bcTo, setBcTo] = useState(() => toLocalISODate());
  const [bcPreset, setBcPreset] = useState('month');
  const [bcMovements, setBcMovements] = useState([]);
  const [bcOpeningBal, setBcOpeningBal] = useState(0);
  const [bcLoading, setBcLoading] = useState(false);
  const [bcError, setBcError] = useState(false);
  const [bcReload, setBcReload] = useState(0);

  const debouncedSearch = useDebouncedValue(search);
  const abortRef = useRef(null);
  const mountedRef = useRef(true);
  const todayKey = toLocalISODate();

  const stockOf = useCallback(
    (row) =>
      location
        ? safeNumber(row[`${location}_stock`])
        : safeNumber(row.store_stock) + safeNumber(row.kitchen_stock) + safeNumber(row.bar_stock),
    [location]
  );

  /* ------------------------------- Loaders ------------------------------- */

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(false);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const url = location ? `${API}/inventory?location=${location}` : `${API}/inventory`;
        const r = await axios.get(url, { signal: controller.signal });
        if (!mountedRef.current) return;
        setRows(Array.isArray(r.data) ? r.data : []);
      } catch (err) {
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        // eslint-disable-next-line no-console
        console.error('Failed to load inventory:', err);
        if (mountedRef.current) setError(true);
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [location]
  );

  useEffect(() => {
    mountedRef.current = true;
    load();
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, [load]);

  // Bin card: reloads whenever the ingredient or the dates change
  useEffect(() => {
    if (!bcIngredient) {
      setBcMovements([]);
      setBcOpeningBal(0);
      return undefined;
    }
    const controller = new AbortController();
    setBcLoading(true);
    setBcError(false);

    axios
      .get(`${API}/inventory/${bcIngredient.id}/movements`, {
        params: { location, from: bcFrom, to: bcTo },
        signal: controller.signal,
      })
      .then((r) => {
        setBcMovements(Array.isArray(r.data?.rows) ? r.data.rows : []);
        setBcOpeningBal(safeNumber(r.data?.opening_balance));
      })
      .catch((err) => {
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        // eslint-disable-next-line no-console
        console.error('Failed to load bin card:', err);
        setBcMovements([]);
        setBcError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBcLoading(false);
      });

    return () => controller.abort();
  }, [bcIngredient, bcFrom, bcTo, location, bcReload]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter, catFilter, sort, rows]);

  /* ------------------------------ Derived -------------------------------- */

  const enriched = useMemo(
    () =>
      rows.map((r) => {
        const stock = stockOf(r);
        const cost = safeNumber(r.avg_cost);
        const reorder = safeNumber(r.reorder_level);
        const state = stock <= 0 ? 'out' : reorder > 0 && stock <= reorder ? 'low' : 'ok';
        return { ...r, stock, cost, reorder, value: stock * cost, state, category: r.category_name || 'Uncategorized' };
      }),
    [rows, stockOf]
  );

  const stats = useMemo(() => {
    let low = 0;
    let out = 0;
    let value = 0;
    enriched.forEach((r) => {
      if (r.state === 'out') out += 1;
      else if (r.state === 'low') low += 1;
      value += r.value;
    });
    return { total: enriched.length, low, out, ok: enriched.length - low - out, value };
  }, [enriched]);

  const categories = useMemo(
    () => Array.from(new Set(enriched.map((r) => r.category))).sort((a, b) => a.localeCompare(b)),
    [enriched]
  );

  const filtered = useMemo(() => {
    const terms = safeLower(debouncedSearch).split(/\s+/).filter(Boolean);
    const list = enriched.filter((r) => {
      if (statusFilter !== 'all' && r.state !== statusFilter) return false;
      if (catFilter && r.category !== catFilter) return false;
      if (terms.length === 0) return true;
      const haystack = `${safeLower(r.name)} ${safeLower(r.category)}`;
      return terms.every((t) => haystack.includes(t));
    });

    const dir = sort.dir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      switch (sort.key) {
        case 'stock': return (a.stock - b.stock) * dir;
        case 'value': return (a.value - b.value) * dir;
        case 'cost': return (a.cost - b.cost) * dir;
        case 'category': return a.category.localeCompare(b.category) * dir;
        default: return safeLower(a.name).localeCompare(safeLower(b.name)) * dir;
      }
    });
  }, [enriched, debouncedSearch, statusFilter, catFilter, sort]);

  const filteredValue = useMemo(() => filtered.reduce((s, r) => s + r.value, 0), [filtered]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const needsAttention = useMemo(
    () => enriched.filter((r) => r.state !== 'ok').sort((a, b) => a.stock - b.stock),
    [enriched]
  );

  const categoryValue = useMemo(() => {
    const map = {};
    enriched.forEach((r) => {
      map[r.category] = (map[r.category] || 0) + r.value;
    });
    return Object.entries(map)
      .map(([name, total]) => ({ name, total }))
      .filter((d) => d.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [enriched]);

  /* Bin card derived */
  const bcRows = useMemo(() => {
    let running = bcOpeningBal;
    return bcMovements.map((m) => {
      running += safeNumber(m.qty);
      return { ...m, balance: running };
    });
  }, [bcMovements, bcOpeningBal]);

  const binTotals = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    bcMovements.forEach((m) => {
      const q = safeNumber(m.qty);
      if (q > 0) totalIn += q;
      else totalOut += Math.abs(q);
    });
    return { totalIn, totalOut, closing: bcRows.length ? bcRows[bcRows.length - 1].balance : bcOpeningBal };
  }, [bcMovements, bcRows, bcOpeningBal]);

  const balanceSeries = useMemo(() => {
    if (bcRows.length === 0) return [];
    return [
      { label: fmtKeyDate(bcFrom), full: `${fmtKeyDate(bcFrom)} · Opening`, balance: bcOpeningBal },
      ...bcRows.map((m) => {
        const dt = formatDateTime(m.created_at);
        const meta = MOVEMENT_META[m.movement_type];
        return { label: dt.short, full: `${dt.date} ${dt.time} · ${meta?.label || m.movement_type || 'Movement'}`, balance: m.balance };
      }),
    ];
  }, [bcRows, bcFrom, bcOpeningBal]);

  const liveStock = bcIngredient ? stockOf(bcIngredient) : 0;

  /* ------------------------------ Handlers ------------------------------- */

  const openBinCard = useCallback((ingredient) => {
    setBcIngredient(ingredient);
    setBcSearch(ingredient?.name || '');
    setTab('bincard');
  }, []);

  const handleRefresh = () => {
    load({ silent: true });
    if (tab === 'bincard' && bcIngredient) setBcReload((n) => n + 1);
  };

  const toggleSort = (key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' || key === 'category' ? 'asc' : 'desc' }));
  const arrow = (key) => (sort.key === key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : '');

  const setPreset = (key) => {
    setBcPreset(key);
    setBcTo(todayKey);
    setBcFrom(key === 'month' ? firstOfMonth() : daysAgo(key === '30' ? 30 : 90));
  };
  const onFromChange = (next) => {
    if (!next) return;
    setBcPreset('custom');
    setBcFrom(next);
    if (bcTo && next > bcTo) setBcTo(next);
  };
  const onToChange = (next) => {
    if (!next) return;
    setBcPreset('custom');
    setBcTo(next);
    if (bcFrom && next < bcFrom) setBcFrom(next);
  };

  const exportInventory = () =>
    downloadCsv(
      `inventory_${location || 'all'}_${todayKey}.csv`,
      ['Ingredient', 'Category', 'Unit', 'Stock on Hand', 'Avg Cost', 'Stock Value', 'Reorder Level', 'Stock State', 'Status'],
      filtered.map((r) => [r.name, r.category_name || '', r.unit, r.stock.toFixed(3), r.cost.toFixed(2), r.value.toFixed(2), r.reorder || '', r.state, r.status || 'Active'])
    );

  const exportBinCard = () =>
    downloadCsv(
      `bin-card_${(bcIngredient?.name || 'ingredient').replace(/\s+/g, '-')}_${bcFrom}_${bcTo}.csv`,
      ['Date', 'Time', 'Type', 'Reference', 'In', 'Out', 'Balance'],
      [
        [fmtKeyDate(bcFrom), '', 'Opening balance', '', '', '', bcOpeningBal.toFixed(3)],
        ...bcRows.map((m) => {
          const dt = formatDateTime(m.created_at);
          const q = safeNumber(m.qty);
          return [dt.date, dt.time, MOVEMENT_META[m.movement_type]?.label || m.movement_type || '', refLabel(m), q > 0 ? q.toFixed(3) : '', q < 0 ? Math.abs(q).toFixed(3) : '', m.balance.toFixed(3)];
        }),
      ]
    );

  const chip = (active) => ({
    padding: '6px 13px',
    borderRadius: 20,
    fontSize: 12.5,
    fontWeight: 700,
    cursor: 'pointer',
    border: `1px solid ${active ? accent : THEME.border}`,
    background: active ? THEME.primaryLight : '#fff',
    color: active ? accent : THEME.textMuted,
    fontFamily: 'inherit',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
  });

  /* -------------------------------- Render ------------------------------- */

  return (
    <div style={{ padding: '28px 32px', fontFamily: 'Inter, system-ui, -apple-system, sans-serif', background: THEME.bgApp, minHeight: '100vh' }}>
      <div style={{ maxWidth: 1400, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain, letterSpacing: '-0.02em' }}>{title}</h2>
            <div style={{ fontSize: 13.5, color: THEME.textMuted, marginTop: 4, fontWeight: 500 }}>
              {stats.total} active ingredient{stats.total === 1 ? '' : 's'} · Click “Bin card” (or double-click a row) to see its movements
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={tab === 'inventory' ? exportInventory : exportBinCard}
              disabled={tab === 'inventory' ? filtered.length === 0 : bcRows.length === 0}
              style={{ ...buttonBase, background: '#fff', border: `1.5px solid ${THEME.border}`, color: THEME.textMain, opacity: (tab === 'inventory' ? filtered.length === 0 : bcRows.length === 0) ? 0.5 : 1 }}
            >
              <MdFileDownload size={18} /> Export CSV
            </button>
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              style={{ ...buttonBase, background: '#fff', border: `1.5px solid ${THEME.border}`, color: THEME.textMain, opacity: refreshing ? 0.6 : 1 }}
            >
              <MdRefresh size={18} style={{ animation: refreshing ? 'spin 0.7s linear infinite' : 'none' }} />
              {refreshing ? 'Refreshing…' : 'Refresh'}
              <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </button>
          </div>
        </div>

        <Tabs value={tab} onChange={setTab} accent={accent} counts={{ inventory: stats.total }} />

        {error && (
          <div style={{ background: THEME.dangerLight, border: `1px solid ${THEME.dangerBdr}`, color: THEME.danger, borderRadius: 12, padding: '12px 16px', marginBottom: 20, fontSize: 13.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }} role="alert">
            <span>Couldn't load the inventory.</span>
            <button onClick={() => load()} style={{ ...buttonBase, padding: '5px 14px', fontSize: 12.5, background: '#fff', border: `1px solid ${THEME.dangerBdr}`, color: THEME.danger, fontWeight: 700 }}>Retry</button>
          </div>
        )}

        {/* ------------------------------ INVENTORY --------------------------- */}
        {tab === 'inventory' && (
          <>
            <div style={{ display: 'flex', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
              <StatCard icon={<MdInventory2 />} label="Total Ingredients" value={stats.total} sub={`${stats.ok} well stocked`} color={THEME.textMain} active={statusFilter === 'all'} onClick={() => setStatusFilter('all')} />
              <StatCard icon={<MdAttachMoney />} label="Stock Value" value={formatCurrency(stats.value)} sub={locationLabel} color={accent} />
              <StatCard icon={<MdWarning />} label="Low Stock" value={stats.low} tone={stats.low > 0 ? 'warning' : undefined} color={THEME.textLight} active={statusFilter === 'low'} onClick={() => setStatusFilter((f) => (f === 'low' ? 'all' : 'low'))} />
              <StatCard icon={<MdErrorOutline />} label="Out of Stock" value={stats.out} tone={stats.out > 0 ? 'danger' : undefined} color={THEME.textLight} active={statusFilter === 'out'} onClick={() => setStatusFilter((f) => (f === 'out' ? 'all' : 'out'))} />
            </div>

            {/* Needs attention */}
            {needsAttention.length > 0 && statusFilter === 'all' && (
              <div style={{ background: THEME.warningLight, border: `1px solid ${THEME.warningBdr}`, borderRadius: 14, padding: '14px 18px', marginBottom: 20 }} role="alert">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                  <MdWarning style={{ color: THEME.warning, fontSize: 18 }} />
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#92400E' }}>
                    {needsAttention.length} item{needsAttention.length === 1 ? '' : 's'} need attention
                  </span>
                  <button
                    onClick={() => setStatusFilter(stats.out > 0 && stats.low === 0 ? 'out' : 'low')}
                    style={{ ...buttonBase, padding: '4px 12px', fontSize: 12, background: '#fff', border: `1px solid ${THEME.warningBdr}`, color: '#92400E', fontWeight: 700 }}
                  >
                    View list
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {needsAttention.slice(0, 8).map((r) => (
                    <span
                      key={r.id}
                      onClick={() => openBinCard(r)}
                      style={{ cursor: 'pointer', fontSize: 12, fontWeight: 600, padding: '4px 10px', borderRadius: 20, background: '#fff', border: `1px solid ${r.state === 'out' ? THEME.dangerBdr : THEME.warningBdr}`, color: r.state === 'out' ? THEME.danger : '#92400E' }}
                    >
                      {r.name} · {formatQty(r.stock)} {r.unit}
                    </span>
                  ))}
                  {needsAttention.length > 8 && (
                    <span style={{ fontSize: 12, color: '#92400E', alignSelf: 'center' }}>+{needsAttention.length - 8} more</span>
                  )}
                </div>
              </div>
            )}

            {/* Value by category */}
            {categoryValue.length > 1 && (
              <div style={{ ...cardStyle, marginBottom: 20 }}>
                <CardTitle>Stock Value by Category</CardTitle>
                <ResponsiveContainer width="100%" height={Math.max(200, categoryValue.length * 36 + 20)}>
                  <BarChart data={categoryValue} layout="vertical" margin={{ top: 4, right: 70, bottom: 0, left: 0 }} barCategoryGap="24%">
                    <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke={THEME.border} />
                    <XAxis type="number" hide domain={[0, 'auto']} />
                    <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 12, fill: THEME.textMain, fontWeight: 500 }} tickFormatter={(v) => truncate(v, 20)} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(v) => [formatCurrency(v), 'Stock value']}
                      labelStyle={{ color: THEME.textMain, fontWeight: 700, marginBottom: 4 }}
                      contentStyle={{ borderRadius: 12, border: `1px solid ${THEME.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '10px 14px' }}
                      cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }}
                    />
                    <Bar dataKey="total" fill={accent} radius={[0, 6, 6, 0]} maxBarSize={22}>
                      <LabelList dataKey="total" position="right" formatter={(v) => formatCurrency(v)} style={{ fontSize: 11, fontWeight: 700, fill: THEME.textMuted }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Filters */}
            <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${THEME.border}`, padding: '12px 14px', marginBottom: 16, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
                <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: THEME.textLight, fontSize: 18 }} aria-hidden="true" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ingredients…" aria-label="Search ingredients" style={{ ...inputStyle, paddingLeft: 40, width: '100%' }} />
              </div>
              {categories.length > 1 && (
                <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} style={{ ...inputStyle, minWidth: 170, cursor: 'pointer' }} aria-label="Category">
                  <option value="">All categories</option>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button onClick={() => setStatusFilter('all')} style={chip(statusFilter === 'all')}>All ({stats.total})</button>
                <button onClick={() => setStatusFilter('low')} style={chip(statusFilter === 'low')}>Low ({stats.low})</button>
                <button onClick={() => setStatusFilter('out')} style={chip(statusFilter === 'out')}>Out ({stats.out})</button>
              </div>
            </div>

            <div style={{ background: '#fff', borderRadius: 16, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', border: `1px solid ${THEME.border}`, overflow: 'hidden' }}>
              <div style={{ maxHeight: '65vh', overflow: 'auto' }}>
                <table style={{ width: '100%', minWidth: 900, borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ ...th, textAlign: 'left', cursor: 'pointer' }} onClick={() => toggleSort('name')}>Ingredient{arrow('name')}</th>
                      <th style={{ ...th, textAlign: 'left', cursor: 'pointer' }} onClick={() => toggleSort('category')}>Category{arrow('category')}</th>
                      <th style={{ ...th, textAlign: 'left' }}>Unit</th>
                      <th style={{ ...th, textAlign: 'right', cursor: 'pointer' }} onClick={() => toggleSort('stock')}>Stock on Hand{arrow('stock')}</th>
                      <th style={{ ...th, textAlign: 'right', cursor: 'pointer' }} onClick={() => toggleSort('cost')}>Avg Cost{arrow('cost')}</th>
                      <th style={{ ...th, textAlign: 'right', cursor: 'pointer' }} onClick={() => toggleSort('value')}>Stock Value{arrow('value')}</th>
                      <th style={{ ...th, textAlign: 'right' }}>Reorder</th>
                      <th style={{ ...th, textAlign: 'center' }}>Status</th>
                      <th style={th} />
                    </tr>
                  </thead>
                  <tbody>
                    {loading && (
                      <tr><td colSpan={9} style={{ padding: 48, textAlign: 'center' }}><Spinner label="Loading inventory…" /></td></tr>
                    )}
                    {!loading && filtered.length === 0 && (
                      <tr><td colSpan={9} style={{ padding: 48, textAlign: 'center', color: THEME.textMuted }}>{error ? 'Nothing to show.' : 'No ingredients match your filters.'}</td></tr>
                    )}
                    {!loading && pageRows.map((row) => {
                      const isOut = row.state === 'out';
                      const isLow = row.state === 'low';
                      const baseBg = isOut ? THEME.dangerLight : isLow ? THEME.warningLight : 'transparent';

                      return (
                        <tr
                          key={row.id}
                          onDoubleClick={() => openBinCard(row)}
                          title="Double-click to view bin card"
                          style={{ background: baseBg, cursor: 'default', transition: 'background 0.15s' }}
                          onMouseEnter={(e) => { if (!isOut && !isLow) e.currentTarget.style.background = THEME.bgRow; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = baseBg; }}
                        >
                          <td style={{ ...td, fontWeight: 600, fontSize: 14 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span>{row.name}</span>
                              {isOut && <span style={{ fontSize: 10, background: '#fff', color: THEME.danger, border: `1px solid ${THEME.dangerBdr}`, padding: '2px 8px', borderRadius: 20, fontWeight: 700 }}>OUT</span>}
                              {isLow && <span style={{ fontSize: 10, background: '#fff', color: '#92400E', border: `1px solid ${THEME.warningBdr}`, padding: '2px 8px', borderRadius: 20, fontWeight: 700 }}>LOW</span>}
                            </div>
                          </td>
                          <td style={{ ...td, color: THEME.textMuted }}>{row.category_name || '—'}</td>
                          <td style={td}>{row.unit}</td>
                          <td style={{ ...td, fontWeight: 700, textAlign: 'right', color: isOut ? THEME.danger : isLow ? THEME.warning : accent, fontVariantNumeric: 'tabular-nums' }}>
                            {formatQty(row.stock)}
                          </td>
                          <td style={{ ...td, textAlign: 'right', color: THEME.textMuted, fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(row.cost)}</td>
                          <td style={{ ...td, fontWeight: 600, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(row.value)}</td>
                          <td style={{ ...td, textAlign: 'right', color: THEME.textMuted, fontVariantNumeric: 'tabular-nums' }}>{row.reorder > 0 ? row.reorder : '—'}</td>
                          <td style={{ ...td, textAlign: 'center' }}>
                            <span style={{ background: (row.status || 'Active') === 'Active' ? THEME.primaryLight : THEME.bgApp, color: (row.status || 'Active') === 'Active' ? THEME.primary : THEME.textMuted, padding: '3px 10px', borderRadius: 20, fontSize: 11.5, fontWeight: 700 }}>
                              {row.status || 'Active'}
                            </span>
                          </td>
                          <td style={{ ...td, textAlign: 'right' }}>
                            <button
                              onClick={() => openBinCard(row)}
                              style={{ ...buttonBase, padding: '5px 10px', fontSize: 12, background: THEME.primaryLight, color: THEME.primary, border: `1px solid ${THEME.primaryBdr}`, fontWeight: 700, whiteSpace: 'nowrap' }}
                            >
                              Bin card <MdChevronRight size={15} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {filtered.length > 0 && (
                    <tfoot>
                      <tr style={{ background: THEME.bgRow }}>
                        <td colSpan={5} style={{ padding: '13px 16px', fontSize: 12, fontWeight: 700, color: THEME.textMuted, textTransform: 'uppercase', borderTop: `2px solid ${THEME.border}` }}>
                          Total Stock Value{filtered.length !== stats.total ? ' (filtered)' : ''} · {filtered.length} item{filtered.length === 1 ? '' : 's'}
                        </td>
                        <td style={{ padding: '13px 16px', fontSize: 15, fontWeight: 800, color: accent, textAlign: 'right', fontVariantNumeric: 'tabular-nums', borderTop: `2px solid ${THEME.border}` }}>
                          {formatCurrency(filteredValue)}
                        </td>
                        <td colSpan={3} style={{ borderTop: `2px solid ${THEME.border}` }} />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {filtered.length > PAGE_SIZE && (
                <div style={{ padding: '12px 20px', borderTop: `1px solid ${THEME.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 12, color: THEME.textMuted }}>
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <button onClick={() => setPage(safePage - 1)} disabled={safePage <= 1} style={{ ...buttonBase, height: 32, padding: '0 12px', fontSize: 12.5, background: '#fff', border: `1.5px solid ${THEME.border}`, color: THEME.textMain, opacity: safePage <= 1 ? 0.5 : 1, cursor: safePage <= 1 ? 'not-allowed' : 'pointer' }}>Previous</button>
                    <span style={{ fontSize: 12, fontWeight: 700, color: THEME.textMain, padding: '0 6px' }}>{safePage} / {pageCount}</span>
                    <button onClick={() => setPage(safePage + 1)} disabled={safePage >= pageCount} style={{ ...buttonBase, height: 32, padding: '0 12px', fontSize: 12.5, background: '#fff', border: `1.5px solid ${THEME.border}`, color: THEME.textMain, opacity: safePage >= pageCount ? 0.5 : 1, cursor: safePage >= pageCount ? 'not-allowed' : 'pointer' }}>Next</button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* ------------------------------- BIN CARD -------------------------- */}
        {tab === 'bincard' && (
          <div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 20 }}>
              <IngredientCombobox rows={rows} value={bcSearch} onChange={openBinCard} selectedId={bcIngredient?.id} />

              <div>
                <label htmlFor="bc-from" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: THEME.textMuted, marginBottom: 6 }}>From</label>
                <input id="bc-from" type="date" value={bcFrom} max={bcTo} onChange={(e) => onFromChange(e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label htmlFor="bc-to" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: THEME.textMuted, marginBottom: 6 }}>To</label>
                <input id="bc-to" type="date" value={bcTo} min={bcFrom} max={todayKey} onChange={(e) => onToChange(e.target.value)} style={inputStyle} />
              </div>

              <div style={{ display: 'flex', gap: 6, marginLeft: 'auto', flexWrap: 'wrap' }}>
                {[['month', 'This Month'], ['30', '30 days'], ['90', '90 days']].map(([k, label]) => (
                  <button key={k} onClick={() => setPreset(k)} style={chip(bcPreset === k)}>{label}</button>
                ))}
              </div>
            </div>

            {bcIngredient && (
              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: accent, textTransform: 'uppercase', letterSpacing: 1 }}>Bin Card · {locationLabel}</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: THEME.textMain, marginTop: 4 }}>{bcIngredient.name}</div>
                <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 2 }}>
                  Unit: <b>{bcIngredient.unit}</b> · Category: <b>{bcIngredient.category_name || '—'}</b>
                </div>
              </div>
            )}

            {bcError && (
              <div style={{ background: THEME.dangerLight, border: `1px solid ${THEME.dangerBdr}`, color: THEME.danger, borderRadius: 10, padding: '10px 14px', fontSize: 13, marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }} role="alert">
                <span>Couldn't load the movements.</span>
                <button onClick={() => setBcReload((n) => n + 1)} style={{ ...buttonBase, padding: '4px 12px', fontSize: 12, background: '#fff', border: `1px solid ${THEME.dangerBdr}`, color: THEME.danger, fontWeight: 700 }}>Retry</button>
              </div>
            )}

            <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
              <StatPill label="Opening Balance" value={formatQty(bcOpeningBal)} color={THEME.textLight} sub={bcIngredient?.unit || '—'} />
              <StatPill label="Total In" value={formatQty(binTotals.totalIn)} color={THEME.primary} sub={bcIngredient?.unit || '—'} />
              <StatPill label="Total Out" value={formatQty(binTotals.totalOut)} color={THEME.textMuted} sub={bcIngredient?.unit || '—'} />
              <StatPill label="Closing Balance" value={formatQty(binTotals.closing)} color={accent} sub={bcIngredient?.unit || '—'} />
              <StatPill label="Live Stock" value={formatQty(liveStock)} color={THEME.textLight} sub={bcIngredient?.unit || '—'} />
            </div>

            {bcIngredient && bcRows.length > 0 && Math.abs(binTotals.closing - liveStock) > 0.001 && (
              <div style={{ background: THEME.warningLight, border: `1px solid ${THEME.warningBdr}`, color: '#92400E', borderRadius: 10, padding: '10px 14px', fontSize: 12.5, marginBottom: 16 }} role="alert">
                ⚠ Closing balance ({formatQty(binTotals.closing)}) differs from live stock ({formatQty(liveStock)}). This usually means movements occurred outside the selected date range.
              </div>
            )}

            {/* Balance over time */}
            {bcIngredient && !bcLoading && balanceSeries.length > 1 && (
              <div style={{ ...cardStyle, marginBottom: 20 }}>
                <CardTitle>Balance Over Time</CardTitle>
                <ResponsiveContainer width="100%" height={220}>
                  <ComposedChart data={balanceSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="binFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={accent} stopOpacity={0.22} />
                        <stop offset="100%" stopColor={accent} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="4 4" vertical={false} stroke={THEME.border} />
                    <XAxis dataKey="label" fontSize={12} tick={{ fill: THEME.textMuted, fontWeight: 500 }} axisLine={false} tickLine={false} dy={8} minTickGap={24} />
                    <YAxis fontSize={12} tick={{ fill: THEME.textMuted }} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : Number(v).toFixed(v % 1 ? 1 : 0))} />
                    <Tooltip
                      formatter={(v) => [`${formatQty(v)} ${bcIngredient.unit || ''}`, 'Balance']}
                      labelFormatter={(label, payload) => (payload && payload[0] ? payload[0].payload.full : label)}
                      labelStyle={{ color: THEME.textMain, fontWeight: 700, marginBottom: 4 }}
                      contentStyle={{ borderRadius: 12, border: `1px solid ${THEME.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '10px 14px' }}
                      cursor={{ stroke: accent, strokeWidth: 1, strokeDasharray: '4 4' }}
                    />
                    <Area type="stepAfter" dataKey="balance" stroke="none" fill="url(#binFill)" />
                    <Line type="stepAfter" dataKey="balance" stroke={accent} strokeWidth={2.5} dot={balanceSeries.length > 40 ? false : { r: 3, fill: accent, strokeWidth: 0 }} activeDot={{ r: 5, fill: '#fff', stroke: accent, strokeWidth: 2 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}

            <div style={{ background: '#fff', borderRadius: 16, border: `1px solid ${THEME.border}`, overflow: 'hidden' }}>
              <div style={{ maxHeight: '60vh', overflow: 'auto' }}>
                <table style={{ width: '100%', minWidth: 820, borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr>
                      {['#', 'Date', 'Time', 'Type', 'Reference / Details', 'In', 'Out', 'Balance'].map((label, i) => (
                        <th key={i} style={{ ...th, textAlign: i >= 5 ? 'right' : 'left' }}>{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {!bcIngredient && (
                      <tr><td colSpan={8} style={{ padding: 48, textAlign: 'center', color: THEME.textMuted }}>Select an ingredient above to view its movements.</td></tr>
                    )}
                    {bcIngredient && bcLoading && (
                      <tr><td colSpan={8} style={{ padding: 48, textAlign: 'center' }}><Spinner label="Loading movements…" /></td></tr>
                    )}
                    {bcIngredient && !bcLoading && (
                      <>
                        <tr style={{ background: THEME.bgRow }}>
                          <td style={td}>—</td>
                          <td style={td}>{fmtKeyDate(bcFrom)}</td>
                          <td style={td}>—</td>
                          <td style={td}>
                            <span style={{ background: THEME.bgApp, color: THEME.textMuted, padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>Opening Bal.</span>
                          </td>
                          <td style={td}>—</td>
                          <td style={{ ...td, textAlign: 'right', color: THEME.primary, fontWeight: 700 }}>{bcOpeningBal > 0 ? formatQty(bcOpeningBal) : '—'}</td>
                          <td style={{ ...td, textAlign: 'right' }}>—</td>
                          <td style={{ ...td, textAlign: 'right', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{formatQty(bcOpeningBal)}</td>
                        </tr>

                        {bcRows.length === 0 && !bcError && (
                          <tr><td colSpan={8} style={{ padding: 32, textAlign: 'center', color: THEME.textMuted }}>No movements in this period.</td></tr>
                        )}

                        {bcRows.map((m, i) => {
                          const meta = MOVEMENT_META[m.movement_type] || { label: m.movement_type || 'Movement', color: THEME.textMuted, bg: THEME.bgApp };
                          const q = safeNumber(m.qty);
                          const isIn = q > 0;
                          const dt = formatDateTime(m.created_at);
                          return (
                            <tr key={m.id ?? `${i}-${m.created_at}`} style={{ background: i % 2 === 0 ? '#fff' : THEME.bgRow }}>
                              <td style={{ ...td, fontSize: 12, color: THEME.textLight }}>{i + 1}</td>
                              <td style={td}>{dt.date}</td>
                              <td style={{ ...td, fontSize: 12 }}>{dt.time}</td>
                              <td style={td}>
                                <span style={{ background: meta.bg, color: meta.color, padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>{meta.label}</span>
                              </td>
                              <td style={td}>
                                <div style={{ fontWeight: 600 }}>{refLabel(m)}</div>
                                {m.notes && m.movement_type !== 'opening_balance' && (
                                  <div style={{ fontSize: 11, color: THEME.textLight }}>{m.notes}</div>
                                )}
                              </td>
                              <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: THEME.primary, fontVariantNumeric: 'tabular-nums' }}>{isIn ? formatQty(q) : '—'}</td>
                              <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: THEME.textMuted, fontVariantNumeric: 'tabular-nums' }}>{!isIn ? formatQty(Math.abs(q)) : '—'}</td>
                              <td style={{ ...td, textAlign: 'right', fontWeight: 800, color: m.balance < 0 ? THEME.danger : accent, fontVariantNumeric: 'tabular-nums' }}>{formatQty(m.balance)}</td>
                            </tr>
                          );
                        })}
                      </>
                    )}
                  </tbody>
                  {bcIngredient && !bcLoading && bcRows.length > 0 && (
                    <tfoot>
                      <tr style={{ background: THEME.bgRow }}>
                        <td colSpan={5} style={{ padding: '13px 16px', fontSize: 11, fontWeight: 700, color: THEME.textMuted, textTransform: 'uppercase', borderTop: `2px solid ${THEME.border}` }}>
                          Totals · {bcRows.length} movement{bcRows.length === 1 ? '' : 's'}
                        </td>
                        <td style={{ padding: '13px 16px', textAlign: 'right', fontWeight: 800, color: THEME.primary, fontVariantNumeric: 'tabular-nums', borderTop: `2px solid ${THEME.border}` }}>{formatQty(binTotals.totalIn)}</td>
                        <td style={{ padding: '13px 16px', textAlign: 'right', fontWeight: 800, color: THEME.textMuted, fontVariantNumeric: 'tabular-nums', borderTop: `2px solid ${THEME.border}` }}>{formatQty(binTotals.totalOut)}</td>
                        <td style={{ padding: '13px 16px', textAlign: 'right', fontWeight: 800, color: accent, fontVariantNumeric: 'tabular-nums', borderTop: `2px solid ${THEME.border}` }}>{formatQty(binTotals.closing)}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}