import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getAccessToken } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function SessionLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 text-sm text-gray-500">
      Verifying session...
    </div>
  );
}

/**
 * Renders children only for a signed-in user whose session the server has confirmed.
 * Anyone else who opens a protected URL directly is sent to /login, and the
 * original URL is kept so they return to it after logging in.
 * Optional `roles` restricts access to specific user roles (e.g. ['admin']).
 */
export default function ProtectedRoute({ children, roles }) {
  const { status, user, verify } = useAuth();
  const location = useLocation();

  // A token may have been set outside the context (e.g. the admin console login).
  // Re-check with the server instead of trusting the stale 'unauth' state.
  useEffect(() => {
    if (status === 'unauth' && getAccessToken()) verify();
  }, [status, verify]);

  if (status === 'checking' || (status === 'unauth' && getAccessToken())) {
    return <SessionLoader />;
  }

  if (status !== 'authed') {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (roles?.length && !roles.includes(user?.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
}
