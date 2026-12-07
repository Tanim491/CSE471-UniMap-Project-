import { useEffect, useState } from 'react'
import api from '../../api/client'

export default function ModerationTab() {
  const [policies, setPolicies] = useState([])
  const [tips, setTips] = useState([])
  const [outcomes, setOutcomes] = useState([])

  const load = async () => {
    const [p, t, o] = await Promise.all([
      api.get('/api/admin/policy-changes'),
      api.get('/api/admin/tips'),
      api.get('/api/admin/outcomes'),
    ])
    setPolicies(p.data)
    setTips(t.data)
    setOutcomes(o.data)
  }

  useEffect(() => {
    load()
  }, [])

  const reviewPolicy = async (id, status) => {
    await api.patch(`/api/admin/policy-changes/${id}/review`, { status })
    load()
  }

  const moderateTip = async (id, status) => {
    await api.patch(`/api/admin/tips/${id}/moderate`, { status })
    load()
  }

  const moderateOutcome = async (id, status) => {
    await api.patch(`/api/admin/outcomes/${id}/moderate`, { status })
    load()
  }

  return (
    <div className="space-y-8">
      {/* Detected Policy Changes */}
      <section className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
        <h3 className="font-semibold text-slate-900">Detected Policy Changes</h3>
        {policies.map((p) => (
          <div key={p.id} className="p-4 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm">{p.title}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-slate-100 capitalize">{p.status}</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">{p.summary}</p>
            </div>
            {p.status === 'pending' && (
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => reviewPolicy(p.id, 'published')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium cursor-pointer"
                >
                  Publish & Alert Students
                </button>
                <button
                  onClick={() => reviewPolicy(p.id, 'rejected')}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium cursor-pointer"
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        ))}
      </section>

      {/* Country Tips */}
      <section className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
        <h3 className="font-semibold text-slate-900">Student-Submitted Tips</h3>
        {tips.map((t) => (
          <div key={t.id} className="p-4 rounded-lg border border-slate-200 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-slate-800">{t.content}</p>
              <span className="text-xs text-slate-500">Country #{t.country_id} · Status: {t.status}</span>
            </div>
            {t.status === 'pending' && (
              <div className="flex gap-2 shrink-0">
                <button onClick={() => moderateTip(t.id, 'approved')} className="px-3 py-1 rounded bg-emerald-600 text-white text-xs cursor-pointer">
                  Approve
                </button>
                <button onClick={() => moderateTip(t.id, 'rejected')} className="px-3 py-1 rounded bg-red-600 text-white text-xs cursor-pointer">
                  Reject
                </button>
              </div>
            )}
          </div>
        ))}
      </section>

      {/* Admission Outcomes */}
      <section className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
        <h3 className="font-semibold text-slate-900">Admission Outcomes Moderation</h3>
        {outcomes.map((o) => (
          <div key={o.id} className="p-4 rounded-lg border border-slate-200 flex items-center justify-between gap-3">
            <div className="text-sm">
              <span className="font-medium">Program #{o.program_id}</span> · GPA: {o.gpa} · {o.test_score || 'No score'} ·{' '}
              <span className="capitalize font-semibold">{o.decision}</span> ({o.admission_year})
              <div className="text-xs text-slate-500">Moderation status: {o.status}</div>
            </div>
            {o.status === 'pending' && (
              <div className="flex gap-2 shrink-0">
                <button onClick={() => moderateOutcome(o.id, 'approved')} className="px-3 py-1 rounded bg-emerald-600 text-white text-xs cursor-pointer">
                  Approve
                </button>
                <button onClick={() => moderateOutcome(o.id, 'rejected')} className="px-3 py-1 rounded bg-red-600 text-white text-xs cursor-pointer">
                  Remove
                </button>
              </div>
            )}
          </div>
        ))}
      </section>
    </div>
  )
}
