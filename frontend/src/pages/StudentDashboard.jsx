import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import StudentPageShell from '../components/StudentPageShell'

export default function StudentDashboard() {
  const { user } = useAuth()
  const [programs, setPrograms] = useState([])
  const [countries, setCountries] = useState([])
  const [shortlists, setShortlists] = useState([])
  const [universitiesCount, setUniversitiesCount] = useState(0)
  const [bookings, setBookings] = useState([])
  const [activityTab, setActivityTab] = useState('alerts')
  const [tipForm, setTipForm] = useState({ country_id: '', content: '' })
  const [outcomeForm, setOutcomeForm] = useState({
    program_id: '',
    gpa: '3.6',
    test_score: 'IELTS 7.0',
    admission_year: 2026,
    decision: 'admitted',
  })
  const [notice, setNotice] = useState('')

  const loadData = async () => {
    const [aRes, pRes, cRes, sRes, uRes, bRes] = await Promise.all([
      api.get('/api/student/alerts'),
      api.get('/api/student/programs'),
      api.get('/api/student/countries'),
      api.get('/api/student/shortlists'),
      api.get('/api/student/universities').catch(() => ({ data: [] })),
      api.get('/api/mentorship/bookings').catch(() => ({ data: [] })),
    ])
    setPrograms(pRes.data)
    setCountries(cRes.data)
    setShortlists(sRes.data)
    setUniversitiesCount(uRes.data.length)
    setBookings(bRes.data)

    if (cRes.data.length && !tipForm.country_id) {
      setTipForm((f) => ({ ...f, country_id: String(cRes.data[0].id) }))
    }
    if (pRes.data.length && !outcomeForm.program_id) {
      setOutcomeForm((f) => ({ ...f, program_id: String(pRes.data[0].id) }))
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const shortlistedPrograms = useMemo(() => {
    const ids = new Set(shortlists.map((s) => s.program_id))
    return programs.filter((p) => ids.has(p.id))
  }, [programs, shortlists])

  const unreadCount = useMemo(
    () => alerts.filter((a) => !a.is_read).length,
    [alerts]
  )

  const activeBookings = useMemo(
    () => bookings.filter((b) => ['pending', 'confirmed', 'rescheduled'].includes(b.status)),
    [bookings]
  )

  const submitTip = async (e) => {
    e.preventDefault()
    await api.post('/api/student/tips', {
      country_id: Number(tipForm.country_id),
      content: tipForm.content,
    })
    setTipForm({ ...tipForm, content: '' })
    setNotice('Tip submitted for admin moderation!')
  }

  const submitOutcome = async (e) => {
    e.preventDefault()
    await api.post('/api/student/outcomes', {
      ...outcomeForm,
      program_id: Number(outcomeForm.program_id),
      gpa: Number(outcomeForm.gpa),
      admission_year: Number(outcomeForm.admission_year),
    })
    setNotice('Admission outcome submitted for admin moderation!')
  }

  const featureCards = [
    {
      title: 'University Search',
      badge: `${universitiesCount} Universities`,
      badgeColor: 'bg-indigo-50 text-indigo-700',
      description: 'Filter universities by country, degree, tuition & language, explore the map, or compare up to 4 side-by-side.',
      to: '/student/universities',
      cta: 'Explore Universities →',
    },
    {
      title: 'Scholarship Finder',
      badge: 'Match & Stack',
      badgeColor: 'bg-emerald-50 text-emerald-700',
      description: 'Calculate eligibility match scores and discover combinable scholarships to lower your real study cost.',
      to: '/student/scholarships',
      cta: 'Find Scholarships →',
    },
    {
      title: 'Student-Mentor Matching',
      badge: 'Free Guidance ($0)',
      badgeColor: 'bg-emerald-100 text-emerald-800',
      description: `Match by country, field, degree & background. ${
        activeBookings.length > 0
          ? `${activeBookings.length} active session${activeBookings.length > 1 ? 's' : ''} scheduled.`
          : 'Book a free short chat from open slots.'
      }`,
      to: '/student/mentors',
      cta: 'Match with Mentors →',
    },
    {
      title: 'Program Search',
      badge: `${programs.length} Programs`,
      badgeColor: 'bg-slate-100 text-slate-700',
      description: 'Search verified Bachelor, Masters & PhD programs with tuition, deadlines, and admission requirements.',
      to: '/student/programs',
      cta: 'Browse Programs →',
    },
    {
      title: 'University / Program Shortlist',
      badge: `${shortlistedPrograms.length} Saved`,
      badgeColor: 'bg-amber-50 text-amber-800',
      description:
        shortlistedPrograms.length > 0
          ? `Saved: ${shortlistedPrograms.slice(0, 2).map((p) => p.name).join(', ')}${shortlistedPrograms.length > 2 ? ` +${shortlistedPrograms.length - 2} more` : ''}.`
          : 'Save programs to track deadlines, fee changes, and policy alerts automatically.',
      to: '/student/shortlist',
      cta: 'Manage Shortlist →',
    },
  ]

  return (
    <StudentPageShell>
      {/* Compact Hero / Summary Bar */}
      <section className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Welcome back, {user?.name}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Your UniMap student portal — jump straight to universities, scholarships, mentors, programs, or your shortlist.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
          <Link to="/student/shortlist" className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-indigo-300 transition-colors">
            <div className="text-lg font-bold text-indigo-700">{shortlistedPrograms.length}</div>
            <div className="text-[11px] font-medium text-slate-500">Shortlisted</div>
          </Link>
          <Link to="/student/shortlist#alerts" className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-amber-300 transition-colors">
            <div className="text-lg font-bold text-amber-600">{unreadCount}</div>
            <div className="text-[11px] font-medium text-slate-500">Unread Alerts</div>
          </Link>
          <Link to="/student/programs" className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-indigo-300 transition-colors">
            <div className="text-lg font-bold text-slate-900">{programs.length}</div>
            <div className="text-[11px] font-medium text-slate-500">Programs</div>
          </Link>
          <Link to="/student/mentors" className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-emerald-300 transition-colors">
            <div className="text-lg font-bold text-emerald-700">{bookings.length}</div>
            <div className="text-[11px] font-medium text-slate-500">Mentor Chats</div>
          </Link>
        </div>
      </section>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="font-bold cursor-pointer">×</button>
        </div>
      )}

      {/* Programs & Shortlisting */}
      <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-semibold mb-4">
          Programs & Shortlist
        </h2>

        <div className="grid sm:grid-cols-2 gap-4">
          {programs.map((p) => {
            const saved = shortlistedIds.has(p.id)

            return (
              <div
                key={p.id}
                className="p-4 rounded-xl border border-slate-200 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-slate-900">
                      {p.name}
                    </h3>
                    <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 shrink-0">
                      {p.degree_level}
                    </span>
                  </div>

                  {p.university_name && (
                    <p className="text-xs font-medium text-indigo-700 mt-0.5">
                      {p.university_name}
                      {p.country_name ? ` • ${p.country_name}` : ''}
                    </p>
                  )}

                  <p className="text-xs text-slate-500 mt-1">
                    Tuition: ${p.tuition_fee} | App Fee: ${p.application_fee} | Deadline: {p.deadline || 'TBA'}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    {p.requirements}
                  </p>
                </div>

      {/* Quick-Access Feature Cards */}
      <section aria-label="Student Features">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {featureCards.map((card) => (
            <Link
              key={card.to}
              to={card.to}
              className="group bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-indigo-300 hover:shadow-md transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors">
                    {card.title}
                  </h2>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${card.badgeColor}`}>
                    {card.badge}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {card.description}
                </p>
              </div>
              <span className="text-xs font-semibold text-indigo-600 group-hover:translate-x-0.5 transition-transform">
                {card.cta}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Compact Live Preview Strip */}
      <section className="grid lg:grid-cols-2 gap-4">
        {/* Left: Alerts Preview + Quick Community Tabs */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex gap-1.5">
              {[
                { id: 'alerts', label: `Alerts (${unreadCount})` },
                { id: 'tip', label: 'Submit Tip' },
                { id: 'outcome', label: 'Submit Outcome' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActivityTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    activityTab === t.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <Link to="/student/shortlist#alerts" className="text-xs font-semibold text-indigo-600 hover:underline">
              All Alerts →
            </Link>
          </div>

          {activityTab === 'alerts' && (
            alerts.length === 0 ? (
              <p className="text-xs sm:text-sm text-slate-500">
                No alerts yet. Shortlist a program to automatically receive deadline, fee, and policy updates.
              </p>
            ) : (
              <div className="space-y-2.5">
                {alerts.slice(0, 3).map((a) => (
                  <div
                    key={a.id}
                    className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                      a.is_read ? 'bg-slate-50 border-slate-200' : 'bg-amber-50 border-amber-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-slate-900 truncate">{a.title}</p>
                      <p className="text-xs text-slate-700 mt-0.5 line-clamp-2">{a.message}</p>
                    </div>
                    {!a.is_read && (
                      <button
                        type="button"
                        onClick={() => markRead(a.id)}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer shrink-0"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )
          )}

          {activityTab === 'tip' && (
            <form onSubmit={submitTip} className="space-y-2.5">
              <select
                value={tipForm.country_id}
                onChange={(e) => setTipForm({ ...tipForm, country_id: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
              >
                {countries.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <textarea
                required
                rows={2}
                value={tipForm.content}
                onChange={(e) => setTipForm({ ...tipForm, content: e.target.value })}
                placeholder="Share visa or housing advice (reviewed by Admin)..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
              />
              <button className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer">
                Submit Tip
              </button>
            </form>
          )}

          {activityTab === 'outcome' && (
            <form onSubmit={submitOutcome} className="space-y-2.5">
              <select
                value={outcomeForm.program_id}
                onChange={(e) => setOutcomeForm({ ...outcomeForm, program_id: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
              >
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={outcomeForm.gpa}
                  onChange={(e) => setOutcomeForm({ ...outcomeForm, gpa: e.target.value })}
                  placeholder="GPA"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  type="text"
                  value={outcomeForm.test_score}
                  onChange={(e) => setOutcomeForm({ ...outcomeForm, test_score: e.target.value })}
                  placeholder="IELTS / GRE"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  type="number"
                  value={outcomeForm.admission_year}
                  onChange={(e) => setOutcomeForm({ ...outcomeForm, admission_year: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
                <select
                  value={outcomeForm.decision}
                  onChange={(e) => setOutcomeForm({ ...outcomeForm, decision: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                >
                  <option value="admitted">Admitted</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <button className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer">
                Submit Outcome
              </button>
            </form>
          )}
        </div>

        {/* Right: Shortlist & Mentorship Snapshot */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Shortlist &amp; Mentorship Snapshot
            </h2>
            <div className="flex gap-3 text-xs font-semibold">
              <Link to="/student/shortlist" className="text-indigo-600 hover:underline">
                Shortlist →
              </Link>
              <Link to="/student/mentors" className="text-emerald-700 hover:underline">
                Mentors →
              </Link>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
                Shortlisted Programs ({shortlistedPrograms.length})
              </p>
              {shortlistedPrograms.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No programs saved yet.{' '}
                  <Link to="/student/programs" className="text-indigo-600 font-medium hover:underline">
                    Browse programs
                  </Link>
                </p>
              ) : (
                <div className="space-y-1.5">
                  {shortlistedPrograms.slice(0, 3).map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      <span className="font-medium text-slate-800 truncate">{p.name}</span>
                      <span className="text-slate-500 shrink-0">
                        {p.degree_level} • {p.deadline || 'TBA'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
                Recent Mentor Sessions ({bookings.length})
              </p>
              {bookings.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No mentor sessions booked yet.{' '}
                  <Link to="/student/mentors" className="text-emerald-700 font-medium hover:underline">
                    Book a free 1-on-1 chat
                  </Link>
                </p>
              ) : (
                <div className="space-y-1.5">
                  {bookings.slice(0, 2).map((b) => (
                    <div key={b.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50/60 border border-emerald-200 text-xs">
                      <div className="min-w-0">
                        <span className="font-medium text-slate-800">{b.mentor_name}</span>
                        <span className="text-slate-500 ml-1.5">
                          {new Date(b.scheduled_start).toLocaleDateString()}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800 capitalize text-[11px] font-semibold shrink-0">
                        {b.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </StudentPageShell>
  )
}
