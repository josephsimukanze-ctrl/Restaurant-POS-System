import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdArrowBack, MdCheck } from 'react-icons/md';
import SplitPaymentEditor from '../../components/SplitPaymentEditor';

const API = process.env.REACT_APP_API_URL || '/api';

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
};

const inputStyle = {
  width: '100%',
  padding: '12px 14px',
  border: `1.5px solid ${THEME.border}`,
  borderRadius: 10,
  fontSize: 14,
  outline: 'none',
  boxSizing: 'border-box',
};

export default function CheckOut() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const [bill, setBill] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState('');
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
      .get(`${API}/room-bill/${bookingId}`)
      .then((r) => setBill(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [bookingId]);

  const balance = parseFloat(bill?.totals?.balance || 0);
  const noBalance = balance <= 0;
  const isEnough = noBalance || splitState.isEnough;

  const handleCheckOut = async () => {
    setError('');
    if (!isEnough) {
      setError('Total tendered is less than balance due');
      return;
    }
    setSaving(true);
    try {
      if (balance > 0) {
        await axios.post(`${API}/payments`, {
          booking_id: parseInt(bookingId),
          amount: balance,
          tendered: splitState.totalTendered,
          payments: splitState.payments,
          notes,
        });
      }
      await axios.patch(`${API}/bookings/${bookingId}/checkout`);
      navigate('/lodge');
    } catch (err) {
      setError(err.response?.data?.error || 'Check-out failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <div style={{ padding: 60, textAlign: 'center', color: THEME.textMuted }}>
        Loading...
      </div>
    );
  if (!bill)
    return (
      <div style={{ padding: 60, textAlign: 'center', color: THEME.danger }}>
        Bill not found
      </div>
    );

  const { booking, totals } = bill;

  return (
    <div
      style={{
        minHeight: '100vh',
        background: THEME.bgApp,
        fontFamily: 'Inter, system-ui, sans-serif',
        padding: '28px 20px',
      }}
    >
      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
          <button
            onClick={() => navigate(`/lodge/bill/${bookingId}`)}
            style={{
              background: '#fff',
              border: `1px solid ${THEME.border}`,
              color: THEME.textMain,
              cursor: 'pointer',
              width: 40,
              height: 40,
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MdArrowBack size={20} />
          </button>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: THEME.textMain }}>
              Check Out
            </h2>
            <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 2 }}>
              {booking.guest_name}
            </div>
          </div>
        </div>

        {error && (
          <div
            style={{
              background: THEME.dangerLight,
              border: `1px solid ${THEME.dangerBdr}`,
              color: THEME.danger,
              padding: '12px 14px',
              borderRadius: 10,
              marginBottom: 16,
              fontSize: 14,
            }}
          >
            {error}
          </div>
        )}

        {/* Bill Summary */}
        <div
          style={{
            background: '#0F172A',
            color: '#fff',
            borderRadius: 16,
            padding: '22px 24px',
            marginBottom: 20,
          }}
        >
          <div style={{ fontSize: 13, color: '#94A3B8', marginBottom: 14 }}>
            Room {booking.room_number} · {booking.num_nights} nights
          </div>
          {[
            { label: 'Room Charge', value: totals.room_charge },
            { label: 'Food', value: totals.food_total },
            { label: 'Bar', value: totals.bar_total },
          ].map(
            (r) =>
              parseFloat(r.value) > 0 && (
                <div
                  key={r.label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: 8,
                  }}
                >
                  <span style={{ fontSize: 13.5, color: '#94A3B8' }}>{r.label}</span>
                  <span style={{ fontSize: 13.5 }}>${parseFloat(r.value).toFixed(2)}</span>
                </div>
              )
          )}
          {parseFloat(totals.total_paid) > 0 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <span style={{ fontSize: 13.5, color: '#94A3B8' }}>Already Paid</span>
              <span style={{ fontSize: 13.5, color: '#4ADE80' }}>
                −${parseFloat(totals.total_paid).toFixed(2)}
              </span>
            </div>
          )}
          <div style={{ height: 1, background: '#334155', margin: '12px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>Balance Due</span>
            <span
              style={{
                fontSize: 26,
                fontWeight: 800,
                color: balance > 0 ? '#F87171' : '#4ADE80',
              }}
            >
              ${balance.toFixed(2)}
            </span>
          </div>
        </div>

        {balance > 0 ? (
          <>
            <div
              style={{
                background: '#fff',
                borderRadius: 16,
                border: `1px solid ${THEME.border}`,
                padding: '20px',
                marginBottom: 16,
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
              }}
            >
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 700,
                  color: THEME.textMain,
                  marginBottom: 12,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <span
                  style={{
                    width: 4,
                    height: 14,
                    background: THEME.primary,
                    borderRadius: 2,
                  }}
                />
                Payment Methods
              </div>
              <SplitPaymentEditor
                total={balance}
                initial={[{ method: 'Cash', amount: balance.toFixed(2) }]}
                onChange={setSplitState}
              />
            </div>

            <div
              style={{
                background: '#fff',
                borderRadius: 16,
                border: `1px solid ${THEME.border}`,
                padding: '20px',
                marginBottom: 20,
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
              }}
            >
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 700,
                  color: THEME.textMain,
                  marginBottom: 8,
                }}
              >
                Notes
              </div>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional"
                style={inputStyle}
              />
            </div>
          </>
        ) : (
          <div
            style={{
              background: THEME.successLight,
              border: '1px solid #A7F3D0',
              borderRadius: 14,
              padding: '18px 20px',
              marginBottom: 20,
              textAlign: 'center',
              color: '#15803D',
              fontWeight: 600,
              fontSize: 14.5,
            }}
          >
            Bill fully paid — ready to check out
          </div>
        )}

        <button
          onClick={handleCheckOut}
          disabled={!isEnough || saving}
          style={{
            width: '100%',
            padding: '16px',
            background: isEnough ? THEME.primary : '#E2E8F0',
            color: isEnough ? '#fff' : THEME.textMuted,
            border: 'none',
            borderRadius: 12,
            fontSize: 16,
            fontWeight: 700,
            cursor: isEnough ? 'pointer' : 'not-allowed',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            boxShadow: isEnough ? '0 4px 14px rgba(15,118,110,0.3)' : 'none',
          }}
        >
          <MdCheck size={22} />
          {saving ? 'Processing...' : 'Confirm Check Out'}
        </button>
      </div>
    </div>
  );
}