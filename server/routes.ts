import { Router, Request, Response } from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import { db, uuid, Business, CategoryBudgetLimit } from './store.js';
import { requireAuth, AuthenticatedRequest } from './auth.js';

import {
  classifyFeedback,
  extractAppreciatedFeatures,
  generateFinancialInsights,
  classifyFeedbackWithGemini,
  analyzeFeedbackBatchWithGemini,
  draftComplaintResolutionWithGemini,
  adviseFinancialsWithGemini,
  suggestPartnershipsWithGemini,
  isGeminiConfigured,
  GEMINI_MODEL,
  GeminiConfigError,
  GeminiApiError,
} from './ai.js';
import {
  searchGooglePlaces,
  fetchGooglePlaceReviews,
  GooglePlacesQuotaError,
  GooglePlacesConfigError,
} from './googlePlaces.js';
import { isSerpApiConfigured, searchNearbyPlaces, SerpApiQuotaError } from './serpapi.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image uploads are allowed'));
  },
});

export const apiRouter = Router();

// In-memory rate limit & duplicate guard for public review submissions
const reviewRateMap = new Map<string, number[]>();
const recentReviewFingerprints = new Map<string, number>();

function getOwnerBusiness(userId: string): Business | null {
  return Array.from(db.businesses.values()).find((b) => b.owner_id === userId) ?? null;
}

function formatBusiness(biz: Business) {
  const category = db.businessCategories.get(biz.category_id) ?? null;
  const images = Array.from(db.businessImages.values())
    .filter((img) => img.business_id === biz.id)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(({ id, image_url, sort_order }) => ({ id, image_url, sort_order }));

  return {
    id: biz.id,
    owner_id: biz.owner_id,
    category_id: biz.category_id,
    category,
    name: biz.name,
    description: biz.description,
    address: biz.address,
    latitude: biz.latitude,
    longitude: biz.longitude,
    phone: biz.phone,
    opening_hours: biz.opening_hours,
    products_services: biz.products_services,
    budget_alert_threshold: biz.budget_alert_threshold,
    logo_url: biz.logo_url,
    google_place_id: biz.google_place_id,
    google_place_name: biz.google_place_name,
    google_maps_uri: biz.google_maps_uri,
    google_reviews_uri: biz.google_reviews_uri,
    google_write_review_uri: biz.google_write_review_uri,
    google_last_synced_at: biz.google_last_synced_at,
    images,
    created_at: biz.created_at,
  };
}

function getBaseUrl(req: Request): string {
  const configured = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (configured && !/^https?:\/\/localhost:(5173|3000)$/i.test(configured)) {
    return configured;
  }
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
  if (origin) return origin;
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371.0;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const p1 = toRad(lat1);
  const p2 = toRad(lat2);
  const dp = toRad(lat2 - lat1);
  const dl = toRad(lon2 - lon1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return Math.round(2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}

function getIsoWeek(dateStr: string): string {
  const d = new Date(dateStr);
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((utc.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function parseProductsServices(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((s) => String(s).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    return raw
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

// Health
apiRouter.get('/health', (_req: Request, res: Response) => {
  // Public endpoint: report liveness only, not which services or models are configured.
  res.json({ status: 'ok' });
});

// Dashboard Overview
apiRouter.get('/dashboard/overview', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const today = new Date();
  const curMonth = today.getMonth() + 1;
  const curYear = today.getFullYear();

  const bizReviews = Array.from(db.reviews.values()).filter((r) => r.business_id === biz.id);
  const total_reviews = bizReviews.length;
  const avg_rating = total_reviews
    ? Math.round((bizReviews.reduce((s, r) => s + r.rating, 0) / total_reviews) * 100) / 100
    : 0.0;

  const bizComplaints = Array.from(db.complaints.values()).filter((c) => c.business_id === biz.id);
  const total_complaints = bizComplaints.length;
  const critical_complaints = bizComplaints.filter(
    (c) => c.severity === 'Critical' && c.status !== 'Resolved' && c.status !== 'Closed',
  ).length;

  const isCurMonth = (dateStr: string) => {
    const [y, m] = dateStr.split('-').map(Number);
    return y === curYear && m === curMonth;
  };

  const monthly_income = Array.from(db.incomes.values())
    .filter((i) => i.business_id === biz.id && isCurMonth(i.record_date))
    .reduce((s, i) => s + i.amount, 0);

  const monthly_expenses = Array.from(db.expenses.values())
    .filter((e) => e.business_id === biz.id && isCurMonth(e.record_date))
    .reduce((s, e) => s + e.amount, 0);

  const budget = Array.from(db.budgets.values()).find(
    (b) => b.business_id === biz.id && b.month === curMonth && b.year === curYear,
  );
  const remaining_budget = budget ? Math.round((budget.total_budget - monthly_expenses) * 100) / 100 : null;

  const active_partnerships = Array.from(db.partnerships.values()).filter(
    (p) => p.status === 'Active' && (p.requester_id === biz.id || p.recipient_id === biz.id),
  ).length;

  const total_referrals = Array.from(db.referrals.values()).filter(
    (r) => r.referring_business_id === biz.id || r.receiving_business_id === biz.id,
  ).length;

  res.json({
    business_name: biz.name,
    total_reviews,
    avg_rating,
    total_complaints,
    critical_complaints,
    monthly_income: Math.round(monthly_income * 100) / 100,
    monthly_expenses: Math.round(monthly_expenses * 100) / 100,
    net_profit: Math.round((monthly_income - monthly_expenses) * 100) / 100,
    remaining_budget,
    active_partnerships,
    total_referrals,
  });
});

// Businesses
apiRouter.get('/businesses/categories', (_req: Request, res: Response) => {
  const cats = Array.from(db.businessCategories.values()).sort((a, b) => a.name.localeCompare(b.name));
  res.json(cats);
});

apiRouter.post('/businesses', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const existing = getOwnerBusiness(req.user!.id);
  if (existing) {
    res.status(400).json({ detail: 'Business profile already exists' });
    return;
  }

  const {
    name,
    category_id,
    description,
    address,
    latitude,
    longitude,
    phone,
    opening_hours,
    products_services,
    budget_alert_threshold,
  } = req.body ?? {};

  if (!name || !category_id) {
    res.status(400).json({ detail: 'Name and category are required' });
    return;
  }

  const cat = db.businessCategories.get(category_id);
  if (!cat) {
    res.status(404).json({ detail: 'Category not found' });
    return;
  }

  const id = uuid();
  const qr_url = `${getBaseUrl(req)}/biz/${id}`;
  const latNum = latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : null;
  const lngNum = longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : null;

  const biz: Business = {
    id,
    owner_id: req.user!.id,
    category_id,
    name: String(name).trim(),
    description: description ?? null,
    address: address ?? null,
    latitude: latNum !== null && !Number.isNaN(latNum) ? latNum : null,
    longitude: lngNum !== null && !Number.isNaN(lngNum) ? lngNum : null,
    phone: phone ?? null,
    opening_hours: opening_hours ?? null,
    products_services: parseProductsServices(products_services),
    budget_alert_threshold: budget_alert_threshold ? Number(budget_alert_threshold) : 80,
    logo_url: null,
    qr_url,
    google_place_id: null,
    google_place_name: null,
    google_maps_uri: null,
    google_reviews_uri: null,
    google_write_review_uri: null,
    google_last_synced_at: null,
    created_at: new Date().toISOString(),
  };
  db.businesses.set(id, biz);
  res.status(201).json(formatBusiness(biz));
});

apiRouter.get('/businesses/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }
  res.json(formatBusiness(biz));
});

apiRouter.put('/businesses/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const updates = req.body ?? {};
  if (updates.category_id && !db.businessCategories.has(updates.category_id)) {
    res.status(404).json({ detail: 'Category not found' });
    return;
  }

  const textFields = ['name', 'category_id', 'description', 'address', 'phone', 'opening_hours'] as const;
  for (const key of textFields) {
    if (updates[key] !== undefined) {
      (biz as unknown as Record<string, unknown>)[key] = updates[key];
    }
  }
  if (updates.latitude !== undefined) {
    biz.latitude = updates.latitude === null || updates.latitude === '' ? null : Number(updates.latitude);
  }
  if (updates.longitude !== undefined) {
    biz.longitude = updates.longitude === null || updates.longitude === '' ? null : Number(updates.longitude);
  }
  if (updates.products_services !== undefined) {
    biz.products_services = parseProductsServices(updates.products_services);
  }
  if (updates.budget_alert_threshold !== undefined) {
    const t = Number(updates.budget_alert_threshold);
    if (!Number.isNaN(t) && t >= 10 && t <= 100) {
      biz.budget_alert_threshold = t;
    }
  }

  db.businesses.set(biz.id, biz);
  res.json(formatBusiness(biz));
});

apiRouter.post('/businesses/me/images', requireAuth, upload.single('file'), (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  if (!req.file) {
    res.status(400).json({ detail: 'No image file provided' });
    return;
  }

  const isLogo = req.query.is_logo === 'true';
  const mime = req.file.mimetype || 'image/png';
  const publicUrl = `data:${mime};base64,${req.file.buffer.toString('base64')}`;

  if (isLogo) {
    biz.logo_url = publicUrl;
    db.businesses.set(biz.id, biz);
  }

  const existingCount = Array.from(db.businessImages.values()).filter((i) => i.business_id === biz.id).length;
  const img = {
    id: uuid(),
    business_id: biz.id,
    image_url: publicUrl,
    sort_order: existingCount,
  };
  db.businessImages.set(img.id, img);
  res.status(201).json({ id: img.id, image_url: img.image_url, sort_order: img.sort_order });
});

apiRouter.get('/businesses/me/qr', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const qr_url = `${getBaseUrl(req)}/biz/${biz.id}`;
  biz.qr_url = qr_url;
  db.businesses.set(biz.id, biz);
  const qr_base64 = await QRCode.toDataURL(qr_url, { width: 320, margin: 2 });
  res.json({ business_id: biz.id, qr_url, qr_base64 });
});

apiRouter.get('/businesses/me/qr/download', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const qr_url = `${getBaseUrl(req)}/biz/${biz.id}`;
  const buffer = await QRCode.toBuffer(qr_url, { type: 'png', width: 400, margin: 2 });
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Content-Disposition', `attachment; filename="${biz.name.replace(/[^a-zA-Z0-9_-]/g, '_')}-qr.png"`);
  res.send(buffer);
});

// Google Business & Reviews Integration (Places API New)
apiRouter.get('/businesses/me/google-search', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Create your business profile first' });
    return;
  }

  const rawQuery = typeof req.query.query === 'string' ? req.query.query.trim() : '';
  const query = rawQuery || [biz.name, biz.address].filter(Boolean).join(' ');
  if (query.length < 2) {
    res.status(400).json({ detail: 'Please enter a business name or address to search' });
    return;
  }

  try {
    const places = await searchGooglePlaces(query);
    res.json({ places });
  } catch (err) {
    if (err instanceof GooglePlacesQuotaError) {
      res.status(429).json({ detail: err.message, quota_exceeded: true, source: 'gmp' });
      return;
    }
    if (err instanceof GooglePlacesConfigError) {
      res.status(503).json({ detail: err.message });
      return;
    }
    console.error('Google Places search failed:', err instanceof Error ? err.message : err);
    res.status(502).json({ detail: 'Google Places search failed. Please try again later.' });
  }
});

