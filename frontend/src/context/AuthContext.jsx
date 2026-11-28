import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { AUTH_UNAUTHORIZED_EVENT, clearAccessToken, setAccessToken } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // status: 'checking' | 'authed' | 'unauth'
  const [status, setStatus] = useState('checking');
  const [user, setUser] = useState(null);

  const verify = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data);
      setStatus('authed');
      return data;
    } catch {
      clearAccessToken();
      setUser(null);
      setStatus('unauth');
      return null;
    }
  }, []);

  const signIn = useCallback((token, nextUser) => {
    if (token) setAccessToken(token);
    setUser(nextUser || null);
    setStatus('authed');
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network errors; local session is cleared regardless
    }
    clearAccessToken();
    setUser(null);
    setStatus('unauth');
  }, []);

  // Verify the session with the server once when the app loads.
  useEffect(() => {
    verify();
  }, [verify]);

  // Any protected API call that returns 401 ends the session.
  useEffect(() => {
    const onUnauthorized = () => {
      clearAccessToken();
      setUser(null);
      setStatus('unauth');
    };
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const value = useMemo(
    () => ({ status, user, isAuthenticated: status === 'authed', verify, signIn, signOut }),
    [status, user, verify, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
