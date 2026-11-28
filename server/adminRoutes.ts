import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, Request, Response } from 'express';
import {
  AuthenticatedRequest,
  issueAccessToken,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  toUserResponse,
} from './auth.js';
import { db, uuid, User } from './store.js';

export const adminRouter = Router();

function safeCompareSecret(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getConfiguredPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function hasAnyAdminUser(): boolean {
  return Array.from(db.users.values()).some((u) => u.role === 'admin');
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Public bootstrap check — never leaks emails, user IDs, or secrets
adminRouter.get('/bootstrap-status', (_req: Request, res: Response) => {
  res.json({
    hasAdmin: hasAnyAdminUser(),
    passcodeConfigured: Boolean(getConfiguredPasscode()),
  });
});

// First-run atomic admin claim when no admin account or ADMIN_PASSCODE exists
adminRouter.post('/claim', async (req: Request, res: Response) => {
  if (hasAnyAdminUser() || Boolean(getConfiguredPasscode())) {
    res.status(409).json({
      detail: 'Admin access is already configured. Please sign in with your admin credentials.',
    });
    return;
  }

  const { full_name, email, password } = req.body ?? {};
  const trimmedName = String(full_name || '').trim();
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');

  if (trimmedName.length < 2) {
    res.status(400).json({ detail: 'Full name must be at least 2 characters.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    res.status(400).json({ detail: 'Please enter a valid admin email address.' });
    return;
  }
  if (rawPassword.length < 8) {
    res.status(400).json({ detail: 'Admin password must be at least 8 characters.' });
    return;
  }

  const existing = Array.from(db.users.values()).find((u) => u.email === normalizedEmail);
  if (existing) {
    res.status(400).json({
      detail: 'That email is already registered as a business account. Use a dedicated admin email.',
    });
    return;
  }

  const password_hash = await bcrypt.hash(rawPassword, 10);
  const adminUser: User = {
    id: uuid(),
    email: normalizedEmail,
    full_name: trimmedName,
    password_hash,
    role: 'admin',
    created_at: new Date().toISOString(),
  };

  db.users.set(adminUser.id, adminUser);

  const access_token = issueAccessToken(adminUser);
  setSessionCookie(req, res, access_token);

  res.status(201).json({
    access_token,
    user: toUserResponse(adminUser),
  });
});

// Admin sign-in (supports admin email/password OR configured ADMIN_PASSCODE)
adminRouter.post('/login', async (req: Request, res: Response) => {
  const { email, password, passcode } = req.body ?? {};
  const configuredPasscode = getConfiguredPasscode();

  if (passcode && configuredPasscode) {
    const providedPasscode = String(passcode);
    if (!safeCompareSecret(providedPasscode, configuredPasscode)) {
      res.status(401).json({ detail: 'Invalid admin passcode.' });
      return;
    }

    const requestedEmail = String(email || '').trim().toLowerCase();
    let adminUser = requestedEmail
      ? Array.from(db.users.values()).find((u) => u.email === requestedEmail && u.role === 'admin')
      : undefined;

    if (!adminUser) {
      adminUser = Array.from(db.users.values()).find((u) => u.role === 'admin');
    }

    if (!adminUser) {
      const adminEmail = (process.env.ADMIN_EMAIL || 'admin@localbiz.local').trim().toLowerCase();
      adminUser = {
        id: uuid(),
        email: adminEmail,
        full_name: 'Platform Administrator',
        password_hash: '',
        role: 'admin',
        created_at: new Date().toISOString(),
      };
      db.users.set(adminUser.id, adminUser);
    }

    const access_token = issueAccessToken(adminUser);
    setSessionCookie(req, res, access_token);
    res.json({
      access_token,
      user: toUserResponse(adminUser),
    });
    return;
  }

  if (!email || !password) {
    res.status(400).json({ detail: 'Admin email and password are required.' });
    return;
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const user = Array.from(db.users.values()).find((u) => u.email === normalizedEmail);
  if (!user || !user.password_hash) {
    res.status(401).json({ detail: 'Invalid admin credentials.' });
    return;
  }

  const ok = await bcrypt.compare(String(password), user.password_hash);
  if (!ok) {
    res.status(401).json({ detail: 'Invalid admin credentials.' });
    return;
  }

  if (user.role !== 'admin') {
    res.status(403).json({ detail: 'This account does not have administrator privileges.' });
    return;
  }

  const access_token = issueAccessToken(user);
  setSessionCookie(req, res, access_token);
  res.json({
    access_token,
    user: toUserResponse(user),
  });
});

// Strict RBAC gate for every operational admin endpoint below
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/overview', (_req: AuthenticatedRequest, res: Response) => {
  const users = Array.from(db.users.values());
  const businesses = Array.from(db.businesses.values());
  const reviews = Array.from(db.reviews.values());
  const complaints = Array.from(db.complaints.values());
  const incomes = Array.from(db.incomes.values());
  const expenses = Array.from(db.expenses.values());
  const partnerships = Array.from(db.partnerships.values());
  const referrals = Array.from(db.referrals.values());

  const totalRating = reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0);
  const avgRating = reviews.length ? Number((totalRating / reviews.length).toFixed(2)) : 0;

  const totalIncome = incomes.reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const openComplaints = complaints.filter((c) => c.status !== 'Resolved').length;
  const criticalComplaints = complaints.filter(
    (c) => c.severity === 'Critical' && c.status !== 'Resolved',
  ).length;
  const resolvedComplaints = complaints.filter((c) => c.status === 'Resolved').length;

  const activePartnerships = partnerships.filter((p) => p.status === 'Active').length;
  const pendingPartnerships = partnerships.filter((p) => p.status === 'Pending').length;
  const confirmedReferrals = referrals.filter((r) => r.status === 'Confirmed').length;
  const referralGmv = referrals
    .filter((r) => r.status === 'Confirmed')
    .reduce((sum, r) => sum + Number(r.transaction_amount || 0), 0);

  const catCountMap = new Map<string, number>();
  for (const b of businesses) {
    const catName = db.businessCategories.get(b.category_id)?.name || 'Other';
    catCountMap.set(catName, (catCountMap.get(catName) || 0) + 1);
  }
  const category_distribution = Array.from(catCountMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const severities = ['Critical', 'High', 'Medium', 'Low'];
  const complaint_severity_breakdown = severities.map((severity) => ({
    severity,
    count: complaints.filter((c) => c.severity === severity).length,
  }));

  const statuses = ['New', 'In Progress', 'Escalated', 'Resolved'];
  const complaint_status_breakdown = statuses.map((status) => ({
    status,
    count: complaints.filter((c) => c.status === status).length,
  }));

  const recent_complaints = [...complaints]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 8)
    .map((c) => ({
      id: c.id,
      business_id: c.business_id,
      business_name: db.businesses.get(c.business_id)?.name || 'Unknown Business',
      category_name: db.complaintCategories.get(c.category_id)?.name || 'General',
      severity: c.severity,
      status: c.status,
      source: c.source || 'qr',
      description: c.description,
      created_at: c.created_at,
    }));

  const recent_businesses = [...businesses]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 6)
    .map((b) => ({
      id: b.id,
      name: b.name,
      category_name: db.businessCategories.get(b.category_id)?.name || 'Other',
      owner_name: db.users.get(b.owner_id)?.full_name || 'Unknown Owner',
      google_connected: Boolean(b.google_place_id),
      created_at: b.created_at,
    }));

  res.json({
    stats: {
      total_users: users.length,
      admin_count: users.filter((u) => u.role === 'admin').length,
      owner_count: users.filter((u) => u.role !== 'admin').length,
      total_businesses: businesses.length,
      google_connected_businesses: businesses.filter((b) => Boolean(b.google_place_id)).length,
      total_reviews: reviews.length,
      google_reviews: reviews.filter((r) => r.source === 'google').length,
      qr_reviews: reviews.filter((r) => r.source !== 'google').length,
      avg_rating: avgRating,
      total_complaints: complaints.length,
      open_complaints: openComplaints,
      critical_complaints: criticalComplaints,
      resolved_complaints: resolvedComplaints,
      total_income: totalIncome,
      total_expenses: totalExpenses,
      net_platform_flow: totalIncome - totalExpenses,
      active_partnerships: activePartnerships,
      pending_partnerships: pendingPartnerships,
      total_referrals: referrals.length,
      confirmed_referrals: confirmedReferrals,
      referral_gmv: referralGmv,
    },
    category_distribution,
    complaint_severity_breakdown,
    complaint_status_breakdown,
    recent_complaints,
    recent_businesses,
  });
});

adminRouter.get('/businesses', (_req: AuthenticatedRequest, res: Response) => {
  const reviews = Array.from(db.reviews.values());
  const complaints = Array.from(db.complaints.values());
  const incomes = Array.from(db.incomes.values());
  const expenses = Array.from(db.expenses.values());

  const list = Array.from(db.businesses.values())
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((b) => {
      const owner = db.users.get(b.owner_id);
      const bizReviews = reviews.filter((r) => r.business_id === b.id);
      const bizComplaints = complaints.filter((c) => c.business_id === b.id);
      const bizIncome = incomes
        .filter((i) => i.business_id === b.id)
        .reduce((sum, i) => sum + Number(i.amount || 0), 0);
      const bizExpenses = expenses
        .filter((e) => e.business_id === b.id)
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);
      const avgRating = bizReviews.length
        ? Number(
            (
              bizReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / bizReviews.length
            ).toFixed(2),
          )
        : 0;

      return {
        id: b.id,
        name: b.name,
        category_id: b.category_id,
        category_name: db.businessCategories.get(b.category_id)?.name || 'Other',
        owner_id: b.owner_id,
        owner_name: owner?.full_name || 'Unknown',
        owner_email: owner?.email || '—',
        address: b.address,
        phone: b.phone,
        google_connected: Boolean(b.google_place_id),
        google_place_name: b.google_place_name,
        review_count: bizReviews.length,
        avg_rating: avgRating,
        total_complaints: bizComplaints.length,
        open_complaints: bizComplaints.filter((c) => c.status !== 'Resolved').length,
        total_income: bizIncome,
        total_expenses: bizExpenses,
        net_flow: bizIncome - bizExpenses,
        created_at: b.created_at,
      };
    });

  res.json(list);
});