apiRouter.post('/businesses/me/google-link', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Create your business profile first' });
    return;
  }

  const { place_id, name, google_maps_uri, reviews_uri, write_a_review_uri } = req.body ?? {};
  if (!place_id) {
    biz.google_place_id = null;
    biz.google_place_name = null;
    biz.google_maps_uri = null;
    biz.google_reviews_uri = null;
    biz.google_write_review_uri = null;
    biz.google_last_synced_at = null;
    db.businesses.set(biz.id, biz);
    res.json(formatBusiness(biz));
    return;
  }

  const sanitizedId = String(place_id).trim();
  if (!/^[A-Za-z0-9_-]{8,200}$/.test(sanitizedId)) {
    res.status(400).json({ detail: 'Invalid Google Place ID' });
    return;
  }

  const safeUri = (u: unknown): string | null => {
    if (typeof u !== 'string' || !u.trim()) return null;
    try {
      const parsed = new URL(u.trim());
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      return null;
    }
    return null;
  };

  biz.google_place_id = sanitizedId;
  biz.google_place_name = name ? String(name).trim() : biz.name;
  biz.google_maps_uri = safeUri(google_maps_uri);
  biz.google_reviews_uri = safeUri(reviews_uri);
  biz.google_write_review_uri = safeUri(write_a_review_uri);
  db.businesses.set(biz.id, biz);

  res.json(formatBusiness(biz));
});

apiRouter.post('/businesses/me/google-sync', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Create your business profile first' });
    return;
  }

  const targetPlaceId = typeof req.body?.place_id === 'string' && req.body.place_id.trim()
    ? req.body.place_id.trim()
    : biz.google_place_id;

  if (!targetPlaceId) {
    res.status(400).json({ detail: 'Link your Google Business Place ID first in My Business Profile' });
    return;
  }

  try {
    const details = await fetchGooglePlaceReviews(targetPlaceId);
    biz.google_place_id = details.place_id;
    if (details.name) biz.google_place_name = details.name;
    if (details.google_maps_uri) biz.google_maps_uri = details.google_maps_uri;
    if (details.reviews_uri) biz.google_reviews_uri = details.reviews_uri;
    if (details.write_a_review_uri) biz.google_write_review_uri = details.write_a_review_uri;

    const existingExternalIds = new Set(
      Array.from(db.reviews.values())
        .filter((r) => r.business_id === biz.id && r.external_id)
        .map((r) => r.external_id!),
    );

    const availableCats = Array.from(db.complaintCategories.values()).filter(
      (c) => c.business_id === null || c.business_id === biz.id,
    );

    const bizCategoryName = db.businessCategories.get(biz.category_id)?.name ?? 'Local Business';
    const useGemini = isGeminiConfigured();

    let newReviewsImported = 0;
    let newComplaintsCreated = 0;

    for (const gr of details.reviews) {
      if (existingExternalIds.has(gr.external_id)) continue;

      const reviewText =
        gr.text || (gr.rating <= 2 ? `Low ${gr.rating}-star Google review without written comment.` : `${gr.rating}-star rating on Google Maps.`);
      let aiResult: {
        feedback_type: string;
        sentiment: string;
        complaint_category: string | null;
        severity: string | null;
        severity_reason: string | null;
      };
      if (useGemini) {
        try {
          aiResult = await classifyFeedbackWithGemini({
            text: reviewText,
            rating: gr.rating,
            businessName: biz.name,
            businessCategory: bizCategoryName,
            complaintCategories: availableCats,
          });
        } catch (err) {
          console.warn('Gemini classification failed during Google review sync:', err instanceof Error ? err.message : err);
          aiResult = classifyFeedback(reviewText, gr.rating);
        }
      } else {
        aiResult = classifyFeedback(reviewText, gr.rating);
      }

      const review = {
        id: uuid(),
        business_id: biz.id,
        rating: gr.rating,
        content: reviewText,
        focus_area: 'Google Review',
        feedback_type: aiResult.feedback_type,
        sentiment: aiResult.sentiment,
        customer_name: gr.author_name || 'Google Reviewer',
        source: 'google' as const,
        external_id: gr.external_id,
        author_uri: gr.author_uri,
        author_photo_uri: gr.author_photo_uri,
        review_uri: gr.review_uri,
        relative_time: gr.relative_time,
        created_at: gr.publish_time,
      };
      db.reviews.set(review.id, review);
      existingExternalIds.add(gr.external_id);
      newReviewsImported += 1;

      if (aiResult.complaint_category || gr.rating <= 2) {
        const cat =
          (aiResult.complaint_category
            ? availableCats.find((c) => c.name === aiResult.complaint_category)
            : null) ??
          availableCats.find((c) => c.name === 'Poor customer service') ??
          availableCats[0];

        const severity = aiResult.severity ?? (gr.rating === 1 ? 'High' : 'Low');
        const severityReason =
          aiResult.severity_reason ??
          'Imported from a low-rating Google Maps review and flagged for owner follow-up.';

        const complaint = {
          id: uuid(),
          review_id: review.id,
          business_id: biz.id,
          category_id: cat.id,
          description: review.content,
          severity,
          severity_reason: severityReason,
          status: 'New',
          assigned_to: null,
          resolution_notes: null,
          source: 'google' as const,
          author_name: review.customer_name,
          review_uri: gr.review_uri,
          created_at: gr.publish_time,
          resolved_at: null,
        };
        db.complaints.set(complaint.id, complaint);
        newComplaintsCreated += 1;

        if (complaint.severity === 'High' || complaint.severity === 'Critical') {
          const nid = uuid();
          db.notifications.set(nid, {
            id: nid,
            user_id: biz.owner_id,
            title: `${complaint.severity} Google Review Complaint`,
            message: `[${cat.name}] ${review.content.slice(0, 140)}`,
            is_read: false,
            created_at: new Date().toISOString(),
          });
        }
      }
    }

    biz.google_last_synced_at = new Date().toISOString();
    db.businesses.set(biz.id, biz);

    res.json({
      place_id: biz.google_place_id,
      place_name: biz.google_place_name,
      google_rating: details.rating,
      google_review_count: details.user_rating_count,
      reviews_uri: biz.google_reviews_uri,
      write_a_review_uri: biz.google_write_review_uri,
      synced_reviews: details.reviews.length,
      new_reviews_imported: newReviewsImported,
      new_complaints_created: newComplaintsCreated,
      last_synced_at: biz.google_last_synced_at,
    });
  } catch (err) {
    if (err instanceof GooglePlacesQuotaError) {
      res.status(429).json({ detail: err.message, quota_exceeded: true, source: 'gmp' });
      return;
    }
    if (err instanceof GooglePlacesConfigError) {
      res.status(503).json({ detail: err.message });
      return;
    }
    console.error('Google Reviews sync failed:', err instanceof Error ? err.message : err);
    res.status(502).json({ detail: 'Google Reviews sync failed. Please try again later.' });
  }
});

