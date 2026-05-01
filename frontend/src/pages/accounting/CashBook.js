import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdRefresh, MdArrowUpward, MdArrowDownward, MdEdit, MdSave, MdClose, MdPrint } from 'react-icons/md';
import { openPrint, a4, header, footer } from '../../utils/print';
import { useAuth } from '../../context/AuthContext';
import toast from '../../utils/toast';

const API     = process.env.REACT_APP_API_URL || '/api';
const todayStr = () => new Date().toISOString().slice(0, 10);

const TYPE_STYLE = {
  CR: { bg: '#dcfce7', color: '#15803d' },
  PV: { bg: '#fee2e2', color: '#dc2626' },
  AP: { bg: '#ede9fe', color: '#7c3aed' },
};

function SummaryCard({ label, value, color, borderColor, icon }) {
  return (
    <div style={{ background: '#fff', borderRadius: 14, padding: '18px 22px', flex: 1, minWidth: 160, boxShadow: '0 2px 8px rgba(0,0,0,0.07)', borderLeft: `4px solid ${borderColor}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 18, color: borderColor }}>{icon}</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
      </div>
      <div style={{ fontSize: 26, fontWeight: 800, color }}>{value}</div>
    </div>
  );
}

export default function CashBook() {
  const { user } = useAuth();
  const canEdit = user && ['manager', 'administrator', 'admin'].includes((user.role || '').toLowerCase());

  const [data, setData]         = useState(null);
  const [from, setFrom]         = useState('');
  const [to, setTo]             = useState('');
  const [loading, setLoading]   = useState(true);
  const [editingOB, setEditingOB] = useState(false);
  const [obInput, setObInput]   = useState('');
  const [savingOB, setSavingOB] = useState(false);

  const load = (f = from, t = to) => {
    setLoading(true);
    const params = [];
    if (f) params.push(`from=${f}`);
    if (t) params.push(`to=${t}`);
    axios.get(`${API}/cash-book${params.length ? '?' + params.join('&') : ''}`)
      .then(r => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []); // eslint-disable-line

  const handleDateChange = (field, val) => {
    const next = { from, to, [field]: val };
    if (field === 'from') setFrom(val);
    else setTo(val);
    load(next.from, next.to);
  };

  const saveOB = async () => {
    const val = parseFloat(obInput);
    if (isNaN(val)) { toast.warning('Enter a valid number'); return; }
    setSavingOB(true);
    try {
      await axios.put(`${API}/cash-book/opening-balance`, { value: val });
      toast.success('Opening balance updated');
      setEditingOB(false);
      load();
    } catch { toast.error('Failed to update opening balance'); }
    finally { setSavingOB(false); }
  };

  const dateInputStyle = { padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', cursor: 'pointer' };

  const storedOB = parseFloat(data?.stored_opening || 0);
  const ob       = parseFloat(data?.opening_balance || 0);   // calculated for date range
  const totalIn  = parseFloat(data?.total_in || 0);
  const totalOut = parseFloat(data?.total_out || 0);
  const balance  = parseFloat(data?.current_balance || 0);

  return (
    <div style={{ padding: 32 }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, position: 'sticky', top: 0, zIndex: 10, background: '#f1f5f9', paddingBottom: 12, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0d1b4b' }}>Cash Book</h2>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>Auto-generated from Cash Receipts, Payment Vouchers &amp; AP Payments</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={() => {
            if (!data) return;
            const fmt = v => parseFloat(v||0).toFixed(2);
            const tRows = data.entries.map((e,i) => {
              const ts = {CR:'#16a34a',PV:'#dc2626',AP:'#7c3aed'}[e.type]||'#374151';
              return `<tr style="${i%2===1?'background:#fafafa':''}">
                <td>${e.date}</td><td>${e.description}</td><td style="font-size:9px;color:#9ca3af">${e.ref}</td>
                <td style="text-align:center;font-weight:700;color:${ts}">${e.type}</td>
                <td style="text-align:right;color:#16a34a">${parseFloat(e.receipt_amount)>0?'$'+fmt(e.receipt_amount):''}</td>
                <td style="text-align:right;color:#dc2626">${parseFloat(e.payment_amount)>0?'$'+fmt(e.payment_amount):''}</td>
                <td style="text-align:right;font-weight:600">$${fmt(e.balance)}</td>
              </tr>`;
            }).join('');
            openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
              ${header('Cash Book', 'Accounting', `${from} — ${to}`)}
              <div class="stats" style="grid-template-columns:repeat(4,1fr)">
                <div class="stat"><div class="stat-lbl">Opening Balance</div><div class="stat-val" style="color:#2563eb">$${fmt(ob)}</div></div>
                <div class="stat"><div class="stat-lbl">Total In (CR)</div><div class="stat-val" style="color:#16a34a">$${fmt(totalIn)}</div></div>
                <div class="stat"><div class="stat-lbl">Total Out (PV+AP)</div><div class="stat-val" style="color:#dc2626">$${fmt(totalOut)}</div></div>
                <div class="stat"><div class="stat-lbl">Current Balance</div><div class="stat-val" style="color:${balance>=0?'#16a34a':'#dc2626'}">$${fmt(balance)}</div></div>
              </div>
              <table><thead><tr><th>Date</th><th>Description</th><th>Reference</th><th style="text-align:center">Type</th><th style="text-align:right">Cash In</th><th style="text-align:right">Cash Out</th><th style="text-align:right">Balance</th></tr></thead>
              <tbody><tr style="background:#eff6ff"><td>—</td><td style="font-weight:700">Opening Balance</td><td style="font-size:9px">OB</td><td style="text-align:center;font-weight:700;color:#2563eb">OB</td><td style="text-align:right;font-weight:700;color:#2563eb">$${fmt(ob)}</td><td></td><td style="text-align:right;font-weight:700">$${fmt(ob)}</td></tr>${tRows}</tbody>
              <tfoot><tr class="tot"><td colspan="4">TOTALS · ${data.entries.length} entries</td><td style="text-align:right;color:#16a34a">$${fmt(totalIn)}</td><td style="text-align:right;color:#dc2626">$${fmt(totalOut)}</td><td style="text-align:right">$${fmt(balance)}</td></tr></tfoot>
              </table>${footer()}</body></html>`);
          }} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#374151' }}>
            <MdPrint /> Print
          </button>
          <button onClick={() => load()} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#374151' }}>
            <MdRefresh /> Refresh
          </button>
        </div>
      </div>

      {/* Date filter */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24, background: '#fff', padding: '14px 18px', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>Date:</span>
        <input type="date" value={from} onChange={e => handleDateChange('from', e.target.value)} style={dateInputStyle} />
        <span style={{ color: '#94a3b8' }}>to</span>
        <input type="date" value={to} onChange={e => handleDateChange('to', e.target.value)} style={dateInputStyle} />
        <button onClick={() => { const t = todayStr(); setFrom(t); setTo(t); load(t, t); }}
          style={{ padding: '8px 14px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
          Today
        </button>
        <button onClick={() => { setFrom(''); setTo(''); load('', ''); }}
          style={{ padding: '8px 14px', background: '#fef3c7', border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', color: '#b45309' }}>
          Clear
        </button>
      </div>

      {loading && <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>Loading...</div>}

      {!loading && data && (
        <>
          {/* Summary cards */}
          <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>

            {/* Opening balance card — editable */}
            <div style={{ background: '#fff', borderRadius: 14, padding: '18px 22px', flex: 1, minWidth: 180, boxShadow: '0 2px 8px rgba(0,0,0,0.07)', borderLeft: '4px solid #2563eb' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Opening Balance</span>
                  {ob !== storedOB && <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>Stored: ${storedOB.toFixed(2)} + prior transactions</div>}
                </div>
                {canEdit && !editingOB && !from && !to && (
                  <button onClick={() => { setObInput(String(storedOB)); setEditingOB(true); }}
                    style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 16, padding: 2 }}><MdEdit /></button>
                )}
              </div>
              {editingOB ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontWeight: 700, color: '#2563eb' }}>$</span>
                  <input type="number" step="0.01" value={obInput} onChange={e => setObInput(e.target.value)} autoFocus
                    style={{ flex: 1, padding: '6px 8px', border: '1.5px solid #2563eb', borderRadius: 8, fontSize: 16, fontWeight: 700, outline: 'none', width: 100 }} />
                  <button onClick={saveOB} disabled={savingOB} style={{ background: 'none', border: 'none', color: '#15803d', cursor: 'pointer', fontSize: 20 }}><MdSave /></button>
                  <button onClick={() => setEditingOB(false)} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 20 }}><MdClose /></button>
                </div>
              ) : (
                <div style={{ fontSize: 26, fontWeight: 800, color: '#2563eb' }}>${ob.toFixed(2)}</div>
              )}
            </div>

            <SummaryCard label="Total In (CR)"  value={`$${totalIn.toFixed(2)}`}  color="#15803d" borderColor="#10b981" icon={<MdArrowUpward />} />
            <SummaryCard label="Total Out (PV+AP)" value={`$${totalOut.toFixed(2)}`} color="#dc2626" borderColor="#ef4444" icon={<MdArrowDownward />} />
            <div style={{ background: balance >= 0 ? '#f0fdf4' : '#fef2f2', borderRadius: 14, padding: '18px 22px', flex: 1, minWidth: 160, boxShadow: '0 2px 8px rgba(0,0,0,0.07)', borderLeft: `4px solid ${balance >= 0 ? '#22c55e' : '#ef4444'}` }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>Current Balance</div>
              <div style={{ fontSize: 26, fontWeight: 800, color: balance >= 0 ? '#15803d' : '#dc2626' }}>
                {balance >= 0 ? '' : '-'}${Math.abs(balance).toFixed(2)}
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>OB + In − Out</div>
            </div>
          </div>

          {/* Transaction table */}
          <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 700, fontSize: 15, color: '#0d1b4b' }}>Transactions</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>{data.entries.length} entries</div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#0d1b4b' }}>
                    {['Date', 'Description', 'Reference', 'Type', 'Cash In', 'Cash Out', 'Balance'].map((h, i) => (
                      <th key={h} style={{ padding: '11px 14px', textAlign: i >= 4 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {/* Opening Balance row */}
                  <tr style={{ background: '#eff6ff', borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '10px 14px', color: '#64748b' }}>—</td>
                    <td style={{ padding: '10px 14px', fontWeight: 700, color: '#0d1b4b' }}>Opening Balance</td>
                    <td style={{ padding: '10px 14px', color: '#94a3b8', fontSize: 11 }}>OB</td>
                    <td style={{ padding: '10px 14px' }}>
                      <span style={{ background: '#dbeafe', color: '#1d4ed8', padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>OB</span>
                    </td>
                    <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: '#2563eb' }}>${ob.toFixed(2)}</td>
                    <td style={{ padding: '10px 14px', textAlign: 'right' }}></td>
                    <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: '#2563eb' }}>${ob.toFixed(2)}</td>
                  </tr>

                  {data.entries.length === 0 && (
                    <tr><td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No transactions for selected period.</td></tr>
                  )}

                  {data.entries.map((e, i) => {
                    const ts = TYPE_STYLE[e.type] || TYPE_STYLE.CR;
                    return (
                      <tr key={i} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                        <td style={{ padding: '10px 14px', color: '#475569', whiteSpace: 'nowrap' }}>{e.date}</td>
                        <td style={{ padding: '10px 14px', fontWeight: 500, color: '#1e293b' }}>{e.description}</td>
                        <td style={{ padding: '10px 14px', color: '#94a3b8', fontSize: 11 }}>{e.ref}</td>
                        <td style={{ padding: '10px 14px' }}>
                          <span style={{ background: ts.bg, color: ts.color, padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>{e.type}</span>
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', color: '#15803d', fontWeight: parseFloat(e.receipt_amount) > 0 ? 600 : 400 }}>
                          {parseFloat(e.receipt_amount) > 0 ? `$${parseFloat(e.receipt_amount).toFixed(2)}` : ''}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', color: e.type === 'AP' ? '#7c3aed' : '#dc2626', fontWeight: parseFloat(e.payment_amount) > 0 ? 600 : 400 }}>
                          {parseFloat(e.payment_amount) > 0 ? `$${parseFloat(e.payment_amount).toFixed(2)}` : ''}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: parseFloat(e.balance) >= 0 ? '#0d1b4b' : '#dc2626' }}>
                          ${parseFloat(e.balance).toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {data.entries.length > 0 && (
                  <tfoot>
                    <tr style={{ background: '#f8fafc', borderTop: '2px solid #e2e8f0' }}>
                      <td colSpan={4} style={{ padding: '12px 14px', fontWeight: 700, color: '#374151', fontSize: 13 }}>TOTALS · {data.entries.length} entries</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#15803d', fontSize: 15 }}>${totalIn.toFixed(2)}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#dc2626', fontSize: 15 }}>${totalOut.toFixed(2)}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: balance >= 0 ? '#15803d' : '#dc2626', fontSize: 15 }}>${balance.toFixed(2)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