adminRouter.delete('/businesses/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || '');
  const biz = db.businesses.get(id);
  if (!biz) {
    res.status(404).json({ detail: 'Business not found.' });
    return;
  }

  for (const [imgId, img] of db.businessImages.entries()) {
    if (img.business_id === id) db.businessImages.delete(imgId);
  }
  for (const [revId, rev] of db.reviews.entries()) {
    if (rev.business_id === id) db.reviews.delete(revId);
  }
  for (const [compId, comp] of db.complaints.entries()) {
    if (comp.business_id === id) db.complaints.delete(compId);
  }
  for (const [incId, inc] of db.incomes.entries()) {
    if (inc.business_id === id) db.incomes.delete(incId);
  }
  for (const [expId, exp] of db.expenses.entries()) {
    if (exp.business_id === id) db.expenses.delete(expId);
  }
  for (const [budId, bud] of db.budgets.entries()) {
    if (bud.business_id === id) db.budgets.delete(budId);
  }
  for (const [partId, part] of db.partnerships.entries()) {
    if (part.requester_id === id || part.recipient_id === id) {
      db.partnerships.delete(partId);
    }
  }
  for (const [refId, ref] of db.referrals.entries()) {
    if (ref.referring_business_id === id || ref.receiving_business_id === id) {
      db.referrals.delete(refId);
    }
  }
  for (const [catId, cat] of db.complaintCategories.entries()) {
    if (cat.business_id === id) db.complaintCategories.delete(catId);
  }
  for (const [catId, cat] of db.expenseCategories.entries()) {
    if (cat.business_id === id) db.expenseCategories.delete(catId);
  }

  db.businesses.delete(id);
  res.json({ ok: true, deleted_id: id });
});

