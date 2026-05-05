import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdClose } from 'react-icons/md';
import toast from '../utils/toast';

const API = process.env.REACT_APP_API_URL || '/api';
const inputStyle = { width: '100%', padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
const labelStyle = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 };

export default function PVModal({ defaultDate, onSaved, onClose }) {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm]       = useState({ payee: '', amount: '', reason: '', payment_date: defaultDate || today });
  const [saving, setSaving]   = useState(false);
  const [reasons, setReasons] = useState([]);
  const [dropOpen, setDropOpen] = useState(false);

  useEffect(() => {
    axios.get(`${API}/payment-vouchers/reasons`).then(r => setReasons(r.data)).catch(() => {});
  }, []);

  const f = k => ({ value: form[k], onChange: e => setForm(p => ({ ...p, [k]: e.target.value })) });

  const terms   = form.reason.toLowerCase().split(' ').filter(Boolean);
  const matches = reasons.filter(r =>
    terms.length === 0 || terms.every(t => r.toLowerCase().includes(t))
  );

  const save = async () => {
    if (!form.payee || !form.amount || !form.payment_date) { toast.warning('Fill in all required fields'); return; }
    setSaving(true);
    try {
      await axios.post(`${API}/payment-vouchers`, form);
      toast.success('Voucher created');
      onSaved();
    } catch (err) { toast.error(err.response?.data?.error || 'Error');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: 440, boxShadow: '0 24px 64px rgba(0,0,0,0.22)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, fontSize: 17 }}>New Payment Voucher</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={labelStyle}>Payee *</label>
            <input autoFocus style={inputStyle} {...f('payee')} placeholder="e.g. Landlord, Staff, Supplier" />
          </div>
          <div>
            <label style={labelStyle}>Amount ($) *</label>
            <input type="number" min="0" step="0.01" style={inputStyle} {...f('amount')} />
          </div>
          <div style={{ position: 'relative' }}>
            <label style={labelStyle}>Reason / Description</label>
            <input
              style={inputStyle}
              value={form.reason}
              placeholder="e.g. Monthly electricity bill"
              onChange={e => { setForm(p => ({ ...p, reason: e.target.value })); setDropOpen(true); }}
              onFocus={() => setDropOpen(true)}
              onBlur={() => setTimeout(() => setDropOpen(false), 150)}
            />
            {dropOpen && matches.length > 0 && (
              <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.1)', zIndex: 100, maxHeight: 180, overflowY: 'auto', marginTop: 4 }}>
                {matches.map((r, i) => (
                  <div key={i} onMouseDown={() => { setForm(p => ({ ...p, reason: r })); setDropOpen(false); }}
                    style={{ padding: '9px 14px', cursor: 'pointer', fontSize: 13, color: '#1e293b' }}
                    onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    {r}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <label style={labelStyle}>Payment Date *</label>
            <input type="date" style={inputStyle} {...f('payment_date')} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          <button onClick={save} disabled={saving} style={{ flex: 1, padding: '11px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
            {saving ? 'Saving...' : 'Create Voucher'}
          </button>
          <button onClick={onClose} style={{ padding: '11px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
