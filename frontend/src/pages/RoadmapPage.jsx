import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import api from '../api/client'

function formatDisplayDate(dateStr) {
  if (!dateStr) return 'TBA'
  const dt = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(dt.getTime())) return dateStr
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function daysUntil(dateStr) {
  if (!dateStr) return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(target.getTime())) return null
  return Math.round((target - today) / (1000 * 60 * 60 * 24))
}

export default function RoadmapPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [shortlists, setShortlists] = useState([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [busyAction, setBusyAction] = useState('')
  const [customTitle, setCustomTitle] = useState('')
  const [customDate, setCustomDate] = useState('')

  const loadShortlists = async () => {
    setLoading(true)
    try {
      const res = await api.get('/api/student/shortlists')
      setShortlists(res.data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadShortlists()
  }, [])

  const selectedProgramId = searchParams.get('programId')

  const activeShortlist = useMemo(() => {
    if (!shortlists.length) return null
    if (selectedProgramId) {
      const match = shortlists.find((s) => String(s.program_id) === selectedProgramId)
      if (match) return match
    }
    return shortlists[0]
  }, [shortlists, selectedProgramId])

  const tasks = activeShortlist?.tasks || []
  const doneCount = tasks.filter((t) => t.is_completed).length
  const totalCount = tasks.length

  const nextDeadlineInfo = useMemo(() => {
    if (!activeShortlist) return null
    const upcomingTask = tasks.find((t) => !t.is_completed && t.due_date)
    if (upcomingTask) {
      const days = daysUntil(upcomingTask.due_date)
      return {
        label: upcomingTask.title,
        days,
      }
    }
    if (activeShortlist.deadline) {
      return {
        label: 'Application deadline',
        days: daysUntil(activeShortlist.deadline),
      }
    }
    return null
  }, [activeShortlist, tasks])

  const toggleTask = async (task) => {
    await api.patch(`/api/student/roadmap/tasks/${task.id}`, {
      is_completed: !task.is_completed,
    })
    await loadShortlists()
  }

  const addCustomTask = async (e) => {
    e.preventDefault()
    if (!activeShortlist || !customTitle.trim()) return
    setBusyAction('add')
    try {
      await api.post('/api/student/roadmap/tasks', {
        shortlist_id: activeShortlist.id,
        title: customTitle.trim(),
        due_date: customDate || null,
      })
      setCustomTitle('')
      setCustomDate('')
      await loadShortlists()
    } finally {
      setBusyAction('')
    }
  }

  const deleteCustomTask = async (taskId) => {
    await api.delete(`/api/student/roadmap/tasks/${taskId}`)
    await loadShortlists()
  }

  const downloadIcs = async () => {
    setBusyAction('ics')
    try {
      const response = await api.get('/api/student/roadmap/export.ics', {
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(
        new Blob([response.data], { type: 'text/calendar' })
      )
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'unimap-roadmap.ics')
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      setNotice('Downloaded unimap-roadmap.ics calendar file.')
    } finally {
      setBusyAction('')
    }
  }

  const syncLiveDeadlines = async () => {
    setBusyAction('sync')
    try {
      const res = await api.post('/api/student/roadmap/sync-live-deadlines')
      await loadShortlists()
      setNotice(
        `Checked ${res.data.checked} program(s) against live university sources — updated ${res.data.updated} deadline(s) & ${res.data.roadmaps_adjusted} roadmap(s).`
      )
    } finally {
      setBusyAction('')
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-neutral-950 text-white py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        {loading ? (
          <div className="text-sm text-neutral-400 py-12 text-center">
            Loading application roadmap...
          </div>
        ) : !activeShortlist ? (
          <div className="p-10 rounded-2xl border border-dashed border-neutral-700 text-center space-y-4">
            <p className="text-neutral-300 text-sm">
              You have not shortlisted any programs yet. Save a program on the Shortlist page to generate your roadmap.
            </p>
            <button
              onClick={() => navigate('/student/shortlist')}
              className="px-5 py-2.5 rounded-lg bg-neutral-100 text-neutral-900 font-semibold text-xs cursor-pointer"
            >
              Go to Shortlist
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/90 p-6 space-y-6 shadow-2xl">
            {/* Program Switcher (when multiple shortlists exist) */}
            {shortlists.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                {shortlists.map((item) => {
                  const isActive = item.id === activeShortlist.id
                  return (
                    <button
                      key={item.id}
                      onClick={() =>
                        setSearchParams({ programId: String(item.program_id) })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                        isActive
                          ? 'bg-blue-600 text-white'
                          : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                      }`}
                    >
                      {item.university_name} — {item.program_name}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Figma TV-3 Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-neutral-800">
              <h1 className="text-lg sm:text-xl font-bold text-white">
                Roadmap: {activeShortlist.university_name}, {activeShortlist.program_name}
              </h1>
              <span className="text-xs font-medium text-neutral-400 shrink-0">
                {doneCount} of {totalCount} tasks done
              </span>
            </div>

            {notice && (
              <div className="px-4 py-2 rounded-lg bg-emerald-950/70 border border-emerald-700 text-emerald-200 text-xs flex justify-between items-center">
                <span>{notice}</span>
                <button onClick={() => setNotice('')} className="font-bold cursor-pointer">
                  ×
                </button>
              </div>
            )}

            {/* Figma TV-3 2-Column Layout */}
            <div className="grid lg:grid-cols-3 gap-6">
              {/* Left 2/3: Task Timeline */}
              <div className="lg:col-span-2 space-y-3">
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    onClick={() => toggleTask(task)}
                    className="px-4 py-3.5 rounded-xl bg-neutral-950/90 border border-neutral-800 hover:border-neutral-700 flex items-center justify-between gap-4 cursor-pointer transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                          task.is_completed
                            ? 'bg-emerald-500 border-emerald-500 text-neutral-950'
                            : 'border-neutral-500 text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium truncate ${
                            task.is_completed ? 'text-neutral-300' : 'text-neutral-100'
                          }`}
                        >
                          {task.title}
                        </p>
                        {task.holiday_warning && (
                          <p className="text-[11px] text-amber-300 mt-0.5">
                            ⚠ {task.holiday_warning}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-neutral-400">
                        {formatDisplayDate(task.due_date)}
                      </span>
                      {task.is_custom && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteCustomTask(task.id)
                          }}
                          className="text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {/* Final Application Deadline Row (Red Flag, matching TV-3) */}
                <div className="px-4 py-3.5 rounded-xl bg-neutral-950/90 border border-rose-900/50 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 h-5 flex items-center justify-center text-rose-500 font-bold shrink-0">
                      ⚑
                    </span>
                    <div className="min-w-0">
                      <span className="text-sm font-medium text-neutral-100 block">
                        Application deadline
                      </span>
                      {activeShortlist.deadline_holiday_warning && (
                        <span className="text-[11px] text-amber-300">
                          ⚠ {activeShortlist.deadline_holiday_warning}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-rose-400 shrink-0">
                    {formatDisplayDate(activeShortlist.deadline)}
                  </span>
                </div>

                {/* Add Custom Task (press Enter to submit) */}
                <form
                  onSubmit={addCustomTask}
                  className="pt-2 flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    disabled={busyAction === 'add'}
                    placeholder="Add custom task (e.g., Contact supervisor)... Press Enter to add"
                    className="flex-1 px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-neutral-100"
                  />
                  <input
                    type="date"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-neutral-200 [color-scheme:dark]"
                  />
                </form>
              </div>

              {/* Right 1/3: Sidebar Info Panel (matching TV-3) */}
              <div className="space-y-4">
                {/* Email reminders card */}
                <div className="p-4 rounded-xl bg-neutral-950/90 border border-neutral-800 space-y-2.5">
                  <h2 className="text-sm font-semibold text-white">Email reminders</h2>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Sent 14 days and 3 days before each deadline.
                  </p>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span
                      className={`px-2 py-0.5 rounded ${
                        activeShortlist.reminder_14d_sent
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : 'bg-neutral-800 text-neutral-400'
                      }`}
                    >
                      14d: {activeShortlist.reminder_14d_sent ? 'Sent' : 'Scheduled'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded ${
                        activeShortlist.reminder_3d_sent
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : 'bg-neutral-800 text-neutral-400'
                      }`}
                    >
                      3d: {activeShortlist.reminder_3d_sent ? 'Sent' : 'Scheduled'}
                    </span>
                  </div>
                </div>

                {/* Next deadline card */}
                <div className="p-4 rounded-xl bg-neutral-950/90 border border-neutral-800 space-y-1.5">
                  <h2 className="text-sm font-semibold text-white">Next deadline</h2>
                  <p className="text-xs text-neutral-400">
                    {nextDeadlineInfo
                      ? nextDeadlineInfo.days !== null
                        ? nextDeadlineInfo.days < 0
                          ? `${nextDeadlineInfo.label} was ${Math.abs(nextDeadlineInfo.days)} day(s) ago.`
                          : `${nextDeadlineInfo.label} in ${nextDeadlineInfo.days} day(s).`
                        : `${nextDeadlineInfo.label} — date TBA.`
                      : 'All dated tasks completed!'}
                  </p>
                </div>

                {/* Live Public Holidays Card (Nager.Date) */}
                {activeShortlist.upcoming_holidays?.length > 0 && (
                  <div className="p-4 rounded-xl bg-neutral-950/90 border border-neutral-800 space-y-1.5">
                    <h2 className="text-sm font-semibold text-white">
                      Holidays in {activeShortlist.country_name}
                    </h2>
                    <ul className="space-y-1 text-[11px] text-neutral-400">
                      {activeShortlist.upcoming_holidays.slice(0, 4).map((h) => (
                        <li key={`${h.date}-${h.name}`} className="flex justify-between gap-2">
                          <span className="truncate">{h.name}</span>
                          <span className="text-neutral-300 shrink-0">{formatDisplayDate(h.date)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* SYNC LIVE DEADLINES button */}
                <button
                  onClick={syncLiveDeadlines}
                  disabled={busyAction === 'sync'}
                  className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold tracking-wider uppercase cursor-pointer transition disabled:opacity-50"
                >
                  {busyAction === 'sync' ? 'SYNCING LIVE DEADLINES...' : 'SYNC LIVE DEADLINES'}
                </button>

                {/* DOWNLOAD .ICS button */}
                <button
                  onClick={downloadIcs}
                  disabled={busyAction === 'ics'}
                  className="w-full py-3 px-4 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold tracking-wider uppercase text-neutral-100 flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <span>↓</span>
                  <span>{busyAction === 'ics' ? 'DOWNLOADING...' : 'DOWNLOAD .ICS'}</span>
                </button>

                {/* Back to Shortlist button */}
                <button
                  onClick={() => navigate('/student/shortlist')}
                  className="w-full py-3 px-4 rounded-xl bg-neutral-100 hover:bg-white text-neutral-950 text-sm font-semibold cursor-pointer transition"
                >
                  Back to Shortlist
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