adminRouter.get('/users', (_req: AuthenticatedRequest, res: Response) => {
  const businesses = Array.from(db.businesses.values());
  const safeUsers = Array.from(db.users.values())
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((u) => {
      const owned = businesses.filter((b) => b.owner_id === u.id);
      return {
        id: u.id,
        email: u.email,
        full_name: u.full_name,
        role: u.role,
        created_at: u.created_at,
        business_count: owned.length,
        business_names: owned.map((b) => b.name),
      };
    });

  res.json(safeUsers);
});

adminRouter.put('/users/:id/role', (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || '');
  const { role } = req.body ?? {};
  const nextRole = String(role || '').trim().toLowerCase();

  if (!['owner', 'admin'].includes(nextRole)) {
    res.status(400).json({ detail: 'Role must be either "owner" or "admin".' });
    return;
  }

  const target = db.users.get(id);
  if (!target) {
    res.status(404).json({ detail: 'User account not found.' });
    return;
  }

  if (target.id === req.user!.id && nextRole !== 'admin') {
    res.status(400).json({ detail: 'You cannot demote your own active admin session.' });
    return;
  }

  if (target.role === 'admin' && nextRole !== 'admin') {
    const adminCount = Array.from(db.users.values()).filter((u) => u.role === 'admin').length;
    if (adminCount <= 1) {
      res.status(400).json({ detail: 'At least one platform administrator must remain active.' });
      return;
    }
  }

  const updated: User = { ...target, role: nextRole };
  db.users.set(updated.id, updated);
  res.json(toUserResponse(updated));
});

