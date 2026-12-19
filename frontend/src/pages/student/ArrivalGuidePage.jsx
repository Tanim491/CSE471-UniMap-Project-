import { useEffect, useState } from 'react'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'

// Arrival & Pre-departure Guide (leftover feature 5)
// Uses: GET /api/arrival/universities, GET /api/arrival/universities/{id},
//       GET /api/arrival/universities/{id}/essentials, GET/POST /api/arrival/universities/{id}/checklist,
//       PATCH/DELETE /api/arrival/checklist/{id}

const card = 'bg-white border border-slate-200 rounded-2xl p-4'
const PHASES = [['before_flight', '✈ Before the flight'], ['first_week', '🏠 First week']]

export default function ArrivalGuidePage() {
  const [universities, setUniversities] = useState([])
  const [uniId, setUniId] = useState('')
  const [guide, setGuide] = useState(null)
  const [essentials, setEssentials] = useState(null)
  const [checklist, setChecklist] = useState(null)
  const [newItem, setNewItem] = useState({ phase: 'before_flight', item: '' })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    api.get('/api/arrival/universities').then((res) => setUniversities(res.data)).catch(() => {})
  }, [])

  const loadChecklist = (id) => api.get(`/api/arrival/universities/${id}/checklist`).then((res) => setChecklist(res.data))

  useEffect(() => {
    if (!uniId) return
    setGuide(null)
    setEssentials(null)
    setLoading(true)
    api.get(`/api/arrival/universities/${uniId}`).then((res) => setGuide(res.data)).finally(() => setLoading(false))
    api.get(`/api/arrival/universities/${uniId}/essentials`).then((res) => setEssentials(res.data)).catch(() => setEssentials({ essentials: {} }))
    loadChecklist(uniId)
  }, [uniId])

  const tick = async (item) => {
    await api.patch(`/api/arrival/checklist/${item.id}`, { is_done: !item.is_done })
    loadChecklist(uniId)
  }

  const add = async (e) => {
    e.preventDefault()
    await api.post(`/api/arrival/universities/${uniId}/checklist`, newItem)
    setNewItem({ ...newItem, item: '' })
    loadChecklist(uniId)
  }

  const remove = async (id) => {
    await api.delete(`/api/arrival/checklist/${id}`)
    loadChecklist(uniId)
  }

  return (
    <StudentPageShell title="Arrival & Pre-departure Guide" subtitle="Weather, time, holidays, the nearest bank / SIM shop / registration office, and a checklist for your first days.">
      <div className="flex gap-3 items-center">
        <select value={uniId} onChange={(e) => setUniId(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm">
          <option value="">Where are you going?</option>
          {universities.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.city}</option>)}
        </select>
        {loading && <span className="text-sm text-slate-500">Loading live data…</span>}
      </div>

      {guide && (
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-4">
            {guide.city_intro && (
              <section className={`${card} flex gap-4`}>
                {guide.city_intro.image && <img src={guide.city_intro.image} alt={guide.city} className="w-28 h-28 object-cover rounded-xl" />}
                <div>
                  <h2 className="font-semibold text-slate-900">{guide.city}, {guide.country}</h2>
                  <p className="text-sm text-slate-600 line-clamp-5">{guide.city_intro.summary}</p>
                  <a href={guide.city_intro.link} target="_blank" rel="noreferrer" className="text-xs text-indigo-700 hover:underline">Wikipedia →</a>
                </div>
              </section>
            )}

            {guide.weather && (
              <section className={card}>
                <h2 className="font-semibold text-slate-900">Next 7 days · local time {guide.weather.local_time} ({guide.weather.timezone})</h2>
                <div className="mt-2 grid grid-cols-4 sm:grid-cols-7 gap-2 text-center text-xs">
                  {guide.weather.days.map((d) => (
                    <div key={d.date} className="rounded-xl bg-slate-50 p-2">
                      <p className="text-slate-500">{new Date(d.date).toLocaleDateString('en-GB', { weekday: 'short' })}</p>
                      <p className="font-semibold">{Math.round(d.max_c)}° / {Math.round(d.min_c)}°</p>
                      <p className="text-slate-600">{d.summary}</p>
                      <p className="text-sky-700">☔ {d.rain_chance}%</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className={card}>
              <h2 className="font-semibold text-slate-900">Nearest essentials (within 3 km of campus)</h2>
              {!essentials && <p className="text-sm text-slate-500">Searching OpenStreetMap…</p>}
              {essentials && (
                <div className="mt-2 grid sm:grid-cols-2 gap-3">
                  {Object.values(essentials.essentials).map((group) => (
                    <div key={group.label}>
                      <p className="text-sm font-semibold text-slate-800">{group.label}</p>
                      {group.places.length === 0 && <p className="text-xs text-slate-400">none found nearby</p>}
                      <ul className="text-xs text-slate-600">
                        {group.places.map((p) => (
                          <li key={p.map}>
                            <a href={p.map} target="_blank" rel="noreferrer" className="text-indigo-700 hover:underline">{p.name}</a> · {p.distance_km} km
                            {p.opening_hours && <span className="text-slate-400"> · {p.opening_hours}</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="space-y-4">
            <section className={card}>
              <h2 className="font-semibold text-slate-900 text-sm">Good to know</h2>
              <ul className="text-sm text-slate-700 mt-1 space-y-1">
                <li>🚨 Emergency: <b>{guide.emergency_number}</b></li>
                {guide.power_plugs && <li>🔌 Plugs: {guide.power_plugs}</li>}
                <li>💶 Currency: {guide.currency}</li>
                <li>🗣 Language: {guide.language}</li>
                {guide.air_quality && <li>🌫 Air quality now: {guide.air_quality.level} (AQI {guide.air_quality.european_aqi})</li>}
              </ul>
              {guide.holidays_next_90_days.length > 0 && (
                <>
                  <p className="mt-2 text-xs font-semibold text-slate-700">Public holidays (offices closed)</p>
                  <ul className="text-xs text-slate-600">{guide.holidays_next_90_days.map((h) => <li key={h.date + h.name}>{h.date} · {h.name}</li>)}</ul>
                </>
              )}
            </section>

            {checklist && (
              <section className={card}>
                <h2 className="font-semibold text-slate-900">My checklist · {checklist.percent}%</h2>
                <div className="h-2 bg-slate-100 rounded-full mt-2"><div className="h-2 bg-emerald-500 rounded-full" style={{ width: `${checklist.percent}%` }} /></div>
                {PHASES.map(([phase, label]) => (
                  <div key={phase} className="mt-3">
                    <p className="text-xs font-semibold text-slate-700">{label}</p>
                    <ul className="text-sm space-y-1 mt-1">
                      {checklist.items.filter((i) => i.phase === phase).map((i) => (
                        <li key={i.id} className="flex items-start gap-2">
                          <input type="checkbox" checked={i.is_done} onChange={() => tick(i)} className="mt-1 cursor-pointer" />
                          <span className={`flex-1 ${i.is_done ? 'line-through text-slate-400' : ''}`}>{i.item}</span>
                          <button onClick={() => remove(i.id)} className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer">✕</button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <form onSubmit={add} className="mt-3 flex gap-1">
                  <select value={newItem.phase} onChange={(e) => setNewItem({ ...newItem, phase: e.target.value })} className="border border-slate-300 rounded-lg px-1 text-xs">
                    {PHASES.map(([p, l]) => <option key={p} value={p}>{l}</option>)}
                  </select>
                  <input required minLength={2} value={newItem.item} onChange={(e) => setNewItem({ ...newItem, item: e.target.value })} placeholder="My own task" className="flex-1 border border-slate-300 rounded-lg px-2 py-1 text-sm" />
                  <button className="px-2 rounded-lg bg-indigo-600 text-white text-sm cursor-pointer">Add</button>
                </form>
              </section>
            )}
          </div>
        </div>
      )}
    </StudentPageShell>
  )
}
