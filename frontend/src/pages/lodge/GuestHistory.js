import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdSearch, MdRefresh, MdReceipt, MdDateRange, MdPerson } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

// Returns a YYYY-MM-DD string for `daysAgo` days before today.
const isoDaysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};
const todayISO = () => new Date().toISOString().slice(0, 10);

export default function GuestHistory() {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [from, setFrom]         = useState(isoDaysAgo(30)); // default: last 30 days
  const [to, setTo]             = useState(todayISO());
  const [search, setSearch]     = useState('');

  const load = () => {
    setLoading(true);
    axios.get(`${API}/bookings`, { params: { status: 'checked_out' } })
      .then(r => setBookings(Array.isArray(r.data) ? r.data : []))
      .catch(() => setBookings([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  // Filter client-side. The backend returns all checked-out bookings ordered
  // by created_at; we slice by check-out date and free-text match locally
  // so the date pickers feel instant and don't require a round trip.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter(b => {
      const outDate = b.check_out_date || b.actual_check_out_date || '';
      if (from && outDate && outDate < from) return false;
      if (to   && outDate && outDate > to)   return false;
      if (!q) return true;
      const hay = [
        b.guest_name, b.guest_phone, b.passport_no, b.id_number,
        b.booking_number, b.room_number,
      ].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [bookings, from, to, search]);

  const totals = useMemo(() => {
    const tot = filtered.reduce((a, b) => {
      a.bookings += 1;
      a.nights   += parseInt(b.num_nights || 0) || 0;
      a.charged  += parseFloat(b.total_amount || b.room_charge || 0) || 0;
      a.paid     += parseFloat(b.amount_paid || 0) || 0;
      return a;
    }, { bookings: 0, nights: 0, charged: 0, paid: 0 });
    tot.balance = tot.charged - tot.paid;
    return tot;
  }, [filtered]);

  const inputSt = { padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 13, outline: 'none', background: '#fff' };
  const statCardSt = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '14px 18px', minWidth: 130 };

  return (
    <div style={{ padding: 24, maxWidth: 1280, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>Guest History</h2>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
            Past stays — search by name, phone, passport, booking, or room
          </div>
        </div>
        <button onClick={load} style={{ background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 16px', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <MdRefresh /> Refresh
        </button>
      </div>

      {/* Stat cards */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <div style={statCardSt}>
          <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4 }}>Stays</div>
          <div style={{ fontSize: 22, color: '#0d1b4b', fontWeight: 700 }}>{totals.bookings}</div>
        </div>
        <div style={statCardSt}>
          <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4 }}>Nights</div>
          <div style={{ fontSize: 22, color: '#0d1b4b', fontWeight: 700 }}>{totals.nights}</div>
        </div>
        <div style={statCardSt}>
          <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4 }}>Charged</div>
          <div style={{ fontSize: 22, color: '#0d1b4b', fontWeight: 700 }}>${totals.charged.toFixed(2)}</div>
        </div>
        <div style={statCardSt}>
          <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4 }}>Collected</div>
          <div style={{ fontSize: 22, color: '#16a34a', fontWeight: 700 }}>${totals.paid.toFixed(2)}</div>
        </div>
        <div style={statCardSt}>
          <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4 }}>Balance</div>
          <div style={{ fontSize: 22, color: totals.balance > 0.005 ? '#dc2626' : '#0d1b4b', fontWeight: 700 }}>${totals.balance.toFixed(2)}</div>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <MdDateRange style={{ color: '#64748b' }} />
          <input type="date" value={from} onChange={e => setFrom(e.target.value)} style={inputSt} title="Check-out date from" />
          <span style={{ color: '#94a3b8' }}>→</span>
          <input type="date" value={to} onChange={e => setTo(e.target.value)} style={inputSt} title="Check-out date to" />
        </div>
        <button
          onClick={() => { setFrom(''); setTo(''); }}
          style={{ background: '#f1f5f9', color: '#334155', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 12px', fontSize: 12, cursor: 'pointer' }}
        >All time</button>
        <button
          onClick={() => { setFrom(isoDaysAgo(30)); setTo(todayISO()); }}
          style={{ background: '#f1f5f9', color: '#334155', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 12px', fontSize: 12, cursor: 'pointer' }}
        >Last 30 days</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 240, background: '#fff', border: '1.5px solid #e2e8f0', borderRadius: 10, padding: '0 12px' }}>
          <MdSearch style={{ color: '#64748b' }} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name, phone, passport, booking #, room…"
            style={{ flex: 1, border: 'none', outline: 'none', padding: '10px 0', fontSize: 13, background: 'transparent' }}
          />
        </div>
      </div>

      {/* Table */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>Loading…</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
            <MdPerson style={{ fontSize: 36, opacity: 0.4, display: 'block', margin: '0 auto 8px' }} />
            No checked-out guests match the current filters.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '12px 14px', textAlign: 'left', color: '#64748b', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 }}>Booking #</th>
                  <th style={{ padding: '12px 14px', textAlign: 'left', color: '#64748b', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 }}>Guest</th>
                  <th style={{ padding: '12px 14px', textAlign: 'left', color: '#64748b', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 }}>Phone</th>
                  <th style={{ padding: '12px 14px', textAlign: 'left', color: '#64748b', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 }}>Room</th>
                  <th style={{ padding: '12px 14px', textAlign: 'left', color: '#64748b', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 }}>Check-in</th>
                  <th style={{ padding: '12px 14px', textAlign: 'left', color: '#64748b', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 }}>Check-out</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right', color: '#64748b', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 }}>Nights</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right', color: '#64748b', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 }}>Charged</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right', color: '#64748b', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 }}>Paid</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right', color: '#64748b', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 }}>Balance</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center', color: '#64748b', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 }}>Bill</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(b => {
                  const charged = parseFloat(b.total_amount || b.room_charge || 0) || 0;
                  const paid    = parseFloat(b.amount_paid || 0) || 0;
                  const bal     = charged - paid;
                  return (
                    <tr
                      key={b.id}
                      onClick={() => navigate(`/lodge/bill/${b.id}`)}
                      style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
                      onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={{ padding: '12px 14px', color: '#0d1b4b', fontWeight: 600 }}>{b.booking_number || `#${b.id}`}</td>
                      <td style={{ padding: '12px 14px', color: '#0d1b4b' }}>{b.guest_name || '—'}</td>
                      <td style={{ padding: '12px 14px', color: '#64748b' }}>{b.guest_phone || '—'}</td>
                      <td style={{ padding: '12px 14px', color: '#0d1b4b' }}>{b.room_number || '—'}</td>
                      <td style={{ padding: '12px 14px', color: '#64748b' }}>{b.check_in_date || '—'}</td>
                      <td style={{ padding: '12px 14px', color: '#64748b' }}>{b.check_out_date || '—'}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', color: '#0d1b4b' }}>{b.num_nights || 0}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', color: '#0d1b4b' }}>${charged.toFixed(2)}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', color: '#16a34a' }}>${paid.toFixed(2)}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', color: bal > 0.005 ? '#dc2626' : '#64748b', fontWeight: bal > 0.005 ? 600 : 400 }}>${bal.toFixed(2)}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <button
                          onClick={e => { e.stopPropagation(); navigate(`/lodge/bill/${b.id}`); }}
                          style={{ background: '#c9a227', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          <MdReceipt /> View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
