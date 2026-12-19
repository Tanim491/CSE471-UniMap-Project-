import { useEffect, useState } from 'react'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'

// Research Supervisor Finder (leftover feature 4)
// Uses: GET /api/supervisors/search, GET /api/supervisors/email-draft,
//       GET/POST/PATCH/DELETE /api/supervisors/contacts, GET /api/supervisors/universities

const STATUSES = ['to_contact', 'emailed', 'replied', 'meeting', 'no_reply']
const card = 'bg-white border border-slate-200 rounded-2xl p-4'

function errorText(err, fallback) {
  const detail = err?.response?.data?.detail
  return typeof detail === 'string' ? detail : fallback
}

export default function SupervisorsPage() {
  const [universities, setUniversities] = useState([])
  const [form, setForm] = useState({ university_id: '', topic: '' })
  const [result, setResult] = useState(null)
  const [contacts, setContacts] = useState([])
  const [draft, setDraft] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loadContacts = () => api.get('/api/supervisors/contacts').then((res) => setContacts(res.data)).catch(() => {})

  useEffect(() => {
    api.get('/api/supervisors/universities').then((res) => setUniversities(res.data)).catch(() => {})
    loadContacts()
  }, [])

  const search = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setDraft(null)
    try {
      const res = await api.get('/api/supervisors/search', { params: form })
      setResult(res.data)
    } catch (err) {
      setError(errorText(err, 'Search failed.'))
    } finally {
      setLoading(false)
    }
  }

  const add = async (s) => {
    try {
      await api.post('/api/supervisors/contacts', { openalex_id: s.openalex_id, name: s.name, university: result.university, topic: result.topic })
      loadContacts()
    } catch (err) {
      setError(errorText(err, 'Could not add.'))
    }
  }

  const makeDraft = async (s) => {
    const res = await api.get('/api/supervisors/email-draft', {
      params: { name: s.name, university_id: form.university_id, topic: result.topic, paper_title: s.top_papers[0]?.title },
    })
    setDraft({ name: s.name, text: res.data.draft })
  }

  const setStatus = async (c, status) => {
    await api.patch(`/api/supervisors/contacts/${c.id}`, { status })
    loadContacts()
  }

  const remove = async (id) => {
    await api.delete(`/api/supervisors/contacts/${id}`)
    loadContacts()
  }

  return (
    <StudentPageShell title="Research Supervisor Finder" subtitle="Who at a university is actively publishing on your topic: papers, h-index, profile links, and an email draft.">
      <form onSubmit={search} className="flex flex-wrap gap-2 text-sm">
        <select required value={form.university_id} onChange={(e) => setForm({ ...form, university_id: e.target.value })} className="border border-slate-300 rounded-lg px-2 py-2">
          <option value="">University…</option>
          {universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <input required minLength={3} value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="Topic, e.g. computer vision" className="flex-1 min-w-56 border border-slate-300 rounded-lg px-2 py-2" />
        <button className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer">Find researchers</button>
        {loading && <span className="text-slate-500 self-center">Searching OpenAlex…</span>}
      </form>
      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-3">
          {result && (
            <p className="text-sm text-slate-600">
              {result.papers_found.toLocaleString()} papers on “{result.topic}” at {result.university} in the last 3 years · {result.source}
            </p>
          )}
          {result && result.supervisors.length === 0 && <p className="text-sm text-slate-500">No researchers found. Try a broader topic.</p>}
          {result && result.supervisors.map((s) => (
            <div key={s.openalex_id} className={card}>
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <a href={s.profile} target="_blank" rel="noreferrer" className="font-semibold text-indigo-700 hover:underline">{s.name}</a>
                  {s.senior && <span className="ml-2 text-xs rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5">Senior researcher</span>}
                  <p className="text-xs text-slate-500">
                    {s.papers_on_topic} recent papers on this topic · h-index {s.h_index} · {s.works_count} works · {s.cited_by_count?.toLocaleString()} citations
                  </p>
                  <p className="text-xs text-slate-600">Works on: {s.research_topics.join(' · ')}</p>
                </div>
                <div className="flex gap-3 text-xs">
                  {s.orcid && <a href={s.orcid} target="_blank" rel="noreferrer" className="text-indigo-700 hover:underline">ORCID</a>}
                  <button onClick={() => makeDraft(s)} className="text-indigo-700 hover:underline cursor-pointer">Email draft</button>
                  <button onClick={() => add(s)} className="font-semibold text-emerald-700 hover:underline cursor-pointer">Add to my list</button>
                </div>
              </div>
              <ul className="mt-2 text-xs space-y-1">
                {s.top_papers.map((p) => (
                  <li key={p.link}><a href={p.link} target="_blank" rel="noreferrer" className="text-slate-700 hover:underline">📄 {p.title}</a> <span className="text-slate-400">({p.year}, cited {p.cited_by})</span></li>
                ))}
              </ul>
              {draft && draft.name === s.name && (
                <textarea readOnly value={draft.text} rows={11} className="mt-3 w-full border border-slate-300 rounded-lg p-2 text-xs font-mono" />
              )}
            </div>
          ))}
        </div>

        <section className={card}>
          <h2 className="font-semibold text-slate-900">My supervisor list</h2>
          {contacts.length === 0 && <p className="text-sm text-slate-500">Add researchers you want to contact.</p>}
          <ul className="mt-2 space-y-2 text-sm">
            {contacts.map((c) => (
              <li key={c.id} className="border-t border-slate-100 pt-2">
                <a href={c.profile} target="_blank" rel="noreferrer" className="text-indigo-700 hover:underline">{c.name}</a>
                <p className="text-xs text-slate-500">{c.university} · {c.topic}</p>
                <div className="flex gap-2 mt-1">
                  <select value={c.status} onChange={(e) => setStatus(c, e.target.value)} className="border border-slate-300 rounded-lg px-1 py-0.5 text-xs">
                    {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                  </select>
                  <button onClick={() => remove(c.id)} className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer">Remove</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </StudentPageShell>
  )
}
