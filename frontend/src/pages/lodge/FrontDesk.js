import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdAdd, MdRefresh, MdHotel, MdLogout, MdReceipt, MdDateRange, MdClose } from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';

const STATUS = {
  available:   { bg: '#dcfce7', color: '#15803d', border: '#86efac', label: 'Available' },
  occupied:    { bg: '#fee2e2', color: '#dc2626', border: '#fca5a5', label: 'Occupied'  },
  maintenance: { bg: '#f1f5f9', color: '#64748b', border: '#cbd5e1', label: 'Maintenance' },
};

function ExtendModal({ booking, onDone, onClose }) {
  const { t } = useLanguage();
  const API = process.env.REACT_APP_API_URL || '/api';
  const [nights, setNights]       = useState('1');
  const [amountPaid, setAmountPaid] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [saving, setSaving]       = useState(false);
  const rate  = parseFloat(booking.rate_per_night || 0);
  const extra = parseInt(nights) || 0;
  const inputSt = { width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };

  const save = async () => {
    if (extra < 1) return;
    setSaving(true);
    try {
      await axios.patch(`${API}/bookings/${booking.id}/extend`, { extra_nights: extra });
      const paid = parseFloat(amountPaid);
      if (paid > 0) {
        await axios.post(`${API}/payments`, { booking_id: booking.id, amount: paid, method: payMethod, notes: 'Extension payment' });
      }
      toast.success(`Stay extended by ${extra} night${extra !== 1 ? 's' : ''}`);
      onDone();
    } catch (err) { toast.error(err.response?.data?.error || 'Error');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div style={{ background: '#fff', borderRadius: 14, padding: 28, width: 400, boxShadow: '0 24px 64px rgba(0,0,0,0.25)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h3 style={{ margin: 0, color: '#0d1b4b', fontSize: 16 }}>{t('Extend Stay')} — {booking.guest_name}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
        </div>
        <div style={{ background: '#f8fafc', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 13, color: '#374151' }}>
          {t('Current checkout:')} <strong>{booking.check_out_date}</strong> · {booking.num_nights} {t('night(s)')} · ${parseFloat(booking.room_charge || 0).toFixed(2)}
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>{t('Extra Nights to Add *')}</label>
          <input type="number" min="1" value={nights} onChange={e => setNights(e.target.value)} style={inputSt} autoFocus />
        </div>

        {extra > 0 && (
          <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8, padding: '8px 12px', marginBottom: 14, fontSize: 13, color: '#1d4ed8' }}>
            {t('Additional charge:')} <strong>${(extra * rate).toFixed(2)}</strong> · {t('New total:')} <strong>${((booking.num_nights + extra) * rate).toFixed(2)}</strong>
          </div>
        )}

        <div style={{ height: 1, background: '#e2e8f0', margin: '4px 0 14px' }} />
        <div style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Payment (optional)</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>Amount Paid ($)</label>
            <input type="number" min="0" step="0.01" value={amountPaid} onChange={e => setAmountPaid(e.target.value)} placeholder="0.00" style={inputSt} />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>Method</label>
            <select value={payMethod} onChange={e => setPayMethod(e.target.value)} style={inputSt}>
              {['Cash', 'Card', 'Mobile Money', 'Bank Transfer'].map(m => <option key={m}>{m}</option>)}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={save} disabled={saving || extra < 1}
            style={{ flex: 1, padding: '11px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
            {saving ? t('Saving...') : t('Confirm Extension')}
          </button>
          <button onClick={onClose} style={{ padding: '11px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>{t('Cancel')}</button>
        </div>
      </div>
    </div>
  );
}

export default function FrontDesk() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [rooms, setRooms]       = useState([]);
  const [bookings, setBookings] = useState([]);
  const [filter, setFilter]     = useState('all');
  const [loading, setLoading]   = useState(true);
  const [extendModal, setExtendModal] = useState(null);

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
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>{t('Front Desk')}</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 14, cursor: 'pointer', color: '#374151' }}>
            <MdRefresh /> {t('Refresh')}
          </button>
          <button onClick={() => navigate('/lodge/check-in')} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#8b5cf6', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            <MdAdd /> {t('Check In Guest')}
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
        {[
          { label: t('Total Rooms'),  value: counts.total,       color: '#374151' },
          { label: t('Available'),    value: counts.available,   color: '#15803d' },
          { label: t('Occupied'),     value: counts.occupied,    color: '#dc2626' },
          { label: t('Maintenance'),  value: counts.maintenance, color: '#64748b' },
        ].map(s => (
          <div key={s.label} style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', minWidth: 120 }}>
            <div style={{ fontSize: 26, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 20, borderBottom: '1px solid #e2e8f0' }}>
        {[['all', t('All')], ['available', t('Available')], ['occupied', t('Occupied')], ['maintenance', t('Maintenance')]].map(([val, label]) => (
          <button key={val} onClick={() => setFilter(val)}
            style={{ padding: '9px 20px', background: 'none', border: 'none', borderBottom: filter === val ? '2px solid #8b5cf6' : '2px solid transparent', color: filter === val ? '#8b5cf6' : '#64748b', fontWeight: filter === val ? 700 : 400, fontSize: 14, cursor: 'pointer' }}>
            {label}
          </button>
        ))}
      </div>

      {loading && <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>{t('Loading rooms...')}</div>}

      {!loading && rooms.length === 0 && (
        <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
          <MdHotel style={{ fontSize: 48, marginBottom: 12 }} />
          <div style={{ fontSize: 16 }}>{t('No rooms set up yet')}</div>
          <button onClick={() => navigate('/setup/room-types')} style={{ marginTop: 16, padding: '10px 20px', background: '#8b5cf6', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>
            {t('Set Up Rooms')}
          </button>
        </div>
      )}

      {/* Room grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16 }}>
        {filtered.map(room => {
          const st       = STATUS[room.status] || STATUS.available;
          const booking  = roomBookingMap[room.id];
          const nights   = booking ? Math.max(1, Math.ceil((new Date(booking.check_out_date) - new Date(booking.check_in_date)) / (1000*60*60*24))) : 0;
          const daysIn   = booking ? Math.ceil((Date.now() - new Date(booking.check_in_date)) / (1000*60*60*24)) : 0;
          const today    = new Date().toISOString().slice(0, 10);
          const isOverdue = booking && today > booking.check_out_date;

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
                <div style={{ fontSize: 13, fontWeight: 600, color: st.color }}>${parseFloat(room.rate_per_night).toFixed(2)}{t('/night')}</div>
              )}

              {booking && (
                <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${st.border}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: st.color }}>{booking.guest_name}</div>
                    {isOverdue && <span style={{ fontSize: 10, fontWeight: 800, background: '#dc2626', color: '#fff', padding: '2px 6px', borderRadius: 6 }}>OVERDUE</span>}
                  </div>
                  <div style={{ fontSize: 11, color: isOverdue ? '#dc2626' : st.color, marginTop: 2, fontWeight: isOverdue ? 700 : 400 }}>
                    {isOverdue ? `⚠ Should have left ${booking.check_out_date}` : `${t('Day')} ${daysIn} ${t('of')} ${nights} · ${t('Out:')} ${booking.check_out_date}`}
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                    <button onClick={e => { e.stopPropagation(); navigate(`/lodge/bill/${booking.id}`); }}
                      style={{ flex: 1, padding: '6px', background: 'rgba(255,255,255,0.7)', border: 'none', borderRadius: 7, fontSize: 11, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3, color: st.color }}>
                      <MdReceipt size={13} /> {t('Bill')}
                    </button>
                    <button onClick={e => { e.stopPropagation(); setExtendModal(booking); }}
                      style={{ flex: 1, padding: '6px', background: 'rgba(255,255,255,0.7)', border: 'none', borderRadius: 7, fontSize: 11, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3, color: st.color }}>
                      <MdDateRange size={13} /> {t('Extend')}
                    </button>
                    <button onClick={e => { e.stopPropagation(); navigate(`/lodge/check-out/${booking.id}`); }}
                      style={{ flex: 1, padding: '6px', background: 'rgba(255,255,255,0.7)', border: 'none', borderRadius: 7, fontSize: 11, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3, color: st.color }}>
                      <MdLogout size={13} /> {t('Out')}
                    </button>
                  </div>
                </div>
              )}

              {room.status === 'available' && (
                <div style={{ marginTop: 12, textAlign: 'center', fontSize: 12, color: st.color, fontWeight: 600 }}>
                  {t('Click to check in')}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {extendModal && (
        <ExtendModal booking={extendModal} onDone={() => { setExtendModal(null); load(); }} onClose={() => setExtendModal(null)} />
      )}
    </div>
  );
}
