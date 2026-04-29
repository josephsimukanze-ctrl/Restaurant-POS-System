import React, { useState, useEffect } from 'react';
import { addListener } from '../utils/toast';

const COLORS = {
  success: { bg: '#f0fdf4', border: '#86efac', icon: '✓', color: '#15803d' },
  error:   { bg: '#fef2f2', border: '#fca5a5', icon: '✕', color: '#dc2626' },
  warning: { bg: '#fff7ed', border: '#fed7aa', icon: '⚠', color: '#c2410c' },
  info:    { bg: '#eff6ff', border: '#93c5fd', icon: 'ℹ', color: '#1d4ed8' },
};

export default function ToastContainer() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    return addListener(toast => {
      setToasts(prev => [...prev, toast]);
      setTimeout(() => setToasts(prev => prev.filter(t => t.id !== toast.id)), 3500);
    });
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 9999, display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 380 }}>
      {toasts.map(t => {
        const s = COLORS[t.type] || COLORS.info;
        return (
          <div key={t.id} style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: 10, padding: '12px 16px', display: 'flex', alignItems: 'flex-start', gap: 10, boxShadow: '0 4px 16px rgba(0,0,0,0.12)', animation: 'slideIn 0.2s ease' }}>
            <span style={{ fontSize: 16, color: s.color, fontWeight: 700, flexShrink: 0, marginTop: 1 }}>{s.icon}</span>
            <span style={{ fontSize: 14, color: '#1e293b', lineHeight: 1.4, flex: 1 }}>{t.message}</span>
            <button onClick={() => setToasts(prev => prev.filter(x => x.id !== t.id))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 16, flexShrink: 0, padding: 0, lineHeight: 1 }}>×</button>
          </div>
        );
      })}
      <style>{`@keyframes slideIn { from { opacity: 0; transform: translateX(40px); } to { opacity: 1; transform: translateX(0); } }`}</style>
    </div>
  );
}
