# LocalBiz AI

**Customer feedback, complaints, money and local partnerships in one dashboard for small business owners.**

LocalBiz AI helps neighbourhood businesses such as cafÃ©s, bakeries, bookshops and pharmacies hear what their customers say, fix problems before they spread, keep track of their money, and grow by working with nearby businesses. Customers leave feedback by scanning a QR code, with no app or account needed. Google Gemini sorts the feedback and flags urgent complaints. The owner sees everything on one screen.

Built for a GDG hackathon.

![Landing page](docs/screenshots/landing.png)

---

## Try it live (for judges)

**Live app:** https://localbiz-ai-rho.vercel.app

### 1. Log in as a business owner

Go to https://localbiz-ai-rho.vercel.app/login and use any of these accounts. Each one has three months of sales, expenses, a budget, reviews, complaints and partnerships already filled in.

| Business | Email | Password |
|---|---|---|
| Sunrise Roasters (cafÃ©) | `sunrise@localbiz.demo` | `demo1234` |
| Hearth & Crumb Bakery | `hearth@localbiz.demo` | `demo1234` |
| Crescent Leaf Books | `crescent@localbiz.demo` | `demo1234` |

Things to try:
- **Overview:** this month's profit, rating, open complaints and remaining budget.
- **Reviews â†’ Customer Feedback:** press **Gemini Deep Analysis** for an AI summary of all reviews.
- **Reviews â†’ Complaints:** change a complaint's status, or press **AI Reply & Plan**.
- **Finance:** add an income or expense entry and watch the summary and charts update.
- **Partners & Referrals â†’ Partnerships:** Sunrise Roasters has a pending request from Crescent Leaf Books to accept or reject.
- **Partners & Referrals â†’ Find Businesses:** search "pharmacy" or "cafe" and press **Use My Location** to see real nearby shops from Google Maps.

### 2. Be a customer: scan a QR code

Scan a code with your phone camera. It opens the business page, where you can press **Leave a review** without signing up. Then log in as that business owner to see your review in **Customer Feedback**. A low rating with a complaint (for example "I was charged twice") shows up in **Complaints** with a severity.

