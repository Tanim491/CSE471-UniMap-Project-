import { NavLink } from 'react-router-dom'

const STUDENT_NAV_ITEMS = [
  { to: '/student/dashboard', label: 'Overview', end: true },
  { to: '/student/universities', label: 'University Search' },
  { to: '/student/recommendations', label: 'Recommendations' },
  { to: '/student/cost-estimator', label: 'Cost Estimator' },
  { to: '/student/scholarships', label: 'Scholarship Finder' },
  { to: '/student/visa-funds', label: 'Visa Proof of Funds' },
  { to: '/student/mentors', label: 'Mentor Matching' },
  { to: '/student/marketplace', label: 'Partner Marketplace' },
  { to: '/student/programs', label: 'Program Search' },
  { to: '/student/shortlist', label: 'Shortlist & Alerts' },
  { to: '/student/supervisors', label: 'Find Supervisors' },
  { to: '/student/visa-guide', label: 'Visa Pathway Guide' },
  { to: '/student/arrival', label: 'Arrival Guide' },
  { to: '/student/jobs', label: 'Part-time Jobs' },
  { to: '/student/housing', label: 'Housing & Commute' },
]

export default function StudentPageShell({ title, subtitle, actions, children }) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Sub-navigation bar across all student pages */}
      <nav
        aria-label="Student Portal Navigation"
        className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200"
      >
        {STUDENT_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-indigo-700 hover:border-indigo-300'
              }`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>

      {/* Optional compact page header */}
      {(title || actions) && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            {title && <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{title}</h1>}
            {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}

      {children}
    </div>
  )
}
