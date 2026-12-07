import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const dashboardPath = user ? `/${user.role}/dashboard` : '/'

  return (
    <nav className="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link to={dashboardPath} className="flex items-center gap-2 font-bold text-xl text-indigo-700">
          <span>Unimap</span>
        </Link>

        <div className="flex items-center gap-4 text-sm">
          {user ? (
            <>
              <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-medium capitalize">
                {user.role}
              </span>
              <span className="text-slate-600 hidden sm:inline">{user.name}</span>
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
            </>
          )}
        </div>
      </div>
    </nav>
  )
}
