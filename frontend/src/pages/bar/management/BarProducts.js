import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import axios from 'axios';
import {
  MdAdd,
  MdSearch,
  MdEdit,
  MdDelete,
  MdClose,
  MdInventory2,
  MdImage,
  MdRefresh,
  MdAttachMoney,
  MdPhotoCamera,
  MdTrendingUp,
  MdWarning,
  MdArrowForward,
  MdChevronLeft,
  MdChevronRight,
  MdCategory,
} from 'react-icons/md';

import toast from '../../../utils/toast';
import useConfirm from '../../../hooks/useConfirm';

/* -------------------------------------------------------------------------- */
/*                             Theme (Dashboard)                              */
/* -------------------------------------------------------------------------- */

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  successBorder:'#A7F3D0',
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  blue:         '#3B82F6',
  blueLight:    '#EFF6FF',
  purple:       '#8B5CF6',
  purpleLight:  '#F5F3FF',
};

/* -------------------------------------------------------------------------- */
/*                                 Constants                                  */
/* -------------------------------------------------------------------------- */

const API = process.env.REACT_APP_API_URL || '/api';

const UNITS = [
  'bottle', 'crate', 'can', 'carton', 'pack',
  'piece', 'litre', 'ml', 'kg', 'other',
];

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const PAGE_SIZE = 10;

