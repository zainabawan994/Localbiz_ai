import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { SyncedMap } from './db.js';

export interface User {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  role: string;
  created_at: string;
}

export interface BusinessCategory {
  id: string;
  name: string;
  slug: string;
}

export interface BusinessImage {
  id: string;
  business_id: string;
  image_url: string;
  sort_order: number;
}

export interface Business {
  id: string;
  owner_id: string;
  category_id: string;
  name: string;
  description: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  opening_hours: string | null;
  products_services: string[];
  budget_alert_threshold: number;
  logo_url: string | null;
  qr_url: string | null;
  google_place_id: string | null;
  google_place_name: string | null;
  google_maps_uri: string | null;
  google_reviews_uri: string | null;
  google_write_review_uri: string | null;
  google_last_synced_at: string | null;
  created_at: string;
}

export interface Review {
  id: string;
  business_id: string;
  rating: number;
  content: string;
  focus_area: string | null;
  feedback_type: string;
  sentiment: string;
  customer_name: string | null;
  source?: 'qr' | 'google';
  external_id?: string | null;
  author_uri?: string | null;
  author_photo_uri?: string | null;
  review_uri?: string | null;
  relative_time?: string | null;
  created_at: string;
}

export interface ComplaintCategory {
  id: string;
  group_name: string;
  name: string;
  business_id: string | null;
}

export interface Complaint {
  id: string;
  review_id: string;
  business_id: string;
  category_id: string;
  description: string;
  severity: string;
  severity_reason: string | null;
  status: string;
  assigned_to: string | null;
  resolution_notes: string | null;
  source?: 'qr' | 'google';
  author_name?: string | null;
  review_uri?: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  business_id: string | null;
}

export interface Income {
  id: string;
  business_id: string;
  amount: number;
  category: string;
  description: string | null;
  record_date: string;
}

export interface Expense {
  id: string;
  business_id: string;
  category_id: string;
  amount: number;
  description: string | null;
  record_date: string;
}

export interface CategoryBudgetLimit {
  category_id: string;
  limit_amount: number;
}

export interface Budget {
  id: string;
  business_id: string;
  total_budget: number;
  month: number;
  year: number;
  category_limits: CategoryBudgetLimit[];
}

export interface Partnership {
  id: string;
  requester_id: string;
  recipient_id: string;
  status: string;
  reward_terms: string | null;
  created_at: string;
}

export interface Referral {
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
}

const SEED_BUSINESS_CATEGORIES: Array<[string, string]> = [
  ['Restaurant', 'restaurant'],
  ['Coffee Shop', 'coffee-shop'],
  ['Grocery', 'grocery'],
  ['Clothing', 'clothing'],
  ['Electronics', 'electronics'],
  ['Bakery', 'bakery'],
  ['Salon', 'salon'],
  ['Bookstore', 'bookstore'],
  ['Other', 'other'],
];

const SEED_COMPLAINT_CATEGORIES: Array<[string, string]> = [
  ['Business', 'Product quality'],
  ['Business', 'Pricing issues'],
  ['Business', 'Billing problems'],
  ['Business', 'Product availability'],
  ['Logistics', 'Late deliveries'],
  ['Logistics', 'Missing orders'],
  ['Logistics', 'Packaging problems'],
  ['Logistics', 'Delivery delays'],
  ['Behavior', 'Rude staff behavior'],
  ['Behavior', 'Poor customer service'],
  ['Behavior', 'Unprofessional communication'],
  ['Behavior', 'Staff attitude'],
];

const SEED_EXPENSE_CATEGORIES: string[] = [
  'Rent',
  'Utilities',
  'Salaries',
  'Inventory',
  'Transportation',
  'Maintenance',
  'Marketing',
  'Other',
];

export const db = {
  users: new SyncedMap<User>('users'),
  businessCategories: new SyncedMap<BusinessCategory>('business_categories'),
  complaintCategories: new SyncedMap<ComplaintCategory>('complaint_categories'),
  expenseCategories: new SyncedMap<ExpenseCategory>('expense_categories'),
  businesses: new SyncedMap<Business>('businesses'),
  businessImages: new SyncedMap<BusinessImage>('business_images'),
  reviews: new SyncedMap<Review>('reviews'),
  complaints: new SyncedMap<Complaint>('complaints'),
  notifications: new SyncedMap<Notification>('notifications'),
  incomes: new SyncedMap<Income>('incomes'),
  expenses: new SyncedMap<Expense>('expenses'),
  budgets: new SyncedMap<Budget>('budgets'),
  partnerships: new SyncedMap<Partnership>('partnerships'),
  referrals: new SyncedMap<Referral>('referrals'),
};

export type StoreDb = typeof db;

