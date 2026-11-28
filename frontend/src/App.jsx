import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import DashboardOverview from './pages/DashboardOverview';
import BusinessProfile from './pages/BusinessProfile';
import QRCodePage from './pages/QRCodePage';
import FeedbackPage from './pages/FeedbackPage';
import ComplaintsPage from './pages/ComplaintsPage';
import NotificationsPage from './pages/NotificationsPage';
import IncomePage from './pages/IncomePage';
import ExpensesPage from './pages/ExpensesPage';
import BudgetPage from './pages/BudgetPage';
import FinancialsPage from './pages/FinancialsPage';
import DiscoveryPage from './pages/DiscoveryPage';
import PartnershipsPage from './pages/PartnershipsPage';
import ReferralsPage from './pages/ReferralsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import SettingsPage from './pages/SettingsPage';
import PublicBusiness from './pages/PublicBusiness';
import PublicReviewForm from './pages/PublicReviewForm';
import AdminPage from './pages/AdminPage';
import DashboardLayout from './layouts/DashboardLayout';
import ProtectedRoute from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import { AuthProvider } from './context/AuthContext';

export default function App() {
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <BrowserRouter>
      <AuthProvider>
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
        <Route path="/register" element={<GuestRoute><Register /></GuestRoute>} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/discover" element={<DiscoveryPage />} />
        <Route path="/biz/:id" element={<PublicBusiness />} />
        <Route path="/biz/:id/review" element={<PublicReviewForm />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardOverview />} />
          <Route path="profile" element={<BusinessProfile />} />
          <Route path="qr" element={<QRCodePage />} />
          <Route path="feedback" element={<FeedbackPage />} />
          <Route path="complaints" element={<ComplaintsPage />} />
          <Route path="income" element={<IncomePage />} />
          <Route path="expenses" element={<ExpensesPage />} />
          <Route path="budget" element={<BudgetPage />} />
          <Route path="financials" element={<FinancialsPage />} />
          <Route path="discovery" element={<DiscoveryPage ownerMode />} />
          <Route path="partnerships" element={<PartnershipsPage />} />
          <Route path="referrals" element={<ReferralsPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          {/* Unknown /dashboard/* URLs stay inside the protected area */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
        {/* Any other unknown URL goes back to the landing page */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
