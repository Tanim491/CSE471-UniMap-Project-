import { useEffect, useState } from 'react'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'

// Visa Pathway Guide (leftover feature 1)
// Uses: GET /api/visa-guide, GET /api/visa-guide/{iso}, GET /api/visa-guide/{iso}/embassies, GET/POST /api/visa-guide/{iso}/checklist,
//       PATCH/DELETE /api/visa-guide/checklist/{id}

function errorText(err, fallback) {
  const detail = err?.response?.data?.detail
  return typeof detail === 'string' ? detail : fallback
}

const card = 'bg-white border border-slate-200 rounded-2xl p-4'

export default function VisaGuidePage() {
  const [overview, setOverview] = useState(null)
  const [iso, setIso] = useState('')
  const [guide, setGuide] = useState(null)
  const [checklist, setChecklist] = useState(null)
  const [embassies, setEmbassies] = useState(null) // null = still loading
  const [newItem, setNewItem] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/api/visa-guide')
      .then((res) => setOverview(res.data))
      .catch((err) => setError(errorText(err, 'Could not load destinations.')))
  }, [])

  const open = async (code) => {
    setIso(code)
    setGuide(null)
    setEmbassies(null)
    setError('')
    setLoading(true)
    // The embassy search can take a while the first time, so it loads on its own
    api.get(`/api/visa-guide/${code}/embassies`)
      .then((res) => setEmbassies(res.data.embassies))
      .catch(() => setEmbassies([]))
    try {
      const [g, c] = await Promise.all([
        api.get(`/api/visa-guide/${code}`),
        api.get(`/api/visa-guide/${code}/checklist`),
      ])
      setGuide(g.data)
      setChecklist(c.data)
    } catch (err) {
      setError(errorText(err, 'Could not load the guide.'))
    } finally {
      setLoading(false)
    }
  }

  const reloadChecklist = async () => {
    const res = await api.get(`/api/visa-guide/${iso}/checklist`)
    setChecklist(res.data)
  }

  const tick = async (item) => {
    await api.patch(`/api/visa-guide/checklist/${item.id}`, { is_done: !item.is_done })
    reloadChecklist()
  }

  const addItem = async (e) => {
    e.preventDefault()
    await api.post(`/api/visa-guide/${iso}/checklist`, { item: newItem })
    setNewItem('')
    reloadChecklist()
  }

  const removeItem = async (id) => {
    await api.delete(`/api/visa-guide/checklist/${id}`)
    reloadChecklist()
  }

  return (
    <StudentPageShell title="Visa Pathway Guide" subtitle="Everything about your student visa on one page: requirement, steps, documents, embassy, money and work rules.">
      {error && <p className="text-sm text-rose-600">{error}</p>}

      {overview && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {overview.destinations.map((d) => (
            <button
              key={d.iso_code}
              onClick={() => open(d.iso_code)}
              className={`${card} text-left cursor-pointer hover:border-indigo-300 ${iso === d.iso_code ? 'ring-2 ring-indigo-200 border-indigo-500' : ''}`}
            >
              <p className="font-semibold text-slate-900">{d.country}</p>
              <p className="text-xs text-slate-500">{d.student_visa || 'Student visa'} · {d.processing_time || 'time not set'}</p>
              <p className={`mt-1 text-xs font-semibold ${d.visa.requirement === 'visa required' ? 'text-amber-700' : 'text-emerald-700'}`}>
                {overview.home_country_code} passport: {d.visa.requirement}
              </p>
            </button>
          ))}
        </div>
      )}

      {loading && <p className="text-sm text-slate-500">Loading live visa data…</p>}

      {guide && (
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-4">
            <section className={card}>
              <h2 className="font-semibold text-slate-900">Do I need a visa for {guide.destination.name}?</h2>
              <p className="mt-1 text-lg font-bold text-indigo-700 capitalize">{guide.do_i_need_a_visa.requirement}</p>
              <p className="text-sm text-slate-600">{guide.do_i_need_a_visa.explanation}</p>
              <p className="text-xs text-slate-400 mt-1">Source: {guide.do_i_need_a_visa.source}</p>
            </section>

            {guide.student_visa && (
              <section className={card}>
                <h2 className="font-semibold text-slate-900">{guide.student_visa.visa_type}</h2>
                <p className="text-sm text-slate-600">Processing time: <b>{guide.student_visa.processing_time}</b></p>
                <ul className="mt-2 text-sm list-disc pl-5 text-slate-700">
                  {guide.student_visa.required_documents.map((d) => <li key={d}>{d}</li>)}
                </ul>
                <p className="mt-2 text-sm"><b>Work while studying:</b> {guide.student_visa.part_time_work || guide.work_while_studying.rule}</p>
                <p className="text-sm"><b>After graduation:</b> {guide.student_visa.after_graduation || '—'}</p>
                {guide.student_visa.official_source && (
                  <a href={guide.student_visa.official_source} target="_blank" rel="noreferrer" className="text-xs text-indigo-700 hover:underline">
                    Official source →
                  </a>
                )}
              </section>
            )}

            {guide.proof_of_funds && (
              <section className={card}>
                <h2 className="font-semibold text-slate-900">Money you must show</h2>
                <p className="text-sm">
                  At least <b>{guide.proof_of_funds.minimum.toLocaleString()} {guide.proof_of_funds.currency}</b>
                  {guide.proof_of_funds.holding_period_months ? `, held for ${guide.proof_of_funds.holding_period_months} month(s)` : ''}
                  {guide.proof_of_funds.blocked_account_required ? ' in a blocked account' : ''}.
                  {guide.proof_of_funds.loan_accepted ? ' Education loans are accepted.' : ''}
                </p>
              </section>
            )}

            <section className={card}>
              <h2 className="font-semibold text-slate-900">Embassy / consulate in your country</h2>
              {embassies === null && <p className="text-sm text-slate-500">Searching OpenStreetMap…</p>}
              {embassies && embassies.length === 0 && <p className="text-sm text-slate-500">No embassy found on OpenStreetMap; check the official source.</p>}
              {embassies && embassies.map((e) => (
                <div key={e.title + e.map} className="mt-2 text-sm border-t border-slate-100 pt-2">
                  <p className="font-medium">{e.title} {e.name && <span className="text-xs text-slate-500">· {e.name}</span>}</p>
                  {e.address && <p className="text-slate-600">{e.address}</p>}
                  <p className="text-xs text-slate-600">
                    {e.phone && <>☎ {e.phone} · </>}
                    {e.opening_hours && <>🕘 {e.opening_hours} · </>}
                    {e.website && <a href={e.website} target="_blank" rel="noreferrer" className="text-indigo-700 hover:underline">website</a>}
                    {e.map && <> · <a href={e.map} target="_blank" rel="noreferrer" className="text-indigo-700 hover:underline">map</a></>}
                  </p>
                </div>
              ))}
            </section>

            {guide.visa_policy && (
              <section className={card}>
                <h2 className="font-semibold text-slate-900">{guide.visa_policy.title}</h2>
                <p className="text-sm text-slate-600">{guide.visa_policy.summary}</p>
                <a href={guide.visa_policy.link} target="_blank" rel="noreferrer" className="text-xs text-indigo-700 hover:underline">Read more on Wikipedia →</a>
              </section>
            )}
          </div>

          <div className="space-y-4">
            {checklist && (
              <section className={card}>
                <h2 className="font-semibold text-slate-900">My visa checklist · {checklist.percent}%</h2>
                <div className="h-2 bg-slate-100 rounded-full mt-2">
                  <div className="h-2 bg-emerald-500 rounded-full" style={{ width: `${checklist.percent}%` }} />
                </div>
                <ul className="mt-3 space-y-1 text-sm">
                  {checklist.items.map((i) => (
                    <li key={i.id} className="flex items-start gap-2">
                      <input type="checkbox" checked={i.is_done} onChange={() => tick(i)} className="mt-1 cursor-pointer" />
                      <span className={`flex-1 ${i.is_done ? 'line-through text-slate-400' : ''}`}>{i.item}</span>
                      <button onClick={() => removeItem(i.id)} className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer">✕</button>
                    </li>
                  ))}
                </ul>
                <form onSubmit={addItem} className="mt-2 flex gap-2">
                  <input required minLength={2} value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Add my own step" className="flex-1 border border-slate-300 rounded-lg px-2 py-1 text-sm" />
                  <button className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-sm cursor-pointer">Add</button>
                </form>
              </section>
            )}

            <section className={card}>
              <h2 className="font-semibold text-slate-900 text-sm">Holidays in the next 90 days</h2>
              <p className="text-xs text-slate-500">Embassies and offices are closed on these days.</p>
              <p className="mt-2 text-xs font-semibold text-slate-700">Home ({guide.home_country_code})</p>
              <ul className="text-xs text-slate-600">{guide.holidays_next_90_days.home.map((h) => <li key={h.date + h.name}>{h.date} · {h.name}</li>)}</ul>
              <p className="mt-2 text-xs font-semibold text-slate-700">{guide.destination.name}</p>
              <ul className="text-xs text-slate-600">{guide.holidays_next_90_days.destination.map((h) => <li key={h.date + h.name}>{h.date} · {h.name}</li>)}</ul>
            </section>
            <p className="text-xs text-slate-400">{guide.note}</p>
          </div>
        </div>
      )}
    </StudentPageShell>
  )
}
