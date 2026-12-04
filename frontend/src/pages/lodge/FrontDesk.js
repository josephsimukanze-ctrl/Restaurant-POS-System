import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  MdAdd,
  MdRefresh,
  MdHotel,
  MdLogout,
  MdReceipt,
  MdDateRange,
  MdClose,
  MdPeople,
  MdWarning,
} from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';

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
  warningLight: '#FFFBEB',
};

const STATUS = {
  available:   { bg: THEME.successLight, color: THEME.success, border: THEME.successBdr, label: 'Available' },
  occupied:    { bg: THEME.dangerLight,  color: THEME.danger,  border: THEME.dangerBdr,  label: 'Occupied'  },
  maintenance: { bg: THEME.bgApp,        color: THEME.textMuted, border: '#CBD5E1',     label: 'Maintenance' },
};

function StatCard({ icon, label, value, color }) {
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: '16px 18px',
        flex: '1 1 0',
        minWidth: 150,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        border: `1px solid ${THEME.border}`,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 4,
          background: color,
          borderRadius: '14px 0 0 14px',
        }}
      />
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: 10,
          background: `${color}18`,
          color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 18,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div>
        <div style={{ fontSize: 22, fontWeight: 800, color: THEME.textMain, lineHeight: 1.15 }}>
          {value}
        </div>
        <div style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 500, marginTop: 2 }}>
          {label}
        </div>
      </div>
    </div>
  );
}

