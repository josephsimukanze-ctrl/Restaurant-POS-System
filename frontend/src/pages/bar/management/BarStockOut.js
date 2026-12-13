import React, {
  memo,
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
  MdArrowUpward,
  MdWarning,
  MdCheckCircle,
  MdClose,
  MdLocalBar,
  MdTrendingDown,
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

const REASONS = [
  'Damaged',
  'Expired',
  'Missing',
  'Internal Use',
  'Returned to Supplier',
  'Other',
];

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const safeNumber = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

const formatQty = (value) =>
  safeNumber(value).toLocaleString('en-ZM', {
    maximumFractionDigits: 3,
  });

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
  animation: 'barOutSpin 0.7s linear infinite',
};

// Inline .sr-only equivalent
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
/*                                Stock badge                                 */
/* -------------------------------------------------------------------------- */

const StockBadge = memo(function StockBadge({ stock }) {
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
        aria-hidden="true"
        style={{ width: 6, height: 6, borderRadius: '50%', background: dot }}
      />
      {label}
    </span>
  );
});

/* -------------------------------------------------------------------------- */
/*                              Summary card                                  */
/* -------------------------------------------------------------------------- */

function SummaryCard({
  title,
  value,
  description,
  icon,
  color,
  background,
  onClick,
  active,
}) {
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
          <div style={{ color: THEME.textMuted, fontSize: 11, marginTop: 3 }}>
            {description}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                            Issue-stock modal                               */
/* -------------------------------------------------------------------------- */

function IssueStockModal({ products, initialProductId, onClose, onSuccess }) {
  const [form, setForm] = useState(() => {
    const preset = products.find(
      (p) => String(p.id) === String(initialProductId)
    );
    return {
      product_id: preset ? String(preset.id) : '',
      quantity: '',
      reason: REASONS[0],
      reference: '',
      note: '',
    };
  });
  const [saving, setSaving] = useState(false);

  const dialogRef = useRef(null);
  const selectRef = useRef(null);
  const qtyRef = useRef(null);

  const selectedProduct = useMemo(
    () => products.find((p) => String(p.id) === String(form.product_id)),
    [products, form.product_id]
  );

  const currentStock = safeNumber(selectedProduct?.stock_quantity);
  const quantity = safeNumber(form.quantity);

  const remainingStock = currentStock - quantity;
  const quantityInvalid =
    form.quantity !== '' && (!Number.isFinite(quantity) || quantity <= 0);
  const insufficientStock =
    form.quantity !== '' && Number.isFinite(quantity) && quantity > currentStock;
  const canSubmit =
    Boolean(selectedProduct) &&
    currentStock > 0 &&
    form.quantity !== '' &&
    !quantityInvalid &&
    !insufficientStock;

  const unit = selectedProduct?.base_unit || 'units';

  // Focus the correct first field once on mount.
  useEffect(() => {
    const target = form.product_id ? qtyRef.current : selectRef.current;
    target?.focus?.();

    const onKey = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
      if (e.key === 'Tab') {
        // Basic focus trap inside the dialog
        const root = dialogRef.current;
        if (!root) return;
        const nodes = root.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        const focusables = Array.from(nodes).filter(
          (el) => !el.hasAttribute('disabled') && el.offsetParent !== null
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = original;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally mount-only

  const updateForm = (field, value) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const submit = useCallback(
    async (event) => {
      event.preventDefault();
      if (saving) return;

      if (!form.product_id) return toast.error('Select a product');
      if (quantityInvalid)
        return toast.error('Enter a quantity greater than zero');
      if (insufficientStock)
        return toast.error(
          `Insufficient stock. Available: ${formatQty(currentStock)} ${unit}`
        );

      setSaving(true);
      try {
        await axios.post(`${API}/bar-management/stock-out`, {
          product_id: Number(form.product_id),
          quantity,
          reason: form.reason,
          reference: form.reference.trim(),
          note: form.note.trim(),
        });
        toast.success(
          `Issued ${formatQty(quantity)} ${unit} of ${
            selectedProduct?.name || 'product'
          } (${form.reason})`
        );
        onSuccess();
      } catch (err) {
        toast.error(err.response?.data?.error || 'Failed to record stock out');
      } finally {
        setSaving(false);
      }
    },
    [
      form,
      saving,
      quantity,
      quantityInvalid,
      insufficientStock,
      currentStock,
      unit,
      selectedProduct,
      onSuccess,
    ]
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
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="issue-stock-title"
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
                background: THEME.dangerLight,
                color: THEME.danger,
                borderRadius: 11,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MdArrowUpward size={22} />
            </div>
            <div>
              <div
                id="issue-stock-title"
                style={{ fontSize: 17, fontWeight: 800 }}
              >
                Issue Bar Stock
              </div>
              <div
                style={{
                  fontSize: 11.5,
                  color: THEME.textMuted,
                  marginTop: 3,
                }}
              >
                Record products leaving your inventory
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

        <form onSubmit={submit} style={{ padding: 22, overflowY: 'auto', flex: 1 }}>
          {/* Product select */}
          <div style={{ marginBottom: 17 }}>
            <label style={labelStyle} htmlFor="so-product">
              Select Product *
            </label>
            <select
              id="so-product"
              ref={selectRef}
              value={form.product_id}
              onChange={(e) => updateForm('product_id', e.target.value)}
              style={inputStyle}
              required
              disabled={saving}
            >
              <option value="">Choose a bar product</option>
              {products.map((product) => {
                const out = safeNumber(product.stock_quantity) <= 0;
                return (
                  <option
                    key={product.id}
                    value={product.id}
                    disabled={out}
                    title={out ? 'Out of stock' : undefined}
                  >
                    {product.name} — Available: {formatQty(product.stock_quantity)}{' '}
                    {product.base_unit || 'units'}
                    {out ? ' (Out of stock)' : ''}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Selected product info */}
          {selectedProduct && (
            <div
              style={{
                padding: 14,
                background: THEME.dangerLight,
                border: `1px solid ${THEME.dangerBdr}`,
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
                      color: THEME.dangerText,
                    }}
                  >
                    {selectedProduct.name}
                  </div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: THEME.textMuted,
                      marginTop: 4,
                    }}
                  >
                    {selectedProduct.category_name || 'Uncategorised'}
                  </div>
                </div>
                <StockBadge stock={currentStock} />
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: form.quantity !== '' ? '1fr 1fr' : '1fr',
                  gap: 12,
                  marginTop: 13,
                  paddingTop: 12,
                  borderTop: `1px solid ${THEME.dangerBdr}`,
                }}
              >
                <div>
                  <div style={{ fontSize: 11, color: THEME.textMuted }}>
                    Current Stock
                  </div>
                  <strong
                    style={{ fontSize: 15, fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatQty(currentStock)} {unit}
                  </strong>
                </div>
                {form.quantity !== '' && (
                  <div>
                    <div style={{ fontSize: 11, color: THEME.textMuted }}>
                      After Issue
                    </div>
                    <strong
                      style={{
                        fontSize: 15,
                        color: insufficientStock
                          ? THEME.danger
                          : THEME.primary,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {formatQty(Math.max(0, remainingStock))} {unit}
                    </strong>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Quantity + reason + reference */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 14,
            }}
          >
            <div>
              <label style={labelStyle} htmlFor="so-qty">
                Quantity to Remove *
              </label>
              <input
                id="so-qty"
                ref={qtyRef}
                type="number"
                min="0.001"
                max={currentStock}
                step="0.001"
                value={form.quantity}
                onChange={(e) => updateForm('quantity', e.target.value)}
                placeholder="e.g. 2"
                aria-invalid={quantityInvalid || insufficientStock}
                aria-describedby="so-qty-help"
                style={{
                  ...inputStyle,
                  borderColor:
                    quantityInvalid || insufficientStock
                      ? THEME.danger
                      : THEME.border,
                }}
                required
                disabled={saving || !selectedProduct || currentStock <= 0}
              />
              {selectedProduct && (
                <div
                  id="so-qty-help"
                  style={{
                    fontSize: 11,
                    color:
                      quantityInvalid || insufficientStock
                        ? THEME.danger
                        : THEME.textMuted,
                    marginTop: 5,
                  }}
                >
                  {quantityInvalid
                    ? 'Enter a valid quantity greater than zero.'
                    : insufficientStock
                    ? `Insufficient stock. Available: ${formatQty(
                        currentStock
                      )} ${unit}.`
                    : `Quantity in ${unit}.`}
                </div>
              )}
            </div>

            <div>
              <label style={labelStyle} htmlFor="so-reason">
                Reason *
              </label>
              <select
                id="so-reason"
                value={form.reason}
                onChange={(e) => updateForm('reason', e.target.value)}
                style={inputStyle}
                required
                disabled={saving}
              >
                {REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle} htmlFor="so-ref">
                Reference
              </label>
              <input
                id="so-ref"
                value={form.reference}
                onChange={(e) => updateForm('reference', e.target.value)}
                placeholder="Optional reference"
                style={inputStyle}
                disabled={saving}
              />
            </div>
          </div>

          {/* Stock balance summary */}
          {form.quantity !== '' && selectedProduct && (
            <div
              style={{
                marginTop: 17,
                padding: 15,
                background: insufficientStock
                  ? THEME.dangerLight
                  : THEME.successLight,
                border: `1px solid ${
                  insufficientStock ? THEME.dangerBdr : THEME.successBdr
                }`,
                borderRadius: 11,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: 12,
                    color: insufficientStock
                      ? THEME.dangerText
                      : '#047857',
                    fontWeight: 700,
                  }}
                >
                  {insufficientStock
                    ? 'Insufficient stock'
                    : 'Stock balance after issue'}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: THEME.textMuted,
                    marginTop: 4,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {insufficientStock
                    ? `Short by ${formatQty(quantity - currentStock)} ${unit}`
                    : `${formatQty(currentStock)} − ${formatQty(
                        quantity
                      )} = ${formatQty(remainingStock)} ${unit}`}
                </div>
              </div>
              <strong
                style={{
                  fontSize: 19,
                  color: insufficientStock ? THEME.dangerText : '#047857',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatQty(Math.max(0, remainingStock))} {unit}
              </strong>
            </div>
          )}

          {/* Notes */}
          <div style={{ marginTop: 17 }}>
            <label style={labelStyle} htmlFor="so-note">
              Notes
            </label>
            <textarea
              id="so-note"
              rows={3}
              value={form.note}
              onChange={(e) => updateForm('note', e.target.value)}
              placeholder="Explain why the stock is being removed…"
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
              disabled={!canSubmit || saving}
              aria-busy={saving}
              style={{
                ...buttonBase,
                background: THEME.danger,
                color: '#fff',
                padding: '11px 17px',
                opacity: !canSubmit || saving ? 0.6 : 1,
                cursor: !canSubmit || saving ? 'not-allowed' : 'pointer',
                boxShadow:
                  !canSubmit || saving
                    ? 'none'
                    : '0 4px 12px rgba(239,68,68,0.25)',
              }}
            >
              <MdCheckCircle size={17} />
              {saving ? 'Recording…' : 'Confirm Stock Out'}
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

export default function BarStockOut() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [sortDir, setSortDir] = useState('asc');

  const [showForm, setShowForm] = useState(false);
  const [formInitialProduct, setFormInitialProduct] = useState(null);
  const [formKey, setFormKey] = useState(0);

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
        data.filter((p) => String(p.status || '').toLowerCase() !== 'inactive')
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
        case 'name':
        default:
          return (a.name || '').localeCompare(b.name || '') * dir;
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
    return {
      totalStock: total,
      lowStock: low,
      outOfStock: out,
      count: products.length,
    };
  }, [products]);

  const anyStockAvailable = useMemo(
    () => products.some((p) => safeNumber(p.stock_quantity) > 0),
    [products]
  );

  /* ------------------------------ Actions -------------------------------- */

  const openForm = useCallback((productId = null) => {
    setFormInitialProduct(productId);
    setFormKey((k) => k + 1); // remount modal → clean state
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

  const filtersActive = search !== '' || stockFilter !== 'all';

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
      <style>{`@keyframes barOutSpin { to { transform: rotate(360deg); } }`}</style>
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
                background: THEME.dangerLight,
                border: `1px solid ${THEME.dangerBdr}`,
                color: THEME.danger,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MdArrowUpward size={26} />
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
                Bar Stock Out
              </h1>
              <div
                style={{
                  color: THEME.textMuted,
                  fontSize: 13.5,
                  marginTop: 4,
                  fontWeight: 500,
                }}
              >
                Record damaged, expired, missing or issued products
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
                  animation: refreshing ? 'barOutSpin 0.7s linear infinite' : 'none',
                }}
              />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>

            <button
              type="button"
              onClick={() => openForm()}
              disabled={!anyStockAvailable}
              title={
                !anyStockAvailable
                  ? 'All products are out of stock'
                  : undefined
              }
              style={{
                ...buttonBase,
                background: THEME.danger,
                color: '#fff',
                padding: '11px 17px',
                fontWeight: 700,
                opacity: !anyStockAvailable ? 0.6 : 1,
                cursor: !anyStockAvailable ? 'not-allowed' : 'pointer',
                boxShadow: !anyStockAvailable
                  ? 'none'
                  : '0 4px 12px rgba(239,68,68,0.25)',
              }}
              onMouseEnter={(e) => {
                if (anyStockAvailable) {
                  e.currentTarget.style.transform = 'translateY(-1px)';
                  e.currentTarget.style.boxShadow =
                    '0 6px 16px rgba(239,68,68,0.3)';
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'none';
                if (anyStockAvailable) {
                  e.currentTarget.style.boxShadow =
                    '0 4px 12px rgba(239,68,68,0.25)';
                }
              }}
            >
              <MdArrowUpward size={19} /> Issue Stock
            </button>
          </div>
        </div>

        {/* Summary cards */}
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
            active={stockFilter === 'all' && !filtersActive}
            onClick={clearFilters}
          />
          <SummaryCard
            title="Total Stock"
            value={loading ? '…' : formatQty(summary.totalStock)}
            description="Combined base units"
            icon={MdInventory2}
            color={THEME.blue}
            background={THEME.blueLight}
            // non-interactive — it's an aggregate, not a filter
          />
          <SummaryCard
            title="Low Stock"
            value={loading ? '…' : summary.lowStock}
            description="Products with 1–5 units"
            icon={MdTrendingDown}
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
            description="Products needing attention"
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
                Select a product to record stock leaving inventory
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
              style={{
                ...inputStyle,
                width: 'auto',
                minWidth: 160,
                cursor: 'pointer',
              }}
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
              <div
                style={{
                  fontSize: 12.5,
                  color: THEME.textMuted,
                  marginTop: 5,
                }}
              >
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
                  minWidth: 760,
                }}
              >
                <caption style={srOnly}>
                  Bar inventory with stock-out actions
                </caption>
                <thead>
                  <tr>
                    <th
                      style={{ ...thStyle, cursor: 'pointer' }}
                      onClick={() => toggleSort('name')}
                      role="button"
                      tabIndex={0}
                      aria-sort={
                        sortBy === 'name'
                          ? sortDir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleSort('name');
                        }
                      }}
                    >
                      Product
                      {sortBy === 'name' && (sortDir === 'asc' ? ' ▲' : ' ▼')}
                    </th>
                    <th style={thStyle}>Category</th>
                    <th
                      style={{
                        ...thStyle,
                        textAlign: 'right',
                        cursor: 'pointer',
                      }}
                      onClick={() => toggleSort('stock')}
                      role="button"
                      tabIndex={0}
                      aria-sort={
                        sortBy === 'stock'
                          ? sortDir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleSort('stock');
                        }
                      }}
                    >
                      Available Stock
                      {sortBy === 'stock' && (sortDir === 'asc' ? ' ▲' : ' ▼')}
                    </th>
                    <th style={thStyle}>Stock Status</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((product) => {
                    const stock = safeNumber(product.stock_quantity);
                    const out = stock <= 0;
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
                        <td style={{ padding: '14px 16px' }}>
                          <StockBadge stock={stock} />
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => openForm(product.id)}
                            disabled={out}
                            aria-label={
                              out
                                ? `${product.name} is out of stock`
                                : `Issue stock for ${product.name}`
                            }
                            title={
                              out ? 'Out of stock — cannot issue' : undefined
                            }
                            style={{
                              ...buttonBase,
                              background: out ? THEME.bgApp : THEME.dangerLight,
                              color: out ? THEME.textMuted : THEME.danger,
                              border: `1px solid ${
                                out ? THEME.border : THEME.dangerBdr
                              }`,
                              padding: '7px 12px',
                              fontSize: 12,
                              cursor: out ? 'not-allowed' : 'pointer',
                            }}
                          >
                            <MdArrowUpward size={15} /> Issue Stock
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
            aria-live="polite"
          >
            Showing {filteredProducts.length} of {products.length} products
          </div>
        </div>
      </div>

      {showForm && (
        <IssueStockModal
          key={formKey}
          products={products}
          initialProductId={formInitialProduct}
          onClose={closeForm}
          onSuccess={handleSuccess}
        />
      )}
    </div>
  );
}