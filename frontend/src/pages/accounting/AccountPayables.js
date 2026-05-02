import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdPayment, MdClose, MdRefresh, MdSearch, MdPrint, MdExpandMore, MdExpandLess, MdDelete, MdEdit } from 'react-icons/md';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';
import { openPrint, a4, header, footer } from '../../utils/print';
import { useLanguage } from '../../context/LanguageContext';

const API = process.env.REACT_APP_API_URL || '/api';
const fmt = v => parseFloat(v || 0).toFixed(2);
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const STATUS_STYLE = {
  'Paid':         { bg: '#dcfce7', color: '#15803d' },
  'Partial':      { bg: '#fef3c7', color: '#b45309' },
  'Unpaid':       { bg: '#fee2e2', color: '#dc2626' },
  'No Purchases': { bg: '#f1f5f9', color: '#64748b' },
};

const inputSt = { width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
const labelSt = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 };

function PayModal({ supplier, onPaid, onClose }) {
  const { t } = useLanguage();
  const [amount, setAmount]       = useState(parseFloat(supplier.balance) > 0 ? parseFloat(supplier.balance).toFixed(2) : '');
  const [date, setDate]           = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState(`Payment to ${supplier.supplier_name}`);
  const [saving, setSaving]       = useState(false);

  const save = async () => {
    if (!amount || parseFloat(amount) <= 0) { toast.warning('Enter a valid amount'); return; }
    setSaving(true);
    try {
      await axios.post(`${API}/account-payables/pay`, {
        supplier_id: supplier.id, amount: parseFloat(amount),
        payment_date: date, description,
      });
      toast.success('Payment recorded — applied FIFO to oldest GRNs');
      onPaid();
    } catch (err) { toast.error(err.response?.data?.error || 'Error recording payment');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: 440, boxShadow: '0 24px 64px rgba(0,0,0,0.25)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <h3 style={{ margin: 0, color: '#0d1b4b', fontSize: 17 }}>{t('Record Payment')}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
        </div>
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 14px', marginBottom: 18 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: '#15803d' }}>{supplier.supplier_name}</div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 3, display: 'flex', gap: 20 }}>
            <span>Total: <strong>${fmt(supplier.total_purchases)}</strong></span>
            <span>Paid: <strong style={{ color: '#15803d' }}>${fmt(supplier.total_paid)}</strong></span>
            <span>Balance: <strong style={{ color: '#dc2626' }}>${fmt(supplier.balance)}</strong></span>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div><label style={labelSt}>Amount ($) *</label>
            <input type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} style={inputSt} placeholder="0.00" autoFocus />
          </div>
          <div><label style={labelSt}>Payment Date *</label>
            <input type="date" value={date} onChange={e => setDate(e.target.value)} style={inputSt} />
          </div>
          <div><label style={labelSt}>Description</label>
            <input value={description} onChange={e => setDescription(e.target.value)} style={inputSt} />
          </div>
        </div>
        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8, padding: '8px 12px', marginTop: 14, fontSize: 12, color: '#1d4ed8' }}>
          {t('Payment will be applied to oldest unpaid GRNs first (FIFO)')}
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button onClick={save} disabled={saving} style={{ flex: 1, padding: '12px', background: '#15803d', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer' }}>
            {saving ? t('Loading...') : t('Record Payment')}
          </button>
          <button onClick={onClose} style={{ padding: '12px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>{t('Cancel')}</button>
        </div>
      </div>
    </div>
  );
}

function EditPaymentModal({ payment, supplier, onSaved, onClose }) {
  const { t } = useLanguage();
  const [amount, setAmount]           = useState(parseFloat(payment.amount).toFixed(2));
  const [date, setDate]               = useState(payment.payment_date);
  const [description, setDescription] = useState(payment.description || '');
  const [saving, setSaving]           = useState(false);

  const save = async () => {
    if (!amount || parseFloat(amount) <= 0) { toast.warning('Enter a valid amount'); return; }
    setSaving(true);
    try {
      await axios.put(`${API}/account-payables/payment/${payment.id}`, {
        amount: parseFloat(amount), payment_date: date, description,
      });
      toast.success('Payment updated');
      onSaved();
    } catch (err) { toast.error(err.response?.data?.error || 'Error');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100 }}>
      <div style={{ background: '#fff', borderRadius: 14, padding: 26, width: 420, boxShadow: '0 24px 64px rgba(0,0,0,0.3)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <h3 style={{ margin: 0, color: '#0d1b4b', fontSize: 16 }}>Edit Payment · {payment.payment_number}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
        </div>
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '8px 12px', marginBottom: 16, fontSize: 12, color: '#15803d', fontWeight: 600 }}>
          {supplier.supplier_name}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
          <div><label style={labelSt}>Amount ($) *</label>
            <input type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} style={inputSt} autoFocus />
          </div>
          <div><label style={labelSt}>Payment Date *</label>
            <input type="date" value={date} onChange={e => setDate(e.target.value)} style={inputSt} />
          </div>
          <div><label style={labelSt}>Description</label>
            <input value={description} onChange={e => setDescription(e.target.value)} style={inputSt} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button onClick={save} disabled={saving} style={{ flex: 1, padding: '11px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer' }}>
            {saving ? t('Loading...') : t('Payment updated')}
          </button>
          <button onClick={onClose} style={{ padding: '11px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>{t('Cancel')}</button>
        </div>
      </div>
    </div>
  );
}

function BreakdownModal({ supplier, onClose, onRefresh }) {
  const { t } = useLanguage();
  const [data, setData]           = useState(null);
  const [loading, setLoading]     = useState(true);
  const [editPayment, setEditPayment] = useState(null);
  const { confirm, ConfirmDialog } = useConfirm();

  const load = () => {
    setLoading(true);
    axios.get(`${API}/account-payables/breakdown/${supplier.id}`)
      .then(r => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []); // eslint-disable-line

  const deletePayment = async (pmt) => {
    if (!await confirm(`Delete payment of $${fmt(pmt.amount)} on ${pmt.payment_date}?`, { confirmText: 'Delete', danger: true })) return;
    try {
      await axios.delete(`${API}/account-payables/payment/${pmt.id}`);
      toast.success(t('Payment deleted'));
      load();
      onRefresh();
    } catch (err) { toast.error(err.response?.data?.error || 'Error'); }
  };

  const printBreakdown = () => {
    if (!data) return;
    const totalPurchases = (data.grns || []).reduce((s, g) => s + parseFloat(g.total_amount), 0);
    const totalPaid      = (data.payments || []).reduce((s, p) => s + parseFloat(p.amount), 0);
    const balance        = totalPurchases - totalPaid;

    const grnRows = (data.grns || []).map((g, i) => `
      <tr style="${i%2===1?'background:#fafafa':''}">
        <td style="padding:7px 10px">${g.grn_number}</td>
        <td style="padding:7px 10px">${fmtDate(g.date)}</td>
        <td style="padding:7px 10px;text-align:right;font-weight:600">$${fmt(g.total_amount)}</td>
      </tr>`).join('');

    const pmtRows = (data.payments || []).map((p, i) => `
      <tr style="${i%2===1?'background:#fafafa':''}">
        <td style="padding:7px 10px">${p.payment_number}</td>
        <td style="padding:7px 10px">${fmtDate(p.payment_date)}</td>
        <td style="padding:7px 10px">${p.description || '—'}</td>
        <td style="padding:7px 10px;text-align:right;color:#15803d;font-weight:600">$${fmt(p.amount)}</td>
      </tr>`).join('');

    const sigs = [['Prepared By',''],['Checked By',''],['Printed By','']].map(([l,n])=>`
      <div style="text-align:center">
        <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:4px">${l}</div>
        <div style="min-height:16px;font-size:11px;font-weight:600;margin-bottom:4px">${n}</div>
        <div style="height:30px;border-bottom:1.5px solid #000;margin-bottom:3px"></div>
        <div style="font-size:9px;text-align:center">Name / Signature / Date</div>
      </div>`).join('');

    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header(`AP — ${supplier.supplier_name}`, 'Supplier Breakdown', new Date().toLocaleDateString())}
      <h3 style="font-size:11px;font-weight:700;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1.5px solid #000;padding-bottom:4px">Purchases (GRN)</h3>
      <table style="margin-bottom:18px"><thead><tr><th>GRN #</th><th>Date</th><th style="text-align:right">Amount</th></tr></thead>
      <tbody>${grnRows}</tbody>
      <tfoot><tr class="tot"><td colspan="2" style="text-align:right">Total Purchases:</td><td style="text-align:right">$${fmt(totalPurchases)}</td></tr></tfoot>
      </table>
      <h3 style="font-size:11px;font-weight:700;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1.5px solid #000;padding-bottom:4px">Payments Made</h3>
      <table style="margin-bottom:18px"><thead><tr><th>Ref #</th><th>Date</th><th>Description</th><th style="text-align:right">Amount</th></tr></thead>
      <tbody>${pmtRows}</tbody>
      <tfoot><tr class="tot"><td colspan="3" style="text-align:right">Total Paid:</td><td style="text-align:right;color:#15803d">$${fmt(totalPaid)}</td></tr></tfoot>
      </table>
      <div style="border:2px solid #000;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;margin-bottom:24px">
        <span style="font-weight:700;font-size:14px">Outstanding Balance:</span>
        <span style="font-weight:800;font-size:18px;color:${balance>0?'#dc2626':'#15803d'}">$${fmt(balance)}</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:24px;margin-top:28px">${sigs}</div>
      ${footer()}</body></html>`);
  };

  const totalPurchases = (data?.grns || []).reduce((s, g) => s + parseFloat(g.total_amount), 0);
  const totalPaid      = (data?.payments || []).reduce((s, p) => s + parseFloat(p.amount), 0);
  const balance        = totalPurchases - totalPaid;

  return (
    <>
      {ConfirmDialog}
      {editPayment && (
        <EditPaymentModal
          payment={editPayment}
          supplier={supplier}
          onSaved={() => { setEditPayment(null); load(); onRefresh(); }}
          onClose={() => setEditPayment(null)}
        />
      )}
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
        <div style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 660, maxHeight: '88vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 64px rgba(0,0,0,0.3)' }}>

          {/* Sticky header */}
          <div style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0, position: 'sticky', top: 0, background: '#fff', zIndex: 1 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 17, color: '#0d1b4b' }}>{supplier.supplier_name}</div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{t('Supplier account breakdown')}</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={printBreakdown} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 14px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                <MdPrint size={14} /> {t('Print')}
              </button>
              <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: 22 }}><MdClose /></button>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '18px 24px' }}>
            {loading && <div style={{ textAlign: 'center', color: '#94a3b8', padding: 32 }}>{t('Loading...')}</div>}
            {!loading && data && (
              <>
                {/* GRNs */}
                <h3 style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('Purchases (GRN) — oldest first')}</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 20 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      {[t('GRN #'), t('Date'), t('Amount')].map((h, i) => (
                        <th key={h} style={{ padding: '8px 12px', textAlign: i === 2 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#64748b' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(data.grns || []).length === 0 && <tr><td colSpan={3} style={{ padding: '16px', textAlign: 'center', color: '#94a3b8' }}>{t('No GRNs yet')}</td></tr>}
                    {(data.grns || []).map(g => (
                      <tr key={g.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '8px 12px', color: '#64748b', fontSize: 12 }}>{g.grn_number}</td>
                        <td style={{ padding: '8px 12px' }}>{fmtDate(g.date)}</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>${fmt(g.total_amount)}</td>
                      </tr>
                    ))}
                    <tr style={{ background: '#fef2f2', fontWeight: 700 }}>
                      <td colSpan={2} style={{ padding: '8px 12px', textAlign: 'right', fontSize: 12 }}>{t('Total Purchases:')}</td>
                      <td style={{ padding: '8px 12px', textAlign: 'right', color: '#dc2626' }}>${fmt(totalPurchases)}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Payments */}
                <h3 style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('Payments Made')}</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 16 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      {['Ref #', 'Date', 'Description', 'Amount', ''].map((h, i) => (
                        <th key={h} style={{ padding: '8px 12px', textAlign: i === 3 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#64748b' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(data.payments || []).length === 0 && <tr><td colSpan={5} style={{ padding: '16px', textAlign: 'center', color: '#94a3b8' }}>{t('No payments yet')}</td></tr>}
                    {(data.payments || []).map(p => (
                      <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '8px 12px', color: '#64748b', fontSize: 12 }}>{p.payment_number}</td>
                        <td style={{ padding: '8px 12px' }}>{fmtDate(p.payment_date)}</td>
                        <td style={{ padding: '8px 12px', color: '#64748b' }}>{p.description || '—'}</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', color: '#15803d', fontWeight: 600 }}>${fmt(p.amount)}</td>
                        <td style={{ padding: '8px 12px' }}>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button onClick={() => setEditPayment(p)} style={{ background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer', fontSize: 16 }}><MdEdit /></button>
                            <button onClick={() => deletePayment(p)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 16 }}><MdDelete /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    <tr style={{ background: '#f0fdf4', fontWeight: 700 }}>
                      <td colSpan={3} style={{ padding: '8px 12px', textAlign: 'right', fontSize: 12 }}>{t('Total Paid:')}</td>
                      <td style={{ padding: '8px 12px', textAlign: 'right', color: '#15803d' }}>${fmt(totalPaid)}</td>
                      <td />
                    </tr>
                  </tbody>
                </table>

                {/* Net balance */}
                <div style={{ background: balance > 0 ? '#fef2f2' : '#f0fdf4', border: `1px solid ${balance > 0 ? '#fecaca' : '#bbf7d0'}`, borderRadius: 10, padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, fontSize: 14 }}>{t('Outstanding Balance:')}</span>
                  <span style={{ fontWeight: 800, fontSize: 18, color: balance > 0 ? '#dc2626' : '#15803d' }}>${fmt(balance)}</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function AccountPayables() {
  const { t } = useLanguage();
  const [tab, setTab]           = useState('suppliers');
  const [rows, setRows]         = useState([]);
  const [stats, setStats]       = useState({ total_purchases: 0, total_paid: 0, outstanding: 0, suppliers: 0 });
  const [search, setSearch]     = useState('');
  const [filter, setFilter]     = useState('all');
  const [payModal, setPayModal] = useState(null);
  const [breakdown, setBreakdown] = useState(null);
  const [loading, setLoading]   = useState(true);

  // Payments tab state
  const [payments, setPayments]     = useState([]);
  const [pmtLoading, setPmtLoading] = useState(false);
  const [pmtFrom, setPmtFrom]       = useState(todayStr());
  const [pmtTo, setPmtTo]           = useState(todayStr());
  const [pmtSearch, setPmtSearch]   = useState('');

  const load = () => {
    setLoading(true);
    Promise.all([
      axios.get(`${API}/account-payables`),
      axios.get(`${API}/account-payables/stats`),
    ]).then(([r, s]) => { setRows(r.data); setStats(s.data); })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  const loadPayments = (f = pmtFrom, t = pmtTo) => {
    setPmtLoading(true);
    axios.get(`${API}/account-payables/payments?from=${f}&to=${t}`)
      .then(r => setPayments(r.data)).catch(() => {})
      .finally(() => setPmtLoading(false));
  };

  useEffect(() => { load(); }, []);

  const filtered = rows.filter(r => {
    const matchSearch = (r.supplier_name || '').toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === 'all' || r.status.toLowerCase() === filter;
    return matchSearch && matchFilter;
  });

  const handlePrint = () => {
    const tRows = filtered.map((r, i) => `
      <tr style="${i%2===1?'background:#fafafa':''}">
        <td style="padding:8px 10px;font-weight:700">${r.supplier_name}</td>
        <td style="padding:8px 10px;text-align:center">${r.grn_count}</td>
        <td style="padding:8px 10px;text-align:right">$${fmt(r.total_purchases)}</td>
        <td style="padding:8px 10px;text-align:right;color:#15803d;font-weight:600">$${fmt(r.total_paid)}</td>
        <td style="padding:8px 10px;text-align:right;font-weight:700;color:${parseFloat(r.balance)>0?'#dc2626':'#15803d'}">$${fmt(r.balance)}</td>
        <td style="padding:8px 10px;font-weight:700;color:${STATUS_STYLE[r.status]?.color||'#64748b'}">${r.status}</td>
      </tr>`).join('');
    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('Account Payables', 'Supplier Ledger', new Date().toLocaleDateString())}
      <div class="stats" style="grid-template-columns:repeat(4,1fr)">
        <div class="stat"><div class="stat-lbl">Total Purchases</div><div class="stat-val">$${fmt(stats.total_purchases)}</div></div>
        <div class="stat"><div class="stat-lbl">Total Paid</div><div class="stat-val" style="color:#15803d">$${fmt(stats.total_paid)}</div></div>
        <div class="stat"><div class="stat-lbl">Outstanding</div><div class="stat-val" style="color:#dc2626">$${fmt(stats.outstanding)}</div></div>
        <div class="stat"><div class="stat-lbl">Suppliers</div><div class="stat-val">${stats.suppliers}</div></div>
      </div>
      <table><thead><tr><th>Supplier</th><th style="text-align:center">GRNs</th><th style="text-align:right">Purchases</th><th style="text-align:right">Paid</th><th style="text-align:right">Balance</th><th>Status</th></tr></thead>
      <tbody>${tRows}</tbody>
      <tfoot><tr class="tot"><td>TOTAL — ${filtered.length} supplier${filtered.length!==1?'s':''}</td><td></td><td style="text-align:right">$${fmt(stats.total_purchases)}</td><td style="text-align:right;color:#15803d">$${fmt(stats.total_paid)}</td><td style="text-align:right;color:#dc2626">$${fmt(stats.outstanding)}</td><td></td></tr></tfoot>
      </table>${footer()}</body></html>`);
  };

  const handlePrintPayments = () => {
    const filtered = payments.filter(p => (p.supplier_name || '').toLowerCase().includes(pmtSearch.toLowerCase()));
    const total    = filtered.reduce((s, p) => s + parseFloat(p.amount || 0), 0);
    const tRows = filtered.map((p, i) => `
      <tr style="${i%2===1?'background:#fafafa':''}">
        <td style="padding:8px 10px;font-size:11px;color:#9ca3af">${p.payment_number}</td>
        <td style="padding:8px 10px;font-weight:600">${p.supplier_name}</td>
        <td style="padding:8px 10px">${fmtDate(p.payment_date)}</td>
        <td style="padding:8px 10px;color:#64748b">${p.description || '—'}</td>
        <td style="padding:8px 10px;text-align:right;font-weight:700;color:#15803d">$${fmt(p.amount)}</td>
      </tr>`).join('');
    openPrint(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${a4}</style></head><body>
      ${header('AP Payments', 'Account Payables', `${pmtFrom} — ${pmtTo}`)}
      <div class="stats" style="grid-template-columns:repeat(2,1fr)">
        <div class="stat"><div class="stat-lbl">Total Payments</div><div class="stat-val">${filtered.length}</div></div>
        <div class="stat"><div class="stat-lbl">Total Amount</div><div class="stat-val" style="color:#15803d">$${fmt(total)}</div></div>
      </div>
      <table><thead><tr><th>Ref #</th><th>Supplier</th><th>Date</th><th>Description</th><th style="text-align:right">Amount</th></tr></thead>
      <tbody>${tRows}</tbody>
      <tfoot><tr class="tot"><td colspan="4">Total · ${filtered.length} payment${filtered.length!==1?'s':''}</td><td style="text-align:right;color:#15803d">$${fmt(total)}</td></tr></tfoot>
      </table>${footer()}</body></html>`);
  };

  const ss = (s) => STATUS_STYLE[s] || { bg: '#f1f5f9', color: '#64748b' };
  const tabStyle = (active) => ({
    padding: '9px 22px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 14,
    fontWeight: 700, color: active ? '#0d1b4b' : '#64748b',
    borderBottom: active ? '3px solid #c9a227' : '3px solid transparent', marginBottom: -2,
  });

  const filteredPayments = payments.filter(p =>
    (p.supplier_name || '').toLowerCase().includes(pmtSearch.toLowerCase()) ||
    (p.payment_number || '').toLowerCase().includes(pmtSearch.toLowerCase())
  );
  const pmtTotal = filteredPayments.reduce((s, p) => s + parseFloat(p.amount || 0), 0);

  return (
    <div style={{ padding: 32 }}>
      {/* Sticky header */}
      <div style={{ position: 'sticky', top: 0, zIndex: 10, background: '#f1f5f9', paddingBottom: 16, marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0d1b4b' }}>{t('Account Payables')}</h2>
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={tab === 'suppliers' ? handlePrint : handlePrintPayments}
              style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
              <MdPrint /> {t('Print')}
            </button>
            <button onClick={tab === 'suppliers' ? load : () => loadPayments()}
              style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 14, cursor: 'pointer', color: '#374151' }}>
              <MdRefresh /> {t('Refresh')}
            </button>
          </div>
        </div>

        {/* Summary cards */}
        <div style={{ display: 'flex', gap: 14, marginBottom: 16, flexWrap: 'wrap' }}>
          {[
            { label: 'Total Purchases', value: `$${fmt(stats.total_purchases)}`, color: '#0d1b4b', border: '#0d1b4b' },
            { label: 'Total Paid',      value: `$${fmt(stats.total_paid)}`,      color: '#15803d', border: '#10b981' },
            { label: 'Outstanding',     value: `$${fmt(stats.outstanding)}`,     color: '#dc2626', border: '#ef4444' },
            { label: 'Suppliers',       value: stats.suppliers,                  color: '#2563eb', border: '#3b82f6' },
          ].map(c => (
            <div key={c.label} style={{ background: '#fff', borderRadius: 12, padding: '14px 20px', flex: 1, minWidth: 130, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: `4px solid ${c.border}` }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: c.color }}>{c.value}</div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>{c.label}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '2px solid #e2e8f0', marginBottom: 16 }}>
          <button style={tabStyle(tab === 'suppliers')} onClick={() => setTab('suppliers')}>{t('Suppliers')}</button>
          <button style={tabStyle(tab === 'payments')} onClick={() => { setTab('payments'); if (payments.length === 0) loadPayments(); }}>{t('Payments')}</button>
        </div>

        {/* Suppliers filters */}
        {tab === 'suppliers' && (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
              <MdSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 18 }} />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder={t('Search supplier...')} style={{ width: '100%', padding: '9px 12px 9px 36px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box', background: '#fff' }} />
            </div>
            <div style={{ display: 'flex', borderRadius: 8, overflow: 'hidden', border: '1px solid #e2e8f0' }}>
              {[['all',t('All')],['unpaid',t('Unpaid')],['partial',t('Partial')],['paid',t('Paid')]].map(([val, label]) => (
                <button key={val} onClick={() => setFilter(val)}
                  style={{ padding: '9px 16px', background: filter === val ? '#0d1b4b' : '#fff', color: filter === val ? '#fff' : '#374151', border: 'none', fontSize: 13, fontWeight: filter === val ? 700 : 400, cursor: 'pointer' }}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Payments filters */}
        {tab === 'payments' && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>Date:</span>
            <input type="date" value={pmtFrom} onChange={e => { setPmtFrom(e.target.value); loadPayments(e.target.value, pmtTo); }}
              style={{ padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', background: '#fff' }} />
            <span style={{ color: '#94a3b8' }}>to</span>
            <input type="date" value={pmtTo} onChange={e => { setPmtTo(e.target.value); loadPayments(pmtFrom, e.target.value); }}
              style={{ padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', background: '#fff' }} />
            <button onClick={() => { const tod = todayStr(); setPmtFrom(tod); setPmtTo(tod); loadPayments(tod, tod); }}
              style={{ padding: '8px 14px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', color: '#374151' }}>{t('Today')}</button>
            <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
              <MdSearch style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 16 }} />
              <input value={pmtSearch} onChange={e => setPmtSearch(e.target.value)} placeholder="Search supplier or ref..."
                style={{ width: '100%', padding: '8px 12px 8px 32px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, outline: 'none', boxSizing: 'border-box', background: '#fff' }} />
            </div>
          </div>
        )}
      </div>

      {/* ── Payments Tab ── */}
      {tab === 'payments' && (
        <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
          <div style={{ padding: '14px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#0d1b4b' }}>{t('AP Payments')}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{filteredPayments.length} payments · Total: <strong style={{ color: '#15803d' }}>${fmt(pmtTotal)}</strong></div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#0d1b4b' }}>
                {['Ref #', 'Supplier', 'Date', 'Description', 'Amount'].map((h, i) => (
                  <th key={h} style={{ padding: '11px 16px', textAlign: i === 4 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pmtLoading && <tr><td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('Loading...')}</td></tr>}
              {!pmtLoading && filteredPayments.length === 0 && <tr><td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No payments for selected period')}</td></tr>}
              {filteredPayments.map((p, i) => (
                <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                  <td style={{ padding: '11px 16px', fontSize: 12, color: '#94a3b8', fontFamily: 'monospace' }}>{p.payment_number}</td>
                  <td style={{ padding: '11px 16px', fontWeight: 600, color: '#0d1b4b' }}>{p.supplier_name}</td>
                  <td style={{ padding: '11px 16px', color: '#374151' }}>{fmtDate(p.payment_date)}</td>
                  <td style={{ padding: '11px 16px', color: '#64748b', fontSize: 13 }}>{p.description || '—'}</td>
                  <td style={{ padding: '11px 16px', textAlign: 'right', fontWeight: 800, color: '#15803d', fontSize: 14 }}>${fmt(p.amount)}</td>
                </tr>
              ))}
            </tbody>
            {filteredPayments.length > 0 && (
              <tfoot>
                <tr style={{ background: '#f0fdf4', borderTop: '2px solid #bbf7d0' }}>
                  <td colSpan={4} style={{ padding: '12px 16px', fontWeight: 700, color: '#374151', fontSize: 13 }}>Total · {filteredPayments.length} payment{filteredPayments.length !== 1 ? 's' : ''}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 800, color: '#15803d', fontSize: 15 }}>${fmt(pmtTotal)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      {/* ── Suppliers Tab ── */}
      {tab === 'suppliers' && (
      <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#0d1b4b' }}>
              {['Supplier', 'Phone', 'GRNs', 'Total Purchases', 'Total Paid', 'Balance', 'Last GRN', 'Status', ''].map((h, i) => (
                <th key={h} style={{ padding: '11px 16px', textAlign: i >= 3 && i <= 5 ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#94a3b8', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={9} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('Loading...')}</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={9} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>{t('No suppliers found')}</td></tr>}
            {filtered.map((row, i) => {
              const st = ss(row.status);
              return (
                <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                  <td style={{ padding: '12px 16px' }}>
                    <button onClick={() => setBreakdown(row)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700, color: '#2563eb', fontSize: 14, padding: 0, display: 'flex', alignItems: 'center', gap: 4 }}>
                      {row.supplier_name} →
                    </button>
                  </td>
                  <td style={{ padding: '12px 16px', color: '#64748b', fontSize: 13 }}>{row.phone || '—'}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'center', color: '#374151' }}>{row.grn_count}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 600 }}>${fmt(row.total_purchases)}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'right', color: '#15803d', fontWeight: 600 }}>${fmt(row.total_paid)}</td>
                  <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 800, color: parseFloat(row.balance) > 0 ? '#dc2626' : '#15803d' }}>${fmt(row.balance)}</td>
                  <td style={{ padding: '12px 16px', color: '#64748b', fontSize: 13 }}>{fmtDate(row.last_grn_date)}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ background: st.bg, color: st.color, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700 }}>{row.status}</span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {row.status !== 'Paid' && row.status !== 'No Purchases' && (
                      <button onClick={() => setPayModal(row)}
                        style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#15803d', color: '#fff', border: 'none', borderRadius: 7, padding: '7px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                        <MdPayment size={14} /> Pay
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      )}

      {payModal && <PayModal supplier={payModal} onPaid={() => { setPayModal(null); load(); }} onClose={() => setPayModal(null)} />}
      {breakdown && <BreakdownModal supplier={breakdown} onClose={() => setBreakdown(null)} onRefresh={load} />}
    </div>
  );
}