// Public Discovery & Business Pages
apiRouter.get('/public/discover', (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const categoryId = typeof req.query.category_id === 'string' ? req.query.category_id : '';
  const lat = req.query.lat !== undefined ? Number(req.query.lat) : null;
  const lng = req.query.lng !== undefined ? Number(req.query.lng) : null;
  const maxKm = req.query.max_km !== undefined ? Number(req.query.max_km) : null;
  const minRating = req.query.min_rating !== undefined ? Number(req.query.min_rating) : null;

  let businesses = Array.from(db.businesses.values());
  if (categoryId) {
    businesses = businesses.filter((b) => b.category_id === categoryId);
  }
  if (q) {
    businesses = businesses.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        (b.description && b.description.toLowerCase().includes(q)) ||
        (b.address && b.address.toLowerCase().includes(q)) ||
        b.products_services.some((ps) => ps.toLowerCase().includes(q)),
    );
  }

  const items = [];
  for (const b of businesses) {
    const revs = Array.from(db.reviews.values()).filter((r) => r.business_id === b.id);
    const cnt = revs.length;
    const avg = cnt ? revs.reduce((s, r) => s + r.rating, 0) / cnt : 0;

    if (minRating !== null && !Number.isNaN(minRating) && avg < minRating) {
      continue;
    }

    let dist: number | null = null;
    if (lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng) && b.latitude !== null && b.longitude !== null) {
      dist = haversineKm(lat, lng, b.latitude, b.longitude);
      if (maxKm !== null && !Number.isNaN(maxKm) && dist > maxKm) {
        continue;
      }
    }

    const cat = db.businessCategories.get(b.category_id);
    items.push({
      id: b.id,
      name: b.name,
      description: b.description,
      address: b.address,
      logo_url: b.logo_url,
      category_id: b.category_id,
      category_name: cat?.name ?? null,
      avg_rating: Math.round(avg * 100) / 100,
      review_count: cnt,
      distance_km: dist,
    });
  }

  if (lat !== null && lng !== null) {
    items.sort((a, b) => {
      if ((a.distance_km === null) !== (b.distance_km === null)) {
        return a.distance_km === null ? 1 : -1;
      }
      if ((a.distance_km ?? 0) !== (b.distance_km ?? 0)) {
        return (a.distance_km ?? 0) - (b.distance_km ?? 0);
      }
      return b.avg_rating - a.avg_rating;
    });
  } else {
    items.sort((a, b) => b.avg_rating - a.avg_rating || b.review_count - a.review_count);
  }

  res.json(items);
});

// Real nearby businesses from Google Maps (via SerpAPI). Cached results do not
// count against the limit; each visitor gets 15 fresh searches per hour.
const nearbyRateMap = new Map<string, number[]>();
apiRouter.get('/public/nearby', async (req: Request, res: Response) => {
  if (!isSerpApiConfigured()) {
    res.json({ configured: false, results: [] });
    return;
  }

  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const lat = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
  const lng = req.query.lng !== undefined ? Number(req.query.lng) : NaN;
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

  if (!q && !hasCoords) {
    res.status(400).json({ detail: 'Enter a search term or share your location.' });
    return;
  }

  const ip = req.ip || 'unknown';
  const now = Date.now();
  const recent = (nearbyRateMap.get(ip) ?? []).filter((t) => now - t < 60 * 60_000);
  if (recent.length >= 15) {
    res.status(429).json({ detail: 'Too many nearby searches. Please wait a while and try again.' });
    return;
  }
  recent.push(now);
  nearbyRateMap.set(ip, recent);

  try {
    const results = await searchNearbyPlaces({
      query: q || 'shops',
      lat: hasCoords ? lat : null,
      lng: hasCoords ? lng : null,
    });
    res.json({ configured: true, results });
  } catch (err) {
    if (err instanceof SerpApiQuotaError) {
      res.status(429).json({ detail: err.message });
      return;
    }
    console.error('Nearby search failed:', err instanceof Error ? err.message : err);
    res.status(502).json({ detail: 'Nearby search is unavailable right now. Please try again later.' });
  }
});

