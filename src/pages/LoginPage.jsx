import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { inputCls, labelCls, primaryBtnCls } from '../lib/ui';

function authErrorMessage(error) {
  const code = String(error?.code ?? '').toLowerCase();
  const message = String(error?.message ?? '').toLowerCase();

  if (code === 'user_already_exists' || /user already registered|already exists/.test(message)) {
    return 'An account with this email already exists. Log in instead.';
  }
  if (code === 'weak_password' || /weak password|password should be at least|password is too short/.test(message)) {
    return 'Choose a stronger password with at least 8 characters.';
  }
  if (error?.name === 'AuthRetryableFetchError' || /failed to fetch|network|fetch error|load failed/.test(message)) {
    return 'Network error. Check your connection and try again.';
  }
  if (code === 'invalid_credentials' || /invalid login credentials/.test(message)) {
    return 'Email or password is incorrect.';
  }
  return error?.message || 'We could not complete your request. Please try again.';
}

export default function LoginPage() {
  const { user, signIn, signUp } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const requestedReturn = new URLSearchParams(location.search).get('returnTo');
  const returnTo = requestedReturn?.startsWith('/') && !requestedReturn.startsWith('//') ? requestedReturn : location.state?.from?.pathname ?? '/';
  if (user) return <Navigate to={returnTo} replace />;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'login') {
        await signIn(form.email.trim(), form.password);
      } else {
        await signUp({
          email: form.email.trim(),
          password: form.password,
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
        });
        navigate(returnTo, { replace: true });
      }
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-sm py-8">
      <p className="mb-3 text-center text-xs uppercase tracking-[0.4em] text-lime-400">Account</p>
      <h1 className="mb-8 text-center font-display text-4xl font-bold">
        {mode === 'login' ? 'Welcome back' : 'Create your account'}
      </h1>
      <form onSubmit={submit} className="space-y-4 rounded-3xl border border-white/10 bg-teal-deep/30 p-6">
        {mode === 'signup' && (
          <>
            <div>
              <label htmlFor="l-name" className={labelCls}>Full name</label>
              <input id="l-name" required autoComplete="name" value={form.fullName} onChange={set('fullName')} className={inputCls} />
            </div>
            <div>
              <label htmlFor="l-phone" className={labelCls}>Phone</label>
              <input id="l-phone" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} className={inputCls} />
            </div>
          </>
        )}
        <div>
          <label htmlFor="l-email" className={labelCls}>Email</label>
          <input id="l-email" required type="email" autoComplete="email" value={form.email} onChange={set('email')} className={inputCls} />
        </div>
        <div>
          <label htmlFor="l-password" className={labelCls}>Password</label>
          <input
            id="l-password"
            required
            type="password"
            minLength={8}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={form.password}
            onChange={set('password')}
            className={inputCls}
          />
        </div>

        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

        <button type="submit" disabled={busy} className={primaryBtnCls}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} {mode === 'login' ? 'Login' : 'Sign up'}
        </button>
      </form>
      <button
        onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }}
        className="mt-5 w-full text-center text-sm text-soft/50 transition hover:text-lime-400"
      >
        {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Login'}
      </button>
    </div>
  );
}