export function uuid(): string {
  return crypto.randomUUID();
}

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function dateDaysAgo(days: number): string {
  return isoDaysAgo(days).slice(0, 10);
}

function seedStore() {
  for (const [name, slug] of SEED_BUSINESS_CATEGORIES) {
    const id = uuid();
    db.businessCategories.set(id, { id, name, slug });
  }

  for (const [group_name, name] of SEED_COMPLAINT_CATEGORIES) {
    const id = uuid();
    db.complaintCategories.set(id, { id, group_name, name, business_id: null });
  }

  for (const name of SEED_EXPENSE_CATEGORIES) {
    const id = uuid();
    db.expenseCategories.set(id, { id, name, business_id: null });
  }

  const findBizCat = (slug: string) =>
    Array.from(db.businessCategories.values()).find((c) => c.slug === slug)!;
  const findExpCat = (name: string) =>
    Array.from(db.expenseCategories.values()).find((c) => c.name === name)!;
  const findCompCat = (name: string) =>
    Array.from(db.complaintCategories.values()).find((c) => c.name === name)!;

  const now = new Date().toISOString();
  const demoHash = bcrypt.hashSync('demo1234', 8);

  const u1Id = uuid();
  const u2Id = uuid();
  const u3Id = uuid();

  db.users.set(u1Id, {
    id: u1Id,
    email: 'sunrise@localbiz.demo',
    full_name: 'Amina Tariq',
    password_hash: demoHash,
    role: 'owner',
    created_at: isoDaysAgo(45),
  });
  db.users.set(u2Id, {
    id: u2Id,
    email: 'hearth@localbiz.demo',
    full_name: 'Bilal Ahmed',
    password_hash: demoHash,
    role: 'owner',
    created_at: isoDaysAgo(40),
  });
  db.users.set(u3Id, {
    id: u3Id,
    email: 'crescent@localbiz.demo',
    full_name: 'Sara Khan',
    password_hash: demoHash,
    role: 'owner',
    created_at: isoDaysAgo(35),
  });

  const b1Id = uuid();
  const b2Id = uuid();
  const b3Id = uuid();

  db.businesses.set(b1Id, {
    id: b1Id,
    owner_id: u1Id,
    category_id: findBizCat('coffee-shop').id,
    name: 'Sunrise Roasters',
    description: 'Specialty single-origin espresso bar and cozy neighborhood workspace.',
    address: '142 Oakwood Avenue, Downtown',
    latitude: 31.5204,
    longitude: 74.3587,
    phone: '+1 (555) 234-8910',
    opening_hours: 'Mon-Sun 7:00 AM - 9:00 PM',
    products_services: ['Single-Origin Espresso', 'Pour-Over Coffee', 'Cold Brew', 'Artisan Sandwiches', 'Workspace Wi-Fi'],
    budget_alert_threshold: 80,
    logo_url: null,
    qr_url: null,
    google_place_id: null,
    google_place_name: null,
    google_maps_uri: null,
    google_reviews_uri: null,
    google_write_review_uri: null,
    google_last_synced_at: null,
    created_at: isoDaysAgo(45),
  });

  db.businesses.set(b2Id, {
    id: b2Id,
    owner_id: u2Id,
    category_id: findBizCat('bakery').id,
    name: 'Hearth & Crumb Bakery',
    description: 'Artisan sourdough, croissants, and custom celebration cakes baked fresh every morning.',
    address: '88 Maple Street, Midtown',
    latitude: 31.5245,
    longitude: 74.3612,
    phone: '+1 (555) 987-4321',
    opening_hours: 'Tue-Sun 6:30 AM - 7:00 PM',
    products_services: ['Sourdough Loaves', 'Butter Croissants', 'Custom Cakes', 'Gluten-Free Pastries'],
    budget_alert_threshold: 80,
    logo_url: null,
    qr_url: null,
    google_place_id: null,
    google_place_name: null,
    google_maps_uri: null,
    google_reviews_uri: null,
    google_write_review_uri: null,
    google_last_synced_at: null,
    created_at: isoDaysAgo(40),
  });

  db.businesses.set(b3Id, {
    id: b3Id,
    owner_id: u3Id,
    category_id: findBizCat('bookstore').id,
    name: 'Crescent Leaf Books',
    description: 'Independent community bookshop curating fiction, design titles, and local authors.',
    address: '210 Elm Plaza, Old Town',
    latitude: 31.518,
    longitude: 74.351,
    phone: '+1 (555) 456-7788',
    opening_hours: 'Mon-Sat 10:00 AM - 8:00 PM',
    products_services: ['Literary Fiction', 'Art & Design Books', 'Stationery', 'Book Club Events'],
    budget_alert_threshold: 80,
    logo_url: null,
    qr_url: null,
    google_place_id: null,
    google_place_name: null,
    google_maps_uri: null,
    google_reviews_uri: null,
    google_write_review_uri: null,
    google_last_synced_at: null,
    created_at: isoDaysAgo(35),
  });

  // Seed Partnerships
  const p1Id = uuid();
  db.partnerships.set(p1Id, {
    id: p1Id,
    requester_id: b1Id,
    recipient_id: b2Id,
    status: 'Active',
    reward_terms: '10% off pastries with any coffee receipt',
    created_at: isoDaysAgo(20),
  });

  const p2Id = uuid();
  db.partnerships.set(p2Id, {
    id: p2Id,
    requester_id: b3Id,
    recipient_id: b1Id,
    status: 'Pending',
    reward_terms: 'Free bookmark + 15% coffee discount for book club members',
    created_at: isoDaysAgo(2),
  });

  // Seed Reviews & Complaints for Sunrise Roasters
  const seededReviews: Array<{
    rating: number;
    content: string;
    focus_area: string;
    feedback_type: string;
    sentiment: string;
    customer_name: string | null;
    daysAgo: number;
    complaint?: { category: string; severity: string; reason: string; status: string; assigned_to: string | null; notes: string | null };
  }> = [
    {
      rating: 5,
      content: 'Amazing coffee and friendly staff, love the cozy ambiance and fast Wi-Fi!',
      focus_area: 'Service',
      feedback_type: 'Positive Feedback',
      sentiment: 'Positive',
      customer_name: 'Nadia R.',
      daysAgo: 1,
    },
    {
      rating: 5,
      content: 'Great espresso quality and clean seating area. Staff was super welcoming.',
      focus_area: 'Product',
      feedback_type: 'Positive Feedback',
      sentiment: 'Positive',
      customer_name: 'Hassan M.',
      daysAgo: 4,
    },
    {
      rating: 4,
      content: 'It would be great if you stayed open until 10pm on weekends and added oat milk options.',
      focus_area: 'Service',
      feedback_type: 'Suggestions',
      sentiment: 'Neutral',
      customer_name: 'Zara K.',
      daysAgo: 6,
    },
    {
      rating: 2,
      content: 'My delivery arrived 45 minutes late and the iced latte had spilled inside the bag.',
      focus_area: 'Delivery',
      feedback_type: 'Complaints',
      sentiment: 'Negative',
      customer_name: 'Farhan A.',
      daysAgo: 3,
      complaint: {
        category: 'Late deliveries',
        severity: 'High',
        reason: 'Significant customer dissatisfaction or service failure impacting business reputation.',
        status: 'In Progress',
        assigned_to: 'Delivery Lead',
        notes: 'Switching to spill-proof cup seals for courier orders.',
      },
    },
    {
      rating: 1,
      content: 'Charged twice on my card at checkout for the same order, need refund immediately.',
      focus_area: 'Service',
      feedback_type: 'Complaints',
      sentiment: 'Negative',
      customer_name: 'Sana T.',
      daysAgo: 1,
      complaint: {
        category: 'Billing problems',
        severity: 'Critical',
        reason: 'Severe issue (safety, billing error, missing order, or abusive behavior) requiring immediate attention.',
        status: 'New',
        assigned_to: null,
        notes: null,
      },
    },
    {
      rating: 5,
      content: 'Warm service and fresh sandwiches every morning!',
      focus_area: 'Product',
      feedback_type: 'Positive Feedback',
      sentiment: 'Positive',
      customer_name: 'Ali Raza',
      daysAgo: 10,
    },
  ];

  for (const sr of seededReviews) {
    const rid = uuid();
    const createdAt = isoDaysAgo(sr.daysAgo);
    db.reviews.set(rid, {
      id: rid,
      business_id: b1Id,
      rating: sr.rating,
      content: sr.content,
      focus_area: sr.focus_area,
      feedback_type: sr.feedback_type,
      sentiment: sr.sentiment,
      customer_name: sr.customer_name,
      source: 'qr',
      created_at: createdAt,
    });

    if (sr.complaint) {
      const cid = uuid();
      db.complaints.set(cid, {
        id: cid,
        review_id: rid,
        business_id: b1Id,
        category_id: findCompCat(sr.complaint.category).id,
        description: sr.content,
        severity: sr.complaint.severity,
        severity_reason: sr.complaint.reason,
        status: sr.complaint.status,
        assigned_to: sr.complaint.assigned_to,
        resolution_notes: sr.complaint.notes,
        source: 'qr',
        created_at: createdAt,
        resolved_at: null,
      });
    }
  }

  const rBakeryId = uuid();
  db.reviews.set(rBakeryId, {
    id: rBakeryId,
    business_id: b2Id,
    rating: 5,
    content: 'Best bakery in town! Fresh sourdough bread and warm service.',
    focus_area: 'Product',
    feedback_type: 'Positive Feedback',
    sentiment: 'Positive',
    customer_name: 'Omar S.',
    created_at: isoDaysAgo(2),
  });

  const rBooksId = uuid();
  db.reviews.set(rBooksId, {
    id: rBooksId,
    business_id: b3Id,
    rating: 5,
    content: 'Wonderful curated book selection and quiet reading corner.',
    focus_area: 'Overall',
    feedback_type: 'Positive Feedback',
    sentiment: 'Positive',
    customer_name: 'Mehwish Z.',
    created_at: isoDaysAgo(3),
  });

  // Seed Notifications for Sunrise Roasters
  const n1Id = uuid();
  db.notifications.set(n1Id, {
    id: n1Id,
    user_id: u1Id,
    title: 'Critical Complaint Received',
    message: '[Billing problems] Charged twice on my card at checkout for the same order.',
    is_read: false,
    created_at: isoDaysAgo(1),
  });
  const n2Id = uuid();
  db.notifications.set(n2Id, {
    id: n2Id,
    user_id: u1Id,
    title: 'New Partnership Request',
    message: 'Crescent Leaf Books wants to establish a business partnership with you.',
    is_read: false,
    created_at: isoDaysAgo(2),
  });

  // Seed Financials for Sunrise Roasters (Current & Previous Month)
  const today = new Date();
  const curM = today.getMonth() + 1;
  const curY = today.getFullYear();
  const prevDate = new Date(curY, curM - 2, 15);
  const prevDateStr = prevDate.toISOString().slice(0, 10);

  const sampleIncomes: Array<[number, string, string, string]> = [
    [42500, 'Sales', 'Walk-in coffee & espresso counter sales', dateDaysAgo(1)],
    [28400, 'Online Orders', 'Morning delivery orders', dateDaysAgo(4)],
    [36200, 'Sales', 'Weekend café revenue', dateDaysAgo(8)],
    [89000, 'Sales', 'Previous month total counter & online sales', prevDateStr],
  ];
  for (const [amount, category, description, record_date] of sampleIncomes) {
    const id = uuid();
    db.incomes.set(id, { id, business_id: b1Id, amount, category, description, record_date });
  }

  const sampleExpenses: Array<[string, number, string, string]> = [
    ['Rent', 35000, 'Monthly shop lease', dateDaysAgo(5)],
    ['Inventory', 22000, 'Coffee beans, milk, and cups', dateDaysAgo(3)],
    ['Utilities', 9500, 'Electricity and high-speed internet', dateDaysAgo(2)],
    ['Marketing', 4500, 'Local flyer & QR standees', dateDaysAgo(7)],
    ['Rent', 35000, 'Previous month shop lease', prevDateStr],
    ['Inventory', 16500, 'Previous month beans & supplies', prevDateStr],
    ['Utilities', 7200, 'Previous month electricity bill', prevDateStr],
  ];
  for (const [catName, amount, description, record_date] of sampleExpenses) {
    const id = uuid();
    db.expenses.set(id, {
      id,
      business_id: b1Id,
      category_id: findExpCat(catName).id,
      amount,
      description,
      record_date,
    });
  }

  const budgetId = uuid();
  db.budgets.set(budgetId, {
    id: budgetId,
    business_id: b1Id,
    total_budget: 100000,
    month: curM,
    year: curY,
    category_limits: [
      { category_id: findExpCat('Rent').id, limit_amount: 35000 },
      { category_id: findExpCat('Inventory').id, limit_amount: 25000 },
      { category_id: findExpCat('Utilities').id, limit_amount: 12000 },
      { category_id: findExpCat('Marketing').id, limit_amount: 8000 },
    ],
  });

  // Seed Referrals
  const ref1Id = uuid();
  db.referrals.set(ref1Id, {
    id: ref1Id,
    partnership_id: p1Id,
    referring_business_id: b1Id,
    receiving_business_id: b2Id,
    customer_name: 'Ayesha Malik',
    notes: 'Referred for sourdough & croissants',
    transaction_amount: 2400,
    status: 'Confirmed',
    confirmation_notes: 'Redeemed 10% pastry offer',
    referral_date: isoDaysAgo(5),
    confirmed_at: isoDaysAgo(4),
  });
  const ref2Id = uuid();
  db.referrals.set(ref2Id, {
    id: ref2Id,
    partnership_id: p1Id,
    referring_business_id: b2Id,
    receiving_business_id: b1Id,
    customer_name: 'Kamran Javed',
    notes: 'Sent over for afternoon espresso',
    transaction_amount: 1150,
    status: 'Pending Business Confirmation',
    confirmation_notes: null,
    referral_date: isoDaysAgo(1),
    confirmed_at: null,
  });

  void now;
}

seedStore();
