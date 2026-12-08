import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './Auth.css';

export default function Auth({ mode = 'login' }) {
  const isSignup = mode === 'signup';
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      const { data, error: authError } = isSignup
        ? await signUp(email, password)
        : await signIn(email, password);

      if (authError) throw authError;

      if (isSignup && !data.session) {
        setMessage('Account created. Check your email to confirm your account before logging in.');
        return;
      }

      navigate('/');
    } catch (authError) {
      setError(authError.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <Link to="/" className="auth-brand">
          <span className="auth-mark">D</span>
          <span>DataMind AI</span>
        </Link>

        <div className="auth-heading">
          <span className="auth-eyebrow">EDUCATION ANALYTICS</span>
          <h1>{isSignup ? 'Create your account.' : 'Welcome back.'}</h1>
          <p>
            {isSignup
              ? 'Create an account to start exploring your education data.'
              : 'Sign in to continue to your analytics workspace.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            required
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            placeholder="Enter your password"
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            minLength={6}
            required
          />

          {error && <div className="auth-error">{error}</div>}
          {message && <div className="auth-message">{message}</div>}

          <button type="submit" disabled={loading}>
            {loading
              ? 'Please wait...'
              : isSignup ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="auth-switch">
          {isSignup ? 'Already have an account?' : "Don't have an account?"}{' '}
          <Link to={isSignup ? '/login' : '/signup'}>
            {isSignup ? 'Sign in' : 'Create account'}
          </Link>
        </p>
      </section>

      <aside className="auth-side">
        <div>
          <span className="auth-side-label">DATA, WITH DIRECTION.</span>
          <h2>Make better decisions with your education data.</h2>
          <p>
            Explore student performance, discover patterns and turn
            institutional data into actionable insights.
          </p>
        </div>
        <span className="auth-side-footer">
          DATAMIND AI · EDUCATION ANALYTICS
        </span>
      </aside>
    </main>
  );
}
