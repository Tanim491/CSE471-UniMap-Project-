import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'
import { apiError, formatMoney } from '../../utils/money'

// Detailed cost breakdown of one saved estimate (Module 2, Feature 1) - Kamran
// Uses: GET /api/cost/estimates/{estimateId}
// Layout follows Figma frame 05 (Detailed cost breakdown).

export default function CostBreakdownPage() {
  const { estimateId } = useParams() // from the URL /student/cost-estimator/:estimateId
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState('year') // year | program

  useEffect(() => {
    api.get(`/api/cost/estimates/${estimateId}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(apiError(err, 'Could not load this estimate.')))
  }, [estimateId])

  const crumbs = [{ label: 'Cost Estimator', to: '/student/cost-estimator' }]

  if (error) {
    return (
      <StudentPageShell breadcrumb={crumbs} title="Detailed cost breakdown">
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        <Link to="/student/cost-estimator" className="text-sm text-brand-600 hover:underline">← Back to the estimator</Link>
      </StudentPageShell>
    )
  }
  if (!data) {
    return (
      <StudentPageShell breadcrumb={crumbs} title="Detailed cost breakdown">
        <div className="card h-80 animate-pulse" />
      </StudentPageShell>
    )
  }

  const cur = data.local_currency
  const living = data.monthly_living_costs
  const biggest = Math.max(...living.items.map((i) => i.monthly)) // for the bar widths
  const oneTimeTotal = data.one_time_cost_items.reduce((sum, i) => sum + i.amount, 0)
  const pt = data.inputs.part_time
  const rate = data.exchange_rate
  const years = data.program.years
  const whole = period === 'program'
  const months = whole ? 12 * years : 12
  const earnings = whole ? data.full_program.part_time_earnings : data.year_1.part_time_earnings
  const liveRate = !/offline|unreachable/.test(rate.source || '')

  return (
    <StudentPageShell
      breadcrumb={[...crumbs, { label: `${data.program.university} · ${data.program.name}` }]}
      title="Detailed cost breakdown"
      subtitle="Every number we used, where it comes from, and the hidden costs most portals leave out."
      actions={
        <div className="flex rounded-xl border border-[#ebe8f5] bg-[#f7f6fb] p-1">
          {[
            ['year', 'Per year'],
            ['program', `Full program (${years} yr)`],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setPeriod(k)}
              className={`h-10 rounded-lg px-6 text-sm font-medium ${period === k ? 'bg-white text-ink shadow-sm' : 'text-slate-500 hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
        <div className="space-y-6">
          {/* Monthly living costs */}
          <section className="card p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[17px] font-bold text-ink">Monthly living costs · {living.city}</h2>
              <span className="text-xs text-slate-400">City data · checked by admins</span>
            </div>
            <ul className="mt-3 divide-y divide-[#ebe8f5] border-t border-[#ebe8f5]">
              {living.items.map((item) => (
                <li key={item.name} className="grid grid-cols-[1fr_1.1fr_110px] items-center gap-6 py-3.5">
                  <div>
                    <p className="text-[15px] font-medium text-ink">{item.name}</p>
                    <p className="text-xs text-slate-500">{item.note}</p>
                  </div>
                  <div className="h-2 rounded-full bg-[#f1eff8]">
                    <div className="h-2 rounded-full bg-mint" style={{ width: `${(item.monthly / biggest) * 100}%` }} />
                  </div>
                  <p className="text-right text-[15px] font-semibold text-ink">{formatMoney(item.monthly, cur)} / mo</p>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap justify-between gap-2 rounded-xl bg-brand-50/70 px-4 py-3.5 text-[15px] font-semibold">
              <span className="text-ink">Monthly total × {months} months</span>
              <span className="text-brand-600">
                {formatMoney(living.monthly_total, cur)} / mo → {formatMoney(living.monthly_total * months, cur)}
                {whole ? ' total' : ' / yr'}
              </span>
            </div>
          </section>

          {/* One-time costs */}
          <section className="card p-6">
            <h2 className="text-[17px] font-bold text-ink">One-time costs · Year 1 only</h2>
            <ul className="mt-3 divide-y divide-[#ebe8f5] border-t border-[#ebe8f5]">
              {data.one_time_cost_items.map((item) => (
                <li key={item.name} className="flex items-center justify-between py-3.5">
                  <div>
                    <p className="flex items-center gap-2 text-[15px] font-medium text-ink">
                      {item.name}
                      {item.is_hidden && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700">Hidden cost</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">{item.note}</p>
                  </div>
                  <p className="text-[15px] font-semibold text-ink">{formatMoney(item.amount, cur)}</p>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between rounded-xl bg-brand-50/70 px-4 py-3.5 text-[15px] font-semibold">
              <span className="text-ink">One-time total</span>
              <span className="text-brand-600">{formatMoney(oneTimeTotal, cur)}</span>
            </div>
          </section>

          {/* Totals */}
          <section className="card p-6">
            <h2 className="text-[17px] font-bold text-ink">Real net cost</h2>
            <dl className="mt-4 grid gap-3 sm:grid-cols-3">
              <Total active={!whole} label="Year 1" value={formatMoney(data.year_1.real_net_cost, cur)} sub={formatMoney(data.year_1.in_your_currency.real_net_cost, data.your_currency)} />
              <Total label="Each later year" value={formatMoney(data.each_later_year.real_net_cost, cur)} sub={formatMoney(data.each_later_year.in_your_currency.real_net_cost, data.your_currency)} />
              <Total active={whole} label={`Full program (${years} yr)`} value={formatMoney(data.full_program.real_net_cost, cur)} sub={formatMoney(data.full_program.in_your_currency.real_net_cost, data.your_currency)} />
            </dl>
          </section>
        </div>

        <div className="space-y-6">
          {/* Part-time earnings */}
          <section className="card p-6">
            <h2 className="text-[17px] font-bold text-ink">Expected part-time earnings</h2>
            {pt.enabled ? (
              <>
                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <Box label="Hours / week" value={`${pt.hours_per_week} h`} />
                  <Box label="Hourly wage" value={formatMoney(pt.hourly_wage, cur, 2)} />
                  <Box label="Working weeks" value={pt.working_weeks} />
                </div>
                <p className="mt-4 text-[24px] font-bold text-emerald-700">
                  = {formatMoney(earnings, cur)} {whole ? `in ${years} years` : '/ year'}
                </p>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Part-time work is switched off for this estimate.</p>
            )}
            <p className="mt-2 text-xs leading-5 text-slate-500">{data.part_time_rule.rule}</p>
          </section>

          {/* Hidden costs */}
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <h2 className="flex items-center gap-3 text-[17px] font-bold text-amber-900">
              <svg width="26" height="24" viewBox="0 0 26 24" aria-hidden="true">
                <path d="M13 1L25 23H1L13 1z" fill="#d97706" />
                <path d="M13 9v6" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
                <circle cx="13" cy="19" r="1.4" fill="#fff" />
              </svg>
              {data.hidden_costs.length} hidden costs found
            </h2>
            <p className="mt-2 text-sm text-amber-800">Most university pages don't list these, but you still have to pay them.</p>
            <ul className="mt-3 divide-y divide-amber-200 border-t border-amber-200">
              {data.hidden_costs.map((h) => (
                <li key={h.name} className="flex justify-between py-3 text-[15px] font-medium text-amber-900">
                  <span>{h.name}</span>
                  <span className="font-semibold">
                    {formatMoney(h.amount, cur)}
                    {h.per === 'year' ? ' / yr' : ''}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Exchange rate */}
          <section className="card p-6">
            <h2 className="text-[17px] font-bold text-ink">Exchange rate</h2>
            <p className="mt-2 text-[26px] font-bold text-brand-600">
              1 {rate.base} = {rate.rate} {rate.target}
            </p>
            <p className="mt-1 flex items-center gap-2 text-xs text-slate-600">
              <span className={`h-2 w-2 rounded-full ${liveRate ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              {rate.source}
              {rate.fetched_at ? ` · ${new Date(rate.fetched_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}
            </p>
            <p className="mt-3 text-xs text-slate-400">Rates change every day, so {rate.target} amounts are estimates.</p>
          </section>

          <button type="button" onClick={() => window.print()} className="card block h-12 w-full text-sm font-semibold text-ink hover:bg-[#f7f6fb]">
            Download PDF
          </button>
          <Link to="/student/visa-funds" className="flex h-12 items-center justify-center rounded-xl bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700">
            Use in Proof-of-Funds Simulator →
          </Link>
        </div>
      </div>
    </StudentPageShell>
  )
}

function Box({ label, value }) {
  return (
    <div className="rounded-xl border border-[#ebe8f5] bg-[#f7f6fb] px-3 py-2.5">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className="text-[18px] font-bold text-ink">{value}</p>
    </div>
  )
}

function Total({ label, value, sub, active }) {
  return (
    <div className={`rounded-xl p-4 ${active ? 'bg-brand-600 text-white' : 'bg-[#f7f6fb]'}`}>
      <dt className={`text-xs ${active ? 'text-white/80' : 'text-slate-500'}`}>{label}</dt>
      <dd className="mt-1 text-xl font-bold">{value}</dd>
      <dd className={`text-xs ${active ? 'text-white/80' : 'text-slate-500'}`}>{sub}</dd>
    </div>
  )
}
