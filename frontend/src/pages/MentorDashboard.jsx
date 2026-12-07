import { useAuth } from '../context/AuthContext'

export default function MentorDashboard() {
  const { user } = useAuth()

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm">
        <span className="inline-block px-3 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 mb-3">
          Verified & Approved Mentor
        </span>
        <h1 className="text-2xl font-bold text-slate-900">Welcome, {user?.name}</h1>
        <p className="text-slate-600 mt-1">
          {user?.program} @ {user?.university} (Class of {user?.graduation_year})
        </p>

        <div className="mt-6 p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600">
          Your mentor account is active. You are ready to integrate Module 1.3 (Availability Slots & Session Bookings).
        </div>
      </div>
    </div>
  )
}
