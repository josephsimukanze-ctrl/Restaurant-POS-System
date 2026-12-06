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
  MdClose,
  MdArrowDropDown,
} from 'react-icons/md';
import { MOVEMENT_META, refLabel } from './BinCardModal';

const API = process.env.REACT_APP_API_URL || '/api';

/* -------------------------------------------------------------------------- */
/*                             Unified theme                                  */
/* -------------------------------------------------------------------------- */

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  primaryBdr:   '#A7F3D0',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  successBdr:   '#A7F3D0',
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  warningBdr:   '#FDE68A',
  warningText:  '#92400E',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  dangerText:   '#B91C1C',
  blue:         '#3B82F6',
  blueLight:    '#EFF6FF',
};

/* -------------------------------------------------------------------------- */
/*                                   Helpers                                  */
/* -------------------------------------------------------------------------- */

const pad = (n) => String(n).padStart(2, '0');

/** Local ISO date (avoids UTC off-by-one bugs around midnight). */
const toLocalISODate = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const firstOfMonth = (() => {
  const d = new Date();
  return toLocalISODate(new Date(d.getFullYear(), d.getMonth(), 1));
})();
const todayStr = toLocalISODate();

const safeNumber = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const safeLower = (v) => String(v ?? '').toLowerCase();
const formatCurrency = (v) => `$${safeNumber(v).toFixed(2)}`;
const formatQty = (v) => safeNumber(v).toFixed(3);
const formatDateTime = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: '—', time: '—' };
  return {
    date: d.toLocaleDateString(),
    time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
};

/** Debounce a value to avoid re-filtering on every keystroke. */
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
  padding: '22px 24px',
  border: `1px solid ${THEME.border}`,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  minWidth: 0,
};

const sectionTitle = {
  margin: '0 0 18px',
  fontSize: 13,
  fontWeight: 700,
  color: THEME.textMain,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};

const sectionBar = {
  width: 4,
  height: 14,
  background: THEME.primary,
  borderRadius: 2,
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
  background: '#fff',
  borderBottom: `1px solid ${THEME.border}`,
  position: 'sticky',
  top: 0,
  zIndex: 1,
};

const td = {
  padding: '12px 16px',
  fontSize: 13,
  borderBottom: `1px solid ${THEME.border}`,
  color: THEME.textMain,
  verticalAlign: 'middle',
};

const loadingBox = {
  ...cardStyle,
  padding: 50,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  color: THEME.textMuted,
};

const spinner = {
  width: 20,
  height: 20,
  border: `3px solid ${THEME.border}`,
  borderTopColor: THEME.primary,
  borderRadius: '50%',
  animation: 'spin 0.7s linear infinite',
};

const SpinnerStyleTag = () => (
  <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
);

/* -------------------------------------------------------------------------- */
/*                               Stat card                                    */
/* -------------------------------------------------------------------------- */

