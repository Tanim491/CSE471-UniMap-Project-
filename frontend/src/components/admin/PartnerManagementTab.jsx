import { useEffect, useState } from 'react'
import api from '../../api/client'

export default function PartnerManagementTab() {
  const [subTab, setSubTab] = useState('agencies')
  const [agencies, setAgencies] = useState([])
  const [agencyFilter, setAgencyFilter] = useState('')
  const [services, setServices] = useState([])
  const [inquiries, setInquiries] = useState([])
  const [reviews, setReviews] = useState([])
  const [invoices, setInvoices] = useState([])
  const [invoiceFilter, setInvoiceFilter] = useState('')
  const [commissionRate, setCommissionRate] = useState('10')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const loadAll = async () => {
    setError('')
    try {
      const [agRes, svcRes, inqRes, revRes, invRes, rateRes] = await Promise.all([
        api.get('/api/admin/partners/agencies', { params: agencyFilter ? { status: agencyFilter } : {} }),
        api.get('/api/admin/partners/services'),
        api.get('/api/admin/partners/inquiries'),
        api.get('/api/admin/partners/reviews'),
        api.get('/api/admin/partners/invoices', { params: invoiceFilter ? { status: invoiceFilter } : {} }),
        api.get('/api/admin/partners/commission-rate'),
      ])
      setAgencies(agRes.data)
      setServices(svcRes.data)
      setInquiries(inqRes.data)
      setReviews(revRes.data)
      setInvoices(invRes.data)
      setCommissionRate(String(rateRes.data.commission_rate))
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load partner management data.')
    }
  }

  useEffect(() => {
    loadAll()
  }, [agencyFilter, invoiceFilter])

  const decideAgency = async (agencyId, decision) => {
    const verification_note =
      decision === 'rejected' || decision === 'suspended'
        ? window.prompt(`Optional note for ${decision}:`) || ''
        : ''
    await api.patch(`/api/admin/partners/agencies/${agencyId}/decision`, {
      decision,
      verification_note,
    })
    setNotice(`Agency status updated to ${decision}.`)
    loadAll()
  }

  const downloadAgencyDoc = async (agency) => {
    try {
      const res = await api.get(`/api/admin/partners/agencies/${agency.id}/document`, {
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url
      a.setAttribute('download', agency.supporting_document_name || `agency-${agency.id}-doc`)
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch {
      setError('Could not download supporting document.')
    }
  }

  const moderateService = async (service, updates) => {
    await api.patch(`/api/admin/partners/services/${service.id}/moderate`, {
      moderation_status: updates.moderation_status || service.moderation_status,
      moderation_note: updates.moderation_note ?? service.moderation_note,
      is_sponsored: updates.is_sponsored ?? service.is_sponsored,
      sponsored_label: updates.sponsored_label ?? service.sponsored_label,
    })
    setNotice('Partner service moderation updated.')
    loadAll()
  }

  const moderateReview = async (reviewId, moderation_status) => {
    await api.patch(`/api/admin/partners/reviews/${reviewId}/moderate`, { moderation_status })
    setNotice(`Review status set to ${moderation_status}.`)
    loadAll()
  }

  const saveCommissionRate = async (e) => {
    e.preventDefault()
    await api.put('/api/admin/partners/commission-rate', {
      commission_rate: Number(commissionRate),
    })
    setNotice(`Commission rate updated to ${commissionRate}%.`)
    loadAll()
  }

  const updateInvoiceStatus = async (invoiceId, status) => {
    const admin_note =
      status === 'Cancelled' ? window.prompt('Optional cancellation note:') || '' : undefined
    await api.patch(`/api/admin/partners/invoices/${invoiceId}/status`, {
      status,
      admin_note,
    })
    setNotice(`Invoice marked ${status}.`)
    loadAll()
  }

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'agencies', label: `Agencies (${agencies.length})` },
          { id: 'services', label: `Services (${services.length})` },
          { id: 'inquiries', label: `Bookings & Leads (${inquiries.length})` },
          { id: 'reviews', label: `Reviews (${reviews.length})` },
          { id: 'billing', label: `Commissions & Invoices (${invoices.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === t.id
                ? 'bg-indigo-600 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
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

      {/* 1. AGENCY VERIFICATION */}
      {subTab === 'agencies' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {['', 'pending', 'approved', 'rejected', 'suspended'].map((st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => setAgencyFilter(st)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  agencyFilter === st ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {st || 'All'}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">Agency</th>
                  <th className="p-3">Categories &amp; Areas</th>
                  <th className="p-3">Supporting Docs</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {agencies.map((a) => (
                  <tr key={a.id}>
                    <td className="p-3">
                      <div className="font-semibold text-slate-900">{a.business_name}</div>
                      <div className="text-xs text-slate-500">{a.contact_email} • {a.contact_phone}</div>
                    </td>
                    <td className="p-3 text-xs">
                      <div className="font-medium text-slate-800">{a.categories}</div>
                      <div className="text-slate-500">Areas: {a.service_areas}</div>
                    </td>
                    <td className="p-3 text-xs space-y-1">
                      {a.supporting_document_url && (
                        <a
                          href={a.supporting_document_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 underline block"
                        >
                          {a.supporting_document_name || 'View URL'}
                        </a>
                      )}
                      {a.has_uploaded_document && (
                        <button
                          type="button"
                          onClick={() => downloadAgencyDoc(a)}
                          className="text-indigo-600 underline cursor-pointer block"
                        >
                          Download File
                        </button>
                      )}
                      {!a.supporting_document_url && !a.has_uploaded_document && (
                        <span className="text-slate-400">None provided</span>
                      )}
                    </td>
                    <td className="p-3 capitalize font-semibold text-xs">{a.verification_status}</td>
                    <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => decideAgency(a.id, 'approved')}
                        className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => decideAgency(a.id, 'rejected')}
                        className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-medium cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => decideAgency(a.id, 'suspended')}
                        className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium cursor-pointer"
                      >
                        Suspend
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. SERVICE MODERATION */}
      {subTab === 'services' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Service</th>
                <th className="p-3">Agency</th>
                <th className="p-3">Price</th>
                <th className="p-3">Sponsored</th>
                <th className="p-3">Moderation</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {services.map((s) => (
                <tr key={s.id}>
                  <td className="p-3">
                    <div className="font-semibold text-slate-900">{s.title}</div>
                    <div className="text-xs text-slate-500">{s.category} • {s.destination_country}</div>
                  </td>
                  <td className="p-3 text-xs">{s.business_name}</td>
                  <td className="p-3 font-medium">${s.price_usd}</td>
                  <td className="p-3 text-xs">{s.is_sponsored ? s.sponsored_label || 'Sponsored' : 'No'}</td>
                  <td className="p-3 text-xs capitalize font-semibold">{s.moderation_status}</td>
                  <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => moderateService(s, { is_sponsored: !s.is_sponsored })}
                      className="px-2.5 py-1 rounded border border-amber-300 text-amber-800 text-xs cursor-pointer"
                    >
                      {s.is_sponsored ? 'Unmark Sponsored' : 'Mark Sponsored'}
                    </button>
                    <button
                      type="button"
                      onClick={() => moderateService(s, { moderation_status: 'approved' })}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => moderateService(s, { moderation_status: 'flagged', moderation_note: 'Flagged for review' })}
                      className="px-2.5 py-1 rounded bg-amber-600 text-white text-xs cursor-pointer"
                    >
                      Flag
                    </button>
                    <button
                      type="button"
                      onClick={() => moderateService(s, { moderation_status: 'removed', moderation_note: 'Removed by admin' })}
                      className="px-2.5 py-1 rounded bg-red-600 text-white text-xs cursor-pointer"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 3. BOOKING / LEAD MONITORING */}
      {subTab === 'inquiries' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">ID</th>
                <th className="p-3">Service &amp; Agency</th>
                <th className="p-3">Student</th>
                <th className="p-3">Type</th>
                <th className="p-3">Quoted</th>
                <th className="p-3">Status</th>
                <th className="p-3">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inquiries.map((inq) => (
                <tr key={inq.id}>
                  <td className="p-3 font-mono text-xs">#{inq.id}</td>
                  <td className="p-3">
                    <div className="font-medium text-slate-900">{inq.service_title}</div>
                    <div className="text-xs text-slate-500">{inq.business_name}</div>
                  </td>
                  <td className="p-3 text-xs">
                    <div>{inq.student_name}</div>
                    <div className="text-slate-500">{inq.student_email}</div>
                  </td>
                  <td className="p-3 text-xs capitalize">{inq.request_type}</td>
                  <td className="p-3 font-medium">${inq.quoted_price_usd}</td>
                  <td className="p-3 text-xs font-semibold">{inq.status}</td>
                  <td className="p-3 text-xs text-slate-500">
                    {new Date(inq.updated_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. REVIEW MODERATION */}
      {subTab === 'reviews' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Service &amp; Agency</th>
                <th className="p-3">Student</th>
                <th className="p-3">Rating &amp; Text</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reviews.map((rev) => (
                <tr key={rev.id}>
                  <td className="p-3 text-xs">
                    <div className="font-semibold text-slate-900">{rev.service_title}</div>
                    <div className="text-slate-500">{rev.business_name}</div>
                  </td>
                  <td className="p-3 text-xs">{rev.student_name}</td>
                  <td className="p-3 text-xs">
                    <div className="font-semibold text-amber-600">{'★'.repeat(rev.rating)} ({rev.rating}/5)</div>
                    <div className="text-slate-700">{rev.review_text || '—'}</div>
                  </td>
                  <td className="p-3 text-xs capitalize font-semibold">{rev.moderation_status}</td>
                  <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => moderateReview(rev.id, 'visible')}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs cursor-pointer"
                    >
                      Visible
                    </button>
                    <button
                      type="button"
                      onClick={() => moderateReview(rev.id, 'hidden')}
                      className="px-2.5 py-1 rounded bg-amber-600 text-white text-xs cursor-pointer"
                    >
                      Hide
                    </button>
                    <button
                      type="button"
                      onClick={() => moderateReview(rev.id, 'removed')}
                      className="px-2.5 py-1 rounded bg-red-600 text-white text-xs cursor-pointer"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 5. COMMISSION RATE & INVOICES */}
      {subTab === 'billing' && (
        <div className="space-y-4">
          <form onSubmit={saveCommissionRate} className="bg-white p-5 rounded-xl border border-slate-200 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Platform Referral Commission Rate (%)
              </label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={commissionRate}
                onChange={(e) => setCommissionRate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm w-40"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
            >
              Update Commission Rate
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {['', 'Pending', 'Paid', 'Cancelled'].map((st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => setInvoiceFilter(st)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  invoiceFilter === st ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {st || 'All Invoices'}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">Invoice #</th>
                  <th className="p-3">Agency &amp; Service</th>
                  <th className="p-3">Booking</th>
                  <th className="p-3">Rate</th>
                  <th className="p-3">Commission</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="p-3 font-mono text-xs font-semibold">{inv.invoice_number}</td>
                    <td className="p-3 text-xs">
                      <div className="font-semibold text-slate-900">{inv.business_name}</div>
                      <div className="text-slate-500">{inv.service_title} ({inv.student_name})</div>
                    </td>
                    <td className="p-3">${inv.booking_amount.toFixed(2)}</td>
                    <td className="p-3">{inv.commission_rate}%</td>
                    <td className="p-3 font-semibold">${inv.commission_amount.toFixed(2)}</td>
                    <td className="p-3 text-xs font-semibold">{inv.status}</td>
                    <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => updateInvoiceStatus(inv.id, 'Paid')}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs cursor-pointer"
                      >
                        Mark Paid
                      </button>
                      <button
                        type="button"
                        onClick={() => updateInvoiceStatus(inv.id, 'Pending')}
                        className="px-2.5 py-1 rounded border border-slate-300 text-xs cursor-pointer"
                      >
                        Pending
                      </button>
                      <button
                        type="button"
                        onClick={() => updateInvoiceStatus(inv.id, 'Cancelled')}
                        className="px-2.5 py-1 rounded bg-red-600 text-white text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
