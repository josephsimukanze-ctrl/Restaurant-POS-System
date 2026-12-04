import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  MdAdd,
  MdEdit,
  MdDelete,
  MdClose,
  MdSearch,
  MdExpandMore,
  MdExpandLess,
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

const EMPTY_ITEM = { name: '', category_id: '', price: '', routes_to: 'kitchen', description: '', status: 'Active' };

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

function BomEditor({ menuItemId, ingredients, onSaved }) {
  const [bom, setBom] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios
      .get(`${API}/bom/${menuItemId}`)
      .then((r) => setBom(r.data || []))
      .catch(() => {});
  }, [menuItemId]);

  const addRow = () => setBom((p) => [...p, { ingredient_id: '', quantity: '' }]);
  const removeRow = (i) => setBom((p) => p.filter((_, idx) => idx !== i));
  const update = (i, k, v) => setBom((p) => p.map((r, idx) => (idx === i ? { ...r, [k]: v } : r)));

  const save = async () => {
    setSaving(true);
    try {
      await axios.post(`${API}/bom/${menuItemId}`, {
        bom: bom.filter((r) => r.ingredient_id && r.quantity),
      });
      toast.success('BOM saved');
      if (onSaved) onSaved();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 8 }}>
        Bill of Materials (Recipe)
      </div>
      {bom.map((row, i) => (
        <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
          <select
            value={row.ingredient_id}
            onChange={(e) => update(i, 'ingredient_id', e.target.value)}
            style={{
              flex: 2,
              padding: '8px 10px',
              border: `1px solid ${THEME.border}`,
              borderRadius: 8,
              fontSize: 13,
            }}
          >
            <option value="">Select ingredient</option>
            {ingredients.map((ing) => (
              <option key={ing.id} value={ing.id}>
                {ing.name} ({ing.unit})
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0"
            step="0.001"
            value={row.quantity}
            onChange={(e) => update(i, 'quantity', e.target.value)}
            placeholder="Qty"
            style={{
              flex: 1,
              padding: '8px 10px',
              border: `1px solid ${THEME.border}`,
              borderRadius: 8,
              fontSize: 13,
              outline: 'none',
            }}
          />
          <button
            onClick={() => removeRow(i)}
            style={{ background: 'none', border: 'none', color: THEME.danger, cursor: 'pointer', fontSize: 18 }}
          >
            <MdDelete />
          </button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
        <button
          onClick={addRow}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            background: THEME.bgApp,
            border: 'none',
            borderRadius: 8,
            padding: '7px 12px',
            fontSize: 13,
            cursor: 'pointer',
            color: '#374151',
          }}
        >
          <MdAdd /> Add Ingredient
        </button>
        <button
          onClick={save}
          disabled={saving}
          style={{
            background: THEME.success,
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            padding: '7px 16px',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {saving ? 'Saving...' : 'Save BOM'}
        </button>
      </div>
    </div>
  );
}

function ModifierEditor({ menuItemId }) {
  const [modifiers, setModifiers] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios
      .get(`${API}/menu-items`)
      .then((r) => {
        const item = (r.data || []).find((i) => i.id === menuItemId);
        if (item) setModifiers(item.modifiers || []);
      })
      .catch(() => {});
  }, [menuItemId]);

  const addMod = () => setModifiers((p) => [...p, { name: '', type: 'single', required: false, options: [] }]);
  const removeMod = (i) => setModifiers((p) => p.filter((_, idx) => idx !== i));
  const updateMod = (i, k, v) => setModifiers((p) => p.map((m, idx) => (idx === i ? { ...m, [k]: v } : m)));
  const addOpt = (i) =>
    setModifiers((p) =>
      p.map((m, idx) => (idx === i ? { ...m, options: [...(m.options || []), { name: '', extra_price: 0 }] } : m))
    );
  const removeOpt = (mi, oi) =>
    setModifiers((p) =>
      p.map((m, idx) => (idx === mi ? { ...m, options: m.options.filter((_, j) => j !== oi) } : m))
    );
  const updateOpt = (mi, oi, k, v) =>
    setModifiers((p) =>
      p.map((m, idx) =>
        idx === mi ? { ...m, options: m.options.map((o, j) => (j === oi ? { ...o, [k]: v } : o)) } : m
      )
    );

  const save = async () => {
    setSaving(true);
    try {
      await axios.post(`${API}/modifiers/menu-item/${menuItemId}`, { modifiers });
      toast.success('Modifiers saved');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 8 }}>Modifiers</div>
      {modifiers.map((mod, mi) => (
        <div
          key={mi}
          style={{
            background: THEME.bgApp,
            border: `1px solid ${THEME.border}`,
            borderRadius: 10,
            padding: 12,
            marginBottom: 10,
          }}
        >
          <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center' }}>
            <input
              value={mod.name}
              onChange={(e) => updateMod(mi, 'name', e.target.value)}
              placeholder="Group name (e.g. Spice Level)"
              style={{
                flex: 2,
                padding: '8px 10px',
                border: `1px solid ${THEME.border}`,
                borderRadius: 8,
                fontSize: 13,
                outline: 'none',
              }}
            />
            <select
              value={mod.type}
              onChange={(e) => updateMod(mi, 'type', e.target.value)}
              style={{
                flex: 1,
                padding: '8px 10px',
                border: `1px solid ${THEME.border}`,
                borderRadius: 8,
                fontSize: 13,
              }}
            >
              <option value="single">Single choice</option>
              <option value="multiple">Multiple choice</option>
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, whiteSpace: 'nowrap' }}>
              <input
                type="checkbox"
                checked={mod.required}
                onChange={(e) => updateMod(mi, 'required', e.target.checked)}
              />{' '}
              Required
            </label>
            <button
              onClick={() => removeMod(mi)}
              style={{ background: 'none', border: 'none', color: THEME.danger, cursor: 'pointer', fontSize: 18 }}
            >
              <MdDelete />
            </button>
          </div>
          {(mod.options || []).map((opt, oi) => (
            <div key={oi} style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'center', paddingLeft: 12 }}>
              <input
                value={opt.name}
                onChange={(e) => updateOpt(mi, oi, 'name', e.target.value)}
                placeholder="Option (e.g. Extra Spicy)"
                style={{
                  flex: 2,
                  padding: '8px 10px',
                  border: `1px solid ${THEME.border}`,
                  borderRadius: 8,
                  fontSize: 13,
                  outline: 'none',
                }}
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={opt.extra_price}
                onChange={(e) => updateOpt(mi, oi, 'extra_price', e.target.value)}
                placeholder="+$0.00"
                style={{
                  flex: 1,
                  padding: '8px 10px',
                  border: `1px solid ${THEME.border}`,
                  borderRadius: 8,
                  fontSize: 13,
                  outline: 'none',
                }}
              />
              <button
                onClick={() => removeOpt(mi, oi)}
                style={{ background: 'none', border: 'none', color: THEME.textMuted, cursor: 'pointer', fontSize: 16 }}
              >
                <MdClose />
              </button>
            </div>
          ))}
          <button
            onClick={() => addOpt(mi)}
            style={{ marginLeft: 12, background: 'none', border: 'none', color: '#3B82F6', fontSize: 12, cursor: 'pointer' }}
          >
            + Add option
          </button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
        <button
          onClick={addMod}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            background: THEME.bgApp,
            border: 'none',
            borderRadius: 8,
            padding: '7px 12px',
            fontSize: 13,
            cursor: 'pointer',
            color: '#374151',
          }}
        >
          <MdAdd /> Add Modifier Group
        </button>
        <button
          onClick={save}
          disabled={saving}
          style={{
            background: THEME.success,
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            padding: '7px 16px',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {saving ? 'Saving...' : 'Save Modifiers'}
        </button>
      </div>
    </div>
  );
}

