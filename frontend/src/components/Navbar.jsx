import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const dashboardPath = user ? `/${user.role}/dashboard` : '/'

  const navPillClass = ({ isActive }) =>
    `px-3.5 py-1.5 rounded-lg text-sm font-medium transition ${
      isActive
        ? 'bg-slate-900 text-white shadow-sm'
        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
    }`

  return (
    <nav className="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link
          to={dashboardPath}
          className="px-4 py-1.5 rounded-full bg-sky-200/80 text-slate-900 font-bold text-lg tracking-tight hover:bg-sky-200 transition"
        >
          Unimap
        </Link>

        <div className="flex items-center gap-2 sm:gap-3 text-sm">
          {user ? (
            <>
              {user.role === 'student' && (
                <div className="flex items-center gap-2 mr-1 sm:mr-3">
                  <NavLink to="/student/dashboard" className={navPillClass}>
                    Home
                  </NavLink>
                  <NavLink to="/student/shortlist" className={navPillClass}>
                    Shortlist
                  </NavLink>
                  <NavLink to="/student/roadmap" className={navPillClass}>
                    Roadmap
                  </NavLink>
                  <NavLink to="/student/vault" className={navPillClass}>
                    Document Vault
                  </NavLink>
                </div>
              )}

              <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-medium capitalize hidden md:inline">
                {user.role}
              </span>
              <span className="text-slate-600 hidden lg:inline">{user.name}</span>
              <button
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-slate-600 hover:text-indigo-700 font-medium">
                Log in
              </Link>
              <Link
                to="/register/student"
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
              >
                Student Sign Up
              </Link>
              <Link
                to="/register/mentor"
                className="px-3.5 py-1.5 rounded-lg border border-indigo-600 text-indigo-600 hover:bg-indigo-50 font-medium"
              >
                Apply as Mentor
              </Link>
              <Link
                to="/register/partner"
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium"
              >
                Partner Sign Up
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}
