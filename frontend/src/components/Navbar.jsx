import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api/client'
import Logo from './Logo'

// Main links, as in the Figma top bar.
const STUDENT_MAIN = [
  { to: '/student/universities', label: 'Discover' },
  { to: '/student/compare', label: 'Compare' },
  { to: '/student/cost-estimator', label: 'Cost Estimator' },
  { to: '/student/scholarships', label: 'Scholarships' },
  { to: '/student/visa-guide', label: 'Visa' },
  { to: '/student/roadmap', label: 'Roadmap' },
  { to: '/student/vault', label: 'Vault' },
]

// Every other student feature lives in the "More" menu.
const STUDENT_MORE = [
  { to: '/student/dashboard', label: 'Overview' },
  { to: '/student/recommendations', label: 'Recommendations' },
  { to: '/student/city-life', label: 'City Life' },
  { to: '/student/decisions', label: 'Decisions & Offers' },
  { to: '/student/programs', label: 'Program Search' },
  { to: '/student/shortlist', label: 'Shortlist & Alerts' },
  { to: '/student/visa-funds', label: 'Visa Proof of Funds' },
  { to: '/student/mentors', label: 'Mentor Matching' },
  { to: '/student/marketplace', label: 'Partner Marketplace' },
  { to: '/student/supervisors', label: 'Find Supervisors' },
  { to: '/student/arrival', label: 'Arrival Guide' },
  { to: '/student/jobs', label: 'Part-time Jobs' },
  { to: '/student/housing', label: 'Housing & Commute' },
]

function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'U'
}

// Close a dropdown when the user clicks outside it.
function useOutsideClose(open, setOpen) {
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open, setOpen])
  return ref
}

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const [userOpen, setUserOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [alertCount, setAlertCount] = useState(0)
  const moreRef = useOutsideClose(moreOpen, setMoreOpen)
  const userRef = useOutsideClose(userOpen, setUserOpen)

  // Close menus after navigating.
  useEffect(() => {
    setMoreOpen(false)
    setUserOpen(false)
    setMobileOpen(false)
  }, [location.pathname])

  // Red dot on the bell when the student has deadline alerts.
  useEffect(() => {
    if (user?.role !== 'student') return
    api.get('/api/student/alerts')
      .then((res) => setAlertCount(Array.isArray(res.data) ? res.data.length : 0))
      .catch(() => setAlertCount(0))
  }, [user])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const home = user ? `/${user.role}/dashboard` : '/'
  const isStudent = user?.role === 'student'
  const moreActive = STUDENT_MORE.some((i) => location.pathname.startsWith(i.to))

  const linkClass = ({ isActive }) =>
    `relative flex h-[71px] items-center px-1 text-[15px] font-medium transition-colors ${
      isActive ? 'text-brand-600' : 'text-slate-600 hover:text-ink'
    }`

  return (
    <nav className="sticky top-0 z-[1100] border-b border-[#ebe8f5] bg-white">
      <div className="mx-auto flex h-[71px] max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
        <Link to={home} aria-label="Unimap home">
          <Logo />
        </Link>

        {isStudent && (
          <div className="hidden items-center gap-7 lg:flex">
            {STUDENT_MAIN.map((item) => (
              <NavLink key={item.to} to={item.to} className={linkClass}>
                {({ isActive }) => (
                  <>
                    {item.label}
                    {isActive && <span className="absolute inset-x-[-4px] bottom-0 h-[3px] rounded-full bg-brand-600" />}
                  </>
                )}
              </NavLink>
            ))}
            <div ref={moreRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                className={`relative flex h-[71px] items-center gap-1 text-[15px] font-medium ${
                  moreActive ? 'text-brand-600' : 'text-slate-600 hover:text-ink'
                }`}
              >
                More <Chevron />
                {moreActive && <span className="absolute inset-x-[-4px] bottom-0 h-[3px] rounded-full bg-brand-600" />}
              </button>
              {moreOpen && (
                <div className="card absolute right-0 top-[62px] w-60 p-1.5">
                  {STUDENT_MORE.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        `block rounded-lg px-3 py-2 text-sm ${
                          isActive ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-700 hover:bg-[#f7f6fb]'
                        }`
                      }
                    >
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center gap-3">
          {user ? (
            <>
              {isStudent && (
                <Link
                  to="/student/shortlist"
                  title={alertCount ? `${alertCount} deadline alerts` : 'No new alerts'}
                  className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[#ebe8f5] text-slate-600 hover:bg-[#f7f6fb]"
                >
                  <BellIcon />
                  {alertCount > 0 && <span className="absolute right-2 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-red-500" />}
                </Link>
              )}
              <div ref={userRef} className="relative">
                <button
                  type="button"
                  onClick={() => setUserOpen((v) => !v)}
                  className="flex items-center gap-1.5 text-slate-600"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                    {initials(user.name)}
                  </span>
                  <Chevron />
                </button>
                {userOpen && (
                  <div className="card absolute right-0 top-12 w-56 p-1.5">
                    <div className="px-3 py-2">
                      <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                      <p className="text-xs capitalize text-slate-500">{user.role}</p>
                    </div>
                    <div className="my-1 h-px bg-[#ebe8f5]" />
                    <Link to={home} className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-[#f7f6fb]">
                      Dashboard
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                    >
                      Log out
                    </button>
                  </div>
                )}
              </div>
              {isStudent && (
                <button
                  type="button"
                  onClick={() => setMobileOpen((v) => !v)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#ebe8f5] lg:hidden"
                  aria-label="Open menu"
                >
                  ☰
                </button>
              )}
            </>
          ) : (
            <>
              <Link to="/login" className="px-2 text-sm font-medium text-slate-600 hover:text-brand-600">
                Log in
              </Link>
              <Link
                to="/register/student"
                className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Student sign up
              </Link>
              <Link
                to="/register/mentor"
                className="hidden rounded-xl border border-[#ebe8f5] px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-[#f7f6fb] md:inline-block"
              >
                Mentor
              </Link>
              <Link
                to="/register/partner"
                className="hidden rounded-xl border border-[#ebe8f5] px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-[#f7f6fb] md:inline-block"
              >
                Partner
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Small screens: all student links in one drop-down list */}
      {isStudent && mobileOpen && (
        <div className="border-t border-[#ebe8f5] bg-white px-4 py-3 lg:hidden">
          <div className="grid grid-cols-2 gap-1">
            {[...STUDENT_MAIN, ...STUDENT_MORE].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-700'}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </nav>
  )
}

function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M5 7.5l5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function BellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8zM10 20a2 2 0 004 0"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