adminRouter.get('/complaints', (_req: AuthenticatedRequest, res: Response) => {
  const list = Array.from(db.complaints.values())
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((c) => {
      const biz = db.businesses.get(c.business_id);
      const cat = db.complaintCategories.get(c.category_id);
      const rev = db.reviews.get(c.review_id);
      return {
        ...c,
        business_name: biz?.name || 'Unknown Business',
        category_name: cat?.name || 'General',
        group_name: cat?.group_name || 'Business',
        customer_name: c.author_name || rev?.customer_name || 'Anonymous',
        rating: rev?.rating ?? null,
        source: c.source || rev?.source || 'qr',
      };
    });

  res.json(list);
});

adminRouter.put('/complaints/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || '');
  const existing = db.complaints.get(id);
  if (!existing) {
    res.status(404).json({ detail: 'Complaint record not found.' });
    return;
  }

  const { status, severity, assigned_to, resolution_notes } = req.body ?? {};
  const allowedStatuses = ['New', 'In Progress', 'Escalated', 'Resolved'];
  const allowedSeverities = ['Low', 'Medium', 'High', 'Critical'];

  if (status !== undefined && !allowedStatuses.includes(String(status))) {
    res.status(400).json({ detail: 'Invalid complaint status.' });
    return;
  }
  if (severity !== undefined && !allowedSeverities.includes(String(severity))) {
    res.status(400).json({ detail: 'Invalid complaint severity.' });
    return;
  }

  const nextStatus = status !== undefined ? String(status) : existing.status;
  const nextSeverity = severity !== undefined ? String(severity) : existing.severity;

  const updated = {
    ...existing,
    status: nextStatus,
    severity: nextSeverity,
    assigned_to: assigned_to !== undefined ? (String(assigned_to).trim() || null) : existing.assigned_to,
    resolution_notes:
      resolution_notes !== undefined
        ? String(resolution_notes).trim() || null
        : existing.resolution_notes,
    resolved_at:
      nextStatus === 'Resolved'
        ? existing.resolved_at || new Date().toISOString()
        : null,
  };

  db.complaints.set(updated.id, updated);

  if (
    (nextStatus === 'Escalated' && existing.status !== 'Escalated') ||
    (nextSeverity === 'Critical' && existing.severity !== 'Critical')
  ) {
    const biz = db.businesses.get(updated.business_id);
    if (biz) {
      const notifId = uuid();
      db.notifications.set(notifId, {
        id: notifId,
        user_id: biz.owner_id,
        title: `Platform Admin ${nextStatus === 'Escalated' ? 'Escalated' : 'Flagged Critical'} Complaint`,
        message: `${biz.name}: ${updated.description.slice(0, 120)}`,
        is_read: false,
        created_at: new Date().toISOString(),
      });
    }
  }

  res.json(updated);
});

