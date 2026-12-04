import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdArrowBack, MdExpandMore, MdExpandLess, MdLogout, MdRestaurant, MdLocalBar, MdHotel, MdReceipt } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

// ── UNIFIED PALETTE ─────────────────────────────────────────────────────
const C = {
  primary:    '#0F766E',
  primaryDk:  '#115E59',
  textMain:   '#0F172A',
  textMuted:  '#64748B',
  textLight:  '#94A3B8',
  textFaint:  '#CBD5E1',
  bgApp:      '#F1F5F9',
  bgRow:      '#F8FAFC',
  border:     '#E2E8F0',
  borderSoft: '#F1F5F9',
  success:    '#059669',
  successBg:  '#ECFDF5',
  successBdr: '#A7F3D0',
  danger:     '#DC2626',
  dangerBg:   '#FEF2F2',
  warning:    '#D97706',
  warningBg:  '#FEF3C7',
  warningBdr: '#FDE68A',
  dark:       '#0F172A',
  darkText:   '#F8FAFC',
  darkMuted:  '#94A3B8',
};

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

  if (loading) return (
    <div style={{ padding: 40, color: C.textMuted, fontFamily: 'Inter, system-ui, sans-serif' }}>
      Loading bill...
    </div>
  );
  if (!bill) return (
    <div style={{ padding: 40, color: C.danger, fontFamily: 'Inter, system-ui, sans-serif' }}>
      Bill not found
    </div>
  );

  const { booking, dailySummary, totals, payments } = bill;
  const isCheckedIn = booking.status === 'checked_in';

  return (
    <div style={{ padding: 32, maxWidth: 720, margin: '0 auto', fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 24 }}>
        <button
          onClick={() => navigate('/lodge')}
          style={{
            background: C.bgApp, border: `1px solid ${C.border}`,
            width: 38, height: 38, borderRadius: 10,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: C.textMuted, cursor: 'pointer', fontSize: 20,
            transition: 'all 0.15s', flexShrink: 0,
          }}
          onMouseEnter={e => { e.currentTarget.style.background = '#E2E8F0'; e.currentTarget.style.color = C.textMain; }}
          onMouseLeave={e => { e.currentTarget.style.background = C.bgApp; e.currentTarget.style.color = C.textMuted; }}
        >
          <MdArrowBack />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 22, color: C.textMain, fontWeight: 800, letterSpacing: '-0.02em' }}>
            Room Bill — {booking.booking_number}
          </h2>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 3 }}>
            Room {booking.room_number} · {booking.guest_name} · {booking.check_in_date} → {booking.check_out_date}
          </div>
        </div>
        <span style={{
          padding: '5px 14px', borderRadius: 20, fontSize: 11.5, fontWeight: 700,
          background: isCheckedIn ? C.successBg : C.bgApp,
          color: isCheckedIn ? C.success : C.textMuted,
          border: `1px solid ${isCheckedIn ? C.successBdr : C.border}`,
          letterSpacing: '0.03em',
          flexShrink: 0,
        }}>
          {isCheckedIn ? '● Checked In' : '● Checked Out'}
        </span>
      </div>

      {/* Guest info card — emerald gradient */}
      <div style={{
        background: `linear-gradient(135deg, ${C.primary}, ${C.primaryDk})`,
        color: '#fff', borderRadius: 14,
        padding: '20px 26px', marginBottom: 20,
        display: 'flex', gap: 32, flexWrap: 'wrap',
        boxShadow: '0 4px 16px rgba(15,118,110,0.20)',
      }}>
        <div style={{ minWidth: 140 }}>
          <div style={{ fontSize: 11, opacity: 0.75, textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700 }}>Guest</div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>{booking.guest_name}</div>
          {booking.guest_phone && <div style={{ fontSize: 12.5, opacity: 0.85, marginTop: 2 }}>{booking.guest_phone}</div>}
        </div>
        <div style={{ width: 1, background: 'rgba(255,255,255,0.2)' }} />
        <div style={{ minWidth: 100 }}>
          <div style={{ fontSize: 11, opacity: 0.75, textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700 }}>Room</div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>Room {booking.room_number}</div>
          <div style={{ fontSize: 12.5, opacity: 0.85, marginTop: 2 }}>{booking.room_type_name}</div>
        </div>
        <div style={{ width: 1, background: 'rgba(255,255,255,0.2)' }} />
        <div style={{ minWidth: 120 }}>
          <div style={{ fontSize: 11, opacity: 0.75, textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700 }}>Stay</div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
            {booking.num_nights} night{booking.num_nights !== 1 ? 's' : ''}
          </div>
          <div style={{ fontSize: 12.5, opacity: 0.85, marginTop: 2 }}>${parseFloat(booking.rate_per_night).toFixed(2)}/night</div>
        </div>
      </div>

      {/* Room charge row */}
      <div style={{
        background: '#fff', borderRadius: 14,
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        border: `1px solid ${C.border}`,
        marginBottom: 14,
      }}>
        <div style={{ padding: '16px 22px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 34, height: 34, borderRadius: 9, background: C.successBg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <MdHotel style={{ color: C.primary, fontSize: 18 }} />
          </div>
          <div style={{ flex: 1, fontWeight: 600, color: C.textMain, fontSize: 14 }}>
            Room Charge <span style={{ color: C.textMuted, fontWeight: 400 }}>· {booking.num_nights} nights × ${parseFloat(booking.rate_per_night).toFixed(2)}</span>
          </div>
          <div style={{ fontWeight: 800, fontSize: 16, color: C.textMain, fontVariantNumeric: 'tabular-nums' }}>
            ${parseFloat(totals.room_charge).toFixed(2)}
          </div>
        </div>
      </div>

      {/* Daily food & bar breakdown */}
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10, paddingLeft: 4 }}>
          Daily Charges
        </div>

        {dailySummary.map(day => {
          const dayTotal = parseFloat(day.food_total) + parseFloat(day.bar_total);
          const isOpen   = expanded[day.date];

          return (
            <div
              key={day.date}
              style={{
                background: '#fff', borderRadius: 14,
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                border: `1px solid ${C.border}`,
                marginBottom: 8, overflow: 'hidden',
              }}
            >
              <div
                onClick={() => toggleDay(day.date)}
                style={{
                  padding: '14px 22px', display: 'flex', alignItems: 'center', gap: 12,
                  cursor: 'pointer', transition: 'background 0.12s',
                  borderBottom: isOpen ? `1px solid ${C.borderSoft}` : 'none',
                }}
                onMouseEnter={e => { if (!isOpen) e.currentTarget.style.background = C.bgRow; }}
                onMouseLeave={e => { if (!isOpen) e.currentTarget.style.background = 'transparent'; }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, color: C.textMain, fontSize: 14 }}>
                    {new Date(day.date).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                  </div>
                  <div style={{ display: 'flex', gap: 16, marginTop: 4 }}>
                    {parseFloat(day.food_total) > 0 && (
                      <span style={{ fontSize: 12, color: C.textMuted, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <MdRestaurant size={13} style={{ color: C.primary }} /> Food: <strong style={{ color: C.textMain, fontVariantNumeric: 'tabular-nums' }}>${parseFloat(day.food_total).toFixed(2)}</strong>
                      </span>
                    )}
                    {parseFloat(day.bar_total) > 0 && (
                      <span style={{ fontSize: 12, color: C.textMuted, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <MdLocalBar size={13} style={{ color: C.warning }} /> Bar: <strong style={{ color: C.textMain, fontVariantNumeric: 'tabular-nums' }}>${parseFloat(day.bar_total).toFixed(2)}</strong>
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ fontWeight: 800, fontSize: 15, color: C.textMain, fontVariantNumeric: 'tabular-nums' }}>
                  ${dayTotal.toFixed(2)}
                </div>
                <span style={{ color: C.textLight, fontSize: 20, display: 'flex', alignItems: 'center' }}>
                  {isOpen ? <MdExpandLess /> : <MdExpandMore />}
                </span>
              </div>

              {isOpen && (
                <div style={{ padding: '12px 22px 18px', background: C.bgRow }}>
                  {day.orders.map(order => (
                    <div key={order.id} style={{ marginBottom: 14 }}>
                      <div style={{
                        fontSize: 11, fontWeight: 700, color: C.textMuted,
                        marginBottom: 8, paddingBottom: 6,
                        borderBottom: `1px solid ${C.border}`,
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        textTransform: 'uppercase', letterSpacing: '0.04em',
                      }}>
                        <span style={{ fontFamily: 'ui-monospace, monospace', color: C.primary }}>
                          {order.order_number}
                        </span>
                        <span style={{ color: C.textLight, fontWeight: 500 }}>
                          {new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      {(order.items || []).map(item => (
                        <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', fontSize: 13, gap: 12 }}>
                          <span style={{ color: C.textMain, flex: 1, minWidth: 0 }}>
                            <strong>{item.qty}×</strong> {item.item_name}
                            {item.modifier_summary && (
                              <span style={{ color: C.textLight, fontSize: 11.5, fontStyle: 'italic' }}> ({item.modifier_summary})</span>
                            )}
                            <span style={{
                              marginLeft: 8, fontSize: 10.5,
                              background: item.routes_to === 'bar' ? C.warningBg : C.successBg,
                              color: item.routes_to === 'bar' ? C.warning : C.success,
                              padding: '2px 7px', borderRadius: 20,
                              fontWeight: 700, letterSpacing: '0.02em',
                              textTransform: 'uppercase',
                            }}>
                              {item.routes_to}
                            </span>
                          </span>
                          <span style={{ fontWeight: 700, color: C.textMain, fontVariantNumeric: 'tabular-nums', minWidth: 70, textAlign: 'right' }}>
                            ${parseFloat(item.line_total).toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {dailySummary.length === 0 && (
          <div style={{
            background: '#fff', borderRadius: 14,
            border: `1px dashed ${C.border}`, padding: '40px 20px',
            textAlign: 'center', color: C.textMuted, fontSize: 14,
          }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', background: C.bgApp, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
              <MdRestaurant style={{ fontSize: 28, color: C.textFaint }} />
            </div>
            <div style={{ fontWeight: 600, color: C.textMain, marginBottom: 4 }}>No food or bar charges yet</div>
            <div style={{ fontSize: 12.5 }}>Room service orders will appear here</div>
          </div>
        )}
      </div>

      {/* Grand total */}
      <div style={{
        background: C.dark, color: C.darkText,
        borderRadius: 14, padding: '22px 26px', marginBottom: 18,
        boxShadow: '0 8px 24px rgba(15,23,42,0.20)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
          <span style={{ fontSize: 13, color: C.darkMuted }}>Room Charge</span>
          <span style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>${parseFloat(totals.room_charge).toFixed(2)}</span>
        </div>
        {parseFloat(totals.food_total) > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <span style={{ fontSize: 13, color: C.darkMuted }}>Food Total</span>
            <span style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>${parseFloat(totals.food_total).toFixed(2)}</span>
          </div>
        )}
        {parseFloat(totals.bar_total) > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <span style={{ fontSize: 13, color: C.darkMuted }}>Bar Total</span>
            <span style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>${parseFloat(totals.bar_total).toFixed(2)}</span>
          </div>
        )}
        {parseFloat(totals.total_paid) > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <span style={{ fontSize: 13, color: C.darkMuted }}>Paid</span>
            <span style={{ fontSize: 13, color: '#5EEAD4', fontVariantNumeric: 'tabular-nums' }}>−${parseFloat(totals.total_paid).toFixed(2)}</span>
          </div>
        )}
        <div style={{ height: 1, background: '#334155', margin: '14px 0' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>Balance Due</span>
          <span style={{
            fontSize: 28, fontWeight: 800,
            color: parseFloat(totals.balance) > 0 ? '#F87171' : '#5EEAD4',
            fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em',
          }}>
            ${parseFloat(totals.balance).toFixed(2)}
          </span>
        </div>
      </div>

      {/* Payments history */}
      {payments.length > 0 && (
        <div style={{
          background: '#fff', borderRadius: 14,
          padding: '18px 22px', marginBottom: 18,
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
          border: `1px solid ${C.border}`,
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 12 }}>
            Payments Received
          </div>
          {payments.map((p, idx) => (
            <div
              key={p.id}
              style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '10px 0',
                fontSize: 13,
                borderBottom: idx < payments.length - 1 ? `1px solid ${C.borderSoft}` : 'none',
              }}
            >
              <span style={{ color: C.textMuted, display: 'flex', alignItems: 'center', gap: 8 }}>
                <MdReceipt size={14} style={{ color: C.primary }} />
                <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12, color: C.textMain, fontWeight: 600 }}>{p.payment_number}</span>
                <span style={{ color: C.textLight }}>·</span>
                <span>{p.method}</span>
              </span>
              <span style={{ fontWeight: 700, color: C.success, fontVariantNumeric: 'tabular-nums' }}>
                +${parseFloat(p.amount).toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Actions */}
      {isCheckedIn && (
        <button
          onClick={() => navigate(`/lodge/check-out/${bookingId}`)}
          style={{
            width: '100%', padding: '15px',
            background: C.primary, color: '#fff', border: 'none', borderRadius: 12,
            fontSize: 15, fontWeight: 700, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
            boxShadow: '0 4px 14px rgba(15,118,110,0.28)',
            transition: 'background 0.15s',
          }}
          onMouseEnter={e => e.currentTarget.style.background = C.primaryDk}
          onMouseLeave={e => e.currentTarget.style.background = C.primary}
        >
          <MdLogout /> Proceed to Check Out
        </button>
      )}
    </div>
  );
}