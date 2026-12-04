import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  MdAdd,
  MdEdit,
  MdDelete,
  MdClose,
  MdSearch,
  MdArrowUpward,
  MdArrowDownward,
  MdFileDownload,
  MdDeleteSweep,
  MdPrint,
} from 'react-icons/md';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';
import CsvImportControls from '../../components/CsvImportControls';
import { toCSV, downloadCSV } from '../../utils/csv';
import { openPrint, a4, header, footer } from '../../utils/print';

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const API = process.env.REACT_APP_API_URL || '/api';

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  danger:       '#EF4444',
};

const EMPTY = {
  name: '',
  category_id: '',
  unit: 'kg',
  reorder_level: '',
  opening_cost_price: '',
  opening_balance_store: '',
  opening_balance_kitchen: '',
  opening_balance_bar: '',
  status: 'Active',
};
const UNITS = ['kg', 'g', 'L', 'ml', 'pcs', 'bottle', 'box', 'bag', 'bunch'];

const inputStyle = {
  width: '100%',
  padding: '11px 14px',
  border: `1.5px solid ${THEME.border}`,
  borderRadius: 10,
  fontSize: 14,
  outline: 'none',
  boxSizing: 'border-box',
};
const labelStyle = {
  fontSize: 12,
  fontWeight: 600,
  color: '#374151',
  display: 'block',
  marginBottom: 4,
};

const FILTER_DEFAULTS = { category: '', status: '', stockLevel: '', source: '' };
const SORT_DEFAULT = { key: 'name', dir: 'asc' };
const EXPORT_HEADERS = [
  'name',
  'category',
  'unit',
  'reorder_level',
  'opening_cost_price',
  'opening_balance_store',
  'opening_balance_kitchen',
  'opening_balance_bar',
  'status',
];