apiRouter.get('/public/business/:business_id', (req: Request, res: Response) => {
  const biz = db.businesses.get(String(req.params.business_id));
  if (!biz) {
    res.status(404).json({ detail: 'Business not found' });
    return;
  }

  const revs = Array.from(db.reviews.values())
    .filter((r) => r.business_id === biz.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const review_count = revs.length;
  const avg_rating = review_count
    ? Math.round((revs.reduce((s, r) => s + r.rating, 0) / review_count) * 100) / 100
    : 0.0;

  const recent_reviews = revs.slice(0, 10).map((r) => ({
    id: r.id,
    rating: r.rating,
    content: r.content,
    focus_area: r.focus_area,
    feedback_type: r.feedback_type,
    sentiment: r.sentiment,
    customer_name: r.customer_name,
    created_at: r.created_at,
  }));

  const activePartnerships = Array.from(db.partnerships.values()).filter(
    (p) => p.status === 'Active' && (p.requester_id === biz.id || p.recipient_id === biz.id),
  );

  const recommended_partners = activePartnerships
    .map((p) => {
      const otherId = p.requester_id === biz.id ? p.recipient_id : p.requester_id;
      const other = db.businesses.get(otherId);
      if (!other) return null;
      const cat = db.businessCategories.get(other.category_id);
      return {
        id: other.id,
        partnership_id: p.id,
        name: other.name,
        category_name: cat?.name ?? null,
        address: other.address,
        logo_url: other.logo_url,
        reward_terms: p.reward_terms,
      };
    })
    .filter(Boolean);

  const similar_businesses = Array.from(db.businesses.values())
    .filter((other) => other.id !== biz.id)
    .slice(0, 3)
    .map((other) => {
      const oRevs = Array.from(db.reviews.values()).filter((r) => r.business_id === other.id);
      const oAvg = oRevs.length ? Math.round((oRevs.reduce((s, r) => s + r.rating, 0) / oRevs.length) * 100) / 100 : 0;
      return {
        id: other.id,
        name: other.name,
        category_name: db.businessCategories.get(other.category_id)?.name ?? null,
        address: other.address,
        avg_rating: oAvg,
        review_count: oRevs.length,
      };
    });

  const formatted = formatBusiness(biz);
  res.json({
    id: formatted.id,
    name: formatted.name,
    description: formatted.description,
    address: formatted.address,
    latitude: formatted.latitude,
    longitude: formatted.longitude,
    phone: formatted.phone,
    opening_hours: formatted.opening_hours,
    products_services: formatted.products_services,
    logo_url: formatted.logo_url,
    google_maps_uri: formatted.google_maps_uri,
    google_reviews_uri: formatted.google_reviews_uri,
    google_write_review_uri: formatted.google_write_review_uri,
    category: formatted.category,
    images: formatted.images,
    avg_rating,
    review_count,
    recent_reviews,
    recommended_partners,
    similar_businesses,
  });
});

apiRouter.post('/public/business/:business_id/reviews', async (req: Request, res: Response) => {
  const biz = db.businesses.get(String(req.params.business_id));
  if (!biz) {
    res.status(404).json({ detail: 'Business not found' });
    return;
  }

  // Rate limit: max 6 reviews per minute per IP
  const ip = req.ip || 'unknown';
  const nowMs = Date.now();
  const timestamps = (reviewRateMap.get(ip) ?? []).filter((t) => nowMs - t < 60_000);
  if (timestamps.length >= 6) {
    res.status(429).json({ detail: 'Too many review submissions. Please wait a minute and try again.' });
    return;
  }

  const { rating, content, customer_name, focus_area } = req.body ?? {};
  const numRating = Number(rating);
  if (!numRating || numRating < 1 || numRating > 5 || !content || String(content).trim().length < 3) {
    res.status(400).json({ detail: 'Valid rating (1-5) and content (min 3 chars) required' });
    return;
  }

  const trimmedContent = String(content).trim();
  const fingerprint = `${biz.id}::${trimmedContent.toLowerCase()}`;
  const lastSubmitted = recentReviewFingerprints.get(fingerprint);
  if (lastSubmitted && nowMs - lastSubmitted < 5 * 60_000) {
    res.status(409).json({ detail: 'Duplicate review detected. Thank you for your feedback!' });
    return;
  }

  timestamps.push(nowMs);
  reviewRateMap.set(ip, timestamps);
  recentReviewFingerprints.set(fingerprint, nowMs);

  const availableCats = Array.from(db.complaintCategories.values()).filter(
    (c) => c.business_id === null || c.business_id === biz.id,
  );
  const bizCategoryName = db.businessCategories.get(biz.category_id)?.name ?? 'Local Business';

  let aiResult: {
    feedback_type: string;
    sentiment: string;
    complaint_category: string | null;
    severity: string | null;
    severity_reason: string | null;
  };
  if (isGeminiConfigured()) {
    try {
      aiResult = await classifyFeedbackWithGemini({
        text: trimmedContent,
        rating: numRating,
        businessName: biz.name,
        businessCategory: bizCategoryName,
        complaintCategories: availableCats,
      });
    } catch (err) {
      console.warn('Gemini classification unavailable on QR review submit:', err instanceof Error ? err.message : err);
      aiResult = classifyFeedback(trimmedContent, numRating);
    }
  } else {
    aiResult = classifyFeedback(trimmedContent, numRating);
  }

  const review = {
    id: uuid(),
    business_id: biz.id,
    rating: numRating,
    content: trimmedContent,
    focus_area: focus_area ? String(focus_area).trim() : null,
    feedback_type: aiResult.feedback_type,
    sentiment: aiResult.sentiment,
    customer_name: customer_name ? String(customer_name).trim() : null,
    source: 'qr' as const,
    created_at: new Date().toISOString(),
  };
  db.reviews.set(review.id, review);

  if (aiResult.complaint_category) {
    const availableCats = Array.from(db.complaintCategories.values()).filter(
      (c) => c.business_id === null || c.business_id === biz.id,
    );
    const cat = availableCats.find((c) => c.name === aiResult.complaint_category) ?? availableCats[0];

    const complaint = {
      id: uuid(),
      review_id: review.id,
      business_id: biz.id,
      category_id: cat.id,
      description: review.content,
      severity: aiResult.severity ?? 'Low',
      severity_reason: aiResult.severity_reason,
      status: 'New',
      assigned_to: null,
      resolution_notes: null,
      source: 'qr' as const,
      author_name: review.customer_name,
      review_uri: null,
      created_at: new Date().toISOString(),
      resolved_at: null,
    };
    db.complaints.set(complaint.id, complaint);

    if (complaint.severity === 'High' || complaint.severity === 'Critical') {
      const nid = uuid();
      db.notifications.set(nid, {
        id: nid,
        user_id: biz.owner_id,
        title: `${complaint.severity} Complaint Received`,
        message: `[${cat.name}] ${review.content.slice(0, 140)}`,
        is_read: false,
        created_at: new Date().toISOString(),
      });
    }
  }

  res.status(201).json({
    id: review.id,
    rating: review.rating,
    content: review.content,
    focus_area: review.focus_area,
    feedback_type: review.feedback_type,
    sentiment: review.sentiment,
    customer_name: review.customer_name,
    created_at: review.created_at,
  });
});

// Public Customer-Reported Referral
apiRouter.post('/public/business/:business_id/referral-report', (req: Request, res: Response) => {
  const receivingBiz = db.businesses.get(String(req.params.business_id));
  if (!receivingBiz) {
    res.status(404).json({ detail: 'Business not found' });
    return;
  }

  const { partnership_id, customer_name, transaction_amount, notes } = req.body ?? {};
  const p = db.partnerships.get(partnership_id);
  if (!p || p.status !== 'Active' || (p.requester_id !== receivingBiz.id && p.recipient_id !== receivingBiz.id)) {
    res.status(400).json({ detail: 'Valid active partnership is required' });
    return;
  }

  const referringBizId = p.requester_id === receivingBiz.id ? p.recipient_id : p.requester_id;
  const r = {
    id: uuid(),
    partnership_id: p.id,
    referring_business_id: referringBizId,
    receiving_business_id: receivingBiz.id,
    customer_name: customer_name ? String(customer_name).trim() : null,
    notes: notes ? String(notes).trim() : 'Customer reported via public profile',
    transaction_amount: transaction_amount ? Number(transaction_amount) : null,
    status: 'Customer Reported',
    confirmation_notes: null,
    referral_date: new Date().toISOString(),
    confirmed_at: null,
  };
  db.referrals.set(r.id, r);

  const nid = uuid();
  db.notifications.set(nid, {
    id: nid,
    user_id: receivingBiz.owner_id,
    title: 'Customer Reported a Referral',
    message: `${customer_name || 'A customer'} reported being referred by ${db.businesses.get(referringBizId)?.name || 'a partner'}.`,
    is_read: false,
    created_at: new Date().toISOString(),
  });

  res.status(201).json({ id: r.id, status: r.status });
});

// Feedback
apiRouter.get('/feedback', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const feedbackType = typeof req.query.feedback_type === 'string' ? req.query.feedback_type : '';
  const sourceFilter = typeof req.query.source === 'string' ? req.query.source : '';
  let revs = Array.from(db.reviews.values())
    .filter((r) => r.business_id === biz.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  if (feedbackType) {
    revs = revs.filter((r) => r.feedback_type === feedbackType);
  }
  if (sourceFilter) {
    revs = revs.filter((r) => (r.source || 'qr') === sourceFilter);
  }
  res.json(revs);
});

apiRouter.get('/feedback/insights', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const revs = Array.from(db.reviews.values()).filter((r) => r.business_id === biz.id);
  const total_reviews = revs.length;
  const avg_rating = total_reviews
    ? Math.round((revs.reduce((s, r) => s + r.rating, 0) / total_reviews) * 100) / 100
    : 0.0;

  const by_type: Record<string, number> = {};
  const by_sentiment: Record<string, number> = {};
  for (const r of revs) {
    by_type[r.feedback_type] = (by_type[r.feedback_type] ?? 0) + 1;
    by_sentiment[r.sentiment] = (by_sentiment[r.sentiment] ?? 0) + 1;
  }

  const compCounts = new Map<string, number>();
  for (const c of db.complaints.values()) {
    if (c.business_id !== biz.id) continue;
    const catName = db.complaintCategories.get(c.category_id)?.name ?? 'Other';
    compCounts.set(catName, (compCounts.get(catName) ?? 0) + 1);
  }

  const top_complaints = Array.from(compCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const appreciated_features = extractAppreciatedFeatures(revs);

  // Satisfaction trend grouped by date
  const dayMap = new Map<string, { date: string; totalRating: number; count: number; positive: number; negative: number }>();
  for (const r of revs) {
    const day = r.created_at.slice(0, 10);
    const entry = dayMap.get(day) ?? { date: day, totalRating: 0, count: 0, positive: 0, negative: 0 };
    entry.totalRating += r.rating;
    entry.count += 1;
    if (r.sentiment === 'Positive') entry.positive += 1;
    if (r.sentiment === 'Negative') entry.negative += 1;
    dayMap.set(day, entry);
  }
  const satisfaction_trend = Array.from(dayMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      date: d.date,
      avg_rating: Math.round((d.totalRating / d.count) * 100) / 100,
      reviews: d.count,
      positive: d.positive,
      negative: d.negative,
    }));

  const summary: string[] = [];
  if (total_reviews === 0) {
    summary.push('No customer feedback recorded yet. Share your QR code to start collecting reviews.');
  } else {
    const pos = by_sentiment.Positive ?? 0;
    summary.push(`${Math.round((pos * 100) / total_reviews)}% of your ${total_reviews} reviews have positive sentiment (avg ${avg_rating}/5).`);
    if (appreciated_features.length > 0) {
      summary.push(`Most appreciated aspect: ${appreciated_features[0].feature} (${appreciated_features[0].mentions} mention(s)).`);
    }
    if (top_complaints.length > 0) {
      summary.push(`Most recurring issue: ${top_complaints[0].category} (${top_complaints[0].count} report(s)).`);
    }
    const sugg = by_type.Suggestions ?? 0;
    if (sugg > 0) {
      summary.push(`Customers left ${sugg} actionable suggestion(s) for improvement.`);
    }
  }

  res.json({
    total_reviews,
    avg_rating,
    by_type,
    by_sentiment,
    top_complaints,
    appreciated_features,
    satisfaction_trend,
    summary,
    gemini_configured: isGeminiConfigured(),
  });
});

apiRouter.post('/feedback/ai-analysis', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const revs = Array.from(db.reviews.values())
    .filter((r) => r.business_id === biz.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (revs.length === 0) {
    res.status(400).json({ detail: 'Collect or sync at least one review before running Gemini analysis.' });
    return;
  }

  const compCounts = new Map<string, number>();
  for (const c of db.complaints.values()) {
    if (c.business_id !== biz.id) continue;
    const catName = db.complaintCategories.get(c.category_id)?.name ?? 'Other';
    compCounts.set(catName, (compCounts.get(catName) ?? 0) + 1);
  }
  const topComplaints = Array.from(compCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const bizCategory = db.businessCategories.get(biz.category_id)?.name ?? 'Local Business';

  try {
    const analysis = await analyzeFeedbackBatchWithGemini({
      businessName: biz.name,
      businessCategory: bizCategory,
      reviews: revs,
      topComplaints,
    });
    res.json(analysis);
  } catch (err) {
    if (err instanceof GeminiConfigError) {
      res.status(503).json({ detail: err.message });
      return;
    }
    if (err instanceof GeminiApiError) {
      res.status(err.status).json({ detail: err.message });
      return;
    }
    res.status(502).json({ detail: 'Could not complete Gemini feedback analysis.' });
  }
});

// Complaints & Configurable Categories
const VALID_SEVERITIES = new Set(['Low', 'High', 'Critical']);
const VALID_STATUSES = new Set(['New', 'Under Review', 'In Progress', 'Resolved', 'Closed']);

apiRouter.get('/complaints/categories', (req: AuthenticatedRequest, res: Response) => {
  // Include global categories + optional owner custom categories if authenticated
  const cats = Array.from(db.complaintCategories.values())
    .filter((c) => c.business_id === null)
    .sort((a, b) => a.group_name.localeCompare(b.group_name) || a.name.localeCompare(b.name));
  res.json(cats);
});

apiRouter.get('/complaints/categories/mine', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  const cats = Array.from(db.complaintCategories.values())
    .filter((c) => c.business_id === null || (biz && c.business_id === biz.id))
    .sort((a, b) => a.group_name.localeCompare(b.group_name) || a.name.localeCompare(b.name));
  res.json(cats);
});

apiRouter.post('/complaints/categories', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Create your business profile first' });
    return;
  }
  const { group_name, name } = req.body ?? {};
  if (!group_name || !name || String(name).trim().length < 2) {
    res.status(400).json({ detail: 'Group name and category name are required' });
    return;
  }
  const cat = {
    id: uuid(),
    group_name: String(group_name).trim(),
    name: String(name).trim(),
    business_id: biz.id,
  };
  db.complaintCategories.set(cat.id, cat);
  res.status(201).json(cat);
});

