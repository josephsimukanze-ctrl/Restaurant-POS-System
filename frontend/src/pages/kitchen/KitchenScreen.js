import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import axios from 'axios';
import {
  MdCheck,
  MdRefresh,
  MdKitchen,
  MdErrorOutline,
  MdVolumeUp,
  MdVolumeOff,
  MdFullscreen,
  MdFullscreenExit,
  MdClose,
  MdAccessTime,
  MdCalendarToday,
} from 'react-icons/md';
import { io } from 'socket.io-client';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';
const SOCKET = process.env.REACT_APP_API_URL
  ? process.env.REACT_APP_API_URL.replace('/api', '')
  : '';

// Wait-time thresholds (minutes) and timings
const WARN_MIN = 10;
const LATE_MIN = 20;
const POLL_MS = 30000;
const TICK_MS = 10000;
const NEW_HIGHLIGHT_MS = 12000;
const SOUND_KEY = 'kds_sound_kitchen';

/* -------------------------------------------------------------------------- */
/*              Theme: one teal accent + neutral slate, amber/red for urgency */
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
  warning:      '#B45309',
  warningLight: '#FFFBEB',
  warningBdr:   '#FDE68A',
  danger:       '#DC2626',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
};

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

function authHeaders() {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Server timestamps are UTC. "YYYY-MM-DD HH:MM:SS" has no zone, so it must be
// read as UTC (reading it as local time makes every order look hours old).
function parseTs(v) {
  if (!v) return new Date(NaN);
  if (v instanceof Date) return v;
  const s = String(v);
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  return new Date(hasTz ? s : s.replace(' ', 'T') + 'Z');
}

function secondsSince(v, now) {
  const t = parseTs(v).getTime();
  return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((now - t) / 1000));
}

