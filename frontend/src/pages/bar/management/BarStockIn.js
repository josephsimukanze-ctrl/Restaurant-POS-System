import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import axios from 'axios';
import {
  MdInventory2,
  MdSearch,
  MdRefresh,
  MdAdd,
  MdCheckCircle,
  MdClose,
  MdWarning,
  MdTrendingUp,
  MdLocalBar,
} from 'react-icons/md';
import toast from '../../../utils/toast';

const API = process.env.REACT_APP_API_URL || '/api';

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
  warningText:  '#92400E',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  dangerText:   '#B91C1C',
  blue:         '#3B82F6',
  blueLight:    '#EFF6FF',
};

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const safeNumber = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

const money = (value) =>
  `K${safeNumber(value).toLocaleString('en-ZM', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatQty = (value) =>
  safeNumber(value).toLocaleString('en-ZM', {
    maximumFractionDigits: 3,
  });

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
/*                              Shared UI styles                              */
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
  margin: 0,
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
  width: '100%',
  height: 42,
  padding: '0 12px',
  border: `1px solid ${THEME.border}`,
  borderRadius: 9,
  outline: 'none',
  fontSize: 13.5,
  boxSizing: 'border-box',
  background: '#fff',
  color: THEME.textMain,
  fontFamily: 'inherit',
};

const labelStyle = {
  display: 'block',
  fontSize: 12.5,
  fontWeight: 600,
  color: '#334155',
  marginBottom: 6,
};

const thStyle = {
  textAlign: 'left',
  padding: '12px 16px',
  fontSize: 11,
  fontWeight: 700,
  color: THEME.textMuted,
  textTransform: 'uppercase',
  letterSpacing: '.04em',
  borderBottom: `1px solid ${THEME.border}`,
  background: '#fff',
  whiteSpace: 'nowrap',
  position: 'sticky',
  top: 0,
  zIndex: 1,
};

const spinnerStyle = {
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
/*                                Stock badge                                 */
/* -------------------------------------------------------------------------- */

function StockBadge({ stock }) {
  const value = safeNumber(stock);

  const isOut = value <= 0;
  const isLow = !isOut && value <= 5;

  const bg = isOut ? THEME.dangerLight : isLow ? THEME.warningLight : THEME.successLight;
  const color = isOut ? THEME.dangerText : isLow ? THEME.warningText : '#047857';
  const border = isOut ? THEME.dangerBdr : isLow ? THEME.warningBdr : THEME.successBdr;
  const dot = isOut ? THEME.danger : isLow ? THEME.warning : THEME.success;
  const label = isOut ? 'Out of stock' : isLow ? 'Low stock' : 'In stock';

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '4px 9px',
        borderRadius: 20,
        background: bg,
        color,
        border: `1px solid ${border}`,
        fontSize: 11,
        fontWeight: 700,
        whiteSpace: 'nowrap',
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: dot,
        }}
      />
      {label}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Summary card                                  */
/* -------------------------------------------------------------------------- */

function SummaryCard({ title, value, description, icon, color, background, onClick, active }) {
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
        minWidth: 200,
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
          width: 44,
          height: 44,
          flexShrink: 0,
          borderRadius: 11,
          background,
          color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {React.createElement(icon, { size: 22 })}
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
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
            fontSize: 12.5,
            color: THEME.textMuted,
            fontWeight: 500,
            marginTop: 3,
          }}
        >
          {title}
        </div>
        {description && (
          <div
            style={{
              color: THEME.textMuted,
              fontSize: 11,
              marginTop: 3,
            }}
          >
            {description}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                            Receive-stock modal                             */
/* -------------------------------------------------------------------------- */

function ReceiveStockModal({ products, initialProductId, onClose, onSuccess }) {
  const [form, setForm] = useState(() => {
    const preset = products.find((p) => String(p.id) === String(initialProductId));
    return {
      product_id: preset ? String(preset.id) : '',
      quantity: '',
      supplier: '',
      reference: '',
      unit_cost: preset ? String(preset.buying_price || '') : '',
      note: '',
    };
  });
  const [saving, setSaving] = useState(false);

  const selectRef = useRef(null);
  const qtyRef = useRef(null);
  const firstFieldRef = useRef(form.product_id ? qtyRef : selectRef);

  const selectedProduct = useMemo(
    () => products.find((p) => String(p.id) === String(form.product_id)),
    [products, form.product_id]
  );

  const estimatedTotal = useMemo(
    () => safeNumber(form.quantity) * safeNumber(form.unit_cost),
    [form.quantity, form.unit_cost]
  );

  const projectedStock = useMemo(
    () => safeNumber(selectedProduct?.stock_quantity) + safeNumber(form.quantity),
    [selectedProduct, form.quantity]
  );

  const updateForm = (field, value) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  // Focus first field + Escape-to-close + body scroll lock
  useEffect(() => {
    firstFieldRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = original;
    };
  }, [onClose, saving]);

  const submit = useCallback(
    async (event) => {
      event.preventDefault();
      if (saving) return;

      if (!form.product_id) {
        toast.error('Select a product');
        return;
      }
      const quantity = safeNumber(form.quantity);
      if (quantity <= 0) {
        toast.error('Enter a quantity greater than zero');
        return;
      }
      if (form.unit_cost !== '' && safeNumber(form.unit_cost) < 0) {
        toast.error('Enter a valid buying cost');
        return;
      }

      setSaving(true);
      try {
        await axios.post(`${API}/bar-management/stock-in`, {
          product_id: Number(form.product_id),
          quantity,
          supplier: form.supplier.trim(),
          reference: form.reference.trim(),
          unit_cost:
            form.unit_cost === '' ? undefined : safeNumber(form.unit_cost),
          note: form.note.trim(),
        });
        toast.success(
          `Received ${formatQty(quantity)} ${selectedProduct?.base_unit || 'unit(s)'} of ${selectedProduct?.name || 'product'}`
        );
        onSuccess();
      } catch (err) {
        toast.error(
          err.response?.data?.error || 'Failed to record stock received'
        );
      } finally {
        setSaving(false);
      }
    },
    [form, saving, selectedProduct, onSuccess]
  );

  const onBackdropClick = (e) => {
    if (e.target === e.currentTarget && !saving) onClose();
  };

  return (
    <div
      onClick={onBackdropClick}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(15,23,42,.58)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 15,
        backdropFilter: 'blur(2px)',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="receive-stock-title"
        style={{
          width: '100%',
          maxWidth: 660,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#fff',
          borderRadius: 16,
          boxShadow: '0 20px 60px rgba(0,0,0,.2)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 22px',
            borderBottom: `1px solid ${THEME.border}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', gap: 11, alignItems: 'center' }}>
            <div
              style={{
                width: 40,
                height: 40,
                background: THEME.primaryLight,
                color: THEME.primary,
                borderRadius: 11,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MdInventory2 size={22} />
            </div>
            <div>
              <div
                id="receive-stock-title"
                style={{ fontSize: 17, fontWeight: 800 }}
              >
                Receive Bar Stock
              </div>
              <div
                style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 3 }}
              >
                Record a new purchase or stock delivery
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close"
            style={{
              width: 34,
              height: 34,
              border: 0,
              background: THEME.bgApp,
              borderRadius: 9,
              cursor: saving ? 'not-allowed' : 'pointer',
              color: THEME.textMuted,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: saving ? 0.5 : 1,
            }}
          >
            <MdClose size={20} />
          </button>
        </div>

        {/* Scrollable body */}
        <form
          onSubmit={submit}
          style={{ padding: 22, overflowY: 'auto', flex: 1 }}
        >
          {/* Product select */}
          <div style={{ marginBottom: 17 }}>
            <label style={labelStyle} htmlFor="rs-product">
              Select Product *
            </label>
            <select
              id="rs-product"
              ref={selectRef}
              value={form.product_id}
              onChange={(e) => {
                const product = products.find(
                  (p) => String(p.id) === e.target.value
                );
                setForm((prev) => ({
                  ...prev,
                  product_id: e.target.value,
                  unit_cost: String(product?.buying_price ?? ''),
                }));
              }}
              style={inputStyle}
              required
              disabled={saving}
            >
              <option value="">Choose a bar product</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} — {formatQty(product.stock_quantity)}{' '}
                  {product.base_unit || 'units'} available
                </option>
              ))}
            </select>
          </div>

          {/* Selected product info */}
          {selectedProduct && (
            <div
              style={{
                padding: 14,
                background: THEME.primaryLight,
                border: `1px solid ${THEME.primaryBdr}`,
                borderRadius: 11,
                marginBottom: 17,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 800,
                      color: '#115E59',
                    }}
                  >
                    {selectedProduct.name}
                  </div>
                  <div
                    style={{ fontSize: 11.5, color: THEME.primary, marginTop: 4 }}
                  >
                    {selectedProduct.category_name || 'Uncategorised'}
                  </div>
                </div>
                <StockBadge stock={selectedProduct.stock_quantity} />
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 12,
                  marginTop: 13,
                  paddingTop: 12,
                  borderTop: `1px solid ${THEME.primaryBdr}`,
                }}
              >
                <div>
                  <div style={{ fontSize: 11, color: THEME.textMuted }}>
                    Current Stock
                  </div>
                  <strong
                    style={{ fontSize: 15, fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatQty(selectedProduct.stock_quantity)}{' '}
                    {selectedProduct.base_unit || 'units'}
                  </strong>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: THEME.textMuted }}>
                    After Receipt
                  </div>
                  <strong
                    style={{
                      fontSize: 15,
                      color: THEME.primary,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatQty(projectedStock)}{' '}
                    {selectedProduct.base_unit || 'units'}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* Quantity + cost + supplier + reference */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 14,
            }}
          >
            <div>
              <label style={labelStyle} htmlFor="rs-qty">
                Quantity Received *
              </label>
              <input
                id="rs-qty"
                ref={qtyRef}
                type="number"
                min="0.001"
                step="0.001"
                value={form.quantity}
                onChange={(e) => updateForm('quantity', e.target.value)}
                placeholder="e.g. 20"
                style={inputStyle}
                required
                disabled={saving}
              />
              {selectedProduct && (
                <div
                  style={{ fontSize: 11, color: THEME.textMuted, marginTop: 5 }}
                >
                  Unit: {selectedProduct.base_unit || 'units'}
                </div>
              )}
            </div>

            <div>
              <label style={labelStyle} htmlFor="rs-cost">
                Buying Cost / Unit (K)
              </label>
              <input
                id="rs-cost"
                type="number"
                min="0"
                step="0.01"
                value={form.unit_cost}
                onChange={(e) => updateForm('unit_cost', e.target.value)}
                placeholder={
                  selectedProduct?.buying_price != null
                    ? `Default: ${money(selectedProduct.buying_price)}`
                    : '0.00'
                }
                style={inputStyle}
                disabled={saving}
              />
              <div
                style={{ fontSize: 11, color: THEME.textMuted, marginTop: 5 }}
              >
                Leave blank to use the product's default buying price.
              </div>
            </div>

            <div>
              <label style={labelStyle} htmlFor="rs-supplier">
                Supplier
              </label>
              <input
                id="rs-supplier"
                value={form.supplier}
                onChange={(e) => updateForm('supplier', e.target.value)}
                placeholder="Supplier name"
                style={inputStyle}
                disabled={saving}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="rs-ref">
                Invoice / Reference
              </label>
              <input
                id="rs-ref"
                value={form.reference}
                onChange={(e) => updateForm('reference', e.target.value)}
                placeholder="Invoice or receipt number"
                style={inputStyle}
                disabled={saving}
              />
            </div>
          </div>

          {/* Purchase summary */}
          <div
            style={{
              marginTop: 18,
              padding: 15,
              background: THEME.bgApp,
              border: `1px solid ${THEME.border}`,
              borderRadius: 11,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div>
                <div style={{ fontSize: 12, color: THEME.textMuted }}>
                  Estimated Purchase Total
                </div>
                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 800,
                    color: THEME.primary,
                    marginTop: 5,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {money(estimatedTotal)}
                </div>
              </div>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 11,
                  background: THEME.primaryLight,
                  color: THEME.primary,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MdTrendingUp size={23} />
              </div>
            </div>
            <div
              style={{ fontSize: 11, color: THEME.textMuted, marginTop: 7 }}
            >
              Quantity × buying cost per base unit
            </div>
          </div>

          {/* Notes */}
          <div style={{ marginTop: 17 }}>
            <label style={labelStyle} htmlFor="rs-note">
              Notes
            </label>
            <textarea
              id="rs-note"
              rows={3}
              value={form.note}
              onChange={(e) => updateForm('note', e.target.value)}
              placeholder="Optional notes about this stock receipt…"
              disabled={saving}
              style={{
                ...inputStyle,
                height: 'auto',
                minHeight: 85,
                padding: 12,
                resize: 'vertical',
              }}
            />
          </div>

          {/* Actions */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 9,
              marginTop: 21,
              paddingTop: 17,
              borderTop: `1px solid ${THEME.border}`,
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              style={{
                ...buttonBase,
                background: THEME.bgApp,
                color: THEME.textMain,
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || products.length === 0}
              style={{
                ...buttonBase,
                background: THEME.primary,
                color: '#fff',
                padding: '11px 17px',
                opacity: saving ? 0.65 : 1,
                cursor: saving ? 'not-allowed' : 'pointer',
                boxShadow: saving
                  ? 'none'
                  : '0 4px 12px rgba(15,118,110,0.22)',
              }}
            >
              <MdCheckCircle size={17} />
              {saving ? 'Recording…' : 'Confirm Stock In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

export default function BarStockIn() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [sortDir, setSortDir] = useState('asc');

  const [showForm, setShowForm] = useState(false);
  const [formInitialProduct, setFormInitialProduct] = useState(null);

  const abortRef = useRef(null);
  const mountedRef = useRef(true);

  const debouncedSearch = useDebouncedValue(search);

  /* ------------------------------ Loaders -------------------------------- */

  const loadProducts = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await axios.get(`${API}/bar-management/products`, {
        signal: controller.signal,
      });
      if (!mountedRef.current) return;

      const data = Array.isArray(response.data) ? response.data : [];
      setProducts(
        data.filter(
          (p) => String(p.status || '').toLowerCase() !== 'inactive'
        )
      );
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      // eslint-disable-next-line no-console
      console.error('Failed to load bar products:', err);
      toast.error(err.response?.data?.error || 'Failed to load bar products');
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    loadProducts();
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, [loadProducts]);

  /* ------------------------------ Derived -------------------------------- */

  const filteredProducts = useMemo(() => {
    const term = debouncedSearch.trim().toLowerCase();
    const list = products.filter((product) => {
      const matchesSearch =
        !term ||
        (product.name || '').toLowerCase().includes(term) ||
        (product.category_name || '').toLowerCase().includes(term) ||
        String(product.id).includes(term);

      const stock = safeNumber(product.stock_quantity);
      const matchesStock =
        stockFilter === 'all' ||
        (stockFilter === 'in' && stock > 0) ||
        (stockFilter === 'low' && stock > 0 && stock <= 5) ||
        (stockFilter === 'out' && stock <= 0);

      return matchesSearch && matchesStock;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      switch (sortBy) {
        case 'stock':
          return (
            (safeNumber(a.stock_quantity) - safeNumber(b.stock_quantity)) * dir
          );
        case 'buying_price':
          return (
            (safeNumber(a.buying_price) - safeNumber(b.buying_price)) * dir
          );
        case 'name':
        default:
          return (
            (a.name || '').localeCompare(b.name || '') * dir
          );
      }
    });
    return list;
  }, [products, debouncedSearch, stockFilter, sortBy, sortDir]);

  const summary = useMemo(() => {
    let total = 0;
    let low = 0;
    let out = 0;
    for (const p of products) {
      const stock = Math.max(0, safeNumber(p.stock_quantity));
      total += stock;
      if (stock <= 0) out += 1;
      else if (stock <= 5) low += 1;
    }
    return { totalStock: total, lowStock: low, outOfStock: out, count: products.length };
  }, [products]);

  /* ------------------------------ Actions -------------------------------- */

  const openForm = useCallback((productId = null) => {
    setFormInitialProduct(productId);
    setShowForm(true);
  }, []);

  const closeForm = useCallback(() => {
    setShowForm(false);
    setFormInitialProduct(null);
  }, []);

  const handleSuccess = useCallback(() => {
    setShowForm(false);
    setFormInitialProduct(null);
    loadProducts({ silent: true });
  }, [loadProducts]);

  const clearFilters = useCallback(() => {
    setSearch('');
    setStockFilter('all');
  }, []);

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

  const filtersActive =
    search !== '' || stockFilter !== 'all';

  /* -------------------------------- Render ------------------------------- */

  return (
    <div
      style={{
        minHeight: '100vh',
        background: THEME.bgApp,
        padding: '28px 32px',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        color: THEME.textMain,
      }}
    >
      <div style={{ maxWidth: 1350, margin: '0 auto' }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: 15,
            marginBottom: 24,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 16,
                background: THEME.primaryLight,
                border: `1px solid ${THEME.primaryBdr}`,
                color: THEME.primary,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MdInventory2 size={26} />
            </div>
            <div>
              <h1
                style={{
                  fontSize: 24,
                  fontWeight: 800,
                  margin: 0,
                  letterSpacing: '-0.02em',
                  color: THEME.textMain,
                }}
              >
                Bar Stock In
              </h1>
              <div
                style={{
                  color: THEME.textMuted,
                  fontSize: 13.5,
                  marginTop: 4,
                  fontWeight: 500,
                }}
              >
                Receive products, record purchases and update inventory
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => loadProducts({ silent: true })}
              disabled={refreshing || loading}
              style={{
                ...buttonBase,
                background: '#fff',
                color: THEME.textMain,
                border: `1px solid ${THEME.border}`,
                opacity: refreshing || loading ? 0.6 : 1,
              }}
              onMouseEnter={(e) => {
                if (!refreshing && !loading)
                  e.currentTarget.style.borderColor = THEME.textLight;
              }}
              onMouseLeave={(e) =>
                (e.currentTarget.style.borderColor = THEME.border)
              }
            >
              <MdRefresh
                size={18}
                style={{
                  animation: refreshing ? 'spin 0.7s linear infinite' : 'none',
                }}
              />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>

            <button
              type="button"
              onClick={() => openForm()}
              disabled={products.length === 0}
              style={{
                ...buttonBase,
                background: THEME.primary,
                color: '#fff',
                padding: '11px 17px',
                fontWeight: 700,
                opacity: products.length === 0 ? 0.6 : 1,
                cursor: products.length === 0 ? 'not-allowed' : 'pointer',
                boxShadow:
                  products.length === 0
                    ? 'none'
                    : '0 4px 12px rgba(15,118,110,0.22)',
              }}
              onMouseEnter={(e) => {
                if (products.length > 0) {
                  e.currentTarget.style.transform = 'translateY(-1px)';
                  e.currentTarget.style.boxShadow =
                    '0 6px 16px rgba(15,118,110,0.3)';
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'none';
                if (products.length > 0) {
                  e.currentTarget.style.boxShadow =
                    '0 4px 12px rgba(15,118,110,0.22)';
                }
              }}
            >
              <MdAdd size={19} /> Receive Stock
            </button>
          </div>
        </div>

        {/* Summary cards (clickable filters) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 13,
            marginBottom: 22,
          }}
        >
          <SummaryCard
            title="Active Products"
            value={loading ? '…' : summary.count}
            description="Available bar products"
            icon={MdLocalBar}
            color={THEME.primary}
            background={THEME.primaryLight}
            active={stockFilter === 'all'}
            onClick={() => setStockFilter('all')}
          />
          <SummaryCard
            title="Total Stock"
            value={loading ? '…' : formatQty(summary.totalStock)}
            description="Combined base units"
            icon={MdInventory2}
            color={THEME.blue}
            background={THEME.blueLight}
            active={stockFilter === 'in'}
            onClick={() =>
              setStockFilter((f) => (f === 'in' ? 'all' : 'in'))
            }
          />
          <SummaryCard
            title="Low Stock"
            value={loading ? '…' : summary.lowStock}
            description="Products with 1–5 units"
            icon={MdTrendingUp}
            color={THEME.warning}
            background={THEME.warningLight}
            active={stockFilter === 'low'}
            onClick={() =>
              setStockFilter((f) => (f === 'low' ? 'all' : 'low'))
            }
          />
          <SummaryCard
            title="Out of Stock"
            value={loading ? '…' : summary.outOfStock}
            description="Products needing replenishment"
            icon={MdWarning}
            color={THEME.danger}
            background={THEME.dangerLight}
            active={stockFilter === 'out'}
            onClick={() =>
              setStockFilter((f) => (f === 'out' ? 'all' : 'out'))
            }
          />
        </div>

        {/* Inventory card */}
        <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
          <div
            style={{
              padding: '18px 22px',
              borderBottom: `1px solid ${THEME.border}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div style={sectionTitle}>
                <span style={sectionBar} />
                Current Bar Inventory
              </div>
              <div
                style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 4 }}
              >
                View stock levels and buying prices
              </div>
            </div>
            <span
              style={{
                background: THEME.primaryLight,
                color: THEME.primary,
                border: `1px solid ${THEME.primaryBdr}`,
                borderRadius: 20,
                padding: '6px 12px',
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              {filteredProducts.length} Products
            </span>
          </div>

          {/* Search + filters */}
          <div
            style={{
              padding: '14px 22px',
              display: 'flex',
              gap: 11,
              flexWrap: 'wrap',
              borderBottom: `1px solid ${THEME.border}`,
              alignItems: 'center',
            }}
          >
            <div style={{ position: 'relative', flex: '1 1 240px' }}>
              <MdSearch
                size={19}
                color={THEME.textMuted}
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                }}
                aria-hidden="true"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product or category…"
                aria-label="Search products"
                style={{ ...inputStyle, paddingLeft: 39 }}
              />
            </div>
            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              aria-label="Filter by stock level"
              style={{ ...inputStyle, width: 'auto', minWidth: 160, cursor: 'pointer' }}
            >
              <option value="all">All stock levels</option>
              <option value="in">In stock</option>
              <option value="low">Low stock</option>
              <option value="out">Out of stock</option>
            </select>

            {filtersActive && (
              <button
                type="button"
                onClick={clearFilters}
                style={{
                  ...buttonBase,
                  background: THEME.bgApp,
                  color: THEME.textMuted,
                  padding: '8px 12px',
                  fontSize: 12,
                  border: `1px solid ${THEME.border}`,
                }}
              >
                <MdClose size={14} /> Clear
              </button>
            )}
          </div>

          {/* Table */}
          {loading ? (
            <div
              style={{
                padding: 55,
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
              <span style={{ fontWeight: 500, fontSize: 14 }}>
                Loading inventory…
              </span>
              <SpinnerStyleTag />
            </div>
          ) : filteredProducts.length === 0 ? (
            <div
              style={{ padding: 55, textAlign: 'center' }}
              role="status"
              aria-live="polite"
            >
              <div
                style={{
                  width: 60,
                  height: 60,
                  margin: '0 auto 14px',
                  borderRadius: 16,
                  background: THEME.bgApp,
                  display: 'grid',
                  placeItems: 'center',
                  color: THEME.textLight,
                }}
              >
                <MdInventory2 size={30} />
              </div>
              <div style={{ fontWeight: 700, color: THEME.textMain, fontSize: 15 }}>
                {products.length === 0
                  ? 'No bar products available'
                  : 'No matching products'}
              </div>
              <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 5 }}>
                {products.length === 0
                  ? 'Add products through Bar Management first.'
                  : 'Try changing your search or stock filter.'}
              </div>
              {products.length > 0 && filtersActive && (
                <button
                  type="button"
                  onClick={clearFilters}
                  style={{
                    ...buttonBase,
                    background: THEME.bgApp,
                    color: THEME.textMain,
                    marginTop: 16,
                    border: `1px solid ${THEME.border}`,
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div style={{ overflowX: 'auto', maxHeight: '65vh' }}>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  minWidth: 720,
                }}
              >
                <caption
                  className="sr-only"
                  style={{ position: 'absolute', left: -9999 }}
                >
                  Bar inventory and stock-in actions
                </caption>
                <thead>
                  <tr>
                    <th
                      style={{ ...thStyle, cursor: 'pointer' }}
                      onClick={() => toggleSort('name')}
                    >
                      Product
                      {sortBy === 'name' && (sortDir === 'asc' ? ' ▲' : ' ▼')}
                    </th>
                    <th style={thStyle}>Category</th>
                    <th
                      style={{ ...thStyle, textAlign: 'right', cursor: 'pointer' }}
                      onClick={() => toggleSort('stock')}
                    >
                      Current Stock
                      {sortBy === 'stock' && (sortDir === 'asc' ? ' ▲' : ' ▼')}
                    </th>
                    <th
                      style={{ ...thStyle, textAlign: 'right', cursor: 'pointer' }}
                      onClick={() => toggleSort('buying_price')}
                    >
                      Buying Price
                      {sortBy === 'buying_price' && (sortDir === 'asc' ? ' ▲' : ' ▼')}
                    </th>
                    <th style={thStyle}>Stock Status</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((product) => {
                    const stock = safeNumber(product.stock_quantity);
                    return (
                      <tr
                        key={product.id}
                        style={{
                          borderBottom: `1px solid ${THEME.border}`,
                          transition: 'background 0.15s',
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background = THEME.bgApp)
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background = 'transparent')
                        }
                      >
                        <td
                          style={{
                            padding: '14px 16px',
                            fontSize: 13.5,
                            fontWeight: 700,
                            color: THEME.textMain,
                          }}
                        >
                          {product.name}
                        </td>
                        <td
                          style={{
                            padding: '14px 16px',
                            fontSize: 12.5,
                            color: THEME.textMuted,
                          }}
                        >
                          {product.category_name || 'Uncategorised'}
                        </td>
                        <td
                          style={{
                            padding: '14px 16px',
                            fontSize: 13.5,
                            fontWeight: 700,
                            textAlign: 'right',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formatQty(stock)}{' '}
                          <span
                            style={{
                              color: THEME.textMuted,
                              fontWeight: 500,
                              fontSize: 11.5,
                            }}
                          >
                            {product.base_unit || 'units'}
                          </span>
                        </td>
                        <td
                          style={{
                            padding: '14px 16px',
                            fontSize: 13,
                            fontWeight: 600,
                            textAlign: 'right',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {money(product.buying_price)}
                        </td>
                        <td style={{ padding: '14px 16px' }}>
                          <StockBadge stock={stock} />
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => openForm(product.id)}
                            aria-label={`Receive stock for ${product.name}`}
                            style={{
                              ...buttonBase,
                              background: THEME.primaryLight,
                              color: THEME.primary,
                              border: `1px solid ${THEME.primaryBdr}`,
                              padding: '7px 12px',
                              fontSize: 12,
                            }}
                          >
                            <MdAdd size={15} /> Stock In
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div
            style={{
              padding: '11px 22px',
              background: '#FAFCFD',
              borderTop: `1px solid ${THEME.border}`,
              color: THEME.textMuted,
              fontSize: 12,
            }}
          >
            Showing {filteredProducts.length} of {products.length} products
          </div>
        </div>
      </div>

      {showForm && (
        <ReceiveStockModal
          products={products}
          initialProductId={formInitialProduct}
          onClose={closeForm}
          onSuccess={handleSuccess}
        />
      )}
    </div>
  );
}