| Sunrise Roasters | Hearth & Crumb Bakery | Crescent Leaf Books |
|:---:|:---:|:---:|
| <img src="docs/qr/sunrise.png" alt="QR code for Sunrise Roasters" width="200" /> | <img src="docs/qr/hearth.png" alt="QR code for Hearth & Crumb Bakery" width="200" /> | <img src="docs/qr/crescent.png" alt="QR code for Crescent Leaf Books" width="200" /> |
| [Open link](https://localbiz-ai-rho.vercel.app/biz/6af08a3f-302e-4ca5-9e1d-034a8ef9172a) | [Open link](https://localbiz-ai-rho.vercel.app/biz/f49f5e1e-ac98-4f5e-b61f-cde010d1692d) | [Open link](https://localbiz-ai-rho.vercel.app/biz/d24adfc5-7d52-4026-be23-39782260222b) |

You can also browse all businesses at https://localbiz-ai-rho.vercel.app/discover.

> The demo data is shared by everyone testing the app, so you may see changes made by other people.

---

## Contents

- [Try it live (for judges)](#try-it-live-for-judges)
- [The problem](#the-problem)
- [Who it is for](#who-it-is-for)
- [Our solution](#our-solution)
- [Features](#features)
- [Screenshots](#screenshots)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Security and privacy](#security-and-privacy)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Demo accounts](#demo-accounts)
- [Project structure](#project-structure)
- [Testing](#testing)

---

## The problem

Small local businesses run on thin margins and word of mouth, but most of them manage the business with memory, notebooks and scattered apps.

- **Feedback gets lost.** A customer who had a bad experience rarely tells the owner. They leave, or they post a public review. The owner hears about the problem too late, or never.
- **Complaints are not tracked.** When a complaint does arrive, there is no record of who is handling it or whether it was fixed. Serious issues such as a billing error or a food safety problem look the same as minor ones.
- **Money is a guess.** Daily sales and expenses live in a notebook or a spreadsheet. Owners find out they overspent only at the end of the month.
- **Growth tools are built for big companies.** Neighbouring businesses could send customers to each other, but there is no simple way to find good partners or track who sent whom.
- **Existing software is too complex or too expensive** for a two-person shop.

## Who it is for

| User | What they need | What LocalBiz gives them |
|---|---|---|
| **Business owner** | Know what customers think, catch problems early, see if the month is profitable | A dashboard with sorted feedback, a complaint queue, income, expenses, budget and plain-language AI advice |
| **Customer** | A quick way to give feedback and find good local places | Scan a QR code and leave a review in seconds, with no app or sign-up. Browse a directory of local businesses and nearby shops on Google Maps |
| **Platform admin** | Keep the platform healthy | An admin console to manage businesses, users, complaints, partnerships and categories |

## Our solution

1. **The owner signs up and creates a business profile.** LocalBiz generates a public page and a printable QR code.
2. **The owner puts the QR code on tables, receipts or the counter.** Customers scan it and leave a rating and a comment.
3. **Gemini reads every review.** It marks each one as praise, a suggestion or a complaint, detects the sentiment, and gives complaints a category and a severity. Serious complaints alert the owner straight away.
4. **The owner records sales and expenses** and sets a monthly budget. The dashboard shows profit, budget use and overspending warnings, and Gemini gives a short monthly financial health check.
5. **The owner finds partner businesses nearby,** agrees on referral terms, and both sides track the customers they send each other.

---

## Features

### For business owners
- **Overview dashboard:** reviews, average rating, open complaints, monthly income, expenses, profit, remaining budget, partnerships and referrals on one screen.
- **Customer feedback with AI insights:** every review is classified automatically. Gemini Deep Analysis summarises what customers love and what keeps going wrong.
- **Complaint management:** severity (Low to Critical), status, owner assignment and resolution notes. "AI Reply & Plan" drafts a reply to the customer and an action plan.
- **Google reviews import:** link your Google Maps listing and pull its reviews into the same queue (needs a Google Maps API key).
- **Income and expenses:** record entries by category, with custom categories.
- **Budget planning:** a monthly budget with per-category limits and alerts when spending gets close.
- **Financial summary and AI advice:** month-on-month comparison, top spending categories, and practical cost-saving ideas.
- **Partnerships and referrals:** AI-suggested partner matches, partnership requests with reward terms, referral logging and confirmation.
- **Business analytics:** ratings, complaint trends and monthly profit charts.
- **QR code:** a downloadable QR code that opens the review form.

### For customers
- **QR review form:** works on any phone, shows which business you are reviewing, and needs no account.
- **Public business pages:** details, opening hours, recent reviews and partner offers.
- **Business discovery:** search LocalBiz businesses by category, rating and distance, plus **real nearby shops from Google Maps** (via SerpAPI) with ratings, opening status, a call button and directions.

### For admins
- An admin console to manage businesses, users and roles, complaints across the platform, partnerships and categories, protected by an admin passcode.

---

## Screenshots

### Owner dashboard
![Overview dashboard](docs/screenshots/dashboard.png)

### Customer feedback with AI insights
![Customer feedback and AI summary](docs/screenshots/feedback.png)

### Complaint management
![Complaints with severity, status and AI reply](docs/screenshots/complaints.png)

### Finance

| Profit and loss summary | Budget planning |
|---|---|
| ![Finance summary](docs/screenshots/finance.png) | ![Budget planning](docs/screenshots/budget.png) |

### Partnerships and QR code

| Partnerships | QR code |
|---|---|
| ![Partnerships](docs/screenshots/partnerships.png) | ![QR code](docs/screenshots/qr-code.png) |

### What customers see

| Review form after scanning the QR code | Public business page |
|---|---|
| <img src="docs/screenshots/mobile-review.png" alt="Mobile review form" width="320" /> | ![Public business page](docs/screenshots/public-business.png) |

### Nearby businesses from Google Maps
![Discovery with real nearby shops](docs/screenshots/discover-nearby.png)

### Sign up and log in

| Register | Log in |
|---|---|
| ![Register](docs/screenshots/register.png) | ![Log in](docs/screenshots/login.png) |

### Admin console
![Admin console](docs/screenshots/admin.png)

---

## How it works

```mermaid
flowchart LR
    C[Customer phone] -- scans QR code --> R[Review form]
    R --> API[Express API]
    O[Owner dashboard] --> API
    A[Admin console] --> API
    API --> G[Google Gemini<br/>classify, summarise, advise]
    API --> S[SerpAPI<br/>nearby Google Maps places]
    API --> P[(Supabase PostgreSQL)]
```

- Locally, one Node.js server serves both the React app and the `/api` routes. On Vercel, the React app is served as static files and the API runs as a serverless function.
- Data is kept in memory for fast reads and written to PostgreSQL in the background. Writes to the same record always reach the database in order. If no database is configured, the app runs fully in memory with seeded demo data.
- All AI and search calls happen on the server. API keys never reach the browser.
- If Gemini is not configured, feedback is still classified with a built-in rule-based classifier, so the app works without any keys.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, React Router 7, Vite 8, Tailwind CSS 4, Recharts, Lucide icons |
| Backend | Node.js, Express 5, TypeScript (run with `tsx`) |
| Database | PostgreSQL on Supabase (`pg`) |
| AI | Google Gemini (`@google/genai`) |
| Places | SerpAPI Google Maps engine; Google Places API for linking an owner's listing |
| Auth | JWT in an HttpOnly cookie, bcrypt password hashing |
| Other | `qrcode` for QR generation, `multer` for image uploads |

## Security and privacy

- **Protected routes:** every dashboard page checks the session with the server. Opening a private URL while logged out redirects to the login page, then back to the requested page after login.
- **Server-side checks:** every owner and admin API route requires a valid session, and owners can only read or change their own business data.
- **Sessions:** signed JWTs in an HttpOnly cookie. Cross-site write requests are blocked.
- **Passwords:** hashed with bcrypt. Registration requires at least 8 characters with a letter and a number. Password hashes are never returned by the API.
- **Login protection:** repeated failed logins are rate limited.
- **Private data is not cached:** API responses are sent with `Cache-Control: no-store`, so pressing Back after logout does not show old data.
- **CORS:** only the app's own origin and origins you list can make credentialed requests.
- **Errors:** users get generic messages. Details are logged on the server only.
- **Secrets:** kept in `.env`, which is ignored by git.

---

## Getting started

### Requirements
- Node.js 22 or newer
- Optional: a Supabase project (or any PostgreSQL database), a Gemini API key, a SerpAPI key

### 1. Clone and install

```bash
git clone https://github.com/zainabawan994/Localbiz_ai.git
cd Localbiz_ai
npm install
```

### 2. Configure

Copy the example file and fill in what you have. Every key is optional. Without them the app runs in memory with demo data.

```bash
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
```

Generate a session secret and paste it into `SECRET_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Run

```bash
npm run dev
```

Open **http://localhost:3000**. On the first run with an empty database, the server creates the tables and seeds the demo data.

### Production build

```bash
npm run build
npm start                   # Windows PowerShell: $env:NODE_ENV="production"; npx tsx server.ts
```

### Deploy to Vercel

The repo includes `vercel.json` and `scripts/build-vercel.mjs`, which build the React app as static files and the Express API as a single Vercel function using the [Build Output API](https://vercel.com/docs/build-output-api/v3).

1. Import the GitHub repo in Vercel. Leave the framework, build and output settings empty; `vercel.json` sets them.
2. In **Project Settings â†’ Environment Variables**, add `DATABASE_URL`, `SECRET_KEY`, `ADMIN_PASSCODE`, and optionally `GEMINI_API_KEY`, `SERPAPI_KEY` and `GOOGLE_MAPS_API_KEY`.
3. Deploy. Every push to `main` redeploys automatically.

**A database is required on Vercel.** Vercel runs many short-lived copies of the API, so each request loads fresh data from PostgreSQL and saves its changes before replying. Without `DATABASE_URL`, each copy would keep its own separate data in memory.

Limits on Vercel: image uploads are capped at about 4.5 MB per request, and rate limits and the nearby-search cache are kept separately in each function copy.

### Other commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the server with the Vite dev middleware on port 3000 |
| `npm run build` | Build the frontend into `dist/` |
| `npm run build:vercel` | Build the frontend and the API function into `.vercel/output` |
| `npm start` | Serve the built app in production mode |
| `npm run lint` | Lint the frontend with oxlint |

## Environment variables

Set these in `.env` at the project root. Never commit `.env`.

| Variable | Required | Description |
|---|---|---|
| `SECRET_KEY` | Recommended | Signs login sessions. Without it, a random key is used and everyone is logged out when the server restarts. |
| `DATABASE_URL` | Optional | PostgreSQL connection string. Without it, data is kept in memory only. |
| `GEMINI_API_KEY` | Optional | Enables AI classification, summaries, complaint replies, financial advice and partner matching. |
| `SERPAPI_KEY` | Optional | Enables real nearby businesses on the Discovery page. |
| `GOOGLE_MAPS_API_KEY` | Optional | Lets owners link their Google Maps listing and import Google reviews. |
| `ADMIN_PASSCODE` | Recommended | Passcode for the admin console. If it is not set, the first person to open `/admin` can claim the admin account. |
| `FRONTEND_URL`, `ALLOWED_ORIGINS` | Optional | Extra origins allowed to call the API, if the frontend is hosted elsewhere. |
| `PORT` | Optional | Server port, default `3000`. |

**Supabase tip:** use the **Session pooler** connection string from *Connect* in the Supabase dashboard. It starts with `postgresql://postgres.<project-ref>:...@aws-0-<region>.pooler.supabase.com:5432/postgres`. The direct `db.<ref>.supabase.co` host is IPv6-only and fails on many networks.

## Demo accounts

The seeded data includes three businesses. Log in as an owner with:

| Business | Email | Password |
|---|---|---|
| Sunrise Roasters (cafÃ©) | `sunrise@localbiz.demo` | `demo1234` |
| Hearth & Crumb Bakery | `hearth@localbiz.demo` | `demo1234` |
| Crescent Leaf Books | `crescent@localbiz.demo` | `demo1234` |

Admin console: open `/admin` and sign in with the `ADMIN_PASSCODE` from your `.env`.

## Project structure

```
Localbiz_ai/
â”œâ”€â”€ server.ts                 # Local entry point: API plus the frontend on one port
â”œâ”€â”€ vercel.json               # Vercel build settings
â”œâ”€â”€ scripts/build-vercel.mjs  # Builds static files and the API function for Vercel
â”œâ”€â”€ server/
â”‚   â”œâ”€â”€ app.ts                # Shared Express setup: security middleware and all /api routes
â”‚   â”œâ”€â”€ vercel.ts             # Vercel function entry: fresh data per request, saves before replying
â”‚   â”œâ”€â”€ auth.ts               # Register, login, sessions, requireAuth / requireAdmin
â”‚   â”œâ”€â”€ routes.ts             # Owner and public API (business, feedback, finance, partnerships...)
â”‚   â”œâ”€â”€ adminRoutes.ts        # Admin console API
â”‚   â”œâ”€â”€ ai.ts                 # Gemini prompts and the fallback classifier
â”‚   â”œâ”€â”€ serpapi.ts            # Nearby search via SerpAPI (cached)
â”‚   â”œâ”€â”€ googlePlaces.ts       # Google Places listing link and review import
â”‚   â”œâ”€â”€ security.ts           # Headers, CORS, rate limiting, error handler
â”‚   â”œâ”€â”€ db.ts                 # PostgreSQL schema, loading and background writes
â”‚   â”œâ”€â”€ store.ts              # Data types and seeded demo data
â”‚   â””â”€â”€ env.ts                # Loads .env
â”œâ”€â”€ frontend/
â”‚   â”œâ”€â”€ index.html
â”‚   â””â”€â”€ src/
â”‚       â”œâ”€â”€ App.jsx           # Routes
â”‚       â”œâ”€â”€ context/          # AuthContext (session state)
â”‚       â”œâ”€â”€ components/       # ProtectedRoute, GuestRoute, forms, layout pieces
â”‚       â”œâ”€â”€ layouts/          # Dashboard layout and sidebar
â”‚       â”œâ”€â”€ pages/            # Landing, auth, dashboard, public and admin pages
â”‚       â””â”€â”€ api/client.js     # Axios client
â””â”€â”€ docs/screenshots/         # Images used in this README
```

## Testing

Before release we ran an end-to-end test against a live server and the Supabase database:

- **135 API checks** covering security headers, route protection, registration and login, business profiles, QR codes, uploads, public reviews, complaints, finance, partnerships, referrals, isolation between owners, the admin console, nearby search, and that every record is saved to and deleted from the database.
- **43 browser checks** covering every page on desktop and mobile, login redirects, logout and the Back button, form validation, the sidebar, charts and nearby search.

All checks passed. The only exceptions were two AI requests that hit Gemini's rate limit during the fast test run; both worked when retried.

