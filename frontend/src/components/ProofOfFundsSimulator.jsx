import { useEffect, useMemo, useState } from 'react'
import api from '../api/client'

const DEFAULT_SOURCE = {
  source_type: 'savings',
  label: 'Personal Savings',
  amount: '10000',
  currency: 'USD',
  holding_period_months: '3',
  sponsor_name: '',
}

const STRESS_PRESETS = [
  { label: 'No Stress', fx: 0, cost: 0 },
  { label: 'Mild (-5% FX / +5% Cost)', fx: 5, cost: 5 },
  { label: 'Moderate (-10% FX / +10% Cost)', fx: 10, cost: 10 },
  { label: 'Severe (-20% FX / +15% Cost)', fx: 20, cost: 15 },
]

function formatMoney(value, currency) {
  return `${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency || ''}`.trim()
}

function formatDate(iso) {
  if (!iso) return 'Unknown'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return String(iso)
  return dt.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

export default function ProofOfFundsSimulator() {
  const [rules, setRules] = useState([])
  const [currenciesInfo, setCurrenciesInfo] = useState({
    provider: 'Frankfurter',
    source: 'frankfurter',
    currencies: ['AUD', 'CAD', 'CHF', 'EUR', 'GBP', 'INR', 'JPY', 'USD'],
    note: '',
  })
  const [programs, setPrograms] = useState([])
  const [universities, setUniversities] = useState([])

  const [selectedCountryId, setSelectedCountryId] = useState('')
  const [selectedProgramId, setSelectedProgramId] = useState('')
  const [usesBlockedAccount, setUsesBlockedAccount] = useState(false)
  const [sources, setSources] = useState([{ ...DEFAULT_SOURCE }])
  const [stress, setStress] = useState({
    currency_fall_percent: 10,
    living_cost_rise_percent: 10,
  })

  const [loadingInit, setLoadingInit] = useState(true)
  const [simulating, setSimulating] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  useEffect(() => {
    const loadInitial = async () => {
      setLoadingInit(true)
      try {
        const [rRes, cRes, pRes, uRes] = await Promise.all([
          api.get('/api/student/proof-of-funds/rules'),
          api.get('/api/student/proof-of-funds/currencies').catch(() => null),
          api.get('/api/student/programs').catch(() => ({ data: [] })),
          api.get('/api/student/universities').catch(() => ({ data: [] })),
        ])
        setRules(rRes.data)
        if (rRes.data.length > 0) {
          setSelectedCountryId(String(rRes.data[0].country_id))
        }
        if (cRes?.data) {
          setCurrenciesInfo(cRes.data)
        }
        setPrograms(pRes.data || [])
        setUniversities(uRes.data || [])
      } catch (err) {
        setError(err.response?.data?.detail || 'Could not load proof-of-funds rules.')
      } finally {
        setLoadingInit(false)
      }
    }
    loadInitial()
  }, [])

  const uniqueCountryRules = useMemo(() => {
    const seen = new Set()
    return rules.filter((r) => {
      if (seen.has(r.country_id)) return false
      seen.add(r.country_id)
      return true
    })
  }, [rules])

  const activeRule = useMemo(
    () => uniqueCountryRules.find((r) => String(r.country_id) === String(selectedCountryId)) || null,
    [uniqueCountryRules, selectedCountryId]
  )

  const countryPrograms = useMemo(() => {
    if (!selectedCountryId) return []
    const uniIds = new Set(
      universities
        .filter((u) => String(u.country_id) === String(selectedCountryId))
        .map((u) => u.id)
    )
    return programs.filter((p) => uniIds.has(p.university_id))
  }, [programs, universities, selectedCountryId])

  const handleCountryChange = (newCountryId) => {
    setSelectedCountryId(newCountryId)
    setSelectedProgramId('')
    setResult(null)
    setError('')
  }

  const updateSource = (index, field, value) => {
    setSources((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    )
  }

  const addSource = () => {
    setSources((prev) => [
      ...prev,
      {
        source_type: 'sponsor',
        label: '',
        amount: '5000',
        currency: 'USD',
        holding_period_months: '3',
        sponsor_name: 'Parents',
      },
    ])
  }

  const removeSource = (index) => {
    if (sources.length <= 1) return
    setSources((prev) => prev.filter((_, idx) => idx !== index))
  }

  const runSimulation = async (e) => {
    e.preventDefault()
    if (!selectedCountryId) {
      setError('Select a destination country first.')
      return
    }
    setError('')
    setSimulating(true)

    try {
      const payload = {
        country_id: Number(selectedCountryId),
        program_id: selectedProgramId ? Number(selectedProgramId) : null,
        uses_blocked_account: Boolean(usesBlockedAccount),
        sources: sources.map((s) => ({
          source_type: s.source_type,
          amount: Number(s.amount),
          currency: s.currency.trim().toUpperCase(),
          holding_period_months: Number(s.holding_period_months || 0),
          sponsor_name: s.source_type === 'sponsor' ? s.sponsor_name.trim() : null,
          label: s.label.trim() || null,
        })),
        stress: {
          currency_fall_percent: Number(stress.currency_fall_percent || 0),
          living_cost_rise_percent: Number(stress.living_cost_rise_percent || 0),
        },
      }

      const res = await api.post('/api/student/proof-of-funds/simulate', payload)
      setResult(res.data)
    } catch (err) {
      const detail = err.response?.data?.detail
      if (Array.isArray(detail)) {
        setError(detail.map((d) => d.msg).join(' '))
      } else {
        setError(detail || 'Simulation failed. Check your funding inputs and try again.')
      }
    } finally {
      setSimulating(false)
    }
  }

  if (loadingInit) {
    return <p className="text-sm text-slate-500">Loading destination visa financial rules...</p>
  }

  return (
    <div className="space-y-6">
      {/* Intro & Disclaimer Banner */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-semibold text-slate-900">
              Visa Proof-of-Funds &amp; Financial Risk Simulator
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
              Live Frankfurter FX Rates
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Test your funding sources against admin-verified destination visa rules, apply a depreciation buffer, and stress-test currency drops or living-cost spikes before you apply.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="font-bold cursor-pointer">×</button>
        </div>
      )}

      <form onSubmit={runSimulation} className="space-y-6">
        {/* Destination & Verified Rule Card */}
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">1. Destination &amp; Program Context</h3>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Destination Country
              </label>
              <select
                value={selectedCountryId}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {uniqueCountryRules.map((r) => (
                  <option key={r.country_id} value={r.country_id}>
                    {r.country_name} ({r.currency})
                  </option>
                ))}
              </select>
            </div>

            {countryPrograms.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Program (Optional tuition context)
                </label>
                <select
                  value={selectedProgramId}
                  onChange={(e) => setSelectedProgramId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="">None — check visa proof-of-funds rule only</option>
                  {countryPrograms.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.degree_level})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={usesBlockedAccount}
                onChange={(e) => setUsesBlockedAccount(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <span className="font-semibold text-slate-900 block">
                  Approved Blocked Account Confirmation
                </span>
                Check if you will deposit required funds in an approved blocked account (required for destinations like Germany).
              </span>
            </label>
          </div>

          {/* Admin-Maintained Visa Financial Rules Snapshot */}
          <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-slate-900">
                Admin-Maintained Visa Financial Rule
              </h3>
              {activeRule && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                  Last verified: {formatDate(activeRule.last_verified_at)}
                </span>
              )}
            </div>

            {!activeRule ? (
              <p className="text-xs text-slate-500">No rule configured for this country yet.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Minimum Funds</span>
                  <span className="font-bold text-slate-900 text-sm">
                    {formatMoney(activeRule.min_funds_amount, activeRule.currency)}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Holding Period</span>
                  <span className="font-bold text-slate-900 text-sm">
                    {activeRule.holding_period_months} month(s)
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Loans Accepted</span>
                  <span className={`font-semibold ${activeRule.loan_accepted ? 'text-emerald-700' : 'text-red-600'}`}>
                    {activeRule.loan_accepted ? 'Yes' : 'No'}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Blocked Account</span>
                  <span className={`font-semibold ${activeRule.blocked_account_required ? 'text-amber-700' : 'text-slate-700'}`}>
                    {activeRule.blocked_account_required ? 'Required' : 'Not Required'}
                  </span>
                </div>
                <div className="col-span-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-slate-500 block">Accepted Sponsors</span>
                  <span className="font-medium text-slate-800">
                    {activeRule.accepted_sponsors || 'Not specified'}
                  </span>
                </div>
                <div className="col-span-2 flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
                  <span>FX Depreciation Buffer: <b>{activeRule.depreciation_buffer_percent}%</b></span>
                  {activeRule.official_source_url && (
                    <a
                      href={activeRule.official_source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 font-semibold hover:underline"
                    >
                      Official Source ↗
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Funding Sources List */}
        <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">2. Your Funding Sources</h3>
              {currenciesInfo.note && (
                <p className="text-xs text-slate-500 mt-0.5">{currenciesInfo.note}</p>
              )}
            </div>
            <button
              type="button"
              onClick={addSource}
              className="px-3 py-1.5 rounded-lg bg-white border border-indigo-300 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold cursor-pointer"
            >
              + Add Funding Source
            </button>
          </div>

          <div className="space-y-3">
            {sources.map((src, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-white border border-slate-200 grid sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
              >
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Source Type</label>
                  <select
                    value={src.source_type}
                    onChange={(e) => updateSource(idx, 'source_type', e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
                  >
                    <option value="savings">Savings</option>
                    <option value="loan">Education Loan</option>
                    <option value="sponsor">Sponsor</option>
                    <option value="scholarship">Scholarship</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Amount</label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={src.amount}
                    onChange={(e) => updateSource(idx, 'amount', e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Currency</label>
                  <select
                    value={src.currency}
                    onChange={(e) => updateSource(idx, 'currency', e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
                  >
                    {currenciesInfo.currencies.map((code) => (
                      <option key={code} value={code}>{code}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Holding Period (Months)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={src.holding_period_months}
                    onChange={(e) => updateSource(idx, 'holding_period_months', e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
                  />
                </div>

                <div>
                  {src.source_type === 'sponsor' ? (
                    <>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Sponsor Name / Relation *
                      </label>
                      <input
                        type="text"
                        required
                        value={src.sponsor_name}
                        onChange={(e) => updateSource(idx, 'sponsor_name', e.target.value)}
                        placeholder="e.g. Parents, Employer"
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
                      />
                    </>
                  ) : (
                    <>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Label (Optional)
                      </label>
                      <input
                        type="text"
                        value={src.label}
                        onChange={(e) => updateSource(idx, 'label', e.target.value)}
                        placeholder="e.g. Bank Savings"
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
                      />
                    </>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={sources.length <= 1}
                    onClick={() => removeSource(idx)}
                    className="px-3 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40 text-xs font-medium cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Stress Test Controls */}
        <div className="p-5 rounded-xl bg-amber-50/50 border border-amber-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                3. Financial Risk Stress Test
              </h3>
              <p className="text-xs text-slate-600">
                Simulate how a sudden home-currency depreciation or living-cost increase impacts your compliance score and shortfall.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STRESS_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setStress({
                      currency_fall_percent: preset.fx,
                      living_cost_rise_percent: preset.cost,
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-[11px] font-semibold text-amber-900 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                <span>Currency Fall (%)</span>
                <span className="font-bold text-amber-800">-{stress.currency_fall_percent}%</span>
              </label>
              <input
                type="range"
                min="0"
                max="50"
                step="1"
                value={stress.currency_fall_percent}
                onChange={(e) =>
                  setStress({ ...stress, currency_fall_percent: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                <span>Living-Cost / Threshold Rise (%)</span>
                <span className="font-bold text-amber-800">+{stress.living_cost_rise_percent}%</span>
              </label>
              <input
                type="range"
                min="0"
                max="50"
                step="1"
                value={stress.living_cost_rise_percent}
                onChange={(e) =>
                  setStress({ ...stress, living_cost_rise_percent: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={simulating || !selectedCountryId}
          className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
        >
          {simulating ? 'Running Live FX Simulation...' : 'Run Compliance & Stress Simulation'}
        </button>
      </form>

      {/* Simulation Output */}
      {result && (
        <div className="space-y-6 border-t border-slate-200 pt-6">
          {/* Scorecards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 bg-white">
              <p className="text-xs text-slate-500">Financial Compliance Score</p>
              <p
                className={`text-2xl font-extrabold mt-1 ${
                  result.baseline.compliance_score === 100
                    ? 'text-emerald-700'
                    : result.baseline.compliance_score >= 60
                    ? 'text-amber-600'
                    : 'text-red-600'
                }`}
              >
                {result.baseline.compliance_score}%
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {result.baseline.rules_satisfied} / {result.baseline.rules_total} rules satisfied
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-white">
              <p className="text-xs text-slate-500">Eligible Funds (After Buffer)</p>
              <p className="text-xl font-bold text-slate-900 mt-1">
                {formatMoney(result.baseline.eligible_amount, result.baseline.currency)}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Required: {formatMoney(result.baseline.required_amount, result.baseline.currency)}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-white">
              <p className="text-xs text-slate-500">
                {result.baseline.shortfall_amount > 0 ? 'Exact Shortfall' : 'Funding Surplus'}
              </p>
              <p
                className={`text-xl font-bold mt-1 ${
                  result.baseline.shortfall_amount > 0 ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {result.baseline.shortfall_amount > 0
                  ? formatMoney(result.baseline.shortfall_amount, result.baseline.currency)
                  : `+${formatMoney(result.baseline.surplus_amount, result.baseline.currency)}`}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Buffer: {result.baseline.depreciation_buffer_percent}% on non-{result.baseline.currency} funds
              </p>
            </div>

            {result.stress ? (
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70">
                <p className="text-xs text-amber-900 font-medium">
                  Stress Test Score (-{result.stress.currency_fall_percent}% FX / +{result.stress.living_cost_rise_percent}% Cost)
                </p>
                <p
                  className={`text-2xl font-extrabold mt-1 ${
                    result.stress.compliance_score === 100
                      ? 'text-emerald-700'
                      : result.stress.compliance_score >= 60
                      ? 'text-amber-700'
                      : 'text-red-600'
                  }`}
                >
                  {result.stress.compliance_score}%
                </p>
                <p className="text-xs text-amber-900 mt-0.5">
                  {result.stress.shortfall_amount > 0
                    ? `Stressed shortfall: ${formatMoney(result.stress.shortfall_amount, result.stress.currency)}`
                    : `Stressed surplus: +${formatMoney(result.stress.surplus_amount, result.stress.currency)}`}
                </p>
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <p className="text-xs text-slate-500">Stress Test</p>
                <p className="text-sm font-medium text-slate-700 mt-2">
                  Set currency fall or living-cost rise above 0% to view stress impact.
                </p>
              </div>
            )}
          </div>

          {result.program && (
            <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900">
              <b>Program Context:</b> {result.program.name} @ {result.program.university_name} (Annual Tuition:{' '}
              {formatMoney(result.program.tuition_fee, result.program.currency)}). {result.program.note}
            </div>
          )}

          {/* Failed Rules Highlight */}
          {result.baseline.failed_rules.length > 0 && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 space-y-2">
              <h4 className="text-sm font-semibold text-red-900">
                Failed Rules ({result.baseline.failed_rules.length}) — Potential Visa Refusal Risks
              </h4>
              <ul className="list-disc pl-5 space-y-1 text-xs text-red-800">
                {result.baseline.failed_rules.map((r) => (
                  <li key={r.code}>
                    <b>{r.label}:</b> {r.detail}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Detailed Rule-by-Rule Evaluation */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">
              Visa Rule-by-Rule Evaluation ({result.country_name})
            </h4>
            <div className="grid md:grid-cols-2 gap-3">
              {result.baseline.rules.map((r) => (
                <div
                  key={r.code}
                  className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                    r.passed
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-red-50/70 border-red-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900">{r.label}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        r.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {r.passed ? 'Satisfied' : 'Failed'}
                    </span>
                  </div>
                  <p className="text-slate-700">{r.detail}</p>
                  <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                    <span>Verified: {formatDate(r.last_verified_at)}</span>
                    {r.official_source_url && (
                      <a
                        href={r.official_source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-600 font-medium hover:underline"
                      >
                        Official Source ↗
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Stress Test Failed Rules Comparison */}
          {result.stress && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-amber-950">
                  Stress Test Breakdown (-{result.stress.currency_fall_percent}% FX, +{result.stress.living_cost_rise_percent}% Cost)
                </h4>
                <span className="text-xs font-semibold text-amber-900">
                  Stressed Target: {formatMoney(result.stress.required_amount, result.stress.currency)} •
                  Recognized Funds: {formatMoney(result.stress.eligible_amount, result.stress.currency)}
                </span>
              </div>
              {result.stress.failed_rules.length === 0 ? (
                <p className="text-xs text-emerald-800 font-medium">
                  All {result.stress.rules_total} rules still pass even under this stress scenario!
                </p>
              ) : (
                <ul className="list-disc pl-5 space-y-1 text-xs text-amber-900">
                  {result.stress.failed_rules.map((r) => (
                    <li key={r.code}>
                      <b>{r.label}:</b> {r.detail}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Converted Sources Breakdown Table */}
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900">
              Funding Sources Conversion Breakdown
            </h4>
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="p-3">Source</th>
                    <th className="p-3">Original</th>
                    <th className="p-3">Live FX Rate</th>
                    <th className="p-3">Converted</th>
                    <th className="p-3">After Buffer</th>
                    {result.stress && <th className="p-3">Under Stress</th>}
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.baseline.sources.map((src, i) => {
                    const stressedSrc = result.stress?.sources?.[i]
                    return (
                      <tr key={i}>
                        <td className="p-3">
                          <div className="font-semibold text-slate-900">{src.label}</div>
                          <div className="text-slate-500 capitalize">
                            {src.source_type} • {src.holding_period_months} mo held
                          </div>
                        </td>
                        <td className="p-3">{formatMoney(src.amount, src.currency)}</td>
                        <td className="p-3">
                          {src.rate} <span className="text-slate-400">({src.rate_date})</span>
                        </td>
                        <td className="p-3">{formatMoney(src.converted_amount, result.baseline.currency)}</td>
                        <td className="p-3 font-medium">
                          {formatMoney(src.buffered_amount, result.baseline.currency)}
                        </td>
                        {result.stress && (
                          <td className="p-3 font-medium text-amber-800">
                            {stressedSrc
                              ? formatMoney(stressedSrc.recognized_amount, result.stress.currency)
                              : '—'}
                          </td>
                        )}
                        <td className="p-3">
                          {src.counts_toward_minimum ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                              Counted
                            </span>
                          ) : (
                            <div className="space-y-0.5">
                              <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold inline-block">
                                Excluded
                              </span>
                              {src.exclusion_reason && (
                                <p className="text-[11px] text-red-600">{src.exclusion_reason}</p>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Disclaimer */}
          <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600">
            <b>Guidance Notice:</b> {result.disclaimer}
          </div>
        </div>
      )}
    </div>
  )
}
