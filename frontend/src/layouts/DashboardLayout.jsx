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
  ChevronDown,
  Wallet,
  Users,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

// Top-level items are either a single link or a group with related sub-pages.
const nav = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Overview' },
  {
    id: 'feedback',
    icon: MessageSquare,
    label: 'Reviews',
    children: [
      { to: '/dashboard/feedback', icon: MessageSquare, label: 'Customer Feedback' },
      { to: '/dashboard/complaints', icon: AlertTriangle, label: 'Complaints' },
    ],
  },
  {
    id: 'finance',
    icon: Wallet,
    label: 'Finance',
    children: [
      { to: '/dashboard/financials', icon: TrendingUp, label: 'Summary' },
      { to: '/dashboard/income', icon: DollarSign, label: 'Income' },
      { to: '/dashboard/expenses', icon: DollarSign, label: 'Expenses' },
      { to: '/dashboard/budget', icon: PiggyBank, label: 'Budget' },
    ],
  },
  {
    id: 'network',
    icon: Users,
    label: 'Partners & Referrals',
    children: [
      { to: '/dashboard/discovery', icon: Compass, label: 'Find Businesses' },
      { to: '/dashboard/partnerships', icon: Handshake, label: 'Partnerships' },
      { to: '/dashboard/referrals', icon: Share2, label: 'Referrals' },
    ],
  },
  { to: '/dashboard/analytics', icon: BarChart3, label: 'Analytics' },
  { to: '/dashboard/profile', icon: Store, label: 'Business Profile' },
  { to: '/dashboard/qr', icon: QrCode, label: 'QR Code' },
  { to: '/dashboard/settings', icon: Settings, label: 'Settings' },
];

function groupForPath(pathname) {
  return nav.find((item) => item.children?.some((c) => c.to === pathname))?.id ?? null;
}

export default function DashboardLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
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
    await signOut();
    navigate('/login', { replace: true });
  };

  // A group is open if the user toggled it open, or (by default) if the
  // current page belongs to it.
  const activeGroup = groupForPath(location.pathname);
  const [toggled, setToggled] = useState({});
  const isGroupOpen = (id) => toggled[id] ?? id === activeGroup;
  const toggleGroup = (id) => setToggled((prev) => ({ ...prev, [id]: !isGroupOpen(id) }));

  const linkClass = (active, nested) =>
    `flex items-center justify-between gap-3 rounded-lg transition-colors ${
      nested ? 'pl-9 pr-3 py-1.5 text-[13px]' : 'px-3 py-2 text-sm'
    } ${
      active
        ? 'bg-indigo-50 text-indigo-700 font-medium'
        : 'text-gray-700 hover:bg-indigo-50 hover:text-indigo-600'
    }`;

  const renderLink = ({ to, icon: Icon, label }, nested = false) => (
    <Link key={to} to={to} onClick={() => setMobileOpen(false)} className={linkClass(location.pathname === to, nested)}>
      <span className="flex items-center gap-3 min-w-0">
        {!nested && <Icon size={18} className="shrink-0" />}
        <span className="truncate">{label}</span>
      </span>
    </Link>
  );

  const renderLinks = () => (
    <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
      {nav.map((item) => {
        if (!item.children) return renderLink(item);

        const open = isGroupOpen(item.id);
        const containsActive = item.id === activeGroup;
        const Icon = item.icon;
        return (
          <div key={item.id}>
            <button
              type="button"
              onClick={() => toggleGroup(item.id)}
              aria-expanded={open}
              className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-indigo-50 hover:text-indigo-600 ${
                containsActive ? 'text-indigo-700 font-medium' : 'text-gray-700'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon size={18} className="shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              <ChevronDown
                size={16}
                className={`shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            {open && (
              <div className="relative mt-1 space-y-0.5 before:absolute before:left-[1.3rem] before:top-1 before:bottom-1 before:w-px before:bg-gray-200">
                {item.children.map((child) => renderLink(child, true))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 bg-white border-r border-gray-200 flex-col shrink-0">
        <div className="p-6 border-b border-gray-200">
          <Link to="/dashboard" className="font-serif text-2xl text-ink">
            LocalBiz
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
              <span className="font-serif text-xl text-ink">LocalBiz</span>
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
          <span className="font-serif text-xl text-ink">LocalBiz</span>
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
