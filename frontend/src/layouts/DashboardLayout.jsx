import { useState, useEffect } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  MessageSquare,
  AlertTriangle,
  DollarSign,
  PiggyBank,
  Store,
  QrCode,
  Bell,
  LogOut,
  TrendingUp,
  Compass,
  Handshake,
  Share2,
  BarChart3,
  Settings,
  Menu,
  X,
} from 'lucide-react';
import api, { clearAccessToken } from '../api/client';

const nav = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Overview' },
  { to: '/dashboard/feedback', icon: MessageSquare, label: 'Customer Feedback' },
  { to: '/dashboard/complaints', icon: AlertTriangle, label: 'Complaints Management' },
  { to: '/dashboard/income', icon: DollarSign, label: 'Income' },
  { to: '/dashboard/expenses', icon: DollarSign, label: 'Expenses' },
  { to: '/dashboard/budget', icon: PiggyBank, label: 'Budget Planning' },
  { to: '/dashboard/financials', icon: TrendingUp, label: 'Financial Management' },
  { to: '/dashboard/discovery', icon: Compass, label: 'Business Discovery' },
  { to: '/dashboard/partnerships', icon: Handshake, label: 'My Partnerships' },
  { to: '/dashboard/referrals', icon: Share2, label: 'Referral Tracking' },
  { to: '/dashboard/analytics', icon: BarChart3, label: 'Business Analytics' },
  { to: '/dashboard/profile', icon: Store, label: 'My Business Profile' },
  { to: '/dashboard/qr', icon: QrCode, label: 'My QR Code' },
  { to: '/dashboard/notifications', icon: Bell, label: 'Notifications' },
  { to: '/dashboard/settings', icon: Settings, label: 'Settings' },
];

export default function DashboardLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    api
      .get('/notifications')
      .then((res) => {
        const unread = (res.data || []).filter((n) => !n.is_read).length;
        setUnreadCount(unread);
      })
      .catch(() => {});
  }, [location.pathname]);

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    clearAccessToken();
    navigate('/login');
  };

  const renderLinks = () => (
    <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
      {nav.map(({ to, icon: Icon, label }) => {
        const active = location.pathname === to;
        return (
          <Link
            key={to}
            to={to}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center justify-between gap-3 px-3 py-2 text-sm rounded-lg transition-colors ${
              active
                ? 'bg-indigo-50 text-indigo-700 font-medium'
                : 'text-gray-700 hover:bg-indigo-50 hover:text-indigo-600'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon size={18} className="shrink-0" />
              <span className="truncate">{label}</span>
            </span>
            {label === 'Notifications' && unreadCount > 0 && (
              <span className="text-xs font-semibold tabular-nums text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded">
                {unreadCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 bg-white border-r border-gray-200 flex-col shrink-0">
        <div className="p-6 border-b border-gray-200">
          <Link to="/dashboard" className="text-xl font-bold text-indigo-600">
            LocalBiz AI
          </Link>
        </div>
        {renderLinks()}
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

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-50 w-64 bg-white h-full flex flex-col border-r border-gray-200">
            <div className="p-4 border-b border-gray-200 flex items-center justify-between">
              <span className="text-lg font-bold text-indigo-600">LocalBiz AI</span>
              <button
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100"
                aria-label="Close navigation"
              >
                <X size={20} />
              </button>
            </div>
            {renderLinks()}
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
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Top Bar */}
        <header className="md:hidden bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between shrink-0">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg text-gray-700 hover:bg-gray-100"
            aria-label="Open navigation"
          >
            <Menu size={20} />
          </button>
          <span className="font-bold text-indigo-600">LocalBiz AI</span>
          <Link to="/dashboard/notifications" className="relative p-2 text-gray-600">
            <Bell size={20} />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 text-[10px] font-bold bg-indigo-600 text-white rounded-full px-1">
                {unreadCount}
              </span>
            )}
          </Link>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
