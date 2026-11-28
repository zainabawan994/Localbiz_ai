import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api, { setAccessToken } from '../api/client';

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const loginWithCredentials = async (loginEmail, loginPassword) => {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', {
        email: String(loginEmail).trim(),
        password: loginPassword,
      });
      if (!data?.access_token) {
        setError('Login response missing session token.');
        return;
      }
      setAccessToken(data.access_token);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await loginWithCredentials(email, password);
  };

  const handleDemoLogin = async (demoEmail, demoPassword) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    await loginWithCredentials(demoEmail, demoPassword);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 w-full max-w-md">
        <h2 className="text-2xl font-bold text-gray-800 mb-6 text-center">Login</h2>
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
              placeholder="••••••••"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-indigo-600 text-white rounded-lg py-2.5 font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50"
          >
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-gray-100 space-y-2">
          <p className="text-xs text-gray-500 text-center">
            Demo account: <span className="font-mono text-gray-700">sunrise@localbiz.demo</span> /{' '}
            <span className="font-mono text-gray-700">demo1234</span>
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleDemoLogin('sunrise@localbiz.demo', 'demo1234')}
            className="w-full border border-indigo-200 bg-indigo-50/60 text-indigo-700 rounded-lg py-2 text-sm font-medium hover:bg-indigo-100 transition-colors disabled:opacity-50"
          >
            Sign in as Demo Owner (Sunrise Roasters)
          </button>
        </div>

        <p className="mt-4 text-center text-sm text-gray-500">
          Don't have an account? <Link to="/register" className="text-indigo-600 hover:underline">Register</Link>
        </p>
        <p className="mt-2 text-center text-xs text-gray-400">
          Platform operator? <Link to="/admin" className="text-gray-600 hover:text-indigo-600 hover:underline">Admin Console</Link>
        </p>
      </div>
    </div>
  );
}
