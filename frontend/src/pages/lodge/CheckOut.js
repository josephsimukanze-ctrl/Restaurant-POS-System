import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdArrowBack, MdCheck } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';
const METHODS = ['Cash', 'Card', 'Mobile Money', 'Bank Transfer'];

const inputStyle = { width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };

export default function CheckOut() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const [bill, setBill]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [method, setMethod]   = useState('Cash');
  const [tendered, setTendered] = useState('');
  const [notes, setNotes]     = useState('');
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState('');

  useEffect(() => {
    axios.get(`${API}/room-bill/${bookingId}`)
      .then(r => {
        setBill(r.data);
        setTendered(parseFloat(r.data.totals?.balance || 0).toFixed(2));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [bookingId]);

  const balance  = parseFloat(bill?.totals?.balance || 0);
  const tenAmt   = parseFloat(tendered) || 0;
  const change   = Math.max(0, tenAmt - balance);
  const isEnough = balance <= 0 || tenAmt >= balance;

  const handleCheckOut = async () => {
    setError('');
    if (!isEnough) { setError('Amount tendered is less than balance due'); return; }
    setSaving(true);
    try {
      // Record payment if balance > 0
      if (balance > 0) {
        await axios.post(`${API}/payments`, {
          booking_id: parseInt(bookingId),
          amount:     balance,
          method,
          notes,
        });
      }
      // Check out
      await axios.patch(`${API}/bookings/${bookingId}/checkout`);
      navigate('/lodge');
    } catch (err) {
      setError(err.response?.data?.error || 'Check-out failed');
    } finally { setSaving(false); }
  };

  if (loading) return <div style={{ padding: 40, color: '#94a3b8' }}>Loading...</div>;
  if (!bill)   return <div style={{ padding: 40, color: '#ef4444' }}>Bill not found</div>;

  const { booking, totals } = bill;
  const quickAmounts = balance > 0
    ? [balance, Math.ceil(balance / 5) * 5, Math.ceil(balance / 10) * 10, Math.ceil(balance / 50) * 50].filter((v, i, a) => a.indexOf(v) === i)
    : [];

  return (
    <div style={{ padding: 32, maxWidth: 520, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
        <button onClick={() => navigate(`/lodge/bill/${bookingId}`)} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 22 }}><MdArrowBack /></button>
        <h2 style={{ margin: 0, fontSize: 20, color: '#1e293b' }}>Check Out — {booking.guest_name}</h2>
      </div>

      {error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '10px 14px', borderRadius: 8, marginBottom: 16, fontSize: 14 }}>
          {error}
        </div>
      )}

      {/* Bill summary */}
      <div style={{ background: '#1e293b', color: '#fff', borderRadius: 12, padding: '20px 24px', marginBottom: 20 }}>
        <div style={{ fontSize: 13, color: '#94a3b8', marginBottom: 12 }}>Room {booking.room_number} · {booking.num_nights} nights</div>
        {[
          { label: 'Room Charge', value: totals.room_charge },
          { label: 'Food',        value: totals.food_total  },
          { label: 'Bar',         value: totals.bar_total   },
        ].map(r => parseFloat(r.value) > 0 && (
          <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: 13, color: '#94a3b8' }}>{r.label}</span>
            <span style={{ fontSize: 13 }}>${parseFloat(r.value).toFixed(2)}</span>
          </div>
        ))}
        {parseFloat(totals.total_paid) > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: 13, color: '#94a3b8' }}>Already Paid</span>
            <span style={{ fontSize: 13, color: '#4ade80' }}>−${parseFloat(totals.total_paid).toFixed(2)}</span>
          </div>
        )}
        <div style={{ height: 1, background: '#334155', margin: '10px 0' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>Balance Due</span>
          <span style={{ fontSize: 26, fontWeight: 800, color: balance > 0 ? '#f87171' : '#4ade80' }}>
            ${balance.toFixed(2)}
          </span>
        </div>
      </div>

      {balance > 0 ? (
        <>
          {/* Payment method */}
          <div style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 10 }}>Payment Method</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {METHODS.map(m => (
                <button key={m} onClick={() => setMethod(m)}
                  style={{ padding: '9px 16px', borderRadius: 8, border: method === m ? '2px solid #8b5cf6' : '1px solid #d1d5db', background: method === m ? '#f5f3ff' : '#fff', color: method === m ? '#6d28d9' : '#374151', fontSize: 13, fontWeight: method === m ? 700 : 400, cursor: 'pointer' }}>
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Amount tendered */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 8 }}>Amount Tendered</div>
            <input type="number" min="0" step="0.01" value={tendered} onChange={e => setTendered(e.target.value)}
              style={{ ...inputStyle, fontSize: 22, fontWeight: 700, textAlign: 'center' }} />
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              {quickAmounts.map(amt => (
                <button key={amt} onClick={() => setTendered(amt.toFixed(2))}
                  style={{ flex: 1, padding: '8px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', minWidth: 80 }}>
                  ${amt.toFixed(2)}
                </button>
              ))}
            </div>
          </div>

          {/* Change */}
          <div style={{ background: isEnough ? '#f0fdf4' : '#fef2f2', borderRadius: 10, padding: '12px 20px', marginBottom: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: isEnough ? '#15803d' : '#dc2626' }}>
              {isEnough ? 'Change' : 'Short by'}
            </span>
            <span style={{ fontSize: 22, fontWeight: 800, color: isEnough ? '#15803d' : '#dc2626' }}>
              ${isEnough ? change.toFixed(2) : Math.abs(tenAmt - balance).toFixed(2)}
            </span>
          </div>

          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 6 }}>Notes</div>
            <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional" style={inputStyle} />
          </div>
        </>
      ) : (
        <div style={{ background: '#f0fdf4', borderRadius: 10, padding: '16px 20px', marginBottom: 20, textAlign: 'center', color: '#15803d', fontWeight: 600 }}>
          Bill fully paid — ready to check out
        </div>
      )}

      <button onClick={handleCheckOut} disabled={!isEnough || saving}
        style={{ width: '100%', padding: '15px', background: isEnough ? '#8b5cf6' : '#e2e8f0', color: isEnough ? '#fff' : '#94a3b8', border: 'none', borderRadius: 12, fontSize: 16, fontWeight: 800, cursor: isEnough ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <MdCheck size={22} /> {saving ? 'Processing...' : 'Confirm Check Out'}
      </button>
    </div>
  );
}