const EMPTY_FORM = {
  name: '',
  description: '',
  category_id: '',
  buying_price: '',
  selling_price: '',
  opening_stock: '0',
  base_unit: 'bottle',
  status: 'Active',
};

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const money = (value) => {
  const n = Number(value);
  return `K${(Number.isFinite(n) ? n : 0).toLocaleString('en-ZM', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const qty = (value) => {
  const n = Number(value);
  return (Number.isFinite(n) ? n : 0).toLocaleString('en-ZM');
};

const profitMargin = (buying, selling) => {
  const b = Number(buying);
  const s = Number(selling);
  if (!Number.isFinite(b) || !Number.isFinite(s) || s <= 0) return null;
  return ((s - b) / s) * 100;
};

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

const inputStyle = {
  width: '100%',
  height: 40,
  padding: '0 12px',
  border: `1px solid ${THEME.border}`,
  borderRadius: 9,
  outline: 'none',
  fontSize: 13.5,
  boxSizing: 'border-box',
  background: '#fff',
  color: THEME.textMain,
  fontFamily: 'inherit',
  fontWeight: 500,
};

const labelStyle = {
  display: 'block',
  fontSize: 12.5,
  fontWeight: 600,
  color: '#334155',
  marginBottom: 6,
};

const controlStyle = {
  height: 34,
  padding: '0 10px',
  border: `1px solid ${THEME.border}`,
  borderRadius: 8,
  background: '#fff',
  color: THEME.textMain,
  fontSize: 13,
  fontWeight: 500,
  fontFamily: 'inherit',
  outline: 'none',
  cursor: 'pointer',
};

const buttonBase = {
  border: 'none',
  borderRadius: 9,
  padding: '10px 15px',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  fontFamily: 'inherit',
  transition: 'all 0.15s ease',
};

/* -------------------------------------------------------------------------- */
/*                            Small components                                */
/* -------------------------------------------------------------------------- */

function StatCard({ icon, label, value, color, bg, sub, onClick, active }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      style={{
        background: bg || '#fff',
        borderRadius: 14,
        padding: '18px 20px',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        boxShadow:
          (hov && onClick) || active
            ? '0 10px 25px -5px rgba(0,0,0,0.08)'
            : '0 1px 3px rgba(0,0,0,0.04)',
        cursor: onClick ? 'pointer' : 'default',
        flex: '1 1 0',
        minWidth: 170,
        transform: hov && onClick ? 'translateY(-2px)' : 'none',
        transition: 'all 0.2s ease',
        border: active ? `2px solid ${color}` : `1px solid ${THEME.border}`,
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
          width: 4,
          background: color,
          borderRadius: '14px 0 0 14px',
        }}
      />
      <div
        style={{
          width: 46,
          height: 46,
          borderRadius: 12,
          background: `${color}18`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 22,
          color,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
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
            marginTop: 3,
            fontWeight: 500,
          }}
        >
          {label}
        </div>
        {sub && (
          <div style={{ fontSize: 11, color, marginTop: 3, fontWeight: 600 }}>
            {sub}
          </div>
        )}
      </div>
      {onClick && (
        <MdArrowForward
          style={{
            color: THEME.textLight,
            fontSize: 18,
            flexShrink: 0,
            opacity: hov || active ? 1 : 0,
            transition: 'opacity 0.15s',
          }}
        />
      )}
    </div>
  );
}

function StatusBadge({ status }) {
  const inactive = status === 'Inactive';
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '4px 9px',
        borderRadius: 20,
        fontSize: 11,
        fontWeight: 700,
        color: inactive ? '#B91C1C' : '#047857',
        background: inactive ? THEME.dangerLight : THEME.successLight,
        border: `1px solid ${inactive ? '#FECACA' : THEME.successBorder}`,
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: inactive ? THEME.danger : THEME.success,
        }}
      />
      {status || 'Active'}
    </span>
  );
}

function Thumbnail({ src, alt }) {
  return src ? (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      style={{
        width: 44,
        height: 44,
        objectFit: 'cover',
        borderRadius: 10,
        border: `1px solid ${THEME.border}`,
      }}
    />
  ) : (
    <div
      style={{
        width: 44,
        height: 44,
        borderRadius: 10,
        background: THEME.bgApp,
        display: 'grid',
        placeItems: 'center',
        color: THEME.textLight,
      }}
    >
      <MdImage size={22} />
    </div>
  );
}

function SortPill({ label, active, dir, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        border: `1px solid ${active ? THEME.primary : THEME.border}`,
        background: active ? THEME.primaryLight : hov ? THEME.bgApp : '#fff',
        color: active ? THEME.primary : THEME.textMuted,
        borderRadius: 20,
        padding: '5px 11px',
        fontSize: 11.5,
        fontWeight: 700,
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        whiteSpace: 'nowrap',
        transition: 'all 0.15s',
        fontFamily: 'inherit',
      }}
    >
      {label}
      {active && <span style={{ fontSize: 9 }}>{dir === 'asc' ? '▲' : '▼'}</span>}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

export default function BarProducts() {
  const { confirm, ConfirmDialog } = useConfirm();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [stockFilter, setStockFilter] = useState('all'); // 'all' | 'low' | 'active'
  const [sortBy, setSortBy] = useState('name');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const nameInputRef = useRef(null);
  const abortRef = useRef(null);

  /* ------------------------------ Data load ------------------------------ */

  const loadData = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    try {
      const [pRes, cRes] = await Promise.all([
        axios.get(`${API}/bar-management/products`, {
          signal: controller.signal,
        }),
        axios.get(`${API}/bar-management/categories`, {
          signal: controller.signal,
        }),
      ]);
      setProducts(Array.isArray(pRes.data) ? pRes.data : []);
      setCategories(Array.isArray(cRes.data) ? cRes.data : []);
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      toast.error(err.response?.data?.error || 'Failed to load bar products');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    return () => abortRef.current?.abort();
  }, [loadData]);

  /* --------------------------- Derived state ----------------------------- */

  const activeCategories = useMemo(
    () => categories.filter((c) => c.status !== 'Inactive'),
    [categories]
  );

  const summary = useMemo(() => {
    const active = products.filter((p) => p.status !== 'Inactive');
    return {
      total: products.length,
      active: active.length,
      totalStock: active.reduce((s, p) => s + Number(p.stock_quantity || 0), 0),
      categories: activeCategories.length,
    };
  }, [products, activeCategories]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesSearch =
        !term ||
        (p.name || '').toLowerCase().includes(term) ||
        (p.description || '').toLowerCase().includes(term) ||
        (p.category_name || '').toLowerCase().includes(term);
      const matchesCategory =
        !categoryFilter || String(p.category_id || '') === String(categoryFilter);
      const matchesStatus = showInactive || p.status !== 'Inactive';
      const q = Number(p.stock_quantity || 0);
      const reorder = Number(p.reorder_level || 0);
      const matchesStock =
        stockFilter === 'all' ||
        (stockFilter === 'low' && reorder > 0 && q <= reorder) ||
        (stockFilter === 'active' && p.status !== 'Inactive');
      return matchesSearch && matchesCategory && matchesStatus && matchesStock;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      switch (sortBy) {
        case 'selling_price':
        case 'buying_price':
        case 'stock_quantity': {
          const av = Number(a[sortBy] || 0);
          const bv = Number(b[sortBy] || 0);
          return (av - bv) * dir;
        }
        case 'category_name':
          return (a.category_name || '').localeCompare(b.category_name || '') * dir;
        case 'name':
        default:
          return (a.name || '').localeCompare(b.name || '') * dir;
      }
    });
    return list;
  }, [products, search, categoryFilter, showInactive, stockFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  useEffect(() => setPage(1), [search, categoryFilter, showInactive, stockFilter]);

  const lowStockCount = useMemo(
    () =>
      products.filter(
        (p) =>
          p.status !== 'Inactive' &&
          Number(p.reorder_level || 0) > 0 &&
          Number(p.stock_quantity || 0) <= Number(p.reorder_level || 0)
      ).length,
    [products]
  );

  /* ------------------------------ Form logic ----------------------------- */

  const revokePreview = useCallback(() => {
    setImagePreview((prev) => {
      if (prev?.startsWith('blob:')) URL.revokeObjectURL(prev);
      return '';
    });
  }, []);

  const openAdd = useCallback(() => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setImageFile(null);
    revokePreview();
    setShowForm(true);
    requestAnimationFrame(() => nameInputRef.current?.focus());
  }, [revokePreview]);

  const openEdit = useCallback(
    (product) => {
      setEditing(product);
      setForm({
        name: product.name || '',
        description: product.description || '',
        category_id: product.category_id ? String(product.category_id) : '',
        buying_price: String(product.buying_price ?? ''),
        selling_price: String(product.selling_price ?? ''),
        opening_stock: String(product.stock_quantity ?? 0),
        base_unit: product.base_unit || 'bottle',
        status: product.status || 'Active',
      });
      setImageFile(null);
      revokePreview();
      setImagePreview(product.image || '');
      setShowForm(true);
      requestAnimationFrame(() => nameInputRef.current?.focus());
    },
    [revokePreview]
  );

  const closeForm = useCallback(() => {
    if (saving) return;
    setShowForm(false);
    setEditing(null);
    setForm(EMPTY_FORM);
    setImageFile(null);
    revokePreview();
  }, [saving, revokePreview]);

  useEffect(() => {
    if (!showForm) return undefined;
    const onKey = (e) => e.key === 'Escape' && closeForm();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showForm, closeForm]);

  useEffect(() => {
    if (!showForm) return undefined;
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = original;
    };
  }, [showForm]);

  const updateForm = useCallback((field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  }, []);

  const selectImage = useCallback(
    (event) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        toast.error('Choose a JPG, PNG or WebP image');
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        toast.error('Image must not exceed 5 MB');
        return;
      }
      revokePreview();
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    },
    [revokePreview]
  );

  const clearImage = useCallback(() => {
    setImageFile(null);
    revokePreview();
  }, [revokePreview]);

  const submit = useCallback(
    async (event) => {
      event.preventDefault();
      if (!form.name.trim()) return toast.error('Enter a product name');
      if (!form.category_id) return toast.error('Select a product category');

      const buyingPrice = Number(form.buying_price);
      const sellingPrice = Number(form.selling_price);
      const openingStock = Number(form.opening_stock);

      if (
        !Number.isFinite(buyingPrice) ||
        buyingPrice < 0 ||
        !Number.isFinite(sellingPrice) ||
        sellingPrice < 0
      ) {
        return toast.error('Enter valid buying and selling prices');
      }
      if (!editing && (!Number.isFinite(openingStock) || openingStock < 0)) {
        return toast.error('Enter a valid opening stock quantity');
      }

      const payload = new FormData();
      payload.append('name', form.name.trim());
      payload.append('description', form.description.trim());
      payload.append('category_id', form.category_id);
      payload.append('buying_price', String(buyingPrice));
      payload.append('selling_price', String(sellingPrice));
      payload.append('base_unit', form.base_unit);
      payload.append('status', form.status);
      if (!editing) payload.append('opening_stock', String(openingStock));
      if (imageFile) payload.append('image', imageFile);

      setSaving(true);
      try {
        if (editing) {
          await axios.put(`${API}/bar-management/products/${editing.id}`, payload);
          toast.success('Bar product updated');
        } else {
          await axios.post(`${API}/bar-management/products`, payload);
          toast.success('Bar product created');
        }
        closeForm();
        await loadData();
      } catch (err) {
        toast.error(err.response?.data?.error || 'Failed to save bar product');
      } finally {
        setSaving(false);
      }
    },
    [form, editing, imageFile, closeForm, loadData]
  );

  const deleteProduct = useCallback(
    async (product) => {
      const accepted = await confirm(
        `Are you sure you want to delete "${product.name}"? The product will be hidden from the active product list.`,
        {
          title: 'Delete Bar Product',
          confirmText: 'Delete',
          cancelText: 'Cancel',
          danger: true,
        }
      );
      if (!accepted) return;

      setDeletingId(product.id);
      try {
        await axios.delete(`${API}/bar-management/products/${product.id}`);
        toast.success('Bar product deleted');
        await loadData();
      } catch (err) {
        toast.error(err.response?.data?.error || 'Failed to delete product');
      } finally {
        setDeletingId(null);
      }
    },
    [confirm, loadData]
  );

  const toggleSort = useCallback(
    (field) => {
      if (sortBy === field) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortBy(field);
        setSortDir('asc');
      }
    },
    [sortBy]
  );

  const margin = profitMargin(form.buying_price, form.selling_price);

  /* -------------------------------- Render ------------------------------- */

  return (
    <div
      style={{
        padding: '28px 32px',
        background: THEME.bgApp,
        minHeight: '100vh',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      {/* Header */}
      <div
        style={{
          marginBottom: 24,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
          gap: 16,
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
            Bar Products
          </h2>
          <p
            style={{
              margin: '6px 0 0',
              color: THEME.textMuted,
              fontSize: 14,
              fontWeight: 500,
            }}
          >
            Manage drinks, product prices and bar inventory
          </p>
        </div>

        <div style={{ display: 'flex', gap: 9 }}>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            style={{
              ...buttonBase,
              background: '#fff',
              color: THEME.textMain,
              border: `1px solid ${THEME.border}`,
              opacity: loading ? 0.6 : 1,
            }}
            onMouseEnter={(e) => {
              if (!loading) e.currentTarget.style.borderColor = THEME.textLight;
            }}
            onMouseLeave={(e) => (e.currentTarget.style.borderColor = THEME.border)}
          >
            <MdRefresh size={18} /> {loading ? 'Loading…' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={openAdd}
            style={{
              ...buttonBase,
              background: THEME.primary,
              color: '#fff',
              boxShadow: '0 4px 12px rgba(15, 118, 110, 0.22)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-1px)';
              e.currentTarget.style.boxShadow =
                '0 6px 16px rgba(15, 118, 110, 0.3)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'none';
              e.currentTarget.style.boxShadow =
                '0 4px 12px rgba(15, 118, 110, 0.22)';
            }}
          >
            <MdAdd size={19} /> Add Product
          </button>
        </div>
      </div>

      {/* Stat cards */}
      <div
        style={{
          display: 'flex',
          gap: 14,
          flexWrap: 'wrap',
          marginBottom: 24,
        }}
      >
        <StatCard
          icon={<MdInventory2 />}
          label="Total Products"
          value={summary.total}
          color={THEME.primary}
          bg={THEME.primaryLight}
          sub="All registered products"
        />
        <StatCard
          icon={<MdCategory />}
          label="Active Products"
          value={summary.active}
          color={THEME.success}
          bg={THEME.successLight}
          sub="Available for bar operations"
          active={stockFilter === 'active'}
          onClick={() =>
            setStockFilter((v) => (v === 'active' ? 'all' : 'active'))
          }
        />
        <StatCard
          icon={<MdTrendingUp />}
          label="Total Stock"
          value={summary.totalStock.toLocaleString('en-ZM')}
          color={THEME.blue}
          bg={THEME.blueLight}
          sub="Combined base-unit quantity"
        />
        <StatCard
          icon={<MdWarning />}
          label="Low Stock"
          value={lowStockCount}
          color={THEME.danger}
          bg={THEME.dangerLight}
          sub={lowStockCount > 0 ? 'Tap to filter' : 'Healthy levels'}
          active={stockFilter === 'low'}
          onClick={() => setStockFilter((v) => (v === 'low' ? 'all' : 'low'))}
        />
      </div>

      {/* Filter toolbar */}
      <div
        style={{
          ...cardStyle,
          padding: '14px 16px',
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          alignItems: 'center',
          marginBottom: 18,
          background: '#fff',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 260px' }}>
          <MdSearch
            size={18}
            color={THEME.textMuted}
            style={{ position: 'absolute', left: 12, top: 11 }}
            aria-hidden="true"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products, descriptions or categories…"
            aria-label="Search products"
            style={{
              ...inputStyle,
              height: 38,
              paddingLeft: 38,
              background: THEME.bgApp,
              border: '1px solid transparent',
            }}
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          style={{ ...controlStyle, height: 38, minWidth: 170 }}
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13,
            color: THEME.textMuted,
            fontWeight: 500,
            cursor: 'pointer',
            padding: '0 6px',
          }}
        >
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
            style={{ accentColor: THEME.primary }}
          />
          Show inactive
        </label>

        {(search || categoryFilter || showInactive || stockFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('');
              setShowInactive(false);
              setStockFilter('all');
            }}
            style={{
              ...buttonBase,
              background: THEME.bgApp,
              color: THEME.textMuted,
              padding: '7px 12px',
              fontSize: 12,
            }}
          >
            <MdClose size={14} /> Clear
          </button>
        )}
      </div>

      {/* Table card */}
      <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            padding: '18px 22px',
            borderBottom: `1px solid ${THEME.border}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <h3 style={{ ...sectionTitle, margin: 0 }}>
            <span style={sectionBar} />
            Product Inventory
          </h3>
          <div style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 500 }}>
            {filtered.length} product{filtered.length === 1 ? '' : 's'}
          </div>
        </div>

        {loading ? (
          <div
            style={{
              padding: 60,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              color: THEME.textMuted,
            }}
            aria-live="polite"
          >
            <div
              style={{
                width: 20,
                height: 20,
                border: `3px solid ${THEME.border}`,
                borderTopColor: THEME.primary,
                borderRadius: '50%',
                animation: 'spin 0.7s linear infinite',
              }}
            />
            <span style={{ fontWeight: 500, fontSize: 14 }}>
              Loading bar products…
            </span>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 60, textAlign: 'center' }} aria-live="polite">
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
              No products found
            </div>
            <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 5 }}>
              Add your first bar product or change your search filters.
            </div>
            <button
              type="button"
              onClick={openAdd}
              style={{
                ...buttonBase,
                background: THEME.primary,
                color: '#fff',
                marginTop: 16,
                boxShadow: '0 4px 12px rgba(15, 118, 110, 0.22)',
              }}
            >
              <MdAdd size={18} /> Add Product
            </button>
          </div>
        ) : (
          <>
            {/* Sort pills */}
            <div
              style={{
                display: 'flex',
                gap: 8,
                padding: '12px 22px',
                flexWrap: 'wrap',
                alignItems: 'center',
                borderBottom: `1px solid ${THEME.border}`,
                background: THEME.bgApp,
              }}
            >
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: THEME.textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  marginRight: 4,
                }}
              >
                Sort
              </span>
              <SortPill
                label="Name"
                active={sortBy === 'name'}
                dir={sortDir}
                onClick={() => toggleSort('name')}
              />
              <SortPill
                label="Category"
                active={sortBy === 'category_name'}
                dir={sortDir}
                onClick={() => toggleSort('category_name')}
              />
              <SortPill
                label="Buying"
                active={sortBy === 'buying_price'}
                dir={sortDir}
                onClick={() => toggleSort('buying_price')}
              />
              <SortPill
                label="Selling"
                active={sortBy === 'selling_price'}
                dir={sortDir}
                onClick={() => toggleSort('selling_price')}
              />
              <SortPill
                label="Stock"
                active={sortBy === 'stock_quantity'}
                dir={sortDir}
                onClick={() => toggleSort('stock_quantity')}
              />
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  minWidth: 850,
                }}
              >
                <thead>
                  <tr>
                    {[
                      'Product',
                      'Category',
                      'Buying',
                      'Selling',
                      'Stock',
                      'Status',
                      'Actions',
                    ].map((h) => (
                      <th
                        key={h}
                        style={{
                          textAlign: 'left',
                          padding: '12px 22px',
                          fontSize: 11,
                          color: THEME.textMuted,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          borderBottom: `1px solid ${THEME.border}`,
                          fontWeight: 700,
                          background: '#fff',
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paged.map((product) => {
                    const isDeleting = deletingId === product.id;
                    const q = Number(product.stock_quantity || 0);
                    const reorder = Number(product.reorder_level || 0);
                    const low = reorder > 0 && q <= reorder;
                    return (
                      <tr
                        key={product.id}
                        style={{ transition: 'background 0.15s' }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background = THEME.bgApp)
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background = 'transparent')
                        }
                      >
                        <td
                          style={{
                            padding: '14px 22px',
                            borderBottom: `1px solid ${THEME.border}`,
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 12,
                            }}
                          >
                            <Thumbnail src={product.image} alt={product.name} />
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  fontWeight: 700,
                                  fontSize: 13.5,
                                  color: THEME.textMain,
                                }}
                              >
                                {product.name}
                              </div>
                              <div
                                style={{
                                  color: THEME.textMuted,
                                  fontSize: 11.5,
                                  marginTop: 3,
                                  maxWidth: 240,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {product.description || 'No description'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td
                          style={{
                            padding: '14px 22px',
                            fontSize: 13,
                            color: THEME.textMain,
                            borderBottom: `1px solid ${THEME.border}`,
                          }}
                        >
                          {product.category_name || 'Uncategorised'}
                        </td>
                        <td
                          style={{
                            padding: '14px 22px',
                            fontSize: 13,
                            color: THEME.textMuted,
                            borderBottom: `1px solid ${THEME.border}`,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {money(product.buying_price)}
                        </td>
                        <td
                          style={{
                            padding: '14px 22px',
                            fontSize: 13,
                            fontWeight: 700,
                            color: THEME.textMain,
                            borderBottom: `1px solid ${THEME.border}`,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {money(product.selling_price)}
                        </td>
                        <td
                          style={{
                            padding: '14px 22px',
                            borderBottom: `1px solid ${THEME.border}`,
                          }}
                        >
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: 13,
                              color: low ? THEME.danger : THEME.textMain,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {qty(product.stock_quantity)}
                            {low && (
                              <MdWarning
                                size={13}
                                style={{
                                  marginLeft: 5,
                                  verticalAlign: 'middle',
                                  color: THEME.danger,
                                }}
                              />
                            )}
                          </div>
                          <div
                            style={{ color: THEME.textMuted, fontSize: 11 }}
                          >
                            {product.base_unit || 'unit'}
                          </div>
                        </td>
                        <td
                          style={{
                            padding: '14px 22px',
                            borderBottom: `1px solid ${THEME.border}`,
                          }}
                        >
                          <StatusBadge status={product.status} />
                        </td>
                        <td
                          style={{
                            padding: '14px 22px',
                            borderBottom: `1px solid ${THEME.border}`,
                          }}
                        >
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              title="Edit product"
                              aria-label={`Edit ${product.name}`}
                              onClick={() => openEdit(product)}
                              style={{
                                ...buttonBase,
                                padding: 8,
                                background: THEME.blueLight,
                                color: THEME.blue,
                              }}
                              onMouseEnter={(e) =>
                                (e.currentTarget.style.background = '#DBEAFE')
                              }
                              onMouseLeave={(e) =>
                                (e.currentTarget.style.background = THEME.blueLight)
                              }
                            >
                              <MdEdit size={16} />
                            </button>
                            <button
                              type="button"
                              title="Delete product"
                              aria-label={`Delete ${product.name}`}
                              onClick={() => deleteProduct(product)}
                              disabled={isDeleting}
                              style={{
                                ...buttonBase,
                                padding: 8,
                                background: THEME.dangerLight,
                                color: THEME.danger,
                                opacity: isDeleting ? 0.5 : 1,
                              }}
                              onMouseEnter={(e) => {
                                if (!isDeleting)
                                  e.currentTarget.style.background = '#FEE2E2';
                              }}
                              onMouseLeave={(e) =>
                                (e.currentTarget.style.background = THEME.dangerLight)
                              }
                            >
                              <MdDelete size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '14px 22px',
                  borderTop: `1px solid ${THEME.border}`,
                  background: '#fff',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ fontSize: 12.5, color: THEME.textMuted, fontWeight: 500 }}>
                  Showing{' '}
                  <strong style={{ color: THEME.textMain }}>
                    {(safePage - 1) * PAGE_SIZE + 1}
                  </strong>{' '}
                  –{' '}
                  <strong style={{ color: THEME.textMain }}>
                    {Math.min(safePage * PAGE_SIZE, filtered.length)}
                  </strong>{' '}
                  of <strong style={{ color: THEME.textMain }}>{filtered.length}</strong>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                    style={{
                      ...buttonBase,
                      background: '#fff',
                      color: THEME.textMain,
                      border: `1px solid ${THEME.border}`,
                      padding: '6px 12px',
                      opacity: safePage === 1 ? 0.5 : 1,
                    }}
                  >
                    <MdChevronLeft size={16} /> Prev
                  </button>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '0 10px',
                      fontSize: 13,
                      fontWeight: 600,
                      color: THEME.textMain,
                    }}
                  >
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                    style={{
                      ...buttonBase,
                      background: '#fff',
                      color: THEME.textMain,
                      border: `1px solid ${THEME.border}`,
                      padding: '6px 12px',
                      opacity: safePage === totalPages ? 0.5 : 1,
                    }}
                  >
                    Next <MdChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal */}
      {showForm && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) closeForm();
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(15,23,42,.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            backdropFilter: 'blur(2px)',
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-modal-title"
            style={{
              width: '100%',
              maxWidth: 680,
              maxHeight: '92vh',
              overflowY: 'auto',
              background: '#fff',
              borderRadius: 16,
              boxShadow: '0 20px 60px rgba(0,0,0,.2)',
            }}
          >
            <div
              style={{
                padding: '20px 24px',
                borderBottom: `1px solid ${THEME.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                position: 'sticky',
                top: 0,
                background: '#fff',
                zIndex: 1,
                borderTopLeftRadius: 16,
                borderTopRightRadius: 16,
              }}
            >
              <div>
                <h3
                  id="product-modal-title"
                  style={{
                    margin: 0,
                    fontSize: 17,
                    fontWeight: 800,
                    color: THEME.textMain,
                  }}
                >
                  {editing ? 'Edit Bar Product' : 'Add Bar Product'}
                </h3>
                <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 4 }}>
                  Enter product details and inventory information
                </div>
              </div>
              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                aria-label="Close"
                style={{
                  border: 'none',
                  background: THEME.bgApp,
                  borderRadius: 8,
                  width: 34,
                  height: 34,
                  cursor: 'pointer',
                  display: 'grid',
                  placeItems: 'center',
                  color: THEME.textMuted,
                }}
              >
                <MdClose size={20} />
              </button>
            </div>

            <form onSubmit={submit} style={{ padding: 24 }}>
              {/* Image */}
              <div style={{ marginBottom: 22 }}>
                <label style={labelStyle}>Product Image</label>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 16,
                    flexWrap: 'wrap',
                  }}
                >
                  <div
                    style={{
                      position: 'relative',
                      width: 96,
                      height: 96,
                      border: `1px dashed ${THEME.border}`,
                      borderRadius: 12,
                      overflow: 'hidden',
                      background: THEME.bgApp,
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    {imagePreview ? (
                      <>
                        <img
                          src={imagePreview}
                          alt="Product preview"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        <button
                          type="button"
                          onClick={clearImage}
                          aria-label="Remove image"
                          style={{
                            position: 'absolute',
                            top: 4,
                            right: 4,
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            border: 'none',
                            background: 'rgba(15,23,42,.65)',
                            color: '#fff',
                            cursor: 'pointer',
                            display: 'grid',
                            placeItems: 'center',
                            padding: 0,
                          }}
                        >
                          <MdClose size={14} />
                        </button>
                      </>
                    ) : (
                      <MdPhotoCamera size={28} color={THEME.textLight} />
                    )}
                  </div>

                  <div>
                    <label
                      style={{
                        ...buttonBase,
                        background: THEME.bgApp,
                        color: THEME.textMain,
                        cursor: 'pointer',
                      }}
                    >
                      <MdImage size={18} /> Choose Image
                      <input
                        type="file"
                        accept={ALLOWED_IMAGE_TYPES.join(',')}
                        onChange={selectImage}
                        style={{ display: 'none' }}
                      />
                    </label>
                    <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 7 }}>
                      JPG, PNG or WebP. Maximum 5 MB.
                    </div>
                    {imageFile && (
                      <div style={{ fontSize: 11.5, color: THEME.success, marginTop: 4, fontWeight: 600 }}>
                        {imageFile.name}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Name + Category */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 15,
                }}
              >
                <div>
                  <label style={labelStyle} htmlFor="prod-name">
                    Product Name *
                  </label>
                  <input
                    id="prod-name"
                    ref={nameInputRef}
                    value={form.name}
                    onChange={(e) => updateForm('name', e.target.value)}
                    placeholder="e.g. Mosi Lager"
                    style={inputStyle}
                    required
                  />
                </div>
                <div>
                  <label style={labelStyle} htmlFor="prod-category">
                    Category *
                  </label>
                  <select
                    id="prod-category"
                    value={form.category_id}
                    onChange={(e) => updateForm('category_id', e.target.value)}
                    style={inputStyle}
                    required
                  >
                    <option value="">Select category</option>
                    {activeCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ marginTop: 15 }}>
                <label style={labelStyle} htmlFor="prod-desc">
                  Description
                </label>
                <textarea
                  id="prod-desc"
                  value={form.description}
                  onChange={(e) => updateForm('description', e.target.value)}
                  placeholder="Optional product description…"
                  rows={3}
                  style={{
                    ...inputStyle,
                    height: 'auto',
                    padding: 12,
                    resize: 'vertical',
                    lineHeight: 1.5,
                  }}
                />
              </div>

              {/* Pricing */}
              <div
                style={{
                  marginTop: 20,
                  paddingTop: 18,
                  borderTop: `1px solid ${THEME.border}`,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    fontWeight: 700,
                    fontSize: 13,
                    color: THEME.textMain,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: 13,
                  }}
                >
                  <MdAttachMoney color={THEME.primary} size={18} />
                  Pricing
                  <span
                    style={{
                      color: THEME.textMuted,
                      fontSize: 11,
                      fontWeight: 500,
                      textTransform: 'none',
                      letterSpacing: 0,
                    }}
                  >
                    (ZMW per base unit)
                  </span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: 15,
                  }}
                >
                  <div>
                    <label style={labelStyle} htmlFor="prod-buying">
                      Buying Price (K) *
                    </label>
                    <input
                      id="prod-buying"
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.buying_price}
                      onChange={(e) => updateForm('buying_price', e.target.value)}
                      placeholder="0.00"
                      style={inputStyle}
                      required
                    />
                  </div>
                  <div>
                    <label style={labelStyle} htmlFor="prod-selling">
                      Selling Price (K) *
                    </label>
                    <input
                      id="prod-selling"
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.selling_price}
                      onChange={(e) => updateForm('selling_price', e.target.value)}
                      placeholder="0.00"
                      style={inputStyle}
                      required
                    />
                  </div>
                </div>

                {margin !== null && (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      marginTop: 12,
                      padding: '6px 10px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 600,
                      background: margin >= 0 ? THEME.successLight : THEME.warningLight,
                      color: margin >= 0 ? '#047857' : '#92400E',
                      border: `1px solid ${margin >= 0 ? THEME.successBorder : THEME.warning}55`,
                    }}
                  >
                    {margin >= 0 ? <MdTrendingUp size={15} /> : <MdWarning size={15} />}
                    Profit margin: {margin.toFixed(1)}%
                    {margin < 0 && ' — selling below cost'}
                  </div>
                )}
              </div>

              {/* Inventory */}
              <div
                style={{
                  marginTop: 20,
                  paddingTop: 18,
                  borderTop: `1px solid ${THEME.border}`,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    fontWeight: 700,
                    fontSize: 13,
                    color: THEME.textMain,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: 13,
                  }}
                >
                  <MdInventory2 color={THEME.primary} size={18} />
                  Inventory
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: 15,
                  }}
                >
                  <div>
                    <label style={labelStyle} htmlFor="prod-stock">
                      {editing ? 'Current Stock' : 'Opening Stock'}
                    </label>
                    <input
                      id="prod-stock"
                      type="number"
                      min="0"
                      step="0.001"
                      value={form.opening_stock}
                      onChange={(e) => updateForm('opening_stock', e.target.value)}
                      style={{
                        ...inputStyle,
                        background: editing ? THEME.bgApp : '#fff',
                      }}
                      disabled={Boolean(editing)}
                    />
                    {editing && (
                      <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 5 }}>
                        Use Stock Adjustments to change existing stock.
                      </div>
                    )}
                  </div>
                  <div>
                    <label style={labelStyle} htmlFor="prod-unit">
                      Base Unit *
                    </label>
                    <select
                      id="prod-unit"
                      value={form.base_unit}
                      onChange={(e) => updateForm('base_unit', e.target.value)}
                      style={inputStyle}
                    >
                      {UNITS.map((unit) => (
                        <option key={unit} value={unit}>
                          {unit.charAt(0).toUpperCase() + unit.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={labelStyle} htmlFor="prod-status">
                      Status
                    </label>
                    <select
                      id="prod-status"
                      value={form.status}
                      onChange={(e) => updateForm('status', e.target.value)}
                      style={inputStyle}
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                {!editing && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: '10px 12px',
                      borderRadius: 9,
                      background: THEME.primaryLight,
                      color: '#115E59',
                      fontSize: 12,
                      border: `1px solid ${THEME.successBorder}`,
                    }}
                  >
                    Opening stock will be recorded as an initial stock movement.
                    Stock is tracked in the selected base unit.
                  </div>
                )}
              </div>

              {/* Actions */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 9,
                  marginTop: 24,
                  paddingTop: 18,
                  borderTop: `1px solid ${THEME.border}`,
                }}
              >
                <button
                  type="button"
                  onClick={closeForm}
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
                  disabled={saving}
                  style={{
                    ...buttonBase,
                    background: THEME.primary,
                    color: '#fff',
                    minWidth: 140,
                    opacity: saving ? 0.7 : 1,
                    boxShadow: '0 4px 12px rgba(15, 118, 110, 0.22)',
                  }}
                >
                  {saving
                    ? 'Saving…'
                    : editing
                    ? 'Update Product'
                    : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {ConfirmDialog}
    </div>
  );
}