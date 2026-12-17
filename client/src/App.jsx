import { minPasswordLength } from '../../shared/diary.mjs';
import Dashboard from './Dashboard.jsx';
import { useCallback, useEffect, useState } from 'react';
import { request } from './api.js';
import sunrise from './sunrise.svg';

export default function App() {
  const [user, setUser] = useState(null);
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    request('/auth/me').then(setUser).catch(err => {
      if (err.status !== 401) setError(err.message);
    }).finally(() => setBusy(false));
  }, []);

  const endSession = useCallback(() => {
    setUser(null);
    setError('Your session expired. Please log in and retry any unsaved changes.');
  }, []);

  async function submit(event) {
    event.preventDefault();
    const { name, email, password, confirm } = Object.fromEntries(new FormData(event.currentTarget));
    if (register && password !== confirm) return setError('Passwords do not match.');
    setError('');
    setBusy(true);
    try {
      if (register) {
        await request('/auth/register', { name, email, password });
        setRegister(false);
      }
      setUser(await request('/auth/login', { email, password }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    try {
      await request('/auth/logout', {});
      setError('');
      setUser(null);
    } catch (err) {
      setError(err.message);
    }
  }

  const brand = (
    <div className="brand">
      <svg width="34" height="40" viewBox="0 0 34 40" aria-hidden="true">
        <path fill="currentColor" d="M17 1Q33 18 33 24a16 16 0 1 1-32 0Q1 18 17 1"/>
        <path stroke="white" strokeWidth="2.5" fill="none" strokeLinejoin="round" d="M3 25h8l4-8 4 14 4-6h8"/>
      </svg>
      Sweety
    </div>
  );
  if (user) return <Dashboard brand={brand} user={user} logout={logout} error={error} onExpired={endSession} />;

  return (
    <main>
      <aside>
        {brand}
        <h1>Your glucose diary,<br/><em>one day at a time.</em></h1>
        <img src={sunrise} alt="" />
      </aside>
      <section>
        <form key={String(register)} onSubmit={submit}>
          <h2>{register ? 'Create your account' : 'Welcome back'}</h2>
          <p>{register ? 'Start your personal glucose diary.' : 'Log in to your glucose diary.'}</p>
          {register && <label>Name<input name="name" autoComplete="name" maxLength={100} required /></label>}
          <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required /></label>
          <label>Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'}
            placeholder={register ? `At least ${minPasswordLength} characters` : 'Enter your password'} minLength={register ? minPasswordLength : undefined} required /></label>
          {register && <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" required /></label>}
          <button disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Log in'}</button>
          <footer>
            {register ? 'Already have an account?' : 'New to Sweety?'}{' '}
            <button type="button" className="link" disabled={busy} onClick={() => {
              setError('');
              setRegister(!register);
            }}>{register ? 'Log in' : 'Create an account'}</button>
          </footer>
        </form>
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  );
}
