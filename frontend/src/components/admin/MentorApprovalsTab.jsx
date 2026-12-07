import { useEffect, useState } from 'react'
import api from '../../api/client'

export default function MentorApprovalsTab() {
  const [mentors, setMentors] = useState([])
  const [filter, setFilter] = useState('pending')

  const load = async () => {
    const res = await api.get('/api/admin/mentors', { params: filter ? { status: filter } : {} })
    setMentors(res.data)
  }

  useEffect(() => {
    load()
  }, [filter])

  const decide = async (id, decision) => {
    const review_note = decision === 'rejected' ? window.prompt('Optional rejection reason:') || '' : ''
    await api.patch(`/api/admin/mentors/${id}/decision`, { decision, review_note })
    load()
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {['pending', 'approved', 'rejected', ''].map((st) => (
          <button
            key={st || 'all'}
            onClick={() => setFilter(st)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
              filter === st ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {st || 'All'}
          </button>
        ))}
      </div>

      {mentors.length === 0 ? (
        <p className="text-sm text-slate-500 bg-white p-6 rounded-xl border border-slate-200">
          No mentor applications found for this filter.
        </p>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Applicant</th>
                <th className="p-3">University & Program</th>
                <th className="p-3">Email Verified</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mentors.map((m) => (
                <tr key={m.id}>
                  <td className="p-3">
                    <div className="font-medium text-slate-900">{m.name}</div>
                    <div className="text-xs text-slate-500">{m.institutional_email}</div>
                  </td>
                  <td className="p-3">
                    <div>{m.university}</div>
                    <div className="text-xs text-slate-500">{m.program} ({m.graduation_year})</div>
                  </td>
                  <td className="p-3">
                    <span className={`text-xs font-medium ${m.is_verified ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {m.is_verified ? 'Verified' : 'Unverified'}
                    </span>
                  </td>
                  <td className="p-3 capitalize font-medium">{m.mentor_status}</td>
                  <td className="p-3 text-right space-x-2">
                    <button
                      onClick={() => decide(m.id, 'approved')}
                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => decide(m.id, 'rejected')}
                      className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium cursor-pointer"
                    >
                      Reject
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
