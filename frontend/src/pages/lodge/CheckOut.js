import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { MdArrowBack, MdCheck, MdReceipt } from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';
import SplitPaymentEditor from '../../components/SplitPaymentEditor';

const API = process.env.REACT_APP_API_URL || '/api';

// Change this one line to switch the currency shown on this page (e.g. 'K')
const CURRENCY = 'K';

/* -------------------------------------------------------------------------- */
/*              Theme: one teal accent + neutral slate, red for alerts        */
/* -------------------------------------------------------------------------- */

const THEME = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  primaryLight: '#F0FDFA',
  primaryBdr:   '#A7F3D0',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  bgRow:        '#F8FAFC',
  border:       '#E2E8F0',
  danger:       '#DC2626',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  warning:      '#B45309',
  warningLight: '#FFFBEB',
  warningBdr:   '#FDE68A',
};

const inputStyle = {
  width: '100%',
  padding: '12px 14px',
  border: `1.5px solid ${THEME.border}`,
  borderRadius: 10,
  fontSize: 14,
  outline: 'none',
  boxSizing: 'border-box',
  fontFamily: 'inherit',
  color: THEME.textMain,
  background: '#fff',
};

const cardStyle = {
  background: '#fff',
  borderRadius: 16,
  border: `1px solid ${THEME.border}`,
  padding: '20px 22px',
  marginBottom: 16,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
};

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const money = (v) => `${CURRENCY}${num(v).toFixed(2)}`;

const pad = (n) => String(n).padStart(2, '0');
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const keyOf = (v) => (v ? String(v).slice(0, 10) : '');
const utcMs = (k) => Date.parse(`${k}T00:00:00Z`);
const diffDays = (a, b) => {
  const x = utcMs(a);
  const y = utcMs(b);
  return Number.isNaN(x) || Number.isNaN(y) ? 0 : Math.round((y - x) / 86400000);
};
const fmtDate = (k) => {
  const d = new Date(utcMs(k));
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' });
};

function SectionTitle({ children }) {
  return (
    <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textMain, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ width: 4, height: 14, background: THEME.primary, borderRadius: 2 }} />
      {children}
    </div>
  );
}