const MENU_FILTER_DEFAULTS = { category: '', routes_to: '', status: '', bom: '', source: '' };
const MENU_SORT_DEFAULT = { key: 'name', dir: 'asc' };
const MENU_EXPORT_HEADERS = ['name', 'category', 'price', 'routes_to', 'description', 'status'];

export default function MenuItems() {
  const [rows, setRows] = useState([]);
  const [categories, setCategories] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(MENU_FILTER_DEFAULTS);
  const [sort, setSort] = useState(MENU_SORT_DEFAULT);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_ITEM);
  const [expanded, setExpanded] = useState(null);
  const [activeTab, setActiveTab] = useState('bom');
  const [loading, setLoading] = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();

  const load = () =>
    axios
      .get(`${API}/menu-items`)
      .then((r) => setRows(r.data || []))
      .catch(() => {});

  useEffect(() => {
    load();
    axios
      .get(`${API}/menu-categories`)
      .then((r) => setCategories(r.data || []))
      .catch(() => {});
    axios
      .get(`${API}/ingredients`)
      .then((r) => setIngredients(r.data || []))
      .catch(() => {});
  }, []);

  const openAdd = () => {
    setForm(EMPTY_ITEM);
    setEditing(null);
    setShowModal(true);
  };
  const openEdit = (row) => {
    setForm({
      name: row.name,
      category_id: row.category_id || '',
      price: row.price,
      routes_to: row.routes_to,
      description: row.description || '',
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
    if (!form.price || parseFloat(form.price) <= 0) {
      toast.warning('Price is required');
      return;
    }
    setLoading(true);
    try {
      if (editing) await axios.put(`${API}/menu-items/${editing}`, form);
      else await axios.post(`${API}/menu-items`, form);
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
      await axios.delete(`${API}/menu-items/${id}`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error deleting');
    }
  };

  const toggleExpand = (id) => {
    setExpanded((p) => (p === id ? null : id));
    setActiveTab('bom');
  };

  const filtered = rows
    .filter((r) => r.name.toLowerCase().includes(search.toLowerCase()))
    .filter((r) => !filters.category || String(r.category_id) === String(filters.category))
    .filter((r) => !filters.routes_to || r.routes_to === filters.routes_to)
    .filter((r) => !filters.status || r.status === filters.status)
    .filter((r) => {
      if (!filters.bom) return true;
      const has = r.bom && r.bom.length > 0;
      return filters.bom === 'has' ? has : !has;
    })
    .filter((r) => {
      if (!filters.source) return true;
      if (filters.source === 'imported') return !!r.imported_at;
      if (filters.source === 'manual') return !r.imported_at;
      return true;
    });

  const sorted = [...filtered].sort((a, b) => {
    const dir = sort.dir === 'asc' ? 1 : -1;
    if (sort.key === 'category') {
      const ca = (a.category_name || '').toLowerCase();
      const cb = (b.category_name || '').toLowerCase();
      return ca < cb ? -1 * dir : ca > cb ? 1 * dir : 0;
    }
    if (sort.key === 'price') return ((a.price || 0) - (b.price || 0)) * dir;
    const sa = String(a[sort.key] || '').toLowerCase();
    const sb = String(b[sort.key] || '').toLowerCase();
    return sa < sb ? -1 * dir : sa > sb ? 1 * dir : 0;
  });

  const filtersActive =
    search ||
    filters.category ||
    filters.routes_to ||
    filters.status ||
    filters.bom ||
    filters.source ||
    sort.key !== 'name' ||
    sort.dir !== 'asc';
  const resetFilters = () => {
    setSearch('');
    setFilters(MENU_FILTER_DEFAULTS);
    setSort(MENU_SORT_DEFAULT);
  };

  const exportCsv = () => {
    const exportRows = sorted.map((r) => ({
      name: r.name,
      category: r.category_name || '',
      price: r.price ?? '',
      routes_to: r.routes_to || '',
      description: r.description || '',
      status: r.status || '',
    }));
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadCSV(`menu_items_${dateStr}.csv`, toCSV(exportRows, MENU_EXPORT_HEADERS));
  };

  const buildFilterLabel = () => {
    const parts = [];
    if (search) parts.push(`Search "${search}"`);
    if (filters.category) {
      const cat = categories.find((c) => String(c.id) === String(filters.category));
      if (cat) parts.push(`Category: ${cat.name}`);
    }
    if (filters.routes_to)
      parts.push(`Routes: ${filters.routes_to.charAt(0).toUpperCase()}${filters.routes_to.slice(1)}`);
    if (filters.status) parts.push(`Status: ${filters.status}`);
    if (filters.bom) parts.push(filters.bom === 'has' ? 'Has BOM' : 'No BOM');
    if (filters.source) parts.push(`Source: ${filters.source === 'manual' ? 'Manual' : 'Imported'}`);
    return parts.length ? parts.join(' · ') : 'All menu items';
  };

  const printList = () => {
    const total = sorted.length;
    const hasBomCount = sorted.filter((r) => r.bom && r.bom.length > 0).length;
    const noBomCount = total - hasBomCount;
    const avgPrice = total ? sorted.reduce((s, r) => s + (parseFloat(r.price) || 0), 0) / total : 0;

    const tbody = sorted
      .map(
        (r, i) => `
      <tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}">
        <td style="font-weight:600">${esc(r.name)}</td>
        <td>${esc(r.category_name || '—')}</td>
        <td style="text-align:right">$${parseFloat(r.price || 0).toFixed(2)}</td>
        <td style="text-transform:capitalize">${esc(r.routes_to)}</td>
        <td style="text-align:center">${
          r.bom && r.bom.length > 0
            ? `${r.bom.length} item${r.bom.length === 1 ? '' : 's'}`
            : '<span style="color:#dc2626">No BOM</span>'
        }</td>
        <td>${esc(r.status)}</td>
      </tr>`
      )
      .join('');

    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Menu Items</title><style>${a4}</style></head><body>
      ${header('Menu Items', 'Setup', esc(buildFilterLabel()))}
      <div class="stats" style="grid-template-columns:repeat(4,1fr)">
        <div class="stat"><div class="stat-lbl">Total</div><div class="stat-val">${total}</div></div>
        <div class="stat"><div class="stat-lbl">Has BOM</div><div class="stat-val" style="color:#15803d">${hasBomCount}</div></div>
        <div class="stat"><div class="stat-lbl">No BOM</div><div class="stat-val" style="color:#dc2626">${noBomCount}</div></div>
        <div class="stat"><div class="stat-lbl">Avg Price</div><div class="stat-val">$${avgPrice.toFixed(2)}</div></div>
      </div>
      <table>
        <thead><tr>
          <th>Name</th><th>Category</th><th style="text-align:right">Price</th>
          <th>Routes To</th><th style="text-align:center">BOM</th><th>Status</th>
        </tr></thead>
        <tbody>${tbody || `<tr><td colspan="6" style="text-align:center;color:#9ca3af;padding:20px">No menu items to print</td></tr>`}</tbody>
      </table>
      ${footer()}
    </body></html>`);
  };

  const importedCount = rows.filter((r) => r.imported_at).length;
  const deleteAllImported = async () => {
    const typed = window.prompt(
      `This will delete ALL ${importedCount} imported menu items (soft delete — recoverable). Type DELETE to confirm:`
    );
    if (typed !== 'DELETE') {
      if (typed !== null) toast.warning('Cancelled — confirmation did not match');
      return;
    }
    try {
      const r = await axios.delete(`${API}/menu-items/bulk-imported`);
      toast.success(`Deleted ${r.data.deleted} imported menu item${r.data.deleted === 1 ? '' : 's'}`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error deleting');
    }
  };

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

  const routesBadge = {
    kitchen: { bg: THEME.successLight, color: '#15803D' },
    bar: { bg: THEME.warningLight, color: '#B45309' },
    both: { bg: '#DBEAFE', color: '#1D4ED8' },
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
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain }}>Menu Items</h2>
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
            sampleFilename="menu_items_sample.csv"
            sampleHeaders={['name', 'category', 'price', 'routes_to', 'description', 'status']}
            sampleRows={[
              { name: 'Tibs', category: 'Food', price: 250, routes_to: 'kitchen', description: 'Beef tibs with onion', status: 'Active' },
              { name: 'Castle 750ml', category: 'Drinks', price: 150, routes_to: 'bar', description: '', status: 'Active' },
              { name: 'Coffee', category: 'Beverages', price: 40, routes_to: 'kitchen', description: '', status: 'Active' },
            ]}
            importEndpoint={`${API}/menu-items/import`}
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
            <MdAdd /> Add Menu Item
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200, maxWidth: 320 }}>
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
            placeholder="Search menu items..."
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
          value={filters.routes_to}
          onChange={(e) => setFilters((p) => ({ ...p, routes_to: e.target.value }))}
          style={selectStyle}
        >
          <option value="">All Routes</option>
          <option value="kitchen">Kitchen</option>
          <option value="bar">Bar</option>
          <option value="both">Both</option>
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
          value={filters.bom}
          onChange={(e) => setFilters((p) => ({ ...p, bom: e.target.value }))}
          style={selectStyle}
        >
          <option value="">All BOM</option>
          <option value="has">Has BOM</option>
          <option value="none">No BOM</option>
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
        <select
          value={`${sort.key}:${sort.dir}`}
          onChange={(e) => {
            const [key, dir] = e.target.value.split(':');
            setSort({ key, dir });
          }}
          style={selectStyle}
        >
          <option value="name:asc">Name (A→Z)</option>
          <option value="name:desc">Name (Z→A)</option>
          <option value="category:asc">Category (A→Z)</option>
          <option value="category:desc">Category (Z→A)</option>
          <option value="price:asc">Price (low→high)</option>
          <option value="price:desc">Price (high→low)</option>
          <option value="routes_to:asc">Routes To</option>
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

      <div
        style={{
          background: '#fff',
          borderRadius: 16,
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          border: `1px solid ${THEME.border}`,
          overflow: 'hidden',
        }}
      >
        {sorted.length === 0 && (
          <p style={{ padding: '32px 16px', textAlign: 'center', color: THEME.textMuted, fontSize: 14 }}>
            No menu items found
          </p>
        )}
        {sorted.map((row) => {
          const rb = routesBadge[row.routes_to] || routesBadge.kitchen;
          const isOpen = expanded === row.id;
          const noBOM = !row.bom || row.bom.length === 0;
          return (
            <div
              key={row.id}
              style={{
                borderBottom: `1px solid ${THEME.border}`,
                background: noBOM ? THEME.warningLight : 'transparent',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', padding: '14px 16px', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: THEME.textMain, fontSize: 14 }}>
                    {row.name}
                    {noBOM && (
                      <span
                        style={{
                          marginLeft: 8,
                          fontSize: 11,
                          background: THEME.warningLight,
                          color: '#B45309',
                          padding: '2px 8px',
                          borderRadius: 8,
                          fontWeight: 700,
                        }}
                      >
                        ⚠ No BOM
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>
                    {row.category_name || 'Uncategorized'}
                  </div>
                </div>
                <span
                  style={{
                    background: rb.bg,
                    color: rb.color,
                    padding: '3px 10px',
                    borderRadius: 20,
                    fontSize: 12,
                    fontWeight: 600,
                    textTransform: 'capitalize',
                  }}
                >
                  {row.routes_to}
                </span>
                <span
                  style={{
                    fontWeight: 700,
                    color: THEME.textMain,
                    fontSize: 15,
                    minWidth: 70,
                    textAlign: 'right',
                  }}
                >
                  ${parseFloat(row.price || 0).toFixed(2)}
                </span>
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
                <button
                  onClick={() => toggleExpand(row.id)}
                  style={{ background: 'none', border: 'none', color: THEME.textMuted, cursor: 'pointer', fontSize: 22 }}
                >
                  {isOpen ? <MdExpandLess /> : <MdExpandMore />}
                </button>
              </div>

              {isOpen && (
                <div style={{ padding: '0 16px 20px', background: '#FAFAFA', borderTop: `1px solid ${THEME.border}` }}>
                  <div style={{ display: 'flex', gap: 0, marginBottom: 16, borderBottom: `1px solid ${THEME.border}`, marginTop: 12 }}>
                    {['bom', 'modifiers'].map((tab) => (
                      <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        style={{
                          padding: '8px 20px',
                          background: 'none',
                          border: 'none',
                          borderBottom: activeTab === tab ? `2px solid ${THEME.primary}` : '2px solid transparent',
                          color: activeTab === tab ? THEME.primary : THEME.textMuted,
                          fontWeight: activeTab === tab ? 700 : 400,
                          fontSize: 13,
                          cursor: 'pointer',
                          textTransform: 'capitalize',
                        }}
                      >
                        {tab === 'bom' ? 'Recipe / BOM' : 'Modifiers'}
                      </button>
                    ))}
                  </div>
                  {activeTab === 'bom' && (
                    <BomEditor menuItemId={row.id} ingredients={ingredients} onSaved={() => { setExpanded(null); load(); }} />
                  )}
                  {activeTab === 'modifiers' && <ModifierEditor menuItemId={row.id} />}
                </div>
              )}
            </div>
          );
        })}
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
              width: 480,
              boxShadow: '0 24px 64px rgba(0,0,0,0.25)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                {editing ? 'Edit Menu Item' : 'Add Menu Item'}
              </h3>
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
                <input autoFocus style={inputStyle} {...f('name')} placeholder="e.g. Grilled Fish" />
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
                <label style={labelStyle}>Price *</label>
                <input type="number" min="0" step="0.01" style={inputStyle} {...f('price')} placeholder="0.00" />
              </div>
              <div>
                <label style={labelStyle}>Routes To</label>
                <select style={inputStyle} {...f('routes_to')}>
                  <option value="kitchen">Kitchen</option>
                  <option value="bar">Bar</option>
                  <option value="both">Both</option>
                </select>
              </div>
              <div>
                <label style={labelStyle}>Status</label>
                <select style={inputStyle} {...f('status')}>
                  <option>Active</option>
                  <option>Inactive</option>
                </select>
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={labelStyle}>Description</label>
                <input style={inputStyle} {...f('description')} placeholder="Optional" />
              </div>
            </div>
            <p style={{ fontSize: 12, color: THEME.textMuted, marginTop: 14, marginBottom: 0 }}>
              After saving, expand the item to set up BOM (recipe) and modifiers.
            </p>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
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
                {loading ? 'Saving...' : editing ? 'Update' : 'Add Item'}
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