import React, { useEffect, useState, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LabelList,
} from 'recharts';
import {
  MdRefresh,
  MdSearch,
  MdPrint,
  MdFileDownload,
  MdAttachMoney,
  MdStore,
  MdKitchen,
  MdLocalBar,
  MdWarning,
  MdErrorOutline,
} from 'react-icons/md';
import { openPrint, a4, header, footer } from '../../utils/print';

const API = process.env.REACT_APP_API_URL || '/api';
const PAGE_SIZE = 25;

// ── Palette: one teal accent + neutral slate (matches Dashboard / reports) ───
const C = {
  primary:    '#0F766E',
  primaryDk:  '#115E59',
  primaryLt:  '#F0FDFA',
  primaryMd:  '#5EEAD4',
  textMain:   '#0F172A',
  textMuted:  '#64748B',
  textLight:  '#94A3B8',
  bgApp:      '#F1F5F9',
  bgRow:      '#F8FAFC',
  border:     '#E2E8F0',
  borderSoft: '#F1F5F9',
  warning:    '#D97706',
  warningBg:  '#FFFBEB',
  danger:     '#DC2626',
  dangerBg:   '#FEF2F2',
};

// ── Helpers ──────────────────────────────────────────────────────────────────
const num = (v) => parseFloat(v) || 0;
const money = (v, d = 2) => `$${num(v).toFixed(d)}`;
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const truncate = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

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

/** Adds parsed numbers and flags to a raw inventory row.
 *  (The original compared raw strings, e.g. "10.000" <= "5.000", which is wrong
 *  as text — values are parsed to numbers here.) */
const enrich = (r) => {
  const store = num(r.store_stock);
  const kitchen = num(r.kitchen_stock);
  const bar = num(r.bar_stock);
  const cost = num(r.avg_cost);
  const reorder = num(r.reorder_level);
  return {
    ...r,
    name: r.name || '',
    category: r.category_name || 'Uncategorized',
    store,
    kitchen,
    bar,
    cost,
    reorder,
    totalValue: (store + kitchen + bar) * cost,
    isOut: store <= 0 && kitchen <= 0 && bar <= 0,
    isLow: reorder > 0 && store <= reorder,
  };
};

const COLUMNS = [
  { label: 'Ingredient',    key: 'name' },
  { label: 'Category',      key: 'category' },
  { label: 'Unit',          key: 'unit' },
  { label: 'Location',      key: 'location' },
  { label: 'Store Stock',   key: 'store',      num: true },
  { label: 'Kitchen Stock', key: 'kitchen',    num: true },
  { label: 'Bar Stock',     key: 'bar',        num: true },
  { label: 'Avg Cost',      key: 'cost',       num: true },
  { label: 'Total Value',   key: 'totalValue', num: true },
  { label: 'Status',        key: 'status' },
];

