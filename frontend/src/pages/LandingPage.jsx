import { Link } from 'react-router-dom'

export default function LandingPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-20 text-center">
      <span className="inline-block px-3 py-1 text-xs font-semibold tracking-wide uppercase rounded-full bg-indigo-100 text-indigo-700 mb-4">
        Transparent Study-Abroad Planning
      </span>
      <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight mb-6">
        Discover Universities, Real Costs & Verified Visa Rules in One Place
      </h1>
      <p className="text-lg text-slate-600 max-w-2xl mx-auto mb-10">
        Unimap replaces scattered portals with verified program deadlines, proof-of-funds rules,
        real-time policy alerts, and alumni mentorship.
      </p>
      <div className="flex flex-wrap justify-center gap-4">
        <Link
          to="/register/student"
          className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-sm"
        >
          Register as Student
        </Link>
        <Link
          to="/register/mentor"
          className="px-6 py-3 rounded-xl bg-white border border-slate-300 hover:border-indigo-400 text-slate-800 font-semibold"
        >
          Apply as Mentor
        </Link>
        <Link
          to="/register/partner"
          className="px-6 py-3 rounded-xl bg-white border border-slate-300 hover:border-emerald-500 text-slate-800 font-semibold"
        >
          Partner Agency Portal
        </Link>
        <Link
          to="/login"
          className="px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold"
        >
          Sign In
        </Link>
      </div>
    </div>
  )
}
