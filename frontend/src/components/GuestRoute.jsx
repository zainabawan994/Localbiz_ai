import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { SessionLoader } from './ProtectedRoute';

/**
 * For pages that only make sense when logged out (login, register).
 * A signed-in user is sent to the dashboard instead.
 */
export default function GuestRoute({ children }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'checking') return <SessionLoader />;

  if (status === 'authed') {
    const fromLoc = location.state?.from;
    const from = fromLoc?.pathname ? `${fromLoc.pathname}${fromLoc.search || ''}` : '/dashboard';
    return <Navigate to={from} replace />;
  }

  return children;
}