function Row({ label, value, color, bold }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 9 }}>
      <span style={{ fontSize: 13.5, color: THEME.textMuted }}>{label}</span>
      <span style={{ fontSize: 13.5, fontWeight: bold ? 700 : 600, color: color || THEME.textMain, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
        {value}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

export default function CheckOut() {
  const { t } = useLanguage();
  const { bookingId } = useParams();
  const navigate = useNavigate();

  const [bill, setBill] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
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

  // Set once the payment is recorded, so a retry after a failed check-out
  // never charges the guest a second time.
  const [paymentDone, setPaymentDone] = useState(false);

  const loadBill = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    axios
      .get(`${API}/room-bill/${bookingId}`)
      .then((r) => setBill(r.data))
      .catch(() => {
        setBill(null);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, [bookingId]);

  useEffect(() => {
    loadBill();
  }, [loadBill]);

  const rawBalance = num(bill?.totals?.balance);
  const balance = paymentDone ? 0 : rawBalance;
  const noBalance = balance <= 0;
  const tendered = num(splitState.totalTendered);
  const shortBy = Math.max(0, balance - tendered);
  const changeDue = Math.max(0, tendered - balance);
  const isEnough = noBalance || splitState.isEnough;

  const handleCheckOut = async () => {
    setError('');
    if (!isEnough) {
      setError(t('Total tendered is less than balance due'));
      return;
    }
    setSaving(true);
    try {
      if (balance > 0) {
        await axios.post(`${API}/payments`, {
          booking_id: parseInt(bookingId, 10),
          amount: balance,
          tendered: splitState.totalTendered,
          payments: splitState.payments,
          notes,
        });
        setPaymentDone(true);
      }
    } catch (err) {
      setError(err.response?.data?.error || t('The payment could not be recorded.'));
      setSaving(false);
      return;
    }

    try {
      await axios.patch(`${API}/bookings/${bookingId}/checkout`);
      toast.success(t('Guest checked out'));
      navigate('/lodge');
    } catch (err) {
      setError(
        err.response?.data?.error ||
          t('Check-out failed')
      );
    } finally {
      setSaving(false);
    }
  };

  /* ------------------------------ States -------------------------------- */

  const shell = (children) => (
    <div style={{ minHeight: '100vh', background: THEME.bgApp, fontFamily: 'Inter, system-ui, -apple-system, sans-serif', padding: '28px 20px', boxSizing: 'border-box' }}>
      <div style={{ maxWidth: 560, margin: '0 auto' }}>{children}</div>
    </div>
  );

  if (loading) {
    return shell(
      <div style={{ ...cardStyle, padding: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, color: THEME.textMuted }} role="status">
        <div style={{ width: 20, height: 20, border: `3px solid ${THEME.border}`, borderTopColor: THEME.primary, borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
        <span style={{ fontWeight: 500, fontSize: 14 }}>{t('Loading bill…')}</span>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (!bill) {
    return shell(
      <div style={{ ...cardStyle, padding: 40, textAlign: 'center' }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: loadError ? THEME.danger : THEME.textMain, marginBottom: 6 }}>
          {loadError ? t("Couldn't load this bill") : t('Bill not found')}
        </div>
        <div style={{ fontSize: 13.5, color: THEME.textMuted, marginBottom: 18 }}>
          {t('Check your connection and try again, or go back to the Front Desk.')}
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button onClick={loadBill} style={{ padding: '10px 18px', background: THEME.primary, color: '#fff', border: 'none', borderRadius: 10, fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
            {t('Retry')}
          </button>
          <button onClick={() => navigate('/lodge')} style={{ padding: '10px 18px', background: '#fff', color: THEME.textMain, border: `1px solid ${THEME.border}`, borderRadius: 10, fontSize: 13.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
            {t('Front Desk')}
          </button>
        </div>
      </div>
    );
  }

  const { booking, totals } = bill;

  const roomCharge = num(totals.room_charge);
  const foodTotal = num(totals.food_total);
  const barTotal = num(totals.bar_total);
  const totalCharges = roomCharge + foodTotal + barTotal;
  const alreadyPaid = num(totals.total_paid);

  // Early / late departure hint (only when the bill includes the dates)
  const inKey = keyOf(booking.check_in_date);
  const outKey = keyOf(booking.check_out_date);
  const today = todayKey();
  const daysEarly = outKey ? diffDays(today, outKey) : 0;
  const stayHint =
    outKey && daysEarly > 0
      ? { text: `${t('Leaving')} ${daysEarly} ${daysEarly === 1 ? t('day') : t('days')} ${t('before the booked check-out')}`, bad: false }
      : outKey && daysEarly < 0
      ? { text: `${t('Overdue by')} ${Math.abs(daysEarly)} ${Math.abs(daysEarly) === 1 ? t('day') : t('days')}`, bad: true }
      : outKey && daysEarly === 0
      ? { text: t('Due out today'), bad: false }
      : null;

  const buttonLabel = saving
    ? t('Processing...')
    : paymentDone
    ? t('Finish Check Out')
    : balance > 0
    ? `${t('Collect')} ${money(balance)} & ${t('Check Out')}`
    : t('Confirm Check Out');

  return shell(
    <>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
        <button
          onClick={() => navigate(`/lodge/bill/${bookingId}`)}
          disabled={saving}
          aria-label={t('Back to bill')}
          style={{ background: '#fff', border: `1px solid ${THEME.border}`, color: THEME.textMain, cursor: saving ? 'not-allowed' : 'pointer', width: 40, height: 40, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        >
          <MdArrowBack size={20} />
        </button>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: THEME.textMain, letterSpacing: '-0.02em' }}>
            {t('Check Out')}
          </h2>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 2 }}>
            {booking.guest_name}
            {booking.room_number !== undefined && booking.room_number !== null ? ` · ${t('Room')} ${booking.room_number}` : ''}
          </div>
        </div>
      </div>

      {paymentDone && (
        <div style={{ background: THEME.primaryLight, border: `1px solid ${THEME.primaryBdr}`, color: THEME.primary, padding: '12px 14px', borderRadius: 10, marginBottom: 16, fontSize: 13.5, fontWeight: 600 }}>
          ✓ {t('Payment recorded. Finish the check-out below — the guest will not be charged again.')}
        </div>
      )}

      {error && (
        <div style={{ background: THEME.dangerLight, border: `1px solid ${THEME.dangerBdr}`, color: THEME.danger, padding: '12px 14px', borderRadius: 10, marginBottom: 16, fontSize: 14 }} role="alert">
          {error}
        </div>
      )}

      {/* Stay */}
      <div style={cardStyle}>
        <SectionTitle>{t('Stay')}</SectionTitle>
        <Row label={t('Guest')} value={booking.guest_name || '—'} />
        {booking.room_number !== undefined && booking.room_number !== null && (
          <Row label={t('Room')} value={`${booking.room_number}${booking.room_type ? ` · ${booking.room_type}` : ''}`} />
        )}
        <Row label={t('Nights')} value={booking.num_nights} />
        {inKey && outKey && <Row label={t('Dates')} value={`${fmtDate(inKey)} → ${fmtDate(outKey)}`} />}
        {stayHint && (
          <div
            style={{
              marginTop: 4,
              fontSize: 12.5,
              fontWeight: 600,
              padding: '6px 10px',
              borderRadius: 8,
              background: stayHint.bad ? THEME.dangerLight : THEME.bgRow,
              color: stayHint.bad ? THEME.danger : THEME.textMuted,
              border: `1px solid ${stayHint.bad ? THEME.dangerBdr : THEME.border}`,
            }}
          >
            {stayHint.text}
          </div>
        )}
      </div>

      {/* Bill */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textMain, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 4, height: 14, background: THEME.primary, borderRadius: 2 }} />
            {t('Bill Summary')}
          </div>
          <button
            onClick={() => navigate(`/lodge/bill/${bookingId}`)}
            disabled={saving}
            style={{ background: 'none', border: 'none', color: THEME.primary, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: 'inherit' }}
          >
            <MdReceipt size={14} /> {t('View full bill')}
          </button>
        </div>

        {roomCharge > 0 && <Row label={t('Room Charge')} value={money(roomCharge)} />}
        {foodTotal > 0 && <Row label={t('Food')} value={money(foodTotal)} />}
        {barTotal > 0 && <Row label={t('Bar')} value={money(barTotal)} />}

        <div style={{ height: 1, background: THEME.border, margin: '12px 0' }} />
        <Row label={t('Total charges')} value={money(totalCharges)} bold />
        {alreadyPaid > 0 && <Row label={t('Already Paid')} value={`−${money(alreadyPaid)}`} color={THEME.primary} />}
        {paymentDone && rawBalance > 0 && <Row label={t('Paid at check-out')} value={`−${money(rawBalance)}`} color={THEME.primary} />}

        <div style={{ height: 1, background: THEME.border, margin: '12px 0' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: 16, fontWeight: 800, color: THEME.textMain }}>{t('Balance Due')}</span>
          <span style={{ fontSize: 28, fontWeight: 800, color: balance > 0 ? THEME.danger : THEME.primary, fontVariantNumeric: 'tabular-nums' }}>
            {money(balance)}
          </span>
        </div>
      </div>

      {balance > 0 ? (
        <>
          <div style={cardStyle}>
            <SectionTitle>{t('Payment Methods')}</SectionTitle>
            <SplitPaymentEditor
              total={balance}
              initial={[{ method: 'Cash', amount: balance.toFixed(2) }]}
              onChange={setSplitState}
            />

            {/* What the cashier needs at a glance */}
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px dashed ${THEME.border}` }}>
              <Row label={t('Tendered')} value={money(tendered)} />
              {shortBy > 0 && <Row label={t('Still to collect')} value={money(shortBy)} color={THEME.danger} bold />}
              {changeDue > 0 && <Row label={t('Change due')} value={money(changeDue)} color={THEME.primary} bold />}
            </div>
          </div>

          <div style={cardStyle}>
            <label htmlFor="co-notes" style={{ display: 'block' }}>
              <SectionTitle>{t('Notes')}</SectionTitle>
            </label>
            <input
              id="co-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('Optional')}
              style={inputStyle}
            />
          </div>
        </>
      ) : (
        <div
          style={{
            background: THEME.primaryLight,
            border: `1px solid ${THEME.primaryBdr}`,
            borderRadius: 14,
            padding: '18px 20px',
            marginBottom: 20,
            textAlign: 'center',
            color: THEME.primary,
            fontWeight: 700,
            fontSize: 14.5,
          }}
        >
          {t('Bill fully paid — ready to check out')}
        </div>
      )}

      <button
        onClick={handleCheckOut}
        disabled={!isEnough || saving}
        style={{
          width: '100%',
          padding: '16px',
          background: isEnough && !saving ? THEME.primary : '#E2E8F0',
          color: isEnough && !saving ? '#fff' : THEME.textMuted,
          border: 'none',
          borderRadius: 12,
          fontSize: 16,
          fontWeight: 700,
          cursor: isEnough && !saving ? 'pointer' : 'not-allowed',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          boxShadow: isEnough && !saving ? '0 4px 14px rgba(15,118,110,0.3)' : 'none',
          fontFamily: 'inherit',
        }}
        onMouseEnter={(e) => { if (isEnough && !saving) e.currentTarget.style.background = THEME.primaryDk; }}
        onMouseLeave={(e) => { if (isEnough && !saving) e.currentTarget.style.background = THEME.primary; }}
      >
        <MdCheck size={22} />
        {buttonLabel}
      </button>

      {!isEnough && shortBy > 0 && (
        <div style={{ textAlign: 'center', fontSize: 12.5, color: THEME.textMuted, marginTop: 10 }}>
          {t('Collect the remaining')} {money(shortBy)} {t('to enable check-out')}.
        </div>
      )}
    </>
  );
}