function StatCard({ icon, label, value, color, onClick, active }) {
  const [hov, setHov] = useState(false);
  const interactive = Boolean(onClick);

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
        minWidth: 150,
        boxShadow:
          (hov && interactive) || active
            ? '0 10px 25px -5px rgba(0,0,0,0.08)'
            : '0 1px 3px rgba(0,0,0,0.04)',
        border: active ? `2px solid ${color}` : `1px solid ${THEME.border}`,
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
          width: 38,
          height: 38,
          borderRadius: 10,
          background: `${color}18`,
          color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 18,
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
        <div
          style={{
            fontSize: 12,
            color: THEME.textMuted,
            fontWeight: 500,
            marginTop: 2,
          }}
        >
          {label}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                Stat pill                                   */
/* -------------------------------------------------------------------------- */

function StatPill({ label, value, color, sub }) {
  return (
    <div
      style={{
        background: '#fff',
        border: `1px solid ${THEME.border}`,
        borderRadius: 14,
        padding: '14px 16px',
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
          fontWeight: 700,
          color: THEME.textMuted,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 20,
          fontWeight: 800,
          color,
          marginTop: 4,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </div>
      {sub && (
        <div style={{ fontSize: 11, color: THEME.textLight, marginTop: 2 }}>
          {sub}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Tabs component                                */
/* -------------------------------------------------------------------------- */

function Tabs({ value, onChange, accent, counts }) {
  const tabs = [
    { key: 'inventory', label: 'Inventory', icon: <MdInventory2 size={16} />, count: counts.inventory },
    { key: 'bincard', label: 'Bin Card', icon: <MdTableChart size={16} /> },
  ];

  return (
    <div
      role="tablist"
      style={{
        display: 'flex',
        gap: 4,
        borderBottom: `1px solid ${THEME.border}`,
        marginBottom: 24,
      }}
    >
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
              borderBottom: isActive
                ? `3px solid ${accent}`
                : '3px solid transparent',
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
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: isActive ? accent : THEME.textMuted,
                  background: isActive ? THEME.primaryLight : THEME.bgApp,
                  borderRadius: 20,
                  padding: '1px 7px',
                  minWidth: 20,
                  textAlign: 'center',
                }}
              >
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
  const wrapRef = useRef(null);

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
    <div ref={wrapRef} style={{ position: 'relative', minWidth: 260 }}>
      <label
        style={{
          display: 'block',
          fontSize: 12,
          fontWeight: 600,
          color: THEME.textMuted,
          marginBottom: 6,
        }}
      >
        Ingredient
      </label>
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
        <MdArrowDropDown
          style={{
            position: 'absolute',
            right: 8,
            top: '50%',
            transform: 'translateY(-50%)',
            color: THEME.textLight,
            fontSize: 20,
            pointerEvents: 'none',
          }}
        />
      </div>

      {open && (
        <div
          id="ingredient-listbox"
          role="listbox"
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            background: '#fff',
            border: `1px solid ${THEME.border}`,
            borderRadius: 10,
            boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
            zIndex: 100,
            maxHeight: 240,
            overflowY: 'auto',
            marginTop: 4,
          }}
        >
          {matches.length === 0 ? (
            <div style={{ padding: '12px 14px', fontSize: 12.5, color: THEME.textMuted }}>
              No matches
            </div>
          ) : (
            matches.map((r, i) => {
              const selected = r.id === selectedId;
              const isHighlighted = i === highlight;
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
                  style={{
                    padding: '9px 14px',
                    cursor: 'pointer',
                    fontSize: 13,
                    fontWeight: selected ? 700 : 500,
                    background: isHighlighted ? THEME.bgApp : 'transparent',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.name}
                  </span>
                  {r.category_name && (
                    <span
                      style={{
                        fontSize: 11,
                        color: THEME.textLight,
                        fontWeight: 500,
                        flexShrink: 0,
                      }}
                    >
                      {r.category_name}
                    </span>
                  )}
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
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState('inventory');
  const [sortBy, setSortBy] = useState('name');
  const [sortDir, setSortDir] = useState('asc');

  const [bcIngredient, setBcIngredient] = useState(null);
  const [bcFrom, setBcFrom] = useState(firstOfMonth);
  const [bcTo, setBcTo] = useState(todayStr);
  const [bcMovements, setBcMovements] = useState([]);
  const [bcOpeningBal, setBcOpeningBal] = useState(0);
  const [bcLoading, setBcLoading] = useState(false);
  const [bcSearch, setBcSearch] = useState('');

  const stockField = `${location}_stock`;
  const accent = color || THEME.primary;

  const debouncedSearch = useDebouncedValue(search);
  const abortRef = useRef(null);
  const binAbortRef = useRef(null);
  const mountedRef = useRef(true);

  /* ------------------------------- Loaders ------------------------------- */

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else setLoading(true);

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
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [location]
  );

  const loadBinCard = useCallback(
    async (ingredient, from, to) => {
      if (!ingredient) {
        setBcMovements([]);
        setBcOpeningBal(0);
        return;
      }
      binAbortRef.current?.abort();
      const controller = new AbortController();
      binAbortRef.current = controller;

      setBcLoading(true);
      try {
        const r = await axios.get(
          `${API}/inventory/${ingredient.id}/movements`,
          {
            params: { location, from, to },
            signal: controller.signal,
          }
        );
        if (!mountedRef.current) return;
        setBcMovements(Array.isArray(r.data.rows) ? r.data.rows : []);
        setBcOpeningBal(safeNumber(r.data.opening_balance));
      } catch (err) {
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        // eslint-disable-next-line no-console
        console.error('Failed to load bin card:', err);
      } finally {
        if (mountedRef.current) setBcLoading(false);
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
      binAbortRef.current?.abort();
    };
  }, [load]);

  /* ------------------------------ Derived -------------------------------- */

  const filtered = useMemo(() => {
    const term = safeLower(debouncedSearch);
    const list = term
      ? rows.filter((r) => {
          const haystack = `${safeLower(r.name)} ${safeLower(r.category_name)}`;
          return haystack.includes(term);
        })
      : rows.slice();

    const dir = sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let av;
      let bv;
      switch (sortBy) {
        case 'stock':
          av = safeNumber(a[stockField]);
          bv = safeNumber(b[stockField]);
          return (av - bv) * dir;
        case 'value':
          av = safeNumber(a[stockField]) * safeNumber(a.avg_cost);
          bv = safeNumber(b[stockField]) * safeNumber(b.avg_cost);
          return (av - bv) * dir;
        case 'category':
          return (
            safeLower(a.category_name).localeCompare(safeLower(b.category_name)) *
            dir
          );
        case 'name':
        default:
          return safeLower(a.name).localeCompare(safeLower(b.name)) * dir;
      }
    });
    return list;
  }, [rows, debouncedSearch, sortBy, sortDir, stockField]);

  const stats = useMemo(() => {
    const total = rows.length;
    let low = 0;
    let out = 0;
    for (const r of rows) {
      const stock = safeNumber(r[stockField]);
      if (stock <= 0) out += 1;
      else if (safeNumber(r.reorder_level) > 0 && stock <= safeNumber(r.reorder_level)) low += 1;
    }
    return { total, low, out };
  }, [rows, stockField]);

  const lowStockRows = useMemo(
    () =>
      rows.filter(
        (r) =>
          safeNumber(r.reorder_level) > 0 &&
          safeNumber(r[stockField]) <= safeNumber(r.reorder_level)
      ),
    [rows, stockField]
  );

  const filteredTotalValue = useMemo(
    () =>
      filtered.reduce(
        (s, r) => s + safeNumber(r[stockField]) * safeNumber(r.avg_cost),
        0
      ),
    [filtered, stockField]
  );

  /* Bin card derived */
  const bcRows = useMemo(() => {
    let running = bcOpeningBal;
    return bcMovements.map((m) => {
      const qty = safeNumber(m.qty);
      running += qty;
      return { ...m, balance: running };
    });
  }, [bcMovements, bcOpeningBal]);

  const binTotals = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    for (const m of bcMovements) {
      const q = safeNumber(m.qty);
      if (q > 0) totalIn += q;
      else totalOut += Math.abs(q);
    }
    return {
      totalIn,
      totalOut,
      closing: bcRows.length ? bcRows[bcRows.length - 1].balance : bcOpeningBal,
    };
  }, [bcMovements, bcRows, bcOpeningBal]);

  const currentStock = safeNumber(bcIngredient?.[stockField]);

  /* ------------------------------ Handlers ------------------------------- */

  const selectIngredient = useCallback(
    (ingredient) => {
      setBcIngredient(ingredient);
      setBcSearch(ingredient?.name || '');
      setBcMovements([]);
      setBcOpeningBal(0);
      if (ingredient) loadBinCard(ingredient, bcFrom, bcTo);
    },
    [loadBinCard, bcFrom, bcTo]
  );

  const handleRowDoubleClick = useCallback(
    (row) => {
      setTab('bincard');
      selectIngredient(row);
    },
    [selectIngredient]
  );

  const handleRefresh = useCallback(() => {
    if (tab === 'inventory') load({ silent: true });
    else if (bcIngredient) loadBinCard(bcIngredient, bcFrom, bcTo);
    else load({ silent: true }); // graceful
  }, [tab, bcIngredient, bcFrom, bcTo, load, loadBinCard]);

  const onFromChange = useCallback(
    (next) => {
      setBcFrom(next);
      if (next && bcTo && next > bcTo) setBcTo(next);
      if (bcIngredient) loadBinCard(bcIngredient, next, next > bcTo ? next : bcTo);
    },
    [bcIngredient, bcTo, loadBinCard]
  );

  const onToChange = useCallback(
    (next) => {
      setBcTo(next);
      if (next && bcFrom && next < bcFrom) setBcFrom(next);
      if (bcIngredient) loadBinCard(bcIngredient, next < bcFrom ? next : bcFrom, next);
    },
    [bcIngredient, bcFrom, loadBinCard]
  );

  const toggleSort = useCallback(
    (field) => {
      if (sortBy === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      else {
        setSortBy(field);
        setSortDir('asc');
      }
    },
    [sortBy]
  );

  const datePreset = useCallback(
    (days) => {
      const to = new Date();
      const from = new Date();
      from.setDate(from.getDate() - days);
      const f = toLocalISODate(from);
      const t = toLocalISODate(to);
      setBcFrom(f);
      setBcTo(t);
      if (bcIngredient) loadBinCard(bcIngredient, f, t);
    },
    [bcIngredient, loadBinCard]
  );

  /* -------------------------------- Render ------------------------------- */

  return (
    <div
      style={{
        padding: '28px 32px',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        background: THEME.bgApp,
        minHeight: '100vh',
      }}
    >
      <div style={{ maxWidth: 1400, margin: '0 auto' }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            marginBottom: 24,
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
              {title}
            </h2>
            <div
              style={{
                fontSize: 13.5,
                color: THEME.textMuted,
                marginTop: 4,
                fontWeight: 500,
              }}
            >
              {stats.total} active ingredient{stats.total === 1 ? '' : 's'} ·
              Double-click any row to open its bin card
            </div>
          </div>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            style={{
              ...buttonBase,
              background: '#fff',
              border: `1px solid ${THEME.border}`,
              color: THEME.textMain,
              opacity: refreshing ? 0.6 : 1,
            }}
            onMouseEnter={(e) => {
              if (!refreshing) e.currentTarget.style.borderColor = THEME.textLight;
            }}
            onMouseLeave={(e) => (e.currentTarget.style.borderColor = THEME.border)}
          >
            <MdRefresh
              size={18}
              style={{
                animation: refreshing ? 'spin 0.7s linear infinite' : 'none',
              }}
            />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        <Tabs
          value={tab}
          onChange={setTab}
          accent={accent}
          counts={{ inventory: stats.total }}
        />

        {/* ------------------------------ INVENTORY --------------------------- */}
        {tab === 'inventory' && (
          <>
            <div
              style={{
                display: 'flex',
                gap: 14,
                marginBottom: 20,
                flexWrap: 'wrap',
              }}
            >
              <StatCard
                icon={<MdInventory2 />}
                label="Total Ingredients"
                value={stats.total}
                color={THEME.textMain}
              />
              <StatCard
                icon={<MdWarning />}
                label="Low Stock"
                value={stats.low}
                color={THEME.warning}
              />
              <StatCard
                icon={<MdErrorOutline />}
                label="Out of Stock"
                value={stats.out}
                color={THEME.danger}
              />
            </div>

            {lowStockRows.length > 0 && (
              <div
                style={{
                  background: THEME.warningLight,
                  border: `1px solid ${THEME.warningBdr}`,
                  borderRadius: 14,
                  padding: '14px 18px',
                  marginBottom: 20,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                }}
                role="alert"
              >
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    background: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <MdWarning style={{ color: THEME.warning, fontSize: 18 }} />
                </div>
                <div>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: THEME.warningText,
                      marginBottom: 4,
                    }}
                  >
                    Low Stock Alert
                  </div>
                  <div
                    style={{
                      fontSize: 12.5,
                      color: THEME.warningText,
                      lineHeight: 1.5,
                    }}
                  >
                    {lowStockRows
                      .map(
                        (r) =>
                          `${r.name} (${formatQty(r[stockField])} ${r.unit})`
                      )
                      .join(' · ')}
                  </div>
                </div>
              </div>
            )}

            <div
              style={{
                position: 'relative',
                marginBottom: 20,
                maxWidth: 360,
              }}
            >
              <MdSearch
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: THEME.textLight,
                  fontSize: 18,
                }}
                aria-hidden="true"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ingredients…"
                aria-label="Search ingredients"
                style={{ ...inputStyle, paddingLeft: 40, width: '100%' }}
              />
            </div>

            <div
              style={{
                background: '#fff',
                borderRadius: 16,
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                border: `1px solid ${THEME.border}`,
                overflow: 'hidden',
              }}
            >
              <div style={{ maxHeight: '65vh', overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <caption className="sr-only" style={{ position: 'absolute', left: -9999 }}>
                    Inventory list
                  </caption>
                  <thead>
                    <tr>
                      <th style={{ ...th, textAlign: 'left', cursor: 'pointer' }} onClick={() => toggleSort('name')}>
                        Ingredient
                        {sortBy === 'name' && (sortDir === 'asc' ? ' ▲' : ' ▼')}
                      </th>
                      <th style={{ ...th, textAlign: 'left', cursor: 'pointer' }} onClick={() => toggleSort('category')}>
                        Category
                        {sortBy === 'category' && (sortDir === 'asc' ? ' ▲' : ' ▼')}
                      </th>
                      <th style={{ ...th, textAlign: 'left' }}>Unit</th>
                      <th style={{ ...th, textAlign: 'right', cursor: 'pointer' }} onClick={() => toggleSort('stock')}>
                        Stock on Hand
                        {sortBy === 'stock' && (sortDir === 'asc' ? ' ▲' : ' ▼')}
                      </th>
                      <th style={{ ...th, textAlign: 'right' }}>Avg Cost</th>
                      <th style={{ ...th, textAlign: 'right', cursor: 'pointer' }} onClick={() => toggleSort('value')}>
                        Stock Value
                        {sortBy === 'value' && (sortDir === 'asc' ? ' ▲' : ' ▼')}
                      </th>
                      <th style={{ ...th, textAlign: 'right' }}>Reorder</th>
                      <th style={{ ...th, textAlign: 'center' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && (
                      <tr>
                        <td colSpan={8} style={{ padding: 48, textAlign: 'center' }}>
                          <div style={{ ...loadingBox, padding: 0, border: 'none', boxShadow: 'none' }}>
                            <div style={spinner} />
                            <span>Loading inventory…</span>
                            <SpinnerStyleTag />
                          </div>
                        </td>
                      </tr>
                    )}
                    {!loading && filtered.length === 0 && (
                      <tr>
                        <td
                          colSpan={8}
                          style={{
                            padding: 48,
                            textAlign: 'center',
                            color: THEME.textMuted,
                          }}
                        >
                          No ingredients match your search.
                        </td>
                      </tr>
                    )}
                    {filtered.map((row) => {
                      const stock = safeNumber(row[stockField]);
                      const avgCost = safeNumber(row.avg_cost);
                      const value = stock * avgCost;
                      const isOut = stock <= 0;
                      const isLow =
                        !isOut &&
                        safeNumber(row.reorder_level) > 0 &&
                        stock <= safeNumber(row.reorder_level);

                      return (
                        <tr
                          key={row.id}
                          onDoubleClick={() => handleRowDoubleClick(row)}
                          title="Double-click to view bin card"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRowDoubleClick(row);
                          }}
                          style={{
                            borderBottom: `1px solid ${THEME.border}`,
                            background: isOut
                              ? THEME.dangerLight
                              : isLow
                              ? THEME.warningLight
                              : 'transparent',
                            cursor: 'pointer',
                            transition: 'background 0.15s',
                          }}
                          onMouseEnter={(e) => {
                            if (!isOut && !isLow)
                              e.currentTarget.style.background = THEME.bgApp;
                          }}
                          onMouseLeave={(e) => {
                            if (!isOut && !isLow)
                              e.currentTarget.style.background = 'transparent';
                          }}
                        >
                          <td style={{ ...td, fontWeight: 600, fontSize: 14 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span>{row.name}</span>
                              {isOut && (
                                <span
                                  style={{
                                    fontSize: 10,
                                    background: THEME.dangerLight,
                                    color: THEME.dangerText,
                                    border: `1px solid ${THEME.dangerBdr}`,
                                    padding: '2px 8px',
                                    borderRadius: 20,
                                    fontWeight: 700,
                                  }}
                                >
                                  OUT
                                </span>
                              )}
                              {isLow && (
                                <span
                                  style={{
                                    fontSize: 10,
                                    background: THEME.warningLight,
                                    color: THEME.warningText,
                                    border: `1px solid ${THEME.warningBdr}`,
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
                          <td style={{ ...td, color: THEME.textMuted }}>
                            {row.category_name || '—'}
                          </td>
                          <td style={td}>{row.unit}</td>
                          <td
                            style={{
                              ...td,
                              fontWeight: 700,
                              textAlign: 'right',
                              color: isOut
                                ? THEME.danger
                                : isLow
                                ? THEME.warning
                                : accent,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {formatQty(stock)}
                          </td>
                          <td style={{ ...td, textAlign: 'right', color: THEME.textMuted, fontVariantNumeric: 'tabular-nums' }}>
                            {formatCurrency(avgCost)}
                          </td>
                          <td
                            style={{
                              ...td,
                              fontWeight: 600,
                              textAlign: 'right',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {formatCurrency(value)}
                          </td>
                          <td
                            style={{
                              ...td,
                              textAlign: 'right',
                              color: THEME.textMuted,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {safeNumber(row.reorder_level) > 0
                              ? safeNumber(row.reorder_level)
                              : '—'}
                          </td>
                          <td style={{ ...td, textAlign: 'center' }}>
                            <span
                              style={{
                                background:
                                  row.status === 'Active'
                                    ? THEME.successLight
                                    : THEME.bgApp,
                                color:
                                  row.status === 'Active'
                                    ? THEME.success
                                    : THEME.textMuted,
                                padding: '3px 10px',
                                borderRadius: 20,
                                fontSize: 11.5,
                                fontWeight: 700,
                              }}
                            >
                              {row.status || 'Active'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {filtered.length > 0 && (
                    <tfoot>
                      <tr
                        style={{
                          background: THEME.bgApp,
                          borderTop: `2px solid ${THEME.border}`,
                        }}
                      >
                        <td
                          colSpan={5}
                          style={{
                            padding: '12px 16px',
                            fontSize: 12,
                            fontWeight: 700,
                            color: THEME.textMuted,
                            textTransform: 'uppercase',
                          }}
                        >
                          Total Stock Value · {filtered.length} item
                          {filtered.length === 1 ? '' : 's'}
                        </td>
                        <td
                          style={{
                            padding: '12px 16px',
                            fontSize: 15,
                            fontWeight: 800,
                            color: accent,
                            textAlign: 'right',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formatCurrency(filteredTotalValue)}
                        </td>
                        <td colSpan={2} />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </>
        )}

        {/* ------------------------------- BIN CARD -------------------------- */}
        {tab === 'bincard' && (
          <div>
            <div
              style={{
                display: 'flex',
                gap: 10,
                alignItems: 'flex-end',
                flexWrap: 'wrap',
                marginBottom: 20,
              }}
            >
              <IngredientCombobox
                rows={rows}
                value={bcSearch}
                onChange={selectIngredient}
                selectedId={bcIngredient?.id}
              />

              <div>
                <label
                  htmlFor="bc-from"
                  style={{
                    display: 'block',
                    fontSize: 12,
                    fontWeight: 600,
                    color: THEME.textMuted,
                    marginBottom: 6,
                  }}
                >
                  From
                </label>
                <input
                  id="bc-from"
                  type="date"
                  value={bcFrom}
                  max={bcTo}
                  onChange={(e) => onFromChange(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label
                  htmlFor="bc-to"
                  style={{
                    display: 'block',
                    fontSize: 12,
                    fontWeight: 600,
                    color: THEME.textMuted,
                    marginBottom: 6,
                  }}
                >
                  To
                </label>
                <input
                  id="bc-to"
                  type="date"
                  value={bcTo}
                  min={bcFrom}
                  max={todayStr}
                  onChange={(e) => onToChange(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
                {[
                  { label: 'This Month', days: null },
                  { label: '30d', days: 30 },
                  { label: '90d', days: 90 },
                ].map((p) => (
                  <button
                    key={p.label}
                    onClick={() => {
                      if (p.days === null) {
                        setBcFrom(firstOfMonth);
                        setBcTo(todayStr);
                        if (bcIngredient) loadBinCard(bcIngredient, firstOfMonth, todayStr);
                      } else {
                        datePreset(p.days);
                      }
                    }}
                    style={{
                      ...buttonBase,
                      background: THEME.bgApp,
                      color: THEME.textMain,
                      padding: '7px 12px',
                      fontSize: 12,
                      border: `1px solid ${THEME.border}`,
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {bcIngredient && (
              <div style={{ marginBottom: 18 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: accent,
                    textTransform: 'uppercase',
                    letterSpacing: 1,
                  }}
                >
                  Bin Card · {location.charAt(0).toUpperCase() + location.slice(1)}
                </div>
                <div
                  style={{
                    fontSize: 20,
                    fontWeight: 800,
                    color: THEME.textMain,
                    marginTop: 4,
                  }}
                >
                  {bcIngredient.name}
                </div>
                <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 2 }}>
                  Unit: <b>{bcIngredient.unit}</b> · Category:{' '}
                  <b>{bcIngredient.category_name || '—'}</b>
                </div>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                gap: 12,
                marginBottom: 20,
                flexWrap: 'wrap',
              }}
            >
              <StatPill
                label="Opening Balance"
                value={formatQty(bcOpeningBal)}
                color={THEME.blue}
                sub={bcIngredient?.unit || '—'}
              />
              <StatPill
                label="Total In"
                value={formatQty(binTotals.totalIn)}
                color={THEME.success}
                sub={bcIngredient?.unit || '—'}
              />
              <StatPill
                label="Total Out"
                value={formatQty(binTotals.totalOut)}
                color={THEME.danger}
                sub={bcIngredient?.unit || '—'}
              />
              <StatPill
                label="Closing Balance"
                value={formatQty(binTotals.closing)}
                color={accent}
                sub={bcIngredient?.unit || '—'}
              />
              <StatPill
                label="Live Stock"
                value={formatQty(currentStock)}
                color={THEME.textMuted}
                sub={bcIngredient?.unit || '—'}
              />
            </div>

            {/* Mismatch warning */}
            {bcIngredient &&
              bcRows.length > 0 &&
              Math.abs(binTotals.closing - currentStock) > 0.001 && (
                <div
                  style={{
                    background: THEME.warningLight,
                    border: `1px solid ${THEME.warningBdr}`,
                    color: THEME.warningText,
                    borderRadius: 10,
                    padding: '10px 14px',
                    fontSize: 12.5,
                    marginBottom: 16,
                  }}
                  role="alert"
                >
                  ⚠ Closing balance ({formatQty(binTotals.closing)}) differs
                  from live stock ({formatQty(currentStock)}). This usually
                  means movements occurred outside the selected date range.
                </div>
              )}

            <div
              style={{
                background: '#fff',
                borderRadius: 16,
                border: `1px solid ${THEME.border}`,
                overflow: 'hidden',
              }}
            >
              <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr>
                      {['#', 'Date', 'Time', 'Type', 'Reference / Details', 'In', 'Out', 'Balance'].map(
                        (label, i) => (
                          <th
                            key={i}
                            style={{
                              ...th,
                              textAlign: i >= 5 ? 'right' : 'left',
                            }}
                          >
                            {label}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {!bcIngredient && (
                      <tr>
                        <td
                          colSpan={8}
                          style={{
                            padding: 48,
                            textAlign: 'center',
                            color: THEME.textMuted,
                          }}
                        >
                          Select an ingredient above to view its movements.
                        </td>
                      </tr>
                    )}
                    {bcIngredient && bcLoading && (
                      <tr>
                        <td colSpan={8} style={{ padding: 48, textAlign: 'center' }}>
                          <div style={{ ...loadingBox, padding: 0, border: 'none', boxShadow: 'none' }}>
                            <div style={spinner} />
                            <span>Loading movements…</span>
                            <SpinnerStyleTag />
                          </div>
                        </td>
                      </tr>
                    )}
                    {bcIngredient && !bcLoading && (
                      <>
                        <tr style={{ background: THEME.blueLight }}>
                          <td style={{ ...td, padding: '10px 14px' }}>—</td>
                          <td style={{ ...td, padding: '10px 14px' }}>
                            {new Date(bcFrom).toLocaleDateString()}
                          </td>
                          <td style={{ ...td, padding: '10px 14px' }}>—</td>
                          <td style={{ ...td, padding: '10px 14px' }}>
                            <span
                              style={{
                                background: THEME.blueLight,
                                color: THEME.blue,
                                padding: '3px 9px',
                                borderRadius: 20,
                                fontSize: 11,
                                fontWeight: 700,
                              }}
                            >
                              Opening Bal.
                            </span>
                          </td>
                          <td style={{ ...td, padding: '10px 14px' }}>—</td>
                          <td
                            style={{
                              ...td,
                              padding: '10px 14px',
                              textAlign: 'right',
                              color: THEME.success,
                              fontWeight: 700,
                            }}
                          >
                            {bcOpeningBal > 0 ? formatQty(bcOpeningBal) : '—'}
                          </td>
                          <td style={{ ...td, padding: '10px 14px', textAlign: 'right' }}>—</td>
                          <td
                            style={{
                              ...td,
                              padding: '10px 14px',
                              textAlign: 'right',
                              fontWeight: 800,
                              color: THEME.blue,
                            }}
                          >
                            {formatQty(bcOpeningBal)}
                          </td>
                        </tr>
                        {bcRows.length === 0 && (
                          <tr>
                            <td
                              colSpan={8}
                              style={{
                                padding: 32,
                                textAlign: 'center',
                                color: THEME.textMuted,
                              }}
                            >
                              No movements in this period.
                            </td>
                          </tr>
                        )}
                        {bcRows.map((m, i) => {
                          const meta = MOVEMENT_META[m.movement_type] || {
                            label: m.movement_type || 'Movement',
                            color: THEME.textMuted,
                            bg: THEME.bgApp,
                          };
                          const q = safeNumber(m.qty);
                          const isIn = q > 0;
                          const dt = formatDateTime(
                            m.created_at ? `${m.created_at}Z` : null
                          );
                          return (
                            <tr
                              key={m.id ?? `${i}-${m.created_at}`}
                              style={{ background: i % 2 === 0 ? '#fff' : '#F8FAFC' }}
                            >
                              <td style={{ ...td, padding: '10px 14px', fontSize: 12 }}>
                                {i + 1}
                              </td>
                              <td style={{ ...td, padding: '10px 14px' }}>{dt.date}</td>
                              <td style={{ ...td, padding: '10px 14px', fontSize: 12 }}>
                                {dt.time}
                              </td>
                              <td style={{ ...td, padding: '10px 14px' }}>
                                <span
                                  style={{
                                    background: meta.bg,
                                    color: meta.color,
                                    padding: '3px 9px',
                                    borderRadius: 20,
                                    fontSize: 11,
                                    fontWeight: 700,
                                  }}
                                >
                                  {meta.label}
                                </span>
                              </td>
                              <td style={{ ...td, padding: '10px 14px' }}>
                                <div style={{ fontWeight: 600 }}>{refLabel(m)}</div>
                                {m.notes && m.movement_type !== 'opening_balance' && (
                                  <div style={{ fontSize: 11, color: THEME.textLight }}>
                                    {m.notes}
                                  </div>
                                )}
                              </td>
                              <td
                                style={{
                                  ...td,
                                  padding: '10px 14px',
                                  textAlign: 'right',
                                  fontWeight: 700,
                                  color: THEME.success,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {isIn ? formatQty(q) : '—'}
                              </td>
                              <td
                                style={{
                                  ...td,
                                  padding: '10px 14px',
                                  textAlign: 'right',
                                  fontWeight: 700,
                                  color: THEME.danger,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {!isIn ? formatQty(Math.abs(q)) : '—'}
                              </td>
                              <td
                                style={{
                                  ...td,
                                  padding: '10px 14px',
                                  textAlign: 'right',
                                  fontWeight: 800,
                                  color: m.balance < 0 ? THEME.danger : accent,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {formatQty(m.balance)}
                              </td>
                            </tr>
                          );
                        })}
                      </>
                    )}
                  </tbody>
                  {bcIngredient && !bcLoading && bcRows.length > 0 && (
                    <tfoot>
                      <tr style={{ background: THEME.textMain }}>
                        <td
                          colSpan={5}
                          style={{
                            padding: '12px 14px',
                            fontSize: 11,
                            fontWeight: 700,
                            color: THEME.textLight,
                            textTransform: 'uppercase',
                          }}
                        >
                          Totals · {bcRows.length} movement
                          {bcRows.length === 1 ? '' : 's'}
                        </td>
                        <td
                          style={{
                            padding: '12px 14px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: '#10B981',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formatQty(binTotals.totalIn)}
                        </td>
                        <td
                          style={{
                            padding: '12px 14px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: '#F87171',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formatQty(binTotals.totalOut)}
                        </td>
                        <td
                          style={{
                            padding: '12px 14px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: '#5EEAD4',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formatQty(binTotals.closing)}
                        </td>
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