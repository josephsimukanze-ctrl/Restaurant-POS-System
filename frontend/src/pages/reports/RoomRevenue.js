import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdRefresh, MdHotel } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

const STATUS_STYLE = {
  checked_in:  { bg: '#dcfce7', color: '#15803d' },
  checked_out: { bg: '#f1f5f9', color: '#64748b' },
  cancelled:   { bg: '#fee2e2', color: '#dc2626' },
};

const inputSt = { padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 13, outline: 'none' };

export default function RoomRevenue() {
  const today = new Date().toISOString().slice(0, 10);
  const [rows, setRows]         = useState([]);
  const [from, setFrom]         = useState(today);
  const [to, setTo]             = useState(today);
  const [cashierId, setCashierId] = useState('');
  const [cashiers, setCashiers] = useState([]);
  const [loading, setLoading]   = useState(true);

  const load = (f = from, t = to, c = cashierId) => {
    setLoading(true);
    const params = [];
    if (f) params.push(`from=${f}`);
    if (t) params.push(`to=${t}`);
    if (c) params.push(`cashier_id=${c}`);
    axios.get(`${API}/reports/room-revenue${params.length ? '?' + params.join('&') : ''}`)
      .then(r => setRows(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    axios.get(`${API}/cash-reports/cashiers`).then(r => setCashiers(r.data)).catch(() => {});
    load();
  }, []); // eslint-disable-line

  useEffect(() => { load(from, to, cashierId); }, [from, to, cashierId]); // eslint-disable-line

  const clear = () => { setFrom(''); setTo(''); setCashierId(''); };

  const totalRevenue   = rows.filter(r => r.status !== 'cancelled').reduce((s, r) => s + parseFloat(r.room_charge || 0), 0);
  const totalNights    = rows.filter(r => r.status !== 'cancelled').reduce((s, r) => s + parseInt(r.num_nights || 0), 0);
  const checkedOut     = rows.filter(r => r.status === 'checked_out').length;
  const checkedIn      = rows.filter(r => r.status === 'checked_in').length;
  const avgRevPerNight = totalNights > 0 ? totalRevenue / totalNights : 0;

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, position: 'sticky', top: 0, zIndex: 10, background: '#f1f5f9', paddingBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>Room Revenue</h2>
        <button onClick={() => load()} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
          <MdRefresh /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', background: '#fff', padding: '12px 16px', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>From:</span>
        <input type="date" value={from} onChange={e => setFrom(e.target.value)} style={inputSt} />
        <span style={{ color: '#94a3b8', fontSize: 13 }}>to</span>
        <input type="date" value={to} onChange={e => setTo(e.target.value)} style={inputSt} />
        <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>Cashier:</span>
        <select value={cashierId} onChange={e => setCashierId(e.target.value)}
          style={{ ...inputSt, minWidth: 180 }}>
          <option value="">All</option>
          {cashiers.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
        </select>
        <button onClick={clear} style={{ padding: '8px 16px', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>Clear</button>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 28, flexWrap: 'wrap' }}>
        {[
          { label: 'Total Revenue',     value: `$${totalRevenue.toFixed(2)}`,   color: '#8b5cf6' },
          { label: 'Total Nights',      value: totalNights,                      color: '#6366f1' },
          { label: 'Avg Revenue/Night', value: `$${avgRevPerNight.toFixed(2)}`, color: '#10b981' },
          { label: 'Checked Out',       value: checkedOut,                       color: '#374151' },
          { label: 'Currently In',      value: checkedIn,                        color: '#3b82f6' },
        ].map(s => (
          <div key={s.label} style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minWidth: 130 }}>
            <div style={{ fontSize: 24, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['Room', 'Type', 'Guest', 'Check In', 'Check Out', 'Nights', 'Rate/Night', 'Room Charge', 'Checked In By', 'Status'].map(h => (
                <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={10} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</td></tr>}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={10} style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                  <MdHotel style={{ fontSize: 40, marginBottom: 8 }} />
                  <div>No bookings in this period</div>
                </td>
              </tr>
            )}
            {rows.map(row => {
              const ss = STATUS_STYLE[row.status] || STATUS_STYLE.checked_out;
              return (
                <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 16px', fontWeight: 700, color: '#1e293b', fontSize: 14 }}>Room {row.room_number}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>{row.room_type || '—'}</td>
                  <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600, color: '#1e293b' }}>{row.guest_name}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#64748b' }}>{row.check_in_date}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#64748b' }}>{row.check_out_date}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151', textAlign: 'center' }}>{row.num_nights}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151' }}>${parseFloat(row.rate_per_night || 0).toFixed(2)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 15, fontWeight: 700, color: '#8b5cf6' }}>${parseFloat(row.room_charge || 0).toFixed(2)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: '#64748b' }}>{row.checked_in_by || '—'}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ background: ss.bg, color: ss.color, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600, textTransform: 'capitalize' }}>
                      {row.status.replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                <td colSpan={5} style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13, color: '#374151' }}>Total</td>
                <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13 }}>{totalNights}</td>
                <td />
                <td style={{ padding: '12px 16px', fontWeight: 800, fontSize: 15, color: '#8b5cf6' }}>${totalRevenue.toFixed(2)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
