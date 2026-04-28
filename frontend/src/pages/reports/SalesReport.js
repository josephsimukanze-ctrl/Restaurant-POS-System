import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { MdRefresh, MdExpandMore, MdExpandLess } from 'react-icons/md';
import { useAuth } from '../../context/AuthContext';

const API = process.env.REACT_APP_API_URL || '/api';

const todayStr = new Date().toISOString().slice(0, 10);

function getDefaults() {
  const to   = todayStr;
  const from = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return { from, to };
}

// ── Daily Summary Tab ──────────────────────────────────────────────────────────
function DailySummaryTab() {
  const [rows, setRows]       = useState([]);
  const [range, setRange]     = useState(getDefaults());
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    axios.get(`${API}/reports/sales?from=${range.from}&to=${range.to}`)
      .then(r => setRows(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [range.from, range.to]);

  useEffect(() => { load(); }, []);

  const totalSales  = rows.reduce((s, r) => s + parseFloat(r.total_sales || 0), 0);
  const totalOrders = rows.reduce((s, r) => s + parseInt(r.order_count || 0), 0);
  const avgPerDay   = rows.length > 0 ? totalSales / rows.length : 0;
  const bestDay     = rows.reduce((best, r) => parseFloat(r.total_sales) > parseFloat(best?.total_sales || 0) ? r : best, null);

  const chartData = [...rows].reverse().map(r => ({
    date:  new Date(r.date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    sales: parseFloat(r.total_sales || 0),
  }));

  const inputStyle = { padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, outline: 'none' };

  return (
    <>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 24, flexWrap: 'wrap' }}>
        <input type="date" value={range.from} onChange={e => setRange(p => ({ ...p, from: e.target.value }))} style={inputStyle} />
        <span style={{ color: '#64748b', fontSize: 13 }}>to</span>
        <input type="date" value={range.to} onChange={e => setRange(p => ({ ...p, to: e.target.value }))} style={inputStyle} />
        <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
          <MdRefresh /> Apply
        </button>
      </div>

      <div style={{ display: 'flex', gap: 16, marginBottom: 28, flexWrap: 'wrap' }}>
        {[
          { label: 'Total Sales',   value: `$${totalSales.toFixed(2)}`,  color: '#3b82f6' },
          { label: 'Total Orders',  value: totalOrders,                   color: '#6366f1' },
          { label: 'Avg Per Day',   value: `$${avgPerDay.toFixed(2)}`,   color: '#10b981' },
          { label: 'Days Recorded', value: rows.length,                   color: '#374151' },
          { label: 'Best Day',      value: bestDay ? `$${parseFloat(bestDay.total_sales).toFixed(2)}` : '—', color: '#f59e0b' },
        ].map(s => (
          <div key={s.label} style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minWidth: 130 }}>
            <div style={{ fontSize: 22, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{s.label}</div>
            {s.label === 'Best Day' && bestDay && <div style={{ fontSize: 11, color: '#94a3b8' }}>{bestDay.date}</div>}
          </div>
        ))}
      </div>

      {chartData.length > 0 && (
        <div style={{ background: '#fff', borderRadius: 12, padding: '20px 24px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#374151', marginBottom: 16 }}>Daily Sales</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={v => `$${v}`} />
              <Tooltip formatter={(v) => [`$${parseFloat(v).toFixed(2)}`, 'Sales']} />
              <Bar dataKey="sales" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['Date', 'Orders', 'Total Sales', 'Avg Order Value'].map(h => (
                <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={4} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={4} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No sales in this period</td></tr>}
            {rows.map(row => {
              const avg    = parseFloat(row.order_count) > 0 ? parseFloat(row.total_sales) / parseInt(row.order_count) : 0;
              const isBest = bestDay?.date === row.date;
              return (
                <tr key={row.date} style={{ borderBottom: '1px solid #f1f5f9', background: isBest ? '#fefce8' : 'transparent' }}>
                  <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600, color: '#1e293b' }}>
                    {new Date(row.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
                    {isBest && <span style={{ marginLeft: 8, fontSize: 10, background: '#fef3c7', color: '#b45309', padding: '2px 6px', borderRadius: 8, fontWeight: 700 }}>BEST</span>}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 14, color: '#374151' }}>{row.order_count}</td>
                  <td style={{ padding: '12px 16px', fontSize: 15, fontWeight: 700, color: '#3b82f6' }}>${parseFloat(row.total_sales).toFixed(2)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>${avg.toFixed(2)}</td>
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13, color: '#374151' }}>Total</td>
                <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13 }}>{totalOrders}</td>
                <td style={{ padding: '12px 16px', fontWeight: 800, fontSize: 15, color: '#3b82f6' }}>${totalSales.toFixed(2)}</td>
                <td style={{ padding: '12px 16px', fontWeight: 600, fontSize: 13 }}>${totalOrders > 0 ? (totalSales / totalOrders).toFixed(2) : '0.00'}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  );
}

// ── Transactions Tab ──────────────────────────────────────────────────────────
function TransactionsTab() {
  const { user } = useAuth();
  const [rows, setRows]         = useState([]);
  const [loading, setLoading]   = useState(false);
  const [from, setFrom]         = useState(todayStr);
  const [to, setTo]             = useState(todayStr);
  const [expanded, setExpanded] = useState(null);
  const [items, setItems]       = useState({});
  const [reversing, setReversing] = useState(null);

  const canReverse = user && (user.role === 'Administrator' || user.role === 'Manager');

  const load = () => {
    setLoading(true);
    axios.get(`${API}/reports/transactions?from=${from}&to=${to}`)
      .then(r => setRows(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const toggleExpand = async (orderId) => {
    if (expanded === orderId) { setExpanded(null); return; }
    setExpanded(orderId);
    if (!items[orderId]) {
      try {
        const r = await axios.get(`${API}/orders/${orderId}`);
        setItems(p => ({ ...p, [orderId]: r.data.items || [] }));
      } catch (_) {}
    }
  };

  const handleReverse = async (order) => {
    if (!window.confirm(`Reverse order ${order.order_number}? This will restore all stock deductions and remove the payment record.`)) return;
    setReversing(order.id);
    try {
      await axios.post(`${API}/orders/${order.id}/reverse`);
      load();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to reverse order.');
    } finally {
      setReversing(null);
    }
  };

  const closedRows    = rows.filter(r => r.status === 'closed');
  const totalRevenue  = closedRows.reduce((s, r) => s + parseFloat(r.total_amount || 0), 0);
  const inputStyle    = { padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, outline: 'none' };

  return (
    <>
      {/* Filter bar */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 20, flexWrap: 'wrap' }}>
        <input type="date" value={from} onChange={e => setFrom(e.target.value)} style={inputStyle} />
        <span style={{ color: '#64748b', fontSize: 13 }}>to</span>
        <input type="date" value={to} onChange={e => setTo(e.target.value)} style={inputStyle} />
        <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
          <MdRefresh /> Apply
        </button>
      </div>

      {/* Summary */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
        {[
          { label: 'Closed Orders',   value: closedRows.length,           color: '#3b82f6' },
          { label: 'Total Revenue',   value: `$${totalRevenue.toFixed(2)}`, color: '#10b981' },
          { label: 'Reversed Orders', value: rows.filter(r => r.status === 'reversed').length, color: '#ef4444' },
        ].map(s => (
          <div key={s.label} style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minWidth: 140 }}>
            <div style={{ fontSize: 22, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#1e293b' }}>
              {['Order #', 'Date & Time', 'Type', 'Table / Room', 'Items', 'Total', 'Status', 'Cashier', ''].map(h => (
                <th key={h} style={{ padding: '11px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={9} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={9} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No transactions found for this period.</td></tr>}
            {rows.map((row, i) => {
              const isOpen     = expanded === row.id;
              const isReversed = row.status === 'reversed';
              const orderItems = items[row.id] || [];
              return (
                <React.Fragment key={row.id}>
                  <tr
                    onClick={() => toggleExpand(row.id)}
                    style={{ background: isReversed ? '#fff1f2' : i % 2 === 0 ? '#fff' : '#f8fafc', borderBottom: isOpen ? 'none' : '1px solid #f1f5f9', cursor: 'pointer' }}
                  >
                    <td style={{ padding: '11px 14px', fontWeight: 700, color: '#1e293b' }}>{row.order_number}</td>
                    <td style={{ padding: '11px 14px', color: '#475569', whiteSpace: 'nowrap' }}>
                      <div>{new Date(row.created_at + 'Z').toLocaleDateString()}</div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>{new Date(row.created_at + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                    </td>
                    <td style={{ padding: '11px 14px', color: '#64748b', textTransform: 'capitalize' }}>{row.type?.replace('_', ' ')}</td>
                    <td style={{ padding: '11px 14px', color: '#374151' }}>
                      {row.table_number ? `Table ${row.table_number}` : row.guest_name ? row.guest_name : '—'}
                    </td>
                    <td style={{ padding: '11px 14px', color: '#64748b' }}>{row.item_count}</td>
                    <td style={{ padding: '11px 14px', fontWeight: 700, color: isReversed ? '#94a3b8' : '#10b981' }}>
                      <span style={{ textDecoration: isReversed ? 'line-through' : 'none' }}>${parseFloat(row.total_amount || 0).toFixed(2)}</span>
                    </td>
                    <td style={{ padding: '11px 14px' }}>
                      <span style={{
                        background: isReversed ? '#fee2e2' : '#dcfce7',
                        color:      isReversed ? '#dc2626' : '#16a34a',
                        padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700
                      }}>
                        {isReversed ? 'Reversed' : 'Closed'}
                      </span>
                    </td>
                    <td style={{ padding: '11px 14px', color: '#64748b', fontSize: 12 }}>{row.cashier_name || '—'}</td>
                    <td style={{ padding: '11px 14px', fontSize: 18, color: '#64748b' }}>
                      {isOpen ? <MdExpandLess /> : <MdExpandMore />}
                    </td>
                  </tr>

                  {/* Expanded items */}
                  {isOpen && (
                    <tr>
                      <td colSpan={9} style={{ padding: 0, background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                        <div style={{ padding: '12px 24px' }}>
                          {orderItems.length === 0 && <div style={{ color: '#94a3b8', fontSize: 13, padding: '8px 0' }}>Loading items...</div>}
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                            <thead>
                              <tr>
                                {['Item', 'Qty', 'Unit Price', 'Modifiers', 'Line Total'].map(h => (
                                  <th key={h} style={{ padding: '6px 10px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {orderItems.map(item => (
                                <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                  <td style={{ padding: '7px 10px', fontWeight: 600, color: '#1e293b' }}>{item.item_name}</td>
                                  <td style={{ padding: '7px 10px', color: '#374151' }}>{item.qty}</td>
                                  <td style={{ padding: '7px 10px', color: '#374151' }}>${parseFloat(item.unit_price || 0).toFixed(2)}</td>
                                  <td style={{ padding: '7px 10px', color: '#f59e0b', fontSize: 12 }}>{item.modifier_summary || '—'}</td>
                                  <td style={{ padding: '7px 10px', fontWeight: 700, color: '#3b82f6' }}>${parseFloat(item.line_total || 0).toFixed(2)}</td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot>
                              <tr style={{ background: '#f1f5f9' }}>
                                <td colSpan={4} style={{ padding: '8px 10px', fontWeight: 700, fontSize: 12, color: '#374151' }}>Order Total</td>
                                <td style={{ padding: '8px 10px', fontWeight: 800, color: '#10b981' }}>${parseFloat(row.total_amount || 0).toFixed(2)}</td>
                              </tr>
                            </tfoot>
                          </table>

                          {/* Reverse button */}
                          {canReverse && !isReversed && (
                            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
                              <button
                                onClick={(e) => { e.stopPropagation(); handleReverse(row); }}
                                disabled={reversing === row.id}
                                style={{ background: reversing === row.id ? '#94a3b8' : '#ef4444', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 18px', fontSize: 13, fontWeight: 700, cursor: reversing === row.id ? 'not-allowed' : 'pointer' }}
                              >
                                {reversing === row.id ? 'Reversing…' : 'Reverse Order'}
                              </button>
                            </div>
                          )}
                          {isReversed && (
                            <div style={{ marginTop: 10, fontSize: 12, color: '#ef4444', fontWeight: 600, textAlign: 'right' }}>
                              ✕ This order has been reversed
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ── Main SalesReport Page ─────────────────────────────────────────────────────
export default function SalesReport() {
  const [tab, setTab] = useState('summary');

  const tabStyle = (active) => ({
    padding: '9px 20px', fontSize: 14, fontWeight: 600, cursor: 'pointer', border: 'none',
    borderBottom: active ? '2px solid #3b82f6' : '2px solid transparent',
    background: 'none', color: active ? '#3b82f6' : '#64748b',
  });

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#1e293b' }}>Sales Report</h2>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', marginBottom: 24 }}>
        <button style={tabStyle(tab === 'summary')}      onClick={() => setTab('summary')}>Daily Summary</button>
        <button style={tabStyle(tab === 'transactions')} onClick={() => setTab('transactions')}>Transactions</button>
      </div>

      {tab === 'summary'      && <DailySummaryTab />}
      {tab === 'transactions' && <TransactionsTab />}
    </div>
  );
}
