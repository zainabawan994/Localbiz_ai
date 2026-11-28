import { BrowserRouter, Routes, Route } from 'react-router-dom';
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
import PublicBusiness from './pages/PublicBusiness';
import PublicReviewForm from './pages/PublicReviewForm';
import DashboardLayout from './layouts/DashboardLayout';
import ProtectedRoute from './components/ProtectedRoute';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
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
          <Route path="notifications" element={<NotificationsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
