import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api/client'

const CARD_PALETTES = [
  'from-sky-900 via-blue-800 to-indigo-900',
  'from-slate-800 via-emerald-900 to-teal-900',
  'from-indigo-900 via-slate-800 to-cyan-900',
  'from-zinc-800 via-blue-900 to-slate-900',
]

function formatShortLabel(status, notes) {
  const cap = status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Interested'
  if (notes && notes.trim()) {
    return `${cap}: ${notes.trim()}`
  }
  return cap
}

export default function ShortlistPage() {
  const navigate = useNavigate()
  const [shortlists, setShortlists] = useState([])
  const [alerts, setAlerts] = useState([])
  const [editingProgramId, setEditingProgramId] = useState(null)
  const [editForm, setEditForm] = useState({ status: 'interested', notes: '' })
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [notice, setNotice] = useState('')

  const syncDeadlines = async () => {
    setSyncing(true)
    try {
      const res = await api.post('/api/student/roadmap/sync-live-deadlines')
      await loadData()
      setNotice(
        `Live deadline sync checked ${res.data.checked} shortlisted program(s) and updated ${res.data.updated} deadline(s) + roadmap dates.`
      )
    } finally {
      setSyncing(false)
    }
  }

  const loadData = async () => {
    setLoading(true)
    try {
      const [sRes, aRes] = await Promise.all([
        api.get('/api/student/shortlists'),
        api.get('/api/student/alerts'),
      ])
      setShortlists(sRes.data)
      setAlerts(aRes.data)
    } finally {
      setLoading(false)
    }
  }

  const markAlertRead = async (alertId) => {
    await api.patch(`/api/student/alerts/${alertId}/read`)
    await loadData()
  }

  useEffect(() => {
    loadData()
  }, [])

  const startEditing = (item) => {
    setEditingProgramId(item.program_id)
    setEditForm({
      status: item.status || 'interested',
      notes: item.notes || '',
    })
  }

  const saveEdit = async (programId) => {
    await api.patch(`/api/student/shortlists/${programId}`, {
      status: editForm.status,
      notes: editForm.notes,
    })
    setEditingProgramId(null)
    setNotice('Shortlist status & private note updated.')
    await loadData()
  }

  const removeShortlist = async (programId) => {
    await api.delete(`/api/student/shortlists/${programId}`)
    if (editingProgramId === programId) {
      setEditingProgramId(null)
    }
    setNotice('Program removed from shortlist.')
    await loadData()
  }

  const handleGenerateRoadmap = (programId = null) => {
    if (programId) {
      navigate(`/student/roadmap?programId=${programId}`)
    } else {
      navigate('/student/roadmap')
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-neutral-950 text-white py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Title + Live Deadline Sync */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              My Shortlist:
            </h1>
            <p className="text-sm text-neutral-400 mt-1">
              Review your saved universities, update your status and private notes, and generate your personalized roadmap.
            </p>
          </div>
          {shortlists.length > 0 && (
            <button
              onClick={syncDeadlines}
              disabled={syncing}
              className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-neutral-100 cursor-pointer shrink-0 disabled:opacity-50"
            >
              {syncing ? 'Syncing Live Deadlines...' : 'Sync Live Deadlines'}
            </button>
          )}
        </div>

        {notice && (
          <div className="px-4 py-2.5 rounded-lg bg-emerald-950/70 border border-emerald-700 text-emerald-200 text-xs flex justify-between items-center">
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="font-bold cursor-pointer">
              ×
            </button>
          </div>
        )}

        {loading ? (
          <div className="text-sm text-neutral-400 py-12 text-center">
            Loading your shortlist...
          </div>
        ) : shortlists.length === 0 ? (
          <div className="p-10 rounded-2xl border border-dashed border-neutral-700 text-center space-y-3">
            <p className="text-neutral-300 text-sm">
              No universities shortlisted yet. Explore programs from Home to save your first program.
            </p>
          </div>
        ) : (
          <>
            {/* Figma TV-2: 3-column Shortlist Cards */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {shortlists.map((item, idx) => {
                const palette = CARD_PALETTES[idx % CARD_PALETTES.length]
                const isEditing = editingProgramId === item.program_id
                const doneCount = (item.tasks || []).filter((t) => t.is_completed).length
                const totalCount = (item.tasks || []).length

                return (
                  <div key={item.id} className="flex flex-col space-y-3">
                    {/* University Visual Frame (with live Wikipedia campus photo + Frankfurter BDT fees) */}
                    <div
                      className="rounded-xl overflow-hidden border-2 border-neutral-200/90 bg-white text-slate-900 shadow-lg"
                    >
                      <div
                        className={`h-36 bg-gradient-to-br ${palette} p-4 flex flex-col justify-between text-white relative overflow-hidden`}
                      >
                        {item.university_image_url && (
                          <>
                            <img
                              src={item.university_image_url}
                              alt={item.university_name}
                              className="absolute inset-0 w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/30" />
                          </>
                        )}
                        <div className="relative z-10 flex items-center justify-between text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-white/20 backdrop-blur-sm font-medium">
                            {item.country_name || 'University'}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-black/45 font-medium">
                            {item.degree_level}
                          </span>
                        </div>

                        <div className="relative z-10">
                          <p className="text-base font-bold leading-snug line-clamp-2">
                            {item.university_name}
                          </p>
                          <p className="text-xs text-sky-200 mt-0.5 line-clamp-1">
                            {item.program_name}
                          </p>
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 bg-slate-50 space-y-1 text-[11px] text-slate-600 border-t border-slate-200">
                        <div className="flex items-center justify-between">
                          <span>Deadline: {item.deadline || 'TBA'}</span>
                          <span className="font-semibold text-indigo-700">
                            {doneCount}/{totalCount} tasks
                          </span>
                        </div>
                        {item.tuition_fee !== null && item.tuition_fee !== undefined && (
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>
                              Tuition: {item.tuition_fee} {item.currency}
                              {item.tuition_fee_bdt ? ` (≈ ${Math.round(item.tuition_fee_bdt).toLocaleString()} BDT)` : ''}
                            </span>
                            {item.university_website && (
                              <a
                                href={item.university_website}
                                target="_blank"
                                rel="noreferrer"
                                className="text-indigo-600 hover:underline font-medium"
                              >
                                Website
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Figma TV-2: Status + Private Note Pill */}
                    {isEditing ? (
                      <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-700 space-y-2.5">
                        <select
                          value={editForm.status}
                          onChange={(e) =>
                            setEditForm({ ...editForm, status: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-800 border border-neutral-600 text-xs text-white"
                        >
                          <option value="interested">Interested</option>
                          <option value="preparing">Preparing</option>
                          <option value="applied">Applied</option>
                        </select>

                        <input
                          type="text"
                          value={editForm.notes}
                          onChange={(e) =>
                            setEditForm({ ...editForm, notes: e.target.value })
                          }
                          placeholder="Private note (e.g. Ask deadline)"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-800 border border-neutral-600 text-xs text-white"
                        />

                        <div className="flex items-center justify-between gap-2">
                          <button
                            onClick={() => saveEdit(item.program_id)}
                            className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditingProgramId(null)}
                            className="px-2.5 py-1 rounded bg-neutral-800 text-neutral-300 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <button
                          onClick={() => startEditing(item)}
                          title="Click to edit status or private note"
                          className="w-full px-3 py-2 rounded-lg bg-neutral-100 hover:bg-white text-neutral-900 text-xs font-semibold text-center truncate cursor-pointer transition shadow-sm"
                        >
                          {formatShortLabel(item.status, item.notes)}
                        </button>
                        <div className="flex items-center justify-between px-1 text-[11px] text-neutral-400">
                          <button
                            onClick={() => startEditing(item)}
                            className="hover:text-white cursor-pointer"
                          >
                            Edit status / note
                          </button>
                          <button
                            onClick={() => removeShortlist(item.program_id)}
                            className="text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Figma TV-2: Centered Generate Roadmap Button */}
            <div className="pt-4 flex justify-center">
              <button
                onClick={() => handleGenerateRoadmap()}
                className="px-10 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-lg shadow-blue-950/60 cursor-pointer transition"
              >
                Generate Roadmap
              </button>
            </div>
          </>
        )}

        {/* Shortlist Alerts Section */}
        <section className="rounded-2xl border border-neutral-800 bg-neutral-900/80 p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">
            Your Alerts ({alerts.filter((a) => !a.is_read).length} unread)
          </h2>

          {alerts.length === 0 ? (
            <p className="text-xs text-neutral-400">
              No alerts yet. When an admin updates a shortlisted program deadline, requirement, or publishes a policy shift, it will appear here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {alerts.map((a) => (
                <div
                  key={a.id}
                  className={`p-4 rounded-xl border flex items-start justify-between gap-4 ${
                    a.is_read
                      ? 'bg-neutral-950/70 border-neutral-800'
                      : 'bg-amber-950/40 border-amber-700/60'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-sm text-white">
                      {a.title}
                    </p>
                    <p className="text-xs text-neutral-300 mt-1">
                      {a.message}
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-1">
                      {new Date(a.created_at).toLocaleString()}
                    </p>
                  </div>

                  {!a.is_read && (
                    <button
                      onClick={() => markAlertRead(a.id)}
                      className="text-xs px-3 py-1 rounded-lg bg-neutral-100 hover:bg-white text-neutral-900 font-medium cursor-pointer shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
