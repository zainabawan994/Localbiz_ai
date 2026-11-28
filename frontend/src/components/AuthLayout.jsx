import { Link } from 'react-router-dom';

const CURRENT_YEAR = new Date().getFullYear();

/** Shared two-column layout for the login and register pages. */
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-paper">
      <aside className="hidden lg:flex flex-col justify-between bg-forest p-12 text-white">
        <Link to="/" className="font-serif text-2xl">
          LocalBiz
        </Link>
        <div className="max-w-md">
          <p className="font-serif text-4xl leading-tight">
            Feedback, complaints and your monthly numbers in one place.
          </p>
          <p className="mt-4 text-white/70">
            Built for small business owners who want to see what needs attention each day.
          </p>
        </div>
        <p className="text-sm text-white/50">© {CURRENT_YEAR} LocalBiz</p>
      </aside>

      <main className="flex flex-col justify-center px-5 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Link to="/" className="mb-10 block font-serif text-2xl text-ink lg:hidden">
            LocalBiz
          </Link>
          <h1 className="font-serif text-4xl text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
