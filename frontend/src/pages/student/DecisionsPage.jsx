import { useEffect, useState } from 'react'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'
import { apiError, formatMoney } from '../../utils/money'

// Application Decision & Offer Tracker (Module 3, Feature 4) - Kamran
// Uses: GET /api/decisions, PUT/DELETE /api/decisions/programs/{id},
//       GET /api/decisions/offers, POST /api/decisions/programs/{id}/share

const CURRENCIES = ['EUR', 'BDT', 'USD', 'GBP', 'CAD', 'AUD', 'INR']
const STATUS_STYLE = {
  waiting: 'bg-slate-100 text-slate-700',
  admitted: 'bg-emerald-100 text-emerald-800',
  waitlisted: 'bg-amber-100 text-amber-800',
  rejected: 'bg-rose-100 text-rose-700',
}
const EMPTY_FORM = { status: 'waiting', decided_on: '', reply_by: '', scholarship_offer: '', notes: '' }

export default function DecisionsPage() {
  const [data, setData] = useState(null)
  const [offers, setOffers] = useState(null)
  const [currency, setCurrency] = useState('EUR')
  const [editing, setEditing] = useState(null) // program_id being edited
  const [form, setForm] = useState(EMPTY_FORM)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const load = () => {
    api.get('/api/decisions').then((res) => setData(res.data)).catch((err) => setError(apiError(err, 'Could not load decisions.')))
    api.get('/api/decisions/offers', { params: { currency } }).then((res) => setOffers(res.data)).catch(() => {})
  }
  useEffect(load, [currency])

  const startEdit = (row) => {
    const d = row.decision
    setEditing(row.program_id)
    setMessage('')
    setError('')
    setForm(d ? {
      status: d.status,
      decided_on: d.decided_on || '',
      reply_by: d.reply_by || '',
      scholarship_offer: d.scholarship_offer ? String(d.scholarship_offer) : '',
      notes: d.notes || '',
    } : EMPTY_FORM)
  }

  const save = async (e) => {
    e.preventDefault()
    const admitted = form.status === 'admitted'
    const body = {
      status: form.status,
      decided_on: form.decided_on || null,
      reply_by: admitted && form.reply_by ? form.reply_by : null,
      scholarship_offer: admitted ? Number(form.scholarship_offer || 0) : 0,
      notes: form.notes || null,
    }
    try {
      const res = await api.put(`/api/decisions/programs/${editing}`, body)
      setMessage(res.data.message)
      setEditing(null)
      load()
    } catch (err) {
      setError(apiError(err, 'Could not save the decision.'))
    }
  }

  const remove = async (programId) => {
    try {
      await api.delete(`/api/decisions/programs/${programId}`)
      load()
    } catch (err) {
      setError(apiError(err, 'Could not remove the decision.'))
    }
  }

  const share = async (programId) => {
    try {
      const res = await api.post(`/api/decisions/programs/${programId}/share`)
      setMessage(res.data.message)
      load()
    } catch (err) {
      setError(apiError(err, 'Could not share the result.'))
    }
  }

  return (
    <StudentPageShell title="Decisions & Offers" subtitle="Track every application result and choose the best offer by its real cost.">
      {error && <p className="text-sm text-rose-600">{error}</p>}
      {message && <p className="text-sm text-emerald-700">{message}</p>}

      {data && (
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="px-3 py-1.5 rounded-xl bg-white border border-slate-200">Shortlisted {data.summary.shortlisted}</span>
          <span className="px-3 py-1.5 rounded-xl bg-white border border-slate-200">Applied {data.summary.applied}</span>
          {['waiting', 'admitted', 'waitlisted', 'rejected'].map((s) => (
            <span key={s} className={`px-3 py-1.5 rounded-xl capitalize ${STATUS_STYLE[s]}`}>{s} {data.summary[s]}</span>
          ))}
        </div>
      )}

      {/* Offer comparison */}
      {offers && offers.count > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 overflow-x-auto">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-900">Compare my offers</h2>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1 text-sm">
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="py-2 pr-3">Program</th>
                <th className="py-2 pr-3">Scholarship / year</th>
                <th className="py-2 pr-3">Real net cost, year 1</th>
                <th className="py-2 pr-3">Real net cost, full program</th>
                <th className="py-2 pr-3">Reply by</th>
              </tr>
            </thead>
            <tbody>
              {offers.offers.map((o) => (
                <tr key={o.program_id} className="border-t border-slate-100">
                  <td className="py-2 pr-3">
                    <p className="font-medium text-slate-900">{o.university}</p>
                    <p className="text-xs text-slate-500">{o.program} · {o.city} · {o.years} yrs</p>
                    {o.program_id === offers.best_value_program_id && (
                      <span className="text-xs font-semibold text-emerald-700">★ Best value</span>
                    )}
                  </td>
                  <td className="py-2 pr-3">{formatMoney(o.scholarship_offer_per_year, o.local_currency)}</td>
                  <td className="py-2 pr-3">{formatMoney(o.in_your_currency.real_net_cost_year1, o.your_currency)}</td>
                  <td className="py-2 pr-3 font-semibold">{formatMoney(o.in_your_currency.real_net_cost_full_program, o.your_currency)}</td>
                  <td className={`py-2 pr-3 ${o.program_id === offers.reply_first_program_id ? 'text-rose-600 font-semibold' : ''}`}>
                    {o.reply_by ? `${o.reply_by} (${o.reply_days_left} days)` : '—'}
                    {o.program_id === offers.reply_first_program_id && <p className="text-xs">Answer this one first</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-500">{offers.note}</p>
        </section>
      )}

      {/* All shortlisted programs */}
      <section className="space-y-3">
        {data && data.programs.length === 0 && (
          <p className="text-sm text-slate-500">Your shortlist is empty. Shortlist programs first, then track their results here.</p>
        )}
        {data && data.programs.map((row) => {
          const d = row.decision
          return (
            <div key={row.program_id} className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{row.university}</p>
                  <p className="text-xs text-slate-500">{row.program} · deadline {row.deadline || '—'} · shortlist: {row.shortlist_status}</p>
                  {d && d.notes && <p className="text-xs text-slate-600 mt-1">“{d.notes}”</p>}
                  {d && d.reply_soon && (
                    <p className="text-xs font-semibold text-rose-600 mt-1">Reply within {d.reply_days_left} days!</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${d ? STATUS_STYLE[d.status] : 'bg-slate-50 text-slate-400'}`}>
                    {d ? d.status : 'no result yet'}
                  </span>
                  <button onClick={() => startEdit(row)} className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer">
                    {d ? 'Edit' : 'Record result'}
                  </button>
                  {d && !d.outcome_shared && (
                    <button onClick={() => remove(row.program_id)} className="text-xs text-slate-500 hover:underline cursor-pointer">Remove</button>
                  )}
                  {d && ['admitted', 'rejected'].includes(d.status) && !d.outcome_shared && (
                    <button onClick={() => share(row.program_id)} className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer">
                      Share anonymously
                    </button>
                  )}
                  {d && d.outcome_shared && <span className="text-xs text-emerald-700">Shared ✓</span>}
                </div>
              </div>

              {editing === row.program_id && (
                <form onSubmit={save} className="mt-3 grid sm:grid-cols-2 lg:grid-cols-5 gap-2 text-sm">
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="border border-slate-300 rounded-lg px-2 py-1">
                    {['waiting', 'admitted', 'waitlisted', 'rejected'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                  <label className="text-xs text-slate-500">Result date
                    <input type="date" value={form.decided_on} onChange={(e) => setForm({ ...form, decided_on: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2 py-1" />
                  </label>
                  {form.status === 'admitted' && (
                    <>
                      <label className="text-xs text-slate-500">Reply by
                        <input type="date" value={form.reply_by} onChange={(e) => setForm({ ...form, reply_by: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2 py-1" />
                      </label>
                      <label className="text-xs text-slate-500">Scholarship per year (local currency)
                        <input type="number" min="0" step="any" value={form.scholarship_offer} onChange={(e) => setForm({ ...form, scholarship_offer: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2 py-1" />
                      </label>
                    </>
                  )}
                  <input placeholder="Notes (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="border border-slate-300 rounded-lg px-2 py-1" />
                  <div className="flex gap-2">
                    <button className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">Save</button>
                    <button type="button" onClick={() => setEditing(null)} className="px-3 py-1.5 rounded-lg bg-slate-100 cursor-pointer">Cancel</button>
                  </div>
                </form>
              )}
            </div>
          )
        })}
      </section>
    </StudentPageShell>
  )
}
