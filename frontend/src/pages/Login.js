import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

const API = process.env.REACT_APP_API_URL || '/api';

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  border:       '#E2E8F0',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
};

export default function Login() {
  const { login, isAuthenticated, defaultLanding } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [logoOk, setLogoOk] = useState(true);

  useEffect(() => {
    if (isAuthenticated) navigate(defaultLanding());
  }, [isAuthenticated, navigate, defaultLanding]);

  useEffect(() => {
    axios
      .get(`${API}/auth/login-users`)
      .then((r) => {
        setUsers(r.data || []);
        if (r.data?.length === 1) setUsername(r.data[0].email);
      })
      .catch(() => {});
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(150deg, #0F172A 0%, #1E293B 60%, #0F172A 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      {/* Soft decorative circles */}
      <div
        style={{
          position: 'fixed',
          top: -100,
          right: -100,
          width: 340,
          height: 340,
          borderRadius: '50%',
          background: 'rgba(15,118,110,0.08)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'fixed',
          bottom: -80,
          left: -80,
          width: 280,
          height: 280,
          borderRadius: '50%',
          background: 'rgba(15,118,110,0.06)',
          pointerEvents: 'none',
        }}
      />

      <div
        style={{
          background: '#fff',
          borderRadius: 20,
          padding: '48px 40px',
          width: '100%',
          maxWidth: 400,
          boxShadow: '0 24px 64px rgba(0,0,0,0.25)',
          position: 'relative',
        }}
      >
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          {logoOk ? (
            <img
              src="/logo.png"
              alt="SIDAN Hub"
              style={{
                width: 180,
                objectFit: 'contain',
                display: 'block',
                margin: '0 auto',
              }}
              onError={() => setLogoOk(false)}
            />
          ) : (
            <>
              <div
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 18,
                  background: THEME.primary,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 34,
                  margin: '0 auto 14px',
                  color: '#fff',
                }}
              >
                🏨
              </div>
              <h1
                style={{
                  margin: 0,
                  fontSize: 24,
                  fontWeight: 800,
                  color: THEME.textMain,
                  letterSpacing: '-0.02em',
                }}
              >
                SIDAN Hub
              </h1>
              <p style={{ margin: '4px 0 0', color: THEME.textMuted, fontSize: 14 }}>
                Lodge, Bar & Restaurant
              </p>
            </>
          )}
        </div>

        {/* Error */}
        {error && (
          <div
            style={{
              background: THEME.dangerLight,
              border: `1px solid ${THEME.dangerBdr}`,
              color: THEME.danger,
              padding: '12px 14px',
              borderRadius: 10,
              marginBottom: 20,
              fontSize: 13,
              fontWeight: 500,
            }}
          >
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={submit}>
          <div style={{ marginBottom: 16 }}>
            <label
              style={{
                display: 'block',
                fontSize: 13,
                fontWeight: 600,
                color: '#374151',
                marginBottom: 6,
              }}
            >
              Username
            </label>
            <select
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 14px',
                border: `1.5px solid ${THEME.border}`,
                borderRadius: 10,
                fontSize: 14,
                outline: 'none',
                boxSizing: 'border-box',
                background: '#fff',
                cursor: 'pointer',
              }}
              onFocus={(e) => {
                e.target.style.borderColor = THEME.primary;
                e.target.style.boxShadow = '0 0 0 3px rgba(15,118,110,0.12)';
              }}
              onBlur={(e) => {
                e.target.style.borderColor = THEME.border;
                e.target.style.boxShadow = 'none';
              }}
            >
              <option value="">— Select user —</option>
              {users.map((u) => (
                <option key={u.email} value={u.email}>
                  {u.name || u.email}
                  {u.role ? ` (${u.role})` : ''}
                </option>
              ))}
            </select>
            {users.length === 0 && (
              <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 6 }}>
                No users found — check that the backend is reachable.
              </div>
            )}
          </div>

          <div style={{ marginBottom: 28 }}>
            <label
              style={{
                display: 'block',
                fontSize: 13,
                fontWeight: 600,
                color: '#374151',
                marginBottom: 6,
              }}
            >
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              style={{
                width: '100%',
                padding: '12px 14px',
                border: `1.5px solid ${THEME.border}`,
                borderRadius: 10,
                fontSize: 14,
                outline: 'none',
                boxSizing: 'border-box',
              }}
              onFocus={(e) => {
                e.target.style.borderColor = THEME.primary;
                e.target.style.boxShadow = '0 0 0 3px rgba(15,118,110,0.12)';
              }}
              onBlur={(e) => {
                e.target.style.borderColor = THEME.border;
                e.target.style.boxShadow = 'none';
              }}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%',
              padding: '14px',
              background: loading ? '#94A3B8' : THEME.primary,
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              fontSize: 15,
              fontWeight: 700,
              cursor: loading ? 'not-allowed' : 'pointer',
              boxShadow: loading ? 'none' : '0 4px 14px rgba(15,118,110,0.3)',
              transition: 'all 0.15s',
            }}
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        {/* Footer */}
        <div
          style={{
            textAlign: 'center',
            marginTop: 28,
            fontSize: 11,
            color: THEME.textMuted,
          }}
        >
          Powered by Sidanit Solutions
        </div>
      </div>
    </div>
  );
}