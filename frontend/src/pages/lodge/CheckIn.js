import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { MdArrowBack, MdHotel } from 'react-icons/md';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import SplitPaymentEditor from '../../components/SplitPaymentEditor';

const API = process.env.REACT_APP_API_URL || '/api';

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  successBdr:   '#A7F3D0',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  warning:      '#F59E0B',
};

const inputStyle = {
  width: '100%',
  padding: '11px 14px',
  border: `1.5px solid ${THEME.border}`,
  borderRadius: 10,
  fontSize: 14,
  outline: 'none',
  boxSizing: 'border-box',
  background: '#fff',
  color: THEME.textMain,
};

const readOnlyStyle = {
  ...inputStyle,
  background: '#F8FAFC',
  color: THEME.textMuted,
  cursor: 'not-allowed',
  borderStyle: 'dashed',
};

const labelStyle = {
  fontSize: 12,
  fontWeight: 700,
  color: THEME.textMuted,
  display: 'block',
  marginBottom: 6,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
};

const todayStr = () => new Date().toISOString().slice(0, 10);
const tomorrowStr = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

function FocusInput({ style, ...props }) {
  const [focus, setFocus] = React.useState(false);
  return (
    <input
      {...props}
      style={{
        ...style,
        borderColor: focus ? THEME.primary : style.borderColor || THEME.border,
        boxShadow: focus ? '0 0 0 3px rgba(15,118,110,0.10)' : 'none',
      }}
      onFocus={(e) => {
        setFocus(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocus(false);
        props.onBlur?.(e);
      }}
    />
  );
}

export default function CheckIn() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [searchParams] = useSearchParams();
  const preselectedRoom = searchParams.get('roomId');

  const [rooms, setRooms] = useState([]);
  const [form, setForm] = useState({
    room_id: preselectedRoom || '',
    guest_name: '',
    guest_phone: '',
    guest_id_number: '',
    check_in_date: todayStr(),
    check_out_date: tomorrowStr(),
    rate_per_night: '',
    notes: '',
  });
  const [splitState, setSplitState] = useState({
    payments: [],
    totalTendered: 0,
    change: 0,
    balance: 0,
    isEnough: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    axios
      .get(`${API}/rooms`)
      .then((r) => {
        const available = r.data.filter((rm) => rm.status === 'available');
        setRooms(available);
        if (preselectedRoom) {
          const rm = r.data.find((rm) => rm.id === parseInt(preselectedRoom));
          if (rm) setForm((p) => ({ ...p, rate_per_night: rm.rate_per_night || '' }));
        }
      })
      .catch(() => {});
  }, [preselectedRoom]);

  const f = (k) => ({
    value: form[k],
    onChange: (e) => {
      const v = e.target.value;
      setForm((p) => {
        const updated = { ...p, [k]: v };
        if (k === 'room_id') {
          const rm = rooms.find((r) => r.id === parseInt(v));
          if (rm) updated.rate_per_night = rm.rate_per_night || '';
        }
        return updated;
      });
    },
  });

  const checkIn = form.check_in_date ? new Date(form.check_in_date) : null;
  const checkOut = form.check_out_date ? new Date(form.check_out_date) : null;
  const nights =
    checkIn && checkOut
      ? Math.max(0, Math.ceil((checkOut - checkIn) / (1000 * 60 * 60 * 24)))
      : 0;
  const rate = parseFloat(form.rate_per_night) || 0;
  const roomCharge = nights * rate;
  const selectedRoom = rooms.find((r) => r.id === parseInt(form.room_id));

  const save = async () => {
    setError('');
    if (!form.room_id) {
      setError('Please select a room');
      return;
    }
    if (!form.guest_name) {
      setError('Guest name is required');
      return;
    }
    if (!form.check_in_date) {
      setError('Check-in date is required');
      return;
    }
    if (!form.check_out_date) {
      setError('Check-out date is required');
      return;
    }
    if (nights <= 0) {
      setError('Check-out must be after check-in');
      return;
    }

    setSaving(true);
    try {
      const firstLine = splitState.payments[0];
      const res = await axios.post(`${API}/bookings`, {
        ...form,
        rate_per_night: rate,
        amount_paid: splitState.totalTendered,
        payment_method: firstLine?.method || 'Cash',
      });
      const bookingId = res.data.id;

      if (splitState.payments.length > 0 && splitState.totalTendered > 0) {
        await axios.post(`${API}/payments`, {
          booking_id: bookingId,
          amount: splitState.totalTendered,
          payments: splitState.payments,
          notes: 'Check-in payment',
        });
      }

      logout();
      navigate('/login');
    } catch (err) {
      setError(err.response?.data?.error || 'Error checking in');
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        padding: '28px 32px',
        maxWidth: 1100,
        margin: '0 auto',
        fontFamily: 'Inter, system-ui, sans-serif',
        background: THEME.bgApp,
        minHeight: '100vh',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 24 }}>
        <button
          onClick={() => navigate('/lodge')}
          style={{
            background: '#fff',
            border: `1px solid ${THEME.border}`,
            width: 40,
            height: 40,
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: THEME.textMain,
            cursor: 'pointer',
          }}
        >
          <MdArrowBack size={20} />
        </button>
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: 24,
              fontWeight: 800,
              color: THEME.textMain,
              letterSpacing: '-0.02em',
            }}
          >
            {t('Check In Guest')}
          </h2>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 3 }}>
            {t('Register a guest and assign an available room')}
          </div>
        </div>
      </div>

      {error && (
        <div
          style={{
            background: THEME.dangerLight,
            border: `1px solid ${THEME.dangerBdr}`,
            color: THEME.danger,
            padding: '12px 16px',
            borderRadius: 10,
            marginBottom: 16,
            fontSize: 13.5,
            fontWeight: 500,
          }}
        >
          {error}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)',
          gap: 20,
          alignItems: 'start',
        }}
      >
        {/* Left — Guest + Dates */}
        <div
          style={{
            background: '#fff',
            borderRadius: 16,
            padding: 24,
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            border: `1px solid ${THEME.border}`,
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {/* Room */}
            <div style={{ gridColumn: '1/-1' }}>
              <label style={labelStyle}>{t('Room *')}</label>
              <select style={{ ...inputStyle, cursor: 'pointer' }} {...f('room_id')}>
                <option value="">{t('— Select available room —')}</option>
                {rooms.map((rm) => (
                  <option key={rm.id} value={rm.id}>
                    Room {rm.number} — {rm.type_name || 'No type'} · Floor {rm.floor} · $
                    {parseFloat(rm.rate_per_night || 0).toFixed(2)}/night
                  </option>
                ))}
              </select>
              {rooms.length === 0 && (
                <div style={{ fontSize: 12, color: THEME.warning, marginTop: 6, fontWeight: 500 }}>
                  ⚠ {t('No available rooms. Check the lodge setup.')}
                </div>
              )}
            </div>

            {/* Selected room info */}
            {selectedRoom && (
              <div
                style={{
                  gridColumn: '1/-1',
                  background: THEME.successLight,
                  border: `1px solid ${THEME.successBdr}`,
                  borderRadius: 12,
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <MdHotel style={{ color: THEME.success, fontSize: 18 }} />
                </div>
                <div style={{ fontSize: 13.5, color: THEME.success, fontWeight: 600 }}>
                  Room {selectedRoom.number} · {selectedRoom.type_name} · Floor {selectedRoom.floor}
                </div>
              </div>
            )}

            {/* Guest details */}
            <div style={{ gridColumn: '1/-1' }}>
              <label style={labelStyle}>{t('Guest Name *')}</label>
              <FocusInput autoFocus style={inputStyle} {...f('guest_name')} placeholder={t('Full name')} />
            </div>
            <div>
              <label style={labelStyle}>{t('Phone')}</label>
              <FocusInput style={inputStyle} {...f('guest_phone')} placeholder={t('+XXX XXX XXXX')} />
            </div>
            <div>
              <label style={labelStyle}>{t('ID / Passport Number')}</label>
              <FocusInput style={inputStyle} {...f('guest_id_number')} />
            </div>

            {/* Dates */}
            <div>
              <label style={labelStyle}>{t('Check-In Date *')}</label>
              <input
                type="date"
                readOnly
                style={readOnlyStyle}
                value={form.check_in_date}
                title="Check-in is locked to today"
              />
            </div>
            <div>
              <label style={labelStyle}>{t('Check-Out Date *')}</label>
              <FocusInput type="date" style={inputStyle} {...f('check_out_date')} min={form.check_in_date} />
            </div>

            {/* Rate + notes */}
            <div>
              <label style={labelStyle}>{t('Rate Per Night ($) *')}</label>
              <FocusInput
                type="number"
                min="0"
                step="0.01"
                style={inputStyle}
                {...f('rate_per_night')}
                placeholder="0.00"
              />
            </div>
            <div>
              <label style={labelStyle}>{t('Notes')}</label>
              <FocusInput style={inputStyle} {...f('notes')} placeholder={t('Special requests...')} />
            </div>
          </div>
        </div>

        {/* Right — Summary + Payment */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Summary */}
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: '20px',
              border: `1px solid ${THEME.border}`,
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            }}
          >
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: THEME.textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                marginBottom: 14,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span style={{ width: 4, height: 14, background: THEME.primary, borderRadius: 2 }} />
              {t('Booking Summary')}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: 13.5, color: THEME.textMuted }}>{t('Nights')}</span>
              <span style={{ fontSize: 13.5, fontWeight: 600 }}>{nights}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <span style={{ fontSize: 13.5, color: THEME.textMuted }}>{t('Rate/night')}</span>
              <span style={{ fontSize: 13.5, fontWeight: 600 }}>${rate.toFixed(2)}</span>
            </div>
            <div style={{ height: 1, background: THEME.border, margin: '12px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>{t('Room Charge')}</span>
              <span style={{ fontSize: 22, fontWeight: 800, color: THEME.primary }}>
                ${roomCharge.toFixed(2)}
              </span>
            </div>
            <div style={{ fontSize: 12, color: THEME.textLight, marginTop: 8 }}>
              {t('+ Food & bar charges will be added during stay')}
            </div>
          </div>

          {/* Payment */}
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: '20px',
              border: `1px solid ${THEME.border}`,
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            }}
          >
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: THEME.textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                marginBottom: 14,
              }}
            >
              {t('Payment at Check-In')}
            </div>
            <SplitPaymentEditor
              total={roomCharge}
              initial={[{ method: 'Cash', amount: roomCharge > 0 ? roomCharge.toFixed(2) : '' }]}
              onChange={setSplitState}
              compact
            />
          </div>

          {/* Submit */}
          <button
            onClick={save}
            disabled={saving}
            style={{
              width: '100%',
              padding: '15px',
              background: saving ? '#94A3B8' : THEME.primary,
              color: '#fff',
              border: 'none',
              borderRadius: 12,
              fontSize: 15,
              fontWeight: 700,
              cursor: saving ? 'not-allowed' : 'pointer',
              boxShadow: saving ? 'none' : '0 4px 14px rgba(15,118,110,0.3)',
            }}
          >
            {saving ? t('Checking In...') : t('Check In Guest')}
          </button>
        </div>
      </div>
    </div>
  );
}