function fmtWait(sec) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** HH:MM in 24-hour format, local time. */
function fmtClock(v) {
  const d = parseTs(v);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/** Short date — "Mon, 15 Jan" — local time. */
function fmtDate(v) {
  const d = parseTs(v);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString([], {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

/** Full audit timestamp — "Mon, 15 Jan 2024 · 14:23:07". */
function fmtFullStamp(v) {
  const d = parseTs(v);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString([], {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })} · ${d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })}`;
}

function urgencyOf(sec) {
  const mins = sec / 60;
  if (mins >= LATE_MIN)
    return { level: 'late', color: THEME.danger, bg: THEME.dangerLight, bdr: THEME.dangerBdr };
  if (mins >= WARN_MIN)
    return { level: 'warn', color: THEME.warning, bg: THEME.warningLight, bdr: THEME.warningBdr };
  return { level: 'ok', color: THEME.primary, bg: THEME.primaryLight, bdr: THEME.primaryBdr };
}

function playBeep(ctx) {
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') ctx.resume();
    const start = ctx.currentTime;
    [880, 1175].forEach((freq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const at = start + i * 0.2;
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(at);
      o.stop(at + 0.2);
    });
  } catch (_) {
    /* audio is a nice-to-have */
  }
}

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

const Clock = memo(function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 12,
        padding: '10px 18px',
        fontSize: 15,
        color: THEME.textMain,
        border: `1px solid ${THEME.border}`,
        fontWeight: 700,
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
      }}
    >
      {now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })}
    </div>
  );
});

function StatPill({ label, value, sub, tone, compact }) {
  const color =
    tone === 'late' ? THEME.danger : tone === 'warn' ? THEME.warning : THEME.primary;

  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: compact ? '12px 14px' : '16px 20px',
        border: `1px solid ${THEME.border}`,
        minWidth: 0,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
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
        }}
      />
      <div
        style={{
          fontSize: compact ? 22 : 26,
          fontWeight: 800,
          color: tone ? color : THEME.textMain,
          lineHeight: 1.1,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </div>
      <div
        style={{
          fontSize: compact ? 11.5 : 12.5,
          color: THEME.textMuted,
          marginTop: 4,
          fontWeight: 500,
        }}
      >
        {label}
      </div>
      {sub && (
        <div style={{ fontSize: 11.5, color: THEME.textLight, marginTop: 2 }}>
          {sub}
        </div>
      )}
    </div>
  );
}

const headerBtn = {
  display: 'flex',
  alignItems: 'center',
  gap: 7,
  background: '#fff',
  border: `1px solid ${THEME.border}`,
  color: THEME.textMain,
  borderRadius: 12,
  padding: '10px 16px',
  cursor: 'pointer',
  fontSize: 14,
  fontWeight: 600,
  fontFamily: 'inherit',
};

/* -------------------------------------------------------------------------- */
/*                                Order card                                  */
/* -------------------------------------------------------------------------- */

const OrderCard = memo(function OrderCard({
  order,
  now,
  isNew,
  busy,
  onMarkReady,
  onMarkAllReady,
  t,
  isMobile,
}) {
  const { items, allReady, readyCount, urgency, sec } = order;
  const progressPct = items.length > 0 ? Math.round((readyCount / items.length) * 100) : 0;
  const late = !allReady && urgency.level === 'late';

  // Date + time stamp for record keeping (also useful for printing/disputes)
  const clockText = fmtClock(order.created_at);
  const dateText = fmtDate(order.created_at);
  const fullStamp = fmtFullStamp(order.created_at);

  return (
    <div
      aria-label={`Order ${order.order_number}, placed ${fullStamp}, ${readyCount} of ${items.length} ready, waiting ${fmtWait(sec)}`}
      style={{
        background: '#fff',
        borderRadius: 16,
        overflow: 'hidden',
        border: `${late || isNew ? 2 : 1}px solid ${
          allReady
            ? THEME.primaryBdr
            : late
            ? THEME.dangerBdr
            : isNew
            ? THEME.primary
            : THEME.border
        }`,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        display: 'flex',
        flexDirection: 'column',
        animation: isNew
          ? 'kdsPulse 1.6s ease-in-out 3'
          : late
          ? 'kdsLate 2s ease-in-out infinite'
          : 'none',
      }}
    >
      {/* Progress bar */}
      <div style={{ height: 6, background: THEME.bgApp }}>
        <div
          style={{
            height: '100%',
            width: `${progressPct}%`,
            background: allReady ? THEME.primary : urgency.color,
            transition: 'width 0.3s',
          }}
        />
      </div>

      {/* Header */}
      <div
        style={{
          padding: isMobile ? '12px 14px' : '14px 18px',
          background: allReady
            ? THEME.primaryLight
            : urgency.level === 'ok'
            ? THEME.bgRow
            : urgency.bg,
          borderBottom: `1px solid ${THEME.border}`,
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 19, fontWeight: 800 }}>
              {order.order_number}
            </div>
            {isNew && (
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  background: THEME.primary,
                  color: '#fff',
                  padding: '2px 8px',
                  borderRadius: 6,
                  letterSpacing: '0.05em',
                }}
              >
                {t('NEW')}
              </span>
            )}
          </div>

          {/* Date + time stamp — visible for record keeping */}
          <div
            title={fullStamp}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginTop: 5,
              fontSize: 12,
              color: THEME.textMuted,
              fontWeight: 600,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <MdCalendarToday size={12} />
              {dateText || '—'}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <MdAccessTime size={12} />
              {clockText || '—'}
            </span>
          </div>

          <div
            style={{
              fontSize: 13.5,
              color: THEME.textMuted,
              marginTop: 4,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {order.table_number
              ? `${t('Table')} ${order.table_number}`
              : order.guest_name
              ? `${t('Room')} — ${order.guest_name}`
              : t('Order')}
          </div>
        </div>

        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div
            style={{
              fontSize: isMobile ? 18 : 20,
              fontWeight: 800,
              color: allReady ? THEME.primary : urgency.color,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {fmtWait(sec)}
          </div>
          <div
            style={{
              fontSize: 12,
              color: THEME.textMuted,
              marginTop: 2,
            }}
          >
            {readyCount}/{items.length} {t('ready')}
          </div>
        </div>
      </div>

      {/* Items */}
      <div style={{ padding: isMobile ? '12px 14px 4px' : '14px 18px 6px', flex: 1 }}>
        {items.map((item) => {
          const done = item.status === 'ready';
          return (
            <div
              key={item.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: isMobile ? 10 : 14,
                marginBottom: 14,
                opacity: done ? 0.5 : 1,
                transition: 'opacity 0.2s',
              }}
            >
              <div
                style={{
                  minWidth: isMobile ? 40 : 46,
                  height: isMobile ? 40 : 46,
                  padding: '0 6px',
                  boxSizing: 'border-box',
                  borderRadius: 12,
                  background: done ? THEME.bgApp : THEME.primaryLight,
                  border: `1px solid ${done ? THEME.border : THEME.primaryBdr}`,
                  color: done ? THEME.textMuted : THEME.primary,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: isMobile ? 15 : 17,
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                {item.qty}×
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: isMobile ? 14 : 16,
                    fontWeight: 700,
                    textDecoration: done ? 'line-through' : 'none',
                    color: done ? THEME.textMuted : THEME.textMain,
                    wordBreak: 'break-word',
                    lineHeight: 1.25,
                  }}
                >
                  {item.item_name}
                </div>
                {item.modifier_summary && (
                  <div
                    style={{
                      display: 'inline-block',
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: '#92400E',
                      background: THEME.warningLight,
                      border: `1px solid ${THEME.warningBdr}`,
                      borderRadius: 6,
                      padding: '2px 8px',
                      marginTop: 5,
                    }}
                  >
                    {item.modifier_summary}
                  </div>
                )}
                {item.notes && (
                  <div
                    style={{
                      fontSize: 13,
                      color: THEME.textMuted,
                      fontStyle: 'italic',
                      marginTop: 4,
                    }}
                  >
                    “{item.notes}”
                  </div>
                )}
              </div>

              {!done ? (
                <button
                  onClick={() => onMarkReady(order.id, item.id)}
                  disabled={Boolean(busy[item.id])}
                  aria-busy={Boolean(busy[item.id])}
                  aria-label={`${t('Mark ready')}: ${item.item_name}`}
                  style={{
                    width: isMobile ? 42 : 46,
                    height: isMobile ? 42 : 46,
                    borderRadius: '50%',
                    background: THEME.primary,
                    border: 'none',
                    color: '#fff',
                    cursor: busy[item.id] ? 'wait' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    boxShadow: '0 2px 8px rgba(15,118,110,0.3)',
                  }}
                >
                  <MdCheck size={isMobile ? 22 : 24} />
                </button>
              ) : (
                <div
                  style={{
                    width: isMobile ? 42 : 46,
                    height: isMobile ? 42 : 46,
                    borderRadius: '50%',
                    background: THEME.primaryLight,
                    border: `1px solid ${THEME.primaryBdr}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                  aria-label={t('Ready')}
                >
                  <MdCheck size={isMobile ? 22 : 24} style={{ color: THEME.primary }} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      {!allReady && items.length > 0 ? (
        <div style={{ padding: isMobile ? '4px 14px 14px' : '4px 18px 18px' }}>
          <button
            onClick={() => onMarkAllReady(order)}
            style={{
              width: '100%',
              padding: '15px',
              background: THEME.primary,
              border: 'none',
              borderRadius: 12,
              color: '#fff',
              fontSize: 15,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              fontFamily: 'inherit',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = THEME.primaryDk;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = THEME.primary;
            }}
          >
            <MdCheck size={20} /> {t('Mark All Ready')}
          </button>
        </div>
      ) : items.length > 0 ? (
        <div
          style={{
            padding: '14px 18px',
            textAlign: 'center',
            fontSize: 14,
            color: THEME.primary,
            fontWeight: 700,
            background: THEME.primaryLight,
            borderTop: `1px solid ${THEME.primaryBdr}`,
          }}
        >
          ✓ {t('All items ready — waiting for service')}
        </div>
      ) : null}
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

export default function KitchenScreen() {
  const { t } = useLanguage();
  const isMobile = useMediaQuery('(max-width: 640px)');
  const isTablet = useMediaQuery('(max-width: 1023px)');

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [socketLive, setSocketLive] = useState(false);
  const [filter, setFilter] = useState('all');
  const [soundOn, setSoundOn] = useState(
    () => localStorage.getItem(SOUND_KEY) !== '0'
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [newIds, setNewIds] = useState({});
  const [busy, setBusy] = useState({});

  const socketRef = useRef(null);
  const reqRef = useRef(0);
  const abortRef = useRef(null);
  const knownRef = useRef(null);
  const soundRef = useRef(soundOn);
  const audioRef = useRef(null);
  const errTimerRef = useRef(null);
  soundRef.current = soundOn;

  const ensureAudio = useCallback(() => {
    if (!audioRef.current) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioRef.current = new AC();
    }
    if (audioRef.current && audioRef.current.state === 'suspended') {
      audioRef.current.resume();
    }
  }, []);

  const flashActionError = useCallback((msg) => {
    setActionError(msg);
    clearTimeout(errTimerRef.current);
    errTimerRef.current = setTimeout(() => setActionError(null), 7000);
  }, []);

  /* ------------------------------ Loading ------------------------------- */

  const load = useCallback(() => {
    const id = ++reqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    return axios
      .get(`${API}/kitchen/orders`, {
        timeout: 8000,
        headers: authHeaders(),
        signal: controller.signal,
      })
      .then((r) => {
        if (id !== reqRef.current) return;
        const list = Array.isArray(r.data) ? r.data : [];

        const ids = new Set(list.map((o) => o.id));
        if (knownRef.current) {
          const fresh = list.filter((o) => !knownRef.current.has(o.id));
          if (fresh.length > 0) {
            const stamp = Date.now();
            setNewIds((prev) => {
              const next = { ...prev };
              fresh.forEach((o) => {
                next[o.id] = stamp;
              });
              return next;
            });
            if (soundRef.current) playBeep(audioRef.current);
          }
        }
        knownRef.current = ids;

        setOrders(list);
        setLastUpdate(new Date());
        setError(null);
      })
      .catch((err) => {
        if (id !== reqRef.current) return;
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        const msg =
          err.response?.data?.error ||
          (err.code === 'ECONNABORTED'
            ? 'Request timed out'
            : err.message || 'Failed to load orders');
        setError(`${err.response?.status || ''} ${msg}`.trim());
      })
      .finally(() => {
        if (id === reqRef.current) setLoading(false);
      });
  }, []);

  useEffect(() => {
    load();

    let socket = null;
    if (SOCKET) {
      socket = io(SOCKET, {
        auth: { token: localStorage.getItem('token') || '' },
      });
      socketRef.current = socket;
      socket.on('connect', () => {
        setSocketLive(true);
        socket.emit('join-kitchen');
      });
      socket.on('disconnect', () => setSocketLive(false));
      socket.on('connect_error', () => setSocketLive(false));
      socket.on('new-order', () => load());
      socket.on('item-ready', () => load());
    }

    const poll = setInterval(load, POLL_MS);
    const tick = setInterval(() => {
      const n = Date.now();
      setNow(n);
      setNewIds((prev) => {
        const keys = Object.keys(prev);
        if (keys.length === 0) return prev;
        const next = {};
        keys.forEach((k) => {
          if (n - prev[k] < NEW_HIGHLIGHT_MS) next[k] = prev[k];
        });
        return Object.keys(next).length === keys.length ? prev : next;
      });
    }, TICK_MS);

    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    document.addEventListener('pointerdown', ensureAudio);
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);

    return () => {
      if (socket) socket.disconnect();
      clearInterval(poll);
      clearInterval(tick);
      clearTimeout(errTimerRef.current);
      abortRef.current?.abort();
      document.removeEventListener('visibilitychange', onVisible);
      document.removeEventListener('pointerdown', ensureAudio);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, [load, ensureAudio]);

  /* ------------------------------ Actions ------------------------------- */

  const setItemStatusLocal = (orderId, itemIds, status) =>
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId && o.items
          ? {
              ...o,
              items: o.items.map((i) =>
                itemIds.includes(i.id) ? { ...i, status } : i
              ),
            }
          : o
      )
    );

  const markReady = async (orderId, itemId) => {
    if (!itemId) return;
    setBusy((b) => ({ ...b, [itemId]: true }));
    setItemStatusLocal(orderId, [itemId], 'ready');
    try {
      await axios.patch(
        `${API}/kitchen/items/${itemId}/ready`,
        {},
        { headers: authHeaders() }
      );
    } catch (err) {
      flashActionError(
        err.response?.data?.error ||
          t("Couldn't mark the item ready. Please try again.")
      );
    } finally {
      setBusy((b) => {
        const next = { ...b };
        delete next[itemId];
        return next;
      });
      load();
    }
  };

  const markAllReady = async (order) => {
    const pending = (order.items || []).filter((i) => i.status !== 'ready');
    if (pending.length === 0) return;
    const ids = pending.map((i) => i.id);

    setBusy((b) => {
      const next = { ...b };
      ids.forEach((id) => {
        next[id] = true;
      });
      return next;
    });
    setItemStatusLocal(order.id, ids, 'ready');

    const results = await Promise.allSettled(
      ids.map((id) =>
        axios.patch(
          `${API}/kitchen/items/${id}/ready`,
          {},
          { headers: authHeaders() }
        )
      )
    );
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0) {
      flashActionError(
        `${failed} ${t('item(s) could not be marked ready. Please try again.')}`
      );
    }

    setBusy((b) => {
      const next = { ...b };
      ids.forEach((id) => {
        delete next[id];
      });
      return next;
    });

    // Refresh AFTER the batch completes so the optimistic state is preserved
    load();
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    localStorage.setItem(SOUND_KEY, next ? '1' : '0');
    if (next) {
      ensureAudio();
      // AudioContext.resume() is async; delay the beep so it isn't swallowed
      setTimeout(() => playBeep(audioRef.current), 50);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  };

  /* --------------------------- Derived data ----------------------------- */

  const prepared = orders.map((o) => {
    const items = [...(o.items || [])].sort(
      (a, b) => (a.status === 'ready') - (b.status === 'ready')
    );
    const readyCount = items.filter((i) => i.status === 'ready').length;
    const allReady = items.length > 0 && readyCount === items.length;
    const sec = secondsSince(o.created_at, now);
    return {
      ...o,
      items,
      readyCount,
      allReady,
      sec,
      urgency: urgencyOf(sec),
    };
  });

  const sortedAll = [...prepared].sort(
    (a, b) => Number(a.allReady) - Number(b.allReady) || b.sec - a.sec
  );
  const cookingOrders = prepared.filter((o) => !o.allReady);
  const readyOrders = prepared.filter((o) => o.allReady);
  const visible =
    filter === 'cooking'
      ? sortedAll.filter((o) => !o.allReady)
      : filter === 'ready'
      ? sortedAll.filter((o) => o.allReady)
      : sortedAll;

  const itemsToCook = prepared.reduce(
    (s, o) => s + (o.items.length - o.readyCount),
    0
  );
  const itemsReady = prepared.reduce((s, o) => s + o.readyCount, 0);
  const longest = cookingOrders.reduce((m, o) => Math.max(m, o.sec), 0);
  const longestTone =
    cookingOrders.length > 0 ? urgencyOf(longest).level : undefined;

  const stale =
    Boolean(error) && lastUpdate && now - lastUpdate.getTime() > 90000;

  const tabBtn = (active) => ({
    padding: isMobile ? '8px 14px' : '9px 18px',
    borderRadius: 24,
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
    border: `1.5px solid ${active ? THEME.primary : THEME.border}`,
    background: active ? THEME.primaryLight : '#fff',
    color: active ? THEME.primary : THEME.textMuted,
    fontFamily: 'inherit',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
  });
  const countBadge = (active) => ({
    fontSize: 12,
    fontWeight: 800,
    background: active ? THEME.primary : THEME.bgApp,
    color: active ? '#fff' : THEME.textMuted,
    borderRadius: 12,
    padding: '1px 8px',
    minWidth: 22,
    textAlign: 'center',
  });

  const hideBtnText = isMobile;

  return (
    <div
      style={{
        minHeight: '100vh',
        background: THEME.bgApp,
        color: THEME.textMain,
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <style>{`
        @keyframes kdsPulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(15,118,110,0.45); } 50% { box-shadow: 0 0 0 7px rgba(15,118,110,0); } }
        @keyframes kdsLate { 0%, 100% { box-shadow: 0 0 0 0 rgba(220,38,38,0.35); } 50% { box-shadow: 0 0 0 6px rgba(220,38,38,0); } }
        @keyframes kdsSpin { to { transform: rotate(360deg); } }
      `}</style>

      <div
        style={{
          width: '100%',
          maxWidth: 1500,
          padding: isMobile ? '16px 14px' : isTablet ? '22px 20px' : '28px 32px',
          boxSizing: 'border-box',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: isMobile ? 18 : 24,
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 10 : 16 }}>
            <div
              style={{
                width: isMobile ? 44 : 52,
                height: isMobile ? 44 : 52,
                borderRadius: 16,
                background: THEME.primaryLight,
                border: `1px solid ${THEME.primaryBdr}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <MdKitchen style={{ fontSize: isMobile ? 24 : 28, color: THEME.primary }} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h1
                style={{
                  margin: 0,
                  fontSize: isMobile ? 20 : 26,
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                }}
              >
                {t('Kitchen Screen')}
              </h1>
              <div
                style={{
                  fontSize: isMobile ? 12 : 13.5,
                  color: THEME.textMuted,
                  marginTop: 4,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <span aria-live="polite">
                  {lastUpdate
                    ? `${t('Updated')} ${fmtWait(secondsSince(lastUpdate, now))} ${t('ago')}`
                    : t('Loading...')}
                </span>
                <span
                  title={
                    socketLive
                      ? t('Orders arrive instantly')
                      : t('Checking for new orders every 30 seconds')
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontWeight: 600,
                    color: socketLive ? THEME.primary : THEME.textLight,
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: socketLive ? THEME.primary : THEME.textLight,
                    }}
                  />
                  {socketLive ? t('Live') : t('Auto-refresh')}
                </span>
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <Clock />
            <button
              onClick={toggleSound}
              style={{
                ...headerBtn,
                color: soundOn ? THEME.primary : THEME.textMuted,
                borderColor: soundOn ? THEME.primaryBdr : THEME.border,
              }}
              aria-pressed={soundOn}
              aria-label={t('New order sound')}
            >
              {soundOn ? <MdVolumeUp size={19} /> : <MdVolumeOff size={19} />}
              {!hideBtnText && (soundOn ? t('Sound on') : t('Sound off'))}
            </button>
            <button
              onClick={toggleFullscreen}
              style={headerBtn}
              aria-label={t('Full screen')}
            >
              {isFullscreen ? (
                <MdFullscreenExit size={19} />
              ) : (
                <MdFullscreen size={19} />
              )}
            </button>
            <button onClick={() => load()} style={headerBtn}>
              <MdRefresh size={18} /> {!hideBtnText && t('Refresh')}
            </button>
          </div>
        </div>

        {/* Error banner */}
        {error && (
          <div
            style={{
              background: THEME.dangerLight,
              border: `1px solid ${THEME.dangerBdr}`,
              color: THEME.danger,
              borderRadius: 14,
              padding: '14px 18px',
              marginBottom: 20,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              fontSize: 14,
            }}
            role="alert"
          >
            <MdErrorOutline size={20} style={{ flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, marginBottom: 2 }}>
                {stale ? t('Orders may be out of date') : t('Failed to load orders')}
              </div>
              <div style={{ fontSize: 12.5, opacity: 0.9, wordBreak: 'break-word' }}>
                {error}
              </div>
            </div>
            <button
              onClick={() => load()}
              style={{
                background: THEME.danger,
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
                fontFamily: 'inherit',
              }}
            >
              {t('Retry')}
            </button>
          </div>
        )}

        {actionError && (
          <div
            style={{
              background: THEME.warningLight,
              border: `1px solid ${THEME.warningBdr}`,
              color: '#92400E',
              borderRadius: 12,
              padding: '12px 16px',
              marginBottom: 20,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 14,
              fontWeight: 500,
            }}
            role="alert"
          >
            <span style={{ flex: 1 }}>{actionError}</span>
            <button
              onClick={() => setActionError(null)}
              aria-label={t('Dismiss')}
              style={{
                background: 'none',
                border: 'none',
                color: '#92400E',
                cursor: 'pointer',
                display: 'flex',
              }}
            >
              <MdClose size={18} />
            </button>
          </div>
        )}

        {/* Stats */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile
              ? 'repeat(2, 1fr)'
              : 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: isMobile ? 10 : 16,
            marginBottom: isMobile ? 18 : 22,
          }}
        >
          <StatPill
            label={t('Active Orders')}
            value={orders.length}
            sub={`${cookingOrders.length} ${t('cooking')} · ${readyOrders.length} ${t('ready')}`}
            compact={isMobile}
          />
          <StatPill label={t('Items to cook')} value={itemsToCook} compact={isMobile} />
          <StatPill label={t('Items ready')} value={itemsReady} compact={isMobile} />
          <StatPill
            label={t('Longest wait')}
            value={cookingOrders.length > 0 ? fmtWait(longest) : '—'}
            tone={longestTone === 'ok' ? undefined : longestTone}
            sub={`${t('Late after')} ${LATE_MIN} min`}
            compact={isMobile}
          />
        </div>

        {/* Filters */}
        <div
          style={{
            display: 'flex',
            gap: 10,
            marginBottom: isMobile ? 18 : 22,
            flexWrap: 'wrap',
          }}
        >
          {[
            ['all', t('All'), orders.length],
            ['cooking', t('Cooking'), cookingOrders.length],
            ['ready', t('Ready'), readyOrders.length],
          ].map(([k, label, n]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              style={tabBtn(filter === k)}
              aria-pressed={filter === k}
            >
              {label}
              <span style={countBadge(filter === k)}>{n}</span>
            </button>
          ))}
        </div>

        {loading && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              color: THEME.textMuted,
              padding: 60,
              fontSize: 15,
            }}
            role="status"
            aria-live="polite"
          >
            <div
              style={{
                width: 20,
                height: 20,
                border: `3px solid ${THEME.border}`,
                borderTopColor: THEME.primary,
                borderRadius: '50%',
                animation: 'kdsSpin 0.7s linear infinite',
              }}
            />
            {t('Loading orders...')}
          </div>
        )}

        {!loading && !error && orders.length === 0 && (
          <div
            style={{
              textAlign: 'center',
              padding: isMobile ? 50 : 80,
              color: THEME.textMuted,
              background: '#fff',
              borderRadius: 16,
              border: `1px dashed ${THEME.border}`,
              maxWidth: 480,
              margin: '0 auto',
            }}
            role="status"
            aria-live="polite"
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
                margin: '0 auto 18px',
              }}
            >
              <MdKitchen style={{ fontSize: 44, color: THEME.textLight }} />
            </div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 700,
                color: THEME.textMain,
                marginBottom: 6,
              }}
            >
              {t('No active orders')}
            </div>
            <div style={{ fontSize: 14 }}>
              {t('New orders will appear here automatically')}
            </div>
          </div>
        )}

        {!loading && orders.length > 0 && visible.length === 0 && (
          <div
            style={{
              textAlign: 'center',
              padding: 50,
              color: THEME.textMuted,
              background: '#fff',
              borderRadius: 16,
              border: `1px dashed ${THEME.border}`,
              maxWidth: 480,
              margin: '0 auto',
              fontSize: 15,
            }}
            role="status"
            aria-live="polite"
          >
            {filter === 'cooking'
              ? t('Nothing left to cook — nice work!')
              : t('No finished orders waiting for service')}
          </div>
        )}

        {/* Order cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile
              ? '1fr'
              : 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))',
            gap: isMobile ? 12 : 18,
            alignItems: 'start',
          }}
        >
          {visible.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              now={now}
              isNew={Boolean(newIds[order.id])}
              busy={busy}
              onMarkReady={markReady}
              onMarkAllReady={markAllReady}
              t={t}
              isMobile={isMobile}
            />
          ))}
        </div>
      </div>
    </div>
  );
}