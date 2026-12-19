import { useEffect, useState } from 'react'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'

const CURRENCIES = ['BDT', 'EUR', 'USD', 'GBP', 'CAD', 'AUD', 'INR']
const card = 'bg-white border border-slate-200 rounded-2xl p-4'

function money(amount, currency) {
  if (amount === null || amount === undefined) return '—'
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

function Routes({ routes }) {
  const show = (r) => (r ? `${r.minutes} min · ${r.km} km` : 'not available')
  return (
    <div className="grid grid-cols-3 gap-2 text-sm mt-2">
      <div className="rounded-xl bg-slate-50 p-2">
        Walk<br /><b>{show(routes.walk)}</b>
      </div>
      <div className="rounded-xl bg-slate-50 p-2">
        Bike<br /><b>{show(routes.bike)}</b>
      </div>
      <div className="rounded-xl bg-slate-50 p-2">
        Car<br /><b>{show(routes.car)}</b>
      </div>
    </div>
  )
}

export default function HousingPage() {
  const [universities, setUniversities] = useState([])
  const [uniId, setUniId] = useState('')
  const [currency, setCurrency] = useState('BDT')
  const [data, setData] = useState(null)
  const [address, setAddress] = useState('')
  const [commute, setCommute] = useState(null)
  const [saved, setSaved] = useState(null)
  const [rent, setRent] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const loadSaved = () =>
    api
      .get('/api/housing/saved')
      .then((res) => setSaved(res.data))
      .catch(() => {})

  useEffect(() => {
    api
      .get('/api/housing/universities')
      .then((res) => setUniversities(res.data))
      .catch(() => {})
    loadSaved()
  }, [])

  useEffect(() => {
    if (!uniId) return
    setBusy('Searching student housing on OpenStreetMap…')
    setError('')
    api
      .get(`/api/housing/universities/${uniId}`, { params: { currency } })
      .then((res) => setData(res.data))
      .catch((err) => setError(errorText(err, 'Could not load housing.')))
      .finally(() => setBusy(''))
  }, [uniId, currency])

  const findCommute = async (params) => {
    setBusy('Calculating routes…')
    setError('')
    try {
      const res = await api.get('/api/housing/commute', {
        params: { university_id: uniId, ...params },
      })
      setCommute(res.data)
    } catch (err) {
      setError(errorText(err, 'Could not calculate the commute.'))
    } finally {
      setBusy('')
    }
  }

  const save = async (name, latitude, longitude) => {
    setBusy('Saving and calculating commute…')
    setError('')
    try {
      await api.post('/api/housing/saved', {
        university_id: Number(uniId),
        name,
        latitude,
        longitude,
        monthly_rent: rent ? Number(rent) : null,
      })
      setRent('')
      loadSaved()
    } catch (err) {
      setError(errorText(err, 'Could not save this place.'))
    } finally {
      setBusy('')
    }
  }

  const remove = async (id) => {
    await api.delete(`/api/housing/saved/${id}`)
    loadSaved()
  }

  return (
    <StudentPageShell
      title="Student Housing & Commute"
      subtitle="Typical city rents, student residences near campus from OpenStreetMap, and real walk / bike / car times from any address."
    >
      <div className="flex flex-wrap gap-3 items-center">
        <select
          value={uniId}
          onChange={(e) => {
            setUniId(e.target.value)
            setCommute(null)
          }}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
        >
          <option value="">Choose a university…</option>
          {universities.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} · {u.city ? `${u.city}, ` : ''}{u.country}
            </option>
          ))}
        </select>
        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
          className="border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white"
        >
          {CURRENCIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {busy && <span className="text-sm text-slate-500">{busy}</span>}
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      {data && (
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="space-y-4">
            <section className={card}>
              <h2 className="font-semibold text-slate-900">
                Typical Rent in {data.city || data.university.country}
              </h2>
              {data.typical_rent.length === 0 ? (
                <p className="text-xs text-slate-500 mt-1">
                  No city rent estimate recorded yet.
                </p>
              ) : (
                data.typical_rent.map((r) => (
                  <div key={r.style} className="flex justify-between text-sm mt-1.5">
                    <span className="text-slate-600">{r.label}</span>
                    <span className="font-semibold">
                      {money(r.monthly, data.local_currency)}
                      <span className="text-xs font-normal text-slate-500">
                        {' '}({money(r.monthly_in_your_currency, data.your_currency)})
                      </span>
                    </span>
                  </div>
                ))
              )}
              <p className="text-xs text-slate-500 mt-2">
                Per month, converted with live Frankfurter rates.
              </p>
            </section>

            <section className={card}>
              <h2 className="font-semibold text-slate-900">How far is this address?</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  findCommute({ address })
                }}
                className="flex gap-2 mt-2"
              >
                <input
                  required
                  minLength={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Alexanderplatz, Berlin"
                  className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                />
                <button className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-sm font-medium cursor-pointer">
                  Go
                </button>
              </form>

              {commute && (
                <div className="mt-3">
                  <p className="text-xs text-slate-600">
                    {commute.from.name} → {commute.to} ({commute.straight_line_km} km straight line)
                  </p>
                  <Routes routes={commute.routes} />
                  <div className="flex gap-2 mt-2.5">
                    <input
                      type="number"
                      min="0"
                      value={rent}
                      onChange={(e) => setRent(e.target.value)}
                      placeholder={`Rent / month (${data.local_currency})`}
                      className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                    />
                    <button
                      onClick={() =>
                        save(
                          commute.from.name.split(',')[0],
                          commute.from.latitude,
                          commute.from.longitude
                        )
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-medium cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>

          <section className={`${card} lg:col-span-2`}>
            <h2 className="font-semibold text-slate-900">
              Student Housing Near {data.university.name}
            </h2>
            <p className="text-xs text-slate-500">{data.source}</p>
            {data.student_housing.length === 0 ? (
              <p className="text-sm text-slate-500 mt-3">
                No tagged student residences found within 3 km on OpenStreetMap. Use the address finder on the left to check any apartment or street!
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100">
                {data.student_housing.map((h) => (
                  <li
                    key={h.name}
                    className="py-2.5 text-sm flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-medium text-slate-900">{h.name}</p>
                      <p className="text-xs text-slate-500">
                        {h.distance_km} km from campus
                        {h.operator ? ` · ${h.operator}` : ''}
                        {h.address ? ` · ${h.address}` : ''}
                      </p>
                    </div>
                    <div className="flex gap-3 text-xs">
                      {h.website && (
                        <a
                          href={h.website}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-700 hover:underline"
                        >
                          website
                        </a>
                      )}
                      <a
                        href={h.map}
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-700 hover:underline"
                      >
                        map
                      </a>
                      <button
                        onClick={() => findCommute({ lat: h.latitude, lon: h.longitude })}
                        className="text-indigo-700 hover:underline cursor-pointer"
                      >
                        commute
                      </button>
                      <button
                        onClick={() => save(h.name, h.latitude, h.longitude)}
                        className="text-emerald-700 font-semibold hover:underline cursor-pointer"
                      >
                        save
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {saved && saved.items.length > 0 && (
        <section className={`${card} overflow-x-auto`}>
          <h2 className="font-semibold text-slate-900 mb-2">My Saved Places</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="py-1 pr-3">Place</th>
                <th className="pr-3">Rent</th>
                <th className="pr-3">Walk</th>
                <th className="pr-3">Bike</th>
                <th className="pr-3">Car</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {saved.items.map((s) => (
                <tr key={s.id} className="border-t border-slate-100">
                  <td className="py-2 pr-3">
                    <a
                      href={s.map}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-indigo-700 hover:underline"
                    >
                      {s.name}
                    </a>
                    <p className="text-xs text-slate-500">{s.university}</p>
                    {s.id === saved.shortest_commute_id && (
                      <span className="text-xs font-semibold text-emerald-700 mr-2">
                        ★ Shortest commute
                      </span>
                    )}
                    {s.id === saved.cheapest_id && (
                      <span className="text-xs font-semibold text-emerald-700">
                        ★ Cheapest
                      </span>
                    )}
                  </td>
                  <td className="pr-3">{money(s.monthly_rent, s.currency)}</td>
                  <td className="pr-3">{s.walk_minutes ?? '—'} min</td>
                  <td className="pr-3">{s.bike_minutes ?? '—'} min</td>
                  <td className="pr-3">{s.car_minutes ?? '—'} min</td>
                  <td>
                    <button
                      onClick={() => remove(s.id)}
                      className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </StudentPageShell>
  )
}
