import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ThemeToggle } from '../components/layout/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { API_OFFLINE_MESSAGE, checkApiHealth } from '../lib/api';

const isDev = import.meta.env.DEV;

export function LoginPage() {
  const { login, user, loading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState(isDev ? 'fahad.mp@applus.com' : '');
  const [password, setPassword] = useState(isDev ? 'ApplusHub2026!' : '');
  const [error, setError] = useState('');
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);

  useEffect(() => {
    checkApiHealth().then(setApiOnline);
  }, []);

  useEffect(() => {
    if (!loading && user) {
      navigate('/', { replace: true });
    }
  }, [loading, user, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  return (
    <main className="relative grid min-h-screen place-items-center bg-cream px-4 text-slate-800">
      <div className="absolute right-4 top-4 w-40">
        <ThemeToggle />
      </div>
      <form onSubmit={submit} className="w-full max-w-md rounded-xl border border-amber-200 bg-white p-8 space-y-4">
        <p className="text-xs uppercase tracking-[0.3em] text-amber-500">Applus Velosi · Inspection Hub</p>
        <h1 className="font-display text-3xl text-slate-700">
          Sign in
        </h1>
        <p className="text-sm text-slate-500">
          Resource planning for inspection teams. Use your staff account.
        </p>

        {apiOnline === false && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-medium">API server is not running</p>
            <p className="mt-1 text-xs">{API_OFFLINE_MESSAGE}</p>
          </div>
        )}
        {error && <p className="text-sm text-red-700">{error}</p>}

        <label className="block text-[10px] uppercase tracking-wide text-slate-500">
          Email
          <input
            className="input mt-1 normal-case"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="block text-[10px] uppercase tracking-wide text-slate-500">
          Password
          <input
            type="password"
            className="input mt-1 normal-case"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        <button type="submit" className="btn-primary w-full mt-2">
          Sign in
        </button>
        <p className="text-[10px] text-slate-400">
          Data stays on your infrastructure · Docker · SQLite
        </p>
      </form>
    </main>
  );
}
