import { Outlet, Link } from 'react-router-dom';
import {
  LayoutDashboard, MessageSquare, AlertTriangle, DollarSign,
  PiggyBank, Store, QrCode, Bell, LogOut, TrendingUp, Compass, Handshake, Share2,
} from 'lucide-react';

const nav = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Overview' },
  { to: '/dashboard/feedback', icon: MessageSquare, label: 'Feedback' },
  { to: '/dashboard/complaints', icon: AlertTriangle, label: 'Complaints' },
  { to: '/dashboard/income', icon: DollarSign, label: 'Income' },
  { to: '/dashboard/expenses', icon: DollarSign, label: 'Expenses' },
  { to: '/dashboard/budget', icon: PiggyBank, label: 'Budget' },
  { to: '/dashboard/financials', icon: TrendingUp, label: 'P&L & Insights' },
  { to: '/dashboard/discovery', icon: Compass, label: 'Business Discovery' },
  { to: '/dashboard/partnerships', icon: Handshake, label: 'My Partnerships' },
  { to: '/dashboard/referrals', icon: Share2, label: 'Referral Tracking' },
  { to: '/dashboard/profile', icon: Store, label: 'Profile' },
  { to: '/dashboard/qr', icon: QrCode, label: 'QR Code' },
  { to: '/dashboard/notifications', icon: Bell, label: 'Notifications' },
];

export default function DashboardLayout() {
  const handleLogout = () => {
    localStorage.removeItem('access_token');
    window.location.href = '/login';
  };

  return (
    <div className="flex h-screen bg-gray-50">
      <aside className="w-64 bg-white border-r border-gray-200 flex flex-col">
        <div className="p-6 border-b border-gray-200">
          <h1 className="text-xl font-bold text-indigo-600">LocalBiz AI</h1>
        </div>
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {nav.map(({ to, icon: Icon, label }) => (
            <Link
              key={to}
              to={to}
              className="flex items-center gap-3 px-3 py-2 text-sm text-gray-700 rounded-lg hover:bg-indigo-50 hover:text-indigo-600 transition-colors"
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="p-4 border-t border-gray-200">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-3 py-2 text-sm text-gray-700 rounded-lg hover:bg-red-50 hover:text-red-600 w-full transition-colors"
          >
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto p-8">
        <Outlet />
      </main>
    </div>
  );
}
