import { useEffect, useState } from 'react'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'
import { apiError, formatMoney } from '../../utils/money'

// City Life Comparison (Module 1, Feature 4) - Kamran
// Uses: GET /api/city-life/cities, GET /api/city-life/cities/{id},
//       GET /api/city-life/compare?city_ids=1,2, PUT /api/city-life/cities/{id}/my-report

const CURRENCIES = ['EUR', 'BDT', 'USD', 'GBP', 'CAD', 'AUD', 'INR']
const SCORE_LABELS = {
  affordability: 'Affordability',
  climate: 'Climate',
  daily_needs: 'Daily needs',
  transport: 'Transport',
  healthcare: 'Healthcare',
  overall: 'Overall',
}

function ScoreBar({ label, value }) {
  const color = value >= 70 ? 'bg-emerald-500' : value >= 40 ? 'bg-amber-400' : 'bg-rose-400'
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-24 text-slate-600">{label}</span>
      <div className="flex-1 h-2 bg-slate-100 rounded-full">
        <div className={`h-2 rounded-full ${color}`} style={{ width: `${value}%` }} />
      </div>
      <span className="w-8 text-right font-semibold text-slate-700">{value}</span>
    </div>
  )
}

export default function CityLifePage() {
  const [currency, setCurrency] = useState('EUR')
  const [cities, setCities] = useState([])
  const [selected, setSelected] = useState([]) // city ids picked for comparison
  const [comparison, setComparison] = useState(null)
  const [detail, setDetail] = useState(null)
  const [report, setReport] = useState({ monthly_rent: '', monthly_food: '', monthly_transport: '' })
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/api/city-life/cities', { params: { currency } })
      .then((res) => setCities(res.data))
      .catch((err) => setError(apiError(err, 'Could not load cities.')))
  }, [currency])

  const toggle = (id) => {
    if (selected.includes(id)) setSelected(selected.filter((x) => x !== id))
    else if (selected.length < 4) setSelected([...selected, id])
  }

  const compare = async () => {
    setError('')
    setLoading(true)
    try {
      const res = await api.get('/api/city-life/compare', { params: { city_ids: selected.join(','), currency } })
      setComparison(res.data)
      setDetail(null)
    } catch (err) {
      setError(apiError(err, 'Could not compare these cities.'))
    } finally {
      setLoading(false)
    }
  }

  const openDetail = async (id) => {
    setError('')
    setMessage('')
    setLoading(true)
    try {
      const res = await api.get(`/api/city-life/cities/${id}`, { params: { currency } })
      setDetail(res.data)
      setReport({ monthly_rent: '', monthly_food: '', monthly_transport: '' })
    } catch (err) {
      setError(apiError(err, 'Could not load this city.'))
    } finally {
      setLoading(false)
    }
  }

  const saveReport = async (e) => {
    e.preventDefault()
    setError('')
    try {
      const body = {
        monthly_rent: Number(report.monthly_rent),
        monthly_food: Number(report.monthly_food),
        monthly_transport: Number(report.monthly_transport),
      }
      const res = await api.put(`/api/city-life/cities/${detail.city_id}/my-report`, body)
      setMessage(res.data.message)
      setDetail({ ...detail, student_reports: res.data.student_reports })
    } catch (err) {
      setError(apiError(err, 'Could not save your costs.'))
    }
  }

  // Show a table value: money for the cost row, plain number otherwise
  const cell = (row, value) => {
    if (value === null || value === undefined) return '—'
    return row.key === 'monthly_cost' ? formatMoney(value, comparison.currency) : value
  }

  return (
    <StudentPageShell
      title="City Life Comparison"
      subtitle="What daily life costs and feels like near campus: living costs, climate, shops, transport and healthcare."
    >
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-slate-600">
          Show costs in{' '}
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="ml-1 border border-slate-300 rounded-lg px-2 py-1">
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <button
          onClick={compare}
          disabled={selected.length < 2 || loading}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
        >
          Compare {selected.length} selected (2–4)
        </button>
        {loading && <span className="text-sm text-slate-500">Loading live data…</span>}
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}
      {message && <p className="text-sm text-emerald-700">{message}</p>}

      {/* City cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {cities.map((c) => (
          <div
            key={c.city_id}
            className={`p-4 rounded-2xl border bg-white ${selected.includes(c.city_id) ? 'border-indigo-500 ring-2 ring-indigo-100' : 'border-slate-200'}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-slate-900">{c.city}</p>
                <p className="text-xs text-slate-500">{c.country} · {c.universities} universit{c.universities === 1 ? 'y' : 'ies'}</p>
              </div>
              <input type="checkbox" checked={selected.includes(c.city_id)} onChange={() => toggle(c.city_id)} className="mt-1 cursor-pointer" />
            </div>
            <p className="mt-2 text-lg font-bold text-indigo-600">
              {formatMoney(c.monthly_total_in_your_currency, c.your_currency)}
              <span className="text-xs font-normal text-slate-500"> / month</span>
            </p>
            <p className="text-xs text-slate-500">Overall score {c.overall_score}/100{!c.has_public_data && ' (costs only)'}</p>
            <button onClick={() => openDetail(c.city_id)} className="mt-2 text-xs font-semibold text-indigo-600 hover:underline cursor-pointer">
              Details →
            </button>
          </div>
        ))}
      </div>

      {/* Comparison table */}
      {comparison && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 overflow-x-auto">
          <h2 className="font-semibold text-slate-900 mb-3">Side by side</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="py-2 pr-3">Measure</th>
                {comparison.cities.map((c) => <th key={c.city_id} className="py-2 pr-3">{c.city}</th>)}
              </tr>
            </thead>
            <tbody>
              {comparison.table.map((row) => (
                <tr key={row.key} className="border-t border-slate-100">
                  <td className="py-2 pr-3 text-slate-600">{row.label}</td>
                  {comparison.cities.map((c) => {
                    const best = row.best_city_id === c.city_id
                    const worst = row.worst_city_id === c.city_id
                    return (
                      <td key={c.city_id} className={`py-2 pr-3 font-medium ${best ? 'text-emerald-700' : worst ? 'text-rose-600' : 'text-slate-800'}`}>
                        {cell(row, row.values[c.city_id])} {best && '★'}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-500">★ green = best, red = worst in that row.</p>
          <div className="mt-4 grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            {comparison.cities.map((c) => (
              <div key={c.city_id} className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">{c.city}</p>
                {Object.entries(c.scores).map(([k, v]) => <ScoreBar key={k} label={SCORE_LABELS[k]} value={v} />)}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* One city in detail */}
      {detail && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 grid lg:grid-cols-3 gap-6">
          <div>
            <h2 className="font-semibold text-slate-900">{detail.city}, {detail.country}</h2>
            <p className="text-xs text-slate-500 mb-2">{detail.universities.join(' · ')}</p>
            <ul className="text-sm space-y-1">
              {detail.living_costs.items.map((item) => (
                <li key={item.name} className="flex justify-between">
                  <span className="text-slate-600">{item.name}</span>
                  <span>{formatMoney(item.monthly, detail.local_currency)}</span>
                </li>
              ))}
              <li className="flex justify-between border-t pt-1 font-semibold">
                <span>Total per month</span>
                <span>{formatMoney(detail.living_costs.monthly_total, detail.local_currency)}</span>
              </li>
            </ul>
            <p className="text-xs text-slate-500 mt-1">
              ≈ {formatMoney(detail.living_costs.monthly_total_in_your_currency, detail.living_costs.your_currency)} · admin data verified{' '}
              {new Date(detail.living_costs.last_verified_at).toLocaleDateString()}
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-slate-800 text-sm">Life near campus (public data)</h3>
            {detail.public_data ? (
              <ul className="text-sm space-y-1 text-slate-700">
                <li>🌡 Average {detail.public_data.avg_temp_c} °C (coldest month {detail.public_data.coldest_month_c} °C, warmest {detail.public_data.warmest_month_c} °C)</li>
                <li>🌧 {detail.public_data.rainy_days_per_year} rainy days a year</li>
                <li>🛒 {detail.public_data.supermarkets} supermarkets within 2 km</li>
                <li>🚌 {detail.public_data.transit_stops} bus/train/tram stops within 2 km</li>
                <li>🏥 {detail.public_data.healthcare_places} hospitals, clinics, doctors, pharmacies within 2 km</li>
                <li className="text-xs text-slate-500">Source: {detail.public_data.source} · fetched {new Date(detail.public_data.fetched_at).toLocaleDateString()}</li>
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Public data is not available right now.</p>
            )}
            {Object.entries(detail.scores).map(([k, v]) => <ScoreBar key={k} label={SCORE_LABELS[k]} value={v} />)}
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-slate-800 text-sm">What students really pay</h3>
            {detail.student_reports.shown ? (
              <ul className="text-sm text-slate-700">
                <li>Rent {formatMoney(detail.student_reports.monthly_rent, detail.local_currency)}</li>
                <li>Food {formatMoney(detail.student_reports.monthly_food, detail.local_currency)}</li>
                <li>Transport {formatMoney(detail.student_reports.monthly_transport, detail.local_currency)}</li>
              </ul>
            ) : null}
            <p className="text-xs text-slate-500">{detail.student_reports.message}</p>
            <form onSubmit={saveReport} className="space-y-2">
              <p className="text-xs text-slate-600">Live here? Add your monthly costs ({detail.local_currency}):</p>
              {['monthly_rent', 'monthly_food', 'monthly_transport'].map((field) => (
                <input
                  key={field}
                  type="number"
                  min="0"
                  step="any"
                  required
                  placeholder={field.replace('monthly_', '').replace(/^./, (c) => c.toUpperCase())}
                  value={report[field]}
                  onChange={(e) => setReport({ ...report, [field]: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-2 py-1 text-sm"
                />
              ))}
              <button className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold cursor-pointer">Save my costs</button>
            </form>
          </div>
        </section>
      )}
    </StudentPageShell>
  )
}
