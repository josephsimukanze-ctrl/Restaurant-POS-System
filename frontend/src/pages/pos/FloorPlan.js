import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdRefresh, MdTableRestaurant, MdAdd } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

const STATUS_STYLE = {
  available: { bg: '#22c55e', label: '#fff', border: '#16a34a' },
  occupied:  { bg: '#ef4444', label: '#fff', border: '#dc2626' },
  reserved:  { bg: '#f59e0b', label: '#fff', border: '#d97706' },
};

export default function FloorPlan() {
  const navigate = useNavigate();
  const [tables, setTables]   = useState([]);
  const [orders, setOrders]   = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [tRes, oRes] = await Promise.all([
        axios.get(`${API}/tables`),
        axios.get(`${API}/orders?status=open`),
      ]);
      setTables(tRes.data);
      setOrders(oRes.data);
    } catch (_) {}
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  // Map open orders to table ids
  const tableOrderMap = {};
  orders.forEach(o => { if (o.table_id) tableOrderMap[o.table_id] = o; });

  const handleTableClick = (table) => {
    if (table.status === 'occupied') {
      const order = tableOrderMap[table.id];
      if (order) navigate(`/pos/billing/${order.id}`);
    } else {
      navigate(`/pos/order/${table.id}`);
    }
  };

  const CANVAS_W = 800;
  const CANVAS_H = 500;

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#1e293b' }}>Floor Plan</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', color: '#374151', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 16px', fontSize: 14, cursor: 'pointer' }}>
            <MdRefresh /> Refresh
          </button>
          <button onClick={() => navigate('/pos/order/room')} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#8b5cf6', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            <MdAdd /> Room Service
          </button>
        </div>
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: 20, marginBottom: 16 }}>
        {Object.entries(STATUS_STYLE).map(([s, style]) => (
          <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 14, height: 14, borderRadius: 3, background: style.bg }} />
            <span style={{ fontSize: 13, color: '#374151', textTransform: 'capitalize' }}>{s}</span>
          </div>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 14, height: 14, borderRadius: 3, background: '#fff', border: '2px solid #94a3b8' }} />
          <span style={{ fontSize: 13, color: '#374151' }}>Click available → New order</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 14, height: 14, borderRadius: 3, background: '#ef4444' }} />
          <span style={{ fontSize: 13, color: '#374151' }}>Click occupied → View bill</span>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>Loading floor plan...</div>
      ) : tables.length === 0 ? (
        <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
          <MdTableRestaurant style={{ fontSize: 48, marginBottom: 12 }} />
          <div style={{ fontSize: 16 }}>No tables set up yet</div>
          <button onClick={() => navigate('/setup/tables')} style={{ marginTop: 16, padding: '10px 20px', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>
            Set Up Tables
          </button>
        </div>
      ) : (
        <div style={{ background: '#fff', border: '2px solid #e2e8f0', borderRadius: 12, position: 'relative', width: '100%', minHeight: CANVAS_H, backgroundImage: 'radial-gradient(circle, #e2e8f0 1px, transparent 1px)', backgroundSize: '24px 24px', overflow: 'hidden' }}>
          {tables.map(table => {
            const st = STATUS_STYLE[table.status] || STATUS_STYLE.available;
            const w  = table.width  || 80;
            const h  = table.height || 80;
            const order = tableOrderMap[table.id];
            const isCircle = table.shape === 'circle';

            return (
              <div
                key={table.id}
                onClick={() => handleTableClick(table)}
                title={table.status === 'occupied' ? 'Click to view bill' : 'Click to start order'}
                style={{
                  position: 'absolute',
                  left: table.x_pos || 0,
                  top:  table.y_pos || 0,
                  width: w, height: h,
                  background: st.bg,
                  border: `2px solid ${st.border}`,
                  borderRadius: isCircle ? '50%' : 10,
                  display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer',
                  color: st.label,
                  fontWeight: 700,
                  userSelect: 'none',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                  transition: 'transform 0.1s, box-shadow 0.1s',
                }}
                onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.05)'; e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.2)'; }}
                onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)';    e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.15)'; }}
              >
                <div style={{ fontSize: 16 }}>{table.number}</div>
                <div style={{ fontSize: 10, opacity: 0.9 }}>{table.capacity} seats</div>
                {order && (
                  <div style={{ fontSize: 10, background: 'rgba(0,0,0,0.2)', borderRadius: 4, padding: '1px 6px', marginTop: 2 }}>
                    ${parseFloat(order.total_amount || 0).toFixed(2)}
                  </div>
                )}
                {table.name && (
                  <div style={{ fontSize: 9, opacity: 0.8, marginTop: 1 }}>{table.name}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Summary bar */}
      <div style={{ display: 'flex', gap: 20, marginTop: 16 }}>
        {[
          { label: 'Total Tables', value: tables.length, color: '#374151' },
          { label: 'Available',    value: tables.filter(t => t.status === 'available').length, color: '#22c55e' },
          { label: 'Occupied',     value: tables.filter(t => t.status === 'occupied').length,  color: '#ef4444' },
          { label: 'Reserved',     value: tables.filter(t => t.status === 'reserved').length,  color: '#f59e0b' },
          { label: 'Open Orders',  value: orders.length, color: '#3b82f6' },
        ].map(s => (
          <div key={s.label} style={{ background: '#fff', borderRadius: 8, padding: '10px 16px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{s.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
