import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdRefresh, MdHotel, MdUndo, MdClose, MdCancel } from 'react-icons/md';
import toast from '../../utils/toast';

const API = process.env.REACT_APP_API_URL || '/api';

const STATUS_STYLE = {
  checked_in:  { bg: '#dcfce7', color: '#15803d', label: 'Checked In' },
  checked_out: { bg: '#f1f5f9', color: '#64748b', label: 'Checked Out' },
  cancelled:   { bg: '#fee2e2', color: '#dc2626', label: 'Cancelled' },
  reversed:    { bg: '#fef2f2', color: '#b91c1c', label: 'Reversed' },
};

const inputSt = { padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 13, outline: 'none' };

function ReverseModal({ booking, onReversed, onClose }) {
  const [reason, setReason]     = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw]     = useState(false);
  const [saving, setSaving]     = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) { toast.warning('Reason is required'); return; }
    if (!password)      { toast.warning('Manager password is required'); return; }
    setSaving(true);
    try {
      await axios.post(`${API}/bookings/${booking.id}/reverse`, {
        manager_password: password,
        reason: reason.trim(),
      });
      toast.success(`Booking ${booking.booking_number || ''} reversed`);
      onReversed();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to reverse booking');
    } finally { setSaving(false); }
  };

  const inSt = { width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
  const lblSt = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: 440, boxShadow: '0 24px 64px rgba(0,0,0,0.3)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h3 style={{ margin: 0, color: '#dc2626', fontSize: 17 }}>Reverse Booking</h3>
            <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>
              Room {booking.room_number} · {booking.guest_name} · ${parseFloat(booking.room_charge || 0).toFixed(2)}
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
        </div>

        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 14px', marginBottom: 18, fontSize: 13, color: '#b91c1c' }}>
          ⚠ Reversal removes this booking's revenue from reports. Cannot be undone without a database edit. Requires manager authorisation.
        </div>

        <form onSubmit={submit}>
          <div style={{ marginBottom: 14 }}>
            <label style={lblSt}>Reason for reversal *</label>
            <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3}
              placeholder="e.g. Wrong booking entered, refund issued, double entry..."
              style={{ ...inSt, resize: 'vertical', fontFamily: 'inherit' }} />
          </div>
          <div style={{ marginBottom: 20 }}>
            <label style={lblSt}>Manager Password *</label>
            <div style={{ position: 'relative' }}>
              <input type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                placeholder="Enter manager / administrator password"
                style={{ ...inSt, paddingRight: 56 }} />
              <button type="button" onClick={() => setShowPw(p => !p)}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: 13 }}>
                {showPw ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="submit" disabled={saving}
              style={{ flex: 1, padding: '12px', background: saving ? '#94a3b8' : '#dc2626', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <MdCancel /> {saving ? 'Reversing...' : 'Confirm Reverse'}
            </button>
            <button type="button" onClick={onClose}
              style={{ padding: '12px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>
              Back
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function RoomRevenue() {
  const today = new Date().toISOString().slice(0, 10);
  const [rows, setRows]         = useState([]);
  const [from, setFrom]         = useState(today);
  const [to, setTo]             = useState(today);
  const [cashierId, setCashierId] = useState('');
  const [cashiers, setCashiers] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [reverseTarget, setReverseTarget] = useState(null);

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

  const counted        = rows.filter(r => r.status !== 'cancelled' && r.status !== 'reversed');
  const totalRevenue   = counted.reduce((s, r) => s + parseFloat(r.room_charge || 0), 0);
  const totalNights    = counted.reduce((s, r) => s + parseInt(r.num_nights || 0), 0);
  const checkedOut     = rows.filter(r => r.status === 'checked_out').length;
  const checkedIn      = rows.filter(r => r.status === 'checked_in').length;
  const reversedCount  = rows.filter(r => r.status === 'reversed').length;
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
          ...(reversedCount > 0 ? [{ label: 'Reversed', value: reversedCount, color: '#dc2626' }] : []),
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
              {['Room', 'Type', 'Guest', 'Check In', 'Check Out', 'Nights', 'Rate/Night', 'Room Charge', 'Checked In By', 'Status', ''].map(h => (
                <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={11} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>Loading...</td></tr>}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={11} style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                  <MdHotel style={{ fontSize: 40, marginBottom: 8 }} />
                  <div>No bookings in this period</div>
                </td>
              </tr>
            )}
            {rows.map(row => {
              const ss      = STATUS_STYLE[row.status] || STATUS_STYLE.checked_out;
              const isVoid  = row.status === 'reversed' || row.status === 'cancelled';
              const baseTd  = { padding: '12px 16px' };
              const dimmed  = isVoid ? { opacity: 0.55, textDecoration: 'line-through' } : {};
              return (
                <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9', background: row.status === 'reversed' ? '#fff1f2' : 'transparent' }}>
                  <td style={{ ...baseTd, fontWeight: 700, color: '#1e293b', fontSize: 14, ...dimmed }}>Room {row.room_number}</td>
                  <td style={{ ...baseTd, fontSize: 13, color: '#374151', ...dimmed }}>{row.room_type || '—'}</td>
                  <td style={{ ...baseTd, fontSize: 14, fontWeight: 600, color: '#1e293b', ...dimmed }}>{row.guest_name}</td>
                  <td style={{ ...baseTd, fontSize: 13, color: '#64748b', ...dimmed }}>{row.check_in_date}</td>
                  <td style={{ ...baseTd, fontSize: 13, color: '#64748b', ...dimmed }}>{row.check_out_date}</td>
                  <td style={{ ...baseTd, fontSize: 13, color: '#374151', textAlign: 'center', ...dimmed }}>{row.num_nights}</td>
                  <td style={{ ...baseTd, fontSize: 13, color: '#374151', ...dimmed }}>${parseFloat(row.rate_per_night || 0).toFixed(2)}</td>
                  <td style={{ ...baseTd, fontSize: 15, fontWeight: 700, color: isVoid ? '#94a3b8' : '#8b5cf6', textDecoration: isVoid ? 'line-through' : 'none' }}>${parseFloat(row.room_charge || 0).toFixed(2)}</td>
                  <td style={{ ...baseTd, fontSize: 13, color: '#64748b', ...dimmed }}>{row.checked_in_by || '—'}</td>
                  <td style={baseTd}>
                    <span style={{ background: ss.bg, color: ss.color, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                      {ss.label}
                    </span>
                  </td>
                  <td style={baseTd}>
                    {row.status === 'checked_out' && (
                      <button onClick={() => setReverseTarget(row)}
                        title="Reverse this booking (manager password required)"
                        style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: '1px solid #fca5a5', color: '#dc2626', borderRadius: 7, padding: '5px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                        <MdUndo size={14} /> Reverse
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                <td colSpan={5} style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13, color: '#374151' }}>Total{reversedCount > 0 ? ' (excludes reversed/cancelled)' : ''}</td>
                <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13 }}>{totalNights}</td>
                <td />
                <td style={{ padding: '12px 16px', fontWeight: 800, fontSize: 15, color: '#8b5cf6' }}>${totalRevenue.toFixed(2)}</td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {reverseTarget && (
        <ReverseModal
          booking={reverseTarget}
          onClose={() => setReverseTarget(null)}
          onReversed={() => { setReverseTarget(null); load(); }}
        />
      )}
    </div>
  );
}
