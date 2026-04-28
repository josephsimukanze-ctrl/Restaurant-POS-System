import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdRefresh, MdExpandMore, MdExpandLess } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

export default function ConsumptionView({ location, endpoint, color }) {
  const [rows, setRows]         = useState([]);
  const [date, setDate]         = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading]   = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [breakdown, setBreakdown] = useState({});

  const load = () => {
    setLoading(true);
    axios.get(`${API}/${endpoint}/consumption?date=${date}`)
      .then(r => setRows(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); setExpanded(null); setBreakdown({}); }, [date]);

  const toggleExpand = async (row) => {
    if (expanded === row.id) { setExpanded(null); return; }
    setExpanded(row.id);
    if (!breakdown[row.id]) {
      try {
        const r = await axios.get(`${API}/${endpoint}/consumption/breakdown?ingredient_id=${row.id}&date=${date}`);
        setBreakdown(p => ({ ...p, [row.id]: r.data }));
      } catch (_) {}
    }
  };

  const locationLabel = location.charAt(0).toUpperCase() + location.slice(1);

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#1e293b' }}>{locationLabel} Consumption</h2>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <input type="date" value={date} onChange={e => setDate(e.target.value)}
            style={{ padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, outline: 'none' }} />
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 14, cursor: 'pointer', color: '#374151' }}>
            <MdRefresh /> Refresh
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
        <div style={{ background: '#fff', borderRadius: 10, padding: '16px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <div style={{ fontSize: 24, fontWeight: 700, color }}>{rows.length}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>Ingredients Used</div>
        </div>
        <div style={{ background: '#fff', borderRadius: 10, padding: '16px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <div style={{ fontSize: 24, fontWeight: 700, color: '#f59e0b' }}>{rows.filter(r => r.remaining <= 0).length}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>Out of Stock</div>
        </div>
        <div style={{ background: '#fff', borderRadius: 10, padding: '16px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <div style={{ fontSize: 24, fontWeight: 700, color: '#6366f1' }}>{rows.filter(r => r.remaining > 0 && r.remaining < 1).length}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>Running Low</div>
        </div>
      </div>

      {/* Table */}
      <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['Ingredient', 'Unit', 'Used Today', `${locationLabel} Stock Remaining`, 'Usage Bar', ''].map(h => (
                <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</td></tr>
            )}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No consumption data for {date}</td></tr>
            )}
            {rows.map(row => {
              const total   = (row.used_today || 0) + (row.remaining || 0);
              const usedPct = total > 0 ? Math.min(100, (row.used_today / total) * 100) : 0;
              const isLow   = row.remaining <= 0;
              const isWarn  = !isLow && row.remaining < 2;
              const isOpen  = expanded === row.id;
              const orders  = breakdown[row.id] || [];

              return (
                <React.Fragment key={row.id}>
                  <tr style={{ borderBottom: isOpen ? 'none' : '1px solid #f1f5f9', background: isLow ? '#fff7ed' : 'transparent', cursor: 'pointer' }}
                    onClick={() => toggleExpand(row)}>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: '#1e293b', fontSize: 14 }}>
                      {row.name}
                      {isLow  && <span style={{ marginLeft: 8, fontSize: 11, background: '#fee2e2', color: '#dc2626', padding: '2px 7px', borderRadius: 10, fontWeight: 700 }}>OUT</span>}
                      {isWarn && <span style={{ marginLeft: 8, fontSize: 11, background: '#fef3c7', color: '#b45309', padding: '2px 7px', borderRadius: 10, fontWeight: 700 }}>LOW</span>}
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: 13, color: '#64748b' }}>{row.unit}</td>
                    <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 700, color }}>{(row.used_today || 0).toFixed(3)}</td>
                    <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600, color: isLow ? '#dc2626' : isWarn ? '#d97706' : '#374151' }}>
                      {(row.remaining || 0).toFixed(3)}
                    </td>
                    <td style={{ padding: '12px 16px', width: 140 }}>
                      <div style={{ background: '#f1f5f9', borderRadius: 4, height: 8, overflow: 'hidden' }}>
                        <div style={{ width: `${usedPct}%`, height: '100%', background: color, borderRadius: 4 }} />
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 3 }}>{usedPct.toFixed(0)}% used</div>
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: 20, color: '#64748b' }}>
                      {isOpen ? <MdExpandLess /> : <MdExpandMore />}
                    </td>
                  </tr>

                  {/* Breakdown rows */}
                  {isOpen && (
                    <tr>
                      <td colSpan={6} style={{ padding: '0 16px 12px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                        {orders.length === 0 && <div style={{ padding: '12px 0', color: '#94a3b8', fontSize: 13 }}>Loading...</div>}
                        {orders.map((o, i) => (
                          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 12px', fontSize: 13, borderBottom: i < orders.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                            <span style={{ color: '#374151' }}>
                              <span style={{ fontWeight: 700, color }}>{o.order_number}</span>
                              {' · '}
                              {o.table_number ? `Table ${o.table_number}` : o.guest_name ? `Room — ${o.guest_name}` : ''}
                              {' · '}
                              <span style={{ color: '#64748b' }}>{o.item_name} × {o.order_qty}</span>
                              {' · '}
                              <span style={{ color: '#94a3b8', fontSize: 12 }}>{new Date(o.created_at + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </span>
                            <span style={{ fontWeight: 700, color, minWidth: 80, textAlign: 'right' }}>
                              {parseFloat(o.qty_used).toFixed(3)} {row.unit}
                            </span>
                          </div>
                        ))}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {rows.length > 0 && (
        <div style={{ marginTop: 12, fontSize: 12, color: '#94a3b8', textAlign: 'right' }}>
          Showing consumption for {locationLabel} on {date} · Click an ingredient to see order breakdown
        </div>
      )}
    </div>
  );
}
