/* -------------------------------------------------------------------------- */
/*                              Toast Bus                                     */
/* -------------------------------------------------------------------------- */
/*  A tiny pub/sub for showing toasts anywhere in the app.                    */
/*  The UI listens (e.g. a <ToastContainer>) and renders each event.          */
/* -------------------------------------------------------------------------- */

const listeners = new Set();

// Monotonic counter — collision-free, sortable, human-readable in logs.
let seq = 0;
const nextId = () => `t_${Date.now().toString(36)}_${(++seq).toString(36)}`;

// ---- Defaults --------------------------------------------------------------

const DURATION = {
  success: 3000,
  info:    3500,
  warning: 5000,
  error:   7000, // errors linger longer so they can be read
};

const MAX_VISIBLE = 5; // cap how many toasts can be queued at once

// ---- Dedup: same message+type within this window is coalesced ------------

const DEDUP_WINDOW_MS = 1500;
const recent = new Map(); // key = `${type}::${message}` → timestamp

const shouldSkip = (type, message) => {
  const key = `${type}::${message}`;
  const now = Date.now();
  const last = recent.get(key);
  if (last && now - last < DEDUP_WINDOW_MS) {
    recent.set(key, now); // slide the window
    return true;
  }
  recent.set(key, now);
  return false;
};

// Periodically clear the dedup map so it doesn't grow forever.
setInterval(() => {
  const cutoff = Date.now() - DEDUP_WINDOW_MS * 2;
  for (const [key, ts] of recent) {
    if (ts < cutoff) recent.delete(key);
  }
}, 60_000).unref?.();

// ---- Normalise payload ------------------------------------------------------

const normalise = (type, payload) => {
  // Accept a string or a rich object
  const opts = typeof payload === 'string' ? { message: payload } : payload || {};

  const message =
    typeof opts.message === 'string'
      ? opts.message
      : opts.message
        ? String(opts.message)
        : '';

  if (!message) return null;

  return {
    id: nextId(),
    type,
    message,
    title: opts.title || undefined,
    action: opts.action || undefined, // { label, onClick }
    duration: Number.isFinite(opts.duration) ? opts.duration : DURATION[type] ?? 4000,
    dismissible: opts.dismissible !== false,
    dedupeKey: opts.dedupeKey, // caller can override the default dedup key
    meta: opts.meta || undefined,
    createdAt: Date.now(),
  };
};

// ---- Notify ----------------------------------------------------------------

function notify(type, payload) {
  const toast = normalise(type, payload);
  if (!toast) return null;

  // Dedup unless the caller opted out
  if (toast.dedupeKey === false) {
    /* skip dedup */
  } else if (shouldSkip(type, toast.dedupeKey || toast.message)) {
    return null;
  }

  // Dispatch to each listener, isolating failures
  for (const fn of listeners) {
    try {
      fn(toast);
    } catch (err) {
      // One broken listener must not break the toast system
      // eslint-disable-next-line no-console
      console.error('[toast] listener threw:', err);
    }
  }

  return toast.id;
}

// ---- Public API -------------------------------------------------------------

const toast = {
  success: (msg) => notify('success', msg),
  error:   (msg) => notify('error',   msg),
  warning: (msg) => notify('warning', msg),
  info:    (msg) => notify('info',    msg),

  /** Force-show a toast even if it duplicates a recent one. */
  force: (type, msg) => notify(type, typeof msg === 'string' ? { message: msg, dedupeKey: false } : { ...msg, dedupeKey: false }),

  /** Dismiss every active toast (listeners should clear their queues). */
  clear: () => {
    for (const fn of listeners) {
      try { fn({ __clearAll: true }); } catch { /* ignore */ }
    }
  },

  /** Current number of registered listeners (useful in dev tools). */
  get size() {
    return listeners.size;
  },
};

// ---- Listener registration --------------------------------------------------

/**
 * Register a toast listener.
 * Returns an unsubscribe function. Safe to call multiple times.
 *
 * @param {(toast: { id, type, message, title?, action?, duration, createdAt, __clearAll? }) => void} fn
 * @returns {() => void}
 */
function addListener(fn) {
  if (typeof fn !== 'function') {
    throw new TypeError('addListener(fn): fn must be a function');
  }
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ---- Constants exposed for the UI ------------------------------------------

export const TOAST_DEFAULTS = {
  DURATION,
  MAX_VISIBLE,
  DEDUP_WINDOW_MS,
};

export { addListener, notify };
export default toast;