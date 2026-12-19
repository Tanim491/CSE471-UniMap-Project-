import { useEffect, useState } from 'react'
import api from '../../api/client'

const ENTITIES = {
  countries: {
    label: 'Countries',
    endpoint: '/api/admin/countries',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'iso_code', label: 'ISO Code', type: 'text', required: true },
      { key: 'currency', label: 'Currency', type: 'text', required: true },
      { key: 'language', label: 'Language', type: 'text' },
      { key: 'capital', label: 'Capital', type: 'text' },
    ],
  },
  cities: {
    label: 'Cities',
    endpoint: '/api/admin/cities',
    fields: [
      { key: 'country_id', label: 'Country ID', type: 'number', required: true },
      { key: 'name', label: 'City Name', type: 'text', required: true },
      { key: 'monthly_rent', label: 'Monthly Rent', type: 'number' },
      { key: 'monthly_food', label: 'Monthly Food', type: 'number' },
      { key: 'monthly_transport', label: 'Transport', type: 'number' },
      { key: 'health_insurance', label: 'Health Insurance', type: 'number' },
      { key: 'misc_cost', label: 'Misc Cost', type: 'number' },
    ],
  },
  universities: {
    label: 'Universities',
    endpoint: '/api/admin/universities',
    fields: [
      { key: 'name', label: 'University Name', type: 'text', required: true },
      { key: 'country_id', label: 'Country ID', type: 'number', required: true },
      { key: 'city_id', label: 'City ID', type: 'number' },
      { key: 'website', label: 'Website', type: 'text' },
      { key: 'ranking', label: 'QS/World Ranking', type: 'number' },
    ],
  },
  programs: {
    label: 'Programs (Alert-Tracked)',
    endpoint: '/api/admin/programs',
    fields: [
      { key: 'university_id', label: 'University ID', type: 'number', required: true },
      { key: 'name', label: 'Program Name', type: 'text', required: true },
      { key: 'degree_level', label: 'Degree Level', type: 'text', required: true },
      { key: 'field', label: 'Field', type: 'text', required: true },
      { key: 'tuition_fee', label: 'Tuition Fee', type: 'number' },
      { key: 'application_fee', label: 'Application Fee', type: 'number' },
      { key: 'deadline', label: 'Deadline (YYYY-MM-DD)', type: 'text' },
      { key: 'requirements', label: 'Requirements', type: 'text' },
      { key: 'language', label: 'Language', type: 'text' },
    ],
  },
  scholarships: {
    label: 'Scholarships (Alert-Tracked)',
    endpoint: '/api/admin/scholarships',
    fields: [
      { key: 'country_id', label: 'Country ID', type: 'number', required: true },
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'degree_level', label: 'Degree Level', type: 'text', required: true },
      { key: 'amount', label: 'Amount', type: 'number' },
      { key: 'deadline', label: 'Deadline (YYYY-MM-DD)', type: 'text' },
      { key: 'eligibility_criteria', label: 'Eligibility', type: 'text' },
      { key: 'is_combinable', label: 'Combinable', type: 'checkbox' },
    ],
  },
  visa_rules: {
    label: 'Visa Rules (Alert-Tracked)',
    endpoint: '/api/admin/visa-rules',
    fields: [
      { key: 'country_id', label: 'Country ID', type: 'number', required: true },
      { key: 'nationality', label: 'Nationality', type: 'text', required: true },
      { key: 'visa_type', label: 'Visa Type', type: 'text', required: true },
      { key: 'processing_time', label: 'Processing Time', type: 'text' },
      { key: 'required_documents', label: 'Required Documents', type: 'text' },
      { key: 'part_time_work_rules', label: 'Part-Time Work Rules', type: 'text' },
      { key: 'post_study_work_rules', label: 'Post-Study Work Rules', type: 'text' },
      { key: 'official_source_url', label: 'Official Source URL', type: 'text' },
    ],
  },
  proof_of_funds: {
    label: 'Proof of Funds (Alert-Tracked)',
    endpoint: '/api/admin/proof-of-funds',
    fields: [
      { key: 'country_id', label: 'Country ID', type: 'number', required: true },
      { key: 'min_funds_amount', label: 'Min Funds Amount', type: 'number', required: true },
      { key: 'currency', label: 'Currency', type: 'text', required: true },
      { key: 'holding_period_months', label: 'Holding Period (Months)', type: 'number', default: 0 },
      { key: 'accepted_sponsors', label: 'Accepted Sponsors', type: 'text' },
      { key: 'blocked_account_required', label: 'Blocked Account Required', type: 'checkbox' },
      { key: 'loan_accepted', label: 'Loan Accepted', type: 'checkbox', default: true },
      { key: 'depreciation_buffer_percent', label: 'Depreciation Buffer %', type: 'number', default: 5 },
      { key: 'official_source_url', label: 'Official Source URL', type: 'text' },
    ],
  },
}

