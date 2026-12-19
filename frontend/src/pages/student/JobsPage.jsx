import { useEffect, useState } from 'react'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'

const CURRENCIES = ['BDT', 'EUR', 'USD', 'GBP', 'CAD', 'AUD', 'INR']
const STATUSES = ['saved', 'applied', 'interview', 'offer', 'rejected']
const card = 'bg-white border border-slate-200 rounded-2xl p-4'

function money(amount, currency) {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount)
  } catch {
    return `${Math.round(amount)} ${currency}`
  }
}

function errorText(err, fallback) {
  const detail = err?.response?.data?.detail
  return typeof detail === 'string' ? detail : fallback
}

function JobRow({ job, onSave }) {
  return (
    <li className="py-3 text-sm">
      <div className="flex flex-wrap justify-between gap-2">
        <div className="min-w-0">
          <a
            href={job.url}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-indigo-700 hover:underline"
          >
            {job.title}
          </a>
          <p className="text-xs text-slate-500">
            {job.company || 'Employer'} · {job.location || 'Location listed on portal'}
            {job.salary ? ` · ${job.salary}` : ''} · {job.source}
          </p>
        </div>
        <button
          onClick={() => onSave(job)}
          className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer shrink-0"
        >
          Save
        </button>
      </div>
      {job.summary && <p className="text-xs text-slate-600 mt-1">{job.summary}</p>}
    </li>
  )
}

