import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdArrowBack, MdExpandMore, MdExpandLess, MdLogout, MdRestaurant, MdLocalBar, MdHotel } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

export default function RoomBill() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const [bill, setBill]         = useState(null);
  const [loading, setLoading]   = useState(true);
  const [expanded, setExpanded] = useState({});

  useEffect(() => {
    axios.get(`${API}/room-bill/${bookingId}`)
      .then(r => setBill(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [bookingId]);

  const toggleDay = (date) => setExpanded(p => ({ ...p, [date]: !p[date] }));

  if (loading) return <div style={{ padding: 40, color: '#94a3b8' }}>Loading bill...</div>;
  if (!bill)   return <div style={{ padding: 40, color: '#ef4444' }}>Bill not found</div>;

  const { booking, dailySummary, totals, payments } = bill;
  const isCheckedIn = booking.status === 'checked_in';

  return (
    <div style={{ padding: 32, maxWidth: 680, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
        <button onClick={() => navigate('/lodge')} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 22 }}><MdArrowBack /></button>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0, fontSize: 20, color: '#1e293b' }}>Room Bill — {booking.booking_number}</h2>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>
            Room {booking.room_number} · {booking.guest_name} · {booking.check_in_date} → {booking.check_out_date}
          </div>
        </div>
        <span style={{ padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, background: isCheckedIn ? '#dcfce7' : '#f1f5f9', color: isCheckedIn ? '#15803d' : '#64748b' }}>
          {isCheckedIn ? 'Checked In' : 'Checked Out'}
        </span>
      </div>

      {/* Guest info card */}
      <div style={{ background: '#8b5cf6', color: '#fff', borderRadius: 12, padding: '18px 24px', marginBottom: 20, display: 'flex', gap: 32 }}>
        <div>
          <div style={{ fontSize: 12, opacity: 0.8 }}>Guest</div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>{booking.guest_name}</div>
          {booking.guest_phone && <div style={{ fontSize: 13, opacity: 0.8 }}>{booking.guest_phone}</div>}
        </div>
        <div>
          <div style={{ fontSize: 12, opacity: 0.8 }}>Room</div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>Room {booking.room_number}</div>
          <div style={{ fontSize: 13, opacity: 0.8 }}>{booking.room_type_name}</div>
        </div>
        <div>
          <div style={{ fontSize: 12, opacity: 0.8 }}>Stay</div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>{booking.num_nights} night{booking.num_nights !== 1 ? 's' : ''}</div>
          <div style={{ fontSize: 13, opacity: 0.8 }}>${parseFloat(booking.rate_per_night).toFixed(2)}/night</div>
        </div>
      </div>

      {/* Room charge */}
      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', marginBottom: 12 }}>
        <div style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <MdHotel style={{ color: '#8b5cf6', fontSize: 20 }} />
          <div style={{ flex: 1, fontWeight: 600, color: '#1e293b', fontSize: 14 }}>
            Room Charge ({booking.num_nights} nights × ${parseFloat(booking.rate_per_night).toFixed(2)})
          </div>
          <div style={{ fontWeight: 800, fontSize: 16, color: '#1e293b' }}>${parseFloat(totals.room_charge).toFixed(2)}</div>
        </div>
      </div>

      {/* Daily food & bar breakdown */}
      {dailySummary.map(day => (
        <div key={day.date} style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', marginBottom: 8, overflow: 'hidden' }}>
          {/* Day header */}
          <div style={{ padding: '12px 20px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', borderBottom: expanded[day.date] ? '1px solid #f1f5f9' : 'none' }}
            onClick={() => toggleDay(day.date)}>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, color: '#1e293b', fontSize: 14 }}>{new Date(day.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</div>
              <div style={{ display: 'flex', gap: 16, marginTop: 4 }}>
                {day.food_total > 0 && (
                  <span style={{ fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <MdRestaurant size={13} style={{ color: '#10b981' }} /> Food: ${parseFloat(day.food_total).toFixed(2)}
                  </span>
                )}
                {day.bar_total > 0 && (
                  <span style={{ fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <MdLocalBar size={13} style={{ color: '#f97316' }} /> Bar: ${parseFloat(day.bar_total).toFixed(2)}
                  </span>
                )}
              </div>
            </div>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#1e293b' }}>
              ${(parseFloat(day.food_total) + parseFloat(day.bar_total)).toFixed(2)}
            </div>
            <span style={{ color: '#94a3b8', fontSize: 20 }}>{expanded[day.date] ? <MdExpandLess /> : <MdExpandMore />}</span>
          </div>

          {/* Expanded order detail */}
          {expanded[day.date] && (
            <div style={{ padding: '8px 20px 16px' }}>
              {day.orders.map(order => (
                <div key={order.id} style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6, paddingTop: 8, borderTop: '1px solid #f8fafc' }}>
                    {order.order_number} · {new Date(order.created_at).toLocaleTimeString()}
                  </div>
                  {(order.items || []).map(item => (
                    <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 13 }}>
                      <span style={{ color: '#374151' }}>
                        {item.qty}× {item.item_name}
                        {item.modifier_summary && <span style={{ color: '#94a3b8', fontSize: 11 }}> ({item.modifier_summary})</span>}
                        <span style={{ marginLeft: 6, fontSize: 11, background: item.routes_to === 'bar' ? '#fef3c7' : '#dcfce7', color: item.routes_to === 'bar' ? '#b45309' : '#15803d', padding: '1px 6px', borderRadius: 8 }}>
                          {item.routes_to}
                        </span>
                      </span>
                      <span style={{ fontWeight: 600, color: '#1e293b' }}>${parseFloat(item.line_total).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {dailySummary.length === 0 && (
        <div style={{ background: '#fff', borderRadius: 10, padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: 14, marginBottom: 12 }}>
          No food or bar charges yet
        </div>
      )}

      {/* Grand total */}
      <div style={{ background: '#1e293b', color: '#fff', borderRadius: 12, padding: '20px 24px', marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ fontSize: 13, color: '#94a3b8' }}>Room Charge</span>
          <span style={{ fontSize: 13 }}>${parseFloat(totals.room_charge).toFixed(2)}</span>
        </div>
        {totals.food_total > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 13, color: '#94a3b8' }}>Food Total</span>
            <span style={{ fontSize: 13 }}>${parseFloat(totals.food_total).toFixed(2)}</span>
          </div>
        )}
        {totals.bar_total > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 13, color: '#94a3b8' }}>Bar Total</span>
            <span style={{ fontSize: 13 }}>${parseFloat(totals.bar_total).toFixed(2)}</span>
          </div>
        )}
        {totals.total_paid > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 13, color: '#94a3b8' }}>Paid</span>
            <span style={{ fontSize: 13, color: '#10b981' }}>−${parseFloat(totals.total_paid).toFixed(2)}</span>
          </div>
        )}
        <div style={{ height: 1, background: '#334155', margin: '10px 0' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 18, fontWeight: 700 }}>Balance Due</span>
          <span style={{ fontSize: 24, fontWeight: 800, color: totals.balance > 0 ? '#f87171' : '#4ade80' }}>
            ${parseFloat(totals.balance).toFixed(2)}
          </span>
        </div>
      </div>

      {/* Payments history */}
      {payments.length > 0 && (
        <div style={{ background: '#fff', borderRadius: 10, padding: '14px 20px', marginBottom: 16, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 8 }}>Payments Received</div>
          {payments.map(p => (
            <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 13, borderBottom: '1px solid #f8fafc' }}>
              <span style={{ color: '#64748b' }}>{p.payment_number} · {p.method}</span>
              <span style={{ fontWeight: 600, color: '#15803d' }}>${parseFloat(p.amount).toFixed(2)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Actions */}
      {isCheckedIn && (
        <button onClick={() => navigate(`/lodge/check-out/${bookingId}`)}
          style={{ width: '100%', padding: '14px', background: '#8b5cf6', color: '#fff', border: 'none', borderRadius: 10, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <MdLogout /> Proceed to Check Out
        </button>
      )}
    </div>
  );
}
