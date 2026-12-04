import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdSearch, MdRefresh, MdReceipt, MdDateRange, MdPerson } from 'react-icons/md';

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
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
};

const isoDaysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};
const todayISO = () => new Date().toISOString().slice(0, 10);

function StatCard({ label, value, color = THEME.textMain }) {
  return (
    <div
      style={{
        background: '#fff',
        border: `1px solid ${THEME.border}`,
        borderRadius: 14,
        padding: '16px 18px',
        flex: '1 1 0',
        minWidth: 140,
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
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
          fontSize: 11,
          color: THEME.textMuted,
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          fontWeight: 700,
          marginBottom: 6,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 22,
          color,
          fontWeight: 800,
          fontVariantNumeric: 'tabular-nums',
          lineHeight: 1.15,
        }}
      >
        {value}
      </div>
    </div>
  );
}

export default function GuestHistory() {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [from, setFrom] = useState(isoDaysAgo(30));
  const [to, setTo] = useState(todayISO());
  const [search, setSearch] = useState('');
  const [searchFocus, setSearchFocus] = useState(false);

  const load = () => {
    setLoading(true);
    axios
      .get(`${API}/bookings`, { params: { status: 'checked_out' } })
      .then((r) => setBookings(Array.isArray(r.data) ? r.data : []))
      .catch(() => setBookings([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      const outDate = b.check_out_date || b.actual_check_out_date || '';
      if (from && outDate && outDate < from) return false;
      if (to && outDate && outDate > to) return false;
      if (!q) return true;
      const hay = [
        b.guest_name,
        b.guest_phone,
        b.passport_no,
        b.id_number,
        b.booking_number,
        b.room_number,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [bookings, from, to, search]);

  const totals = useMemo(() => {
    const tot = filtered.reduce(
      (a, b) => {
        a.bookings += 1;
        a.nights += parseInt(b.num_nights || 0) || 0;
        a.charged += parseFloat(b.total_amount || b.room_charge || 0) || 0;
        a.paid += parseFloat(b.amount_paid || 0) || 0;
        return a;
      },
      { bookings: 0, nights: 0, charged: 0, paid: 0 }
    );
    tot.balance = tot.charged - tot.paid;
    return tot;
  }, [filtered]);

  return (
    <div
      style={{
        padding: '28px 32px',
        maxWidth: 1320,
        margin: '0 auto',
        fontFamily: 'Inter, system-ui, sans-serif',
        background: THEME.bgApp,
        minHeight: '100%',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          marginBottom: 22,
          gap: 12,
          flexWrap: 'wrap',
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
            Guest History
          </h2>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 4 }}>
            Past stays — search by name, phone, passport, booking, or room
          </div>
        </div>
        <button
          onClick={load}
          style={{
            background: THEME.primary,
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            padding: '10px 18px',
            fontSize: 13.5,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(15,118,110,0.25)',
          }}
        >
          <MdRefresh /> Refresh
        </button>
      </div>

      {/* Stat cards */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <StatCard label="Stays" value={totals.bookings} color={THEME.textMain} />
        <StatCard label="Nights" value={totals.nights} color={THEME.textMain} />
        <StatCard label="Charged" value={`$${totals.charged.toFixed(2)}`} color={THEME.textMain} />
        <StatCard label="Collected" value={`$${totals.paid.toFixed(2)}`} color={THEME.success} />
        <StatCard
          label="Balance"
          value={`$${totals.balance.toFixed(2)}`}
          color={totals.balance > 0.005 ? THEME.danger : THEME.textMain}
        />
      </div>

      {/* Filters */}
      <div
        style={{
          display: 'flex',
          gap: 10,
          marginBottom: 20,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: '#fff',
            border: `1.5px solid ${THEME.border}`,
            borderRadius: 10,
            padding: '6px 10px',
          }}
        >
          <MdDateRange style={{ color: THEME.textMuted, fontSize: 16 }} />
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            style={{
              padding: '4px 6px',
              border: 'none',
              fontSize: 13,
              outline: 'none',
              background: 'transparent',
            }}
            title="Check-out date from"
          />
          <span style={{ color: THEME.textLight }}>→</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            style={{
              padding: '4px 6px',
              border: 'none',
              fontSize: 13,
              outline: 'none',
              background: 'transparent',
            }}
            title="Check-out date to"
          />
        </div>

        <button
          onClick={() => {
            setFrom('');
            setTo('');
          }}
          style={{
            background: '#fff',
            color: THEME.textMain,
            border: `1px solid ${THEME.border}`,
            borderRadius: 10,
            padding: '9px 14px',
            fontSize: 12.5,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          All time
        </button>
        <button
          onClick={() => {
            setFrom(isoDaysAgo(30));
            setTo(todayISO());
          }}
          style={{
            background: '#fff',
            color: THEME.textMain,
            border: `1px solid ${THEME.border}`,
            borderRadius: 10,
            padding: '9px 14px',
            fontSize: 12.5,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Last 30 days
        </button>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flex: 1,
            minWidth: 260,
            background: '#fff',
            border: `1.5px solid ${searchFocus ? THEME.primary : THEME.border}`,
            borderRadius: 10,
            padding: '0 12px',
            boxShadow: searchFocus ? '0 0 0 3px rgba(15,118,110,0.10)' : 'none',
            transition: 'all 0.15s',
          }}
        >
          <MdSearch style={{ color: THEME.textMuted }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onFocus={() => setSearchFocus(true)}
            onBlur={() => setSearchFocus(false)}
            placeholder="Search name, phone, passport, booking #, room…"
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              padding: '11px 0',
              fontSize: 13,
              background: 'transparent',
              color: THEME.textMain,
            }}
          />
        </div>
      </div>

      {/* Table */}
      <div
        style={{
          background: '#fff',
          border: `1px solid ${THEME.border}`,
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        }}
      >
        {loading ? (
          <div style={{ padding: 48, textAlign: 'center', color: THEME.textMuted }}>Loading…</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 60, textAlign: 'center', color: THEME.textMuted }}>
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
              <MdPerson style={{ fontSize: 42, color: THEME.textLight }} />
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, color: THEME.textMain, marginBottom: 4 }}>
              No stays found
            </div>
            <div style={{ fontSize: 13.5 }}>No checked-out guests match the current filters.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: THEME.textMain }}>
                  {[
                    { label: 'Booking #', align: 'left' },
                    { label: 'Guest', align: 'left' },
                    { label: 'Phone', align: 'left' },
                    { label: 'Room', align: 'left' },
                    { label: 'Check-in', align: 'left' },
                    { label: 'Check-out', align: 'left' },
                    { label: 'Nights', align: 'right' },
                    { label: 'Charged', align: 'right' },
                    { label: 'Paid', align: 'right' },
                    { label: 'Balance', align: 'right' },
                    { label: 'Bill', align: 'center' },
                  ].map((h, i) => (
                    <th
                      key={i}
                      style={{
                        padding: '13px 14px',
                        textAlign: h.align,
                        color: THEME.textLight,
                        fontSize: 11,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => {
                  const charged = parseFloat(b.total_amount || b.room_charge || 0) || 0;
                  const paid = parseFloat(b.amount_paid || 0) || 0;
                  const bal = charged - paid;
                  const balOwed = bal > 0.005;

                  return (
                    <tr
                      key={b.id}
                      onClick={() => navigate(`/lodge/bill/${b.id}`)}
                      style={{
                        borderBottom: `1px solid ${THEME.border}`,
                        cursor: 'pointer',
                        transition: 'background 0.12s',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#F8FAFC')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td
                        style={{
                          padding: '12px 14px',
                          color: THEME.primary,
                          fontWeight: 700,
                          fontFamily: 'ui-monospace, monospace',
                          fontSize: 12,
                        }}
                      >
                        {b.booking_number || `#${b.id}`}
                      </td>
                      <td style={{ padding: '12px 14px', color: THEME.textMain, fontWeight: 600 }}>
                        {b.guest_name || '—'}
                      </td>
                      <td style={{ padding: '12px 14px', color: THEME.textMuted }}>
                        {b.guest_phone || '—'}
                      </td>
                      <td style={{ padding: '12px 14px', color: THEME.textMain, fontWeight: 500 }}>
                        {b.room_number || '—'}
                      </td>
                      <td style={{ padding: '12px 14px', color: THEME.textMuted }}>
                        {b.check_in_date || '—'}
                      </td>
                      <td style={{ padding: '12px 14px', color: THEME.textMuted }}>
                        {b.check_out_date || '—'}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', color: THEME.textMain }}>
                        {b.num_nights || 0}
                      </td>
                      <td
                        style={{
                          padding: '12px 14px',
                          textAlign: 'right',
                          color: THEME.textMain,
                          fontWeight: 600,
                        }}
                      >
                        ${charged.toFixed(2)}
                      </td>
                      <td
                        style={{
                          padding: '12px 14px',
                          textAlign: 'right',
                          color: THEME.success,
                          fontWeight: 600,
                        }}
                      >
                        ${paid.toFixed(2)}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: 20,
                            background: balOwed ? THEME.dangerLight : 'transparent',
                            color: balOwed ? THEME.danger : THEME.textMuted,
                            fontWeight: balOwed ? 700 : 500,
                            fontSize: balOwed ? 12 : 13,
                          }}
                        >
                          ${bal.toFixed(2)}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/lodge/bill/${b.id}`);
                          }}
                          style={{
                            background: THEME.primary,
                            color: '#fff',
                            border: 'none',
                            borderRadius: 8,
                            padding: '6px 12px',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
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