export default function ReferenceDataTab() {
  const [entityKey, setEntityKey] = useState('programs')
  const [items, setItems] = useState([])
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState({})
  const [message, setMessage] = useState('')
  const [syncing, setSyncing] = useState(false)

  const syncAllDeadlines = async () => {
    setSyncing(true)
    try {
      const res = await api.post('/api/admin/programs/sync-live-deadlines')
      await load('programs')
      setMessage(
        `Synced ${res.data.checked} program(s) automatically from live sources: ${res.data.updated} deadline(s) updated & ${res.data.roadmaps_adjusted} student roadmap(s) adjusted.`
      )
    } finally {
      setSyncing(false)
    }
  }

  const config = ENTITIES[entityKey]

  const resetForm = (key = entityKey) => {
    const initial = {}
    ENTITIES[key].fields.forEach((f) => {
      if (f.type === 'checkbox') initial[f.key] = Boolean(f.default)
      else initial[f.key] = f.default ?? ''
    })
    setForm(initial)
    setEditingId(null)
  }

  const load = async (key = entityKey) => {
    const res = await api.get(ENTITIES[key].endpoint)
    setItems(res.data)
  }

  useEffect(() => {
    resetForm(entityKey)
    load(entityKey)
    setMessage('')
  }, [entityKey])

  const buildPayload = () => {
    const payload = {}
    config.fields.forEach((f) => {
      const val = form[f.key]
      if (f.type === 'number') {
        if (val === '' || val === null || val === undefined) {
          payload[f.key] = f.default !== undefined ? f.default : (f.required ? 0 : null)
        } else {
          payload[f.key] = Number(val)
        }
      } else if (f.type === 'checkbox') {
        payload[f.key] = Boolean(val)
      } else {
        payload[f.key] = val === '' ? null : val
      }
    })
    return payload
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const payload = buildPayload()
    if (editingId) {
      await api.put(`${config.endpoint}/${editingId}`, payload)
      setMessage('Record updated! last_verified_at refreshed and any deadline/fee/requirement changes logged & alerted.')
    } else {
      await api.post(config.endpoint, payload)
      setMessage('New record created with last_verified_at timestamp.')
    }
    resetForm()
    load()
  }

  const startEdit = (item) => {
    const next = {}
    config.fields.forEach((f) => {
      next[f.key] = item[f.key] ?? (f.type === 'checkbox' ? false : '')
    })
    setForm(next)
    setEditingId(item.id)
    setMessage('')
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this record?')) return
    await api.delete(`${config.endpoint}/${id}`)
    load()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {Object.entries(ENTITIES).map(([k, cfg]) => (
            <button
              key={k}
              onClick={() => setEntityKey(k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                entityKey === k ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {cfg.label}
            </button>
          ))}
        </div>

        {entityKey === 'programs' && (
          <button
            type="button"
            onClick={syncAllDeadlines}
            disabled={syncing}
            className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {syncing ? 'Syncing Live Deadlines...' : 'Sync All Deadlines Live'}
          </button>
        )}
      </div>

      {message && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {message}
        </div>
      )}

      {/* Create / Edit Form */}
      <form onSubmit={handleSubmit} className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">
            {editingId ? `Edit ${config.label} #${editingId}` : `Add New ${config.label}`}
          </h3>
          {editingId && (
            <button type="button" onClick={() => resetForm()} className="text-xs text-slate-500 underline cursor-pointer">
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {config.fields.map((f) => (
            <div key={f.key} className={f.type === 'checkbox' ? 'flex items-center gap-2 pt-5' : ''}>
              {f.type === 'checkbox' ? (
                <>
                  <input
                    type="checkbox"
                    checked={Boolean(form[f.key])}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })}
                  />
                  <label className="text-xs font-medium text-slate-700">{f.label}</label>
                </>
              ) : (
                <>
                  <label className="block text-xs font-medium text-slate-600 mb-1">{f.label}</label>
                  <input
                    type={f.type}
                    step="any"
                    required={f.required}
                    value={form[f.key] ?? ''}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                  />
                </>
              )}
            </div>
          ))}
        </div>

        <button className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer">
          {editingId ? 'Save & Trigger Alerts' : 'Create Record'}
        </button>
      </form>

      {/* Records Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
            <tr>
              <th className="p-3">ID</th>
              {config.fields.slice(0, 5).map((f) => (
                <th key={f.key} className="p-3">{f.label}</th>
              ))}
              <th className="p-3">Last Verified</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="p-3 font-mono text-slate-500">#{item.id}</td>
                {config.fields.slice(0, 5).map((f) => (
                  <td key={f.key} className="p-3 max-w-[200px] truncate">
                    {String(item[f.key] ?? '—')}
                  </td>
                ))}
                <td className="p-3 text-slate-500">
                  {new Date(item.last_verified_at).toLocaleDateString()}
                </td>
                <td className="p-3 text-right space-x-2 whitespace-nowrap">
                  <button
                    onClick={() => startEdit(item)}
                    className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="px-2.5 py-1 rounded bg-red-50 hover:bg-red-100 text-red-700 font-medium cursor-pointer"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
