import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'
import { apiError, formatMoney } from '../../utils/money'

// Detailed cost breakdown of one saved estimate (Module 2, Feature 1) - Kamran
// Uses: GET /api/cost/estimates/{estimateId}

export default function CostBreakdownPage() {
  const { estimateId } = useParams() // from the URL /student/cost-estimator/:estimateId
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get(`/api/cost/estimates/${estimateId}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(apiError(err, 'Could not load this estimate.')))
  }, [estimateId])

  if (error) {
    return (
      <StudentPageShell title="Detailed cost breakdown">
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        <Link to="/student/cost-estimator" className="text-sm text-indigo-600 hover:underline">← Back to the estimator</Link>
      </StudentPageShell>
    )
  }
  if (!data) {
    return <StudentPageShell title="Detailed cost breakdown"><p className="text-slate-500">Loading…</p></StudentPageShell>
  }

  const cur = data.local_currency
  const living = data.monthly_living_costs
  const biggest = Math.max(...living.items.map((i) => i.monthly)) // for the bar widths
  const oneTimeTotal = data.one_time_cost_items.reduce((sum, i) => sum + i.amount, 0)
  const pt = data.inputs.part_time
  const rate = data.exchange_rate

  return (
    <StudentPageShell
      title="Detailed cost breakdown"
      subtitle={`${data.program.university} · ${data.program.name}. Every number we used, and the hidden costs most portals leave out.`}
      actions={
        <Link to="/student/cost-estimator" className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          ← Back to estimator
        </Link>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {/* Monthly living costs */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">Monthly living costs · {living.city}</h2>
            <ul className="mt-3 divide-y divide-slate-100">
              {living.items.map((item) => (
                <li key={item.name} className="grid grid-cols-[1fr_1fr_auto] items-center gap-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{item.name}</p>
                    <p className="text-xs text-slate-500">{item.note}</p>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100">
                    <div className="h-2 rounded-full bg-teal-500" style={{ width: `${(item.monthly / biggest) * 100}%` }} />
                  </div>
                  <p className="text-sm font-semibold">{formatMoney(item.monthly, cur)} / mo</p>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between rounded-xl bg-indigo-50 px-4 py-3 text-sm font-semibold">
              <span>Monthly total × 12 months</span>
              <span className="text-indigo-700">
                {formatMoney(living.monthly_total, cur)} / mo → {formatMoney(living.yearly_total, cur)} / yr
              </span>
            </div>
          </section>

          {/* One-time costs */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">One-time costs · Year 1 only</h2>
            <ul className="mt-3 divide-y divide-slate-100">
              {data.one_time_cost_items.map((item) => (
                <li key={item.name} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      {item.name}
                      {item.is_hidden && (
                        <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-700">Hidden cost</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">{item.note}</p>
                  </div>
                  <p className="text-sm font-semibold">{formatMoney(item.amount, cur)}</p>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between rounded-xl bg-indigo-50 px-4 py-3 text-sm font-semibold">
              <span>One-time total</span>
              <span className="text-indigo-700">{formatMoney(oneTimeTotal, cur)}</span>
            </div>
          </section>

          {/* Totals */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">Totals</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <Total label="Real net cost · Year 1" value={formatMoney(data.year_1.real_net_cost, cur)} sub={formatMoney(data.year_1.in_your_currency.real_net_cost, data.your_currency)} />
              <Total label="Real net cost · each later year" value={formatMoney(data.each_later_year.real_net_cost, cur)} sub={formatMoney(data.each_later_year.in_your_currency.real_net_cost, data.your_currency)} />
              <Total label={`Real net cost · full program (${data.program.years} yr)`} value={formatMoney(data.full_program.real_net_cost, cur)} sub={formatMoney(data.full_program.in_your_currency.real_net_cost, data.your_currency)} />
            </dl>
          </section>
        </div>

        <div className="space-y-6">
          {/* Part-time earnings */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">Expected part-time earnings</h2>
            {pt.enabled ? (
              <>
                <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <Box label="Hours / week" value={`${pt.hours_per_week} h`} />
                  <Box label="Hourly wage" value={formatMoney(pt.hourly_wage, cur, 2)} />
                  <Box label="Working weeks" value={pt.working_weeks} />
                </div>
                <p className="mt-3 text-xl font-bold text-green-700">= {formatMoney(data.year_1.part_time_earnings, cur)} / year</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Part-time work is switched off for this estimate.</p>
            )}
            <p className="mt-2 text-xs text-slate-500">{data.part_time_rule.rule}</p>
          </section>

          {/* Hidden costs */}
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="font-semibold text-amber-900">⚠ {data.hidden_costs.length} hidden costs found</h2>
            <p className="mt-1 text-sm text-amber-800">Most university pages don't list these, but you still have to pay them.</p>
            <ul className="mt-3 divide-y divide-amber-200">
              {data.hidden_costs.map((h) => (
                <li key={h.name} className="flex justify-between py-2 text-sm font-medium text-amber-900">
                  <span>{h.name}</span>
                  <span>{formatMoney(h.amount, cur)}{h.per === 'year' ? ' / yr' : ''}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Exchange rate */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">Exchange rate</h2>
            <p className="mt-2 text-2xl font-bold text-indigo-600">1 {rate.base} = {rate.rate} {rate.target}</p>
            <p className="mt-1 text-xs text-slate-500">
              {rate.source}{rate.fetched_at ? ` · ${new Date(rate.fetched_at).toLocaleString()}` : ''}
            </p>
            <p className="mt-2 text-xs text-slate-400">Rates change every day, so converted amounts are estimates.</p>
          </section>

          <Link to="/student/visa-funds" className="block rounded-xl bg-indigo-600 py-3 text-center text-sm font-semibold text-white hover:bg-indigo-700">
            Use in Proof-of-Funds Simulator →
          </Link>
        </div>
      </div>
    </StudentPageShell>
  )
}

function Box({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 p-2">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className="font-semibold">{value}</p>
    </div>
  )
}

function Total({ label, value, sub }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-lg font-bold text-slate-900">{value}</dd>
      <dd className="text-xs text-slate-500">{sub}</dd>
    </div>
  )
}
