import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import axios from 'axios';
import {
  MdSave,
  MdCheck,
  MdHistory,
  MdExpandMore,
  MdExpandLess,
  MdTableChart,
  MdRefresh,
  MdSearch,
  MdWarning,
  MdInventory2,
  MdClose,
  MdArrowBack,
} from 'react-icons/md';
import toast from '../utils/toast';
import useConfirm from '../hooks/useConfirm';

const API = process.env.REACT_APP_API_URL || '/api';

/* -------------------------------------------------------------------------- */
/*                                   Helpers                                  */
/* -------------------------------------------------------------------------- */

const pad = (n) => String(n).padStart(2, '0');

const toLocalISODate = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const firstOfMonth = toLocalISODate(
  new Date(new Date().getFullYear(), new Date().getMonth(), 1)
);
const todayStr = toLocalISODate();

const number = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

/** Format quantity, trimming trailing zeros (2.000 → 2, 2.500 → 2.5). */
const qty = (v) => {
  const n = number(v);
  const rounded = Math.round(n * 1000) / 1000;
  return rounded.toLocaleString('en-ZM', {
    maximumFractionDigits: 3,
    minimumFractionDigits: 0,
  });
};

const money = (v) =>
  `K${number(v).toLocaleString('en-ZM', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/* -------------------------------------------------------------------------- */
/*                              Unified theme                                 */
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
  warningText:  '#B45309',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  dangerText:   '#B91C1C',
  blue:         '#3B82F6',
  blueLight:    '#EFF6FF',
  blueBdr:      '#BFDBFE',
  slate:        '#475569',
};

/* -------------------------------------------------------------------------- */
/*                              Shared styles                                 */
/* -------------------------------------------------------------------------- */

const cardStyle = {
  background: '#fff',
  borderRadius: 14,
  border: `1px solid ${THEME.border}`,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
};

const buttonBase = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  background: THEME.primary,
  color: '#fff',
  border: 'none',
  borderRadius: 9,
  padding: '10px 16px',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: 'inherit',
  transition: 'all 0.15s ease',
};

const inputStyle = {
  height: 38,
  padding: '0 10px',
  border: `1.5px solid ${THEME.border}`,
  borderRadius: 8,
  fontSize: 13,
  outline: 'none',
  fontFamily: 'inherit',
  color: THEME.textMain,
  background: '#fff',
};

const th = {
  padding: '13px 15px',
  textAlign: 'left',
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
  whiteSpace: 'nowrap',
};

const td = {
  padding: '12px 15px',
  fontSize: 13,
  borderBottom: `1px solid ${THEME.border}`,
  color: THEME.textMain,
  verticalAlign: 'middle',
};

const spinnerStyle = {
  width: 20,
  height: 20,
  border: `3px solid ${THEME.border}`,
  borderTopColor: THEME.primary,
  borderRadius: '50%',
  animation: 'stockSpin 0.7s linear infinite',
};

// Inline .sr-only equivalent — works without external CSS
const srOnly = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

/* -------------------------------------------------------------------------- */
/*                              Small components                              */
/* -------------------------------------------------------------------------- */

function StatCard({ label, value, color, icon }) {
  return (
    <div
      style={{
        ...cardStyle,
        padding: 17,
        display: 'flex',
        alignItems: 'center',
        gap: 13,
        minWidth: 0,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 3,
          background: color,
        }}
      />
      <div
        style={{
          width: 42,
          height: 42,
          borderRadius: 11,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: `${color}15`,
          color,
          fontSize: 22,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ color: THEME.textMuted, fontSize: 12, fontWeight: 600 }}>
          {label}
        </div>
        <div
          style={{
            color: THEME.textMain,
            fontSize: 21,
            fontWeight: 800,
            marginTop: 3,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {value}
        </div>
      </div>
    </div>
  );
}

function EmptyState({ icon, title, subtitle, action }) {
  return (
    <div style={{ padding: 55, textAlign: 'center', color: THEME.textMuted }}>
      <div
        style={{
          width: 66,
          height: 66,
          margin: '0 auto 14px',
          borderRadius: '50%',
          background: THEME.bgApp,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: THEME.textLight,
          fontSize: 30,
        }}
      >
        {icon}
      </div>
      <div style={{ fontWeight: 700, color: THEME.textMain, fontSize: 15 }}>
        {title}
      </div>
      {subtitle && (
        <div style={{ fontSize: 13, marginTop: 6 }}>{subtitle}</div>
      )}
      {action && <div style={{ marginTop: 18 }}>{action}</div>}
    </div>
  );
}

function LoadingBox({ label }) {
  return (
    <div
      style={{
        padding: 45,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        color: THEME.textMuted,
      }}
      role="status"
      aria-live="polite"
    >
      <div style={spinnerStyle} />
      <span style={{ fontWeight: 500, fontSize: 14 }}>{label}</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

export default function StockCountView({ location = 'store', color }) {
  const { confirm, ConfirmDialog } = useConfirm();
  const [tab, setTab] = useState('count');

  const [ingredients, setIngredients] = useState([]);
  const [counts, setCounts] = useState({});
  const [loadingIngredients, setLoadingIngredients] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [posted, setPosted] = useState(false);

  const [history, setHistory] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [detail, setDetail] = useState({});
  const [detailLoading, setDetailLoading] = useState({});

  const [summaryMap, setSummaryMap] = useState({});

  const [bcIngredient, setBcIngredient] = useState(null);
  const [bcSearch, setBcSearch] = useState('');
  const [bcDropOpen, setBcDropOpen] = useState(false);
  const [bcFrom, setBcFrom] = useState(firstOfMonth);
  const [bcTo, setBcTo] = useState(todayStr);
  const [bcMovements, setBcMovements] = useState([]);
  const [bcOpeningBal, setBcOpeningBal] = useState(0);
  const [bcLoading, setBcLoading] = useState(false);
  const [bcError, setBcError] = useState('');

  const abortRef = useRef(null);
  const binAbortRef = useRef(null);
  const detailAbortRef = useRef(null);
  const historyAbortRef = useRef(null);
  const summaryAbortRef = useRef(null);
  const mountedRef = useRef(true);

  const locationLabel =
    String(location).charAt(0).toUpperCase() + String(location).slice(1);
  const stockField = `${location}_stock`;
  const accent = color || THEME.primary;

  /* ------------------------------ Derived -------------------------------- */

  const activeIngredients = useMemo(() => {
    return ingredients.filter((item) => {
      const status = String(item.status ?? '').trim().toLowerCase();
      if (['inactive', 'disabled', 'deleted', 'archived'].includes(status)) {
        return false;
      }
      if (item.is_active === false || item.is_active === 0) return false;
      return true;
    });
  }, [ingredients]);

  const countSummary = useMemo(() => {
    let entered = 0;
    let varianceCount = 0;
    let shortage = 0;
    let surplus = 0;

    activeIngredients.forEach((item) => {
      const raw = counts[item.id];
      if (raw === undefined || raw === '') return;
      entered++;
      const variance = number(raw) - number(item[stockField]);
      if (Math.abs(variance) > 1e-6) {
        varianceCount++;
        if (variance < 0) shortage += Math.abs(variance);
        else surplus += variance;
      }
    });

    return {
      entered,
      total: activeIngredients.length,
      varianceCount,
      shortage,
      surplus,
      net: surplus - shortage,
    };
  }, [activeIngredients, counts, stockField]);

  const filteredBinIngredients = useMemo(() => {
    const term = bcSearch.trim().toLowerCase();
    if (!term) return ingredients.slice(0, 50);
    return ingredients
      .filter(
        (item) =>
          String(item.name || '').toLowerCase().includes(term) ||
          String(item.category_name || '').toLowerCase().includes(term)
      )
      .slice(0, 50);
  }, [ingredients, bcSearch]);

  /* ------------------------------ Loaders -------------------------------- */

  const loadIngredients = useCallback(async () => {
    setLoadingIngredients(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await axios.get(
        `${API}/inventory?location=${encodeURIComponent(location)}`,
        { signal: controller.signal }
      );
      if (!mountedRef.current) return;
      const rows = Array.isArray(response.data) ? response.data : [];
      const active = rows.filter(
        (item) => String(item.status || '').toLowerCase() === 'active'
      );
      setIngredients(active);
      setCounts((prev) => {
        const next = {};
        active.forEach((item) => {
          next[item.id] = prev[item.id] !== undefined ? prev[item.id] : '';
        });
        return next;
      });
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      toast.error(err.response?.data?.error || 'Failed to load ingredients');
    } finally {
      if (mountedRef.current) setLoadingIngredients(false);
    }
  }, [location]);

  const loadSummary = useCallback(async () => {
    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;

    try {
      const response = await axios.get(
        `${API}/stock-counts/bin-card?location=${encodeURIComponent(location)}`,
        { signal: controller.signal }
      );
      if (!mountedRef.current) return;
      const map = {};
      (Array.isArray(response.data) ? response.data : []).forEach((row) => {
        map[String(row.id)] = row;
      });
      setSummaryMap(map);
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      // eslint-disable-next-line no-console
      console.error('Unable to load stock summary:', err);
    }
  }, [location]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    historyAbortRef.current?.abort();
    const controller = new AbortController();
    historyAbortRef.current = controller;

    try {
      const response = await axios.get(
        `${API}/stock-counts?location=${encodeURIComponent(location)}`,
        { signal: controller.signal }
      );
      if (!mountedRef.current) return;
      setHistory(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      toast.error(
        err.response?.data?.error || 'Failed to load stock count history'
      );
    } finally {
      if (mountedRef.current) setLoadingHistory(false);
    }
  }, [location]);

  const loadBinCard = useCallback(
    async (ingredient, from, to) => {
      if (!ingredient) return;

      if (from && to && from > to) {
        setBcError('The start date cannot be after the end date.');
        setBcMovements([]);
        setBcOpeningBal(0);
        return;
      }

      binAbortRef.current?.abort();
      const controller = new AbortController();
      binAbortRef.current = controller;

      setBcLoading(true);
      setBcError('');

      try {
        const response = await axios.get(
          `${API}/inventory/${ingredient.id}/movements`,
          { params: { location, from, to }, signal: controller.signal }
        );
        if (!mountedRef.current) return;
        const data = response.data || {};
        setBcMovements(Array.isArray(data.rows) ? data.rows : []);
        setBcOpeningBal(number(data.opening_balance));
      } catch (err) {
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        setBcMovements([]);
        setBcOpeningBal(0);
        setBcError(
          err.response?.data?.error || 'Failed to load bin card movements'
        );
      } finally {
        if (mountedRef.current) setBcLoading(false);
      }
    },
    [location]
  );

  // Reset and load when `location` changes (nothing else should trigger this).
  useEffect(() => {
    mountedRef.current = true;
    setIngredients([]);
    setCounts({});
    setHistory([]);
    setDetail({});
    setExpanded(null);
    setSummaryMap({});
    setBcIngredient(null);
    setBcMovements([]);
    setPosted(false);
    setBcError('');

    loadIngredients();
    loadHistory();
    loadSummary();

    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      binAbortRef.current?.abort();
      detailAbortRef.current?.abort();
      historyAbortRef.current?.abort();
      summaryAbortRef.current?.abort();
    };
  }, [location, loadIngredients, loadHistory, loadSummary]);

  /* ------------------------------ Actions -------------------------------- */

  const selectIngredient = useCallback(
    (ingredient) => {
      setBcIngredient(ingredient);
      setBcSearch(ingredient.name);
      setBcDropOpen(false);
      setBcMovements([]);
      loadBinCard(ingredient, bcFrom, bcTo);
    },
    [bcFrom, bcTo, loadBinCard]
  );

  const clearBinSelection = () => {
    setBcIngredient(null);
    setBcSearch('');
    setBcMovements([]);
    setBcOpeningBal(0);
    setBcError('');
  };

  const toggleExpand = async (id) => {
    if (expanded === id) {
      setExpanded(null);
      return;
    }
    setExpanded(id);
    if (detail[id]) return;

    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;

    setDetailLoading((prev) => ({ ...prev, [id]: true }));
    try {
      const response = await axios.get(`${API}/stock-counts/${id}/items`, {
        signal: controller.signal,
      });
      if (!mountedRef.current) return;
      setDetail((prev) => ({
        ...prev,
        [id]: Array.isArray(response.data) ? response.data : [],
      }));
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      toast.error('Failed to load stock count details');
    } finally {
      if (mountedRef.current) {
        setDetailLoading((prev) => ({ ...prev, [id]: false }));
      }
    }
  };

  const submit = async () => {
    if (saving || activeIngredients.length === 0) return;

    const invalid = activeIngredients.find((item) => {
      const value = counts[item.id];
      if (value === '') return false;
      return !Number.isFinite(Number(value)) || Number(value) < 0;
    });

    if (invalid) {
      toast.error(`Enter a valid quantity for ${invalid.name}`);
      return;
    }

    const changedItems = activeIngredients.filter((item) => {
      const value = counts[item.id];
      return (
        value !== '' &&
        Math.abs(number(value) - number(item[stockField])) > 1e-6
      );
    });

    if (changedItems.length === 0) {
      toast.error('No stock count changes have been entered');
      return;
    }

    const accepted = await confirm(
      `You are about to post a stock count for ${locationLabel}.\n\n` +
        `${changedItems.length} ingredient(s) have changed quantities.\n\n` +
        'This will adjust your system stock. Continue?',
      {
        title: 'Post Stock Count',
        confirmText: 'Post Count',
        cancelText: 'Cancel',
        danger: false,
      }
    );
    if (!accepted) return;

    // Send every active ingredient so the backend has a full snapshot.
    // Ingredients the user left blank default to their current system qty
    // (a "no change" row), which the backend uses for reconciliation.
    const items = activeIngredients.map((item) => ({
      ingredient_id: item.id,
      physical_qty:
        counts[item.id] !== ''
          ? Number(counts[item.id])
          : number(item[stockField]),
    }));

    setSaving(true);
    try {
      await axios.post(`${API}/stock-counts`, { location, items });
      if (!mountedRef.current) return;
      setPosted(true);
      setCounts({});
      // Invalidate cached detail so re-expanding a count shows fresh data
      setDetail({});
      setExpanded(null);
      await Promise.all([loadHistory(), loadSummary()]);
      toast.success('Stock count posted successfully');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error posting count');
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  const resetCount = async () => {
    if (countSummary.entered === 0) return;
    const accepted = await confirm(
      'Clear all entered quantities? This will not affect the posted history.',
      {
        title: 'Clear Counts',
        confirmText: 'Clear',
        cancelText: 'Cancel',
        danger: true,
      }
    );
    if (!accepted) return;
    const reset = {};
    activeIngredients.forEach((item) => {
      reset[item.id] = '';
    });
    setCounts(reset);
  };

  /* -------------------------------- Render ------------------------------- */

  const tabStyle = (active) => ({
    padding: '12px 18px',
    border: 'none',
    background: 'none',
    cursor: 'pointer',
    fontSize: 13,
    fontWeight: 700,
    color: active ? accent : THEME.textMuted,
    borderBottom: active ? `3px solid ${accent}` : '3px solid transparent',
    whiteSpace: 'nowrap',
    fontFamily: 'inherit',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
  });

  if (posted) {
    return (
      <div
        style={{
          background: THEME.bgApp,
          minHeight: '100vh',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          fontFamily: 'Inter, system-ui, sans-serif',
          padding: 20,
        }}
      >
        <style>{`@keyframes stockSpin { to { transform: rotate(360deg); } }`}</style>
        <div
          style={{
            width: '100%',
            maxWidth: 520,
            padding: 40,
            textAlign: 'center',
            ...cardStyle,
            borderRadius: 18,
          }}
        >
          <div
            style={{
              width: 82,
              height: 82,
              borderRadius: '50%',
              background: THEME.successLight,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 20px',
            }}
          >
            <MdCheck style={{ fontSize: 44, color: THEME.success }} />
          </div>
          <h3
            style={{
              color: THEME.textMain,
              fontSize: 22,
              fontWeight: 800,
              margin: '0 0 8px',
            }}
          >
            Stock Count Posted
          </h3>
          <p style={{ color: THEME.textMuted, fontSize: 14, lineHeight: 1.6 }}>
            {locationLabel} stock has been reconciled against the physical count.
          </p>
          <div
            style={{
              display: 'flex',
              gap: 10,
              justifyContent: 'center',
              flexWrap: 'wrap',
              marginTop: 8,
            }}
          >
            <button
              onClick={() => {
                setPosted(false);
                setTab('history');
                loadIngredients();
                loadHistory();
                loadSummary();
              }}
              style={{ ...buttonBase, background: accent }}
            >
              <MdHistory size={18} /> View History
            </button>
            <button
              onClick={() => {
                setPosted(false);
                setTab('count');
              }}
              style={{
                ...buttonBase,
                background: '#fff',
                color: THEME.textMain,
                border: `1px solid ${THEME.border}`,
              }}
            >
              <MdArrowBack size={18} /> Back to Count
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        background: THEME.bgApp,
        minHeight: '100vh',
        fontFamily: 'Inter, system-ui, sans-serif',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <style>{`@keyframes stockSpin { to { transform: rotate(360deg); } }`}</style>
      <div
        style={{
          width: '100%',
          maxWidth: 1500,
          padding: '26px 24px',
          minWidth: 0,
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 15,
            marginBottom: 22,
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
              {locationLabel} Stock Count
            </h2>
            <div
              style={{
                fontSize: 13,
                color: THEME.textMuted,
                marginTop: 5,
                fontWeight: 500,
              }}
            >
              Reconcile physical inventory against system quantities
            </div>
          </div>

          {tab === 'count' && (
            <div style={{ display: 'flex', gap: 9 }}>
              <button
                onClick={resetCount}
                disabled={saving || countSummary.entered === 0}
                style={{
                  ...buttonBase,
                  background:
                    saving || countSummary.entered === 0
                      ? '#CBD5E1'
                      : THEME.slate,
                  opacity: saving || countSummary.entered === 0 ? 0.9 : 1,
                  cursor:
                    saving || countSummary.entered === 0
                      ? 'not-allowed'
                      : 'pointer',
                }}
              >
                <MdClose size={17} /> Clear Counts
              </button>

              <button
                onClick={submit}
                disabled={
                  saving ||
                  loadingIngredients ||
                  activeIngredients.length === 0 ||
                  countSummary.varianceCount === 0
                }
                style={{
                  ...buttonBase,
                  background:
                    saving ||
                    loadingIngredients ||
                    activeIngredients.length === 0 ||
                    countSummary.varianceCount === 0
                      ? '#CBD5E1'
                      : accent,
                  opacity:
                    saving ||
                    loadingIngredients ||
                    activeIngredients.length === 0 ||
                    countSummary.varianceCount === 0
                      ? 0.9
                      : 1,
                  cursor:
                    saving ||
                    loadingIngredients ||
                    activeIngredients.length === 0 ||
                    countSummary.varianceCount === 0
                      ? 'not-allowed'
                      : 'pointer',
                }}
                title={
                  countSummary.varianceCount === 0
                    ? 'Enter at least one changed quantity'
                    : undefined
                }
              >
                <MdSave size={17} />
                {saving
                  ? 'Posting…'
                  : `Post Count${
                      countSummary.varianceCount > 0
                        ? ` (${countSummary.varianceCount})`
                        : ''
                    }`}
              </button>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          style={{
            display: 'flex',
            borderBottom: `1px solid ${THEME.border}`,
            marginBottom: 20,
            overflowX: 'auto',
          }}
        >
          <button
            role="tab"
            aria-selected={tab === 'count'}
            style={tabStyle(tab === 'count')}
            onClick={() => setTab('count')}
          >
            <MdInventory2 /> Count
          </button>
          <button
            role="tab"
            aria-selected={tab === 'history'}
            style={tabStyle(tab === 'history')}
            onClick={() => {
              setTab('history');
              loadHistory();
            }}
          >
            <MdHistory /> History ({history.length})
          </button>
          {location !== 'store' && (
            <button
              role="tab"
              aria-selected={tab === 'bincard'}
              style={tabStyle(tab === 'bincard')}
              onClick={() => setTab('bincard')}
            >
              <MdTableChart /> Bin Card
            </button>
          )}
        </div>

        {/* COUNT TAB */}
        {tab === 'count' && (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 12,
                marginBottom: 20,
              }}
            >
              <StatCard
                label="Total Ingredients"
                value={activeIngredients.length}
                color={THEME.blue}
                icon={<MdInventory2 />}
              />
              <StatCard
                label="Counted"
                value={`${countSummary.entered}/${countSummary.total}`}
                color={THEME.primary}
                icon={<MdCheck />}
              />
              <StatCard
                label="With Variance"
                value={countSummary.varianceCount}
                color={THEME.warning}
                icon={<MdWarning />}
              />
              <StatCard
                label="Net Variance"
                value={
                  <span
                    style={{
                      color:
                        countSummary.net === 0
                          ? THEME.textMain
                          : countSummary.net < 0
                          ? THEME.danger
                          : THEME.success,
                    }}
                  >
                    {countSummary.net > 0 ? '+' : ''}
                    {qty(countSummary.net)}
                  </span>
                }
                color={
                  countSummary.net === 0
                    ? THEME.textMuted
                    : countSummary.net < 0
                    ? THEME.danger
                    : THEME.success
                }
                icon={<MdWarning />}
              />
            </div>

            <div
              style={{
                ...cardStyle,
                padding: 15,
                marginBottom: 16,
                color: THEME.textMuted,
                fontSize: 13,
                lineHeight: 1.6,
              }}
            >
              Enter the actual physical quantity for each ingredient. Leave a
              field blank to retain the system quantity. Only changed quantities
              are highlighted and posted.
            </div>

            <div
              style={{
                ...cardStyle,
                borderRadius: 14,
                overflow: 'auto',
                maxHeight: '68vh',
              }}
            >
              <table
                style={{
                  width: '100%',
                  minWidth: 950,
                  borderCollapse: 'collapse',
                }}
              >
                <caption style={srOnly}>Stock count entry</caption>
                <thead>
                  <tr>
                    {[
                      'Ingredient',
                      'Unit',
                      'Opening',
                      'Stock In',
                      'Stock Out',
                      'System Qty',
                      'Physical Count',
                      'Variance',
                    ].map((label, index) => (
                      <th
                        key={label}
                        style={{
                          ...th,
                          textAlign: index > 1 ? 'right' : 'left',
                        }}
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loadingIngredients && (
                    <tr>
                      <td colSpan={8}>
                        <LoadingBox label="Loading ingredients…" />
                      </td>
                    </tr>
                  )}
                  {!loadingIngredients && activeIngredients.length === 0 && (
                    <tr>
                      <td colSpan={8}>
                        <EmptyState
                          icon={<MdInventory2 />}
                          title={`No active ingredients found for ${locationLabel}`}
                          subtitle="Add ingredients through inventory setup first."
                        />
                      </td>
                    </tr>
                  )}
                  {!loadingIngredients &&
                    activeIngredients.map((item) => {
                      const systemQty = number(item[stockField]);
                      const raw = counts[item.id] ?? '';
                      const hasEntry = raw !== '';
                      const physicalQty = hasEntry ? Number(raw) : systemQty;
                      const valid =
                        !hasEntry ||
                        (Number.isFinite(physicalQty) && physicalQty >= 0);
                      const variance = valid ? physicalQty - systemQty : 0;
                      const changed =
                        hasEntry && valid && Math.abs(variance) > 1e-6;
                      const summary = summaryMap[String(item.id)];

                      return (
                        <tr
                          key={item.id}
                          style={{
                            background: changed
                              ? variance < 0
                                ? THEME.warningLight
                                : THEME.successLight
                              : '#fff',
                            boxShadow: changed
                              ? `inset 3px 0 0 ${
                                  variance < 0 ? THEME.warning : THEME.success
                                }`
                              : 'none',
                          }}
                        >
                          <td
                            style={{
                              ...td,
                              fontWeight: 700,
                              color: THEME.textMain,
                            }}
                          >
                            {item.name}
                          </td>
                          <td style={{ ...td, color: THEME.textMuted }}>
                            {item.unit || '—'}
                          </td>
                          <td
                            style={{
                              ...td,
                              textAlign: 'right',
                              color: THEME.blue,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {summary ? qty(summary.opening_balance) : '—'}
                          </td>
                          <td
                            style={{
                              ...td,
                              textAlign: 'right',
                              color: THEME.success,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {summary ? qty(summary.qty_in) : '—'}
                          </td>
                          <td
                            style={{
                              ...td,
                              textAlign: 'right',
                              color: THEME.danger,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {summary ? qty(summary.qty_used) : '—'}
                          </td>
                          <td
                            style={{
                              ...td,
                              textAlign: 'right',
                              fontWeight: 800,
                              color: THEME.textMain,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {qty(systemQty)}
                          </td>
                          <td style={{ ...td, textAlign: 'right' }}>
                            <input
                              type="number"
                              min="0"
                              step="0.001"
                              value={raw}
                              disabled={saving}
                              onChange={(e) => {
                                const value = e.target.value;
                                if (value !== '' && Number(value) < 0) return;
                                setCounts((prev) => ({
                                  ...prev,
                                  [item.id]: value,
                                }));
                              }}
                              placeholder={qty(systemQty)}
                              aria-label={`Physical count for ${item.name}`}
                              aria-invalid={!valid}
                              style={{
                                ...inputStyle,
                                width: 130,
                                textAlign: 'right',
                                fontVariantNumeric: 'tabular-nums',
                                borderColor: !valid
                                  ? THEME.danger
                                  : hasEntry
                                  ? accent
                                  : THEME.border,
                              }}
                            />
                            {!valid && (
                              <div
                                style={{
                                  color: THEME.danger,
                                  fontSize: 10,
                                  marginTop: 3,
                                }}
                              >
                                Invalid quantity
                              </div>
                            )}
                          </td>
                          <td
                            style={{
                              ...td,
                              textAlign: 'right',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {!hasEntry ? (
                              <span style={{ color: THEME.textLight }}>—</span>
                            ) : !valid ? (
                              <span style={{ color: THEME.danger }}>Invalid</span>
                            ) : Math.abs(variance) < 1e-6 ? (
                              <span
                                style={{
                                  color: '#047857',
                                  background: THEME.successLight,
                                  border: `1px solid ${THEME.successBdr}`,
                                  borderRadius: 20,
                                  padding: '3px 9px',
                                  fontSize: 11,
                                  fontWeight: 800,
                                }}
                              >
                                MATCH
                              </span>
                            ) : (
                              <span
                                style={{
                                  color:
                                    variance < 0
                                      ? THEME.dangerText
                                      : '#047857',
                                  fontWeight: 800,
                                }}
                              >
                                {variance > 0 ? '+' : ''}
                                {qty(variance)}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* HISTORY TAB */}
        {tab === 'history' && (
          <div
            style={{
              ...cardStyle,
              borderRadius: 14,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '15px 18px',
                borderBottom: `1px solid ${THEME.border}`,
              }}
            >
              <div style={{ fontWeight: 800, color: THEME.textMain }}>
                Stock Count Records
              </div>
              <button
                onClick={loadHistory}
                disabled={loadingHistory}
                style={{
                  ...buttonBase,
                  padding: '8px 12px',
                  background: loadingHistory ? '#CBD5E1' : accent,
                  opacity: loadingHistory ? 0.9 : 1,
                  cursor: loadingHistory ? 'not-allowed' : 'pointer',
                }}
              >
                <MdRefresh size={17} /> Refresh
              </button>
            </div>

            {loadingHistory ? (
              <LoadingBox label="Loading stock count history…" />
            ) : history.length === 0 ? (
              <EmptyState
                icon={<MdHistory />}
                title="No stock count history available yet"
                subtitle="Posted counts will appear here for reference."
              />
            ) : (
              history.map((record, index) => {
                const isOpen = expanded === record.id;
                const rows = detail[record.id];
                const varianceValue = number(record.variance_value);

                return (
                  <div
                    key={record.id}
                    style={{
                      borderBottom:
                        index < history.length - 1
                          ? `1px solid ${THEME.border}`
                          : 'none',
                    }}
                  >
                    <button
                      onClick={() => toggleExpand(record.id)}
                      aria-expanded={isOpen}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 14,
                        padding: '16px 18px',
                        border: 'none',
                        background: isOpen ? THEME.bgApp : '#fff',
                        textAlign: 'left',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 800,
                            fontSize: 14,
                            color: THEME.textMain,
                          }}
                        >
                          {record.count_date || 'Undated count'}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: THEME.textMuted,
                            marginTop: 4,
                          }}
                        >
                          {record.created_by_name || 'Unknown user'} ·{' '}
                          {number(record.item_count)} items ·{' '}
                          {number(record.variance_count)} variances
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 800,
                            color:
                              varianceValue < 0
                                ? THEME.dangerText
                                : varianceValue > 0
                                ? '#047857'
                                : THEME.textMuted,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {varianceValue === 0
                            ? 'No variance'
                            : `${varianceValue > 0 ? '+' : ''}${money(
                                varianceValue
                              )}`}
                        </div>
                        <div
                          style={{
                            fontSize: 10,
                            color: THEME.textLight,
                            marginTop: 3,
                          }}
                        >
                          Variance value
                        </div>
                      </div>
                      {isOpen ? (
                        <MdExpandLess size={23} color={THEME.textMuted} />
                      ) : (
                        <MdExpandMore size={23} color={THEME.textMuted} />
                      )}
                    </button>

                    {isOpen && (
                      <div
                        style={{
                          padding: 16,
                          background: THEME.bgApp,
                          overflowX: 'auto',
                        }}
                      >
                        {detailLoading[record.id] ? (
                          <LoadingBox label="Loading count details…" />
                        ) : !rows ? (
                          <div
                            style={{
                              padding: 20,
                              color: THEME.textMuted,
                              fontSize: 13,
                            }}
                          >
                            Unable to load count details.
                          </div>
                        ) : rows.length === 0 ? (
                          <div
                            style={{
                              padding: 20,
                              color: THEME.textMuted,
                              fontSize: 13,
                            }}
                          >
                            No items were recorded in this count.
                          </div>
                        ) : (
                          <table
                            style={{
                              width: '100%',
                              minWidth: 650,
                              borderCollapse: 'collapse',
                              background: '#fff',
                              borderRadius: 10,
                              overflow: 'hidden',
                            }}
                          >
                            <thead>
                              <tr>
                                {[
                                  'Ingredient',
                                  'Unit',
                                  'System',
                                  'Physical',
                                  'Variance',
                                  'Value',
                                ].map((heading, i) => (
                                  <th
                                    key={heading}
                                    style={{
                                      ...th,
                                      textAlign: i > 1 ? 'right' : 'left',
                                      background: THEME.bgApp,
                                    }}
                                  >
                                    {heading}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {rows.map((item) => {
                                const variance = number(item.variance);
                                const value =
                                  variance * number(item.avg_cost);
                                return (
                                  <tr key={item.id}>
                                    <td style={td}>
                                      <strong>{item.ingredient_name}</strong>
                                    </td>
                                    <td
                                      style={{
                                        ...td,
                                        color: THEME.textMuted,
                                      }}
                                    >
                                      {item.unit || '—'}
                                    </td>
                                    <td
                                      style={{
                                        ...td,
                                        textAlign: 'right',
                                        fontVariantNumeric: 'tabular-nums',
                                      }}
                                    >
                                      {qty(item.system_qty)}
                                    </td>
                                    <td
                                      style={{
                                        ...td,
                                        textAlign: 'right',
                                        fontVariantNumeric: 'tabular-nums',
                                      }}
                                    >
                                      {qty(item.physical_qty)}
                                    </td>
                                    <td
                                      style={{
                                        ...td,
                                        textAlign: 'right',
                                        fontWeight: 800,
                                        color:
                                          variance < 0
                                            ? THEME.dangerText
                                            : variance > 0
                                            ? '#047857'
                                            : THEME.textMuted,
                                        fontVariantNumeric: 'tabular-nums',
                                      }}
                                    >
                                      {variance > 0 ? '+' : ''}
                                      {qty(variance)}
                                    </td>
                                    <td
                                      style={{
                                        ...td,
                                        textAlign: 'right',
                                        fontWeight: 800,
                                        color:
                                          value < 0
                                            ? THEME.dangerText
                                            : '#047857',
                                        fontVariantNumeric: 'tabular-nums',
                                      }}
                                    >
                                      {value > 0 ? '+' : ''}
                                      {money(value)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* BIN CARD TAB */}
        {tab === 'bincard' && location !== 'store' && (
          <div>
            <div
              style={{
                ...cardStyle,
                padding: 17,
                marginBottom: 18,
                display: 'flex',
                gap: 12,
                alignItems: 'flex-end',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ position: 'relative', flex: '1 1 240px' }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: 12,
                    fontWeight: 700,
                    color: THEME.textMuted,
                    marginBottom: 6,
                  }}
                  htmlFor="bc-search"
                >
                  Search Ingredient
                </label>
                <div style={{ position: 'relative' }}>
                  <MdSearch
                    style={{
                      position: 'absolute',
                      left: 11,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: THEME.textMuted,
                    }}
                  />
                  <input
                    id="bc-search"
                    type="text"
                    role="combobox"
                    aria-expanded={bcDropOpen}
                    aria-controls="bc-listbox"
                    aria-autocomplete="list"
                    value={bcSearch}
                    placeholder="Search ingredient…"
                    onChange={(e) => {
                      setBcSearch(e.target.value);
                      setBcDropOpen(true);
                    }}
                    onFocus={() => setBcDropOpen(true)}
                    onBlur={() =>
                      setTimeout(() => setBcDropOpen(false), 150)
                    }
                    style={{
                      ...inputStyle,
                      width: '100%',
                      paddingLeft: 34,
                      paddingRight: bcIngredient ? 34 : 10,
                      height: 40,
                    }}
                  />
                  {bcIngredient && (
                    <button
                      type="button"
                      onClick={clearBinSelection}
                      aria-label="Clear selected ingredient"
                      style={{
                        position: 'absolute',
                        right: 6,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        border: 'none',
                        background: 'transparent',
                        color: THEME.textMuted,
                        cursor: 'pointer',
                        padding: 6,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <MdClose size={16} />
                    </button>
                  )}
                </div>

                {bcDropOpen && (
                  <div
                    id="bc-listbox"
                    role="listbox"
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      background: '#fff',
                      border: `1px solid ${THEME.border}`,
                      borderRadius: 10,
                      boxShadow: '0 6px 20px rgba(0,0,0,0.1)',
                      zIndex: 100,
                      maxHeight: 240,
                      overflowY: 'auto',
                      marginTop: 5,
                    }}
                  >
                    {filteredBinIngredients.length === 0 ? (
                      <div
                        style={{
                          padding: 14,
                          color: THEME.textMuted,
                          fontSize: 13,
                        }}
                      >
                        No ingredients found.
                      </div>
                    ) : (
                      filteredBinIngredients.map((item) => (
                        <button
                          key={item.id}
                          role="option"
                          aria-selected={bcIngredient?.id === item.id}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectIngredient(item);
                          }}
                          style={{
                            width: '100%',
                            display: 'block',
                            textAlign: 'left',
                            padding: 12,
                            background:
                              bcIngredient?.id === item.id
                                ? THEME.primaryLight
                                : '#fff',
                            border: 'none',
                            borderBottom: `1px solid ${THEME.border}`,
                            cursor: 'pointer',
                            fontSize: 13,
                            fontFamily: 'inherit',
                          }}
                        >
                          <strong>{item.name}</strong>
                          <span
                            style={{
                              color: THEME.textMuted,
                              marginLeft: 7,
                            }}
                          >
                            {item.unit || ''}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="bc-from"
                  style={{
                    display: 'block',
                    fontSize: 12,
                    fontWeight: 700,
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
                  onChange={(e) => {
                    const value = e.target.value;
                    setBcFrom(value);
                    if (bcIngredient) loadBinCard(bcIngredient, value, bcTo);
                  }}
                  style={{ ...inputStyle, height: 40 }}
                />
              </div>

              <div>
                <label
                  htmlFor="bc-to"
                  style={{
                    display: 'block',
                    fontSize: 12,
                    fontWeight: 700,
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
                  onChange={(e) => {
                    const value = e.target.value;
                    setBcTo(value);
                    if (bcIngredient) loadBinCard(bcIngredient, bcFrom, value);
                  }}
                  style={{ ...inputStyle, height: 40 }}
                />
              </div>

              <button
                onClick={() => loadBinCard(bcIngredient, bcFrom, bcTo)}
                disabled={!bcIngredient || bcLoading}
                style={{
                  ...buttonBase,
                  background:
                    !bcIngredient || bcLoading ? '#CBD5E1' : accent,
                  opacity: !bcIngredient || bcLoading ? 0.9 : 1,
                  cursor:
                    !bcIngredient || bcLoading ? 'not-allowed' : 'pointer',
                }}
              >
                <MdRefresh size={17} /> Refresh
              </button>
            </div>

            {bcIngredient && (
              <div
                style={{
                  ...cardStyle,
                  padding: 18,
                  marginBottom: 18,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 19,
                        fontWeight: 800,
                        color: THEME.textMain,
                      }}
                    >
                      {bcIngredient.name}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: THEME.textMuted,
                        marginTop: 4,
                      }}
                    >
                      Unit: {bcIngredient.unit || '—'} · Category:{' '}
                      {bcIngredient.category_name || '—'}
                    </div>
                  </div>
                  <div
                    style={{
                      background: THEME.blueLight,
                      border: `1px solid ${THEME.blueBdr}`,
                      padding: '10px 16px',
                      borderRadius: 10,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 11,
                        color: THEME.textMuted,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      Opening Balance
                    </div>
                    <div
                      style={{
                        fontSize: 19,
                        fontWeight: 800,
                        color: THEME.blue,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {qty(bcOpeningBal)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div
              style={{
                ...cardStyle,
                borderRadius: 13,
                overflow: 'auto',
              }}
            >
              {!bcIngredient ? (
                <EmptyState
                  icon={<MdTableChart />}
                  title="Select an ingredient"
                  subtitle="Choose an ingredient to view its stock movement history."
                />
              ) : bcLoading ? (
                <LoadingBox label="Loading bin card…" />
              ) : bcError ? (
                <EmptyState
                  icon={<MdWarning />}
                  title={bcError}
                  subtitle="Try a different date range or refresh."
                />
              ) : (
                <table
                  style={{
                    width: '100%',
                    minWidth: 800,
                    borderCollapse: 'collapse',
                  }}
                >
                  <caption style={srOnly}>Bin card movements</caption>
                  <thead>
                    <tr>
                      {[
                        'Date',
                        'Movement',
                        'Reference',
                        'Stock In',
                        'Stock Out',
                        'Balance',
                      ].map((h, i) => (
                        <th
                          key={h}
                          style={{
                            ...th,
                            textAlign: i > 2 ? 'right' : 'left',
                          }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ background: THEME.blueLight }}>
                      <td
                        colSpan={3}
                        style={{
                          ...td,
                          fontWeight: 800,
                          color: THEME.blue,
                        }}
                      >
                        Opening Balance
                      </td>
                      <td style={{ ...td, textAlign: 'right' }}>—</td>
                      <td style={{ ...td, textAlign: 'right' }}>—</td>
                      <td
                        style={{
                          ...td,
                          textAlign: 'right',
                          fontWeight: 800,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {qty(bcOpeningBal)}
                      </td>
                    </tr>

                    {bcMovements.length === 0 ? (
                      <tr>
                        <td colSpan={6}>
                          <div
                            style={{
                              padding: 35,
                              textAlign: 'center',
                              color: THEME.textMuted,
                            }}
                          >
                            No stock movements found for this period.
                          </div>
                        </td>
                      </tr>
                    ) : (
                      bcMovements.map((movement, index) => {
                        const signedQty = number(
                          movement.qty ?? movement.quantity
                        );
                        const stockIn = number(
                          movement.qty_in ??
                            movement.quantity_in ??
                            movement.stock_in ??
                            (signedQty > 0 ? signedQty : 0)
                        );
                        const stockOut = number(
                          movement.qty_out ??
                            movement.quantity_out ??
                            movement.stock_out ??
                            (signedQty < 0 ? Math.abs(signedQty) : 0)
                        );

                        return (
                          <tr key={movement.id || index}>
                            <td style={td}>
                              {movement.created_at ||
                                movement.movement_date ||
                                movement.date ||
                                '—'}
                            </td>
                            <td
                              style={{
                                ...td,
                                fontWeight: 700,
                                color: THEME.textMain,
                              }}
                            >
                              {movement.movement_type ||
                                movement.type ||
                                movement.reason ||
                                'Stock Movement'}
                            </td>
                            <td style={{ ...td, color: THEME.textMuted }}>
                              {movement.reference ||
                                movement.reference_number ||
                                movement.ref ||
                                '—'}
                            </td>
                            <td
                              style={{
                                ...td,
                                textAlign: 'right',
                                color: THEME.success,
                                fontWeight: 700,
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {stockIn ? qty(stockIn) : '—'}
                            </td>
                            <td
                              style={{
                                ...td,
                                textAlign: 'right',
                                color: THEME.danger,
                                fontWeight: 700,
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {stockOut ? qty(stockOut) : '—'}
                            </td>
                            <td
                              style={{
                                ...td,
                                textAlign: 'right',
                                fontWeight: 800,
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {movement.balance !== undefined &&
                              movement.balance !== null
                                ? qty(movement.balance)
                                : '—'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>

      {ConfirmDialog}
    </div>
  );
}