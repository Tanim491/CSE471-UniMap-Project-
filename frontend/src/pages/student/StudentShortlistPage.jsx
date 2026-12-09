import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'

export default function StudentShortlistPage() {
  const [alerts, setAlerts] = useState([])
  const [programs, setPrograms] = useState([])
  const [countries, setCountries] = useState([])
  const [shortlists, setShortlists] = useState([])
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
    const [aRes, pRes, cRes, sRes] = await Promise.all([
      api.get('/api/student/alerts'),
      api.get('/api/student/programs'),
      api.get('/api/student/countries'),
      api.get('/api/student/shortlists'),
    ])
    setAlerts(aRes.data)
    setPrograms(pRes.data)
    setCountries(cRes.data)
    setShortlists(sRes.data)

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

  const removeShortlist = async (programId) => {
    await api.delete(`/api/student/shortlists/${programId}`)
    loadData()
  }

  const markRead = async (alertId) => {
    await api.patch(`/api/student/alerts/${alertId}/read`)
    loadData()
  }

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

  return (
    <StudentPageShell
      title="University & Program Shortlist"
      subtitle="Manage your saved programs, monitor admin fee/deadline/policy alerts, and share community insights."
      actions={
        <div className="flex gap-2">
          <Link
            to="/student/programs"
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold"
          >
            + Browse Programs
          </Link>
          <Link
            to="/student/dashboard"
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700"
          >
            ← Overview
          </Link>
        </div>
      }
    >
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="font-bold cursor-pointer">×</button>
        </div>
      )}

      {/* Shortlisted Programs */}
      <section className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">
            Saved Programs ({shortlistedPrograms.length})
          </h2>
          <span className="text-xs text-emerald-700 font-medium">
            Alerts active for shortlisted items
          </span>
        </div>

        {shortlistedPrograms.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">Your shortlist is empty.</p>
            <p className="text-xs text-slate-500">
              Add programs from Program Search to automatically track deadline, fee, and policy updates.
            </p>
            <Link
              to="/student/programs"
              className="inline-block mt-1 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
            >
              Explore Programs
            </Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {shortlistedPrograms.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-sm text-slate-900">{p.name}</h3>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium shrink-0">
                      {p.degree_level}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Tuition: ${p.tuition_fee} • App Fee: ${p.application_fee} • Deadline: {p.deadline || 'TBA'}
                  </p>
                  {p.requirements && (
                    <p className="text-xs text-slate-600 mt-1">{p.requirements}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => removeShortlist(p.id)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium cursor-pointer self-start"
                >
                  Remove from Shortlist
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Alerts */}
      <section id="alerts" className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          Your Alerts ({alerts.filter((a) => !a.is_read).length} unread)
        </h2>

        {alerts.length === 0 ? (
          <p className="text-sm text-slate-500">
            No alerts yet. When an admin updates a shortlisted program or publishes a policy shift, it will appear here.
          </p>
        ) : (
          <div className="space-y-2.5">
            {alerts.map((a) => (
              <div
                key={a.id}
                className={`p-4 rounded-xl border flex items-start justify-between gap-4 ${
                  a.is_read ? 'bg-slate-50 border-slate-200' : 'bg-amber-50 border-amber-200'
                }`}
              >
                <div>
                  <p className="font-semibold text-sm text-slate-900">{a.title}</p>
                  <p className="text-sm text-slate-700 mt-1">{a.message}</p>
                  <p className="text-xs text-slate-400 mt-1">
                    {new Date(a.created_at).toLocaleString()}
                  </p>
                </div>

                {!a.is_read && (
                  <button
                    type="button"
                    onClick={() => markRead(a.id)}
                    className="text-xs px-3 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Community Submissions */}
      <div className="grid md:grid-cols-2 gap-6">
        <form
          onSubmit={submitTip}
          className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3"
        >
          <h3 className="font-semibold text-slate-900">Submit a Country Tip</h3>

          <select
            value={tipForm.country_id}
            onChange={(e) => setTipForm({ ...tipForm, country_id: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          >
            {countries.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          <textarea
            required
            rows={3}
            value={tipForm.content}
            onChange={(e) => setTipForm({ ...tipForm, content: e.target.value })}
            placeholder="Share visa or housing advice (reviewed by Admin before publishing)..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />

          <button className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium cursor-pointer">
            Submit Tip
          </button>
        </form>

        <form
          onSubmit={submitOutcome}
          className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3"
        >
          <h3 className="font-semibold text-slate-900">Submit Admission Outcome</h3>

          <select
            value={outcomeForm.program_id}
            onChange={(e) => setOutcomeForm({ ...outcomeForm, program_id: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          >
            {programs.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="0.01"
              value={outcomeForm.gpa}
              onChange={(e) => setOutcomeForm({ ...outcomeForm, gpa: e.target.value })}
              placeholder="GPA"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="text"
              value={outcomeForm.test_score}
              onChange={(e) => setOutcomeForm({ ...outcomeForm, test_score: e.target.value })}
              placeholder="IELTS / GRE"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={outcomeForm.admission_year}
              onChange={(e) => setOutcomeForm({ ...outcomeForm, admission_year: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <select
              value={outcomeForm.decision}
              onChange={(e) => setOutcomeForm({ ...outcomeForm, decision: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            >
              <option value="admitted">Admitted</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <button className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium cursor-pointer">
            Submit Outcome
          </button>
        </form>
      </div>
    </StudentPageShell>
  )
}