apiRouter.delete('/complaints/categories/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  const cat = db.complaintCategories.get(String(req.params.id));
  if (!cat || !biz || cat.business_id !== biz.id) {
    res.status(404).json({ detail: 'Custom category not found' });
    return;
  }
  db.complaintCategories.delete(cat.id);
  res.json({ ok: true });
});

apiRouter.get('/complaints', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
  const severityFilter = typeof req.query.severity === 'string' ? req.query.severity : '';
  const categoryFilter = typeof req.query.category_id === 'string' ? req.query.category_id : '';
  const sourceFilter = typeof req.query.source === 'string' ? req.query.source : '';

  let items = Array.from(db.complaints.values())
    .filter((c) => c.business_id === biz.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  if (statusFilter) items = items.filter((c) => c.status === statusFilter);
  if (severityFilter) items = items.filter((c) => c.severity === severityFilter);
  if (categoryFilter) items = items.filter((c) => c.category_id === categoryFilter);
  if (sourceFilter) items = items.filter((c) => (c.source || 'qr') === sourceFilter);

  res.json(
    items.map((c) => ({
      ...c,
      source: c.source || 'qr',
      category: db.complaintCategories.get(c.category_id) ?? null,
    })),
  );
});

apiRouter.put('/complaints/:complaint_id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const comp = db.complaints.get(String(req.params.complaint_id));
  if (!comp || comp.business_id !== biz.id) {
    res.status(404).json({ detail: 'Complaint not found' });
    return;
  }

  const { severity, status, assigned_to, resolution_notes, category_id } = req.body ?? {};
  if (severity !== undefined) {
    if (!VALID_SEVERITIES.has(severity)) {
      res.status(400).json({ detail: 'Invalid severity' });
      return;
    }
    comp.severity = severity;
  }

  if (status !== undefined) {
    if (!VALID_STATUSES.has(status)) {
      res.status(400).json({ detail: 'Invalid status' });
      return;
    }
    comp.status = status;
    if ((status === 'Resolved' || status === 'Closed') && comp.resolved_at === null) {
      comp.resolved_at = new Date().toISOString();
    }
  }

  if (category_id !== undefined && db.complaintCategories.has(category_id)) {
    comp.category_id = category_id;
  }
  if (assigned_to !== undefined) comp.assigned_to = assigned_to;
  if (resolution_notes !== undefined) comp.resolution_notes = resolution_notes;
  db.complaints.set(comp.id, comp);

  res.json({
    ...comp,
    category: db.complaintCategories.get(comp.category_id) ?? null,
  });
});

apiRouter.post('/complaints/:complaint_id/ai-assist', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const comp = db.complaints.get(String(req.params.complaint_id));
  if (!comp || comp.business_id !== biz.id) {
    res.status(404).json({ detail: 'Complaint not found' });
    return;
  }

  const cat = db.complaintCategories.get(comp.category_id);
  const bizCategory = db.businessCategories.get(biz.category_id)?.name ?? 'Local Business';

  try {
    const plan = await draftComplaintResolutionWithGemini({
      businessName: biz.name,
      businessCategory: bizCategory,
      description: comp.description,
      categoryGroup: cat?.group_name ?? 'Business',
      categoryName: cat?.name ?? 'Customer Issue',
      severity: comp.severity,
      status: comp.status,
      source: comp.source || 'qr',
      authorName: comp.author_name ?? null,
    });
    res.json(plan);
  } catch (err) {
    if (err instanceof GeminiConfigError) {
      res.status(503).json({ detail: err.message });
      return;
    }
    if (err instanceof GeminiApiError) {
      res.status(err.status).json({ detail: err.message });
      return;
    }
    res.status(502).json({ detail: 'Could not generate complaint resolution plan.' });
  }
});

// Notifications
apiRouter.get('/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const items = Array.from(db.notifications.values())
    .filter((n) => n.user_id === req.user!.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  res.json(items);
});

apiRouter.put('/notifications/:notification_id/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const notif = db.notifications.get(String(req.params.notification_id));
  if (!notif || notif.user_id !== req.user!.id) {
    res.status(404).json({ detail: 'Notification not found' });
    return;
  }
  notif.is_read = true;
  db.notifications.set(notif.id, notif);
  res.json(notif);
});

apiRouter.put('/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  for (const n of db.notifications.values()) {
    if (n.user_id === req.user!.id) {
      n.is_read = true;
      db.notifications.set(n.id, n);
    }
  }
  res.json({ ok: true });
});

// Financials (Income, Expenses, Summary)
apiRouter.get('/financials/expense-categories', (_req: Request, res: Response) => {
  const cats = Array.from(db.expenseCategories.values())
    .filter((c) => c.business_id === null)
    .sort((a, b) => a.name.localeCompare(b.name));
  res.json(cats);
});

apiRouter.get('/financials/expense-categories/mine', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  const cats = Array.from(db.expenseCategories.values())
    .filter((c) => c.business_id === null || (biz && c.business_id === biz.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  res.json(cats);
});

apiRouter.post('/financials/expense-categories', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Create your business profile first' });
    return;
  }
  const { name } = req.body ?? {};
  if (!name || String(name).trim().length < 2) {
    res.status(400).json({ detail: 'Category name is required' });
    return;
  }
  const cat = { id: uuid(), name: String(name).trim(), business_id: biz.id };
  db.expenseCategories.set(cat.id, cat);
  res.status(201).json(cat);
});

apiRouter.delete('/financials/expense-categories/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  const cat = db.expenseCategories.get(String(req.params.id));
  if (!cat || !biz || cat.business_id !== biz.id) {
    res.status(404).json({ detail: 'Custom expense category not found' });
    return;
  }
  db.expenseCategories.delete(cat.id);
  res.json({ ok: true });
});

apiRouter.post('/income', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const { amount, category, description, record_date } = req.body ?? {};
  const numAmount = Number(amount);
  if (!numAmount || numAmount <= 0) {
    res.status(400).json({ detail: 'Amount must be greater than 0' });
    return;
  }

  const inc = {
    id: uuid(),
    business_id: biz.id,
    amount: numAmount,
    category: category || 'Sales',
    description: description ?? null,
    record_date: record_date || new Date().toISOString().slice(0, 10),
  };
  db.incomes.set(inc.id, inc);
  res.status(201).json(inc);
});

apiRouter.get('/income', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const startDate = typeof req.query.start_date === 'string' ? req.query.start_date : '';
  const endDate = typeof req.query.end_date === 'string' ? req.query.end_date : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';

  let items = Array.from(db.incomes.values())
    .filter((i) => i.business_id === biz.id)
    .sort((a, b) => b.record_date.localeCompare(a.record_date));

  if (startDate) items = items.filter((i) => i.record_date >= startDate);
  if (endDate) items = items.filter((i) => i.record_date <= endDate);
  if (category) items = items.filter((i) => i.category === category);
  res.json(items);
});

apiRouter.delete('/income/:income_id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  const inc = db.incomes.get(String(req.params.income_id));
  if (!biz || !inc || inc.business_id !== biz.id) {
    res.status(404).json({ detail: 'Income record not found' });
    return;
  }
  db.incomes.delete(inc.id);
  res.json({ ok: true });
});

apiRouter.post('/expenses', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const { amount, category_id, description, record_date } = req.body ?? {};
  const numAmount = Number(amount);
  if (!numAmount || numAmount <= 0) {
    res.status(400).json({ detail: 'Amount must be greater than 0' });
    return;
  }

  const cat = db.expenseCategories.get(category_id);
  if (!cat) {
    res.status(404).json({ detail: 'Expense category not found' });
    return;
  }

  const rDate = record_date || new Date().toISOString().slice(0, 10);
  const exp = {
    id: uuid(),
    business_id: biz.id,
    category_id,
    amount: numAmount,
    description: description ?? null,
    record_date: rDate,
  };
  db.expenses.set(exp.id, exp);

  const [y, m] = rDate.split('-').map(Number);
  const budget = Array.from(db.budgets.values()).find(
    (b) => b.business_id === biz.id && b.month === m && b.year === y,
  );
  const threshold = biz.budget_alert_threshold || 80;
  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (budget && budget.total_budget > 0) {
    const monthExpenses = Array.from(db.expenses.values()).filter((e) => {
      if (e.business_id !== biz.id) return false;
      const [ey, em] = e.record_date.split('-').map(Number);
      return ey === y && em === m;
    });
    const spent = monthExpenses.reduce((s, e) => s + e.amount, 0);
    const pct = (spent / budget.total_budget) * 100;

    if (pct >= 100) {
      const nid = uuid();
      db.notifications.set(nid, {
        id: nid,
        user_id: biz.owner_id,
        title: 'Monthly Budget Exceeded',
        message: `You have spent ${fmt(spent)} of your ${fmt(budget.total_budget)} budget (${Math.round(pct)}%).`,
        is_read: false,
        created_at: new Date().toISOString(),
      });
    } else if (pct >= threshold) {
      const nid = uuid();
      db.notifications.set(nid, {
        id: nid,
        user_id: biz.owner_id,
        title: 'Approaching Monthly Budget Limit',
        message: `Budget utilization reached ${Math.round(pct)}% (${fmt(spent)} / ${fmt(budget.total_budget)}).`,
        is_read: false,
        created_at: new Date().toISOString(),
      });
    }

    const catLimit = budget.category_limits.find((cl) => cl.category_id === category_id);
    if (catLimit && catLimit.limit_amount > 0) {
      const catSpent = monthExpenses
        .filter((e) => e.category_id === category_id)
        .reduce((s, e) => s + e.amount, 0);
      const catPct = (catSpent / catLimit.limit_amount) * 100;
      if (catPct >= 100) {
        const nid = uuid();
        db.notifications.set(nid, {
          id: nid,
          user_id: biz.owner_id,
          title: `${cat.name} Budget Exceeded`,
          message: `Spent ${fmt(catSpent)} of your ${fmt(catLimit.limit_amount)} ${cat.name} limit (${Math.round(catPct)}%).`,
          is_read: false,
          created_at: new Date().toISOString(),
        });
      } else if (catPct >= threshold) {
        const nid = uuid();
        db.notifications.set(nid, {
          id: nid,
          user_id: biz.owner_id,
          title: `Approaching ${cat.name} Limit`,
          message: `${cat.name} spending reached ${Math.round(catPct)}% of limit.`,
          is_read: false,
          created_at: new Date().toISOString(),
        });
      }
    }
  }

  res.status(201).json({ ...exp, category: cat });
});

