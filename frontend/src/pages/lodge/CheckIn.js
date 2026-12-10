import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { MdArrowBack, MdHotel, MdWarning } from 'react-icons/md';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import SplitPaymentEditor from '../../components/SplitPaymentEditor';

const API = process.env.REACT_APP_API_URL || '/api';

// Change this one line to switch the currency shown on this page (e.g. 'K')
const CURRENCY = 'K';

// The original screen signs the user out after every successful check-in.
// Kept as it was; set to false to go back to the Front Desk instead.
const LOGOUT_AFTER_CHECKIN = true;

/* -------------------------------------------------------------------------- */
/*              Theme: one teal accent + neutral slate, red for errors        */
/* -------------------------------------------------------------------------- */

const THEME = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  primaryLight: '#F0FDFA',
  primarySoft:  '#99F6E4',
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
  padding: '11px 14px',
  border: `1.5px solid ${THEME.border}`,
  borderRadius: 10,
  fontSize: 14,
  outline: 'none',
  boxSizing: 'border-box',
  background: '#fff',
  color: THEME.textMain,
  fontFamily: 'inherit',
};

const readOnlyStyle = {
  ...inputStyle,
  background: THEME.bgRow,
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

const cardStyle = {
  background: '#fff',
  borderRadius: 16,
  padding: 22,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  border: `1px solid ${THEME.border}`,
  minWidth: 0,
};

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const pad = (n) => String(n).padStart(2, '0');
// Booking dates are plain calendar dates, so "today" is the local date
// (the UTC date is a day behind between midnight and 2am in Lusaka).
const toLocalISODate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => toLocalISODate(new Date());
const utcMs = (k) => Date.parse(`${k}T00:00:00Z`);
const addDaysKey = (key, n) => new Date(utcMs(key) + n * 86400000).toISOString().slice(0, 10);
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
const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const money = (v) => `K${num(v).toFixed(2)}`;
const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true });
const floorLabel = (f) =>
  f === 0 || f === '0' ? 'Ground floor' : f === null || f === undefined || f === '' ? 'Floor —' : `Floor ${f}`;

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false
  );
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia(query);
    const handler = (e) => setMatches(e.matches);
    if (mq.addEventListener) mq.addEventListener('change', handler);
    else mq.addListener(handler);
    setMatches(mq.matches);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', handler);
      else mq.removeListener(handler);
    };
  }, [query]);
  return matches;
}

/* -------------------------------------------------------------------------- */
/*                               Small pieces                                 */
/* -------------------------------------------------------------------------- */

