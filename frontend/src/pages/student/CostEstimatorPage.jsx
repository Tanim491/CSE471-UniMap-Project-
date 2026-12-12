import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'
import { apiError, formatMoney } from '../../utils/money'

// Real Net Cost Estimator (Module 2, Feature 1) - Kamran
// Uses: GET /api/student/programs, GET /api/cost/programs/{id}/options,
//       GET/POST /api/cost/estimates, PUT /api/cost/estimates/{id}

const CURRENCIES = ['BDT', 'EUR', 'USD', 'GBP', 'CAD', 'AUD', 'INR']
const LIVING_STYLES = [
  { value: 'shared_flat', label: 'Shared flat' },
  { value: 'studio', label: 'Studio' },
  { value: 'dorm', label: 'Dorm' },
]

export default function CostEstimatorPage() {
  const [searchParams] = useSearchParams()

  // form inputs
  const [programs, setPrograms] = useState([])
  const [programId, setProgramId] = useState('')
  const [options, setOptions] = useState(null) // scholarships + visa work rule of the chosen program
  const [currency, setCurrency] = useState('BDT')
  const [livingStyle, setLivingStyle] = useState('shared_flat')
  const [scholarshipId, setScholarshipId] = useState('')
  const [partTimeOn, setPartTimeOn] = useState(true)
  const [hours, setHours] = useState('')
  const [wage, setWage] = useState('')
  const [weeks, setWeeks] = useState('40')

  // results
  const [estimateId, setEstimateId] = useState(null)
  const [result, setResult] = useState(null)
  const [saved, setSaved] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Load the program list and my saved estimates once.
  // If the page was opened as /student/cost-estimator?program=5, pick that program.
  useEffect(() => {
    api.get('/api/student/programs')
      .then((res) => setPrograms(res.data))
      .catch(() => setError('Could not load programs.'))
    loadSaved()
    const fromLink = searchParams.get('program')
    if (fromLink) handleProgramChange(fromLink)
  }, [])

  const loadSaved = () => {
    api.get('/api/cost/estimates').then((res) => setSaved(res.data)).catch(() => {})
  }

  // Scholarships of the program's country + the visa work rule.
  const loadOptions = async (id) => {
    const res = await api.get(`/api/cost/programs/${id}/options`)
    setOptions(res.data)
    return res.data
  }

  // A new program was chosen: start a new estimate with that country's typical part-time values.
  const handleProgramChange = async (id) => {
    setProgramId(id)
    setOptions(null)
    setScholarshipId('')
    setEstimateId(null)
    setResult(null)
    setError('')
    if (!id) return
    try {
      const opts = await loadOptions(id)
      setHours(String(opts.work_rule.max_hours_per_week))
      setWage(String(opts.work_rule.typical_hourly_wage))
    } catch (err) {
      setError(apiError(err, 'Could not load program options.'))
    }
  }

  const buildBody = () => ({
    currency,
    living_style: livingStyle,
    part_time: {
      enabled: partTimeOn,
      hours_per_week: hours === '' ? null : Number(hours),
      hourly_wage: wage === '' ? null : Number(wage),
      working_weeks: weeks === '' ? null : Number(weeks),
    },
  })

  // First click saves a new estimate (POST); later clicks recalculate it (PUT).
  const handleCalculate = async (e) => {
    e.preventDefault()
    if (!programId) {
      setError('Choose a program first.')
      return
    }
    setLoading(true)
    setError('')
    try {
      let res
      if (estimateId) {
        res = await api.put(`/api/cost/estimates/${estimateId}`, {
          ...buildBody(),
          scholarship_id: scholarshipId ? Number(scholarshipId) : null,
          remove_scholarship: !scholarshipId,
        })
      } else {
        res = await api.post('/api/cost/estimates', {
          ...buildBody(),
          program_id: Number(programId),
          scholarship_id: scholarshipId ? Number(scholarshipId) : null,
        })
      }
      setEstimateId(res.data.estimate_id)
      setResult(res.data)
      loadSaved()
    } catch (err) {
      setError(apiError(err, 'Could not calculate the estimate.'))
    } finally {
      setLoading(false)
    }
  }

  // Open a saved estimate: fill the form with its saved inputs and show its breakdown.
  const openSaved = async (id) => {
    setError('')
    try {
      const res = await api.get(`/api/cost/estimates/${id}`)
      const data = res.data
      const pt = data.inputs.part_time
      setProgramId(String(data.program.id))
      await loadOptions(data.program.id)
      setCurrency(data.your_currency)
      setLivingStyle(data.inputs.living_style)
      setScholarshipId(data.inputs.scholarship ? String(data.inputs.scholarship.id) : '')
      setPartTimeOn(pt.enabled)
      setHours(String(pt.hours_per_week))
      setWage(String(pt.hourly_wage))
      setWeeks(String(pt.working_weeks))
      setEstimateId(data.estimate_id)
      setResult(data)
    } catch (err) {
      setError(apiError(err, 'Could not open that estimate.'))
    }
  }

  const local = result?.local_currency
  const mine = result?.your_currency

  return (
    <StudentPageShell
      title="Real Net Cost Estimator"
      subtitle="See the full price of studying abroad, including hidden costs, before you pay any application fee."
    >
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        {/* ---------------- Left: inputs ---------------- */}
        <form onSubmit={handleCalculate} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm h-fit">
          <Step n="1" title="Program">
            <select
              value={programId}
              onChange={(e) => handleProgramChange(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            >
              <option value="">Choose a program…</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.university_name} · {p.name} ({p.country_name})
                </option>
              ))}
            </select>
            {options && (
              <p className="mt-1 text-xs text-slate-500">
                {options.city}, {options.country} · {options.years} year{options.years > 1 ? 's' : ''} · prices in {options.local_currency}
              </p>
            )}
          </Step>

          <Step n="2" title="Show amounts in">
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            >
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Step>

          <Step n="3" title={`Living style${options ? ` in ${options.city}` : ''}`}>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
              {LIVING_STYLES.map((s) => (
                <button
                  type="button"
                  key={s.value}
                  onClick={() => setLivingStyle(s.value)}
                  className={`rounded-lg py-2 text-sm font-medium ${
                    livingStyle === s.value ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </Step>

          <Step n="4" title="Scholarship">
            <select
              value={scholarshipId}
              onChange={(e) => setScholarshipId(e.target.value)}
              disabled={!options}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm disabled:bg-slate-50"
            >
              <option value="">No scholarship</option>
              {options?.scholarships.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {formatMoney(s.amount, options.local_currency)} / yr
                </option>
              ))}
            </select>
          </Step>

          <Step
            n="5"
            title="Part-time work"
            right={
              <input type="checkbox" checked={partTimeOn} onChange={(e) => setPartTimeOn(e.target.checked)} className="h-4 w-4 accent-indigo-600" />
            }
          >
            <div className="grid grid-cols-3 gap-2">
              <NumberInput label="Hours / week" value={hours} onChange={setHours} disabled={!partTimeOn}
                hint={options ? `Visa limit: ${options.work_rule.max_hours_per_week} h` : ''} />
              <NumberInput label="Hourly wage" value={wage} onChange={setWage} disabled={!partTimeOn}
                hint={options ? `${options.local_currency} typical` : ''} />
              <NumberInput label="Working weeks" value={weeks} onChange={setWeeks} disabled={!partTimeOn} hint="per year" />
            </div>
          </Step>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {loading ? 'Calculating…' : estimateId ? 'Recalculate' : 'Calculate & save'}
          </button>
          <p className="text-xs text-slate-400">Results are estimates, not a quote.</p>
        </form>

        {/* ---------------- Right: results ---------------- */}
        <div className="space-y-5">
          {!result && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Choose a program and click <b>Calculate &amp; save</b> to see your real net cost.
            </div>
          )}

          {result && (
            <>
              {result.warnings.map((w) => (
                <div key={w} className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">⚠ {w}</div>
              ))}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">Total cost · Year 1</p>
                  <p className="mt-1 text-3xl font-bold text-slate-900">{formatMoney(result.year_1.total_cost, local)}</p>
                  <p className="text-sm text-slate-600">{formatMoney(result.year_1.in_your_currency.total_cost, mine)}</p>
                  <p className="mt-2 text-xs text-slate-400">Tuition + living + one-time − scholarship</p>
                </div>
                <div className="rounded-2xl bg-indigo-600 p-5 text-white shadow-sm">
                  <p className="text-xs font-semibold uppercase text-indigo-200">Real net cost · Year 1</p>
                  <p className="mt-1 text-3xl font-bold">{formatMoney(result.year_1.real_net_cost, local)}</p>
                  <p className="text-sm text-indigo-100">{formatMoney(result.year_1.in_your_currency.real_net_cost, mine)}</p>
                  <p className="mt-2 text-xs text-indigo-200">
                    After {formatMoney(result.year_1.part_time_earnings, local)} expected part-time earnings
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-slate-900">How we calculate it</h2>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <Chip label="Tuition" value={formatMoney(result.year_1.tuition, local)} /> +
                  <Chip label="Living (12 mo)" value={formatMoney(result.year_1.living_costs, local)} /> +
                  <Chip label="One-time" value={formatMoney(result.year_1.one_time_costs, local)} /> −
                  <Chip label="Scholarship" value={formatMoney(result.year_1.scholarship, local)} /> =
                  <Chip label="Total cost" value={formatMoney(result.year_1.total_cost, local)} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <Chip label="Total cost" value={formatMoney(result.year_1.total_cost, local)} /> −
                  <Chip
                    label={`Part-time (${result.inputs.part_time.hours_per_week} h × ${result.inputs.part_time.hourly_wage} × ${result.inputs.part_time.working_weeks} wk)`}
                    value={formatMoney(result.year_1.part_time_earnings, local)}
                  /> =
                  <Chip label="Real net cost" value={formatMoney(result.year_1.real_net_cost, local)} highlight />
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-slate-900">Per year and full program</h2>
                <table className="mt-3 w-full text-sm">
                  <thead>
                    <tr className="text-right text-xs uppercase text-slate-400">
                      <th className="text-left font-medium py-2"></th>
                      <th className="font-medium">Year 1</th>
                      <th className="font-medium">Each later year</th>
                      <th className="font-medium">Full program ({result.program.years} yr)</th>
                    </tr>
                  </thead>
                  <tbody className="text-right">
                    <Row label="Total cost" r={result} field="total_cost" cur={local} />
                    <Row label="Part-time earnings" r={result} field="part_time_earnings" cur={local} minus />
                    <Row label="Real net cost" r={result} field="real_net_cost" cur={local} bold />
                    <tr className="border-t border-slate-100">
                      <td className="py-2 text-left text-slate-600">Real net cost in {mine}</td>
                      <td>{formatMoney(result.year_1.in_your_currency.real_net_cost, mine)}</td>
                      <td>{formatMoney(result.each_later_year.in_your_currency.real_net_cost, mine)}</td>
                      <td>{formatMoney(result.full_program.in_your_currency.real_net_cost, mine)}</td>
                    </tr>
                  </tbody>
                </table>
                <p className="mt-3 text-xs text-slate-500">
                  1 {result.exchange_rate.base} = {result.exchange_rate.rate} {result.exchange_rate.target} · {result.exchange_rate.source}
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <Link
                  to={`/student/cost-estimator/${result.estimate_id}`}
                  className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  View detailed breakdown →
                </Link>
                <Link
                  to="/student/visa-funds"
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Check my visa funds →
                </Link>
              </div>
            </>
          )}

          {saved.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-slate-900">My saved estimates</h2>
              <ul className="mt-3 divide-y divide-slate-100">
                {saved.map((s) => (
                  <li key={s.id} className="flex items-center justify-between py-2 text-sm">
                    <span>
                      <span className="font-medium text-slate-800">{s.university}</span> · {s.program}
                    </span>
                    <button onClick={() => openSaved(s.id)} className="text-indigo-600 hover:underline" type="button">
                      Open
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </StudentPageShell>
  )
}

// ---------- small display helpers ----------
function Step({ n, title, right, children }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600">{n}</span>
          <span className="font-semibold text-slate-900">{title}</span>
        </div>
        {right}
      </div>
      {children}
    </div>
  )
}

function NumberInput({ label, value, onChange, disabled, hint }) {
  return (
    <label className="text-xs text-slate-500">
      {label}
      <input
        type="number"
        min="0"
        step="any"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border border-slate-200 px-2 py-2 text-sm text-slate-900 disabled:bg-slate-50"
      />
      <span className="text-[11px] text-slate-400">{hint}</span>
    </label>
  )
}

function Chip({ label, value, highlight }) {
  return (
    <span className={`inline-flex flex-col rounded-lg border px-3 py-1.5 ${highlight ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-slate-50'}`}>
      <span className={`text-[11px] ${highlight ? 'text-indigo-100' : 'text-slate-500'}`}>{label}</span>
      <span className="font-semibold">{value}</span>
    </span>
  )
}

function Row({ label, r, field, cur, minus, bold }) {
  const show = (v) => (minus ? `− ${formatMoney(v, cur)}` : formatMoney(v, cur))
  return (
    <tr className={`border-t border-slate-100 ${bold ? 'bg-indigo-50 font-semibold text-indigo-700' : ''}`}>
      <td className="py-2 text-left">{label}</td>
      <td>{show(r.year_1[field])}</td>
      <td>{show(r.each_later_year[field])}</td>
      <td>{show(r.full_program[field])}</td>
    </tr>
  )
}