apiRouter.get('/expenses', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const startDate = typeof req.query.start_date === 'string' ? req.query.start_date : '';
  const endDate = typeof req.query.end_date === 'string' ? req.query.end_date : '';
  const categoryId = typeof req.query.category_id === 'string' ? req.query.category_id : '';

  let items = Array.from(db.expenses.values())
    .filter((e) => e.business_id === biz.id)
    .sort((a, b) => b.record_date.localeCompare(a.record_date));

  if (startDate) items = items.filter((e) => e.record_date >= startDate);
  if (endDate) items = items.filter((e) => e.record_date <= endDate);
  if (categoryId) items = items.filter((e) => e.category_id === categoryId);

  res.json(
    items.map((e) => ({
      ...e,
      category: db.expenseCategories.get(e.category_id) ?? null,
    })),
  );
});

apiRouter.delete('/expenses/:expense_id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  const exp = db.expenses.get(String(req.params.expense_id));
  if (!biz || !exp || exp.business_id !== biz.id) {
    res.status(404).json({ detail: 'Expense record not found' });
    return;
  }
  db.expenses.delete(exp.id);
  res.json({ ok: true });
});

apiRouter.get('/financials/summary', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const incomes = Array.from(db.incomes.values()).filter((i) => i.business_id === biz.id);
  const expenses = Array.from(db.expenses.values()).filter((e) => e.business_id === biz.id);

  const total_income = incomes.reduce((s, i) => s + i.amount, 0);
  const total_expenses = expenses.reduce((s, e) => s + e.amount, 0);

  const today = new Date();
  const curM = today.getMonth() + 1;
  const curY = today.getFullYear();
  const [prevM, prevY] = curM === 1 ? [12, curY - 1] : [curM - 1, curY];

  const matchesMY = (dateStr: string, m: number, y: number) => {
    const [dy, dm] = dateStr.split('-').map(Number);
    return dy === y && dm === m;
  };

  const curInc = incomes.filter((i) => matchesMY(i.record_date, curM, curY)).reduce((s, i) => s + i.amount, 0);
  const curExp = expenses.filter((e) => matchesMY(e.record_date, curM, curY)).reduce((s, e) => s + e.amount, 0);
  const prevInc = incomes.filter((i) => matchesMY(i.record_date, prevM, prevY)).reduce((s, i) => s + i.amount, 0);
  const prevExp = expenses.filter((e) => matchesMY(e.record_date, prevM, prevY)).reduce((s, e) => s + e.amount, 0);

  const catTotals = new Map<string, number>();
  const prevCatTotals = new Map<string, number>();
  for (const e of expenses) {
    const cname = db.expenseCategories.get(e.category_id)?.name ?? 'Other';
    if (matchesMY(e.record_date, curM, curY)) {
      catTotals.set(cname, (catTotals.get(cname) ?? 0) + e.amount);
    } else if (matchesMY(e.record_date, prevM, prevY)) {
      prevCatTotals.set(cname, (prevCatTotals.get(cname) ?? 0) + e.amount);
    }
  }
  const expense_breakdown = Array.from(catTotals.entries()).map(([category, total]) => ({
    category,
    total: Math.round(total * 100) / 100,
  }));
  const prev_expense_breakdown = Array.from(prevCatTotals.entries()).map(([category, total]) => ({
    category,
    total: Math.round(total * 100) / 100,
  }));

  const trendMap = new Map<string, { month: string; income: number; expenses: number }>();
  for (const i of incomes) {
    const key = i.record_date.slice(0, 7);
    const row = trendMap.get(key) ?? { month: key, income: 0, expenses: 0 };
    row.income += i.amount;
    trendMap.set(key, row);
  }
  for (const e of expenses) {
    const key = e.record_date.slice(0, 7);
    const row = trendMap.get(key) ?? { month: key, income: 0, expenses: 0 };
    row.expenses += e.amount;
    trendMap.set(key, row);
  }
  const monthly_trends = Array.from(trendMap.keys())
    .sort()
    .slice(-6)
    .map((k) => trendMap.get(k)!);

  const budget = Array.from(db.budgets.values()).find(
    (b) => b.business_id === biz.id && b.month === curM && b.year === curY,
  );

  const ai_insights = generateFinancialInsights(
    curInc,
    curExp,
    prevInc,
    prevExp,
    expense_breakdown,
    prev_expense_breakdown,
    budget ? budget.total_budget : null,
    biz.budget_alert_threshold,
  );

  res.json({
    total_income: Math.round(total_income * 100) / 100,
    total_expenses: Math.round(total_expenses * 100) / 100,
    net_profit: Math.round((total_income - total_expenses) * 100) / 100,
    current_month_income: Math.round(curInc * 100) / 100,
    current_month_expenses: Math.round(curExp * 100) / 100,
    prev_month_income: Math.round(prevInc * 100) / 100,
    prev_month_expenses: Math.round(prevExp * 100) / 100,
    expense_breakdown,
    monthly_trends,
    ai_insights,
    gemini_configured: isGeminiConfigured(),
  });
});

apiRouter.post('/financials/ai-advice', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const incomes = Array.from(db.incomes.values()).filter((i) => i.business_id === biz.id);
  const expenses = Array.from(db.expenses.values()).filter((e) => e.business_id === biz.id);
  const today = new Date();
  const curM = today.getMonth() + 1;
  const curY = today.getFullYear();
  const [prevM, prevY] = curM === 1 ? [12, curY - 1] : [curM - 1, curY];
  const matchesMY = (dateStr: string, m: number, y: number) => {
    const [dy, dm] = dateStr.split('-').map(Number);
    return dy === y && dm === m;
  };

  const curInc = incomes.filter((i) => matchesMY(i.record_date, curM, curY)).reduce((s, i) => s + i.amount, 0);
  const curExp = expenses.filter((e) => matchesMY(e.record_date, curM, curY)).reduce((s, e) => s + e.amount, 0);
  const prevInc = incomes.filter((i) => matchesMY(i.record_date, prevM, prevY)).reduce((s, i) => s + i.amount, 0);
  const prevExp = expenses.filter((e) => matchesMY(e.record_date, prevM, prevY)).reduce((s, e) => s + e.amount, 0);

  const curMonthExpensesList = expenses.filter((e) => matchesMY(e.record_date, curM, curY));
  const catTotals = new Map<string, number>();
  const prevCatTotals = new Map<string, number>();
  for (const e of expenses) {
    const cname = db.expenseCategories.get(e.category_id)?.name ?? 'Other';
    if (matchesMY(e.record_date, curM, curY)) {
      catTotals.set(cname, (catTotals.get(cname) ?? 0) + e.amount);
    } else if (matchesMY(e.record_date, prevM, prevY)) {
      prevCatTotals.set(cname, (prevCatTotals.get(cname) ?? 0) + e.amount);
    }
  }
  const expense_breakdown = Array.from(catTotals.entries()).map(([category, total]) => ({
    category,
    total: Math.round(total * 100) / 100,
  }));
  const prev_expense_breakdown = Array.from(prevCatTotals.entries()).map(([category, total]) => ({
    category,
    total: Math.round(total * 100) / 100,
  }));

  const budget = Array.from(db.budgets.values()).find(
    (b) => b.business_id === biz.id && b.month === curM && b.year === curY,
  );
  const category_budget_statuses = (budget?.category_limits || []).map((cl) => {
    const spent = curMonthExpensesList
      .filter((e) => e.category_id === cl.category_id)
      .reduce((s, e) => s + e.amount, 0);
    return {
      category_name: db.expenseCategories.get(cl.category_id)?.name ?? 'Other',
      spent: Math.round(spent * 100) / 100,
      limit_amount: cl.limit_amount,
      utilization_pct: cl.limit_amount > 0 ? Math.round((spent / cl.limit_amount) * 1000) / 10 : 0,
    };
  });

  const bizCategory = db.businessCategories.get(biz.category_id)?.name ?? 'Local Business';

  try {
    const advice = await adviseFinancialsWithGemini({
      businessName: biz.name,
      businessCategory: bizCategory,
      metrics: {
        current_month_income: Math.round(curInc * 100) / 100,
        current_month_expenses: Math.round(curExp * 100) / 100,
        net_profit: Math.round((curInc - curExp) * 100) / 100,
        prev_month_income: Math.round(prevInc * 100) / 100,
        prev_month_expenses: Math.round(prevExp * 100) / 100,
        budget_limit: budget ? budget.total_budget : null,
        budget_utilization_pct: budget && budget.total_budget > 0 ? Math.round((curExp / budget.total_budget) * 1000) / 10 : null,
        alert_threshold: biz.budget_alert_threshold,
        expense_breakdown,
        prev_expense_breakdown,
        category_budget_statuses,
      },
    });
    res.json(advice);
  } catch (err) {
    if (err instanceof GeminiConfigError) {
      res.status(503).json({ detail: err.message });
      return;
    }
    if (err instanceof GeminiApiError) {
      res.status(err.status).json({ detail: err.message });
      return;
    }
    res.status(502).json({ detail: 'Could not generate Gemini financial advice.' });
  }
});