export default function Ingredients() {
  const [rows, setRows] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(FILTER_DEFAULTS);
  const [sort, setSort] = useState(SORT_DEFAULT);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();

  const load = () =>
    axios
      .get(`${API}/ingredients`)
      .then((r) => setRows(r.data || []))
      .catch(() => {});
  const loadCats = () =>
    axios
      .get(`${API}/ingredient-categories`)
      .then((r) => setCategories(r.data || []))
      .catch(() => {});

  useEffect(() => {
    load();
    loadCats();
  }, []);

  const openAdd = () => {
    setForm(EMPTY);
    setEditing(null);
    setShowModal(true);
  };
  const openEdit = (row) => {
    setForm({
      name: row.name,
      category_id: row.category_id || '',
      unit: row.unit,
      reorder_level: row.reorder_level ?? '',
      opening_cost_price: row.avg_cost ?? '',
      opening_balance_store: row.opening_balance_store ?? '',
      opening_balance_kitchen: row.opening_balance_kitchen ?? '',
      opening_balance_bar: row.opening_balance_bar ?? '',
      status: row.status,
    });
    setEditing(row.id);
    setShowModal(true);
  };

  const f = (k) => ({
    value: form[k],
    onChange: (e) => setForm((p) => ({ ...p, [k]: e.target.value })),
  });

  const save = async () => {
    if (!form.name.trim()) {
      toast.warning('Name is required');
      return;
    }
    setLoading(true);
    try {
      const payload = { ...form, category_id: form.category_id || null };
      if (editing) await axios.put(`${API}/ingredients/${editing}`, payload);
      else await axios.post(`${API}/ingredients`, payload);
      setShowModal(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error saving');
    } finally {
      setLoading(false);
    }
  };

  const remove = async (id, name) => {
    if (!(await confirm(`Delete "${name}"?`, { confirmText: 'Delete', danger: true }))) return;
    try {
      await axios.delete(`${API}/ingredients/${id}`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error deleting');
    }
  };

  const matchesStock = (r) => {
    if (!filters.stockLevel) return true;
    const total = (r.store_stock || 0) + (r.kitchen_stock || 0) + (r.bar_stock || 0);
    if (filters.stockLevel === 'low')
      return r.reorder_level > 0 && (r.store_stock || 0) <= r.reorder_level && total > 0;
    if (filters.stockLevel === 'out') return total === 0;
    if (filters.stockLevel === 'in') return total > 0;
    return true;
  };

  const matchesSource = (r) => {
    if (!filters.source) return true;
    if (filters.source === 'imported') return !!r.imported_at;
    if (filters.source === 'manual') return !r.imported_at;
    return true;
  };

  const filtered = rows
    .filter((r) => r.name.toLowerCase().includes(search.toLowerCase()))
    .filter((r) => !filters.category || String(r.category_id) === String(filters.category))
    .filter((r) => !filters.status || r.status === filters.status)
    .filter(matchesStock)
    .filter(matchesSource);

  const sorted = [...filtered].sort((a, b) => {
    const dir = sort.dir === 'asc' ? 1 : -1;
    const va = a[sort.key];
    const vb = b[sort.key];
    if (sort.key === 'category') {
      const ca = (a.category_name || '').toLowerCase();
      const cb = (b.category_name || '').toLowerCase();
      return ca < cb ? -1 * dir : ca > cb ? 1 * dir : 0;
    }
    if (typeof va === 'number' || typeof vb === 'number') {
      return ((va || 0) - (vb || 0)) * dir;
    }
    const sa = String(va || '').toLowerCase();
    const sb = String(vb || '').toLowerCase();
    return sa < sb ? -1 * dir : sa > sb ? 1 * dir : 0;
  });

  const toggleSort = (key) => {
    setSort((p) => (p.key === key ? { key, dir: p.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
  };

  const filtersActive =
    search ||
    filters.category ||
    filters.status ||
    filters.stockLevel ||
    filters.source ||
    sort.key !== 'name' ||
    sort.dir !== 'asc';
  const resetFilters = () => {
    setSearch('');
    setFilters(FILTER_DEFAULTS);
    setSort(SORT_DEFAULT);
  };

  const exportCsv = () => {
    const exportRows = sorted.map((r) => ({
      name: r.name,
      category: r.category_name || '',
      unit: r.unit || '',
      reorder_level: r.reorder_level ?? '',
      opening_cost_price: r.avg_cost ?? '',
      opening_balance_store: r.opening_balance_store ?? '',
      opening_balance_kitchen: r.opening_balance_kitchen ?? '',
      opening_balance_bar: r.opening_balance_bar ?? '',
      status: r.status || '',
    }));
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadCSV(`ingredients_${dateStr}.csv`, toCSV(exportRows, EXPORT_HEADERS));
  };

  const buildFilterLabel = () => {
    const parts = [];
    if (search) parts.push(`Search "${search}"`);
    if (filters.category) {
      const cat = categories.find((c) => String(c.id) === String(filters.category));
      if (cat) parts.push(`Category: ${cat.name}`);
    }
    if (filters.status) parts.push(`Status: ${filters.status}`);
    if (filters.stockLevel)
      parts.push(`Stock: ${{ low: 'Low', out: 'Out of Stock', in: 'In Stock' }[filters.stockLevel]}`);
    if (filters.source) parts.push(`Source: ${filters.source === 'manual' ? 'Manual' : 'Imported'}`);
    return parts.length ? parts.join(' · ') : 'All ingredients';
  };

  const printList = () => {
    const total = sorted.length;
    const lowCount = sorted.filter(
      (r) =>
        r.reorder_level > 0 &&
        (r.store_stock || 0) <= r.reorder_level &&
        (r.store_stock || 0) + (r.kitchen_stock || 0) + (r.bar_stock || 0) > 0
    ).length;
    const outCount = sorted.filter(
      (r) => (r.store_stock || 0) + (r.kitchen_stock || 0) + (r.bar_stock || 0) === 0
    ).length;

    const tbody = sorted
      .map(
        (r, i) => `
      <tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
        <td style="font-weight:600">${esc(r.name)}</td>
        <td>${esc(r.category_name || '—')}</td>
        <td>${esc(r.unit)}</td>
        <td style="text-align:right">$${(r.avg_cost || 0).toFixed(4)}</td>
        <td style="text-align:right">${(r.store_stock || 0).toFixed(2)}</td>
        <td style="text-align:right">${(r.kitchen_stock || 0).toFixed(2)}</td>
        <td style="text-align:right">${(r.bar_stock || 0).toFixed(2)}</td>
        <td style="text-align:right">${r.reorder_level || '—'}</td>
        <td>${esc(r.status)}</td>
      </tr>`
      )
      .join('');

    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Ingredients</title><style>${a4}</style></head><body>
      ${header('Ingredients', 'Setup', esc(buildFilterLabel()))}
      <div class="stats" style="grid-template-columns:repeat(3,1fr)">
        <div class="stat"><div class="stat-lbl">Total</div><div class="stat-val">${total}</div></div>
        <div class="stat"><div class="stat-lbl">Low Stock</div><div class="stat-val" style="color:#f97316">${lowCount}</div></div>
        <div class="stat"><div class="stat-lbl">Out of Stock</div><div class="stat-val" style="color:#dc2626">${outCount}</div></div>
      </div>
      <table>
        <thead><tr>
          <th>Name</th><th>Category</th><th>Unit</th><th style="text-align:right">Avg Cost</th>
          <th style="text-align:right">Store</th><th style="text-align:right">Kitchen</th><th style="text-align:right">Bar</th>
          <th style="text-align:right">Reorder</th><th>Status</th>
        </tr></thead>
        <tbody>${tbody || `<tr><td colspan="9" style="text-align:center;color:#9ca3af;padding:20px">No ingredients to print</td></tr>`}</tbody>
      </table>
      ${footer()}
    </body></html>`);
  };

  const importedCount = rows.filter((r) => r.imported_at).length;
  const deleteAllImported = async () => {
    const typed = window.prompt(
      `This will delete ALL ${importedCount} imported ingredients (soft delete — recoverable). Type DELETE to confirm:`
    );
    if (typed !== 'DELETE') {
      if (typed !== null) toast.warning('Cancelled — confirmation did not match');
      return;
    }
    try {
      const r = await axios.delete(`${API}/ingredients/bulk-imported`);
      toast.success(`Deleted ${r.data.deleted} imported ingredient${r.data.deleted === 1 ? '' : 's'}`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error deleting');
    }
  };

  const SORT_COLS = [
    { key: 'name', label: 'Name' },
    { key: 'category', label: 'Category' },
    { key: 'unit', label: 'Unit' },
    { key: 'avg_cost', label: 'Avg Cost' },
    { key: 'store_stock', label: 'Store Stock' },
    { key: 'kitchen_stock', label: 'Kitchen Stock' },
    { key: 'bar_stock', label: 'Bar Stock' },
    { key: 'reorder_level', label: 'Reorder Level' },
    { key: 'status', label: 'Status' },
  ];

  const selectStyle = {
    padding: '9px 12px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 10,
    fontSize: 13,
    outline: 'none',
    background: '#fff',
    cursor: 'pointer',
    minWidth: 140,
  };

  return (
    <div
      style={{
        padding: '28px 32px',
        background: THEME.bgApp,
        minHeight: '100%',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      {ConfirmDialog}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 16,
          position: 'sticky',
          top: 0,
          zIndex: 10,
          background: THEME.bgApp,
          paddingBottom: 12,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain }}>Ingredients</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={printList}
            title="Print current view"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: '#fff',
              color: THEME.textMain,
              border: `1px solid ${THEME.border}`,
              borderRadius: 10,
              padding: '10px 14px',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <MdPrint /> Print
          </button>
          <button
            onClick={exportCsv}
            title="Export current view to CSV"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: '#fff',
              color: THEME.textMain,
              border: `1px solid ${THEME.border}`,
              borderRadius: 10,
              padding: '10px 14px',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <MdFileDownload /> Export CSV
          </button>
          <CsvImportControls
            sampleFilename="ingredients_sample.csv"
            sampleHeaders={[
              'name',
              'category',
              'unit',
              'reorder_level',
              'opening_cost_price',
              'opening_balance_store',
              'opening_balance_kitchen',
              'opening_balance_bar',
              'status',
            ]}
            sampleRows={[
              {
                name: 'Beef Meat',
                category: 'Meat',
                unit: 'kg',
                reorder_level: 2,
                opening_cost_price: 170,
                opening_balance_store: 3,
                opening_balance_kitchen: 0,
                opening_balance_bar: 0,
                status: 'Active',
              },
              {
                name: 'Castle 750ml',
                category: 'Drinks',
                unit: 'bottle',
                reorder_level: 12,
                opening_cost_price: 275,
                opening_balance_store: 24,
                opening_balance_kitchen: 0,
                opening_balance_bar: 26,
                status: 'Active',
              },
              {
                name: 'Berbere',
                category: 'Spices',
                unit: 'kg',
                reorder_level: 0.3,
                opening_cost_price: 143,
                opening_balance_store: 1,
                opening_balance_kitchen: 1,
                opening_balance_bar: 0,
                status: 'Active',
              },
            ]}
            importEndpoint={`${API}/ingredients/import`}
            onImported={load}
          />
          <button
            onClick={openAdd}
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
            <MdAdd /> Add Ingredient
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <MdSearch
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: THEME.textMuted,
              fontSize: 18,
            }}
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ingredients..."
            style={{ ...inputStyle, paddingLeft: 36 }}
          />
        </div>
        <select
          value={filters.category}
          onChange={(e) => setFilters((p) => ({ ...p, category: e.target.value }))}
          style={selectStyle}
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={filters.status}
          onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
          style={selectStyle}
        >
          <option value="">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
        <select
          value={filters.stockLevel}
          onChange={(e) => setFilters((p) => ({ ...p, stockLevel: e.target.value }))}
          style={selectStyle}
        >
          <option value="">All Stock Levels</option>
          <option value="low">Low Stock</option>
          <option value="out">Out of Stock</option>
          <option value="in">In Stock</option>
        </select>
        <select
          value={filters.source}
          onChange={(e) => setFilters((p) => ({ ...p, source: e.target.value }))}
          style={selectStyle}
        >
          <option value="">All Sources</option>
          <option value="manual">Manual</option>
          <option value="imported">Imported</option>
        </select>
        {filtersActive && (
          <button
            onClick={resetFilters}
            style={{
              padding: '9px 14px',
              background: '#fff',
              color: THEME.textMain,
              border: `1px solid ${THEME.border}`,
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Reset Filters
          </button>
        )}
        {filters.source === 'imported' && importedCount > 0 && (
          <button
            onClick={deleteAllImported}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '9px 14px',
              background: THEME.danger,
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <MdDeleteSweep /> Delete All {importedCount} Imported
          </button>
        )}
      </div>

      {/* Table */}
      <div
        style={{
          background: '#fff',
          borderRadius: 16,
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          border: `1px solid ${THEME.border}`,
          overflow: 'hidden',
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: THEME.textMain }}>
              {SORT_COLS.map((col) => {
                const active = sort.key === col.key;
                return (
                  <th
                    key={col.key}
                    onClick={() => toggleSort(col.key)}
                    style={{
                      padding: '13px 16px',
                      textAlign: 'left',
                      fontSize: 11,
                      fontWeight: 700,
                      color: THEME.textLight || '#94A3B8',
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      userSelect: 'none',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {col.label}
                      {active &&
                        (sort.dir === 'asc' ? (
                          <MdArrowUpward style={{ fontSize: 14 }} />
                        ) : (
                          <MdArrowDownward style={{ fontSize: 14 }} />
                        ))}
                    </span>
                  </th>
                );
              })}
              <th style={{ padding: '13px 16px' }}></th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td
                  colSpan={10}
                  style={{ padding: '32px 16px', textAlign: 'center', color: THEME.textMuted, fontSize: 14 }}
                >
                  No ingredients found
                </td>
              </tr>
            )}
            {sorted.map((row) => {
              const lowStock = row.reorder_level > 0 && row.store_stock <= row.reorder_level;
              return (
                <tr
                  key={row.id}
                  style={{
                    borderBottom: `1px solid ${THEME.border}`,
                    background: lowStock ? THEME.warningLight : 'transparent',
                  }}
                >
                  <td style={{ padding: '12px 16px', fontWeight: 600, color: THEME.textMain, fontSize: 14 }}>
                    {row.name}
                    {lowStock && (
                      <span style={{ marginLeft: 6, fontSize: 11, color: THEME.warning, fontWeight: 600 }}>
                        LOW
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>
                    {row.category_name || '—'}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.unit}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>
                    ${(row.avg_cost || 0).toFixed(4)}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>
                    {(row.store_stock || 0).toFixed(2)}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>
                    {(row.kitchen_stock || 0).toFixed(2)}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>
                    {(row.bar_stock || 0).toFixed(2)}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>
                    {row.reorder_level || '—'}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span
                      style={{
                        background: row.status === 'Active' ? THEME.successLight : THEME.bgApp,
                        color: row.status === 'Active' ? THEME.success : THEME.textMuted,
                        padding: '3px 10px',
                        borderRadius: 20,
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        onClick={() => openEdit(row)}
                        style={{ background: 'none', border: 'none', color: '#3B82F6', cursor: 'pointer', fontSize: 18 }}
                      >
                        <MdEdit />
                      </button>
                      <button
                        onClick={() => remove(row.id, row.name)}
                        style={{ background: 'none', border: 'none', color: THEME.danger, cursor: 'pointer', fontSize: 18 }}
                      >
                        <MdDelete />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {showModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.55)',
            backdropFilter: 'blur(2px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: 28,
              width: 520,
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 24px 64px rgba(0,0,0,0.25)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{editing ? 'Edit Ingredient' : 'Add Ingredient'}</h3>
              <button
                onClick={() => setShowModal(false)}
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

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={labelStyle}>Name *</label>
                <input autoFocus style={inputStyle} {...f('name')} placeholder="e.g. Fish, Chilli, Rum" />
              </div>
              <div>
                <label style={labelStyle}>Category</label>
                <select style={inputStyle} {...f('category_id')}>
                  <option value="">— None —</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Unit</label>
                <select style={inputStyle} {...f('unit')}>
                  {UNITS.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Reorder Level</label>
                <input type="number" min="0" step="0.01" style={inputStyle} {...f('reorder_level')} placeholder="0" />
              </div>

              <div style={{ gridColumn: '1/-1' }}>
                <div style={{ height: 1, background: THEME.border, margin: '4px 0 8px' }} />
                <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#374151' }}>Opening Cost & Balance</p>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: THEME.textMuted }}>
                  {editing
                    ? 'Adjust opening cost or stock. Changes update current stock by the difference.'
                    : 'Current cost price and stock on hand before the system starts'}
                </p>
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={labelStyle}>Opening Cost Price (per unit){editing ? '' : ' *'}</label>
                <input
                  type="number"
                  min="0"
                  step="0.0001"
                  style={inputStyle}
                  {...f('opening_cost_price')}
                  placeholder="e.g. 3.00"
                />
                <p style={{ margin: '4px 0 0', fontSize: 11, color: THEME.textMuted }}>
                  This becomes the initial average cost. Updated automatically by GRN.
                </p>
              </div>
              <div>
                <label style={labelStyle}>Store Opening Balance</label>
                <input type="number" min="0" step="0.01" style={inputStyle} {...f('opening_balance_store')} placeholder="0" />
              </div>
              <div>
                <label style={labelStyle}>Kitchen Opening Balance</label>
                <input type="number" min="0" step="0.01" style={inputStyle} {...f('opening_balance_kitchen')} placeholder="0" />
              </div>
              <div>
                <label style={labelStyle}>Bar Opening Balance</label>
                <input type="number" min="0" step="0.01" style={inputStyle} {...f('opening_balance_bar')} placeholder="0" />
              </div>

              {editing && (
                <div style={{ gridColumn: '1/-1' }}>
                  <label style={labelStyle}>Status</label>
                  <select style={inputStyle} {...f('status')}>
                    <option>Active</option>
                    <option>Inactive</option>
                  </select>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
              <button
                onClick={save}
                disabled={loading}
                style={{
                  flex: 1,
                  padding: '12px',
                  background: THEME.primary,
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {loading ? 'Saving...' : editing ? 'Update' : 'Add Ingredient'}
              </button>
              <button
                onClick={() => setShowModal(false)}
                style={{
                  padding: '12px 20px',
                  background: THEME.bgApp,
                  color: '#374151',
                  border: 'none',
                  borderRadius: 10,
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}