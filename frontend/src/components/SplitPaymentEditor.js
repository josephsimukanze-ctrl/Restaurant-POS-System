import React, { useEffect, useState } from 'react';
import { MdAdd, MdClose } from 'react-icons/md';

const METHODS = ['Cash', 'Card', 'Mobile Money', 'Bank Transfer'];

/**
 * Reusable split-payment editor. Lets a user record one or more payment lines
 * (method + amount) toward a target total. Reports running totals and whether
 * the sum is enough to satisfy the bill via onChange.
 *
 * Props:
 *   total       — number, the amount due
 *   initial     — optional, [{method, amount}] to seed (defaults to one Cash line)
 *   onChange({ payments, totalTendered, change, balance, isEnough })
 *   compact     — bool, smaller paddings/font for cramped pages (Check-In)
 */
export default function SplitPaymentEditor({ total, initial, onChange, compact = false }) {
  const [lines, setLines] = useState(initial && initial.length > 0
    ? initial
    : [{ method: 'Cash', amount: '' }]);
  // Tracks whether the user has manually edited the lines. Once true, we stop
  // auto-syncing the amount with `total` (so the user's typed amount sticks).
  const [userTouched, setUserTouched] = useState(false);

  // Auto-fill the first line as `total` changes — but only if the user
  // hasn't started editing yet. Useful on Check-In: the amount fills in as
  // the receptionist picks the room / changes the dates.
  useEffect(() => {
    if (userTouched) return;
    if (!(total > 0)) return;
    setLines(p => {
      if (p.length !== 1) return p;
      return [{ method: p[0].method || 'Cash', amount: total.toFixed(2) }];
    });
  }, [total, userTouched]);

  // Notify parent on every change
  useEffect(() => {
    const valid = lines
      .map(l => ({ method: l.method, amount: parseFloat(l.amount) || 0 }))
      .filter(l => l.amount > 0);
    const totalTendered = valid.reduce((s, l) => s + l.amount, 0);
    const change   = Math.max(0, totalTendered - (total || 0));
    const balance  = Math.max(0, (total || 0) - totalTendered);
    const isEnough = totalTendered >= (total || 0) && totalTendered > 0;
    onChange?.({ payments: valid, totalTendered, change, balance, isEnough });
  }, [lines, total]); // eslint-disable-line

  const addLine    = () => { setUserTouched(true); setLines(p => [...p, { method: 'Cash', amount: '' }]); };
  const removeLine = (i) => { setUserTouched(true); setLines(p => p.filter((_, idx) => idx !== i)); };
  const updateLine = (i, key, val) => { setUserTouched(true); setLines(p => p.map((l, idx) => idx === i ? { ...l, [key]: val } : l)); };

  // Quick-fill: set the first empty/zero line to the remaining balance
  const fillRemaining = () => {
    setUserTouched(true);
    const tendered = lines.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0);
    const remaining = Math.max(0, (total || 0) - tendered);
    if (remaining <= 0) return;
    setLines(p => {
      const idx = p.findIndex(l => !(parseFloat(l.amount) > 0));
      if (idx >= 0) return p.map((l, i) => i === idx ? { ...l, amount: remaining.toFixed(2) } : l);
      return [...p, { method: 'Cash', amount: remaining.toFixed(2) }];
    });
  };

  const tendered = lines.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0);
  const change   = Math.max(0, tendered - (total || 0));
  const balance  = Math.max(0, (total || 0) - tendered);
  const isEnough = tendered >= (total || 0) && tendered > 0;

  const pad = compact ? '7px 10px' : '9px 12px';
  const inputSt = { padding: pad, border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', boxSizing: 'border-box', width: '100%' };

  return (
    <div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {lines.map((line, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select value={line.method} onChange={e => updateLine(i, 'method', e.target.value)}
              style={{ ...inputSt, width: 150 }}>
              {METHODS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <input type="number" min="0" step="0.01" value={line.amount}
              onChange={e => updateLine(i, 'amount', e.target.value)}
              placeholder="0.00"
              style={{ ...inputSt, flex: 1 }} />
            <button type="button" onClick={() => removeLine(i)}
              disabled={lines.length === 1}
              title="Remove this line"
              style={{ background: 'none', border: 'none', color: lines.length === 1 ? '#cbd5e1' : '#ef4444', cursor: lines.length === 1 ? 'not-allowed' : 'pointer', fontSize: 18, padding: 4 }}>
              <MdClose />
            </button>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <button type="button" onClick={addLine}
          style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#f1f5f9', border: 'none', borderRadius: 7, padding: '7px 12px', fontSize: 12, fontWeight: 600, color: '#374151', cursor: 'pointer' }}>
          <MdAdd /> Add Payment
        </button>
        {balance > 0 && (
          <button type="button" onClick={fillRemaining}
            style={{ background: '#dbeafe', border: 'none', borderRadius: 7, padding: '7px 12px', fontSize: 12, fontWeight: 600, color: '#1d4ed8', cursor: 'pointer' }}>
            Fill ${balance.toFixed(2)}
          </button>
        )}
      </div>

      {/* Totals */}
      <div style={{ marginTop: 12, padding: '10px 14px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span style={{ fontSize: 12, color: '#64748b' }}>Total Due</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0d1b4b' }}>${(total || 0).toFixed(2)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span style={{ fontSize: 12, color: '#64748b' }}>Total Tendered</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: isEnough ? '#15803d' : '#dc2626' }}>${tendered.toFixed(2)}</span>
        </div>
        <div style={{ height: 1, background: '#e2e8f0', margin: '6px 0' }} />
        {balance > 0 ? (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#dc2626' }}>Balance Due</span>
            <span style={{ fontSize: 14, fontWeight: 800, color: '#dc2626' }}>${balance.toFixed(2)}</span>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: change > 0 ? '#c9a227' : '#15803d' }}>{change > 0 ? 'Change' : 'Settled'}</span>
            <span style={{ fontSize: 14, fontWeight: 800, color: change > 0 ? '#c9a227' : '#15803d' }}>${change.toFixed(2)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