// Budgets (with category-wise spending limits)
apiRouter.post('/budgets', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const { total_budget, month, year, category_limits } = req.body ?? {};
  const numBudget = Number(total_budget);
  const numMonth = Number(month);
  const numYear = Number(year);
  if (!numBudget || numBudget <= 0 || numMonth < 1 || numMonth > 12 || numYear < 2020) {
    res.status(400).json({ detail: 'Valid budget, month, and year are required' });
    return;
  }

  const parsedLimits: CategoryBudgetLimit[] = [];
  if (Array.isArray(category_limits)) {
    for (const item of category_limits) {
      const amt = Number(item?.limit_amount);
      if (item?.category_id && db.expenseCategories.has(item.category_id) && amt > 0) {
        parsedLimits.push({ category_id: String(item.category_id), limit_amount: amt });
      }
    }
  }

  let budget = Array.from(db.budgets.values()).find(
    (b) => b.business_id === biz.id && b.month === numMonth && b.year === numYear,
  );
  if (budget) {
    budget.total_budget = numBudget;
    if (Array.isArray(category_limits)) {
      budget.category_limits = parsedLimits;
    }
    db.budgets.set(budget.id, budget);
  } else {
    budget = {
      id: uuid(),
      business_id: biz.id,
      total_budget: numBudget,
      month: numMonth,
      year: numYear,
      category_limits: parsedLimits,
    };
    db.budgets.set(budget.id, budget);
  }
  res.status(201).json(budget);
});

apiRouter.get('/budgets/current', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const today = new Date();
  const curM = today.getMonth() + 1;
  const curY = today.getFullYear();

  const budget = Array.from(db.budgets.values()).find(
    (b) => b.business_id === biz.id && b.month === curM && b.year === curY,
  );
  if (!budget) {
    res.json(null);
    return;
  }

  const monthExpenses = Array.from(db.expenses.values()).filter((e) => {
    if (e.business_id !== biz.id) return false;
    const [ey, em] = e.record_date.split('-').map(Number);
    return ey === curY && em === curM;
  });

  const spent = monthExpenses.reduce((s, e) => s + e.amount, 0);
  const remaining = budget.total_budget - spent;
  const util = budget.total_budget > 0 ? Math.round((spent / budget.total_budget) * 1000) / 10 : 0.0;

  const category_statuses = budget.category_limits.map((cl) => {
    const catSpent = monthExpenses
      .filter((e) => e.category_id === cl.category_id)
      .reduce((s, e) => s + e.amount, 0);
    return {
      category_id: cl.category_id,
      category_name: db.expenseCategories.get(cl.category_id)?.name ?? 'Other',
      limit_amount: cl.limit_amount,
      spent: Math.round(catSpent * 100) / 100,
      remaining: Math.round((cl.limit_amount - catSpent) * 100) / 100,
      utilization_pct: cl.limit_amount > 0 ? Math.round((catSpent / cl.limit_amount) * 1000) / 10 : 0,
    };
  });

  res.json({
    total_budget: budget.total_budget,
    spent: Math.round(spent * 100) / 100,
    remaining: Math.round(remaining * 100) / 100,
    utilization_pct: util,
    alert_threshold: biz.budget_alert_threshold,
    month: curM,
    year: curY,
    category_statuses,
  });
});

apiRouter.get('/budgets/history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const items = Array.from(db.budgets.values())
    .filter((b) => b.business_id === biz.id)
    .sort((a, b) => b.year - a.year || b.month - a.month);
  res.json(items);
});

// Unified Business Analytics
apiRouter.get('/analytics', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const revs = Array.from(db.reviews.values()).filter((r) => r.business_id === biz.id);
  const comps = Array.from(db.complaints.values()).filter((c) => c.business_id === biz.id);
  const incomes = Array.from(db.incomes.values()).filter((i) => i.business_id === biz.id);
  const expenses = Array.from(db.expenses.values()).filter((e) => e.business_id === biz.id);
  const refs = Array.from(db.referrals.values()).filter(
    (r) => r.referring_business_id === biz.id || r.receiving_business_id === biz.id,
  );
  const parts = Array.from(db.partnerships.values()).filter(
    (p) => p.requester_id === biz.id || p.recipient_id === biz.id,
  );

  // Rating distribution 1..5
  const rating_distribution = [5, 4, 3, 2, 1].map((stars) => ({
    rating: `${stars} ★`,
    count: revs.filter((r) => r.rating === stars).length,
  }));

  // Complaint status breakdown
  const complaint_by_status = ['New', 'Under Review', 'In Progress', 'Resolved', 'Closed'].map((status) => ({
    status,
    count: comps.filter((c) => c.status === status).length,
  }));

  // Monthly financial performance
  const monthPerf = new Map<string, { month: string; income: number; expenses: number; profit: number }>();
  for (const i of incomes) {
    const m = i.record_date.slice(0, 7);
    const row = monthPerf.get(m) ?? { month: m, income: 0, expenses: 0, profit: 0 };
    row.income += i.amount;
    row.profit = row.income - row.expenses;
    monthPerf.set(m, row);
  }
  for (const e of expenses) {
    const m = e.record_date.slice(0, 7);
    const row = monthPerf.get(m) ?? { month: m, income: 0, expenses: 0, profit: 0 };
    row.expenses += e.amount;
    row.profit = row.income - row.expenses;
    monthPerf.set(m, row);
  }

  const financial_trend = Array.from(monthPerf.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6);

  const totalIncome = incomes.reduce((s, i) => s + i.amount, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const resolvedComplaints = comps.filter((c) => c.status === 'Resolved' || c.status === 'Closed').length;
  const confirmedRefs = refs.filter((r) => r.status === 'Confirmed').length;

  res.json({
    business_name: biz.name,
    kpis: {
      total_reviews: revs.length,
      avg_rating: revs.length ? Math.round((revs.reduce((s, r) => s + r.rating, 0) / revs.length) * 100) / 100 : 0,
      complaint_resolution_rate: comps.length ? Math.round((resolvedComplaints / comps.length) * 100) : 100,
      net_profit: Math.round((totalIncome - totalExpenses) * 100) / 100,
      active_partnerships: parts.filter((p) => p.status === 'Active').length,
      referral_conversion_rate: refs.length ? Math.round((confirmedRefs / refs.length) * 100) : 0,
    },
    rating_distribution,
    complaint_by_status,
    financial_trend,
    appreciated_features: extractAppreciatedFeatures(revs),
  });
});

// Partnerships
function formatPartnership(
  p: {
    id: string;
    requester_id: string;
    recipient_id: string;
    status: string;
    reward_terms: string | null;
    created_at: string;
  },
  myBizId: string,
) {
  return {
    id: p.id,
    requester_id: p.requester_id,
    recipient_id: p.recipient_id,
    requester_name: db.businesses.get(p.requester_id)?.name ?? '',
    recipient_name: db.businesses.get(p.recipient_id)?.name ?? '',
    status: p.status,
    reward_terms: p.reward_terms,
    is_incoming: p.recipient_id === myBizId,
    created_at: p.created_at,
  };
}

apiRouter.get('/partnerships', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const items = Array.from(db.partnerships.values())
    .filter((p) => p.requester_id === biz.id || p.recipient_id === biz.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((p) => formatPartnership(p, biz.id));
  res.json(items);
});

apiRouter.post('/partnerships/ai-matches', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const existingPartnerIds = new Set<string>([biz.id]);
  for (const p of db.partnerships.values()) {
    if ((p.requester_id === biz.id || p.recipient_id === biz.id) && ['Pending', 'Active', 'Accepted'].includes(p.status)) {
      existingPartnerIds.add(p.requester_id);
      existingPartnerIds.add(p.recipient_id);
    }
  }

  const candidates = Array.from(db.businesses.values())
    .filter((b) => !existingPartnerIds.has(b.id))
    .map((b) => {
      const revs = Array.from(db.reviews.values()).filter((r) => r.business_id === b.id);
      const avg = revs.length ? Math.round((revs.reduce((s, r) => s + r.rating, 0) / revs.length) * 100) / 100 : 0;
      return {
        id: b.id,
        name: b.name,
        category_name: db.businessCategories.get(b.category_id)?.name ?? 'Local Business',
        description: b.description,
        address: b.address,
        avg_rating: avg,
      };
    });

  if (candidates.length === 0) {
    res.json({ matches: [], model: GEMINI_MODEL });
    return;
  }

  const bizCategory = db.businessCategories.get(biz.category_id)?.name ?? 'Local Business';
  try {
    const result = await suggestPartnershipsWithGemini({
      businessName: biz.name,
      businessCategory: bizCategory,
      businessDescription: biz.description,
      productsServices: biz.products_services,
      candidates,
    });
    const candidateMap = new Map(candidates.map((c) => [c.id, c]));
    res.json({
      model: result.model,
      matches: result.matches.map((m) => ({
        ...m,
        business: candidateMap.get(m.business_id) ?? null,
      })),
    });
  } catch (err) {
    if (err instanceof GeminiConfigError) {
      res.status(503).json({ detail: err.message });
      return;
    }
    if (err instanceof GeminiApiError) {
      res.status(err.status).json({ detail: err.message });
      return;
    }
    res.status(502).json({ detail: 'Could not generate AI partnership recommendations.' });
  }
});

