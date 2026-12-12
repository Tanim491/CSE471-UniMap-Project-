import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'
import { apiError, formatMoney } from '../../utils/money'

// Personalized Recommendations & Admission Chance (Module 1, Feature 2) - Kamran
// Uses: GET/PUT /api/recommendations/profile, GET /api/recommendations,
//       GET /api/recommendations/programs/{id}/admission-chance,
//       POST /api/recommendations/outcomes,
//       GET /api/student/countries and /api/student/programs (for the form lists)

const EMPTY_PROFILE = {
  qualification: 'Bachelors',
  gpa: '',
  ielts: '',
  field: '',
  preferred_countries: [],
  budget_per_year_eur: '',
}

export default function RecommendationsPage() {
  const [countries, setCountries] = useState([])
  const [programs, setPrograms] = useState([])
  const [profile, setProfile] = useState(EMPTY_PROFILE)
  const [hasProfile, setHasProfile] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const [recs, setRecs] = useState(null)
  const [onlyEligible, setOnlyEligible] = useState(false)
  const [chances, setChances] = useState({}) // program_id -> admission-chance response

  // the distinct fields of study, for the dropdown
  const fields = [...new Set(programs.map((p) => p.field))].sort()

  useEffect(() => {
    api.get('/api/student/countries').then((res) => setCountries(res.data)).catch(() => {})
    api.get('/api/student/programs').then((res) => setPrograms(res.data)).catch(() => {})
    // Load my saved profile. 404 just means "no profile yet".
    api.get('/api/recommendations/profile')
      .then((res) => {
        setProfile({ ...res.data, gpa: String(res.data.gpa), ielts: String(res.data.ielts), budget_per_year_eur: String(res.data.budget_per_year_eur) })
        setHasProfile(true)
      })
      .catch(() => setHasProfile(false))
  }, [])

  // Reload recommendations whenever the profile is saved or the filter changes.
  useEffect(() => {
    if (!hasProfile) return
    api.get('/api/recommendations', { params: { only_eligible: onlyEligible } })
      .then((res) => setRecs(res.data))
      .catch((err) => setError(apiError(err, 'Could not load recommendations.')))
  }, [hasProfile, onlyEligible])

  const toggleCountry = (code) => {
    const list = profile.preferred_countries
    setProfile({
      ...profile,
      preferred_countries: list.includes(code) ? list.filter((c) => c !== code) : [...list, code],
    })
  }

  const saveProfile = async (e) => {
    e.preventDefault()
    setError('')
    setMessage('')
    if (profile.preferred_countries.length === 0) {
      setError('Pick at least one country.')
      return
    }
    try {
      await api.put('/api/recommendations/profile', {
        qualification: profile.qualification,
        gpa: Number(profile.gpa),
        ielts: Number(profile.ielts),
        field: profile.field,
        preferred_countries: profile.preferred_countries,
        budget_per_year_eur: Number(profile.budget_per_year_eur),
      })
      setMessage('Profile saved. Recommendations updated.')
      setHasProfile(true)
      // refresh even if hasProfile was already true
      const res = await api.get('/api/recommendations', { params: { only_eligible: onlyEligible } })
      setRecs(res.data)
      setChances({})
    } catch (err) {
      setError(apiError(err, 'Could not save your profile.'))
    }
  }

  const showChance = async (programId) => {
    try {
      const res = await api.get(`/api/recommendations/programs/${programId}/admission-chance`)
      setChances({ ...chances, [programId]: res.data })
    } catch (err) {
      setError(apiError(err, 'Could not load the admission chance.'))
    }
  }

  const inputClass = 'mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm'

  return (
    <StudentPageShell
      title="Recommendations & Admission Chance"
      subtitle="Tell us about yourself. We pre-fill the filters, show which programs you are eligible for, and how similar applicants did."
    >
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {message && <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{message}</div>}

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* ---------------- Academic profile (API 2.1) ---------------- */}
        <div className="space-y-6">
          <form onSubmit={saveProfile} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">My academic profile</h2>

            <label className="block text-xs text-slate-500">
              Highest qualification
              <select className={inputClass} value={profile.qualification}
                onChange={(e) => setProfile({ ...profile, qualification: e.target.value })}>
                <option value="HSC">HSC (apply for Bachelor's)</option>
                <option value="Bachelors">Bachelor's (apply for Master's)</option>
                <option value="Masters">Master's (apply for PhD)</option>
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-slate-500">
                GPA (out of 4)
                <input className={inputClass} type="number" step="0.01" min="0" max="4" required
                  value={profile.gpa} onChange={(e) => setProfile({ ...profile, gpa: e.target.value })} />
              </label>
              <label className="block text-xs text-slate-500">
                IELTS
                <input className={inputClass} type="number" step="0.5" min="0" max="9" required
                  value={profile.ielts} onChange={(e) => setProfile({ ...profile, ielts: e.target.value })} />
              </label>
            </div>

            <label className="block text-xs text-slate-500">
              Field of study
              <select className={inputClass} required value={profile.field}
                onChange={(e) => setProfile({ ...profile, field: e.target.value })}>
                <option value="">Choose…</option>
                {fields.map((f) => <option key={f}>{f}</option>)}
              </select>
            </label>

            <div className="text-xs text-slate-500">
              Preferred countries
              <div className="mt-1 flex flex-wrap gap-2">
                {countries.map((c) => {
                  const on = profile.preferred_countries.includes(c.iso_code)
                  return (
                    <button type="button" key={c.iso_code} onClick={() => toggleCountry(c.iso_code)}
                      className={`rounded-full border px-3 py-1 text-sm ${on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 text-slate-600'}`}>
                      {c.name}
                    </button>
                  )
                })}
              </div>
            </div>

            <label className="block text-xs text-slate-500">
              Budget per year (EUR)
              <input className={inputClass} type="number" min="1" required
                value={profile.budget_per_year_eur} onChange={(e) => setProfile({ ...profile, budget_per_year_eur: e.target.value })} />
            </label>

            <button className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
              Save profile & recommend
            </button>
          </form>

          <ShareOutcomeForm programs={programs} />
        </div>

        {/* ---------------- Recommendations (API 2.2) ---------------- */}
        <div className="space-y-4">
          {!hasProfile && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Save your academic profile to see personalized recommendations.
            </div>
          )}

          {recs && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {recs.count} programs found · {recs.eligible_count} eligible
                  </h2>
                  <p className="text-xs text-slate-500">
                    Filters from your profile: {recs.prefilled_filters.countries.join(', ')} · {recs.prefilled_filters.degree_level} ·{' '}
                    {recs.prefilled_filters.field} · up to {formatMoney(recs.prefilled_filters.max_real_net_cost_eur, 'EUR')} / yr
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" className="accent-indigo-600" checked={onlyEligible} onChange={(e) => setOnlyEligible(e.target.checked)} />
                  Only programs I'm eligible for
                </label>
              </div>

              {recs.programs.length === 0 && (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                  No programs match. Try more countries or another field.
                </p>
              )}

              {recs.programs.map((p) => (
                <div key={p.program_id} className={`rounded-2xl border bg-white p-5 shadow-sm ${p.eligible ? 'border-slate-200' : 'border-red-200'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{p.university}</p>
                      <p className="text-sm text-slate-600">{p.program} · {p.country}{p.ranking ? ` · QS #${p.ranking}` : ''}</p>
                      <p className="text-xs text-slate-500">Deadline {p.deadline || '—'} · Tuition {formatMoney(p.tuition_fee, p.local_currency)} / yr</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] uppercase text-slate-500">Real net cost · year 1</p>
                      <p className="text-xl font-bold text-indigo-600">{formatMoney(p.real_net_cost_year1_eur, 'EUR')}</p>
                      <p className={`text-xs font-medium ${p.within_budget ? 'text-green-700' : 'text-red-600'}`}>
                        {p.within_budget ? 'Within your budget' : 'Over your budget'}
                      </p>
                    </div>
                  </div>

                  {/* requirement met / missing (API 2.3 data is included in each result) */}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${p.eligible ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'}`}>
                      {p.eligible ? '✓ Eligible' : '✗ Not eligible'}
                    </span>
                    {p.requirements.map((r) => (
                      <span key={r.requirement} className={`rounded-full border px-3 py-1 text-xs ${r.met ? 'border-green-200 text-green-700' : 'border-red-200 text-red-600'}`}>
                        {r.met ? '✓' : '✗'} {r.requirement}: {r.required === 'Not stated' ? 'not stated' : `${r.required} needed`} · you: {r.yours}
                      </span>
                    ))}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm">
                    <span className="text-slate-600">
                      Similar applicants:{' '}
                      {p.admission_chance.shown
                        ? <b className="text-slate-900">{p.admission_chance.admission_rate_percent}% admitted</b>
                        : <span className="text-slate-400">{p.admission_chance.message}</span>}
                    </span>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => showChance(p.program_id)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50">
                        Admission chance details
                      </button>
                      <Link to={`/student/cost-estimator?program=${p.program_id}`} className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100">
                        Estimate full cost →
                      </Link>
                    </div>
                  </div>

                  {chances[p.program_id] && <ChanceDetails data={chances[p.program_id]} />}
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </StudentPageShell>
  )
}

// API 2.5 result: rate for similar profiles, split by year
function ChanceDetails({ data }) {
  return (
    <div className="mt-3 rounded-xl bg-slate-50 p-4 text-sm">
      <p className="font-medium text-slate-800">
        {data.message} <span className="text-xs font-normal text-slate-500">(similar = {data.similar_means})</span>
      </p>
      {data.shown && (
        <table className="mt-2 w-full max-w-sm text-left text-xs">
          <thead><tr className="text-slate-500"><th>Year</th><th>Admitted</th><th>Rejected</th></tr></thead>
          <tbody>
            {data.by_year.map((y) => (
              <tr key={y.year}><td>{y.year}</td><td className="text-green-700">{y.admitted}</td><td className="text-red-600">{y.rejected}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-2 text-xs text-slate-400">{data.note}</p>
    </div>
  )
}

// API 2.4: share an outcome anonymously
function ShareOutcomeForm({ programs }) {
  const [form, setForm] = useState({ program_id: '', gpa: '', ielts: '', year: '2026', admitted: 'true' })
  const [result, setResult] = useState('')
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setResult('')
    setError('')
    try {
      const res = await api.post('/api/recommendations/outcomes', {
        program_id: Number(form.program_id),
        gpa: Number(form.gpa),
        ielts: Number(form.ielts),
        year: Number(form.year),
        admitted: form.admitted === 'true',
      })
      setResult(res.data.counted_in_statistics
        ? res.data.message
        : `${res.data.message} It will be checked by an admin before it is counted.`)
      setForm({ ...form, gpa: '', ielts: '' })
    } catch (err) {
      setError(apiError(err, 'Could not share your outcome.'))
    }
  }

  const inputClass = 'mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm'
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-semibold text-slate-900">Share your result anonymously</h2>
      <p className="text-xs text-slate-500">Applied before? Your result helps others. Your name is never stored.</p>
      <select className={inputClass} required value={form.program_id} onChange={(e) => setForm({ ...form, program_id: e.target.value })}>
        <option value="">Program…</option>
        {programs.map((p) => <option key={p.id} value={p.id}>{p.university_name} · {p.name}</option>)}
      </select>
      <div className="grid grid-cols-3 gap-2">
        <input className={inputClass} type="number" step="0.01" min="0" max="4" placeholder="GPA" required value={form.gpa} onChange={(e) => setForm({ ...form, gpa: e.target.value })} />
        <input className={inputClass} type="number" step="0.5" min="0" max="9" placeholder="IELTS" required value={form.ielts} onChange={(e) => setForm({ ...form, ielts: e.target.value })} />
        <input className={inputClass} type="number" min="2000" max="2100" placeholder="Year" required value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
      </div>
      <select className={inputClass} value={form.admitted} onChange={(e) => setForm({ ...form, admitted: e.target.value })}>
        <option value="true">Admitted</option>
        <option value="false">Rejected</option>
      </select>
      <button className="w-full rounded-xl border border-indigo-600 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">Share result</button>
      {result && <p className="text-xs text-green-700">{result}</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </form>
  )
}