export default function JobsPage() {
  const [countries, setCountries] = useState([])
  const [filters, setFilters] = useState({ country: 'ALL', city: '', q: '', student_only: true })
  const [calcCountry, setCalcCountry] = useState('DE')
  const [results, setResults] = useState(null)
  const [pay, setPay] = useState({ hours_per_week: 20, hourly_wage: '', currency: 'BDT' })
  const [earnings, setEarnings] = useState(null)
  const [saved, setSaved] = useState(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const loadSaved = () =>
    api
      .get('/api/jobs/saved')
      .then((res) => setSaved(res.data))
      .catch(() => {})

  const search = async (e, overrideFilters = null) => {
    if (e) e.preventDefault()
    const active = overrideFilters || filters
    setLoading(true)
    setError('')
    try {
      const params = { country: active.country, student_only: active.student_only }
      if (active.city) params.city = active.city
      if (active.q) params.q = active.q
      const res = await api.get('/api/jobs/search', { params })
      setResults(res.data)
    } catch (err) {
      setError(errorText(err, 'Could not search jobs.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    api
      .get('/api/jobs/countries')
      .then((res) => {
        setCountries(res.data)
        if (res.data.length) {
          setCalcCountry(res.data[0].iso_code)
        }
      })
      .catch(() => {})
    search()
    loadSaved()
  }, [])

  useEffect(() => {
    const targetCountry = filters.country !== 'ALL' ? filters.country : calcCountry
    if (!targetCountry) return
    const params = {
      country: targetCountry,
      hours_per_week: pay.hours_per_week,
      currency: pay.currency,
    }
    if (pay.hourly_wage && Number(pay.hourly_wage) > 0) {
      params.hourly_wage = Number(pay.hourly_wage)
    }
    api
      .get('/api/jobs/earnings', { params })
      .then((res) => setEarnings(res.data))
      .catch(() => {})
  }, [filters.country, calcCountry, pay])

  const handleCountryChange = (code) => {
    const next = { ...filters, country: code }
    setFilters(next)
    if (code !== 'ALL') {
      setCalcCountry(code)
    }
    search(null, next)
  }

  const saveJob = async (job) => {
    setMessage('')
    setError('')
    try {
      await api.post('/api/jobs/saved', {
        source: job.source,
        title: job.title,
        company: job.company,
        location: job.location,
        url: job.url,
      })
      setMessage('Saved to your job tracker.')
      loadSaved()
    } catch (err) {
      setError(errorText(err, 'Could not save the job.'))
    }
  }

  const setStatus = async (job, status) => {
    await api.patch(`/api/jobs/saved/${job.id}`, { status })
    loadSaved()
  }

  const updateNotes = async (job, notes) => {
    await api.patch(`/api/jobs/saved/${job.id}`, { status: job.status, notes })
    loadSaved()
  }

  const remove = async (id) => {
    await api.delete(`/api/jobs/saved/${id}`)
    loadSaved()
  }

  return (
    <StudentPageShell
      title="Part-time Jobs & Earnings (All Countries)"
      subtitle="Live student & part-time jobs across all destination countries, remote work, official portals, and visa-safe earnings in your currency."
    >
      <form onSubmit={search} className="flex flex-wrap gap-2 items-center text-sm">
        <select
          value={filters.country}
          onChange={(e) => handleCountryChange(e.target.value)}
          className="border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
        >
          <option value="ALL">All Countries</option>
          {countries.map((c) => (
            <option key={c.iso_code} value={c.iso_code}>
              {c.name} ({c.currency})
            </option>
          ))}
        </select>

        <input
          value={filters.city}
          onChange={(e) => setFilters({ ...filters, city: e.target.value })}
          placeholder="City (e.g. Berlin, Toronto, London)"
          className="border border-slate-300 rounded-lg px-2.5 py-2"
        />
        <input
          value={filters.q}
          onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          placeholder="Keyword (e.g. python, data, support)"
          className="border border-slate-300 rounded-lg px-2.5 py-2"
        />
        <label className="flex items-center gap-1.5 text-slate-600">
          <input
            type="checkbox"
            checked={filters.student_only}
            onChange={(e) => setFilters({ ...filters, student_only: e.target.checked })}
          />
          Student / part-time focus
        </label>
        <button className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer">
          Search
        </button>
        {loading && <span className="text-slate-500">Searching live job boards…</span>}
      </form>

      {error && <p className="text-sm text-rose-600">{error}</p>}
      {message && <p className="text-sm text-emerald-700">{message}</p>}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          {results && (
            <>
              <section className={card}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold text-slate-900">
                    Jobs in {results.country}{' '}
                    {results.local_source && (
                      <span className="text-xs font-normal text-slate-500">
                        · {results.local_source}
                      </span>
                    )}
                  </h2>
                  <span className="text-xs text-slate-500">
                    {results.local_jobs.length} live listing(s)
                  </span>
                </div>

                {results.work_rule && (
                  <p className="text-xs text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-1.5 mt-2">
                    {results.work_rule.rule}
                  </p>
                )}

                {results.local_jobs.length === 0 ? (
                  <p className="text-sm text-slate-500 mt-2">
                    No matching live listings right now. Try clearing the city/keyword filter or check the official portals below.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 mt-2">
                    {results.local_jobs.map((j) => (
                      <JobRow key={j.url} job={j} onSave={saveJob} />
                    ))}
                  </ul>
                )}

                {results.official_portals?.length > 0 && (
                  <div className="mt-3 pt-2 border-t border-slate-100 flex flex-wrap gap-3 text-xs">
                    {results.official_portals.map((p) => (
                      <a
                        key={p.url}
                        href={p.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-700 hover:underline font-medium"
                      >
                        Official Portal: {p.name}
                      </a>
                    ))}
                  </div>
                )}
              </section>

              <section className={card}>
                <h2 className="font-semibold text-slate-900">
                  Remote Part-time &amp; Freelance Worldwide{' '}
                  <span className="text-xs font-normal text-slate-500">
                    · Remotive &amp; Jobicy
                  </span>
                </h2>
                <ul className="divide-y divide-slate-100 mt-2">
                  {results.remote_jobs.map((j) => (
                    <JobRow key={j.url} job={j} onSave={saveJob} />
                  ))}
                </ul>
              </section>
            </>
          )}
        </div>

        <div className="space-y-4">
          {earnings && (
            <section className={card}>
              <h2 className="font-semibold text-slate-900">What Can I Earn?</h2>

              {filters.country === 'ALL' && countries.length > 0 && (
                <label className="block text-xs text-slate-600 mt-2">
                  Visa Country for Calculator
                  <select
                    value={calcCountry}
                    onChange={(e) => setCalcCountry(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-2 py-1.5 mt-1 text-sm"
                  >
                    {countries.map((c) => (
                      <option key={c.iso_code} value={c.iso_code}>
                        {c.name} ({c.currency})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid grid-cols-3 gap-2 mt-2 text-xs text-slate-700">
                <label>
                  Hours / week
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={pay.hours_per_week}
                    onChange={(e) =>
                      setPay({ ...pay, hours_per_week: Number(e.target.value) || 1 })
                    }
                    className="w-full border border-slate-300 rounded-lg px-2 py-1 mt-1 text-sm"
                  />
                </label>
                <label>
                  Wage ({earnings.local_currency}/h)
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    placeholder={String(earnings.hourly_wage)}
                    value={pay.hourly_wage}
                    onChange={(e) => setPay({ ...pay, hourly_wage: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2 py-1 mt-1 text-sm"
                  />
                </label>
                <label>
                  Show in
                  <select
                    value={pay.currency}
                    onChange={(e) => setPay({ ...pay, currency: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2 py-1 mt-1 text-sm"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>

              <p className="mt-3 text-2xl font-bold text-indigo-700">
                {money(earnings.monthly, earnings.local_currency)}
                <span className="text-sm font-normal text-slate-500"> / month</span>
              </p>
              <p className="text-sm text-slate-600">
                ≈ {money(earnings.in_your_currency.monthly, earnings.in_your_currency.currency)} / month ·{' '}
                {money(earnings.yearly, earnings.local_currency)} / year
              </p>
              <p className="text-xs text-slate-500 mt-1">
                At {money(earnings.hourly_wage, earnings.local_currency)}/h in {earnings.country} (40 working weeks/year).
              </p>
              <p className="text-xs text-slate-600 mt-2">{earnings.rule}</p>
              {earnings.warnings.map((w) => (
                <p key={w} className="text-xs font-semibold text-rose-600 mt-1.5">
                  ⚠ {w}
                </p>
              ))}
            </section>
          )}

          {saved && (
            <section className={card}>
              <h2 className="font-semibold text-slate-900">My Job Tracker</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {STATUSES.map((s) => `${s} ${saved.counts[s]}`).join(' · ')}
              </p>
              {saved.jobs.length === 0 ? (
                <p className="text-xs text-slate-500 mt-3">
                  Click &ldquo;Save&rdquo; on any job listing to track applications from saved → offer.
                </p>
              ) : (
                <ul className="mt-2 space-y-2.5 text-sm">
                  {saved.jobs.map((j) => (
                    <li key={j.id} className="border-t border-slate-100 pt-2.5 space-y-1">
                      <a
                        href={j.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-700 hover:underline font-medium block truncate"
                      >
                        {j.title}
                      </a>
                      <p className="text-xs text-slate-500">
                        {j.company || 'Employer'} · {j.location}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <select
                          value={j.status}
                          onChange={(e) => setStatus(j, e.target.value)}
                          className="border border-slate-300 rounded-lg px-1.5 py-0.5 text-xs capitalize"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          defaultValue={j.notes || ''}
                          placeholder="Add note..."
                          onBlur={(e) => {
                            if (e.target.value !== (j.notes || '')) {
                              updateNotes(j, e.target.value)
                            }
                          }}
                          className="flex-1 border border-slate-200 rounded-lg px-2 py-0.5 text-xs"
                        />
                        <button
                          onClick={() => remove(j.id)}
                          className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </StudentPageShell>
  )
}
