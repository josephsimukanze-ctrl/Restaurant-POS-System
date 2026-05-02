import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { MdRefresh, MdPrint } from 'react-icons/md';
import { openPrint, a4, header, footer } from '../../utils/print';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';

function getDefaults() {
  const to   = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return { from, to };
}

export default function ProfitReport() {
  const { t } = useLanguage();
  const [rows, setRows]   = useState([]);
  const [range, setRange] = useState(getDefaults());
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    axios.get(`${API}/reports/profit?from=${range.from}&to=${range.to}`)
      .then(r => setRows(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const totalRevenue  = rows.reduce((s, r) => s + parseFloat(r.revenue || 0), 0);
  const totalCost     = rows.reduce((s, r) => s + parseFloat(r.ingredient_cost || 0), 0);
  const totalCashDiff = rows.reduce((s, r) => s + parseFloat(r.cash_difference || 0), 0);
  const totalStockVar = rows.reduce((s, r) => s + parseFloat(r.stock_variance_value || 0), 0);
  const totalPVExp    = rows.reduce((s, r) => s + parseFloat(r.pv_expenses || 0), 0);
  const totalGross    = totalRevenue - totalCost + totalCashDiff + totalStockVar;
  const totalProfit   = totalGross - totalPVExp;
  const margin        = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

  const chartData = [...rows].reverse().map(r => {
    const rev    = parseFloat(r.revenue || 0);
    const cost   = parseFloat(r.ingredient_cost || 0);
    const cashD  = parseFloat(r.cash_difference || 0);
    const stockV = parseFloat(r.stock_variance_value || 0);
    const pvExp  = parseFloat(r.pv_expenses || 0);
    return {
      date:       new Date(r.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      revenue:    rev,
      cost:       cost,
      net_profit: rev - cost + cashD + stockV - pvExp,
    };
  });

  const marginColor = margin >= 60 ? '#10b981' : margin >= 40 ? '#f59e0b' : '#ef4444';

  const handlePrint = () => {
    const fmt = v => parseFloat(v || 0).toFixed(2);
    const tRows = rows.map((r, i) => {
      const rev = parseFloat(r.revenue||0), cost = parseFloat(r.ingredient_cost||0);
      const cashD = parseFloat(r.cash_difference||0), stockV = parseFloat(r.stock_variance_value||0);
      const pvExp = parseFloat(r.pv_expenses||0);
      const gross = rev - cost + cashD + stockV, profit = gross - pvExp, mgn = rev > 0 ? (profit/rev*100) : 0;
      return `<tr style="${i%2===1?'background:#fafafa':''}">
        <td>${new Date(r.date).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}</td>
        <td style="text-align:right;color:#2563eb">$${fmt(rev)}</td>
        <td style="text-align:right;color:#dc2626">$${fmt(cost)}</td>
        <td style="text-align:right;font-weight:700;color:${profit>=0?'#16a34a':'#dc2626'}">$${fmt(profit)}</td>
        <td style="text-align:right;font-weight:700">${mgn.toFixed(1)}%</td>
      </tr>`;
    }).join('');
    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('Profit Report', 'Reports', `${range.from} — ${range.to}`)}
      <div class="stats" style="grid-template-columns:repeat(4,1fr)">
        <div class="stat"><div class="stat-lbl">Total Revenue</div><div class="stat-val" style="color:#2563eb">$${fmt(totalRevenue)}</div></div>
        <div class="stat"><div class="stat-lbl">Ingredient Cost</div><div class="stat-val" style="color:#dc2626">$${fmt(totalCost)}</div></div>
        <div class="stat"><div class="stat-lbl">Gross Profit</div><div class="stat-val" style="color:${totalProfit>=0?'#16a34a':'#dc2626'}">$${fmt(totalProfit)}</div></div>
        <div class="stat"><div class="stat-lbl">Gross Margin</div><div class="stat-val" style="color:${marginColor}">${margin.toFixed(1)}%</div></div>
      </div>
      <table><thead><tr><th>Date</th><th style="text-align:right">Revenue</th><th style="text-align:right">Cost</th><th style="text-align:right">Profit</th><th style="text-align:right">Margin</th></tr></thead>
      <tbody>${tRows}</tbody>
      <tfoot><tr class="tot"><td>Total</td><td style="text-align:right;color:#2563eb">$${fmt(totalRevenue)}</td><td style="text-align:right;color:#dc2626">$${fmt(totalCost)}</td><td style="text-align:right;color:${totalProfit>=0?'#16a34a':'#dc2626'}">$${fmt(totalProfit)}</td><td style="text-align:right">${margin.toFixed(1)}%</td></tr></tfoot>
      </table>${footer()}</body></html>`);
  };

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, position: 'sticky', top: 0, zIndex: 10, background: '#f1f5f9', paddingBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>{t('Profit Report')}</h2>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <input type="date" value={range.from} onChange={e => setRange(p => ({ ...p, from: e.target.value }))}
            style={{ padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 13, outline: 'none' }} />
          <span style={{ color: '#64748b', fontSize: 13 }}>to</span>
          <input type="date" value={range.to} onChange={e => setRange(p => ({ ...p, to: e.target.value }))}
            style={{ padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 13, outline: 'none' }} />
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, padding: '8px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <MdRefresh /> {t('Apply')}
          </button>
          <button onClick={handlePrint} disabled={rows.length === 0} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
            <MdPrint /> {t('Print')}
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 28, flexWrap: 'wrap' }}>
        <div style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: '4px solid #3b82f6', minWidth: 140 }}>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#3b82f6' }}>${totalRevenue.toFixed(2)}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>{t('Total Revenue')}</div>
        </div>
        <div style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: '4px solid #ef4444', minWidth: 140 }}>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#ef4444' }}>${totalCost.toFixed(2)}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>{t('Ingredient Cost')}</div>
        </div>
        <div style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: `4px solid ${totalGross >= 0 ? '#10b981' : '#ef4444'}`, minWidth: 140 }}>
          <div style={{ fontSize: 22, fontWeight: 700, color: totalGross >= 0 ? '#10b981' : '#ef4444' }}>${totalGross.toFixed(2)}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>{t('Gross Profit')}</div>
        </div>
        <div style={{ background: totalProfit >= 0 ? '#f0fdf4' : '#fef2f2', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: `4px solid ${totalProfit >= 0 ? '#10b981' : '#ef4444'}`, minWidth: 140 }}>
          <div style={{ fontSize: 22, fontWeight: 800, color: totalProfit >= 0 ? '#15803d' : '#dc2626' }}>${totalProfit.toFixed(2)}</div>
          <div style={{ fontSize: 12, color: '#64748b', fontWeight: 700 }}>{t('Net Profit')}</div>
        </div>
        <div style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: `4px solid ${marginColor}`, minWidth: 140 }}>
          <div style={{ fontSize: 22, fontWeight: 700, color: marginColor }}>{margin.toFixed(1)}%</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>{t('Net Margin')}</div>
          <div style={{ fontSize: 11, color: marginColor, marginTop: 2 }}>{margin >= 60 ? 'Excellent' : margin >= 40 ? 'Good' : 'Low'}</div>
        </div>
      </div>

      {/* Chart */}
      {chartData.length > 0 && (
        <div style={{ background: '#fff', borderRadius: 12, padding: '20px 24px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#374151', marginBottom: 16 }}>{t('Revenue vs Cost vs Profit')}</div>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={chartData} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={v => `$${v}`} />
              <Tooltip formatter={(v, name) => [`$${parseFloat(v).toFixed(2)}`, name.charAt(0).toUpperCase() + name.slice(1)]} />
              <Legend />
              <Bar dataKey="revenue"    fill="#3b82f6" radius={[3, 3, 0, 0]} name={t('Revenue')} />
              <Bar dataKey="cost"       fill="#ef4444" radius={[3, 3, 0, 0]} name={t('COGS')} />
              <Bar dataKey="net_profit" fill="#10b981" radius={[3, 3, 0, 0]} name={t('Net Profit')} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Table */}
      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {[t('Date'), t('Revenue'), 'Ingredient Cost', 'Cash Diff', 'Stock Variance', 'Gross Profit', 'PV Expenses', t('Net Profit'), t('Margin')].map(h => (
                <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('Loading...')}</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No data in this period')}</td></tr>}
            {rows.map(row => {
              const rev    = parseFloat(row.revenue || 0);
              const cost   = parseFloat(row.ingredient_cost || 0);
              const cashD  = parseFloat(row.cash_difference || 0);
              const stockV = parseFloat(row.stock_variance_value || 0);
              const pvExp  = parseFloat(row.pv_expenses || 0);
              const gross  = rev - cost + cashD + stockV;
              const profit = gross - pvExp;
              const mgn    = rev > 0 ? (profit / rev) * 100 : 0;
              const mgnColor = mgn >= 60 ? '#10b981' : mgn >= 40 ? '#f59e0b' : '#ef4444';
              return (
                <tr key={row.date} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600, color: '#1e293b' }}>
                    {new Date(row.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600, color: '#3b82f6' }}>${rev.toFixed(2)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 14, color: '#ef4444' }}>${cost.toFixed(2)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: cashD >= 0 ? '#15803d' : '#dc2626', fontWeight: 600 }}>{cashD !== 0 ? `${cashD >= 0 ? '+' : ''}$${cashD.toFixed(2)}` : '—'}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: stockV >= 0 ? '#15803d' : '#dc2626', fontWeight: 600 }}>{stockV !== 0 ? `${stockV >= 0 ? '+' : ''}$${stockV.toFixed(2)}` : '—'}</td>
                  <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600, color: '#10b981' }}>${gross.toFixed(2)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#ef4444' }}>{pvExp > 0 ? `$${pvExp.toFixed(2)}` : '—'}</td>
                  <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 800, color: profit >= 0 ? '#15803d' : '#dc2626' }}>${profit.toFixed(2)}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ flex: 1, background: '#f1f5f9', borderRadius: 4, height: 8 }}>
                        <div style={{ width: `${Math.max(0, Math.min(100, mgn))}%`, height: '100%', background: mgnColor, borderRadius: 4 }} />
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 700, color: mgnColor, minWidth: 40 }}>{mgn.toFixed(1)}%</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13 }}>{t('Total')}</td>
                <td style={{ padding: '12px 16px', fontWeight: 800, fontSize: 14, color: '#3b82f6' }}>${totalRevenue.toFixed(2)}</td>
                <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 14, color: '#ef4444' }}>${totalCost.toFixed(2)}</td>
                <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13, color: totalCashDiff >= 0 ? '#15803d' : '#dc2626' }}>{totalCashDiff !== 0 ? `${totalCashDiff >= 0 ? '+' : ''}$${totalCashDiff.toFixed(2)}` : '—'}</td>
                <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13, color: totalStockVar >= 0 ? '#15803d' : '#dc2626' }}>{totalStockVar !== 0 ? `${totalStockVar >= 0 ? '+' : ''}$${totalStockVar.toFixed(2)}` : '—'}</td>
                <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 14, color: '#10b981' }}>${totalGross.toFixed(2)}</td>
                <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13, color: '#ef4444' }}>{totalPVExp > 0 ? `$${totalPVExp.toFixed(2)}` : '—'}</td>
                <td style={{ padding: '12px 16px', fontWeight: 800, fontSize: 15, color: totalProfit >= 0 ? '#15803d' : '#dc2626' }}>${totalProfit.toFixed(2)}</td>
                <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13, color: marginColor }}>{margin.toFixed(1)}%</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
