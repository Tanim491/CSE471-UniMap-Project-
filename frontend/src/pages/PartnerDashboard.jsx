import { useEffect, useState } from 'react'
import api from '../api/client'

const STATUS_COLORS = {
  approved: 'bg-emerald-100 text-emerald-800',
  pending: 'bg-amber-100 text-amber-800',
  rejected: 'bg-red-100 text-red-700',
  suspended: 'bg-red-100 text-red-800',
}

const LEAD_BADGES = {
  New: 'bg-indigo-100 text-indigo-800',
  Contacted: 'bg-sky-100 text-sky-800',
  Booked: 'bg-amber-100 text-amber-800',
  Completed: 'bg-emerald-100 text-emerald-800',
  Lost: 'bg-slate-200 text-slate-700',
}

const INVOICE_BADGES = {
  Pending: 'bg-amber-100 text-amber-800',
  Paid: 'bg-emerald-100 text-emerald-800',
  Cancelled: 'bg-red-100 text-red-700',
}

const SERVICE_CATEGORIES = [
  'Visa Assistance',
  'IELTS Preparation',
  'Education Loans',
  'Blocked Account',
  'SOP & Admission Consulting',
  'Cross-Border Payment',
]

const EMPTY_SERVICE_FORM = {
  title: '',
  category: 'Visa Assistance',
  destination_country: 'Germany',
  description: '',
  price_usd: '99',
  duration_label: '2 weeks',
  deliverables: '',
  is_active: true,
  is_sponsored: false,
  sponsored_label: 'Sponsored',
}

