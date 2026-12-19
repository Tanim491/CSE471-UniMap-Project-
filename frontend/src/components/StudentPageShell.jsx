import { Link } from 'react-router-dom'

// Page frame used by every student page (Figma layout):
// optional breadcrumb, big title, grey subtitle, actions on the right.
// All feature links now live in the top Navbar ("More" holds the rest).
//
// breadcrumb = [{ label: 'Discover', to: '/student/universities' }, { label: 'Compare' }]
export default function StudentPageShell({ title, subtitle, actions, breadcrumb, children }) {
  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6">
      {(title || actions || breadcrumb) && (
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {breadcrumb && (
              <p className="mb-1.5 text-[13px] font-medium text-slate-500">
                {breadcrumb.map((b, i) => (
                  <span key={b.label}>
                    {i > 0 && ' / '}
                    {b.to ? (
                      <Link to={b.to} className="hover:text-brand-600">
                        {b.label}
                      </Link>
                    ) : (
                      b.label
                    )}
                  </span>
                ))}
              </p>
            )}
            {title && <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ink sm:text-[32px]">{title}</h1>}
            {subtitle && <p className="mt-1.5 text-[15px] text-slate-500">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}

      {children}
    </div>
  )
}
