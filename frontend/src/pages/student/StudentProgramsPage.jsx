import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'

export default function StudentProgramsPage() {
  const [programs, setPrograms] = useState([])
  const [shortlists, setShortlists] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [degreeFilter, setDegreeFilter] = useState('')
  const [fieldFilter, setFieldFilter] = useState('')
  const [notice, setNotice] = useState('')
  const [liveQuery, setLiveQuery] = useState({ name: '', country: '' })
  const [liveUniversities, setLiveUniversities] = useState([])
  const [searchingLive, setSearchingLive] = useState(false)
  const [syncingDeadlines, setSyncingDeadlines] = useState(false)

  const syncProgramDeadlines = async () => {
    setSyncingDeadlines(true)
    try {
      const res = await api.post('/api/student/programs/sync-live-deadlines')
      await loadData()
      setNotice(
        `Live deadline sync checked ${res.data.checked} program(s) and updated ${res.data.updated} deadline(s).`
      )
    } finally {
      setSyncingDeadlines(false)
    }
  }

  const searchLiveDirectory = async (e) => {
    e.preventDefault()
    setSearchingLive(true)
    try {
      const params = {}
      if (liveQuery.name.trim()) params.name = liveQuery.name.trim()
      if (liveQuery.country.trim()) params.country = liveQuery.country.trim()
      const res = await api.get('/api/student/programs/live-universities', { params })
      setLiveUniversities(res.data)
    } finally {
      setSearchingLive(false)
    }
  }

  const loadData = async () => {
    try {
      const [pRes, sRes] = await Promise.all([
        api.get('/api/student/programs'),
        api.get('/api/student/shortlists'),
      ])
      setPrograms(pRes.data)
      setShortlists(sRes.data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const shortlistedIds = useMemo(
    () => new Set(shortlists.map((s) => s.program_id)),
    [shortlists]
  )

  const uniqueFields = useMemo(
    () => [...new Set(programs.map((p) => p.field).filter(Boolean))].sort(),
    [programs]
  )

  const filteredPrograms = useMemo(() => {
    const q = query.trim().toLowerCase()
    return programs.filter((p) => {
      if (degreeFilter && p.degree_level.toLowerCase() !== degreeFilter.toLowerCase()) {
        return false
      }
      if (fieldFilter && p.field !== fieldFilter) {
        return false
      }
      if (q) {
        const hay = `${p.name} ${p.field} ${p.requirements || ''} ${p.language || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [programs, query, degreeFilter, fieldFilter])

  const toggleShortlist = async (programId) => {
    if (shortlistedIds.has(programId)) {
      await api.delete(`/api/student/shortlists/${programId}`)
      setNotice('Removed program from your shortlist.')
    } else {
      await api.post('/api/student/shortlists', { program_id: programId })
      setNotice('Program added to shortlist — automatic deadline & fee alerts enabled!')
    }
    loadData()
  }

  return (
    <StudentPageShell
      title="Program Search"
      subtitle="Browse verified degree programs, filter by degree level or field, and add programs to your shortlist for automatic alerts."
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={syncProgramDeadlines}
            disabled={syncingDeadlines}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {syncingDeadlines ? 'Syncing Deadlines...' : 'Sync Live Deadlines'}
          </button>
          <Link
            to="/student/shortlist"
            className="px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs sm:text-sm font-semibold"
          >
            View Shortlist ({shortlists.length})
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

      <section className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
        <div className="grid sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search program name, field, or requirements..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          />
          <select
            value={degreeFilter}
            onChange={(e) => setDegreeFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          >
            <option value="">All Degree Levels</option>
            <option value="Bachelor">Bachelor</option>
            <option value="Masters">Masters</option>
            <option value="PhD">PhD</option>
          </select>
          <select
            value={fieldFilter}
            onChange={(e) => setFieldFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          >
            <option value="">All Fields</option>
            {uniqueFields.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </div>

        <p className="text-xs text-slate-500">
          Showing {filteredPrograms.length} of {programs.length} programs
        </p>

        {loading ? (
          <p className="text-sm text-slate-500">Loading programs...</p>
        ) : filteredPrograms.length === 0 ? (
          <p className="text-sm text-slate-500">No programs match your current filters.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredPrograms.map((p) => {
              const saved = shortlistedIds.has(p.id)
              return (
                <div
                  key={p.id}
                  className="p-4 rounded-xl border border-slate-200 flex flex-col justify-between gap-3 hover:border-indigo-200 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-sm text-slate-900">{p.name}</h3>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium shrink-0">
                        {p.degree_level}
                      </span>
                    </div>
                    <p className="text-xs text-indigo-700 font-medium mt-0.5">
                      {p.university_name ? `${p.university_name} · ` : ''}{p.field}
                      {p.country_name ? ` (${p.country_name})` : ''}
                    </p>
                    <p className="text-xs text-slate-500 mt-1.5">
                      Tuition: {p.tuition_fee} {p.currency || ''}
                      {p.tuition_fee_bdt ? ` (≈ ${Math.round(p.tuition_fee_bdt).toLocaleString()} BDT)` : ''} • App Fee: {p.application_fee} {p.currency || ''} • Deadline: {p.deadline || 'TBA'}
                    </p>
                    {p.requirements && (
                      <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{p.requirements}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleShortlist(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer self-start ${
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
        )}
      </section>

      {/* Live Global University Directory (Hipo + OpenAlex) */}
      <section className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Live Global University Directory (Hipo + OpenAlex)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Look up real-time universities worldwide by name or country with official website links.
          </p>
        </div>

        <form onSubmit={searchLiveDirectory} className="grid sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={liveQuery.name}
            onChange={(e) => setLiveQuery({ ...liveQuery, name: e.target.value })}
            placeholder="University keyword (e.g., Munich, Toronto)"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <input
            type="text"
            value={liveQuery.country}
            onChange={(e) => setLiveQuery({ ...liveQuery, country: e.target.value })}
            placeholder="Country (e.g., Germany, Canada)"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <button
            type="submit"
            disabled={searchingLive}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium cursor-pointer"
          >
            {searchingLive ? 'Searching Live...' : 'Search Live Universities'}
          </button>
        </form>

        {liveUniversities.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {liveUniversities.map((u, idx) => (
              <div key={`${u.name}-${idx}`} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-1">
                <p className="font-semibold text-slate-900">{u.name}</p>
                <p className="text-slate-600">
                  {u.state_province ? `${u.state_province}, ` : ''}{u.country || 'International'}
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-400">{u.source}</span>
                  {u.website && (
                    <a
                      href={u.website}
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-700 font-semibold hover:underline"
                    >
                      Visit site
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </StudentPageShell>
  )
}
