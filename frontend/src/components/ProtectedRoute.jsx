import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import api, { getAccessToken } from '../api/client';

export default function ProtectedRoute({ children }) {
  const hasToken = Boolean(getAccessToken());
  const [status, setStatus] = useState(hasToken ? 'authed' : 'checking');

  useEffect(() => {
    if (hasToken) return;
    let mounted = true;
    api
      .get('/auth/me')
      .then(() => {
        if (mounted) setStatus('authed');
      })
      .catch(() => {
        if (mounted) setStatus('unauth');
      });
    return () => {
      mounted = false;
    };
  }, [hasToken]);

  if (!hasToken && status === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 text-sm text-gray-500">
        Verifying session...
      </div>
    );
  }

  if (!hasToken && status === 'unauth') {
    return <Navigate to="/login" replace />;
  }

  return children;
}
