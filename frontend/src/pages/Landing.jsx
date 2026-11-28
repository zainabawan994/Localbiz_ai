import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_LINKS = [
  { href: '#product', label: 'Product' },
  { href: '#how-it-works', label: 'How it works' },
  { to: '/discover', label: 'Directory' },
];

const FEATURES = [
  {
    title: 'Customer feedback',
    text: 'Customers scan a QR code and leave a review in seconds. Each one is sorted into praise, suggestions and complaints, and Google reviews can be imported alongside.',
  },
  {
    title: 'Complaints',
    text: 'Every complaint gets a severity and a status. Serious ones alert you straight away, with a suggested reply ready to send.',
  },
  {
    title: 'Money',
    text: 'Record sales and expenses, set a monthly budget with per-category limits, and get a short monthly summary of how the business is doing.',
  },
  {
    title: 'Partners and referrals',
    text: 'Find nearby businesses that complement yours, agree on referral terms, and track the customers you send each other.',
  },
];

const STEPS = [
  { title: 'Set up your profile', text: 'Add your details and opening hours. Your public page and QR code are created automatically.' },
  { title: 'Put the QR code out', text: 'On tables, receipts or the counter. Customers do not need an app or an account.' },
  { title: 'Check in once a day', text: 'See new feedback, open complaints and this month’s numbers on one screen.' },
];

function NavItem({ item, className, onClick }) {
  return item.to ? (
    <Link to={item.to} className={className} onClick={onClick}>
      {item.label}
    </Link>
  ) : (
    <a href={item.href} className={className} onClick={onClick}>
      {item.label}
    </a>
  );
}

function Header() {
  const { isAuthenticated } = useAuth();
  const [open, setOpen] = useState(false);

  const actions = isAuthenticated ? (
    <Link to="/dashboard" className="rounded-md bg-forest px-4 py-2 text-center text-sm font-medium text-white hover:bg-forest-dark">
      Dashboard
    </Link>
  ) : (
    <>
      <Link to="/login" className="px-3 py-2 text-center text-sm font-medium text-ink hover:text-forest">
        Log in
      </Link>
      <Link to="/register" className="rounded-md bg-forest px-4 py-2 text-center text-sm font-medium text-white hover:bg-forest-dark">
        Sign up
      </Link>
    </>
  );

  return (
    <header className="border-b border-line bg-paper">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
        <Link to="/" className="font-serif text-2xl text-ink">
          LocalBiz
        </Link>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Main">
          {NAV_LINKS.map((item) => (
            <NavItem key={item.label} item={item} className="text-sm text-muted hover:text-ink" />
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">{actions}</div>

        <button
          type="button"
          className="p-2 text-ink md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? 'Close menu' : 'Open menu'}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-line px-5 pb-5 pt-2 md:hidden">
          <nav className="flex flex-col" aria-label="Mobile">
            {NAV_LINKS.map((item) => (
              <NavItem
                key={item.label}
                item={item}
                onClick={() => setOpen(false)}
                className="border-b border-line py-3 text-sm text-ink"
              />
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2">{actions}</div>
        </div>
      )}
    </header>
  );
}

/** A quiet, product-like summary panel. Figures are illustrative. */
function SummaryPanel() {
  const rows = [
    { label: 'Income', value: 'Rs 412,300' },
    { label: 'Expenses', value: 'Rs 328,150' },
    { label: 'Net profit', value: 'Rs 84,150', strong: true },
  ];
  return (
    <div className="rounded-lg border border-line bg-white" aria-hidden="true">
      <div className="flex items-baseline justify-between border-b border-line px-6 py-4">
        <p className="text-sm font-medium text-ink">Sunrise Roasters</p>
        <p className="text-xs text-muted">This month</p>
      </div>

      <dl className="px-6">
        {rows.map((r) => (
          <div key={r.label} className="flex justify-between border-b border-line py-3 text-sm">
            <dt className="text-muted">{r.label}</dt>
            <dd className={`tabular-nums ${r.strong ? 'font-semibold text-ink' : 'text-ink'}`}>{r.value}</dd>
          </div>
        ))}
        <div className="flex justify-between border-b border-line py-3 text-sm">
          <dt className="text-muted">Average rating</dt>
          <dd className="tabular-nums text-ink">4.6 from 128 reviews</dd>
        </div>
      </dl>

      <div className="px-6 py-5">
        <p className="text-xs font-medium uppercase tracking-wider text-muted">Needs attention</p>
        <div className="mt-3 border-l-2 border-clay pl-4">
          <p className="text-sm text-ink">“Coffee arrived cold and the order was 20 minutes late.”</p>
          <p className="mt-1 text-xs text-muted">Delivery · High severity · 2 hours ago</p>
        </div>
      </div>
    </div>
  );
}

function Hero() {
  const { isAuthenticated } = useAuth();
  return (
    <section className="bg-paper">
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 py-20 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:py-28">
        <div>
          <h1 className="font-serif text-5xl leading-[1.05] text-ink sm:text-6xl">
            Know how your business is doing, every day.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
            LocalBiz brings customer feedback, complaints and your monthly numbers together, so small business owners
            can see what needs attention without digging through notebooks and spreadsheets.
          </p>
          <div className="mt-9 flex flex-col gap-4 sm:flex-row sm:items-center">
            <Link
              to={isAuthenticated ? '/dashboard' : '/register'}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-forest px-6 py-3 font-medium text-white hover:bg-forest-dark"
            >
              {isAuthenticated ? 'Open dashboard' : 'Create an account'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            {!isAuthenticated && (
              <Link to="/login" className="text-center font-medium text-forest underline-offset-4 hover:underline">
                Try the demo
              </Link>
            )}
          </div>
        </div>
        <SummaryPanel />
      </div>
    </section>
  );
}

function Product() {
  return (
    <section id="product" className="scroll-mt-8 border-t border-line bg-white py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="max-w-2xl">
          <h2 className="font-serif text-4xl leading-tight text-ink">One place for the parts of the business that usually get lost.</h2>
        </div>
        <div className="mt-16 grid gap-x-12 gap-y-12 md:grid-cols-2">
          {FEATURES.map((f, i) => (
            <div key={f.title} className="border-t border-ink/80 pt-6">
              <p className="text-xs tabular-nums text-muted">0{i + 1}</p>
              <h3 className="mt-2 text-lg font-semibold text-ink">{f.title}</h3>
              <p className="mt-3 max-w-md leading-relaxed text-muted">{f.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-8 border-t border-line bg-paper py-24">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 sm:px-8 lg:grid-cols-[1fr_2fr]">
        <h2 className="font-serif text-4xl leading-tight text-ink">Ready in an afternoon.</h2>
        <ol className="divide-y divide-line border-y border-line">
          {STEPS.map((s, i) => (
            <li key={s.title} className="grid gap-2 py-6 sm:grid-cols-[3rem_1fr]">
              <span className="font-serif text-2xl text-clay">{i + 1}</span>
              <div>
                <h3 className="font-semibold text-ink">{s.title}</h3>
                <p className="mt-1 text-muted">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export default function Landing() {
  return (
    <div className="min-h-screen bg-paper font-sans text-ink antialiased">
      <Header />
      <main>
        <Hero />
        <Product />
        <HowItWorks />
      </main>
    </div>
  );
}
