import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { MdArrowBack, MdHotel } from 'react-icons/md';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

const API = process.env.REACT_APP_API_URL || '/api';

const inputStyle = { width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
const labelStyle = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 };

export default function CheckIn() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [searchParams] = useSearchParams();
  const preselectedRoom = searchParams.get('roomId');

  const [rooms, setRooms]   = useState([]);
  const [form, setForm]     = useState({
    room_id:        preselectedRoom || '',
    guest_name:     '',
    guest_phone:    '',
    guest_id_number:'',
    check_in_date:  new Date().toISOString().slice(0, 10),
    check_out_date: '',
    rate_per_night: '',
    notes:          '',
    amount_paid:    '',
    payment_method: 'Cash',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');

  useEffect(() => {
    axios.get(`${API}/rooms`)
      .then(r => {
        const available = r.data.filter(rm => rm.status === 'available');
        setRooms(available);
        if (preselectedRoom) {
          const rm = r.data.find(rm => rm.id === parseInt(preselectedRoom));
          if (rm) setForm(p => ({ ...p, rate_per_night: rm.rate_per_night || '' }));
        }
      }).catch(() => {});
  }, [preselectedRoom]);

  const f = k => ({
    value: form[k],
    onChange: e => {
      const v = e.target.value;
      setForm(p => {
        const updated = { ...p, [k]: v };
        if (k === 'room_id') {
          const rm = rooms.find(r => r.id === parseInt(v));
          if (rm) updated.rate_per_night = rm.rate_per_night || '';
        }
        return updated;
      });
    }
  });

  // Calculated fields
  const checkIn  = form.check_in_date  ? new Date(form.check_in_date)  : null;
  const checkOut = form.check_out_date ? new Date(form.check_out_date) : null;
  const nights   = checkIn && checkOut ? Math.max(0, Math.ceil((checkOut - checkIn) / (1000*60*60*24))) : 0;
  const rate     = parseFloat(form.rate_per_night) || 0;
  const roomCharge = nights * rate;

  // Pre-fill Amount Paid with the room charge whenever rate or nights change.
  // The user can still type over it before clicking Check In.
  useEffect(() => {
    if (roomCharge > 0) {
      setForm(p => ({ ...p, amount_paid: roomCharge.toFixed(2) }));
    }
  }, [roomCharge]);

  const selectedRoom = rooms.find(r => r.id === parseInt(form.room_id));

  const save = async () => {
    setError('');
    if (!form.room_id)        { setError('Please select a room'); return; }
    if (!form.guest_name)     { setError('Guest name is required'); return; }
    if (!form.check_in_date)  { setError('Check-in date is required'); return; }
    if (!form.check_out_date) { setError('Check-out date is required'); return; }
    if (nights <= 0)          { setError('Check-out must be after check-in'); return; }

    setSaving(true);
    try {
      // Backend prints a check-in receipt automatically using amount_paid + payment_method
      const res = await axios.post(`${API}/bookings`, { ...form, rate_per_night: rate });
      const bookingId = res.data.id;

      // Record upfront payment if provided
      const paid = parseFloat(form.amount_paid);
      if (paid > 0) {
        await axios.post(`${API}/payments`, {
          booking_id: bookingId,
          amount:     paid,
          method:     form.payment_method,
          notes:      'Check-in payment',
        });
      }

      // Sign the user out and return to the login screen
      logout();
      navigate('/login');
    } catch (err) {
      setError(err.response?.data?.error || 'Error checking in');
      setSaving(false);
    }
  };

  return (
    <div style={{ padding: 32, maxWidth: 600, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
        <button onClick={() => navigate('/lodge')} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 22 }}><MdArrowBack /></button>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>{t('Check In Guest')}</h2>
      </div>

      {error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '10px 14px', borderRadius: 8, marginBottom: 20, fontSize: 14 }}>
          {error}
        </div>
      )}

      <div style={{ background: '#fff', borderRadius: 12, padding: 24, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

          {/* Room selection */}
          <div style={{ gridColumn: '1/-1' }}>
            <label style={labelStyle}>{t('Room *')}</label>
            <select style={inputStyle} {...f('room_id')}>
              <option value="">{t('— Select available room —')}</option>
              {rooms.map(rm => (
                <option key={rm.id} value={rm.id}>
                  Room {rm.number} — {rm.type_name || 'No type'} · Floor {rm.floor} · ${parseFloat(rm.rate_per_night || 0).toFixed(2)}/night
                </option>
              ))}
            </select>
            {rooms.length === 0 && <div style={{ fontSize: 12, color: '#f59e0b', marginTop: 4 }}>{t('No available rooms. Check the lodge setup.')}</div>}
          </div>

          {/* Selected room info */}
          {selectedRoom && (
            <div style={{ gridColumn: '1/-1', background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <MdHotel style={{ color: '#15803d', fontSize: 22 }} />
              <div style={{ fontSize: 13, color: '#15803d' }}>
                <strong>Room {selectedRoom.number}</strong> · {selectedRoom.type_name} · Floor {selectedRoom.floor}
              </div>
            </div>
          )}

          {/* Guest details */}
          <div style={{ gridColumn: '1/-1' }}>
            <label style={labelStyle}>{t('Guest Name *')}</label>
            <input autoFocus style={inputStyle} {...f('guest_name')} placeholder={t('Full name')} />
          </div>
          <div>
            <label style={labelStyle}>{t('Phone')}</label>
            <input style={inputStyle} {...f('guest_phone')} placeholder={t('+XXX XXX XXXX')} />
          </div>
          <div>
            <label style={labelStyle}>{t('ID / Passport Number')}</label>
            <input style={inputStyle} {...f('guest_id_number')} />
          </div>

          {/* Dates */}
          <div>
            <label style={labelStyle}>{t('Check-In Date *')}</label>
            <input type="date" style={inputStyle} {...f('check_in_date')} />
          </div>
          <div>
            <label style={labelStyle}>{t('Check-Out Date *')}</label>
            <input type="date" style={inputStyle} {...f('check_out_date')} min={form.check_in_date} />
          </div>

          {/* Rate */}
          <div>
            <label style={labelStyle}>{t('Rate Per Night ($) *')}</label>
            <input type="number" min="0" step="0.01" style={inputStyle} {...f('rate_per_night')} placeholder="0.00" />
          </div>
          <div>
            <label style={labelStyle}>{t('Notes')}</label>
            <input style={inputStyle} {...f('notes')} placeholder={t('Special requests...')} />
          </div>
        </div>

        {/* Summary */}
        {nights > 0 && (
          <div style={{ marginTop: 20, background: '#f8fafc', borderRadius: 10, padding: '16px 20px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 10 }}>{t('Booking Summary')}</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 13, color: '#64748b' }}>{t('Nights')}</span>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{nights}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 13, color: '#64748b' }}>{t('Rate/night')}</span>
              <span style={{ fontSize: 13, fontWeight: 600 }}>${rate.toFixed(2)}</span>
            </div>
            <div style={{ height: 1, background: '#e2e8f0', margin: '8px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#1e293b' }}>{t('Room Charge')}</span>
              <span style={{ fontSize: 18, fontWeight: 800, color: '#8b5cf6' }}>${roomCharge.toFixed(2)}</span>
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{t('+ Food & bar charges will be added during stay')}</div>

            {/* Payment at check-in */}
            <div style={{ height: 1, background: '#e2e8f0', margin: '12px 0' }} />
            <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 10 }}>Payment at Check-In</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={labelStyle}>Amount Paid ($)</label>
                <input type="number" min="0" step="0.01" style={inputStyle} {...f('amount_paid')} placeholder="0.00" />
              </div>
              <div>
                <label style={labelStyle}>Payment Method</label>
                <select style={inputStyle} {...f('payment_method')}>
                  {['Cash', 'Card', 'Mobile Money', 'Bank Transfer'].map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        <button onClick={save} disabled={saving}
          style={{ width: '100%', marginTop: 20, padding: '14px', background: '#8b5cf6', color: '#fff', border: 'none', borderRadius: 10, fontSize: 15, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}>
          {saving ? t('Checking In...') : t('Check In Guest')}
        </button>
      </div>
    </div>
  );
}
