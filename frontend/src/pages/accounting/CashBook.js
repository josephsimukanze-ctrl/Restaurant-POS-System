import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdRefresh, MdArrowUpward, MdArrowDownward } from 'react-icons/md';

const API = process.env.REACT_APP_API_URL || '/api';

export default function CashBook() {
  const [data, setData]   = useState(null);
  const [date, setDate]   = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    axios.get(`${API}/cash-book?date=${date}`)
      .then(r => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [date]);

  const prevDay = () => {
    const d = new Date(date);
    d.setDate(d.getDate() - 1);
    setDate(d.toISOString().slice(0, 10));
  };
  const nextDay = () => {
    const d = new Date(date);
    d.setDate(d.getDate() + 1);
    setDate(d.toISOString().slice(0, 10));
  };

  const isToday = date === new Date().toISOString().slice(0, 10);

  return (
    <div style={{ padding: 32 }}>
      {/* Header + date nav */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#0d1b4b' }}>Cash Book</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={prevDay} style={{ padding: '8px 14px', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, cursor: 'pointer', fontSize: 14 }}>←</button>
          <input type="date" value={date} onChange={e => setDate(e.target.value)}
            style={{ padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none' }} />
          <button onClick={nextDay} disabled={isToday} style={{ padding: '8px 14px', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, cursor: isToday ? 'not-allowed' : 'pointer', fontSize: 14, opacity: isToday ? 0.4 : 1 }}>→</button>
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '8px 14px', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, cursor: 'pointer', fontSize: 14, color: '#374151' }}>
            <MdRefresh /> Refresh
          </button>
        </div>
      </div>

      {loading && <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>Loading...</div>}

      {!loading && data && (
        <>
          {/* Summary cards */}
          <div style={{ display: 'flex', gap: 16, marginBottom: 28, flexWrap: 'wrap' }}>
            <div style={{ background: '#fff', borderRadius: 12, padding: '18px 24px', flex: 1, minWidth: 160, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: '4px solid #10b981' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <MdArrowUpward style={{ color: '#10b981', fontSize: 20 }} />
                <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Total In</span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: '#10b981' }}>${parseFloat(data.total_in || 0).toFixed(2)}</div>
            </div>
            <div style={{ background: '#fff', borderRadius: 12, padding: '18px 24px', flex: 1, minWidth: 160, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: '4px solid #ef4444' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <MdArrowDownward style={{ color: '#ef4444', fontSize: 20 }} />
                <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Total Out</span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: '#ef4444' }}>${parseFloat(data.total_out || 0).toFixed(2)}</div>
            </div>
            <div style={{ background: data.net >= 0 ? '#f0fdf4' : '#fef2f2', borderRadius: 12, padding: '18px 24px', flex: 1, minWidth: 160, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: `4px solid ${data.net >= 0 ? '#22c55e' : '#ef4444'}` }}>
              <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600, marginBottom: 6 }}>Net Cash</div>
              <div style={{ fontSize: 26, fontWeight: 800, color: data.net >= 0 ? '#15803d' : '#dc2626' }}>
                {data.net >= 0 ? '+' : ''}${parseFloat(data.net || 0).toFixed(2)}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            {/* Receipts */}
            <div style={{ flex: 1, minWidth: 280 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <MdArrowUpward style={{ color: '#10b981', fontSize: 18 }} />
                <h3 style={{ margin: 0, fontSize: 15, color: '#1e293b' }}>Cash In ({data.receipts?.length || 0})</h3>
              </div>
              <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                {(data.receipts || []).length === 0 && <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>No receipts</div>}
                {(data.receipts || []).map((r, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '11px 16px', borderBottom: '1px solid #f1f5f9' }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{r.description}</div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>{r.ref} · {r.type}</div>
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 700, color: '#10b981' }}>${parseFloat(r.amount).toFixed(2)}</span>
                  </div>
                ))}
                {(data.receipts || []).length > 0 && (
                  <div style={{ padding: '11px 16px', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                    <span style={{ fontSize: 13, color: '#374151' }}>Total In</span>
                    <span style={{ fontSize: 14, color: '#10b981' }}>${parseFloat(data.total_in || 0).toFixed(2)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Payments */}
            <div style={{ flex: 1, minWidth: 280 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <MdArrowDownward style={{ color: '#ef4444', fontSize: 18 }} />
                <h3 style={{ margin: 0, fontSize: 15, color: '#1e293b' }}>Cash Out ({data.payments?.length || 0})</h3>
              </div>
              <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                {(data.payments || []).length === 0 && <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>No payments</div>}
                {(data.payments || []).map((p, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '11px 16px', borderBottom: '1px solid #f1f5f9' }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{p.description}</div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>{p.ref} · {p.type}</div>
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 700, color: '#ef4444' }}>${parseFloat(p.amount).toFixed(2)}</span>
                  </div>
                ))}
                {(data.payments || []).length > 0 && (
                  <div style={{ padding: '11px 16px', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                    <span style={{ fontSize: 13, color: '#374151' }}>Total Out</span>
                    <span style={{ fontSize: 14, color: '#ef4444' }}>${parseFloat(data.total_out || 0).toFixed(2)}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