adminRouter.get('/partnerships', (_req: AuthenticatedRequest, res: Response) => {
  const referrals = Array.from(db.referrals.values());
  const list = Array.from(db.partnerships.values())
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((p) => {
      const reqBiz = db.businesses.get(p.requester_id);
      const recBiz = db.businesses.get(p.recipient_id);
      const linkedReferrals = referrals.filter((r) => r.partnership_id === p.id);
      const confirmed = linkedReferrals.filter((r) => r.status === 'Confirmed');
      const volume = confirmed.reduce((sum, r) => sum + Number(r.transaction_amount || 0), 0);

      return {
        ...p,
        requester_name: reqBiz?.name || 'Removed Business',
        recipient_name: recBiz?.name || 'Removed Business',
        requester_category: reqBiz
          ? db.businessCategories.get(reqBiz.category_id)?.name || 'Other'
          : 'Other',
        recipient_category: recBiz
          ? db.businessCategories.get(recBiz.category_id)?.name || 'Other'
          : 'Other',
        referral_count: linkedReferrals.length,
        confirmed_referral_count: confirmed.length,
        referral_volume: volume,
      };
    });

  res.json(list);
});

adminRouter.put('/partnerships/:id/status', (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || '');
  const existing = db.partnerships.get(id);
  if (!existing) {
    res.status(404).json({ detail: 'Partnership not found.' });
    return;
  }

  const { status } = req.body ?? {};
  const allowed = ['Active', 'Pending', 'Suspended', 'Terminated', 'Rejected'];
  if (!allowed.includes(String(status))) {
    res.status(400).json({ detail: 'Invalid partnership status.' });
    return;
  }

  const updated = { ...existing, status: String(status) };
  db.partnerships.set(updated.id, updated);
  res.json(updated);
});

