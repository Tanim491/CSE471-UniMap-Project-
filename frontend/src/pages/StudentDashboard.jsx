import { useEffect, useState } from 'react'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import UniversityMap from '../components/UniversityMap'
import UniversitySearch from '../components/UniversitySearch'
import UniversityComparison from '../components/UniversityComparison'
import ScholarshipFinder from '../components/ScholarshipFinder'
import ScholarshipStacking from '../components/ScholarshipStacking'

export default function StudentDashboard() {
  const { user } = useAuth()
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

  const shortlistedIds = new Set(shortlists.map((s) => s.program_id))

  const toggleShortlist = async (programId) => {
    if (shortlistedIds.has(programId)) {
      await api.delete(`/api/student/shortlists/${programId}`)
    } else {
      await api.post('/api/student/shortlists', { program_id: programId })
    }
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
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Welcome, {user?.name}
        </h1>
        <p className="text-sm text-slate-500">
          Student Dashboard — Shortlist programs to automatically receive admin deadline, fee & policy alerts.
        </p>
      </div>

      {/* University Map */}
      <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-semibold mb-4">
          Explore Universities
        </h2>
        <UniversityMap />
      </section>

      {/* University Search */}
      <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <UniversitySearch />
      </section>

      {/* University Comparison */}
      <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
      <UniversityComparison />
      </section>


      {/* Scholarship Finder */}
      <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <ScholarshipFinder />
      </section>


      {/* Scholarship Stacking */}
     <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <ScholarshipStacking />
     </section>



      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex justify-between">
          <span>{notice}</span>
          <button
            onClick={() => setNotice('')}
            className="font-bold cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Alerts Section */}
      <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-semibold mb-4">
          Your Alerts ({alerts.filter((a) => !a.is_read).length} unread)
        </h2>

        {alerts.length === 0 ? (
          <p className="text-sm text-slate-500">
            No alerts yet. When an admin updates a shortlisted program or publishes a policy shift, it will appear here.
          </p>
        ) : (
          <div className="space-y-3">
            {alerts.map((a) => (
              <div
                key={a.id}
                className={`p-4 rounded-xl border flex items-start justify-between gap-4 ${
                  a.is_read
                    ? 'bg-slate-50 border-slate-200'
                    : 'bg-amber-50 border-amber-200'
                }`}
              >
                <div>
                  <p className="font-semibold text-sm text-slate-900">
                    {a.title}
                  </p>
                  <p className="text-sm text-slate-700 mt-1">
                    {a.message}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {new Date(a.created_at).toLocaleString()}
                  </p>
                </div>

                {!a.is_read && (
                  <button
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
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-slate-900">
                      {p.name}
                    </h3>
                    <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                      {p.degree_level}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 mt-1">
                    Tuition: ${p.tuition_fee} | App Fee: ${p.application_fee} | Deadline: {p.deadline || 'TBA'}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    {p.requirements}
                  </p>
                </div>

                <button
                  onClick={() => toggleShortlist(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer self-start ${
                    saved
                      ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                      : 'bg-indigo-600 text-white hover:bg-indigo-700'
                  }`}
                >
                  {saved ? '✓ Shortlisted (Alerts On)' : '+ Add to Shortlist'}
                </button>
              </div>
            )
          })}
        </div>
      </section>

      {/* Community Submissions */}
      <div className="grid md:grid-cols-2 gap-6">
        <form
          onSubmit={submitTip}
          className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3"
        >
          <h3 className="font-semibold text-slate-900">
            Submit a Country Tip
          </h3>

          <select
            value={tipForm.country_id}
            onChange={(e) =>
              setTipForm({ ...tipForm, country_id: e.target.value })
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          >
            {countries.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <textarea
            required
            rows={3}
            value={tipForm.content}
            onChange={(e) =>
              setTipForm({ ...tipForm, content: e.target.value })
            }
            placeholder="Share visa or housing advice (reviewed by Admin before publishing)..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />

          <button className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium cursor-pointer">
            Submit Tip
          </button>
        </form>

        <form
          onSubmit={submitOutcome}
          className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3"
        >
          <h3 className="font-semibold text-slate-900">
            Submit Admission Outcome
          </h3>

          <select
            value={outcomeForm.program_id}
            onChange={(e) =>
              setOutcomeForm({ ...outcomeForm, program_id: e.target.value })
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          >
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="0.01"
              value={outcomeForm.gpa}
              onChange={(e) =>
                setOutcomeForm({ ...outcomeForm, gpa: e.target.value })
              }
              placeholder="GPA"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="text"
              value={outcomeForm.test_score}
              onChange={(e) =>
                setOutcomeForm({ ...outcomeForm, test_score: e.target.value })
              }
              placeholder="IELTS / GRE"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={outcomeForm.admission_year}
              onChange={(e) =>
                setOutcomeForm({
                  ...outcomeForm,
                  admission_year: e.target.value,
                })
              }
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />

            <select
              value={outcomeForm.decision}
              onChange={(e) =>
                setOutcomeForm({ ...outcomeForm, decision: e.target.value })
              }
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
    </div>
  )
}

