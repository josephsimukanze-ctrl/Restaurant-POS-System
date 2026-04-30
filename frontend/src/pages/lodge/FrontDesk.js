import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdAdd, MdRefresh, MdHotel, MdLogout, MdReceipt } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

const STATUS = {
  available:   { bg: '#dcfce7', color: '#15803d', border: '#86efac', label: 'Available' },
  occupied:    { bg: '#fee2e2', color: '#dc2626', border: '#fca5a5', label: 'Occupied'  },
  maintenance: { bg: '#f1f5f9', color: '#64748b', border: '#cbd5e1', label: 'Maintenance' },
};

export default function FrontDesk() {
  const navigate = useNavigate();
  const [rooms, setRooms]       = useState([]);
  const [bookings, setBookings] = useState([]);
  const [filter, setFilter]     = useState('all');
  const [loading, setLoading]   = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [rRes, bRes] = await Promise.all([
        axios.get(`${API}/rooms`),
        axios.get(`${API}/bookings?status=checked_in`),
      ]);
      setRooms(rRes.data);
      setBookings(bRes.data);
    } catch (_) {}
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  // Map bookings to room ids
  const roomBookingMap = {};
  bookings.forEach(b => { roomBookingMap[b.room_id] = b; });

  const filtered = filter === 'all' ? rooms : rooms.filter(r => r.status === filter);

  const handleRoomClick = (room) => {
    const booking = roomBookingMap[room.id];
    if (room.status === 'occupied' && booking) {
      navigate(`/lodge/bill/${booking.id}`);
    } else if (room.status === 'available') {
      navigate(`/lodge/check-in?roomId=${room.id}`);
    }
  };

  const counts = {
    total:       rooms.length,
    available:   rooms.filter(r => r.status === 'available').length,
    occupied:    rooms.filter(r => r.status === 'occupied').length,
    maintenance: rooms.filter(r => r.status === 'maintenance').length,
  };

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>Front Desk</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 14, cursor: 'pointer', color: '#374151' }}>
            <MdRefresh /> Refresh
          </button>
          <button onClick={() => navigate('/lodge/check-in')} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#8b5cf6', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            <MdAdd /> Check In Guest
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
        {[
          { label: 'Total Rooms',  value: counts.total,       color: '#374151' },
          { label: 'Available',    value: counts.available,   color: '#15803d' },
          { label: 'Occupied',     value: counts.occupied,    color: '#dc2626' },
          { label: 'Maintenance',  value: counts.maintenance, color: '#64748b' },
        ].map(s => (
          <div key={s.label} style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minWidth: 120 }}>
            <div style={{ fontSize: 26, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 20, borderBottom: '1px solid #e2e8f0' }}>
        {[['all','All'], ['available','Available'], ['occupied','Occupied'], ['maintenance','Maintenance']].map(([val, label]) => (
          <button key={val} onClick={() => setFilter(val)}
            style={{ padding: '9px 20px', background: 'none', border: 'none', borderBottom: filter === val ? '2px solid #8b5cf6' : '2px solid transparent', color: filter === val ? '#8b5cf6' : '#64748b', fontWeight: filter === val ? 700 : 400, fontSize: 14, cursor: 'pointer' }}>
            {label}
          </button>
        ))}
      </div>

      {loading && <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>Loading rooms...</div>}

      {!loading && rooms.length === 0 && (
        <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
          <MdHotel style={{ fontSize: 48, marginBottom: 12 }} />
          <div style={{ fontSize: 16 }}>No rooms set up yet</div>
          <button onClick={() => navigate('/setup/room-types')} style={{ marginTop: 16, padding: '10px 20px', background: '#8b5cf6', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>
            Set Up Rooms
          </button>
        </div>
      )}

      {/* Room grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16 }}>
        {filtered.map(room => {
          const st      = STATUS[room.status] || STATUS.available;
          const booking = roomBookingMap[room.id];
          const nights  = booking ? Math.max(1, Math.ceil((new Date(booking.check_out_date) - new Date(booking.check_in_date)) / (1000*60*60*24))) : 0;
          const daysIn  = booking ? Math.ceil((Date.now() - new Date(booking.check_in_date)) / (1000*60*60*24)) : 0;

          return (
            <div key={room.id}
              onClick={() => handleRoomClick(room)}
              style={{ background: st.bg, border: `2px solid ${st.border}`, borderRadius: 14, padding: 20, cursor: room.status === 'maintenance' ? 'default' : 'pointer', transition: 'transform 0.1s, box-shadow 0.1s' }}
              onMouseEnter={e => { if (room.status !== 'maintenance') { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 20px rgba(0,0,0,0.12)'; }}}
              onMouseLeave={e => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: st.color }}>Room {room.number}</div>
                <span style={{ fontSize: 11, fontWeight: 700, color: st.color, background: 'rgba(255,255,255,0.6)', padding: '3px 8px', borderRadius: 8 }}>{st.label}</span>
              </div>
              <div style={{ fontSize: 12, color: st.color, marginBottom: 6 }}>
                {room.type_name || 'No type'} · Floor {room.floor}
              </div>
              {room.rate_per_night > 0 && (
                <div style={{ fontSize: 13, fontWeight: 600, color: st.color }}>${parseFloat(room.rate_per_night).toFixed(2)}/night</div>
              )}

              {booking && (
                <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${st.border}` }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: st.color }}>{booking.guest_name}</div>
                  <div style={{ fontSize: 11, color: st.color, marginTop: 2 }}>
                    Day {daysIn} of {nights} · Out: {booking.check_out_date}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button onClick={e => { e.stopPropagation(); navigate(`/lodge/bill/${booking.id}`); }}
                      style={{ flex: 1, padding: '7px', background: 'rgba(255,255,255,0.7)', border: 'none', borderRadius: 7, fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, color: st.color }}>
                      <MdReceipt size={14} /> Bill
                    </button>
                    <button onClick={e => { e.stopPropagation(); navigate(`/lodge/check-out/${booking.id}`); }}
                      style={{ flex: 1, padding: '7px', background: 'rgba(255,255,255,0.7)', border: 'none', borderRadius: 7, fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, color: st.color }}>
                      <MdLogout size={14} /> Check Out
                    </button>
                  </div>
                </div>
              )}

              {room.status === 'available' && (
                <div style={{ marginTop: 12, textAlign: 'center', fontSize: 12, color: st.color, fontWeight: 600 }}>
                  Click to check in
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