adminRouter.get('/categories', (_req: AuthenticatedRequest, res: Response) => {
  const businesses = Array.from(db.businesses.values());
  const complaints = Array.from(db.complaints.values());
  const expenses = Array.from(db.expenses.values());

  const business_categories = Array.from(db.businessCategories.values())
    .map((c) => ({
      ...c,
      usage_count: businesses.filter((b) => b.category_id === c.id).length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const complaint_categories = Array.from(db.complaintCategories.values())
    .filter((c) => c.business_id === null)
    .map((c) => ({
      ...c,
      usage_count: complaints.filter((comp) => comp.category_id === c.id).length,
    }))
    .sort((a, b) => a.group_name.localeCompare(b.group_name) || a.name.localeCompare(b.name));

  const expense_categories = Array.from(db.expenseCategories.values())
    .filter((c) => c.business_id === null)
    .map((c) => ({
      ...c,
      usage_count: expenses.filter((exp) => exp.category_id === c.id).length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  res.json({
    business_categories,
    complaint_categories,
    expense_categories,
  });
});

adminRouter.post('/categories', (req: AuthenticatedRequest, res: Response) => {
  const { type, name, group_name } = req.body ?? {};
  const trimmedName = String(name || '').trim();
  if (!trimmedName || trimmedName.length < 2) {
    res.status(400).json({ detail: 'Category name must be at least 2 characters.' });
    return;
  }

  if (type === 'business') {
    const slug = slugify(trimmedName);
    if (!slug) {
      res.status(400).json({ detail: 'Category name must include alphanumeric characters.' });
      return;
    }
    const exists = Array.from(db.businessCategories.values()).some(
      (c) => c.slug === slug || c.name.toLowerCase() === trimmedName.toLowerCase(),
    );
    if (exists) {
      res.status(409).json({ detail: 'Business category already exists.' });
      return;
    }
    const item = { id: uuid(), name: trimmedName, slug };
    db.businessCategories.set(item.id, item);
    res.status(201).json(item);
    return;
  }

  if (type === 'complaint') {
    const group = String(group_name || 'Business').trim();
    const allowedGroups = ['Business', 'Logistics', 'Behavior'];
    if (!allowedGroups.includes(group)) {
      res.status(400).json({ detail: 'Complaint group must be Business, Logistics, or Behavior.' });
      return;
    }
    const exists = Array.from(db.complaintCategories.values()).some(
      (c) =>
        c.business_id === null &&
        c.group_name === group &&
        c.name.toLowerCase() === trimmedName.toLowerCase(),
    );
    if (exists) {
      res.status(409).json({ detail: 'Complaint category already exists in this group.' });
      return;
    }
    const item = { id: uuid(), group_name: group, name: trimmedName, business_id: null };
    db.complaintCategories.set(item.id, item);
    res.status(201).json(item);
    return;
  }

  if (type === 'expense') {
    const exists = Array.from(db.expenseCategories.values()).some(
      (c) => c.business_id === null && c.name.toLowerCase() === trimmedName.toLowerCase(),
    );
    if (exists) {
      res.status(409).json({ detail: 'Global expense category already exists.' });
      return;
    }
    const item = { id: uuid(), name: trimmedName, business_id: null };
    db.expenseCategories.set(item.id, item);
    res.status(201).json(item);
    return;
  }

  res.status(400).json({ detail: 'Invalid category type. Use business, complaint, or expense.' });
});

adminRouter.delete('/categories/:type/:id', (req: AuthenticatedRequest, res: Response) => {
  const type = String(req.params.type || '');
  const id = String(req.params.id || '');

  if (type === 'business') {
    const cat = db.businessCategories.get(id);
    if (!cat) {
      res.status(404).json({ detail: 'Business category not found.' });
      return;
    }
    const inUse = Array.from(db.businesses.values()).filter((b) => b.category_id === id).length;
    if (inUse > 0) {
      res.status(409).json({
        detail: `Cannot delete "${cat.name}" while ${inUse} business(es) use this category.`,
      });
      return;
    }
    db.businessCategories.delete(id);
    res.json({ ok: true });
    return;
  }

  if (type === 'complaint') {
    const cat = db.complaintCategories.get(id);
    if (!cat || cat.business_id !== null) {
      res.status(404).json({ detail: 'Global complaint category not found.' });
      return;
    }
    const inUse = Array.from(db.complaints.values()).filter((c) => c.category_id === id).length;
    if (inUse > 0) {
      res.status(409).json({
        detail: `Cannot delete "${cat.name}" while ${inUse} complaint(s) reference it.`,
      });
      return;
    }
    db.complaintCategories.delete(id);
    res.json({ ok: true });
    return;
  }

  if (type === 'expense') {
    const cat = db.expenseCategories.get(id);
    if (!cat || cat.business_id !== null) {
      res.status(404).json({ detail: 'Global expense category not found.' });
      return;
    }
    const inUse = Array.from(db.expenses.values()).filter((e) => e.category_id === id).length;
    if (inUse > 0) {
      res.status(409).json({
        detail: `Cannot delete "${cat.name}" while ${inUse} expense entry(s) reference it.`,
      });
      return;
    }
    db.expenseCategories.delete(id);
    res.json({ ok: true });
    return;
  }

  res.status(400).json({ detail: 'Invalid category type.' });
});
