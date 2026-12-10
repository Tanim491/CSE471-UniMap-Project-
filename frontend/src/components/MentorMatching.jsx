import { useEffect, useState } from 'react'
import api from '../api/client'

const STATUS_BADGES = {
  pending: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-emerald-100 text-emerald-800',
  rescheduled: 'bg-indigo-100 text-indigo-800',
  completed: 'bg-slate-200 text-slate-800',
  cancelled: 'bg-red-100 text-red-700',
}

export default function MentorMatching({ countries = [] }) {
  const [filters, setFilters] = useState({
    country: '',
    field: '',
    degree_level: '',
    background: '',
    only_available: false,
  })
  const [matches, setMatches] = useState([])
  const [bookings, setBookings] = useState([])
  const [paidServices, setPaidServices] = useState([])
  const [loadingMatches, setLoadingMatches] = useState(false)
  const [selectedSlot, setSelectedSlot] = useState(null) // { mentor, slot }
  const [topicNote, setTopicNote] = useState('')
  const [bookingBusy, setBookingBusy] = useState(false)
  const [ratingDrafts, setRatingDrafts] = useState({})
  const [feedbackBanner, setFeedbackBanner] = useState('')
  const [errorBanner, setErrorBanner] = useState('')
  const [copiedReferral, setCopiedReferral] = useState(false)

  const loadMatches = async (activeFilters = filters) => {
    setLoadingMatches(true)
    setErrorBanner('')
    try {
      const params = {}
      if (activeFilters.country.trim()) params.country = activeFilters.country.trim()
      if (activeFilters.field.trim()) params.field = activeFilters.field.trim()
      if (activeFilters.degree_level) params.degree_level = activeFilters.degree_level
      if (activeFilters.background.trim()) params.background = activeFilters.background.trim()
      if (activeFilters.only_available) params.only_available = true

      const res = await api.get('/api/mentorship/match', { params })
      setMatches(res.data)
    } catch (err) {
      setErrorBanner(err.response?.data?.detail || 'Could not load mentor matches.')
    } finally {
      setLoadingMatches(false)
    }
  }

  const loadBookingsAndServices = async () => {
    try {
      const [bRes, pRes] = await Promise.all([
        api.get('/api/mentorship/bookings'),
        api.get('/api/mentorship/paid-services'),
      ])
      setBookings(bRes.data)
      setPaidServices(pRes.data)
    } catch {
      // Non-fatal on initial mount if user session is refreshing
    }
  }

  useEffect(() => {
    loadMatches()
    loadBookingsAndServices()
  }, [])

  const handleSearch = (e) => {
    e.preventDefault()
    loadMatches(filters)
  }

  const confirmBooking = async (e) => {
    e.preventDefault()
    if (!selectedSlot) return
    setBookingBusy(true)
    setErrorBanner('')
    try {
      const res = await api.post('/api/mentorship/bookings', {
        slot_id: selectedSlot.slot.id,
        applicant_country: filters.country || undefined,
        applicant_field: filters.field || undefined,
        applicant_degree_level: filters.degree_level || undefined,
        applicant_background: filters.background || undefined,
        topic_note: topicNote.trim() || undefined,
      })
      setSelectedSlot(null)
      setTopicNote('')
      setFeedbackBanner(
        res.data.calendar_provider === 'google_calendar'
          ? 'Session booked! Google Calendar invite and meeting link created.'
          : 'Session booked! Meeting link generated and .ics calendar invite is ready to download.'
      )
      await Promise.all([loadMatches(), loadBookingsAndServices()])
    } catch (err) {
      setErrorBanner(err.response?.data?.detail || 'Failed to book mentorship slot.')
    } finally {
      setBookingBusy(false)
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
      setErrorBanner('Could not download .ics calendar file.')
    }
  }

  const cancelBooking = async (bookingId) => {
    if (!window.confirm('Cancel this mentorship session?')) return
    setErrorBanner('')
    try {
      await api.patch(`/api/mentorship/bookings/${bookingId}/cancel`, {
        mentor_note: 'Cancelled by applicant.',
      })
      setFeedbackBanner('Mentorship booking cancelled.')
      await Promise.all([loadMatches(), loadBookingsAndServices()])
    } catch (err) {
      setErrorBanner(err.response?.data?.detail || 'Could not cancel booking.')
    }
  }

  const submitRating = async (e, bookingId) => {
    e.preventDefault()
    const draft = ratingDrafts[bookingId] || { rating: 5, feedback: '', was_helpful: true }
    setErrorBanner('')
    try {
      await api.post(`/api/mentorship/bookings/${bookingId}/rate`, {
        rating: Number(draft.rating),
        feedback: draft.feedback || undefined,
        was_helpful: draft.was_helpful !== false,
      })
      setFeedbackBanner('Thank you for rating your mentorship session!')
      await Promise.all([loadMatches(), loadBookingsAndServices()])
    } catch (err) {
      setErrorBanner(err.response?.data?.detail || 'Failed to submit rating.')
    }
  }

  const copyShareMessage = async () => {
    const shareText = `${window.location.origin}/register/student — Unimap offers free 1-on-1 alumni mentorship and transparent university cost planning.`
    try {
      await navigator.clipboard.writeText(shareText)
      setCopiedReferral(true)
      setTimeout(() => setCopiedReferral(false), 2500)
    } catch {
      setFeedbackBanner(shareText)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-semibold text-slate-900">
              Student & Alumni Mentor Matching
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
              Free 1-on-1 Guidance ($0)
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Match with verified students and alumni by country, field, degree level, and background—get honest first-hand advice without paying for basic guidance.
          </p>
        </div>

        <button
          type="button"
          onClick={copyShareMessage}
          className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold cursor-pointer"
        >
          {copiedReferral ? '✓ Referral Link Copied' : 'Share Free Mentoring'}
        </button>
      </div>

      {feedbackBanner && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex justify-between gap-3">
          <span>{feedbackBanner}</span>
          <button onClick={() => setFeedbackBanner('')} className="font-bold cursor-pointer">×</button>
        </div>
      )}

      {errorBanner && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex justify-between gap-3">
          <span>{errorBanner}</span>
          <button onClick={() => setErrorBanner('')} className="font-bold cursor-pointer">×</button>
        </div>
      )}

      {/* Matching Filters */}
      <form onSubmit={handleSearch} className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Target Country</label>
          <input
            list="mentor-country-options"
            value={filters.country}
            onChange={(e) => setFilters({ ...filters, country: e.target.value })}
            placeholder="e.g. Germany, Canada"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          />
          <datalist id="mentor-country-options">
            {countries.map((c) => (
              <option key={c.id} value={c.name} />
            ))}
          </datalist>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Field of Study</label>
          <input
            type="text"
            value={filters.field}
            onChange={(e) => setFilters({ ...filters, field: e.target.value })}
            placeholder="e.g. Computer Science"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Degree Level</label>
          <select
            value={filters.degree_level}
            onChange={(e) => setFilters({ ...filters, degree_level: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          >
            <option value="">Any Degree</option>
            <option value="Bachelor">Bachelor</option>
            <option value="Masters">Masters</option>
            <option value="PhD">PhD</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Your Background</label>
          <input
            type="text"
            value={filters.background}
            onChange={(e) => setFilters({ ...filters, background: e.target.value })}
            placeholder="e.g. 2 years work, DAAD, BSc CSE"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          />
        </div>

        <div className="flex flex-col justify-end gap-2">
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.only_available}
              onChange={(e) => setFilters({ ...filters, only_available: e.target.checked })}
            />
            Open slots only
          </label>
          <button
            type="submit"
            className="w-full py-2 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
          >
            Find Matches
          </button>
        </div>
      </form>

      {/* Mentor Matches */}
      {loadingMatches ? (
        <p className="text-sm text-slate-500">Finding matching mentors...</p>
      ) : matches.length === 0 ? (
        <p className="text-sm text-slate-500 p-4 rounded-xl bg-slate-50 border border-slate-200">
          No approved mentors matched these filters right now. Try clearing a filter or unchecking "Open slots only".
        </p>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {matches.map((m) => (
            <div key={m.mentor_id} className="p-5 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-900">{m.name}</h3>
                    <p className="text-xs text-slate-600">
                      {m.university} • {m.country}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                      {m.match_score}% Match
                    </span>
                    <span className="text-xs text-amber-600 font-medium">
                      {m.average_rating ? `★ ${m.average_rating} (${m.review_count})` : 'New Mentor'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{m.degree_level}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{m.field}</span>
                  {m.graduation_year && (
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">Class of {m.graduation_year}</span>
                  )}
                  {m.languages && (
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{m.languages}</span>
                  )}
                </div>

                <p className="text-xs text-slate-700">
                  <span className="font-medium text-slate-900">Background:</span> {m.background}
                </p>
                {m.bio && <p className="text-xs text-slate-500">{m.bio}</p>}

                <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-2.5 py-1.5">
                  {m.match_reasons.join(' ')}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Open Short-Chat Slots ({m.open_slots.length})
                </p>
                {m.open_slots.length === 0 ? (
                  <p className="text-xs text-slate-400">No upcoming open slots posted yet.</p>
                ) : (
                  <div className="space-y-2">
                    {m.open_slots.map((slot) => (
                      <div
                        key={slot.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                      >
                        <div>
                          <p className="font-medium text-slate-800">
                            {new Date(slot.start_time).toLocaleString([], {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </p>
                          <p className="text-slate-500">
                            {slot.topic || 'General Q&A'} ({Math.round((new Date(slot.end_time) - new Date(slot.start_time)) / 60000)} min • Free)
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSlot({ mentor: m, slot })
                            setTopicNote(slot.topic || '')
                          }}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shrink-0 cursor-pointer"
                        >
                          Book Free Chat
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Confirm Booking Panel */}
      {selectedSlot && (
        <form
          onSubmit={confirmBooking}
          className="p-5 rounded-xl bg-indigo-50 border border-indigo-200 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold text-indigo-950">
                Confirm Free Mentorship Booking with {selectedSlot.mentor.name}
              </h3>
              <p className="text-xs text-indigo-800 mt-0.5">
                {selectedSlot.mentor.university} •{' '}
                {new Date(selectedSlot.slot.start_time).toLocaleString([], {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}{' '}
                (Creates a calendar event + meeting link via Google Calendar API or .ics fallback)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedSlot(null)}
              className="text-indigo-700 font-bold cursor-pointer"
            >
              ×
            </button>
          </div>

          <textarea
            rows={2}
            value={topicNote}
            onChange={(e) => setTopicNote(e.target.value)}
            placeholder="Share your questions or context (e.g., GPA/IELTS, visa doubts, Munich rent)..."
            className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-sm"
          />

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={bookingBusy}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              {bookingBusy ? 'Booking...' : 'Confirm Free Booking ($0)'}
            </button>
            <button
              type="button"
              onClick={() => setSelectedSlot(null)}
              className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-sm cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Student's Booked Sessions */}
      <div className="border-t border-slate-200 pt-6 space-y-3">
        <h3 className="text-base font-semibold text-slate-900">
          Your Mentorship Sessions ({bookings.length})
        </h3>
        {bookings.length === 0 ? (
          <p className="text-sm text-slate-500">
            You haven&apos;t booked a mentor session yet. Pick an open slot above to get free first-hand advice.
          </p>
        ) : (
          <div className="space-y-3">
            {bookings.map((b) => {
              const draft = ratingDrafts[b.id] || { rating: 5, feedback: '', was_helpful: true }
              return (
                <div key={b.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-900">{b.mentor_name}</span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${STATUS_BADGES[b.status] || 'bg-slate-100 text-slate-700'}`}>
                          {b.status}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-800 font-medium">
                          Free Session
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {b.mentor_university} {b.mentor_country ? `(${b.mentor_country})` : ''} •{' '}
                        {new Date(b.scheduled_start).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} –{' '}
                        {new Date(b.scheduled_end).toLocaleTimeString([], { timeStyle: 'short' })}
                      </p>
                      {b.topic_note && (
                        <p className="text-xs text-slate-700 mt-1">Topic: {b.topic_note}</p>
                      )}
                      {b.mentor_note && (
                        <p className="text-xs text-indigo-700 mt-1">Mentor note: {b.mentor_note}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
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
                      {b.calendar_event_url && (
                        <a
                          href={b.calendar_event_url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium"
                        >
                          Google Calendar
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => downloadIcs(b.id)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
                      >
                        Download .ics
                      </button>
                      {['pending', 'confirmed', 'rescheduled'].includes(b.status) && (
                        <button
                          type="button"
                          onClick={() => cancelBooking(b.id)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-red-700 text-xs font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-500">
                    Calendar source:{' '}
                    {b.calendar_provider === 'google_calendar'
                      ? 'Google Calendar API (with .ics download)'
                      : '.ics Calendar Invite fallback (Google Calendar API unconfigured)'}
                  </div>

                  {b.review && (
                    <div className="p-3 rounded-lg bg-white border border-emerald-200 text-xs text-slate-700">
                      <span className="font-semibold text-amber-600">Your Rating: {'★'.repeat(b.review.rating)} ({b.review.rating}/5)</span>
                      {b.review.feedback && <p className="mt-1">{b.review.feedback}</p>}
                    </div>
                  )}

                  {b.can_rate && (
                    <form
                      onSubmit={(e) => submitRating(e, b.id)}
                      className="p-3 rounded-lg bg-white border border-indigo-200 space-y-2"
                    >
                      <p className="text-xs font-semibold text-slate-800">
                        Rate this finished session
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        <select
                          value={draft.rating}
                          onChange={(e) =>
                            setRatingDrafts({
                              ...ratingDrafts,
                              [b.id]: { ...draft, rating: Number(e.target.value) },
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>{n} / 5 Stars</option>
                          ))}
                        </select>
                        <label className="flex items-center gap-1.5 text-xs text-slate-600">
                          <input
                            type="checkbox"
                            checked={draft.was_helpful !== false}
                            onChange={(e) =>
                              setRatingDrafts({
                                ...ratingDrafts,
                                [b.id]: { ...draft, was_helpful: e.target.checked },
                              })
                            }
                          />
                          Reduced uncertainty / helpful advice
                        </label>
                      </div>
                      <input
                        type="text"
                        value={draft.feedback}
                        onChange={(e) =>
                          setRatingDrafts({
                            ...ratingDrafts,
                            [b.id]: { ...draft, feedback: e.target.value },
                          })
                        }
                        placeholder="Optional feedback on your session..."
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                      >
                        Submit Rating
                      </button>
                    </form>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Labeled Paid Services (Optional Deeper Support) */}
      {paidServices.length > 0 && (
        <div className="border-t border-slate-200 pt-6 space-y-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-semibold text-slate-900">
                Need Deeper Help? Optional Labeled Paid Services
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                Clearly Labeled Paid Upgrades
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Basic first-hand mentor guidance on Unimap is always free ($0). Students who want hands-on document editing or mock visa prep can optionally choose a labeled paid service below.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            {paidServices.map((svc) => (
              <div key={svc.id} className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-semibold">
                      {svc.badge_label}
                    </span>
                    <span className="font-bold text-slate-900 text-sm">${svc.price_usd}</span>
                  </div>
                  <h4 className="font-semibold text-sm text-slate-900">{svc.title}</h4>
                  <p className="text-xs text-slate-600">{svc.description}</p>
                </div>
                {svc.cta_note && (
                  <p className="text-[11px] text-slate-500 border-t border-amber-100 pt-2">
                    {svc.cta_note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