apiRouter.post('/partnerships/request', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const { recipient_id, reward_terms } = req.body ?? {};
  if (recipient_id === biz.id) {
    res.status(400).json({ detail: 'Cannot partner with your own business' });
    return;
  }

  const recipient = db.businesses.get(recipient_id);
  if (!recipient) {
    res.status(404).json({ detail: 'Target business not found' });
    return;
  }

  const existing = Array.from(db.partnerships.values()).find(
    (p) =>
      ((p.requester_id === biz.id && p.recipient_id === recipient_id) ||
        (p.requester_id === recipient_id && p.recipient_id === biz.id)) &&
      (p.status === 'Pending' || p.status === 'Active' || p.status === 'Accepted'),
  );
  if (existing) {
    res.status(400).json({ detail: 'An active or pending partnership already exists' });
    return;
  }

  const p = {
    id: uuid(),
    requester_id: biz.id,
    recipient_id,
    status: 'Pending',
    reward_terms: reward_terms ? String(reward_terms).trim() : null,
    created_at: new Date().toISOString(),
  };
  db.partnerships.set(p.id, p);

  const nid = uuid();
  db.notifications.set(nid, {
    id: nid,
    user_id: recipient.owner_id,
    title: 'New Partnership Request',
    message: `${biz.name} wants to establish a business partnership with you.`,
    is_read: false,
    created_at: new Date().toISOString(),
  });

  res.status(201).json(formatPartnership(p, biz.id));
});

apiRouter.put('/partnerships/:partnership_id/respond', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const p = db.partnerships.get(String(req.params.partnership_id));
  if (!p || p.recipient_id !== biz.id) {
    res.status(404).json({ detail: 'Partnership request not found' });
    return;
  }
  if (p.status !== 'Pending') {
    res.status(400).json({ detail: 'Request already responded to' });
    return;
  }

  const accept = Boolean(req.body?.accept);
  p.status = accept ? 'Active' : 'Rejected';
  db.partnerships.set(p.id, p);

  const requester = db.businesses.get(p.requester_id);
  if (requester) {
    const nid = uuid();
    db.notifications.set(nid, {
      id: nid,
      user_id: requester.owner_id,
      title: `Partnership ${accept ? 'Accepted' : 'Rejected'}`,
      message: `${biz.name} ${accept ? 'accepted' : 'rejected'} your partnership request.`,
      is_read: false,
      created_at: new Date().toISOString(),
    });
  }

  res.json(formatPartnership(p, biz.id));
});

apiRouter.put('/partnerships/:partnership_id/status', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const p = db.partnerships.get(String(req.params.partnership_id));
  if (!p || (p.requester_id !== biz.id && p.recipient_id !== biz.id)) {
    res.status(404).json({ detail: 'Partnership not found' });
    return;
  }

  const status = req.body?.status;
  if (!['Active', 'Suspended', 'Terminated'].includes(status)) {
    res.status(400).json({ detail: 'Invalid status' });
    return;
  }

  p.status = status;
  db.partnerships.set(p.id, p);
  res.json(formatPartnership(p, biz.id));
});

// Referrals
function formatReferral(
  r: {
    id: string;
    partnership_id: string;
    referring_business_id: string;
    receiving_business_id: string;
    customer_name: string | null;
    notes: string | null;
    transaction_amount: number | null;
    status: string;
    confirmation_notes: string | null;
    referral_date: string;
    confirmed_at: string | null;
  },
  myBizId: string,
) {
  return {
    id: r.id,
    partnership_id: r.partnership_id,
    referring_business_id: r.referring_business_id,
    receiving_business_id: r.receiving_business_id,
    referring_business_name: db.businesses.get(r.referring_business_id)?.name ?? '',
    receiving_business_name: db.businesses.get(r.receiving_business_id)?.name ?? '',
    customer_name: r.customer_name,
    notes: r.notes,
    transaction_amount: r.transaction_amount,
    status: r.status,
    confirmation_notes: r.confirmation_notes,
    referral_date: r.referral_date,
    confirmed_at: r.confirmed_at,
    is_incoming: r.receiving_business_id === myBizId,
  };
}

apiRouter.post('/referrals', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const { partnership_id, customer_name, notes, transaction_amount } = req.body ?? {};
  const p = db.partnerships.get(partnership_id);
  if (!p || p.status !== 'Active' || (p.requester_id !== biz.id && p.recipient_id !== biz.id)) {
    res.status(400).json({ detail: 'Active partnership required to refer customers' });
    return;
  }

  const receivingBizId = p.requester_id === biz.id ? p.recipient_id : p.requester_id;
  const receivingBiz = db.businesses.get(receivingBizId);

  const r = {
    id: uuid(),
    partnership_id: p.id,
    referring_business_id: biz.id,
    receiving_business_id: receivingBizId,
    customer_name: customer_name ?? null,
    notes: notes ?? null,
    transaction_amount: transaction_amount !== undefined && transaction_amount !== null ? Number(transaction_amount) : null,
    status: 'Pending Business Confirmation',
    confirmation_notes: null,
    referral_date: new Date().toISOString(),
    confirmed_at: null,
  };
  db.referrals.set(r.id, r);

  if (receivingBiz) {
    const nid = uuid();
    db.notifications.set(nid, {
      id: nid,
      user_id: receivingBiz.owner_id,
      title: 'New Customer Referral',
      message: `${biz.name} referred a customer (${customer_name || 'Guest'}) to you.`,
      is_read: false,
      created_at: new Date().toISOString(),
    });
  }

  res.status(201).json(formatReferral(r, biz.id));
});

apiRouter.get('/referrals', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const items = Array.from(db.referrals.values())
    .filter((r) => r.referring_business_id === biz.id || r.receiving_business_id === biz.id)
    .sort((a, b) => b.referral_date.localeCompare(a.referral_date))
    .map((r) => formatReferral(r, biz.id));
  res.json(items);
});

apiRouter.put('/referrals/:referral_id/verify', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const r = db.referrals.get(String(req.params.referral_id));
  if (!r || r.receiving_business_id !== biz.id) {
    res.status(404).json({ detail: 'Incoming referral not found' });
    return;
  }

  const { confirm, transaction_amount, confirmation_notes } = req.body ?? {};
  r.status = confirm ? 'Confirmed' : 'Disputed';
  if (transaction_amount !== undefined && transaction_amount !== null && transaction_amount !== '') {
    r.transaction_amount = Number(transaction_amount);
  }
  if (confirmation_notes !== undefined && confirmation_notes !== null) {
    r.confirmation_notes = String(confirmation_notes);
  }
  r.confirmed_at = new Date().toISOString();
  db.referrals.set(r.id, r);

  const referringBiz = db.businesses.get(r.referring_business_id);
  if (referringBiz) {
    const nid = uuid();
    db.notifications.set(nid, {
      id: nid,
      user_id: referringBiz.owner_id,
      title: `Referral ${r.status}`,
      message: `${biz.name} marked your referral as ${r.status}.`,
      is_read: false,
      created_at: new Date().toISOString(),
    });
  }

  res.json(formatReferral(r, biz.id));
});

apiRouter.get('/referrals/summary', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const biz = getOwnerBusiness(req.user!.id);
  if (!biz) {
    res.status(404).json({ detail: 'Business profile not found' });
    return;
  }

  const allRefs = Array.from(db.referrals.values()).filter(
    (r) => r.referring_business_id === biz.id || r.receiving_business_id === biz.id,
  );

  const sent = allRefs.filter((r) => r.referring_business_id === biz.id);
  const received = allRefs.filter((r) => r.receiving_business_id === biz.id);
  const confirmed = allRefs.filter((r) => r.status === 'Confirmed').length;
  const disputed = allRefs.filter((r) => r.status === 'Disputed').length;
  const pending = allRefs.filter(
    (r) => r.status === 'Pending Business Confirmation' || r.status === 'Customer Reported',
  ).length;

  const weekly = new Map<
    string,
    { week: string; partner: string; sent: number; received: number; confirmed: number; total_amount: number }
  >();

  for (const r of allRefs) {
    const weekLabel = getIsoWeek(r.referral_date);
    const partnerId = r.referring_business_id === biz.id ? r.receiving_business_id : r.referring_business_id;
    const partner = db.businesses.get(partnerId)?.name ?? '';
    const key = `${weekLabel}::${partner}`;
    const row = weekly.get(key) ?? {
      week: weekLabel,
      partner,
      sent: 0,
      received: 0,
      confirmed: 0,
      total_amount: 0,
    };
    if (r.referring_business_id === biz.id) row.sent += 1;
    else row.received += 1;
    if (r.status === 'Confirmed') {
      row.confirmed += 1;
      row.total_amount += r.transaction_amount ?? 0;
    }
    weekly.set(key, row);
  }

  const weekly_statements = Array.from(weekly.values()).sort((a, b) => b.week.localeCompare(a.week));
  res.json({
    total_sent: sent.length,
    total_received: received.length,
    confirmed,
    disputed,
    pending,
    weekly_statements,
  });
});