export default function PartnerDashboard() {
  const [activeTab, setActiveTab] = useState('analytics')
  const [profile, setProfile] = useState(null)
  const [profileForm, setProfileForm] = useState({
    business_name: '',
    categories: '',
    contact_email: '',
    contact_phone: '',
    website: '',
    service_areas: '',
    description: '',
    supporting_document_url: '',
    supporting_document_name: '',
  })
  const [analytics, setAnalytics] = useState(null)
  const [services, setServices] = useState([])
  const [inquiries, setInquiries] = useState([])
  const [invoices, setInvoices] = useState([])

  const [leadFilter, setLeadFilter] = useState('')
  const [serviceForm, setServiceForm] = useState({ ...EMPTY_SERVICE_FORM })
  const [editingServiceId, setEditingServiceId] = useState(null)
  const [replyDrafts, setReplyDrafts] = useState({})
  const [docFile, setDocFile] = useState(null)

  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const loadAll = async (statusFilter = leadFilter) => {
    try {
      const [profRes, anaRes, svcRes, inqRes, invRes] = await Promise.all([
        api.get('/api/partner/profile'),
        api.get('/api/partner/analytics'),
        api.get('/api/partner/services'),
        api.get('/api/partner/inquiries', { params: statusFilter ? { status: statusFilter } : {} }),
        api.get('/api/partner/invoices'),
      ])
      setProfile(profRes.data)
      setProfileForm({
        business_name: profRes.data.business_name || '',
        categories: profRes.data.categories || '',
        contact_email: profRes.data.contact_email || '',
        contact_phone: profRes.data.contact_phone || '',
        website: profRes.data.website || '',
        service_areas: profRes.data.service_areas || '',
        description: profRes.data.description || '',
        supporting_document_url: profRes.data.supporting_document_url || '',
        supporting_document_name: profRes.data.supporting_document_name || '',
      })
      setAnalytics(anaRes.data)
      setServices(svcRes.data)
      setInquiries(inqRes.data)
      setInvoices(invRes.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not load partner dashboard data.')
    }
  }

  useEffect(() => {
    loadAll()
  }, [leadFilter])

  const saveProfile = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    try {
      await api.put('/api/partner/profile', {
        ...profileForm,
        website: profileForm.website.trim() || null,
        description: profileForm.description.trim() || null,
        supporting_document_url: profileForm.supporting_document_url.trim() || null,
        supporting_document_name: profileForm.supporting_document_name.trim() || null,
      })
      setNotice('Business profile updated!')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to update business profile.')
    }
  }

  const uploadDoc = async (e) => {
    e.preventDefault()
    if (!docFile) return
    setError('')
    setNotice('')
    try {
      const fd = new FormData()
      fd.append('file', docFile)
      await api.post('/api/partner/profile/document', fd)
      setDocFile(null)
      setNotice('Supporting document uploaded!')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Document upload failed.')
    }
  }

  const downloadOwnDoc = async () => {
    try {
      const res = await api.get('/api/partner/profile/document', { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url
      a.setAttribute('download', profile?.supporting_document_name || 'supporting-document')
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch {
      setError('Could not download supporting document.')
    }
  }

  const submitService = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    try {
      const payload = {
        ...serviceForm,
        price_usd: Number(serviceForm.price_usd),
        duration_label: serviceForm.duration_label.trim() || null,
        deliverables: serviceForm.deliverables.trim() || null,
        sponsored_label: serviceForm.is_sponsored ? (serviceForm.sponsored_label.trim() || 'Sponsored') : null,
      }
      if (editingServiceId) {
        await api.put(`/api/partner/services/${editingServiceId}`, payload)
        setNotice('Service package updated!')
      } else {
        await api.post('/api/partner/services', payload)
        setNotice('Service package published!')
      }
      setServiceForm({ ...EMPTY_SERVICE_FORM })
      setEditingServiceId(null)
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save service package.')
    }
  }

  const toggleService = async (serviceId) => {
    setError('')
    try {
      await api.patch(`/api/partner/services/${serviceId}/toggle`)
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not update service status.')
    }
  }

  const advanceLeadStatus = async (inquiryId, status) => {
    setError('')
    setNotice('')
    try {
      await api.patch(`/api/partner/inquiries/${inquiryId}/status`, { status })
      setNotice(
        status === 'Completed'
          ? 'Booking marked Completed — referral commission invoice automatically generated!'
          : `Lead status updated to ${status}.`
      )
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not update lead status.')
    }
  }

  const sendReply = async (e, inquiryId) => {
    e.preventDefault()
    const body = (replyDrafts[inquiryId] || '').trim()
    if (!body) return
    setError('')
    try {
      await api.post(`/api/partner/inquiries/${inquiryId}/messages`, { body })
      setReplyDrafts((prev) => ({ ...prev, [inquiryId]: '' }))
      setNotice('Reply sent to student.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to send reply.')
    }
  }

  const isVerified = profile?.verification_status === 'approved'

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900">
              {profile?.business_name || 'Partner Agency Portal'}
            </h1>
            {profile && (
              <span className={`px-3 py-0.5 rounded-full text-xs font-semibold capitalize ${STATUS_COLORS[profile.verification_status] || 'bg-slate-100'}`}>
                {profile.verification_status === 'approved' ? 'Verified Partner' : `Status: ${profile.verification_status}`}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 mt-1">
            {profile ? `${profile.categories} • Serving: ${profile.service_areas}` : 'Loading agency profile...'}
          </p>
          {profile?.verification_note && (
            <p className="text-xs text-slate-600 mt-1">
              <b>Admin Verification Note:</b> {profile.verification_note}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'analytics', label: 'Analytics' },
            { id: 'leads', label: `Lead Pipeline (${inquiries.length})` },
            { id: 'services', label: `Services (${services.length})` },
            { id: 'invoices', label: `Invoices (${invoices.length})` },
            { id: 'profile', label: 'Agency Profile' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {profile && !isVerified && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          <b>Verification Required:</b> Your agency status is currently <b>{profile.verification_status}</b>. Only admin-verified agencies can publish or activate marketplace services.
        </div>
      )}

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

      {/* TAB 1: ANALYTICS */}
      {activeTab === 'analytics' && analytics && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Profile Views', value: analytics.profile_views, sub: 'Verified profile opens' },
              { label: 'Service Views', value: analytics.service_views, sub: `${analytics.active_services}/${analytics.total_services} active packages` },
              { label: 'Total Inquiries', value: analytics.total_inquiries, sub: `${analytics.new_leads} New • ${analytics.contacted_leads} Contacted` },
              { label: 'Total Bookings', value: analytics.total_bookings, sub: `${analytics.booking_conversion_rate}% booking conversion` },
              { label: 'Completed Leads', value: analytics.completed_leads, sub: `${analytics.completion_conversion_rate}% completion rate` },
              { label: 'Lost Leads', value: analytics.lost_leads, sub: 'Closed without booking' },
              { label: 'Completed Gross Revenue', value: `$${analytics.gross_completed_revenue.toLocaleString()}`, sub: `Platform rate: ${analytics.current_commission_rate}%` },
              { label: 'Average Rating', value: analytics.average_rating ? `★ ${analytics.average_rating}` : 'No reviews', sub: `${analytics.review_count} moderated review(s)` },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{kpi.value}</p>
                <p className="text-xs text-slate-500 mt-1">{kpi.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="bg-amber-50 border border-amber-200 p-5 rounded-2xl">
              <p className="text-xs font-semibold text-amber-800">Commission Pending</p>
              <p className="text-2xl font-bold text-amber-950 mt-1">${analytics.total_commission_pending.toFixed(2)}</p>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 p-5 rounded-2xl">
              <p className="text-xs font-semibold text-emerald-800">Commission Paid</p>
              <p className="text-2xl font-bold text-emerald-950 mt-1">${analytics.total_commission_paid.toFixed(2)}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 p-5 rounded-2xl">
              <p className="text-xs font-semibold text-slate-600">Commission Cancelled</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">${analytics.total_commission_cancelled.toFixed(2)}</p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SERVICES */}
      {activeTab === 'services' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <form onSubmit={submitService} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3 h-fit">
            <h2 className="text-lg font-semibold text-slate-900">
              {editingServiceId ? 'Edit Service Package' : 'Publish Fixed-Price Service'}
            </h2>
            {!isVerified && (
              <p className="text-xs text-red-600">
                Locked until an admin verifies your agency.
              </p>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Service Title *</label>
              <input
                type="text"
                required
                value={serviceForm.title}
                onChange={(e) => setServiceForm({ ...serviceForm, title: e.target.value })}
                placeholder="e.g. Germany Visa & Blocked Account Setup"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
                <select
                  value={serviceForm.category}
                  onChange={(e) => setServiceForm({ ...serviceForm, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                >
                  {SERVICE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Destination *</label>
                <input
                  type="text"
                  required
                  value={serviceForm.destination_country}
                  onChange={(e) => setServiceForm({ ...serviceForm, destination_country: e.target.value })}
                  placeholder="Germany / All Destinations"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Fixed Price (USD) *</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={serviceForm.price_usd}
                  onChange={(e) => setServiceForm({ ...serviceForm, price_usd: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Duration</label>
                <input
                  type="text"
                  value={serviceForm.duration_label}
                  onChange={(e) => setServiceForm({ ...serviceForm, duration_label: e.target.value })}
                  placeholder="2 weeks"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Description *</label>
              <textarea
                required
                rows={3}
                value={serviceForm.description}
                onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Deliverables</label>
              <input
                type="text"
                value={serviceForm.deliverables}
                onChange={(e) => setServiceForm({ ...serviceForm, deliverables: e.target.value })}
                placeholder="SOP review, mock interview, checklist"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="space-y-2 pt-1 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={serviceForm.is_active}
                  onChange={(e) => setServiceForm({ ...serviceForm, is_active: e.target.checked })}
                />
                Active in marketplace
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={serviceForm.is_sponsored}
                  onChange={(e) => setServiceForm({ ...serviceForm, is_sponsored: e.target.checked })}
                />
                Sponsored listing (clearly labeled; never affects ratings)
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={!isVerified}
                className="flex-1 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {editingServiceId ? 'Update Service' : 'Publish Service'}
              </button>
              {editingServiceId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingServiceId(null)
                    setServiceForm({ ...EMPTY_SERVICE_FORM })
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {services.length === 0 ? (
              <div className="bg-white p-6 rounded-2xl border border-slate-200 text-sm text-slate-500">
                No service packages created yet.
              </div>
            ) : (
              services.map((s) => (
                <div key={s.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-slate-900">{s.title}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${s.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                          {s.is_active ? 'Active' : 'Inactive'}
                        </span>
                        {s.is_sponsored && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                            {s.sponsored_label || 'Sponsored'}
                          </span>
                        )}
                        {s.moderation_status !== 'approved' && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-700">
                            Moderation: {s.moderation_status}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {s.category} • {s.destination_country} • Views: {s.view_count} • Rating: {s.average_rating ? `★ ${s.average_rating} (${s.review_count})` : 'Unrated'}
                      </p>
                    </div>
                    <div className="text-lg font-bold text-slate-900">${s.price_usd}</div>
                  </div>
                  <p className="text-xs text-slate-700">{s.description}</p>
                  {s.moderation_note && (
                    <p className="text-xs text-red-600">Admin note: {s.moderation_note}</p>
                  )}
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingServiceId(s.id)
                        setServiceForm({
                          title: s.title,
                          category: s.category,
                          destination_country: s.destination_country,
                          description: s.description,
                          price_usd: String(s.price_usd),
                          duration_label: s.duration_label || '',
                          deliverables: s.deliverables || '',
                          is_active: s.is_active,
                          is_sponsored: s.is_sponsored,
                          sponsored_label: s.sponsored_label || 'Sponsored',
                        })
                      }}
                      className="px-3 py-1 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleService(s.id)}
                      className="px-3 py-1 rounded-lg border border-indigo-200 text-indigo-700 text-xs font-medium hover:bg-indigo-50 cursor-pointer"
                    >
                      {s.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LEAD PIPELINE */}
      {activeTab === 'leads' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {['', 'New', 'Contacted', 'Booked', 'Completed', 'Lost'].map((st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => setLeadFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  leadFilter === st ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {st || 'All Leads'}
              </button>
            ))}
          </div>

          {inquiries.length === 0 ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 text-sm text-slate-500">
              No student inquiries or bookings in this stage yet.
            </div>
          ) : (
            <div className="space-y-4">
              {inquiries.map((inq) => (
                <div key={inq.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-900">{inq.service_title}</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${LEAD_BADGES[inq.status] || 'bg-slate-100'}`}>
                          {inq.status}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs capitalize">
                          {inq.request_type} • ${inq.quoted_price_usd}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Student: <b>{inq.student_name}</b> ({inq.student_email}) • Destination: {inq.destination_country || 'N/A'} • Timeline: {inq.preferred_timeline || 'Flexible'}
                      </p>
                    </div>

                    {/* Pipeline Transition Buttons */}
                    <div className="flex flex-wrap gap-1.5">
                      {inq.status === 'New' && (
                        <>
                          <button
                            type="button"
                            onClick={() => advanceLeadStatus(inq.id, 'Contacted')}
                            className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Mark Contacted
                          </button>
                          <button
                            type="button"
                            onClick={() => advanceLeadStatus(inq.id, 'Booked')}
                            className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Mark Booked
                          </button>
                        </>
                      )}
                      {inq.status === 'Contacted' && (
                        <button
                          type="button"
                          onClick={() => advanceLeadStatus(inq.id, 'Booked')}
                          className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Mark Booked
                        </button>
                      )}
                      {inq.status === 'Booked' && (
                        <button
                          type="button"
                          onClick={() => advanceLeadStatus(inq.id, 'Completed')}
                          className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Mark Completed
                        </button>
                      )}
                      {['New', 'Contacted', 'Booked'].includes(inq.status) && (
                        <button
                          type="button"
                          onClick={() => advanceLeadStatus(inq.id, 'Lost')}
                          className="px-3 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                        >
                          Mark Lost
                        </button>
                      )}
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
                            m.sender_role === 'partner'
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

                    <form onSubmit={(e) => sendReply(e, inq.id)} className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={replyDrafts[inq.id] || ''}
                        onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [inq.id]: e.target.value }))}
                        placeholder="Reply to student..."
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

                  {/* Linked Invoice & Review */}
                  <div className="flex flex-wrap gap-3 text-xs">
                    {inq.invoice && (
                      <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200">
                        <b>Commission Invoice {inq.invoice.invoice_number}:</b> ${inq.invoice.commission_amount} ({inq.invoice.commission_rate}% of ${inq.invoice.booking_amount}) — <b>{inq.invoice.status}</b>
                      </div>
                    )}
                    {inq.review && (
                      <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200">
                        <b>Student Review:</b> {'★'.repeat(inq.review.rating)} ({inq.review.rating}/5)
                        {inq.review.review_text && ` — "${inq.review.review_text}"`}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: COMMISSION INVOICES */}
      {activeTab === 'invoices' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
          {invoices.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No commission invoices yet. An invoice is automatically generated when a booking reaches Completed status.
            </p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">Invoice #</th>
                  <th className="p-3">Service & Student</th>
                  <th className="p-3">Booking Amount</th>
                  <th className="p-3">Rate</th>
                  <th className="p-3">Commission</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Issued</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="p-3 font-mono font-semibold text-slate-900">{inv.invoice_number}</td>
                    <td className="p-3">
                      <div className="font-medium text-slate-900">{inv.service_title}</div>
                      <div className="text-xs text-slate-500">Student: {inv.student_name}</div>
                    </td>
                    <td className="p-3">${inv.booking_amount.toFixed(2)}</td>
                    <td className="p-3">{inv.commission_rate}%</td>
                    <td className="p-3 font-semibold text-slate-900">${inv.commission_amount.toFixed(2)}</td>
                    <td className="p-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${INVOICE_BADGES[inv.status] || 'bg-slate-100'}`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-slate-500">
                      {new Date(inv.issued_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB 5: AGENCY PROFILE & DOCUMENTS */}
      {activeTab === 'profile' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <form onSubmit={saveProfile} className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Business Profile Details</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Business Name</label>
                <input
                  type="text"
                  required
                  value={profileForm.business_name}
                  onChange={(e) => setProfileForm({ ...profileForm, business_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Categories</label>
                <input
                  type="text"
                  required
                  value={profileForm.categories}
                  onChange={(e) => setProfileForm({ ...profileForm, categories: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Contact Email</label>
                <input
                  type="email"
                  required
                  value={profileForm.contact_email}
                  onChange={(e) => setProfileForm({ ...profileForm, contact_email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Contact Phone</label>
                <input
                  type="text"
                  required
                  value={profileForm.contact_phone}
                  onChange={(e) => setProfileForm({ ...profileForm, contact_phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Service Areas</label>
                <input
                  type="text"
                  required
                  value={profileForm.service_areas}
                  onChange={(e) => setProfileForm({ ...profileForm, service_areas: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Website</label>
                <input
                  type="text"
                  value={profileForm.website}
                  onChange={(e) => setProfileForm({ ...profileForm, website: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <textarea
                rows={3}
                value={profileForm.description}
                onChange={(e) => setProfileForm({ ...profileForm, description: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Supporting Document Name</label>
                <input
                  type="text"
                  value={profileForm.supporting_document_name}
                  onChange={(e) => setProfileForm({ ...profileForm, supporting_document_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Supporting Document URL</label>
                <input
                  type="text"
                  value={profileForm.supporting_document_url}
                  onChange={(e) => setProfileForm({ ...profileForm, supporting_document_url: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
            >
              Save Business Profile
            </button>
          </form>

          <form onSubmit={uploadDoc} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 h-fit">
            <h2 className="text-lg font-semibold text-slate-900">Supporting Document Upload</h2>
            <p className="text-xs text-slate-500">
              Upload your trade license, accreditation certificate, or business registration (PDF, PNG, JPG up to 10 MB).
            </p>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-600"
            />
            <button
              type="submit"
              disabled={!docFile}
              className="w-full py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              Upload Supporting Document
            </button>
            {profile?.has_uploaded_document && (
              <button
                type="button"
                onClick={downloadOwnDoc}
                className="w-full py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Download Uploaded Document ({profile.supporting_document_name})
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  )
}
