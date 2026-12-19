import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'
import { apiError, formatMoney } from '../../utils/money'
import { shortUniName, useProgramCatalog } from '../../hooks/useProgramCatalog'
import { UniBadge, Switch } from '../../components/discover/ui'

// Real Net Cost Estimator (Module 2, Feature 1) - Kamran
// Uses: GET /api/student/programs, GET /api/cost/programs/{id}/options,
//       GET/POST /api/cost/estimates, PUT /api/cost/estimates/{id}

const CURRENCIES = [
  ['BDT', 'Bangladeshi Taka'],
  ['EUR', 'Euro'],
  ['USD', 'US Dollar'],
  ['GBP', 'British Pound'],
  ['CAD', 'Canadian Dollar'],
  ['AUD', 'Australian Dollar'],
  ['INR', 'Indian Rupee'],
]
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
  const [changingProgram, setChangingProgram] = useState(false)
  const [tableIn, setTableIn] = useState('local') // local | mine (the EUR/BDT switch on the table)
  const [liveRate, setLiveRate] = useState(null)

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

  // Live exchange-rate line under "Show amounts in"
  useEffect(() => {
    if (!options) return setLiveRate(null)
    api.get('/api/cost/exchange-rate', { params: { base: options.local_currency, target: currency } })
      .then((res) => setLiveRate(res.data))
      .catch(() => setLiveRate(null))
  }, [options, currency])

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
  const chosen = programs.find((p) => String(p.id) === String(programId))

  return (
    <StudentPageShell
      title="Real Net Cost Estimator"
      subtitle="See the full price of studying abroad, including hidden costs, before you pay any application fee."
    >
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-[440px_1fr]">
        {/* ---------------- Left: inputs ---------------- */}
        <form onSubmit={handleCalculate} className="card h-fit space-y-6 p-6">
          <Step n="1" title="Program">
            {chosen && !changingProgram ? (
              <div className="flex items-center gap-3 rounded-xl border border-brand-200 bg-brand-50/50 p-3.5">
                <ProgramBadge programId={chosen.id} fallback={chosen.university_name} />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold leading-snug text-ink">
                    {shortUniName(chosen.university_name, options?.city)} · {chosen.name.replace(/^MSc\b/, 'M.Sc.').replace(/^BSc\b/, 'B.Sc.')}
                  </p>
                  <p className="text-xs text-slate-500">
                    {options ? `${options.city}, ${options.country} · ${options.years} year${options.years > 1 ? 's' : ''}` : chosen.country_name}
                  </p>
                </div>
                <button type="button" onClick={() => setChangingProgram(true)} className="text-sm font-medium text-brand-600 hover:underline">
                  Change
                </button>
              </div>
            ) : (
              <select
                value={programId}
                autoFocus={changingProgram}
                onChange={(e) => {
                  setChangingProgram(false)
                  handleProgramChange(e.target.value)
                }}
                className="h-12 w-full rounded-xl border border-[#e3e0ee] bg-white px-3.5 text-sm focus:border-brand-400 focus:outline-none"
              >
                <option value="">Choose a program…</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.university_name} · {p.name} ({p.country_name})
                  </option>
                ))}
              </select>
            )}
          </Step>

          <Step n="2" title="Show amounts in">
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="h-12 w-full rounded-xl border border-[#e3e0ee] bg-white px-3.5 text-sm focus:border-brand-400 focus:outline-none"
            >
              {CURRENCIES.map(([code, name]) => (
                <option key={code} value={code}>
                  {code} · {name}
                </option>
              ))}
            </select>
            {liveRate && (
              <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                <span className={`h-2 w-2 rounded-full ${/offline|unreachable/.test(liveRate.source) ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                Live rate: 1 {liveRate.base} = {liveRate.rate} {liveRate.target} (Frankfurter
                {liveRate.fetched_at ? `, ${new Date(liveRate.fetched_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''})
              </p>
            )}
          </Step>

          <Step n="3" title={`Living style${options ? ` in ${options.city}` : ''}`}>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#ebe8f5] bg-[#f7f6fb] p-1">
              {LIVING_STYLES.map((s) => (
                <button
                  type="button"
                  key={s.value}
                  onClick={() => setLivingStyle(s.value)}
                  className={`h-10 rounded-lg text-sm font-medium ${
                    livingStyle === s.value ? 'bg-white text-ink shadow-sm' : 'text-slate-500 hover:text-ink'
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
              className="h-12 w-full rounded-xl border border-[#e3e0ee] bg-white px-3.5 text-sm focus:border-brand-400 focus:outline-none disabled:bg-[#f7f6fb]"
            >
              <option value="">No scholarship</option>
              {options?.scholarships.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {formatMoney(s.amount, options.local_currency)} / yr
                </option>
              ))}
            </select>
          </Step>

          <Step n="5" title="Part-time work" right={<Switch checked={partTimeOn} onChange={setPartTimeOn} label="Part-time work" />}>
            <div className="grid grid-cols-3 gap-2.5">
              <NumberInput label="Hours / week" value={hours} onChange={setHours} disabled={!partTimeOn}
                hint={options ? `Visa limit: ${options.work_rule.max_hours_per_week} h` : ''} />
              <NumberInput label="Hourly wage" value={wage} onChange={setWage} disabled={!partTimeOn}
                hint={options ? `${options.city} typical (${options.local_currency})` : ''} />
              <NumberInput label="Working weeks" value={weeks} onChange={setWeeks} disabled={!partTimeOn} hint="per year" />
            </div>
          </Step>

          <button
            type="submit"
            disabled={loading}
            className="h-12 w-full rounded-xl bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {loading ? 'Calculating…' : estimateId ? 'Recalculate' : 'Calculate & save'}
          </button>
          <p className="text-xs leading-5 text-slate-400">
            City and visa data are checked by Unimap admins.
            <br />
            Results are estimates, not a quote.
          </p>
        </form>

        {/* ---------------- Right: results ---------------- */}
        <div className="space-y-6">
          {!result && (
            <div className="card flex min-h-[300px] flex-col items-center justify-center border-dashed p-10 text-center">
              <p className="text-lg font-semibold text-ink">Your real net cost will appear here</p>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Choose a program and press <b>Calculate &amp; save</b>. We add tuition, living and one-time costs, then take off scholarships and part-time pay.
              </p>
            </div>
          )}

          {result && (
            <>
              {result.warnings.map((w) => (
                <div key={w} className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">⚠ {w}</div>
              ))}

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="card p-6">
                  <p className="eyebrow">Total cost · Year 1</p>
                  <p className="mt-2 text-[34px] font-bold leading-none text-ink">{formatMoney(result.year_1.total_cost, local)}</p>
                  <p className="mt-2 text-[15px] text-slate-600">{formatMoney(result.year_1.in_your_currency.total_cost, mine)}</p>
                  <p className="mt-3 text-xs text-slate-400">Tuition + living + one-time − scholarship</p>
                </div>
                <div className="relative overflow-hidden rounded-2xl bg-brand-600 p-6 text-white shadow-[0_10px_30px_rgba(108,76,241,0.35)]">
                  <span className="pointer-events-none absolute -right-6 -top-6 h-32 w-32 rounded-full border-[14px] border-white/15" />
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-white/75">Real net cost · Year 1</p>
                  <p className="mt-2 text-[34px] font-bold leading-none">{formatMoney(result.year_1.real_net_cost, local)}</p>
                  <p className="mt-2 text-[15px] text-white/85">{formatMoney(result.year_1.in_your_currency.real_net_cost, mine)}</p>
                  <p className="mt-3 text-xs text-white/75">
                    After {formatMoney(result.year_1.part_time_earnings, local)} expected part-time earnings
                  </p>
                </div>
              </div>

              <div className="card p-6">
                <h2 className="text-[17px] font-bold text-ink">How we calculate it</h2>
                <div className="mt-4 flex flex-wrap items-center gap-2.5 text-sm text-slate-400">
                  <Chip label="Tuition" value={formatMoney(result.year_1.tuition, local)} /> +
                  <Chip label="Living (12 mo)" value={formatMoney(result.year_1.living_costs, local)} /> +
                  <Chip label="One-time" value={formatMoney(result.year_1.one_time_costs, local)} /> −
                  <Chip label="Scholarship" value={formatMoney(result.year_1.scholarship, local)} /> =
                  <Chip label="Total cost" value={formatMoney(result.year_1.total_cost, local)} />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2.5 text-sm text-slate-400">
                  <Chip label="Total cost" value={formatMoney(result.year_1.total_cost, local)} /> −
                  <Chip
                    label={`Part-time earnings (${result.inputs.part_time.hours_per_week} h × ${formatMoney(result.inputs.part_time.hourly_wage, local, 2)} × ${result.inputs.part_time.working_weeks} wk)`}
                    value={formatMoney(result.year_1.part_time_earnings, local)}
                  /> =
                  <Chip label="Real net cost" value={formatMoney(result.year_1.real_net_cost, local)} highlight />
                </div>
              </div>

              <MoneyGoes y={result.year_1} cur={local} />

              <div className="card overflow-x-auto p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[17px] font-bold text-ink">Per year and full program</h2>
                  {local !== mine && (
                    <div className="flex rounded-xl border border-[#ebe8f5] bg-[#f7f6fb] p-1">
                      {[['local', local], ['mine', mine]].map(([k, label]) => (
                        <button key={k} type="button" onClick={() => setTableIn(k)}
                          className={`h-9 w-24 rounded-lg text-sm font-medium ${tableIn === k ? 'bg-white text-ink shadow-sm' : 'text-slate-500'}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <YearTable r={result} cur={tableIn === 'mine' ? mine : local} inMine={tableIn === 'mine'} mine={mine} />
                <p className="mt-3 text-xs text-slate-500">
                  1 {result.exchange_rate.base} = {result.exchange_rate.rate} {result.exchange_rate.target} · {result.exchange_rate.source}
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <Link
                  to={`/student/cost-estimator/${result.estimate_id}`}
                  className="rounded-xl border border-[#e3e0ee] bg-white px-5 py-3 text-sm font-semibold text-ink hover:bg-[#f7f6fb]"
                >
                  View detailed breakdown →
                </Link>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-ink px-7 py-6 text-white">
                <div>
                  <p className="text-[17px] font-bold">Will this pass the {result.program.country} visa funds check?</p>
                  <p className="mt-1 text-sm text-white/65">Send this result to the Proof-of-Funds Simulator.</p>
                </div>
                <Link to="/student/visa-funds" className="rounded-xl bg-white px-10 py-3.5 text-sm font-semibold text-brand-600 hover:bg-brand-50">
                  Check my funds →
                </Link>
              </div>
            </>
          )}

          {saved.length > 0 && (
            <div className="card p-6">
              <h2 className="text-[17px] font-bold text-ink">My saved estimates</h2>
              <ul className="mt-3 divide-y divide-[#ebe8f5]">
                {saved.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium text-ink">{s.university}</span> · {s.program}
                    </span>
                    <span className="flex shrink-0 items-center gap-4">
                      <button onClick={() => openSaved(s.id)} className="font-medium text-brand-600 hover:underline" type="button">
                        Open
                      </button>
                      <Link to={`/student/cost-estimator/${s.id}`} className="text-slate-500 hover:text-ink">
                        Breakdown
                      </Link>
                    </span>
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

// University badge for the chosen program (colours shared with Discover)
function ProgramBadge({ programId }) {
  const { programs } = useProgramCatalog()
  const p = programs.find((x) => x.id === Number(programId))
  if (!p) return <span className="h-11 w-11 shrink-0 rounded-xl bg-brand-200" />
  return <UniBadge uni={p.university} size="sm" />
}

function Step({ n, title, right, children }) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-600">{n}</span>
          <span className="text-[16px] font-bold text-ink">{title}</span>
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
        className="mt-1.5 h-12 w-full rounded-xl border border-[#e3e0ee] px-3 text-[15px] text-ink focus:border-brand-400 focus:outline-none disabled:bg-[#f7f6fb] disabled:text-slate-400"
      />
      <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>
    </label>
  )
}

function Chip({ label, value, highlight }) {
  return (
    <span className={`inline-flex flex-col rounded-xl border px-3.5 py-2 ${highlight ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#ebe8f5] bg-[#f7f6fb] text-ink'}`}>
      <span className={`text-[11px] ${highlight ? 'text-white/80' : 'text-slate-500'}`}>{label}</span>
      <span className="text-[15px] font-bold">{value}</span>
    </span>
  )
}

// "Where your money goes · Year 1": tuition / living / one-time bar
function MoneyGoes({ y, cur }) {
  const parts = [
    { label: 'Tuition', value: y.tuition, color: '#6c4cf1' },
    { label: 'Living costs', value: y.living_costs, color: '#22b8a0' },
    { label: 'One-time costs', value: y.one_time_costs, color: '#f59e0b' },
  ]
  const total = parts.reduce((s, p) => s + p.value, 0) || 1
  return (
    <div className="card p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-[17px] font-bold text-ink">Where your money goes · Year 1</h2>
        <span className="text-sm text-slate-500">Total before aid: {formatMoney(total, cur)}</span>
      </div>
      <div className="mt-4 flex h-4 gap-1">
        {parts.map((p) =>
          p.value > 0 ? <span key={p.label} className="rounded-md" style={{ width: `${(p.value / total) * 100}%`, background: p.color }} /> : null,
        )}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {parts.map((p) => (
          <div key={p.label}>
            <p className="flex items-center gap-2 text-sm font-medium text-ink">
              <span className="h-3 w-3 rounded" style={{ background: p.color }} /> {p.label}
            </p>
            <p className="ml-5 text-xs text-slate-500">
              {formatMoney(p.value, cur)} · {((p.value / total) * 100).toFixed(1)}%
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

// Year 1 / Year 2 / Full program table, in local money or in my currency
function YearTable({ r, cur, inMine, mine }) {
  const cols = [
    ['Year 1', r.year_1],
    ...(r.program.years > 1 ? [['Year 2', r.each_later_year]] : []),
    ['Full program', r.full_program],
  ]
  const total = (p) => (inMine ? p.in_your_currency.total_cost : p.total_cost)
  const net = (p) => (inMine ? p.in_your_currency.real_net_cost : p.real_net_cost)
  const earn = (p) => total(p) - net(p)
  return (
    <table className="mt-4 w-full text-[15px]">
      <thead>
        <tr className="text-right">
          <th />
          {cols.map(([label]) => (
            <th key={label} className="eyebrow pb-2 !font-semibold">{label}</th>
          ))}
        </tr>
      </thead>
      <tbody className="text-right">
        <tr className="border-t border-[#ebe8f5]">
          <td className="py-3 text-left text-ink">Total cost</td>
          {cols.map(([l, p]) => <td key={l}>{formatMoney(total(p), cur)}</td>)}
        </tr>
        <tr className="border-t border-[#ebe8f5]">
          <td className="py-3 text-left text-ink">Part-time earnings</td>
          {cols.map(([l, p]) => <td key={l} className="text-emerald-700">− {formatMoney(earn(p), cur)}</td>)}
        </tr>
        <tr className="border-t border-[#ebe8f5] bg-brand-50/70 font-semibold">
          <td className="rounded-l-lg py-3 pl-3 text-left text-ink">Real net cost</td>
          {cols.map(([l, p], i) => (
            <td key={l} className={`text-brand-600 ${i === cols.length - 1 ? 'rounded-r-lg pr-3' : ''}`}>{formatMoney(net(p), cur)}</td>
          ))}
        </tr>
        {!inMine && (
          <tr className="border-t border-[#ebe8f5]">
            <td className="py-3 text-left text-ink">In {mine}</td>
            {cols.map(([l, p]) => <td key={l}>{Math.round(p.in_your_currency.real_net_cost).toLocaleString('en-US')}</td>)}
          </tr>
        )}
      </tbody>
    </table>
  )
}
