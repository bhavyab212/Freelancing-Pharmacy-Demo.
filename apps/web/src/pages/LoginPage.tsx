import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useAuth } from '../lib/auth';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('owner@sharma-demo.local');
  const [password, setPassword] = useState('ChangeMe@Local2026!');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <svg width="42" height="42" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <rect x="12" y="2" width="12" height="32" rx="3" fill="#07843D" />
            <rect x="2" y="12" width="32" height="12" rx="3" fill="#07843D" />
          </svg>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--ink)' }}>Sharma Medical Store</div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Pharmacy Management System (Local Demo)</div>
          </div>
        </div>

        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error && <div className="form-error">{error}</div>}
          <div className="field">
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              className="input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              className="input"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={submitting} style={{ height: 42, marginTop: 4 }}>
            {submitting ? 'Signing in...' : 'Sign In to Dashboard'}
          </button>
        </form>

        <div style={{ marginTop: 18, padding: 12, borderRadius: 10, background: 'var(--surface-subtle)', border: '1px solid var(--border-light)', fontSize: 12, color: 'var(--secondary)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
            <ShieldCheck size={14} color="var(--primary)" /> Local Demo Environment
          </div>
          Synthetic demo data only. Default owner account is pre-filled for local evaluation. Change credentials and verify legal/tax requirements before real use.
        </div>

        <div style={{ marginTop: 14, textAlign: 'center' }}>
          <Link to="/home" className="link-green">
            <ArrowLeft size={14} /> Back to Public Home
          </Link>
        </div>
      </div>
    </div>
  );
}