// ── UI pieces ────────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, sub, tone }) {
  const color = tone === 'danger' ? C.danger : tone === 'warning' ? C.warning : C.primary;
  const tint = tone === 'danger' ? C.dangerBg : tone === 'warning' ? C.warningBg : C.primaryLt;
  return (
    <div style={{ background: '#fff', borderRadius: 14, padding: '16px 18px', flex: '1 1 0', minWidth: 175, border: `1px solid ${C.border}`, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', display: 'flex', alignItems: 'center', gap: 14, position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: color }} />
      <div style={{ width: 42, height: 42, borderRadius: 12, background: tint, color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: tone ? color : C.textMain, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 500, marginTop: 2 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: C.textLight, marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

function CardTitle({ children, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: C.textMain, display: 'flex', alignItems: 'center', gap: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        <span style={{ width: 4, height: 14, background: C.primary, borderRadius: 2 }} />
        {children}
      </div>
      {right}
    </div>
  );
}

// ── Main ─────────────────────────────────────────────────────────────────────
export default function StockReport() {
  const [rows, setRows]               = useState([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState(false);
  const [updatedAt, setUpdatedAt]     = useState(null);

  const [search, setSearch]           = useState('');
  const [filterLoc, setFilterLoc]     = useState('');
  const [filterCat, setFilterCat]     = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // all | low | out
  const [sort, setSort]               = useState({ key: null, dir: 'desc' });
  const [page, setPage]               = useState(1);

  const [chartView, setChartView]     = useState('items'); // items | category
  const [hoverLoc, setHoverLoc]       = useState(null);

  const reqId = useRef(0);

  const load = useCallback(() => {
    const id = ++reqId.current;
    setLoading(true);
    setError(false);
    axios
      .get(`${API}/inventory`)
      .then((r) => {
        if (id !== reqId.current) return;
        setRows(Array.isArray(r.data) ? r.data : []);
        setUpdatedAt(new Date());
      })
      .catch(() => {
        if (id !== reqId.current) return;
        setRows([]);
        setError(true);
      })
      .finally(() => {
        if (id === reqId.current) setLoading(false);
      });
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [rows, search, filterLoc, filterCat, filterStatus, sort]);

  // ── Derived data ──
  const items = rows.map(enrich);

  const totalStoreValue   = items.reduce((s, r) => s + r.store   * r.cost, 0);
  const totalKitchenValue = items.reduce((s, r) => s + r.kitchen * r.cost, 0);
  const totalBarValue     = items.reduce((s, r) => s + r.bar     * r.cost, 0);
  const grandTotal        = totalStoreValue + totalKitchenValue + totalBarValue;
  const lowCount          = items.filter((r) => r.isLow).length;
  const outCount          = items.filter((r) => r.isOut).length;

  const categories = Array.from(new Set(items.map((r) => r.category))).sort((a, b) => a.localeCompare(b));

  const q = search.trim().toLowerCase();
  const filtered = items.filter((r) => {
    if (q && !r.name.toLowerCase().includes(q) && !r.category.toLowerCase().includes(q)) return false;
    if (filterLoc && r.location !== filterLoc) return false;
    if (filterCat && r.category !== filterCat) return false;
    if (filterStatus === 'low' && !r.isLow) return false;
    if (filterStatus === 'out' && !r.isOut) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (!sort.key) return 0;
    const col = COLUMNS.find((c) => c.key === sort.key);
    const av = col?.num ? a[sort.key] : String(a[sort.key] ?? '');
    const bv = col?.num ? b[sort.key] : String(b[sort.key] ?? '');
    const cmp = col?.num ? av - bv : av.localeCompare(bv);
    return sort.dir === 'asc' ? cmp : -cmp;
  });

  const filteredTotal = filtered.reduce((s, r) => s + r.totalValue, 0);
  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage  = Math.min(page, pageCount);
  const pageRows  = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSort = (key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }));

  // ── Chart data ──
  const locData = [
    { name: 'Store',   value: totalStoreValue,   color: C.primary },
    { name: 'Kitchen', value: totalKitchenValue, color: C.primaryMd },
    { name: 'Bar',     value: totalBarValue,     color: C.textLight },
  ].filter((d) => d.value > 0);
  const hoveredLoc = hoverLoc !== null ? locData[hoverLoc] : null;

  const topItems = [...items]
    .filter((r) => r.totalValue > 0)
    .sort((a, b) => b.totalValue - a.totalValue)
    .slice(0, 10)
    .map((r) => ({ name: r.name, value: r.totalValue }));

  const catMap = {};
  items.forEach((r) => { catMap[r.category] = (catMap[r.category] || 0) + r.totalValue; });
  const catData = Object.entries(catMap)
    .map(([name, value]) => ({ name, value }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);

  const barData = chartView === 'items' ? topItems : catData;

  // ── Export / print ──
  const handleExport = () => {
    downloadCsv(
      `stock-report_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Ingredient', 'Category', 'Unit', 'Location', 'Store Stock', 'Kitchen Stock', 'Bar Stock', 'Avg Cost', 'Total Value', 'Reorder Level', 'Status'],
      sorted.map((r) => [
        r.name, r.category_name || '', r.unit, r.location,
        r.store.toFixed(3), r.kitchen.toFixed(3), r.bar.toFixed(3),
        r.cost.toFixed(4), r.totalValue.toFixed(2), r.reorder || '', r.status,
      ])
    );
  };

  const handlePrint = () => {
    const fmt = (v, d = 2) => num(v).toFixed(d);
    const filtLabel = [
      filterLoc ? cap(filterLoc) : 'All Locations',
      filterCat || null,
      filterStatus === 'low' ? 'Low stock' : filterStatus === 'out' ? 'Out of stock' : null,
    ].filter(Boolean).join(' · ');

    const tRows = sorted.map((r, i) => `<tr style="${i % 2 === 1 ? 'background:#fafafa' : ''}${r.isOut ? ';color:#dc2626' : r.isLow ? ';color:#b45309' : ''}">
        <td style="font-weight:600">${esc(r.name)}${r.isOut ? ' ⚠ OUT' : r.isLow ? ' ⚠ LOW' : ''}</td>
        <td>${esc(r.category_name || '—')}</td><td>${esc(r.unit)}</td>
        <td style="text-align:right">${fmt(r.store, 3)}</td>
        <td style="text-align:right">${fmt(r.kitchen, 3)}</td>
        <td style="text-align:right">${fmt(r.bar, 3)}</td>
        <td style="text-align:right">$${fmt(r.cost, 4)}</td>
        <td style="text-align:right;font-weight:700;color:#0f766e">$${fmt(r.totalValue)}</td>
      </tr>`).join('');

    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('Stock Report', 'Inventory Snapshot', filtLabel)}
      <div class="stats" style="grid-template-columns:repeat(5,1fr)">
        <div class="stat"><div class="stat-lbl">Total Value</div><div class="stat-val" style="color:#0f766e">$${fmt(grandTotal)}</div></div>
        <div class="stat"><div class="stat-lbl">Store</div><div class="stat-val">$${fmt(totalStoreValue)}</div></div>
        <div class="stat"><div class="stat-lbl">Kitchen</div><div class="stat-val">$${fmt(totalKitchenValue)}</div></div>
        <div class="stat"><div class="stat-lbl">Bar</div><div class="stat-val">$${fmt(totalBarValue)}</div></div>
        <div class="stat"><div class="stat-lbl">Low / Out</div><div class="stat-val" style="color:#b45309">${lowCount} / ${outCount}</div></div>
      </div>
      <table><thead><tr><th>Ingredient</th><th>Category</th><th>Unit</th><th style="text-align:right">Store</th><th style="text-align:right">Kitchen</th><th style="text-align:right">Bar</th><th style="text-align:right">Avg Cost</th><th style="text-align:right">Total Value</th></tr></thead>
      <tbody>${tRows}</tbody>
      <tfoot><tr class="tot"><td colspan="7">Grand Total (${sorted.length} items)</td><td style="text-align:right;color:#0f766e">$${fmt(filteredTotal)}</td></tr></tfoot>
      </table>${footer()}</body></html>`);
  };

  // ── Styles ──
  const inputStyle = {
    height: 40,
    boxSizing: 'border-box',
    padding: '0 14px',
    border: `1.5px solid ${C.border}`,
    borderRadius: 10,
    fontSize: 13.5,
    outline: 'none',
    background: '#fff',
    color: C.textMain,
    fontFamily: 'inherit',
  };
  const btnGhost = {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    background: '#fff',
    border: `1.5px solid ${C.border}`,
    borderRadius: 10,
    padding: '0 16px',
    height: 40,
    fontSize: 13.5,
    fontWeight: 600,
    color: C.textMain,
  };
  const cardStyle = {
    background: '#fff',
    borderRadius: 16,
    padding: '22px 26px 20px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
    border: `1px solid ${C.border}`,
    minWidth: 0,
  };
  const chip = (active) => ({
    padding: '6px 12px',
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    border: `1px solid ${active ? C.primary : C.border}`,
    background: active ? C.primaryLt : '#fff',
    color: active ? C.primary : C.textMuted,
  });
  const cell = (extra) => ({ padding: '12px 16px', fontSize: 13, verticalAlign: 'middle', fontVariantNumeric: 'tabular-nums', ...extra });
  const stockCell = (v) => cell({ color: v > 0 ? C.textMain : C.textLight });

  const noData = items.length === 0;
  const exportDisabled = sorted.length === 0;

  return (
    <div style={{ padding: '28px 32px', background: C.bgApp, minHeight: '100%', fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 16, position: 'sticky', top: 0, zIndex: 10, background: C.bgApp, paddingBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: C.textMain, letterSpacing: '-0.02em' }}>Stock Report</h2>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 4 }}>
            Current stock levels and value across store, kitchen and bar
            {updatedAt && <> · Updated {updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button onClick={handleExport} disabled={exportDisabled} style={{ ...btnGhost, cursor: exportDisabled ? 'not-allowed' : 'pointer', opacity: exportDisabled ? 0.5 : 1 }}>
            <MdFileDownload size={18} /> Export CSV
          </button>
          <button onClick={handlePrint} disabled={exportDisabled} style={{ ...btnGhost, cursor: exportDisabled ? 'not-allowed' : 'pointer', opacity: exportDisabled ? 0.5 : 1 }}>
            <MdPrint size={18} /> Print
          </button>
          <button
            onClick={load}
            style={{ ...btnGhost, background: C.primary, borderColor: C.primary, color: '#fff', cursor: 'pointer', fontWeight: 700, boxShadow: '0 4px 12px rgba(15,118,110,0.25)' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = C.primaryDk)}
            onMouseLeave={(e) => (e.currentTarget.style.background = C.primary)}
          >
            <MdRefresh size={18} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: C.dangerBg, color: '#991B1B', border: `1px solid ${C.danger}40`, borderRadius: 10, fontSize: 13, fontWeight: 500, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span>Couldn't load the stock report.</span>
          <button onClick={load} style={{ background: '#fff', border: `1px solid ${C.danger}55`, color: '#991B1B', borderRadius: 6, padding: '4px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Retry</button>
        </div>
      )}

      {/* ── Summary cards ──────────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
        <StatCard icon={<MdAttachMoney />} label="Total Stock Value" value={money(grandTotal)} sub={`${items.length} ingredient${items.length !== 1 ? 's' : ''}`} />
        <StatCard icon={<MdStore />}       label="Store Value"       value={money(totalStoreValue)}   sub={grandTotal > 0 ? `${((totalStoreValue / grandTotal) * 100).toFixed(0)}% of total` : null} />
        <StatCard icon={<MdKitchen />}     label="Kitchen Value"     value={money(totalKitchenValue)} sub={grandTotal > 0 ? `${((totalKitchenValue / grandTotal) * 100).toFixed(0)}% of total` : null} />
        <StatCard icon={<MdLocalBar />}    label="Bar Value"         value={money(totalBarValue)}     sub={grandTotal > 0 ? `${((totalBarValue / grandTotal) * 100).toFixed(0)}% of total` : null} />
        <StatCard icon={<MdWarning />}     label="Low Stock Items"   value={lowCount} sub="At or below reorder level" tone={lowCount > 0 ? 'warning' : undefined} />
        <StatCard icon={<MdErrorOutline />} label="Out of Stock"     value={outCount} sub="Nothing in any location" tone={outCount > 0 ? 'danger' : undefined} />
      </div>

      {/* ── Charts ─────────────────────────────────────────────────── */}
      {!noData && grandTotal > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 3fr', gap: 20, marginBottom: 24 }}>
          {/* Value by location */}
          <div style={cardStyle}>
            <CardTitle>Value by Location</CardTitle>
            <div style={{ position: 'relative', height: 190 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={locData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={86}
                    paddingAngle={locData.length > 1 ? 3 : 0}
                    stroke="none"
                    onMouseEnter={(_, i) => setHoverLoc(i)}
                    onMouseLeave={() => setHoverLoc(null)}
                  >
                    {locData.map((d, i) => (
                      <Cell key={d.name} fill={d.color} opacity={hoverLoc === null || hoverLoc === i ? 1 : 0.35} style={{ transition: 'opacity 0.15s', outline: 'none' }} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', textAlign: 'center' }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {hoveredLoc ? hoveredLoc.name : 'Total'}
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: C.textMain, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                  {money(hoveredLoc ? hoveredLoc.value : grandTotal)}
                </div>
                {hoveredLoc && (
                  <div style={{ fontSize: 12, fontWeight: 700, color: C.primary, marginTop: 1 }}>
                    {((hoveredLoc.value / grandTotal) * 100).toFixed(0)}%
                  </div>
                )}
              </div>
            </div>

            <div style={{ marginTop: 12 }}>
              {locData.map((d, i) => {
                const pct = grandTotal > 0 ? (d.value / grandTotal) * 100 : 0;
                return (
                  <div
                    key={d.name}
                    onMouseEnter={() => setHoverLoc(i)}
                    onMouseLeave={() => setHoverLoc(null)}
                    style={{ padding: '8px 10px', margin: '0 -10px', borderRadius: 10, background: hoverLoc === i ? C.bgApp : 'transparent', transition: 'background 0.15s' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ width: 9, height: 9, borderRadius: '50%', background: d.color }} />
                        <span style={{ fontWeight: 600, color: C.textMain }}>{d.name}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                        <span style={{ fontSize: 12, color: C.textMuted, fontVariantNumeric: 'tabular-nums' }}>{money(d.value)}</span>
                        <span style={{ fontWeight: 800, color: C.textMain, minWidth: 34, textAlign: 'right' }}>{Math.round(pct)}%</span>
                      </div>
                    </div>
                    <div style={{ height: 5, borderRadius: 3, background: C.bgApp, marginTop: 6, overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: d.color, borderRadius: 3 }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top items / by category */}
          <div style={cardStyle}>
            <CardTitle
              right={
                <div style={{ display: 'flex', gap: 6 }}>
                  <button onClick={() => setChartView('items')} style={chip(chartView === 'items')}>Top items</button>
                  <button onClick={() => setChartView('category')} style={chip(chartView === 'category')}>By category</button>
                </div>
              }
            >
              {chartView === 'items' ? 'Top 10 Items by Value' : 'Value by Category'}
            </CardTitle>

            {barData.length === 0 ? (
              <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.textMuted, fontSize: 14 }}>
                No stock value to show
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={Math.max(260, barData.length * 34 + 20)}>
                <BarChart data={barData} layout="vertical" margin={{ top: 4, right: 64, bottom: 0, left: 0 }} barCategoryGap="22%">
                  <CartesianGrid strokeDasharray="4 4" stroke={C.border} horizontal={false} />
                  <XAxis type="number" hide domain={[0, 'auto']} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={140}
                    tick={{ fontSize: 12, fill: C.textMain, fontWeight: 500 }}
                    tickFormatter={(v) => truncate(v, 20)}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v) => [money(v), 'Stock value']}
                    labelStyle={{ color: C.textMain, fontWeight: 700, marginBottom: 4 }}
                    contentStyle={{ borderRadius: 12, border: `1px solid ${C.border}`, boxShadow: '0 8px 24px rgba(0,0,0,0.08)', padding: '10px 14px' }}
                    cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }}
                  />
                  <Bar dataKey="value" fill={C.primary} radius={[0, 6, 6, 0]} maxBarSize={22}>
                    <LabelList dataKey="value" position="right" formatter={(v) => money(v)} style={{ fontSize: 11, fontWeight: 700, fill: C.textMuted }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}

      {/* ── Filters ────────────────────────────────────────────────── */}
      <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${C.border}`, padding: '14px 16px', marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
          <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: C.textLight, fontSize: 18 }} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ingredients or categories…" style={{ ...inputStyle, paddingLeft: 38, width: '100%' }} />
        </div>
        <select value={filterLoc} onChange={(e) => setFilterLoc(e.target.value)} style={{ ...inputStyle, width: 160, cursor: 'pointer' }}>
          <option value="">All Locations</option>
          <option value="store">Store</option>
          <option value="kitchen">Kitchen</option>
          <option value="bar">Bar</option>
        </select>
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} style={{ ...inputStyle, width: 180, cursor: 'pointer' }}>
          <option value="">All Categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <div style={{ display: 'flex', gap: 6 }}>
          <button onClick={() => setFilterStatus('all')} style={chip(filterStatus === 'all')}>All ({items.length})</button>
          <button onClick={() => setFilterStatus('low')} style={chip(filterStatus === 'low')}>Low ({lowCount})</button>
          <button onClick={() => setFilterStatus('out')} style={chip(filterStatus === 'out')}>Out ({outCount})</button>
        </div>
      </div>

      {/* ── Table ──────────────────────────────────────────────────── */}
      <div style={{ background: '#fff', borderRadius: 16, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', border: `1px solid ${C.border}`, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 1100, borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: C.bgRow, borderBottom: `1px solid ${C.border}` }}>
                {COLUMNS.map((c, i) => {
                  const active = sort.key === c.key;
                  return (
                    <th
                      key={c.key}
                      onClick={() => toggleSort(c.key)}
                      style={{ padding: '13px 16px', textAlign: c.num ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: active ? C.textMain : C.textMuted, letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', cursor: 'pointer', userSelect: 'none' }}
                    >
                      {c.label}{active ? (sort.dir === 'desc' ? ' ▼' : ' ▲') : ''}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {loading && <tr><td colSpan={10} style={{ padding: 40, textAlign: 'center', color: C.textMuted, fontSize: 14 }}>Loading...</td></tr>}
              {!loading && !error && sorted.length === 0 && (
                <tr><td colSpan={10} style={{ padding: 40, textAlign: 'center', color: C.textMuted, fontSize: 14 }}>No ingredients found</td></tr>
              )}

              {!loading && pageRows.map((row) => (
                <tr key={row.id} style={{ borderBottom: `1px solid ${C.borderSoft}`, background: row.isOut ? C.dangerBg : row.isLow ? C.warningBg : 'transparent' }}>
                  <td style={cell({ fontWeight: 600, color: C.textMain, fontSize: 14 })}>
                    {row.name}
                    {row.isOut && <span style={{ marginLeft: 8, fontSize: 10, background: '#FEE2E2', color: C.danger, padding: '2px 7px', borderRadius: 8, fontWeight: 700 }}>OUT</span>}
                    {!row.isOut && row.isLow && <span style={{ marginLeft: 8, fontSize: 10, background: '#FEF3C7', color: C.warning, padding: '2px 7px', borderRadius: 8, fontWeight: 700 }}>LOW</span>}
                    {row.reorder > 0 && (
                      <div style={{ fontSize: 11, color: C.textLight, fontWeight: 500, marginTop: 2 }}>Reorder at {row.reorder} {row.unit}</div>
                    )}
                  </td>
                  <td style={cell({ color: C.textMuted })}>{row.category_name || '—'}</td>
                  <td style={cell({ color: C.textMain })}>{row.unit}</td>
                  <td style={cell()}>
                    <span style={{ background: C.bgApp, color: C.textMuted, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600, textTransform: 'capitalize' }}>{row.location}</span>
                  </td>
                  <td style={{ ...stockCell(row.store), textAlign: 'right' }}>{row.store.toFixed(3)}</td>
                  <td style={{ ...stockCell(row.kitchen), textAlign: 'right' }}>{row.kitchen.toFixed(3)}</td>
                  <td style={{ ...stockCell(row.bar), textAlign: 'right' }}>{row.bar.toFixed(3)}</td>
                  <td style={cell({ color: C.textMuted, textAlign: 'right' })}>{money(row.cost, 4)}</td>
                  <td style={cell({ fontSize: 14, fontWeight: 700, color: C.textMain, textAlign: 'right' })}>{money(row.totalValue)}</td>
                  <td style={cell()}>
                    <span style={{ background: row.status === 'Active' ? C.primaryLt : C.bgApp, color: row.status === 'Active' ? C.primary : C.textMuted, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>

            {sorted.length > 0 && (
              <tfoot>
                <tr style={{ background: C.bgRow, borderTop: `2px solid ${C.border}` }}>
                  <td colSpan={8} style={{ padding: '14px 16px', fontWeight: 700, fontSize: 13, color: C.textMain }}>
                    Grand Total Stock Value{filtered.length !== items.length ? ' (filtered)' : ''} · {sorted.length} item{sorted.length !== 1 ? 's' : ''}
                  </td>
                  <td style={{ padding: '14px 16px', fontWeight: 800, fontSize: 15, color: C.primary, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {money(filteredTotal)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {sorted.length > PAGE_SIZE && (
          <div style={{ padding: '12px 20px', borderTop: `1px solid ${C.borderSoft}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 12, color: C.textMuted }}>
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, sorted.length)} of {sorted.length}
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button onClick={() => setPage(safePage - 1)} disabled={safePage <= 1} style={{ ...btnGhost, height: 32, padding: '0 12px', fontSize: 12.5, opacity: safePage <= 1 ? 0.5 : 1, cursor: safePage <= 1 ? 'not-allowed' : 'pointer' }}>Previous</button>
              <span style={{ fontSize: 12, fontWeight: 700, color: C.textMain, padding: '0 6px' }}>{safePage} / {pageCount}</span>
              <button onClick={() => setPage(safePage + 1)} disabled={safePage >= pageCount} style={{ ...btnGhost, height: 32, padding: '0 12px', fontSize: 12.5, opacity: safePage >= pageCount ? 0.5 : 1, cursor: safePage >= pageCount ? 'not-allowed' : 'pointer' }}>Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}