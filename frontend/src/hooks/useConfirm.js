import React, { useState } from 'react';

export default function useConfirm() {
  const [state, setState] = useState(null);

  const confirm = (message, { title = 'Confirm', confirmText = 'Yes', cancelText = 'Cancel', danger = false } = {}) =>
    new Promise(resolve => setState({ message, title, confirmText, cancelText, danger, resolve }));

  const handleResponse = (result) => { state?.resolve(result); setState(null); };

  const ConfirmDialog = state ? (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 9000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: '#fff', borderRadius: 14, padding: '28px 32px', maxWidth: 400, width: '100%', boxShadow: '0 24px 64px rgba(0,0,0,0.25)' }}>
        <h3 style={{ margin: '0 0 10px', fontSize: 17, color: '#1e293b' }}>{state.title}</h3>
        <p style={{ margin: '0 0 24px', fontSize: 14, color: '#475569', lineHeight: 1.6 }}>{state.message}</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button onClick={() => handleResponse(false)} style={{ padding: '9px 20px', background: '#f1f5f9', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer', color: '#374151', fontWeight: 500 }}>
            {state.cancelText}
          </button>
          <button onClick={() => handleResponse(true)} style={{ padding: '9px 20px', background: state.danger ? '#ef4444' : '#3b82f6', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer', color: '#fff', fontWeight: 700 }}>
            {state.confirmText}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return { confirm, ConfirmDialog };
}
