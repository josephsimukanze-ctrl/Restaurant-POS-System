import React, { useEffect, useState } from 'react';
import { MdKeyboardHide, MdBackspace, MdClose } from 'react-icons/md';

// Per-device on-screen number pad for touch POS PCs.
// Hidden by default. Manager enables via Settings → "Show on-screen numpad button".
// When enabled: a floating ⌨ button sits in the bottom-right. Tap to slide a
// fixed full-height numpad in from the right edge.

const STORAGE_KEY     = 'numpad_enabled';
const NUMPAD_OPEN_EVT = 'numpad-toggle';

export const isNumpadEnabled = () => localStorage.getItem(STORAGE_KEY) === '1';

export const setNumpadEnabled = (on) => {
  localStorage.setItem(STORAGE_KEY, on ? '1' : '0');
  window.dispatchEvent(new Event(NUMPAD_OPEN_EVT));
};

// Insert a character into whatever input currently has focus, preserving
// React's controlled state by going through the native value setter and
// dispatching a synthetic 'input' event.
function insertIntoFocused(char) {
  const el = document.activeElement;
  if (!el) return;
  if (!(el instanceof HTMLInputElement) && !(el instanceof HTMLTextAreaElement)) return;

  const start = el.selectionStart ?? el.value.length;
  const end   = el.selectionEnd   ?? el.value.length;

  // For type=number, selectionStart/End are null — fall back to appending.
  const isNumberInput = el.type === 'number';
  const current = el.value;
  const before  = isNumberInput ? current : current.slice(0, start);
  const after   = isNumberInput ? ''      : current.slice(end);
  const next    = before + char + after;

  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
  setter.call(el, next);
  el.dispatchEvent(new Event('input', { bubbles: true }));

  if (!isNumberInput) {
    const pos = start + char.length;
    try { el.setSelectionRange(pos, pos); } catch (_) {}
  }
}

function backspaceFocused() {
  const el = document.activeElement;
  if (!el) return;
  if (!(el instanceof HTMLInputElement) && !(el instanceof HTMLTextAreaElement)) return;

  const start = el.selectionStart;
  const end   = el.selectionEnd;
  const isNumberInput = el.type === 'number';

  let next;
  if (isNumberInput || start === null || end === null) {
    next = el.value.slice(0, -1);
  } else if (start === end) {
    if (start === 0) return;
    next = el.value.slice(0, start - 1) + el.value.slice(end);
  } else {
    next = el.value.slice(0, start) + el.value.slice(end);
  }

  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
  setter.call(el, next);
  el.dispatchEvent(new Event('input', { bubbles: true }));

  if (!isNumberInput && start !== null) {
    const pos = start === end ? Math.max(0, start - 1) : start;
    try { el.setSelectionRange(pos, pos); } catch (_) {}
  }
}

function clearFocused() {
  const el = document.activeElement;
  if (!el) return;
  if (!(el instanceof HTMLInputElement) && !(el instanceof HTMLTextAreaElement)) return;
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
  setter.call(el, '');
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

export default function NumPad() {
  const [enabled, setEnabled] = useState(isNumpadEnabled());
  const [open, setOpen]       = useState(false);

  // Re-read setting on storage events (other tabs) and the custom event.
  useEffect(() => {
    const handler = () => setEnabled(isNumpadEnabled());
    window.addEventListener('storage', handler);
    window.addEventListener(NUMPAD_OPEN_EVT, handler);
    return () => {
      window.removeEventListener('storage', handler);
      window.removeEventListener(NUMPAD_OPEN_EVT, handler);
    };
  }, []);

  if (!enabled) return null;

  const KEY = (label, action, opts = {}) => (
    <button
      key={label}
      onMouseDown={(e) => { e.preventDefault(); action(); }}
      style={{
        flex: opts.flex ?? 1,
        padding: '18px 0',
        background: opts.bg || '#fff',
        color: opts.color || '#0d1b4b',
        border: '1.5px solid #cbd5e1',
        borderRadius: 10,
        fontSize: opts.fontSize ?? 22,
        fontWeight: 700,
        cursor: 'pointer',
        userSelect: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
      }}>
      {label}
    </button>
  );

  const row = (children) => <div style={{ display: 'flex', gap: 8 }}>{children}</div>;

  return (
    <>
      {/* Floating toggle button — visible whenever feature is enabled */}
      <button
        onClick={() => setOpen(o => !o)}
        title={open ? 'Hide numpad' : 'Show numpad'}
        style={{
          position: 'fixed', bottom: 24, right: open ? 280 : 24, zIndex: 9999,
          width: 56, height: 56, borderRadius: '50%',
          background: open ? '#dc2626' : '#0d1b4b', color: '#fff', border: 'none',
          boxShadow: '0 6px 20px rgba(0,0,0,0.25)', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 26, transition: 'right .25s ease, background .15s',
        }}>
        {open ? <MdClose /> : <MdKeyboardHide />}
      </button>

      {/* Slide-in panel */}
      <div
        style={{
          position: 'fixed', top: 0, right: open ? 0 : -280, bottom: 0, width: 260,
          background: '#f8fafc', borderLeft: '1px solid #e2e8f0', zIndex: 9998,
          padding: '20px 16px', boxShadow: open ? '-8px 0 30px rgba(0,0,0,0.10)' : 'none',
          display: 'flex', flexDirection: 'column', gap: 8,
          transition: 'right .25s ease',
        }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#0d1b4b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12, textAlign: 'center' }}>
          Num Pad
        </div>

        {row([KEY('7', () => insertIntoFocused('7')), KEY('8', () => insertIntoFocused('8')), KEY('9', () => insertIntoFocused('9'))])}
        {row([KEY('4', () => insertIntoFocused('4')), KEY('5', () => insertIntoFocused('5')), KEY('6', () => insertIntoFocused('6'))])}
        {row([KEY('1', () => insertIntoFocused('1')), KEY('2', () => insertIntoFocused('2')), KEY('3', () => insertIntoFocused('3'))])}
        {row([KEY('0', () => insertIntoFocused('0')), KEY('.', () => insertIntoFocused('.')), KEY(<MdBackspace />, backspaceFocused, { fontSize: 20 })])}

        <button
          onMouseDown={(e) => { e.preventDefault(); clearFocused(); }}
          style={{ marginTop: 4, padding: '14px 0', background: '#fef3c7', color: '#92400e', border: '1.5px solid #fde68a', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
          Clear
        </button>

        <div style={{ marginTop: 'auto', fontSize: 11, color: '#94a3b8', textAlign: 'center', lineHeight: 1.5 }}>
          Tap a field first, then use the keys.
        </div>
      </div>
    </>
  );
}