function ExtendModal({ booking, onDone, onClose }) {
  const { t } = useLanguage();
  const [nights, setNights] = useState('1');
  const [amountPaid, setAmountPaid] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [saving, setSaving] = useState(false);
  const rate = parseFloat(booking.rate_per_night || 0);
  const extra = parseInt(nights) || 0;

  const inputSt = {
    width: '100%',
    padding: '11px 14px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 10,
    fontSize: 14,
    outline: 'none',
    boxSizing: 'border-box',
  };
  const labelSt = {
    fontSize: 12,
    fontWeight: 600,
    color: '#374151',
    display: 'block',
    marginBottom: 6,
  };

  const save = async () => {
    if (extra < 1) return;
    setSaving(true);
    try {
      await axios.patch(`${API}/bookings/${booking.id}/extend`, { extra_nights: extra });
      const paid = parseFloat(amountPaid);
      if (paid > 0) {
        await axios.post(`${API}/payments`, {
          booking_id: booking.id,
          amount: paid,
          method: payMethod,
          notes: 'Extension payment',
        });
      }
      toast.success(`Stay extended by ${extra} night${extra !== 1 ? 's' : ''}`);
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,23,42,0.55)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 16,
          padding: 28,
          width: 420,
          boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <h3 style={{ margin: 0, color: THEME.textMain, fontSize: 17, fontWeight: 800 }}>
            {t('Extend Stay')} — {booking.guest_name}
          </h3>
          <button
            onClick={onClose}
            style={{
              background: '#F8FAFC',
              border: 'none',
              width: 32,
              height: 32,
              borderRadius: '50%',
              fontSize: 18,
              cursor: 'pointer',
              color: THEME.textMuted,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MdClose />
          </button>
        </div>

        <div
          style={{
            background: '#F8FAFC',
            borderRadius: 10,
            padding: '12px 16px',
            marginBottom: 18,
            fontSize: 13,
            color: '#374151',
            border: `1px solid ${THEME.border}`,
          }}
        >
          {t('Current checkout:')} <strong>{booking.check_out_date}</strong> · {booking.num_nights}{' '}
          {t('night(s)')} · ${parseFloat(booking.room_charge || 0).toFixed(2)}
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelSt}>{t('Extra Nights to Add *')}</label>
          <input
            type="number"
            min="1"
            value={nights}
            onChange={(e) => setNights(e.target.value)}
            style={inputSt}
            autoFocus
          />
        </div>

        {extra > 0 && (
          <div
            style={{
              background: THEME.primaryLight,
              border: `1px solid ${THEME.successBdr}`,
              borderRadius: 10,
              padding: '12px 14px',
              marginBottom: 16,
              fontSize: 13,
              color: THEME.primary,
            }}
          >
            {t('Additional charge:')} <strong>${(extra * rate).toFixed(2)}</strong> · {t('New total:')}{' '}
            <strong>${((booking.num_nights + extra) * rate).toFixed(2)}</strong>
          </div>
        )}

        <div style={{ height: 1, background: THEME.border, margin: '4px 0 16px' }} />
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: THEME.textMuted,
            marginBottom: 10,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          Payment (optional)
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 18 }}>
          <div>
            <label style={labelSt}>Amount Paid ($)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              placeholder="0.00"
              style={inputSt}
            />
          </div>
          <div>
            <label style={labelSt}>Method</label>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} style={inputSt}>
              {['Cash', 'Card', 'Mobile Money', 'Bank Transfer'].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={save}
            disabled={saving || extra < 1}
            style={{
              flex: 1,
              padding: '12px',
              background: saving || extra < 1 ? '#94A3B8' : THEME.primary,
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              fontSize: 14,
              fontWeight: 700,
              cursor: saving || extra < 1 ? 'not-allowed' : 'pointer',
            }}
          >
            {saving ? t('Saving...') : t('Confirm Extension')}
          </button>
          <button
            onClick={onClose}
            style={{
              padding: '12px 20px',
              background: '#F8FAFC',
              border: `1px solid ${THEME.border}`,
              borderRadius: 10,
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
              color: '#374151',
            }}
          >
            {t('Cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function FrontDesk() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [extendModal, setExtendModal] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [rRes, bRes] = await Promise.all([
        axios.get(`${API}/rooms`),
        axios.get(`${API}/bookings?status=checked_in`),
      ]);
      setRooms(rRes.data || []);
      setBookings(bRes.data || []);
    } catch (_) {}
    finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const roomBookingMap = {};
  bookings.forEach((b) => {
    roomBookingMap[b.room_id] = b;
  });

  const filtered = filter === 'all' ? rooms : rooms.filter((r) => r.status === filter);

  const handleRoomClick = (room) => {
    const booking = roomBookingMap[room.id];
    if (room.status === 'occupied' && booking) {
      navigate(`/lodge/bill/${booking.id}`);
    } else if (room.status === 'available') {
      navigate(`/lodge/check-in?roomId=${room.id}`);
    }
  };

  const counts = {
    total: rooms.length,
    available: rooms.filter((r) => r.status === 'available').length,
    occupied: rooms.filter((r) => r.status === 'occupied').length,
    maintenance: rooms.filter((r) => r.status === 'maintenance').length,
  };

  return (
    <div
      style={{
        padding: '28px 32px',
        background: THEME.bgApp,
        minHeight: '100%',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          marginBottom: 24,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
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
            {t('Front Desk')}
          </h2>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 4 }}>
            {counts.available} {t('available')} · {counts.occupied} {t('occupied')} ·{' '}
            {counts.maintenance} {t('maintenance')}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={load}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: '#fff',
              border: `1px solid ${THEME.border}`,
              borderRadius: 10,
              padding: '9px 16px',
              fontSize: 13.5,
              fontWeight: 600,
              cursor: 'pointer',
              color: THEME.textMain,
            }}
          >
            <MdRefresh /> {t('Refresh')}
          </button>
          <button
            onClick={() => navigate('/lodge/check-in')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: THEME.primary,
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              padding: '9px 18px',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(15,118,110,0.25)',
            }}
          >
            <MdAdd /> {t('Check In Guest')}
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
        <StatCard icon={<MdHotel />} label={t('Total Rooms')} value={counts.total} color={THEME.textMain} />
        <StatCard icon={<MdPeople />} label={t('Available')} value={counts.available} color={THEME.success} />
        <StatCard icon={<MdWarning />} label={t('Occupied')} value={counts.occupied} color={THEME.danger} />
        <StatCard icon={<MdHotel />} label={t('Maintenance')} value={counts.maintenance} color={THEME.textMuted} />
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 20, borderBottom: `2px solid ${THEME.border}` }}>
        {[
          ['all', t('All')],
          ['available', t('Available')],
          ['occupied', t('Occupied')],
          ['maintenance', t('Maintenance')],
        ].map(([val, label]) => (
          <button
            key={val}
            onClick={() => setFilter(val)}
            style={{
              padding: '10px 20px',
              background: 'none',
              border: 'none',
              borderBottom: filter === val ? `3px solid ${THEME.primary}` : '3px solid transparent',
              color: filter === val ? THEME.primary : THEME.textMuted,
              fontWeight: filter === val ? 700 : 500,
              fontSize: 14,
              cursor: 'pointer',
              marginBottom: -2,
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && (
        <div style={{ padding: 40, textAlign: 'center', color: THEME.textMuted }}>
          {t('Loading rooms...')}
        </div>
      )}

      {!loading && rooms.length === 0 && (
        <div
          style={{
            padding: 60,
            textAlign: 'center',
            color: THEME.textMuted,
            background: '#fff',
            borderRadius: 16,
            border: `1px dashed ${THEME.border}`,
          }}
        >
          <div
            style={{
              width: 88,
              height: 88,
              borderRadius: '50%',
              background: THEME.bgApp,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}
          >
            <MdHotel style={{ fontSize: 44, color: THEME.textLight }} />
          </div>
          <div style={{ fontSize: 18, fontWeight: 700, color: THEME.textMain, marginBottom: 6 }}>
            {t('No rooms set up yet')}
          </div>
          <div style={{ fontSize: 13.5, marginBottom: 20 }}>Get started by adding your first room type.</div>
          <button
            onClick={() => navigate('/setup/room-types')}
            style={{
              padding: '11px 24px',
              background: THEME.primary,
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              fontSize: 14,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {t('Set Up Rooms')}
          </button>
        </div>
      )}

      {/* Room grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
          gap: 16,
        }}
      >
        {filtered.map((room) => {
          const st = STATUS[room.status] || STATUS.available;
          const booking = roomBookingMap[room.id];
          const nights = booking
            ? Math.max(
                1,
                Math.ceil(
                  (new Date(booking.check_out_date) - new Date(booking.check_in_date)) /
                    (1000 * 60 * 60 * 24)
                )
              )
            : 0;
          const daysIn = booking
            ? Math.ceil((Date.now() - new Date(booking.check_in_date)) / (1000 * 60 * 60 * 24))
            : 0;
          const today = new Date().toISOString().slice(0, 10);
          const isOverdue = booking && today > booking.check_out_date;

          return (
            <div
              key={room.id}
              onClick={() => handleRoomClick(room)}
              style={{
                background: st.bg,
                border: `2px solid ${st.border}`,
                borderRadius: 14,
                padding: 20,
                cursor: room.status === 'maintenance' ? 'default' : 'pointer',
                transition: 'transform 0.15s, box-shadow 0.15s',
              }}
              onMouseEnter={(e) => {
                if (room.status !== 'maintenance') {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.boxShadow = '0 8px 20px rgba(0,0,0,0.08)';
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = '';
                e.currentTarget.style.boxShadow = '';
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                <div style={{ fontSize: 20, fontWeight: 800, color: st.color }}>Room {room.number}</div>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: st.color,
                    background: 'rgba(255,255,255,0.7)',
                    padding: '3px 8px',
                    borderRadius: 20,
                    letterSpacing: '0.03em',
                    textTransform: 'uppercase',
                  }}
                >
                  {st.label}
                </span>
              </div>

              <div style={{ fontSize: 12.5, color: st.color, marginBottom: 6 }}>
                {room.type_name || 'No type'} · Floor {room.floor}
              </div>

              {room.rate_per_night > 0 && (
                <div style={{ fontSize: 13, fontWeight: 600, color: st.color }}>
                  ${parseFloat(room.rate_per_night).toFixed(2)}
                  {t('/night')}
                </div>
              )}

              {booking && (
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${st.border}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: st.color }}>{booking.guest_name}</div>
                    {isOverdue && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 800,
                          background: THEME.danger,
                          color: '#fff',
                          padding: '2px 6px',
                          borderRadius: 6,
                        }}
                      >
                        OVERDUE
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: isOverdue ? THEME.danger : st.color,
                      marginTop: 3,
                      fontWeight: isOverdue ? 700 : 400,
                    }}
                  >
                    {isOverdue
                      ? `⚠ Should have left ${booking.check_out_date}`
                      : `${t('Day')} ${daysIn} ${t('of')} ${nights} · ${t('Out:')} ${booking.check_out_date}`}
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/lodge/bill/${booking.id}`);
                      }}
                      style={{
                        flex: 1,
                        padding: '7px 6px',
                        background: 'rgba(255,255,255,0.8)',
                        border: 'none',
                        borderRadius: 8,
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        color: st.color,
                      }}
                    >
                      <MdReceipt size={13} /> {t('Bill')}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setExtendModal(booking);
                      }}
                      style={{
                        flex: 1,
                        padding: '7px 6px',
                        background: 'rgba(255,255,255,0.8)',
                        border: 'none',
                        borderRadius: 8,
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        color: st.color,
                      }}
                    >
                      <MdDateRange size={13} /> {t('Extend')}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/lodge/check-out/${booking.id}`);
                      }}
                      style={{
                        flex: 1,
                        padding: '7px 6px',
                        background: 'rgba(255,255,255,0.8)',
                        border: 'none',
                        borderRadius: 8,
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        color: st.color,
                      }}
                    >
                      <MdLogout size={13} /> {t('Out')}
                    </button>
                  </div>
                </div>
              )}

              {room.status === 'available' && (
                <div
                  style={{
                    marginTop: 14,
                    textAlign: 'center',
                    fontSize: 12.5,
                    color: st.color,
                    fontWeight: 600,
                  }}
                >
                  {t('Click to check in')}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {extendModal && (
        <ExtendModal
          booking={extendModal}
          onDone={() => {
            setExtendModal(null);
            load();
          }}
          onClose={() => setExtendModal(null)}
        />
      )}
    </div>
  );
}