function SectionTitle({ children }) {
  return (
    <div
      style={{
        fontSize: 12,
        fontWeight: 700,
        color: THEME.textMain,
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        marginBottom: 12,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <span style={{ width: 4, height: 14, background: THEME.primary, borderRadius: 2 }} />
      {children}
    </div>
  );
}

function FocusInput({ style, disabled, ...props }) {
  const [focus, setFocus] = useState(false);
  return (
    <input
      {...props}
      disabled={disabled}
      style={{
        ...style,
        borderColor: focus ? THEME.primary : style.borderColor || THEME.border,
        boxShadow: focus ? '0 0 0 3px rgba(15,118,110,0.10)' : 'none',
        opacity: disabled ? 0.6 : 1,
        cursor: disabled ? 'not-allowed' : style.cursor,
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

/** One-click room selection, grouped by floor, with a room-type filter. */
function RoomPicker({ rooms, value, onChange, disabled, t }) {
  const [typeFilter, setTypeFilter] = useState('');
  const types = Array.from(new Set(rooms.map((r) => r.type_name).filter(Boolean))).sort(natural);
  const visible = rooms
    .filter((r) => !typeFilter || r.type_name === typeFilter)
    .sort((a, b) => natural(a.floor, b.floor) || natural(a.number, b.number));

  const groups = new Map();
  visible.forEach((r) => {
    const k = r.floor === null || r.floor === undefined ? '' : String(r.floor);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  });
  const showFloors = groups.size > 1;

  const chip = (active) => ({
    padding: '5px 12px',
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    border: `1px solid ${active ? THEME.primary : THEME.border}`,
    background: active ? THEME.primaryLight : '#fff',
    color: active ? THEME.primary : THEME.textMuted,
    fontFamily: 'inherit',
  });

  return (
    <div style={{ opacity: disabled ? 0.6 : 1, pointerEvents: disabled ? 'none' : 'auto' }}>
      {types.length > 1 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          <button type="button" onClick={() => setTypeFilter('')} style={chip(typeFilter === '')}>{t('All types')}</button>
          {types.map((x) => (
            <button type="button" key={x} onClick={() => setTypeFilter(x)} style={chip(typeFilter === x)}>{x}</button>
          ))}
        </div>
      )}

      <div role="radiogroup" aria-label={t('Room')}>
        {Array.from(groups.entries()).map(([floorKey, list]) => (
          <div key={floorKey === '' ? 'none' : floorKey} style={{ marginBottom: 12 }}>
            {showFloors && (
              <div style={{ fontSize: 11.5, fontWeight: 700, color: THEME.textLight, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                {floorLabel(floorKey === '' ? null : floorKey)}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 8 }}>
              {list.map((rm) => {
                const selected = String(value) === String(rm.id);
                return (
                  <button
                    type="button"
                    key={rm.id}
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onChange(String(rm.id))}
                    style={{
                      textAlign: 'left',
                      padding: '9px 11px',
                      borderRadius: 10,
                      cursor: 'pointer',
                      background: selected ? THEME.primaryLight : '#fff',
                      border: `1.5px solid ${selected ? THEME.primary : THEME.border}`,
                      boxShadow: selected ? '0 0 0 3px rgba(15,118,110,0.10)' : 'none',
                      fontFamily: 'inherit',
                      transition: 'all 0.12s ease',
                    }}
                  >
                    <div style={{ fontSize: 15, fontWeight: 800, color: selected ? THEME.primary : THEME.textMain }}>{rm.number}</div>
                    <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {rm.type_name || t('No type')}
                    </div>
                    {num(rm.rate_per_night) > 0 && (
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: THEME.textMain, marginTop: 2 }}>{money(rm.rate_per_night)}</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {visible.length === 0 && rooms.length > 0 && (
        <div style={{ fontSize: 13, color: THEME.textMuted }}>{t('No rooms of this type are available.')}</div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

export default function CheckIn() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [searchParams] = useSearchParams();
  const preselectedRoom = searchParams.get('roomId');
  const isNarrow = useMediaQuery('(max-width: 900px)');

  const [rooms, setRooms] = useState([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState(false);
  const [roomNotice, setRoomNotice] = useState('');

  const [form, setForm] = useState(() => ({
    room_id: preselectedRoom || '',
    guest_name: '',
    guest_phone: '',
    guest_id_number: '',
    check_in_date: todayStr(),
    check_out_date: addDaysKey(todayStr(), 1),
    rate_per_night: '',
    notes: '',
  }));
  const [splitState, setSplitState] = useState({
    payments: [],
    totalTendered: 0,
    change: 0,
    balance: 0,
    isEnough: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // If the booking was created but recording the payment failed, we keep its id
  // so a retry never creates the guest a second time.
  const [createdId, setCreatedId] = useState(null);
  const locked = Boolean(createdId);

  const loadRooms = () => {
    setRoomsLoading(true);
    setRoomsError(false);
    axios
      .get(`${API}/rooms`)
      .then((r) => {
        const all = Array.isArray(r.data) ? r.data : [];
        const available = all.filter((rm) => rm.status === 'available');
        setRooms(available);

        if (preselectedRoom) {
          const wanted = all.find((rm) => String(rm.id) === String(preselectedRoom));
          const ok = available.find((rm) => String(rm.id) === String(preselectedRoom));
          if (ok) {
            setForm((p) => ({ ...p, rate_per_night: ok.rate_per_night || '' }));
          } else {
            // The room was taken (or never existed) since the Front Desk loaded
            setForm((p) => ({ ...p, room_id: '' }));
            setRoomNotice(
              wanted
                ? `${t('Room')} ${wanted.number} ${t('is no longer available. Please choose another room.')}`
                : t('That room could not be found. Please choose a room.')
            );
          }
        }
      })
      .catch(() => setRoomsError(true))
      .finally(() => setRoomsLoading(false));
  };

  useEffect(() => {
    loadRooms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedRoom]);

  const setField = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  const f = (k) => ({ value: form[k], onChange: (e) => setField(k, e.target.value), disabled: locked });

  const pickRoom = (id) => {
    const rm = rooms.find((r) => String(r.id) === String(id));
    setRoomNotice('');
    setForm((p) => ({ ...p, room_id: id, rate_per_night: rm ? rm.rate_per_night || '' : p.rate_per_night }));
  };

  const nights = Math.max(0, diffDays(form.check_in_date, form.check_out_date));
  const rate = num(form.rate_per_night);
  const roomCharge = nights * rate;
  const selectedRoom = rooms.find((r) => String(r.id) === String(form.room_id));

  const tendered = num(splitState.totalTendered);
  const paidNow = Math.min(roomCharge, tendered);
  const balanceDue = Math.max(0, roomCharge - tendered);
  const changeDue = Math.max(0, tendered - roomCharge);

  const setNights = (n) => setField('check_out_date', addDaysKey(form.check_in_date, n));

  const finish = () => {
    if (LOGOUT_AFTER_CHECKIN) {
      logout();
      navigate('/login');
    } else {
      navigate('/lodge');
    }
  };

  const save = async () => {
    setError('');
    if (!createdId) {
      if (!form.room_id) return setError(t('Please select a room'));
      if (!form.guest_name.trim()) return setError(t('Guest name is required'));
      if (!form.check_in_date) return setError(t('Check-in date is required'));
      if (!form.check_out_date) return setError(t('Check-out date is required'));
      if (nights <= 0) return setError(t('Check-out must be after check-in'));
    }

    setSaving(true);
    let bookingId = createdId;
    try {
      if (!bookingId) {
        const firstLine = splitState.payments[0];
        const res = await axios.post(`${API}/bookings`, {
          ...form,
          guest_name: form.guest_name.trim(),
          rate_per_night: rate,
          amount_paid: splitState.totalTendered,
          payment_method: firstLine?.method || 'Cash',
        });
        bookingId = res.data.id;
        setCreatedId(bookingId);
      }
    } catch (err) {
      setError(err.response?.data?.error || t('Error checking in'));
      setSaving(false);
      return;
    }

    if (splitState.payments.length > 0 && splitState.totalTendered > 0) {
      try {
        await axios.post(`${API}/payments`, {
          booking_id: bookingId,
          amount: splitState.totalTendered,
          payments: splitState.payments,
          notes: 'Check-in payment',
        });
      } catch (err) {
        setError(err.response?.data?.error || t('The payment could not be recorded.'));
        setSaving(false);
        return;
      }
    }

    finish();
  };

  const canSubmit = !saving && (locked || (form.room_id && form.guest_name.trim() && nights > 0));

  return (
    <div
      style={{
        padding: isNarrow ? '18px 14px' : '28px 32px',
        maxWidth: 1100,
        margin: '0 auto',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        background: THEME.bgApp,
        minHeight: '100vh',
        boxSizing: 'border-box',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 22 }}>
        <button
          onClick={() => navigate('/lodge')}
          aria-label={t('Back to Front Desk')}
          disabled={saving}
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
            cursor: saving ? 'not-allowed' : 'pointer',
            flexShrink: 0,
          }}
        >
          <MdArrowBack size={20} />
        </button>
        <div>
          <h2 style={{ margin: 0, fontSize: isNarrow ? 21 : 24, fontWeight: 800, color: THEME.textMain, letterSpacing: '-0.02em' }}>
            {t('Check In Guest')}
          </h2>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 3 }}>
            {t('Register a guest and assign an available room')}
          </div>
        </div>
      </div>

      {roomNotice && (
        <div style={{ background: THEME.warningLight, border: `1px solid ${THEME.warningBdr}`, color: '#92400E', padding: '12px 16px', borderRadius: 10, marginBottom: 16, fontSize: 13.5, fontWeight: 500, display: 'flex', gap: 8, alignItems: 'center' }}>
          <MdWarning /> {roomNotice}
        </div>
      )}

      {locked && (
        <div style={{ background: THEME.primaryLight, border: `1px solid ${THEME.primaryBdr}`, color: THEME.primary, padding: '14px 16px', borderRadius: 12, marginBottom: 16, fontSize: 13.5 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            ✓ {t('Guest checked in')} — {form.guest_name.trim()}
          </div>
          <div style={{ color: THEME.textMain, lineHeight: 1.5 }}>
            {t("The payment wasn't recorded yet. You can retry it below, or finish and add it from the bill.")}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button
              onClick={save}
              disabled={saving}
              style={{ padding: '8px 14px', background: THEME.primary, color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}
            >
              {saving ? t('Saving…') : t('Retry payment')}
            </button>
            <button
              onClick={() => navigate(`/lodge/bill/${createdId}`)}
              disabled={saving}
              style={{ padding: '8px 14px', background: '#fff', color: THEME.textMain, border: `1px solid ${THEME.border}`, borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
            >
              {t('Open bill')}
            </button>
            <button
              onClick={finish}
              disabled={saving}
              style={{ padding: '8px 14px', background: '#fff', color: THEME.textMain, border: `1px solid ${THEME.border}`, borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
            >
              {t('Finish without payment')}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div style={{ background: THEME.dangerLight, border: `1px solid ${THEME.dangerBdr}`, color: THEME.danger, padding: '12px 16px', borderRadius: 10, marginBottom: 16, fontSize: 13.5, fontWeight: 500 }} role="alert">
          {error}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isNarrow ? '1fr' : 'minmax(0, 1.4fr) minmax(0, 1fr)',
          gap: 20,
          alignItems: 'start',
        }}
      >
        {/* Left — Room, Guest, Stay */}
        <div style={cardStyle}>
          {/* Room */}
          <SectionTitle>{t('Room')} *</SectionTitle>
          {roomsLoading ? (
            <div style={{ fontSize: 13.5, color: THEME.textMuted, padding: '8px 0 16px' }}>{t('Loading rooms…')}</div>
          ) : roomsError ? (
            <div style={{ fontSize: 13.5, color: THEME.danger, padding: '8px 0 16px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              {t("Couldn't load rooms.")}
              <button onClick={loadRooms} style={{ padding: '4px 12px', background: '#fff', border: `1px solid ${THEME.dangerBdr}`, color: THEME.danger, borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                {t('Retry')}
              </button>
            </div>
          ) : rooms.length === 0 ? (
            <div style={{ fontSize: 13, color: THEME.warning, fontWeight: 500, padding: '4px 0 16px' }}>
              ⚠ {t('No available rooms. Check the lodge setup.')}
            </div>
          ) : (
            <div style={{ marginBottom: 6 }}>
              <RoomPicker rooms={rooms} value={form.room_id} onChange={pickRoom} disabled={locked} t={t} />
            </div>
          )}

          {selectedRoom && (
            <div style={{ background: THEME.primaryLight, border: `1px solid ${THEME.primaryBdr}`, borderRadius: 12, padding: '11px 14px', display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <div style={{ width: 34, height: 34, borderRadius: 10, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <MdHotel style={{ color: THEME.primary, fontSize: 18 }} />
              </div>
              <div style={{ fontSize: 13.5, color: THEME.primary, fontWeight: 700 }}>
                {t('Room')} {selectedRoom.number} · {selectedRoom.type_name || t('No type')} · {floorLabel(selectedRoom.floor)}
              </div>
            </div>
          )}

          <div style={{ height: 1, background: THEME.border, margin: '18px 0' }} />

          {/* Guest */}
          <SectionTitle>{t('Guest')}</SectionTitle>
          <div style={{ display: 'grid', gridTemplateColumns: isNarrow ? '1fr' : '1fr 1fr', gap: 16 }}>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={labelStyle} htmlFor="ci-name">{t('Guest Name *')}</label>
              <FocusInput id="ci-name" autoFocus={Boolean(preselectedRoom)} style={inputStyle} {...f('guest_name')} placeholder={t('Full name')} />
            </div>
            <div>
              <label style={labelStyle} htmlFor="ci-phone">{t('Phone')}</label>
              <FocusInput id="ci-phone" type="tel" style={inputStyle} {...f('guest_phone')} placeholder={t('+XXX XXX XXXX')} />
            </div>
            <div>
              <label style={labelStyle} htmlFor="ci-id">{t('ID / Passport Number')}</label>
              <FocusInput id="ci-id" style={inputStyle} {...f('guest_id_number')} />
            </div>
          </div>

          <div style={{ height: 1, background: THEME.border, margin: '20px 0 18px' }} />

          {/* Stay */}
          <SectionTitle>{t('Stay')}</SectionTitle>
          <div style={{ display: 'grid', gridTemplateColumns: isNarrow ? '1fr' : '1fr 1fr', gap: 16 }}>
            <div>
              <label style={labelStyle} htmlFor="ci-in">{t('Check-In Date *')}</label>
              <input
                id="ci-in"
                type="date"
                readOnly
                style={readOnlyStyle}
                value={form.check_in_date}
                title={t('Check-in is locked to today')}
              />
            </div>
            <div>
              <label style={labelStyle} htmlFor="ci-out">{t('Check-Out Date *')}</label>
              <FocusInput
                id="ci-out"
                type="date"
                style={inputStyle}
                {...f('check_out_date')}
                min={addDaysKey(form.check_in_date, 1)}
              />
            </div>

            <div style={{ gridColumn: '1/-1', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12.5, color: THEME.textMuted, fontWeight: 600 }}>{t('Quick stay')}:</span>
              {[1, 2, 3, 7].map((n) => (
                <button
                  type="button"
                  key={n}
                  disabled={locked}
                  onClick={() => setNights(n)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: 20,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: locked ? 'not-allowed' : 'pointer',
                    border: `1px solid ${nights === n ? THEME.primary : THEME.border}`,
                    background: nights === n ? THEME.primaryLight : '#fff',
                    color: nights === n ? THEME.primary : THEME.textMuted,
                    fontFamily: 'inherit',
                  }}
                >
                  {n} {n === 1 ? t('night') : t('nights')}
                </button>
              ))}
              {nights > 0 && (
                <span style={{ fontSize: 12.5, color: THEME.textMuted, marginLeft: 'auto' }}>
                  {fmtDate(form.check_in_date)} → <strong style={{ color: THEME.textMain }}>{fmtDate(form.check_out_date)}</strong>
                </span>
              )}
            </div>

            {nights > 30 && (
              <div style={{ gridColumn: '1/-1', fontSize: 12.5, color: THEME.warning, background: THEME.warningLight, border: `1px solid ${THEME.warningBdr}`, borderRadius: 8, padding: '7px 10px' }}>
                {t('Long stay')}: {nights} {t('nights')}. {t('Please double-check the check-out date.')}
              </div>
            )}

            <div>
              <label style={labelStyle} htmlFor="ci-rate">{t('Rate Per Night')} ({CURRENCY}) *</label>
              <FocusInput
                id="ci-rate"
                type="number"
                min="0"
                step="0.01"
                style={inputStyle}
                {...f('rate_per_night')}
                placeholder="0.00"
              />
            </div>
            <div>
              <label style={labelStyle} htmlFor="ci-notes">{t('Notes')}</label>
              <FocusInput id="ci-notes" style={inputStyle} {...f('notes')} placeholder={t('Special requests...')} />
            </div>
          </div>
        </div>

        {/* Right — Summary + Payment */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Summary */}
          <div style={cardStyle}>
            <SectionTitle>{t('Booking Summary')}</SectionTitle>

            {[
              [t('Room'), selectedRoom ? `${selectedRoom.number} · ${selectedRoom.type_name || t('No type')}` : '—'],
              [t('Guest'), form.guest_name.trim() || '—'],
              [t('Nights'), nights],
              [t('Rate/night'), money(rate)],
            ].map(([l, v]) => (
              <div key={l} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 9 }}>
                <span style={{ fontSize: 13.5, color: THEME.textMuted }}>{l}</span>
                <span style={{ fontSize: 13.5, fontWeight: 600, color: THEME.textMain, textAlign: 'right', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v}</span>
              </div>
            ))}

            <div style={{ height: 1, background: THEME.border, margin: '12px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: THEME.textMain }}>{t('Room Charge')}</span>
              <span style={{ fontSize: 24, fontWeight: 800, color: THEME.primary, fontVariantNumeric: 'tabular-nums' }}>
                {money(roomCharge)}
              </span>
            </div>

            {roomCharge > 0 && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px dashed ${THEME.border}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                  <span style={{ color: THEME.textMuted }}>{t('Paying now')}</span>
                  <strong style={{ color: THEME.textMain, fontVariantNumeric: 'tabular-nums' }}>{money(paidNow)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: changeDue > 0 ? 6 : 0 }}>
                  <span style={{ color: THEME.textMuted }}>{t('Balance after check-in')}</span>
                  <strong style={{ color: balanceDue > 0 ? THEME.danger : THEME.primary, fontVariantNumeric: 'tabular-nums' }}>{money(balanceDue)}</strong>
                </div>
                {changeDue > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ color: THEME.textMuted }}>{t('Change due')}</span>
                    <strong style={{ color: THEME.textMain, fontVariantNumeric: 'tabular-nums' }}>{money(changeDue)}</strong>
                  </div>
                )}
              </div>
            )}

            <div style={{ fontSize: 12, color: THEME.textLight, marginTop: 10 }}>
              {t('+ Food & bar charges will be added during stay')}
            </div>
          </div>

          {/* Payment */}
          <div style={cardStyle}>
            <SectionTitle>{t('Payment at Check-In')}</SectionTitle>
            <SplitPaymentEditor
              total={roomCharge}
              initial={[{ method: 'Cash', amount: roomCharge > 0 ? roomCharge.toFixed(2) : '' }]}
              onChange={setSplitState}
              compact
            />
          </div>

          {/* Submit */}
          <div>
            <button
              onClick={save}
              disabled={!canSubmit}
              style={{
                width: '100%',
                padding: '15px',
                background: canSubmit ? THEME.primary : '#94A3B8',
                color: '#fff',
                border: 'none',
                borderRadius: 12,
                fontSize: 15,
                fontWeight: 700,
                cursor: canSubmit ? 'pointer' : 'not-allowed',
                boxShadow: canSubmit ? '0 4px 14px rgba(15,118,110,0.3)' : 'none',
                fontFamily: 'inherit',
              }}
              onMouseEnter={(e) => { if (canSubmit) e.currentTarget.style.background = THEME.primaryDk; }}
              onMouseLeave={(e) => { if (canSubmit) e.currentTarget.style.background = THEME.primary; }}
            >
              {saving
                ? t('Checking In...')
                : locked
                ? t('Retry payment')
                : `${t('Check In Guest')}${roomCharge > 0 ? ` · ${money(roomCharge)}` : ''}`}
            </button>
            {LOGOUT_AFTER_CHECKIN && (
              <div style={{ fontSize: 12, color: THEME.textLight, textAlign: 'center', marginTop: 8 }}>
                {t("You'll be signed out after check-in.")}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}