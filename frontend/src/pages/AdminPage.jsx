import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Handshake,
  KeyRound,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Tags,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'businesses', label: 'Businesses', icon: Building2 },
  { id: 'complaints', label: 'Complaints', icon: AlertTriangle },
  { id: 'partnerships', label: 'Partnerships', icon: Handshake },
  { id: 'categories', label: 'Categories', icon: Tags },
  { id: 'users', label: 'Users & Access', icon: Users },
];

function formatCurrency(val) {
  const num = Number(val || 0);
  const abs = Math.abs(num).toLocaleString(undefined, { maximumFractionDigits: 0 });
  return num < 0 ? `-Rs ${abs}` : `Rs ${abs}`;
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function severityBadgeClass(severity) {
  switch (severity) {
    case 'Critical':
      return 'bg-red-50 text-red-700 border-red-200';
    case 'High':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Medium':
      return 'bg-slate-100 text-slate-700 border-slate-200';
    default:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
}

function statusBadgeClass(status) {
  switch (status) {
    case 'Resolved':
    case 'Active':
    case 'Confirmed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Escalated':
    case 'Suspended':
    case 'Terminated':
    case 'Rejected':
      return 'bg-red-50 text-red-700 border-red-200';
    case 'In Progress':
    case 'Pending':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export default function AdminPage() {
  const navigate = useNavigate();
  const { status: authStatus, signIn, signOut } = useAuth();

  // Auth / bootstrap state
  const [bootLoading, setBootLoading] = useState(true);
  const [bootstrap, setBootstrap] = useState({ hasAdmin: true, passcodeConfigured: false });
  const [currentUser, setCurrentUser] = useState(null);
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Claim / login forms
  const [loginMode, setLoginMode] = useState('credentials'); // 'credentials' | 'passcode'
  const [claimForm, setClaimForm] = useState({ full_name: '', email: '', password: '' });
  const [loginForm, setLoginForm] = useState({ email: '', password: '', passcode: '' });

  // Workspace navigation & feedback
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  // Platform datasets
  const [overview, setOverview] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [partnerships, setPartnerships] = useState([]);
  const [categories, setCategories] = useState({
    business_categories: [],
    complaint_categories: [],
    expense_categories: [],
  });
  const [users, setUsers] = useState([]);

  // Filters & interactive controls
  const [bizSearch, setBizSearch] = useState('');
  const [bizCategoryFilter, setBizCategoryFilter] = useState('all');
  const [confirmDeleteBizId, setConfirmDeleteBizId] = useState(null);
  const [deletingBizId, setDeletingBizId] = useState(null);

  const [compSearch, setCompSearch] = useState('');
  const [compSeverityFilter, setCompSeverityFilter] = useState('all');
  const [compStatusFilter, setCompStatusFilter] = useState('all');
  const [editingComplaint, setEditingComplaint] = useState(null);
  const [complaintDraft, setComplaintDraft] = useState({
    status: 'New',
    severity: 'Medium',
    assigned_to: '',
    resolution_notes: '',
  });
  const [savingComplaint, setSavingComplaint] = useState(false);

  const [partStatusFilter, setPartStatusFilter] = useState('all');
  const [updatingPartnershipId, setUpdatingPartnershipId] = useState(null);

  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [updatingUserId, setUpdatingUserId] = useState(null);

  const [newBizCatName, setNewBizCatName] = useState('');
  const [newCompCatName, setNewCompCatName] = useState('');
  const [newCompCatGroup, setNewCompCatGroup] = useState('Business');
  const [newExpCatName, setNewExpCatName] = useState('');
  const [catSubmitting, setCatSubmitting] = useState(false);

  const showNotice = useCallback((msg) => {
    setActionError('');
    setActionNotice(msg);
  }, []);

  const showError = useCallback((err, fallback) => {
    const detail = err?.response?.data?.detail || err?.message || fallback;
    setActionNotice('');
    setActionError(detail);
  }, []);

  const loadAdminWorkspace = useCallback(async () => {
    setDataLoading(true);
    setActionError('');
    try {
      const [ovRes, bizRes, compRes, partRes, catRes, usrRes] = await Promise.all([
        api.get('/admin/overview'),
        api.get('/admin/businesses'),
        api.get('/admin/complaints'),
        api.get('/admin/partnerships'),
        api.get('/admin/categories'),
        api.get('/admin/users'),
      ]);
      setOverview(ovRes.data);
      setBusinesses(bizRes.data || []);
      setComplaints(compRes.data || []);
      setPartnerships(partRes.data || []);
      setCategories(
        catRes.data || {
          business_categories: [],
          complaint_categories: [],
          expense_categories: [],
        },
      );
      setUsers(usrRes.data || []);
    } catch (err) {
      showError(err, 'Unable to load platform administration data.');
    } finally {
      setDataLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    let cancelled = false;
    async function bootstrapSession() {
      try {
        const bootRes = await api.get('/admin/bootstrap-status');
        if (cancelled) return;
        const bootData = bootRes.data || { hasAdmin: true, passcodeConfigured: false };
        setBootstrap(bootData);
        if (bootData.passcodeConfigured && !bootData.hasAdmin) {
          setLoginMode('passcode');
        }

        try {
          const meRes = await api.get('/auth/me');
          if (cancelled) return;
          setCurrentUser(meRes.data);
          if (meRes.data?.role === 'admin') {
            await loadAdminWorkspace();
          }
        } catch {
          if (!cancelled) setCurrentUser(null);
        }
      } catch (err) {
        if (!cancelled) {
          setAuthError(err?.response?.data?.detail || 'Failed to check admin console status.');
        }
      } finally {
        if (!cancelled) setBootLoading(false);
      }
    }
    bootstrapSession();
    return () => {
      cancelled = true;
    };
  }, [loadAdminWorkspace]);

  const handleClaimAdmin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const { data } = await api.post('/admin/claim', claimForm);
      signIn(data?.access_token, data?.user);
      setCurrentUser(data.user);
      setBootstrap((prev) => ({ ...prev, hasAdmin: true }));
      await loadAdminWorkspace();
    } catch (err) {
      setAuthError(err?.response?.data?.detail || 'Failed to initialize administrator account.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const payload =
        loginMode === 'passcode'
          ? { passcode: loginForm.passcode, email: loginForm.email || undefined }
          : { email: loginForm.email, password: loginForm.password };
      const { data } = await api.post('/admin/login', payload);
      signIn(data?.access_token, data?.user);
      setCurrentUser(data.user);
      await loadAdminWorkspace();
    } catch (err) {
      setAuthError(err?.response?.data?.detail || 'Admin sign-in failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
    setCurrentUser(null);
    setOverview(null);
  };

  // If the session expires or is revoked, hide the admin workspace immediately.
  useEffect(() => {
    if (authStatus === 'unauth') {
      setCurrentUser(null);
      setOverview(null);
    }
  }, [authStatus]);

  const handleDeleteBusiness = async (bizId) => {
    setDeletingBizId(bizId);
    try {
      await api.delete(`/admin/businesses/${bizId}`);
      setConfirmDeleteBizId(null);
      showNotice('Business and associated records removed.');
      await loadAdminWorkspace();
    } catch (err) {
      showError(err, 'Failed to remove business.');
    } finally {
      setDeletingBizId(null);
    }
  };

  const openComplaintModal = (comp) => {
    setEditingComplaint(comp);
    setComplaintDraft({
      status: comp.status || 'New',
      severity: comp.severity || 'Medium',
      assigned_to: comp.assigned_to || '',
      resolution_notes: comp.resolution_notes || '',
    });
  };

  const handleSaveComplaint = async (e) => {
    e.preventDefault();
    if (!editingComplaint) return;
    setSavingComplaint(true);
    try {
      await api.put(`/admin/complaints/${editingComplaint.id}`, complaintDraft);
      setEditingComplaint(null);
      showNotice('Complaint moderation record updated.');
      await loadAdminWorkspace();
    } catch (err) {
      showError(err, 'Failed to update complaint.');
    } finally {
      setSavingComplaint(false);
    }
  };

  const handleUpdatePartnershipStatus = async (partnershipId, status) => {
    setUpdatingPartnershipId(partnershipId);
    try {
      await api.put(`/admin/partnerships/${partnershipId}/status`, { status });
      showNotice(`Partnership marked as ${status}.`);
      await loadAdminWorkspace();
    } catch (err) {
      showError(err, 'Failed to update partnership status.');
    } finally {
      setUpdatingPartnershipId(null);
    }
  };

  const handleToggleUserRole = async (user) => {
    const nextRole = user.role === 'admin' ? 'owner' : 'admin';
    setUpdatingUserId(user.id);
    try {
      await api.put(`/admin/users/${user.id}/role`, { role: nextRole });
      showNotice(`${user.full_name} updated to ${nextRole}.`);
      await loadAdminWorkspace();
    } catch (err) {
      showError(err, 'Failed to change user role.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleAddCategory = async (e, type) => {
    e.preventDefault();
    setCatSubmitting(true);
    try {
      if (type === 'business') {
        await api.post('/admin/categories', { type: 'business', name: newBizCatName });
        setNewBizCatName('');
        showNotice('Business category added.');
      } else if (type === 'complaint') {
        await api.post('/admin/categories', {
          type: 'complaint',
          name: newCompCatName,
          group_name: newCompCatGroup,
        });
        setNewCompCatName('');
        showNotice('Complaint category added.');
      } else if (type === 'expense') {
        await api.post('/admin/categories', { type: 'expense', name: newExpCatName });
        setNewExpCatName('');
        showNotice('Global expense category added.');
      }
      await loadAdminWorkspace();
    } catch (err) {
      showError(err, 'Failed to create category.');
    } finally {
      setCatSubmitting(false);
    }
  };

  const handleDeleteCategory = async (type, id) => {
    try {
      await api.delete(`/admin/categories/${type}/${id}`);
      showNotice('Category removed.');
      await loadAdminWorkspace();
    } catch (err) {
      showError(err, 'Unable to delete category.');
    }
  };

  // Derived filtered views
  const filteredBusinesses = useMemo(() => {
    const q = bizSearch.trim().toLowerCase();
    return businesses.filter((b) => {
      if (bizCategoryFilter !== 'all' && b.category_id !== bizCategoryFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.owner_name.toLowerCase().includes(q) ||
        b.owner_email.toLowerCase().includes(q) ||
        (b.address || '').toLowerCase().includes(q)
      );
    });
  }, [businesses, bizSearch, bizCategoryFilter]);

  const filteredComplaints = useMemo(() => {
    const q = compSearch.trim().toLowerCase();
    return complaints.filter((c) => {
      if (compSeverityFilter !== 'all' && c.severity !== compSeverityFilter) return false;
      if (compStatusFilter !== 'all' && c.status !== compStatusFilter) return false;
      if (!q) return true;
      return (
        c.business_name.toLowerCase().includes(q) ||
        c.category_name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.customer_name || '').toLowerCase().includes(q)
      );
    });
  }, [complaints, compSearch, compSeverityFilter, compStatusFilter]);

  const filteredPartnerships = useMemo(() => {
    if (partStatusFilter === 'all') return partnerships;
    return partnerships.filter((p) => p.status === partStatusFilter);
  }, [partnerships, partStatusFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.business_names.some((bn) => bn.toLowerCase().includes(q))
      );
    });
  }, [users, userSearch, userRoleFilter]);

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0];
  const stats = overview?.stats || {};

  // Loading gate
  if (bootLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-64 max-w-full bg-slate-100 rounded animate-pulse" />
          <div className="h-10 w-full bg-slate-100 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  // Non-admin or unauthenticated gate
  if (!currentUser || currentUser.role !== 'admin') {
    const showFirstRunClaim = !bootstrap.hasAdmin && !bootstrap.passcodeConfigured;

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
        <div className="w-full max-w-md">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft size={16} />
              Back to LocalBiz AI
            </Link>
            <span className="text-xs font-medium text-slate-500">Platform Governance</span>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-7">
            <div className="flex items-start sm:items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                <ShieldCheck size={20} />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-semibold text-slate-900">
                  {showFirstRunClaim ? 'Claim Platform Administrator' : 'Admin Console Sign In'}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  {showFirstRunClaim
                    ? 'One-time setup to establish the root LocalBiz AI administrator.'
                    : 'Restricted to authorized LocalBiz AI platform administrators.'}
                </p>
              </div>
            </div>

            {currentUser && currentUser.role !== 'admin' && (
              <div className="mb-5 p-3.5 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <p>
                  Signed in as <span className="font-semibold break-all">{currentUser.email}</span>{' '}
                  (Business Owner). Owner accounts cannot access platform administration endpoints.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('/dashboard')}
                    className="font-semibold text-amber-950 underline hover:no-underline"
                  >
                    Return to Business Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="font-medium text-amber-800 hover:text-amber-950"
                  >
                    Sign out owner session
                  </button>
                </div>
              </div>
            )}

            {authError && (
              <div className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
                {authError}
              </div>
            )}

            {showFirstRunClaim ? (
              <form onSubmit={handleClaimAdmin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Administrator Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={claimForm.full_name}
                    onChange={(e) => setClaimForm({ ...claimForm, full_name: e.target.value })}
                    placeholder="Platform Admin"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Administrator Email
                  </label>
                  <input
                    type="email"
                    required
                    value={claimForm.email}
                    onChange={(e) => setClaimForm({ ...claimForm, email: e.target.value })}
                    placeholder="admin@yourdomain.com"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password (minimum 8 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={claimForm.password}
                    onChange={(e) => setClaimForm({ ...claimForm, password: e.target.value })}
                    placeholder="Create strong admin password"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium py-2.5 px-4 rounded-md transition-colors disabled:opacity-50"
                >
                  {authSubmitting ? 'Initializing Admin...' : 'Initialize Admin Account'}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                {bootstrap.passcodeConfigured && (
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMode('credentials');
                        setAuthError('');
                      }}
                      className={`py-1.5 text-xs font-medium rounded transition-colors ${
                        loginMode === 'credentials'
                          ? 'bg-white text-slate-900 border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Admin Email
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMode('passcode');
                        setAuthError('');
                      }}
                      className={`py-1.5 text-xs font-medium rounded transition-colors ${
                        loginMode === 'passcode'
                          ? 'bg-white text-slate-900 border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Env Passcode
                    </button>
                  </div>
                )}

                <form onSubmit={handleAdminLogin} className="space-y-4">
                  {loginMode === 'passcode' && bootstrap.passcodeConfigured ? (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Admin Passcode (ADMIN_PASSCODE)
                      </label>
                      <div className="relative">
                        <KeyRound
                          size={15}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          type="password"
                          required
                          value={loginForm.passcode}
                          onChange={(e) =>
                            setLoginForm({ ...loginForm, passcode: e.target.value })
                          }
                          placeholder="Enter configured passcode"
                          className="w-full border border-slate-300 rounded-md pl-9 pr-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Admin Email
                        </label>
                        <input
                          type="email"
                          required
                          value={loginForm.email}
                          onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                          placeholder="admin@yourdomain.com"
                          className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Password
                        </label>
                        <input
                          type="password"
                          required
                          value={loginForm.password}
                          onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                          placeholder="••••••••"
                          className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                        />
                      </div>
                    </>
                  )}
                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium py-2.5 px-4 rounded-md transition-colors disabled:opacity-50"
                  >
                    {authSubmitting ? 'Verifying...' : 'Sign In to Admin Console'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const getNavCount = (id) => {
    if (id === 'businesses') return businesses.length;
    if (id === 'complaints') return stats.open_complaints ?? 0;
    if (id === 'partnerships') return stats.active_partnerships ?? 0;
    if (id === 'users') return users.length;
    return null;
  };

  const renderSidebar = (onClose) => (
    <div className="flex flex-col h-full bg-white">
      <div className="h-16 px-4 sm:px-5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-md bg-slate-900 text-white flex items-center justify-center shrink-0">
            <ShieldCheck size={17} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">LocalBiz AI</p>
            <p className="text-[11px] text-slate-500 truncate">Platform Admin</p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 shrink-0"
            aria-label="Close admin menu"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          const count = getNavCount(id);

          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 lg:py-2 rounded-md text-sm transition-colors ${
                isActive
                  ? 'bg-slate-900 text-white font-medium'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon size={16} className="shrink-0" />
                <span className="truncate">{label}</span>
              </span>
              {count !== null && (
                <span
                  className={`text-xs font-mono tabular-nums shrink-0 ${
                    isActive ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 space-y-1 shrink-0">
        <div className="px-3 py-1.5 text-[11px] text-slate-500 truncate lg:hidden">
          {currentUser.full_name} · {currentUser.email}
        </div>
        <Link
          to="/discover"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 rounded-md transition-colors"
        >
          <span>Public Directory</span>
          <ExternalLink size={14} />
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 rounded-md transition-colors"
        >
          <LogOut size={14} />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900 lg:overflow-hidden">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex w-64 border-r border-slate-200 shrink-0 flex-col">
        {renderSidebar(null)}
      </aside>

      {/* Mobile & Tablet Slide-Out Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[82vw] h-full border-r border-slate-200 bg-white flex flex-col">
            {renderSidebar(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:overflow-hidden">
        {/* Sticky Top Bar */}
        <header className="sticky top-0 z-30 lg:static h-14 sm:h-16 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-md text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label="Open admin menu"
            >
              <Menu size={18} />
            </button>
            <div className="flex items-center gap-1.5 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">LocalBiz AI</span>
              <ChevronRight size={14} className="text-slate-300 hidden sm:inline shrink-0" />
              <span className="text-slate-500 hidden md:inline">Platform Admin</span>
              <ChevronRight size={14} className="text-slate-300 hidden md:inline shrink-0" />
              <span className="font-semibold text-slate-900 truncate">{activeNavMeta.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <span className="hidden xl:inline text-xs text-slate-500 whitespace-nowrap">
              {currentUser.full_name} · {currentUser.email}
            </span>
            <button
              type="button"
              onClick={loadAdminWorkspace}
              disabled={dataLoading}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RefreshCw size={13} className={dataLoading ? 'animate-spin' : ''} />
              <span className="hidden xs:inline sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        {/* Mobile & Tablet Horizontal Quick-Switch Tab Strip */}
        <div className="lg:hidden sticky top-14 sm:top-16 z-20 bg-white border-b border-slate-200 px-3 sm:px-6 overflow-x-auto shrink-0">
          <div className="flex items-center gap-4 min-w-max">
            {NAV_ITEMS.map(({ id, label }) => {
              const isActive = activeTab === id;
              const count = getNavCount(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                    isActive
                      ? 'border-indigo-600 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>{label}</span>
                  {count !== null && (
                    <span className="font-mono tabular-nums text-[11px] text-slate-400">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Viewport */}
        <main className="flex-1 lg:overflow-y-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
          {actionError && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 flex items-start sm:items-center justify-between gap-3">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError('')}
                className="text-red-500 hover:text-red-700 shrink-0"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {actionNotice && (
            <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start sm:items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 size={14} className="shrink-0" />
                <span>{actionNotice}</span>
              </span>
              <button
                type="button"
                onClick={() => setActionNotice('')}
                className="text-emerald-600 hover:text-emerald-800 shrink-0"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-4 sm:space-y-6">
              {/* KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-500">Registered Businesses</p>
                  <p className="mt-1.5 sm:mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                    {stats.total_businesses ?? 0}
                  </p>
                  <p className="mt-1.5 sm:mt-2 text-xs text-slate-500 tabular-nums">
                    {stats.google_connected_businesses ?? 0} Google linked ·{' '}
                    {stats.owner_count ?? 0} owners
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-500">Review Intelligence</p>
                  <p className="mt-1.5 sm:mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                    {stats.avg_rating ? `${stats.avg_rating} / 5` : '0.0 / 5'}
                  </p>
                  <p className="mt-1.5 sm:mt-2 text-xs text-slate-500 tabular-nums">
                    {stats.total_reviews ?? 0} total · {stats.qr_reviews ?? 0} QR ·{' '}
                    {stats.google_reviews ?? 0} Google
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-500">Open Complaints Queue</p>
                  <p className="mt-1.5 sm:mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                    {stats.open_complaints ?? 0}
                  </p>
                  <p className="mt-1.5 sm:mt-2 text-xs text-slate-500 tabular-nums">
                    <span className="text-red-600 font-medium">
                      {stats.critical_complaints ?? 0} critical
                    </span>{' '}
                    · {stats.resolved_complaints ?? 0} resolved
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-500">Platform Net Cashflow</p>
                  <p className="mt-1.5 sm:mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                    {formatCurrency(stats.net_platform_flow)}
                  </p>
                  <p className="mt-1.5 sm:mt-2 text-xs text-slate-500 tabular-nums">
                    {stats.active_partnerships ?? 0} active partnerships ·{' '}
                    {formatCurrency(stats.referral_gmv)} referral GMV
                  </p>
                </div>
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-4 sm:p-5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Businesses by Category
                      </h2>
                      <p className="text-xs text-slate-500">
                        Live distribution across registered storefronts
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('categories')}
                      className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
                    >
                      Manage Categories
                    </button>
                  </div>

                  {overview?.category_distribution?.length ? (
                    <div className="h-64 w-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={overview.category_distribution}
                          margin={{ top: 8, right: 10, left: -20, bottom: 16 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2ddd2" vertical={false} />
                          <XAxis
                            dataKey="name"
                            interval={0}
                            angle={-20}
                            textAnchor="end"
                            height={52}
                            tick={{ fontSize: 11, fill: '#77736a' }}
                            axisLine={{ stroke: '#e2ddd2' }}
                            tickLine={false}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: '#77736a' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: '#f6f3ec' }}
                            contentStyle={{
                              fontSize: '12px',
                              borderRadius: '6px',
                              borderColor: '#e2ddd2',
                            }}
                          />
                          <Bar dataKey="count" fill="#234b3c" radius={[4, 4, 0, 0]} maxBarSize={44} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="h-60 flex items-center justify-center text-xs text-slate-400">
                      No businesses registered yet.
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-col justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Complaint Severity Breakdown
                    </h2>
                    <p className="text-xs text-slate-500 mb-4">
                      Platform-wide review & QR escalation levels
                    </p>
                    <div className="space-y-3">
                      {(overview?.complaint_severity_breakdown || []).map((row) => {
                        const total = Math.max(stats.total_complaints || 1, 1);
                        const pct = Math.round((row.count / total) * 100);
                        const barColor =
                          row.severity === 'Critical'
                            ? 'bg-red-600'
                            : row.severity === 'High'
                              ? 'bg-amber-500'
                              : row.severity === 'Medium'
                                ? 'bg-slate-600'
                                : 'bg-emerald-600';
                        return (
                          <div key={row.severity}>
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-medium text-slate-700">{row.severity}</span>
                              <span className="font-mono tabular-nums text-slate-600">
                                {row.count} ({pct}%)
                              </span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${barColor}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-200 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-slate-500">Gross Income</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                        {formatCurrency(stats.total_income)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Total Expenses</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                        {formatCurrency(stats.total_expenses)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Activity Row */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Recent Platform Complaints
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('complaints')}
                      className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
                    >
                      Open Queue
                    </button>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {(overview?.recent_complaints || []).length === 0 ? (
                      <p className="p-5 text-xs text-slate-500">No complaints recorded.</p>
                    ) : (
                      overview.recent_complaints.map((c) => (
                        <div
                          key={c.id}
                          className="px-4 sm:px-5 py-3 hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 truncate">
                              {c.business_name} · {c.category_name}
                            </p>
                            <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                              {c.description}
                            </p>
                          </div>
                          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                            <span
                              className={`text-[11px] font-medium px-2 py-0.5 rounded border ${severityBadgeClass(
                                c.severity,
                              )}`}
                            >
                              {c.severity}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const full = complaints.find((item) => item.id === c.id);
                                setActiveTab('complaints');
                                if (full) openComplaintModal(full);
                              }}
                              className="text-xs font-medium text-indigo-600 hover:underline whitespace-nowrap"
                            >
                              Review
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Recently Onboarded Businesses
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('businesses')}
                      className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
                    >
                      View Directory
                    </button>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {(overview?.recent_businesses || []).length === 0 ? (
                      <p className="p-5 text-xs text-slate-500">No businesses onboarded yet.</p>
                    ) : (
                      overview.recent_businesses.map((b) => (
                        <div
                          key={b.id}
                          className="px-4 sm:px-5 py-3 hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 truncate">{b.name}</p>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {b.category_name} · {b.owner_name} · {formatDate(b.created_at)}
                            </p>
                          </div>
                          <Link
                            to={`/biz/${b.id}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-indigo-600 whitespace-nowrap shrink-0 self-start sm:self-auto"
                          >
                            <span>Storefront</span>
                            <ExternalLink size={12} />
                          </Link>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. BUSINESSES DIRECTORY */}
          {activeTab === 'businesses' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="p-3 sm:p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                <div className="relative flex-1 sm:max-w-md">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={bizSearch}
                    onChange={(e) => setBizSearch(e.target.value)}
                    placeholder="Search business, owner, email, or address..."
                    className="w-full border border-slate-300 rounded-md pl-9 pr-3 py-2 sm:py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
                <select
                  value={bizCategoryFilter}
                  onChange={(e) => setBizCategoryFilter(e.target.value)}
                  className="w-full sm:w-auto border border-slate-300 rounded-md px-3 py-2 sm:py-1.5 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="all">All Categories</option>
                  {categories.business_categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden divide-y divide-slate-200">
                {filteredBusinesses.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No businesses match your current filters.
                  </p>
                ) : (
                  filteredBusinesses.map((b) => (
                    <div key={b.id} className="p-4 space-y-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-slate-900 truncate">{b.name}</p>
                          <p className="text-slate-500 mt-0.5">
                            {b.category_name} · {b.google_connected ? 'Google Linked' : 'QR Only'}
                          </p>
                        </div>
                        <span className="font-mono tabular-nums text-slate-900 font-medium shrink-0">
                          {formatCurrency(b.net_flow)}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                        <div>
                          <p className="text-[11px] text-slate-400">Owner</p>
                          <p className="text-slate-800 font-medium truncate">{b.owner_name}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-400">Reviews</p>
                          <p className="font-mono tabular-nums text-slate-800">
                            {b.review_count} · {b.avg_rating ? `${b.avg_rating}★` : '—'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-400">Open Issues</p>
                          <p className="font-mono tabular-nums">
                            <span
                              className={
                                b.open_complaints > 0
                                  ? 'text-red-600 font-semibold'
                                  : 'text-slate-800'
                              }
                            >
                              {b.open_complaints}
                            </span>
                            <span className="text-slate-400"> / {b.total_complaints}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <Link
                          to={`/biz/${b.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-slate-300 text-slate-700 font-medium hover:bg-slate-50"
                        >
                          <span>Storefront</span>
                          <ExternalLink size={12} />
                        </Link>

                        {confirmDeleteBizId === b.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingBizId === b.id}
                              onClick={() => handleDeleteBusiness(b.id)}
                              className="px-3 py-1.5 rounded-md bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-50"
                            >
                              {deletingBizId === b.id ? 'Removing...' : 'Confirm Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBizId(null)}
                              className="px-3 py-1.5 rounded-md border border-slate-300 text-slate-600 hover:bg-slate-100"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBizId(b.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 font-medium"
                          >
                            <Trash2 size={12} />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Tablet & Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">Business</th>
                      <th className="py-2.5 px-4">Owner</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4 text-right">Reviews / Avg</th>
                      <th className="py-2.5 px-4 text-right">Open Issues</th>
                      <th className="py-2.5 px-4 text-right">Net Flow</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredBusinesses.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500">
                          No businesses match your current filters.
                        </td>
                      </tr>
                    ) : (
                      filteredBusinesses.map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-900">{b.name}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {b.google_connected ? 'Google Linked' : 'QR Storefront Only'} ·{' '}
                              {formatDate(b.created_at)}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="text-slate-900">{b.owner_name}</p>
                            <p className="text-[11px] text-slate-500 font-mono">{b.owner_email}</p>
                          </td>
                          <td className="py-3 px-4 text-slate-700">{b.category_name}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                            {b.review_count} · {b.avg_rating ? `${b.avg_rating}★` : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            <span
                              className={
                                b.open_complaints > 0
                                  ? 'text-red-600 font-semibold'
                                  : 'text-slate-600'
                              }
                            >
                              {b.open_complaints}
                            </span>
                            <span className="text-slate-400"> / {b.total_complaints}</span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                            {formatCurrency(b.net_flow)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              <Link
                                to={`/biz/${b.id}`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-200 whitespace-nowrap"
                              >
                                <span>View</span>
                                <ExternalLink size={11} />
                              </Link>
                              {confirmDeleteBizId === b.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={deletingBizId === b.id}
                                    onClick={() => handleDeleteBusiness(b.id)}
                                    className="px-2 py-1 rounded bg-red-600 text-white font-medium hover:bg-red-700 whitespace-nowrap disabled:opacity-50"
                                  >
                                    {deletingBizId === b.id ? 'Removing...' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteBizId(null)}
                                    className="px-2 py-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteBizId(b.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-red-600 hover:bg-red-50 hover:border-red-200 whitespace-nowrap"
                                >
                                  <Trash2 size={11} />
                                  <span>Remove</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. GLOBAL COMPLAINTS MODERATION */}
          {activeTab === 'complaints' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="p-3 sm:p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3">
                <div className="relative flex-1 md:max-w-md">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={compSearch}
                    onChange={(e) => setCompSearch(e.target.value)}
                    placeholder="Filter by business, category, customer, or keyword..."
                    className="w-full border border-slate-300 rounded-md pl-9 pr-3 py-2 sm:py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
                  <select
                    value={compSeverityFilter}
                    onChange={(e) => setCompSeverityFilter(e.target.value)}
                    className="w-full sm:w-auto border border-slate-300 rounded-md px-2.5 sm:px-3 py-2 sm:py-1.5 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="all">All Severities</option>
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                  <select
                    value={compStatusFilter}
                    onChange={(e) => setCompStatusFilter(e.target.value)}
                    className="w-full sm:w-auto border border-slate-300 rounded-md px-2.5 sm:px-3 py-2 sm:py-1.5 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="all">All Statuses</option>
                    <option value="New">New</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Escalated">Escalated</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </div>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden divide-y divide-slate-200">
                {filteredComplaints.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No complaints match the active filters.
                  </p>
                ) : (
                  filteredComplaints.map((c) => (
                    <div key={c.id} className="p-4 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-slate-900 truncate">
                            {c.business_name}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {c.category_name} ({c.group_name}) ·{' '}
                            {c.source === 'google' ? 'Google' : 'QR'} · {formatDate(c.created_at)}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded border shrink-0 ${severityBadgeClass(
                            c.severity,
                          )}`}
                        >
                          {c.severity}
                        </span>
                      </div>

                      <p className="text-slate-700 leading-relaxed">{c.description}</p>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span
                          className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded border ${statusBadgeClass(
                            c.status,
                          )}`}
                        >
                          {c.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => openComplaintModal(c)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 font-medium"
                        >
                          <SlidersHorizontal size={12} />
                          <span>Moderate</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Tablet & Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">Business & Issue</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Severity</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Reported</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredComplaints.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          No complaints match the active filters.
                        </td>
                      </tr>
                    ) : (
                      filteredComplaints.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 max-w-md">
                            <p className="font-medium text-slate-900">
                              {c.business_name} ·{' '}
                              <span className="text-slate-500 font-normal">
                                {c.source === 'google' ? 'Google Review' : 'QR Feedback'} ·{' '}
                                {c.customer_name}
                              </span>
                            </p>
                            <p className="text-slate-600 line-clamp-2 mt-0.5">{c.description}</p>
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                            {c.category_name}
                            <span className="block text-[11px] text-slate-400">{c.group_name}</span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded border ${severityBadgeClass(
                                c.severity,
                              )}`}
                            >
                              {c.severity}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded border ${statusBadgeClass(
                                c.status,
                              )}`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-500 font-mono tabular-nums whitespace-nowrap">
                            {formatDate(c.created_at)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openComplaintModal(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100 font-medium"
                            >
                              <SlidersHorizontal size={12} />
                              <span>Moderate</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. PARTNERSHIPS NETWORK */}
          {activeTab === 'partnerships' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="p-3 sm:p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Inter-Business Partnerships & Referrals
                  </h2>
                  <p className="text-xs text-slate-500">
                    Audit cross-promotion agreements and referral transaction volume
                  </p>
                </div>
                <select
                  value={partStatusFilter}
                  onChange={(e) => setPartStatusFilter(e.target.value)}
                  className="w-full sm:w-auto border border-slate-300 rounded-md px-3 py-2 sm:py-1.5 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="all">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Pending">Pending</option>
                  <option value="Suspended">Suspended</option>
                  <option value="Terminated">Terminated</option>
                </select>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden divide-y divide-slate-200">
                {filteredPartnerships.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No partnerships found for this filter.
                  </p>
                ) : (
                  filteredPartnerships.map((p) => (
                    <div key={p.id} className="p-4 space-y-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-slate-900">
                            {p.requester_name} ↔ {p.recipient_name}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {p.requester_category} · {p.recipient_category} ·{' '}
                            {formatDate(p.created_at)}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded border shrink-0 ${statusBadgeClass(
                            p.status,
                          )}`}
                        >
                          {p.status}
                        </span>
                      </div>

                      <p className="text-slate-600">
                        {p.reward_terms || 'Standard mutual referral'}
                      </p>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                        <div>
                          <p className="text-[11px] text-slate-400">Referrals (Conf / Total)</p>
                          <p className="font-mono tabular-nums font-medium text-slate-900">
                            {p.confirmed_referral_count} / {p.referral_count}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-400">Confirmed GMV</p>
                          <p className="font-mono tabular-nums font-medium text-slate-900">
                            {formatCurrency(p.referral_volume)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        {p.status !== 'Active' && (
                          <button
                            type="button"
                            disabled={updatingPartnershipId === p.id}
                            onClick={() => handleUpdatePartnershipStatus(p.id, 'Active')}
                            className="px-3 py-1.5 rounded-md border border-emerald-200 text-emerald-700 hover:bg-emerald-50 font-medium disabled:opacity-50"
                          >
                            Activate
                          </button>
                        )}
                        {p.status !== 'Suspended' && (
                          <button
                            type="button"
                            disabled={updatingPartnershipId === p.id}
                            onClick={() => handleUpdatePartnershipStatus(p.id, 'Suspended')}
                            className="px-3 py-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 font-medium disabled:opacity-50"
                          >
                            Suspend
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Tablet & Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">Partner Businesses</th>
                      <th className="py-2.5 px-4">Reward Terms</th>
                      <th className="py-2.5 px-4 text-right">Referrals (Conf / Total)</th>
                      <th className="py-2.5 px-4 text-right">Confirmed GMV</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Moderation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredPartnerships.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          No partnerships found for this filter.
                        </td>
                      </tr>
                    ) : (
                      filteredPartnerships.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-900">
                              {p.requester_name} ↔ {p.recipient_name}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {p.requester_category} · {p.recipient_category} ·{' '}
                              {formatDate(p.created_at)}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-slate-600 max-w-xs">
                            {p.reward_terms || 'Standard mutual referral'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                            {p.confirmed_referral_count} / {p.referral_count}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                            {formatCurrency(p.referral_volume)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded border ${statusBadgeClass(
                                p.status,
                              )}`}
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {p.status !== 'Active' && (
                                <button
                                  type="button"
                                  disabled={updatingPartnershipId === p.id}
                                  onClick={() => handleUpdatePartnershipStatus(p.id, 'Active')}
                                  className="px-2.5 py-1 rounded border border-emerald-200 text-emerald-700 hover:bg-emerald-50 font-medium disabled:opacity-50"
                                >
                                  Activate
                                </button>
                              )}
                              {p.status !== 'Suspended' && (
                                <button
                                  type="button"
                                  disabled={updatingPartnershipId === p.id}
                                  onClick={() => handleUpdatePartnershipStatus(p.id, 'Suspended')}
                                  className="px-2.5 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50 font-medium disabled:opacity-50"
                                >
                                  Suspend
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. GLOBAL CATEGORIES MANAGER */}
          {activeTab === 'categories' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {/* Business Categories */}
              <div className="bg-white border border-slate-200 rounded-lg flex flex-col">
                <div className="p-4 border-b border-slate-200">
                  <h2 className="text-sm font-semibold text-slate-900">Business Categories</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Used during storefront onboarding & discovery
                  </p>
                  <form
                    onSubmit={(e) => handleAddCategory(e, 'business')}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={newBizCatName}
                      onChange={(e) => setNewBizCatName(e.target.value)}
                      placeholder="e.g., Pharmacy"
                      className="flex-1 min-w-0 border border-slate-300 rounded-md px-2.5 py-2 sm:py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                    <button
                      type="submit"
                      disabled={catSubmitting}
                      className="inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 bg-indigo-600 text-white rounded-md text-xs font-medium hover:bg-indigo-700 whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <Plus size={13} />
                      Add
                    </button>
                  </form>
                </div>
                <div className="divide-y divide-slate-200 flex-1">
                  {categories.business_categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="px-4 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900">{cat.name}</span>
                        <span className="ml-2 font-mono text-[11px] text-slate-400">
                          {cat.usage_count} biz
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={cat.usage_count > 0}
                        title={
                          cat.usage_count > 0
                            ? 'Cannot delete category currently assigned to businesses'
                            : 'Delete category'
                        }
                        onClick={() => handleDeleteCategory('business', cat.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Complaint Categories */}
              <div className="bg-white border border-slate-200 rounded-lg flex flex-col">
                <div className="p-4 border-b border-slate-200">
                  <h2 className="text-sm font-semibold text-slate-900">Complaint Taxonomy</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Global AI classification buckets across all reviews
                  </p>
                  <form
                    onSubmit={(e) => handleAddCategory(e, 'complaint')}
                    className="mt-3 flex flex-wrap sm:flex-nowrap gap-2"
                  >
                    <select
                      value={newCompCatGroup}
                      onChange={(e) => setNewCompCatGroup(e.target.value)}
                      className="w-full sm:w-auto border border-slate-300 rounded-md px-2 py-2 sm:py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      <option value="Business">Business</option>
                      <option value="Logistics">Logistics</option>
                      <option value="Behavior">Behavior</option>
                    </select>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={newCompCatName}
                      onChange={(e) => setNewCompCatName(e.target.value)}
                      placeholder="e.g., Hygiene issue"
                      className="flex-1 min-w-0 border border-slate-300 rounded-md px-2.5 py-2 sm:py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                    <button
                      type="submit"
                      disabled={catSubmitting}
                      className="inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 bg-indigo-600 text-white rounded-md text-xs font-medium hover:bg-indigo-700 whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <Plus size={13} />
                      Add
                    </button>
                  </form>
                </div>
                <div className="divide-y divide-slate-200 flex-1">
                  {categories.complaint_categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="px-4 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900">{cat.name}</span>
                        <span className="ml-2 text-[11px] text-slate-500">{cat.group_name}</span>
                        <span className="ml-2 font-mono text-[11px] text-slate-400">
                          {cat.usage_count}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={cat.usage_count > 0}
                        title={
                          cat.usage_count > 0
                            ? 'Cannot delete category referenced by complaints'
                            : 'Delete category'
                        }
                        onClick={() => handleDeleteCategory('complaint', cat.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Global Expense Categories */}
              <div className="bg-white border border-slate-200 rounded-lg flex flex-col md:col-span-2 xl:col-span-1">
                <div className="p-4 border-b border-slate-200">
                  <h2 className="text-sm font-semibold text-slate-900">Global Expense Categories</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Default ledger & budget planning categories
                  </p>
                  <form
                    onSubmit={(e) => handleAddCategory(e, 'expense')}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={newExpCatName}
                      onChange={(e) => setNewExpCatName(e.target.value)}
                      placeholder="e.g., Insurance"
                      className="flex-1 min-w-0 border border-slate-300 rounded-md px-2.5 py-2 sm:py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                    <button
                      type="submit"
                      disabled={catSubmitting}
                      className="inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 bg-indigo-600 text-white rounded-md text-xs font-medium hover:bg-indigo-700 whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <Plus size={13} />
                      Add
                    </button>
                  </form>
                </div>
                <div className="divide-y divide-slate-200 flex-1">
                  {categories.expense_categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="px-4 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900">{cat.name}</span>
                        <span className="ml-2 font-mono text-[11px] text-slate-400">
                          {cat.usage_count} entries
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={cat.usage_count > 0}
                        title={
                          cat.usage_count > 0
                            ? 'Cannot delete category referenced by expenses'
                            : 'Delete category'
                        }
                        onClick={() => handleDeleteCategory('expense', cat.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 6. USERS & ACCESS */}
          {activeTab === 'users' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="p-3 sm:p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                <div className="relative flex-1 sm:max-w-md">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search user name, email, or owned business..."
                    className="w-full border border-slate-300 rounded-md pl-9 pr-3 py-2 sm:py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
                <select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                  className="w-full sm:w-auto border border-slate-300 rounded-md px-3 py-2 sm:py-1.5 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="all">All Roles</option>
                  <option value="admin">Admins</option>
                  <option value="owner">Business Owners</option>
                </select>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden divide-y divide-slate-200">
                {filteredUsers.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No user accounts match the current filter.
                  </p>
                ) : (
                  filteredUsers.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    return (
                      <div key={u.id} className="p-4 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-slate-900 truncate">
                              {u.full_name}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono truncate">
                              {u.email}
                            </p>
                          </div>
                          <span
                            className={`text-[11px] font-medium px-2 py-0.5 rounded border shrink-0 ${
                              u.role === 'admin'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {u.role}
                          </span>
                        </div>

                        <p className="text-slate-600">
                          Businesses:{' '}
                          <span className="text-slate-800">
                            {u.business_count > 0 ? u.business_names.join(', ') : 'None'}
                          </span>
                        </p>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                            Joined {formatDate(u.created_at)}
                          </span>
                          {isSelf ? (
                            <span className="text-[11px] text-slate-400">Current session</span>
                          ) : (
                            <button
                              type="button"
                              disabled={updatingUserId === u.id}
                              onClick={() => handleToggleUserRole(u)}
                              className="px-3 py-1.5 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 font-medium disabled:opacity-50"
                            >
                              {u.role === 'admin' ? 'Set as Owner' : 'Promote to Admin'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Tablet & Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">Account Holder</th>
                      <th className="py-2.5 px-4">Role</th>
                      <th className="py-2.5 px-4">Businesses</th>
                      <th className="py-2.5 px-4">Joined</th>
                      <th className="py-2.5 px-4 text-right">Access Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-500">
                          No user accounts match the current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => {
                        const isSelf = u.id === currentUser.id;
                        return (
                          <tr key={u.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4">
                              <p className="font-medium text-slate-900">{u.full_name}</p>
                              <p className="text-[11px] text-slate-500 font-mono">{u.email}</p>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded border ${
                                  u.role === 'admin'
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {u.role}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {u.business_count > 0 ? u.business_names.join(', ') : 'None'}
                            </td>
                            <td className="py-3 px-4 text-slate-500 font-mono tabular-nums whitespace-nowrap">
                              {formatDate(u.created_at)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {isSelf ? (
                                <span className="text-[11px] text-slate-400">Current session</span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={updatingUserId === u.id}
                                  onClick={() => handleToggleUserRole(u)}
                                  className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100 font-medium disabled:opacity-50"
                                >
                                  {u.role === 'admin' ? 'Set as Owner' : 'Promote to Admin'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Complaint Moderation Modal */}
      {editingComplaint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/40">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-900">
                  Moderate Complaint · {editingComplaint.business_name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingComplaint.category_name} ·{' '}
                  {editingComplaint.source === 'google' ? 'Google Review' : 'QR Feedback'} ·{' '}
                  {formatDate(editingComplaint.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingComplaint(null)}
                className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700">
              {editingComplaint.description}
            </div>

            <form onSubmit={handleSaveComplaint} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={complaintDraft.status}
                    onChange={(e) =>
                      setComplaintDraft({ ...complaintDraft, status: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-md px-2.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="New">New</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Escalated">Escalated</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Severity</label>
                  <select
                    value={complaintDraft.severity}
                    onChange={(e) =>
                      setComplaintDraft({ ...complaintDraft, severity: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-md px-2.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Assigned Handler / Escalation Owner
                </label>
                <input
                  type="text"
                  value={complaintDraft.assigned_to}
                  onChange={(e) =>
                    setComplaintDraft({ ...complaintDraft, assigned_to: e.target.value })
                  }
                  placeholder="e.g., Trust & Safety Lead"
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Resolution / Audit Notes
                </label>
                <textarea
                  rows={3}
                  value={complaintDraft.resolution_notes}
                  onChange={(e) =>
                    setComplaintDraft({ ...complaintDraft, resolution_notes: e.target.value })
                  }
                  placeholder="Document admin review action or owner guidance..."
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingComplaint(null)}
                  className="w-full sm:w-auto px-3 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingComplaint}
                  className="w-full sm:w-auto px-4 py-2 text-xs font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50"
                >
                  {savingComplaint ? 'Saving...' : 'Save Moderation Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
