import { useEffect, useState } from 'react'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'

const STATUS_BADGES = {
  pending: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-emerald-100 text-emerald-800',
  rescheduled: 'bg-indigo-100 text-indigo-800',
  completed: 'bg-slate-200 text-slate-800',
  cancelled: 'bg-red-100 text-red-700',
}

function defaultSlotDate() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000)
  return d.toISOString().slice(0, 10)
}

export default function MentorDashboard() {
  const { user } = useAuth()
  const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

  const [profile, setProfile] = useState({
    country: '',
    university: user?.university || '',
    field: user?.program || '',
    degree_level: 'Masters',
    background: '',
    bio: '',
    languages: 'English',
    is_accepting_bookings: true,
  })
  const [hasProfile, setHasProfile] = useState(false)
  const [ratingStats, setRatingStats] = useState({ average_rating: null, review_count: 0 })
  const [slots, setSlots] = useState([])
  const [bookings, setBookings] = useState([])

  const [slotForm, setSlotForm] = useState({
    date: defaultSlotDate(),
    time: '15:00',
    duration_minutes: 30,
    timezone_name: browserTz,
    topic: 'Admissions, real costs & student life Q&A',
  })
  const [rescheduleTarget, setRescheduleTarget] = useState(null)
  const [rescheduleForm, setRescheduleForm] = useState({
    date: defaultSlotDate(),
    time: '16:00',
    duration_minutes: 30,
    mentor_note: '',
  })
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const loadAll = async () => {
    try {
      const [pRes, sRes, bRes] = await Promise.all([
        api.get('/api/mentorship/mentor/profile'),
        api.get('/api/mentorship/mentor/slots'),
        api.get('/api/mentorship/bookings'),
      ])
      if (pRes.data.profile) {
        setHasProfile(true)
        setProfile({
          country: pRes.data.profile.country || '',
          university: pRes.data.profile.university || '',
          field: pRes.data.profile.field || '',
          degree_level: pRes.data.profile.degree_level || 'Masters',
          background: pRes.data.profile.background || '',
          bio: pRes.data.profile.bio || '',
          languages: pRes.data.profile.languages || 'English',
          is_accepting_bookings: pRes.data.profile.is_accepting_bookings ?? true,
        })
      } else {
        setHasProfile(false)
        setProfile((prev) => ({
          ...prev,
          university: prev.university || pRes.data.defaults?.university || '',
          field: prev.field || pRes.data.defaults?.field || '',
        }))
      }
      setRatingStats({
        average_rating: pRes.data.average_rating,
        review_count: pRes.data.review_count || 0,
      })
      setSlots(sRes.data)
      setBookings(bRes.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load mentor dashboard data.')
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const saveProfile = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    try {
      await api.put('/api/mentorship/mentor/profile', profile)
      setNotice('Mentor matching profile saved!')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not save mentor profile.')
    }
  }

  const createSlot = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    try {
      const start = new Date(`${slotForm.date}T${slotForm.time}:00`)
      const end = new Date(start.getTime() + Number(slotForm.duration_minutes) * 60000)
      await api.post('/api/mentorship/mentor/slots', {
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        timezone_name: slotForm.timezone_name || 'UTC',
        topic: slotForm.topic.trim() || undefined,
      })
      setNotice('Open time slot published!')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not create open slot.')
    }
  }

  const deleteSlot = async (slotId) => {
    setError('')
    try {
      await api.delete(`/api/mentorship/mentor/slots/${slotId}`)
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not delete slot.')
    }
  }

  const runBookingAction = async (bookingId, action, body = {}) => {
    setError('')
    setNotice('')
    try {
      await api.patch(`/api/mentorship/bookings/${bookingId}/${action}`, body)
      setNotice(`Session ${action === 'accept' ? 'accepted' : action === 'complete' ? 'marked completed' : 'cancelled'}.`)
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || `Could not ${action} session.`)
    }
  }

  const submitReschedule = async (e) => {
    e.preventDefault()
    if (!rescheduleTarget) return
    setError('')
    setNotice('')
    try {
      const newStart = new Date(`${rescheduleForm.date}T${rescheduleForm.time}:00`)
      const newEnd = new Date(newStart.getTime() + Number(rescheduleForm.duration_minutes) * 60000)
      await api.patch(`/api/mentorship/bookings/${rescheduleTarget.id}/reschedule`, {
        new_start_time: newStart.toISOString(),
        new_end_time: newEnd.toISOString(),
        mentor_note: rescheduleForm.mentor_note.trim() || undefined,
      })
      setRescheduleTarget(null)
      setNotice('Session rescheduled and calendar invite updated.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not reschedule session.')
    }
  }

  const downloadIcs = async (bookingId) => {
    try {
      const res = await api.get(`/api/mentorship/bookings/${bookingId}/ics`, {
        responseType: 'blob',
      })
      const blob = new Blob([res.data], { type: 'text/calendar;charset=utf-8' })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `unimap-mentorship-${bookingId}.ics`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch {
      setError('Could not download .ics file.')
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-block px-3 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 mb-2">
            Verified & Approved Mentor
          </span>
          <h1 className="text-2xl font-bold text-slate-900">Welcome, {user?.name}</h1>
          <p className="text-slate-600 text-sm mt-1">
            {user?.program} @ {user?.university} (Class of {user?.graduation_year})
          </p>
        </div>

        <div className="flex gap-4 text-center">
          <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-lg font-bold text-slate-900">
              {ratingStats.average_rating ? `★ ${ratingStats.average_rating}` : '—'}
            </div>
            <div className="text-xs text-slate-500">
              {ratingStats.review_count} {ratingStats.review_count === 1 ? 'review' : 'reviews'}
            </div>
          </div>
          <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-lg font-bold text-indigo-700">
              {slots.filter((s) => !s.is_booked).length}
            </div>
            <div className="text-xs text-slate-500">Open slots</div>
          </div>
          <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-lg font-bold text-emerald-700">{bookings.length}</div>
            <div className="text-xs text-slate-500">Total chats</div>
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="font-bold cursor-pointer">×</button>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="font-bold cursor-pointer">×</button>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Mentor Profile Form */}
        <form onSubmit={saveProfile} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Mentor Matching Profile {!hasProfile && '(Required Before Adding Slots)'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Applicants match with you by country, university, field, degree level, and background.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Country</label>
              <input
                type="text"
                required
                value={profile.country}
                onChange={(e) => setProfile({ ...profile, country: e.target.value })}
                placeholder="e.g. Germany"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">University</label>
              <input
                type="text"
                required
                value={profile.university}
                onChange={(e) => setProfile({ ...profile, university: e.target.value })}
                placeholder="e.g. Technical University of Munich"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Field of Study</label>
              <input
                type="text"
                required
                value={profile.field}
                onChange={(e) => setProfile({ ...profile, field: e.target.value })}
                placeholder="e.g. Computer Science"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Degree Level</label>
              <select
                value={profile.degree_level}
                onChange={(e) => setProfile({ ...profile, degree_level: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              >
                <option value="Bachelor">Bachelor</option>
                <option value="Masters">Masters</option>
                <option value="PhD">PhD</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Academic & Work Background</label>
            <textarea
              required
              rows={3}
              value={profile.background}
              onChange={(e) => setProfile({ ...profile, background: e.target.value })}
              placeholder="Share your previous degree, work experience, scholarship, or visa pathway..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Languages</label>
              <input
                type="text"
                value={profile.languages}
                onChange={(e) => setProfile({ ...profile, languages: e.target.value })}
                placeholder="English, German"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profile.is_accepting_bookings}
                  onChange={(e) => setProfile({ ...profile, is_accepting_bookings: e.target.checked })}
                />
                Accepting free mentorship bookings
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Short Bio (Optional)</label>
            <input
              type="text"
              value={profile.bio}
              onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
              placeholder="What students can ask you about..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
          >
            Save Matching Profile
          </button>
        </form>

        {/* Open Time Slots */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Open Time Slots</h2>
            <p className="text-xs text-slate-500 mt-1">
              Publish short 20–60 minute open slots for free 1-on-1 applicant advice.
            </p>
          </div>

          <form onSubmit={createSlot} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={slotForm.date}
                  onChange={(e) => setSlotForm({ ...slotForm, date: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Start Time</label>
                <input
                  type="time"
                  required
                  value={slotForm.time}
                  onChange={(e) => setSlotForm({ ...slotForm, time: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Duration</label>
                <select
                  value={slotForm.duration_minutes}
                  onChange={(e) => setSlotForm({ ...slotForm, duration_minutes: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  <option value={20}>20 min</option>
                  <option value={30}>30 min</option>
                  <option value={45}>45 min</option>
                  <option value={60}>60 min</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={slotForm.topic}
                onChange={(e) => setSlotForm({ ...slotForm, topic: e.target.value })}
                placeholder="Topic (e.g. SOP & Admission Advice)"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <input
                type="text"
                value={slotForm.timezone_name}
                onChange={(e) => setSlotForm({ ...slotForm, timezone_name: e.target.value })}
                placeholder="Timezone"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
              />
            </div>

            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              + Publish Open Slot
            </button>
          </form>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {slots.length === 0 ? (
              <p className="text-xs text-slate-500">No slots published yet.</p>
            ) : (
              slots.map((slot) => (
                <div
                  key={slot.id}
                  className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {new Date(slot.start_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                    <p className="text-slate-500">
                      {slot.topic || 'General guidance'} • {slot.is_booked ? 'Booked' : 'Open'}
                    </p>
                  </div>
                  {slot.is_booked ? (
                    <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-semibold">
                      Booked
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => deleteSlot(slot.id)}
                      className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Session Bookings Management */}
      <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Session Requests & Scheduled Chats ({bookings.length})
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Accept, reschedule, cancel, or mark sessions completed so applicants can rate your guidance.
          </p>
        </div>

        {rescheduleTarget && (
          <form onSubmit={submitReschedule} className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-indigo-950">
                Reschedule session with {rescheduleTarget.student_name}
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="font-bold text-indigo-700 cursor-pointer"
              >
                ×
              </button>
            </div>
            <div className="grid sm:grid-cols-3 gap-2">
              <input
                type="date"
                required
                value={rescheduleForm.date}
                onChange={(e) => setRescheduleForm({ ...rescheduleForm, date: e.target.value })}
                className="px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs"
              />
              <input
                type="time"
                required
                value={rescheduleForm.time}
                onChange={(e) => setRescheduleForm({ ...rescheduleForm, time: e.target.value })}
                className="px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs"
              />
              <select
                value={rescheduleForm.duration_minutes}
                onChange={(e) => setRescheduleForm({ ...rescheduleForm, duration_minutes: Number(e.target.value) })}
                className="px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs"
              >
                <option value={20}>20 min</option>
                <option value={30}>30 min</option>
                <option value={45}>45 min</option>
                <option value={60}>60 min</option>
              </select>
            </div>
            <input
              type="text"
              value={rescheduleForm.mentor_note}
              onChange={(e) => setRescheduleForm({ ...rescheduleForm, mentor_note: e.target.value })}
              placeholder="Optional note for applicant..."
              className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              Confirm Reschedule
            </button>
          </form>
        )}

        {bookings.length === 0 ? (
          <p className="text-sm text-slate-500">No session requests yet.</p>
        ) : (
          <div className="space-y-3">
            {bookings.map((b) => (
              <div key={b.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-slate-900">{b.student_name}</span>
                      <span className="text-xs text-slate-500">({b.student_email})</span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${STATUS_BADGES[b.status] || 'bg-slate-100'}`}>
                        {b.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {new Date(b.scheduled_start).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} –{' '}
                      {new Date(b.scheduled_end).toLocaleTimeString([], { timeStyle: 'short' })}
                    </p>
                    {(b.applicant_country || b.applicant_field || b.applicant_degree_level) && (
                      <p className="text-xs text-slate-600 mt-1">
                        Applicant targets: {[b.applicant_country, b.applicant_field, b.applicant_degree_level].filter(Boolean).join(' • ')}
                      </p>
                    )}
                    {b.applicant_background && (
                      <p className="text-xs text-slate-600 mt-0.5">Background: {b.applicant_background}</p>
                    )}
                    {b.topic_note && (
                      <p className="text-xs text-slate-700 mt-0.5">Topic: {b.topic_note}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {b.status !== 'cancelled' && (
                      <a
                        href={b.meeting_link}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                      >
                        Join Meeting
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => downloadIcs(b.id)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
                    >
                      Download .ics
                    </button>
                    {['pending', 'rescheduled'].includes(b.status) && (
                      <button
                        type="button"
                        onClick={() => runBookingAction(b.id, 'accept')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Accept
                      </button>
                    )}
                    {['pending', 'confirmed', 'rescheduled'].includes(b.status) && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setRescheduleTarget(b)
                            const dt = new Date(b.scheduled_start)
                            setRescheduleForm({
                              date: dt.toISOString().slice(0, 10),
                              time: dt.toTimeString().slice(0, 5),
                              duration_minutes: Math.max(20, Math.round((new Date(b.scheduled_end) - dt) / 60000)),
                              mentor_note: b.mentor_note || '',
                            })
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white border border-indigo-300 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold cursor-pointer"
                        >
                          Reschedule
                        </button>
                        <button
                          type="button"
                          onClick={() => runBookingAction(b.id, 'complete')}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                        >
                          Mark Completed
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const note = window.prompt('Optional cancellation reason:') || ''
                            runBookingAction(b.id, 'cancel', { mentor_note: note })
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {b.review && (
                  <div className="p-2.5 rounded-lg bg-white border border-emerald-200 text-xs text-slate-700">
                    <span className="font-semibold text-amber-600">
                      Applicant Rating: {'★'.repeat(b.review.rating)} ({b.review.rating}/5)
                    </span>
                    {b.review.feedback && <p className="mt-1">{b.review.feedback}</p>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
