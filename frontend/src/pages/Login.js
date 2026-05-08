import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

const API = process.env.REACT_APP_API_URL || '/api';

export default function Login() {
  const { login, isAuthenticated, defaultLanding } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers]       = useState([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [logoOk, setLogoOk]     = useState(true);

  useEffect(() => {
    if (isAuthenticated) navigate(defaultLanding());
  }, [isAuthenticated, navigate, defaultLanding]);

  useEffect(() => {
    axios.get(`${API}/auth/login-users`).then(r => {
      setUsers(r.data || []);
      // If only one user, pre-select them (skip even the dropdown step)
      if (r.data?.length === 1) setUsername(r.data[0].email);
    }).catch(() => {});
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      // login() updates AuthContext.user; the useEffect above then navigates
      // to defaultLanding() with the fresh user (closure captured pre-await
      // would still see user=null, so we let the effect handle the redirect).
      await login(username, password);
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(150deg, #0d1b4b 0%, #1a2d6e 60%, #0a1235 100%)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }}>

      {/* Decorative circles */}
      <div style={{ position: 'fixed', top: -80, right: -80, width: 320, height: 320, borderRadius: '50%', background: 'rgba(201,162,39,0.06)', pointerEvents: 'none' }} />
      <div style={{ position: 'fixed', bottom: -60, left: -60, width: 260, height: 260, borderRadius: '50%', background: 'rgba(201,162,39,0.05)', pointerEvents: 'none' }} />

      <div style={{
        background: '#fff', borderRadius: 20, padding: '48px 40px',
        width: '100%', maxWidth: 400,
        boxShadow: '0 32px 80px rgba(0,0,0,0.5)',
        position: 'relative',
      }}>

        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          {logoOk ? (
            <img
              src="/logo.png" alt="SIDAN Hub"
              style={{ width: 200, objectFit: 'contain', display: 'block', margin: '0 auto' }}
              onError={() => setLogoOk(false)}
            />
          ) : (
            <>
              <div style={{ width: 72, height: 72, borderRadius: 20, background: 'linear-gradient(135deg,#c9a227,#a07d1c)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 36, margin: '0 auto 14px', boxShadow: '0 6px 20px rgba(201,162,39,0.35)' }}>🏨</div>
              <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#0d1b4b' }}>SIDAN Hub</h1>
              <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 14 }}>Lodge, Bar & Restaurant</p>
            </>
          )}
        </div>

        {/* Error */}
        {error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '10px 14px', borderRadius: 10, marginBottom: 20, fontSize: 13, fontWeight: 500 }}>
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={submit}>
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>Username</label>
            <select
              required autoFocus
              value={username}
              onChange={e => setUsername(e.target.value)}
              style={{ width: '100%', padding: '11px 14px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box', background: '#fff', cursor: 'pointer', transition: 'border-color 0.15s, box-shadow 0.15s' }}
              onFocus={e => { e.target.style.borderColor = '#c9a227'; e.target.style.boxShadow = '0 0 0 3px rgba(201,162,39,0.12)'; }}
              onBlur={e => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
            >
              <option value="">— Select user —</option>
              {users.map(u => (
                <option key={u.email} value={u.email}>
                  {u.name || u.email}{u.role ? ` (${u.role})` : ''}
                </option>
              ))}
            </select>
            {users.length === 0 && (
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6 }}>
                No users found — check that the backend is reachable.
              </div>
            )}
          </div>
          <div style={{ marginBottom: 28 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>Password</label>
            <input
              type="password" required
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Enter your password"
              style={{ width: '100%', padding: '11px 14px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.15s, box-shadow 0.15s' }}
              onFocus={e => { e.target.style.borderColor = '#c9a227'; e.target.style.boxShadow = '0 0 0 3px rgba(201,162,39,0.12)'; }}
              onBlur={e => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
            />
          </div>
          <button
            type="submit" disabled={loading}
            style={{
              width: '100%', padding: '13px',
              background: loading ? '#94a3b8' : 'linear-gradient(135deg,#c9a227,#a07d1c)',
              color: loading ? '#fff' : '#0d1b4b',
              border: 'none', borderRadius: 10, fontSize: 15, fontWeight: 700,
              cursor: loading ? 'not-allowed' : 'pointer',
              boxShadow: loading ? 'none' : '0 4px 14px rgba(201,162,39,0.4)',
              transition: 'opacity 0.15s',
            }}
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        {/* Footer */}
        <div style={{ textAlign: 'center', marginTop: 28, fontSize: 11, color: '#94a3b8' }}>
          Powered by Sidanit Solutions
        </div>
      </div>
    </div>
  );
}
