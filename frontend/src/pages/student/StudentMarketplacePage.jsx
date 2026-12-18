import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'

const LEAD_BADGES = {
  New: 'bg-indigo-100 text-indigo-800',
  Contacted: 'bg-sky-100 text-sky-800',
  Booked: 'bg-amber-100 text-amber-800',
  Completed: 'bg-emerald-100 text-emerald-800',
  Lost: 'bg-slate-200 text-slate-700',
}

export default function StudentMarketplacePage() {
  const [activeTab, setActiveTab] = useState('browse')
  const [services, setServices] = useState([])
  const [inquiries, setInquiries] = useState([])
  const [loading, setLoading] = useState(false)

  const [filters, setFilters] = useState({
    keyword: '',
    category: '',
    destination: '',
    min_price: '',
    max_price: '',
    sort_by: 'rating',
  })

  const [selectedServiceDetail, setSelectedServiceDetail] = useState(null)
  const [selectedAgencyDetail, setSelectedAgencyDetail] = useState(null)
  const [inquiryForm, setInquiryForm] = useState({
    request_type: 'inquiry',
    destination_country: '',
    preferred_timeline: '',
    message: '',
  })
  const [replyDrafts, setReplyDrafts] = useState({})
  const [reviewDrafts, setReviewDrafts] = useState({})

  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const loadServices = async (activeFilters = filters) => {
    setLoading(true)
    setError('')
    try {
      const params = { sort_by: activeFilters.sort_by || 'rating' }
      if (activeFilters.keyword.trim()) params.keyword = activeFilters.keyword.trim()
      if (activeFilters.category.trim()) params.category = activeFilters.category.trim()
      if (activeFilters.destination.trim()) params.destination = activeFilters.destination.trim()
      if (activeFilters.min_price !== '') params.min_price = Number(activeFilters.min_price)
      if (activeFilters.max_price !== '') params.max_price = Number(activeFilters.max_price)

      const res = await api.get('/api/marketplace/services', { params })
      setServices(res.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not load partner services.')
    } finally {
      setLoading(false)
    }
  }

  const loadInquiries = async () => {
    try {
      const res = await api.get('/api/marketplace/inquiries')
      setInquiries(res.data)
    } catch {
      // ignore initial error if any
    }
  }

  useEffect(() => {
    loadServices()
    loadInquiries()
  }, [])

  const openServiceDetail = async (serviceId) => {
    setError('')
    try {
      const res = await api.get(`/api/marketplace/services/${serviceId}`)
      setSelectedServiceDetail(res.data)
      setSelectedAgencyDetail(null)
      setInquiryForm({
        request_type: 'inquiry',
        destination_country: res.data.service.destination_country || '',
        preferred_timeline: '',
        message: '',
      })
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not load service details.')
    }
  }

  const openAgencyProfile = async (agencyId) => {
    setError('')
    try {
      const res = await api.get(`/api/marketplace/agencies/${agencyId}`)
      setSelectedAgencyDetail(res.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not load agency profile.')
    }
  }

  const submitInquiry = async (e) => {
    e.preventDefault()
    if (!selectedServiceDetail) return
    setError('')
    setNotice('')
    try {
      await api.post('/api/marketplace/inquiries', {
        service_id: selectedServiceDetail.service.id,
        request_type: inquiryForm.request_type,
        destination_country: inquiryForm.destination_country.trim() || undefined,
        preferred_timeline: inquiryForm.preferred_timeline.trim() || undefined,
        message: inquiryForm.message.trim(),
      })
      setNotice('Your request has been sent to the partner agency!')
      setSelectedServiceDetail(null)
      setActiveTab('inquiries')
      loadInquiries()
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not submit inquiry.')
    }
  }

  const sendStudentReply = async (e, inquiryId) => {
    e.preventDefault()
    const body = (replyDrafts[inquiryId] || '').trim()
    if (!body) return
    setError('')
    try {
      await api.post(`/api/marketplace/inquiries/${inquiryId}/messages`, { body })
      setReplyDrafts((prev) => ({ ...prev, [inquiryId]: '' }))
      loadInquiries()
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not send message.')
    }
  }

  const submitReview = async (e, inquiryId) => {
    e.preventDefault()
    const draft = reviewDrafts[inquiryId] || { rating: 5, review_text: '' }
    setError('')
    setNotice('')
    try {
      await api.post(`/api/marketplace/inquiries/${inquiryId}/reviews`, {
        rating: Number(draft.rating),
        review_text: draft.review_text.trim() || undefined,
      })
      setNotice('Thank you for reviewing this completed partner service!')
      loadInquiries()
      loadServices()
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not submit review.')
    }
  }

  return (
    <StudentPageShell
      title="Partner Agency Service Marketplace"
      subtitle="Browse verified study-abroad agencies offering fixed-price IELTS prep, visa assistance, and education loan support. Sponsored listings are clearly labeled and never affect ratings."
      actions={
        <Link
          to="/student/dashboard"
          className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700"
        >
          ← Back to Overview
        </Link>
      }
    >
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('browse')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
            activeTab === 'browse'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          Browse Verified Services ({services.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('inquiries')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
            activeTab === 'inquiries'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          My Inquiries &amp; Bookings ({inquiries.length})
        </button>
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

      {/* TAB 1: BROWSE MARKETPLACE SERVICES */}
      {activeTab === 'browse' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              loadServices(filters)
            }}
            className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm grid sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Keyword</label>
              <input
                type="text"
                value={filters.keyword}
                onChange={(e) => setFilters({ ...filters, keyword: e.target.value })}
                placeholder="Visa, IELTS, loan..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
              <select
                value={filters.category}
                onChange={(e) => setFilters({ ...filters, category: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
              >
                <option value="">All Categories</option>
                <option value="Visa Assistance">Visa Assistance</option>
                <option value="IELTS Preparation">IELTS Preparation</option>
                <option value="Education Loans">Education Loans</option>
                <option value="Blocked Account">Blocked Account</option>
                <option value="SOP & Admission Consulting">SOP &amp; Admission Consulting</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Destination</label>
              <input
                type="text"
                value={filters.destination}
                onChange={(e) => setFilters({ ...filters, destination: e.target.value })}
                placeholder="Germany, Canada..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Min $</label>
                <input
                  type="number"
                  min="0"
                  value={filters.min_price}
                  onChange={(e) => setFilters({ ...filters, min_price: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Max $</label>
                <input
                  type="number"
                  min="0"
                  value={filters.max_price}
                  onChange={(e) => setFilters({ ...filters, max_price: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Sort By</label>
              <select
                value={filters.sort_by}
                onChange={(e) => setFilters({ ...filters, sort_by: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
              >
                <option value="rating">Top Rated</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="popular">Most Viewed</option>
                <option value="newest">Newest</option>
              </select>
            </div>

            <button
              type="submit"
              className="w-full py-2 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Search Services
            </button>
          </form>

          {/* Agency Profile Modal / Card */}
          {selectedAgencyDetail && (
            <div className="bg-indigo-50/70 p-5 rounded-2xl border border-indigo-200 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-bold text-slate-900">{selectedAgencyDetail.agency.business_name}</h3>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                      ✓ Verified Agency
                    </span>
                    <span className="text-xs font-semibold text-amber-700">
                      {selectedAgencyDetail.agency.average_rating
                        ? `★ ${selectedAgencyDetail.agency.average_rating} (${selectedAgencyDetail.agency.review_count})`
                        : 'New Partner'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {selectedAgencyDetail.agency.categories} • Areas: {selectedAgencyDetail.agency.service_areas}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Contact: {selectedAgencyDetail.agency.contact_email} | {selectedAgencyDetail.agency.contact_phone}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAgencyDetail(null)}
                  className="font-bold text-slate-600 cursor-pointer"
                >
                  ×
                </button>
              </div>
              {selectedAgencyDetail.agency.description && (
                <p className="text-xs text-slate-700">{selectedAgencyDetail.agency.description}</p>
              )}
            </div>
          )}

          {/* Selected Service Detail + Inquiry / Booking Form */}
          {selectedServiceDetail && (
            <div className="bg-white p-6 rounded-2xl border-2 border-indigo-200 shadow-sm space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-bold text-slate-900">{selectedServiceDetail.service.title}</h3>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                      ✓ Verified Agency
                    </span>
                    {selectedServiceDetail.service.is_sponsored && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900">
                        {selectedServiceDetail.service.sponsored_label || 'Sponsored'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    By{' '}
                    <button
                      type="button"
                      onClick={() => openAgencyProfile(selectedServiceDetail.agency.id)}
                      className="text-indigo-600 font-semibold hover:underline cursor-pointer"
                    >
                      {selectedServiceDetail.agency.business_name}
                    </button>{' '}
                    • {selectedServiceDetail.service.category} • {selectedServiceDetail.service.destination_country}
                    {selectedServiceDetail.service.duration_label && ` • ${selectedServiceDetail.service.duration_label}`}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xl font-extrabold text-slate-900">
                    ${selectedServiceDetail.service.price_usd}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedServiceDetail(null)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                <div className="space-y-3 text-sm">
                  <p className="text-slate-700">{selectedServiceDetail.service.description}</p>
                  {selectedServiceDetail.service.deliverables && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                      <b>Included Deliverables:</b> {selectedServiceDetail.service.deliverables}
                    </div>
                  )}

                  <div className="space-y-2 pt-2">
                    <h4 className="text-xs font-semibold uppercase text-slate-500">
                      Verified Student Reviews ({selectedServiceDetail.reviews.length})
                    </h4>
                    {selectedServiceDetail.reviews.length === 0 ? (
                      <p className="text-xs text-slate-500">No reviews for this service package yet.</p>
                    ) : (
                      selectedServiceDetail.reviews.map((rev) => (
                        <div key={rev.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                          <div className="flex justify-between">
                            <span className="font-semibold text-slate-900">{rev.student_name}</span>
                            <span className="text-amber-600 font-semibold">{'★'.repeat(rev.rating)} ({rev.rating}/5)</span>
                          </div>
                          {rev.review_text && <p className="text-slate-700 mt-1">{rev.review_text}</p>}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <form onSubmit={submitInquiry} className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-3 h-fit">
                  <h4 className="font-semibold text-slate-900 text-sm">
                    Send Inquiry or Request Booking
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Request Type</label>
                      <select
                        value={inquiryForm.request_type}
                        onChange={(e) => setInquiryForm({ ...inquiryForm, request_type: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs sm:text-sm"
                      >
                        <option value="inquiry">General Inquiry</option>
                        <option value="booking">Booking Request (${selectedServiceDetail.service.price_usd})</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Destination Country</label>
                      <input
                        type="text"
                        value={inquiryForm.destination_country}
                        onChange={(e) => setInquiryForm({ ...inquiryForm, destination_country: e.target.value })}
                        placeholder="Germany"
                        className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs sm:text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Target Timeline (Optional)</label>
                    <input
                      type="text"
                      value={inquiryForm.preferred_timeline}
                      onChange={(e) => setInquiryForm({ ...inquiryForm, preferred_timeline: e.target.value })}
                      placeholder="e.g. Fall 2027 intake, starting next week"
                      className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Your Message *</label>
                    <textarea
                      required
                      rows={3}
                      value={inquiryForm.message}
                      onChange={(e) => setInquiryForm({ ...inquiryForm, message: e.target.value })}
                      placeholder="Describe your academic background, target university, or questions..."
                      className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs sm:text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    Submit {inquiryForm.request_type === 'booking' ? 'Booking Request' : 'Inquiry'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Service Cards Grid */}
          {loading ? (
            <p className="text-sm text-slate-500">Loading verified marketplace services...</p>
          ) : services.length === 0 ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 text-sm text-slate-500">
              No partner services matched your filters.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {services.map((s) => (
                <div
                  key={s.id}
                  className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between gap-4 hover:border-indigo-300 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                          ✓ Verified Agency
                        </span>
                        {s.is_sponsored && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-900">
                            {s.sponsored_label || 'Sponsored'}
                          </span>
                        )}
                      </div>
                      <span className="font-extrabold text-slate-900 text-base shrink-0">
                        ${s.price_usd}
                      </span>
                    </div>

                    <h3 className="font-semibold text-slate-900">{s.title}</h3>

                    <div className="text-xs text-slate-600 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openAgencyProfile(s.agency_id)}
                        className="text-indigo-600 font-medium hover:underline text-left cursor-pointer"
                      >
                        {s.business_name}
                      </button>
                      <span className="text-amber-600 font-semibold shrink-0">
                        {s.average_rating ? `★ ${s.average_rating} (${s.review_count})` : 'New'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{s.category}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{s.destination_country}</span>
                      {s.duration_label && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{s.duration_label}</span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-3">{s.description}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openServiceDetail(s.id)}
                    className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    View Details &amp; Inquire
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: STUDENT INQUIRIES, BOOKINGS & COMPLETED REVIEWS */}
      {activeTab === 'inquiries' && (
        <div className="space-y-4">
          {inquiries.length === 0 ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 text-sm text-slate-500">
              You haven&apos;t sent any partner inquiries or booking requests yet.
            </div>
          ) : (
            inquiries.map((inq) => {
              const revDraft = reviewDrafts[inq.id] || { rating: 5, review_text: '' }
              return (
                <div key={inq.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-slate-900">{inq.service_title}</h3>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${LEAD_BADGES[inq.status] || 'bg-slate-100'}`}>
                          {inq.status}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs capitalize">
                          {inq.request_type} • ${inq.quoted_price_usd}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Agency: <b>{inq.business_name}</b> • Destination: {inq.destination_country || 'N/A'} • Created {new Date(inq.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  {/* Conversation Thread */}
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">
                      Messages ({inq.messages.length})
                    </p>
                    <div className="space-y-2 max-h-52 overflow-y-auto">
                      {inq.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`p-2.5 rounded-lg text-xs ${
                            m.sender_role === 'student'
                              ? 'bg-indigo-50 border border-indigo-200 ml-6'
                              : 'bg-white border border-slate-200 mr-6'
                          }`}
                        >
                          <div className="flex justify-between text-[11px] text-slate-500 mb-0.5">
                            <span className="font-semibold text-slate-800">
                              {m.sender_name} ({m.sender_role})
                            </span>
                            <span>{new Date(m.created_at).toLocaleString()}</span>
                          </div>
                          <p className="text-slate-700">{m.body}</p>
                        </div>
                      ))}
                    </div>

                    <form onSubmit={(e) => sendStudentReply(e, inq.id)} className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={replyDrafts[inq.id] || ''}
                        onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [inq.id]: e.target.value }))}
                        placeholder="Send a message to the agency..."
                        className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                      >
                        Send
                      </button>
                    </form>
                  </div>

                  {/* Completed Review Form or Display */}
                  {inq.review && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-slate-800">
                      <span className="font-semibold text-amber-600">
                        Your Review: {'★'.repeat(inq.review.rating)} ({inq.review.rating}/5)
                      </span>
                      {inq.review.review_text && <p className="mt-1">{inq.review.review_text}</p>}
                    </div>
                  )}

                  {inq.can_review && (
                    <form
                      onSubmit={(e) => submitReview(e, inq.id)}
                      className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2.5"
                    >
                      <p className="text-xs font-semibold text-slate-900">
                        This booking is Completed — rate your experience (1–5 stars)
                      </p>
                      <div className="flex flex-wrap gap-3 items-center">
                        <select
                          value={revDraft.rating}
                          onChange={(e) =>
                            setReviewDrafts((prev) => ({
                              ...prev,
                              [inq.id]: { ...revDraft, rating: Number(e.target.value) },
                            }))
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>{n} / 5 Stars</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={revDraft.review_text}
                          onChange={(e) =>
                            setReviewDrafts((prev) => ({
                              ...prev,
                              [inq.id]: { ...revDraft, review_text: e.target.value },
                            }))
                          }
                          placeholder="Share honest feedback about this agency's service..."
                          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Submit Review
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}
    </StudentPageShell>
  )
}
