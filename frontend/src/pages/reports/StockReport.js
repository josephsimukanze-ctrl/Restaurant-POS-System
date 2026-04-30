import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdRefresh, MdSearch, MdPrint } from 'react-icons/md';
import { openPrint, a4, header, footer } from '../../utils/print';

const API = process.env.REACT_APP_API_URL || '/api';

const LOC_STYLE = {
  store:   { bg: '#dbeafe', color: '#1d4ed8' },
  kitchen: { bg: '#dcfce7', color: '#15803d' },
  bar:     { bg: '#fef3c7', color: '#b45309' },
};

export default function StockReport() {
  const [rows, setRows]       = useState([]);
  const [search, setSearch]   = useState('');
  const [filterLoc, setFilterLoc] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    axios.get(`${API}/inventory`)
      .then(r => setRows(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const filtered = rows.filter(r => {
    const matchSearch = r.name.toLowerCase().includes(search.toLowerCase()) || (r.category_name || '').toLowerCase().includes(search.toLowerCase());
    const matchLoc    = filterLoc ? r.location === filterLoc : true;
    return matchSearch && matchLoc;
  });

  const totalStoreValue   = rows.reduce((s, r) => s + parseFloat(r.store_stock || 0)   * parseFloat(r.avg_cost || 0), 0);
  const totalKitchenValue = rows.reduce((s, r) => s + parseFloat(r.kitchen_stock || 0) * parseFloat(r.avg_cost || 0), 0);
  const totalBarValue     = rows.reduce((s, r) => s + parseFloat(r.bar_stock || 0)     * parseFloat(r.avg_cost || 0), 0);
  const grandTotal        = totalStoreValue + totalKitchenValue + totalBarValue;
  const lowCount          = rows.filter(r => r.reorder_level > 0 && r.store_stock <= r.reorder_level).length;

  const inputStyle = { padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none' };

  const handlePrint = () => {
    const fmt = (v, d=2) => parseFloat(v||0).toFixed(d);
    const filtLabel = filterLoc ? filterLoc.charAt(0).toUpperCase()+filterLoc.slice(1) : 'All Locations';
    const filtTotal = filtered.reduce((s,r) => s+(parseFloat(r.store_stock||0)+parseFloat(r.kitchen_stock||0)+parseFloat(r.bar_stock||0))*parseFloat(r.avg_cost||0),0);
    const tRows = filtered.map((r, i) => {
      const tv = (parseFloat(r.store_stock||0)+parseFloat(r.kitchen_stock||0)+parseFloat(r.bar_stock||0))*parseFloat(r.avg_cost||0);
      const isLow = r.reorder_level > 0 && r.store_stock <= r.reorder_level;
      const isOut = r.store_stock<=0 && r.kitchen_stock<=0 && r.bar_stock<=0;
      return `<tr style="${i%2===1?'background:#fafafa':''}${isOut?';color:#dc2626':isLow?';color:#b45309':''}">
        <td style="font-weight:600">${r.name}${isOut?' ⚠OUT':isLow?' ⚠LOW':''}</td>
        <td>${r.category_name||'—'}</td><td>${r.unit}</td>
        <td style="text-align:right">${fmt(r.store_stock,3)}</td>
        <td style="text-align:right">${fmt(r.kitchen_stock,3)}</td>
        <td style="text-align:right">${fmt(r.bar_stock,3)}</td>
        <td style="text-align:right">$${fmt(r.avg_cost,4)}</td>
        <td style="text-align:right;font-weight:700;color:#4f46e5">$${fmt(tv)}</td>
      </tr>`;
    }).join('');
    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('Stock Report', 'Inventory Snapshot', filtLabel)}
      <div class="stats" style="grid-template-columns:repeat(4,1fr)">
        <div class="stat"><div class="stat-lbl">Total Value</div><div class="stat-val" style="color:#4f46e5">$${fmt(grandTotal)}</div></div>
        <div class="stat"><div class="stat-lbl">Store</div><div class="stat-val" style="color:#1d4ed8">$${fmt(totalStoreValue)}</div></div>
        <div class="stat"><div class="stat-lbl">Kitchen</div><div class="stat-val" style="color:#15803d">$${fmt(totalKitchenValue)}</div></div>
        <div class="stat"><div class="stat-lbl">Bar</div><div class="stat-val" style="color:#b45309">$${fmt(totalBarValue)}</div></div>
      </div>
      <table><thead><tr><th>Ingredient</th><th>Category</th><th>Unit</th><th style="text-align:right">Store</th><th style="text-align:right">Kitchen</th><th style="text-align:right">Bar</th><th style="text-align:right">Avg Cost</th><th style="text-align:right">Total Value</th></tr></thead>
      <tbody>${tRows}</tbody>
      <tfoot><tr class="tot"><td colspan="7">Grand Total (${filtered.length} items)</td><td style="text-align:right;color:#4f46e5">$${fmt(filtTotal)}</td></tr></tfoot>
      </table>${footer()}</body></html>`);
  };

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, position: 'sticky', top: 0, zIndex: 10, background: '#f1f5f9', paddingBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>Stock Report</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={handlePrint} disabled={rows.length===0} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 14, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
            <MdPrint /> Print
          </button>
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#6366f1', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            <MdRefresh /> Refresh
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 28, flexWrap: 'wrap' }}>
        <div style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: '4px solid #6366f1' }}>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#6366f1' }}>${grandTotal.toFixed(2)}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>Total Stock Value</div>
        </div>
        {[
          { label: 'Store Value',   value: totalStoreValue,   color: '#1d4ed8' },
          { label: 'Kitchen Value', value: totalKitchenValue, color: '#15803d' },
          { label: 'Bar Value',     value: totalBarValue,     color: '#b45309' },
        ].map(s => (
          <div key={s.label} style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minWidth: 130 }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: s.color }}>${s.value.toFixed(2)}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{s.label}</div>
          </div>
        ))}
        <div style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minWidth: 130 }}>
          <div style={{ fontSize: 24, fontWeight: 700, color: lowCount > 0 ? '#f59e0b' : '#10b981' }}>{lowCount}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>Low Stock Items</div>
        </div>
        <div style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minWidth: 130 }}>
          <div style={{ fontSize: 24, fontWeight: 700, color: '#374151' }}>{rows.length}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>Total Ingredients</div>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 18 }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search ingredients..." style={{ ...inputStyle, paddingLeft: 36, width: '100%', boxSizing: 'border-box' }} />
        </div>
        <select value={filterLoc} onChange={e => setFilterLoc(e.target.value)} style={{ ...inputStyle, width: 160 }}>
          <option value="">All Locations</option>
          <option value="store">Store</option>
          <option value="kitchen">Kitchen</option>
          <option value="bar">Bar</option>
        </select>
      </div>

      {/* Table */}
      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['Ingredient', 'Category', 'Unit', 'Location', 'Store Stock', 'Kitchen Stock', 'Bar Stock', 'Avg Cost', 'Total Value', 'Status'].map(h => (
                <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={10} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={10} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No ingredients found</td></tr>}
            {filtered.map(row => {
              const totalValue = (parseFloat(row.store_stock || 0) + parseFloat(row.kitchen_stock || 0) + parseFloat(row.bar_stock || 0)) * parseFloat(row.avg_cost || 0);
              const isLow  = row.reorder_level > 0 && row.store_stock <= row.reorder_level;
              const isOut  = row.store_stock <= 0 && row.kitchen_stock <= 0 && row.bar_stock <= 0;
              const ls = LOC_STYLE[row.location] || LOC_STYLE.store;
              return (
                <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9', background: isOut ? '#fff1f2' : isLow ? '#fff7ed' : 'transparent' }}>
                  <td style={{ padding: '12px 16px', fontWeight: 600, color: '#1e293b', fontSize: 14 }}>
                    {row.name}
                    {isOut && <span style={{ marginLeft: 6, fontSize: 10, background: '#fee2e2', color: '#dc2626', padding: '2px 6px', borderRadius: 8, fontWeight: 700 }}>OUT</span>}
                    {!isOut && isLow && <span style={{ marginLeft: 6, fontSize: 10, background: '#fef3c7', color: '#b45309', padding: '2px 6px', borderRadius: 8, fontWeight: 700 }}>LOW</span>}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#64748b' }}>{row.category_name || '—'}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.unit}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ background: ls.bg, color: ls.color, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600, textTransform: 'capitalize' }}>{row.location}</span>
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{parseFloat(row.store_stock || 0).toFixed(3)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{parseFloat(row.kitchen_stock || 0).toFixed(3)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{parseFloat(row.bar_stock || 0).toFixed(3)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>${parseFloat(row.avg_cost || 0).toFixed(4)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 700, color: '#6366f1' }}>${totalValue.toFixed(2)}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ background: row.status === 'Active' ? '#dcfce7' : '#f1f5f9', color: row.status === 'Active' ? '#15803d' : '#64748b', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                      {row.status}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          {filtered.length > 0 && (
            <tfoot>
              <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                <td colSpan={8} style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13, color: '#374151' }}>Grand Total Stock Value</td>
                <td style={{ padding: '12px 16px', fontWeight: 800, fontSize: 15, color: '#6366f1' }}>
                  ${filtered.reduce((s, r) => s + (parseFloat(r.store_stock || 0) + parseFloat(r.kitchen_stock || 0) + parseFloat(r.bar_stock || 0)) * parseFloat(r.avg_cost || 0), 0).toFixed(2)}
                </td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
