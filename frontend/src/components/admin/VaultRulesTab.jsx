import { useEffect, useState } from 'react'
import api from '../../api/client'

export default function VaultRulesTab() {
  const [programs, setPrograms] = useState([])
  const [rules, setRules] = useState([])
  const [selectedProgramId, setSelectedProgramId] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({
    doc_type: 'transcript',
    title: 'Official Academic Transcript',
    is_required: true,
    allowed_format: 'pdf',
    max_size_mb: 5,
    max_pages: 6,
    naming_pattern: '{student}_Transcript',
  })

  const loadData = async (progId = selectedProgramId) => {
    const [pRes, rRes] = await Promise.all([
      api.get('/api/admin/programs'),
      api.get('/api/admin/document-rules', {
        params: progId ? { program_id: progId } : {},
      }),
    ])
    setPrograms(pRes.data)
    setRules(rRes.data)
    if (!progId && pRes.data.length) {
      setSelectedProgramId(String(pRes.data[0].id))
    }
  }

  useEffect(() => {
    loadData('')
  }, [])

  const handleProgramChange = (val) => {
    setSelectedProgramId(val)
    loadData(val)
  }

  const saveRule = async (e) => {
    e.preventDefault()
    if (!selectedProgramId) return
    await api.post('/api/admin/document-rules', {
      program_id: Number(selectedProgramId),
      doc_type: form.doc_type,
      title: form.title,
      is_required: form.is_required,
      allowed_format: form.allowed_format,
      max_size_mb: Number(form.max_size_mb),
      max_pages: form.max_pages ? Number(form.max_pages) : null,
      naming_pattern: form.naming_pattern,
    })
    setNotice('Program document formatting rule saved.')
    await loadData(selectedProgramId)
  }

  const deleteRule = async (ruleId) => {
    await api.delete(`/api/admin/document-rules/${ruleId}`)
    setNotice('Document rule deleted.')
    await loadData(selectedProgramId)
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="font-bold cursor-pointer">
            ×
          </button>
        </div>
      )}

      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Application Vault Formatting Rules
            </h2>
            <p className="text-xs text-slate-500">
              Configure per-program file types, size limits, page limits, and naming conventions used to package student applications.
            </p>
          </div>
          <select
            value={selectedProgramId}
            onChange={(e) => handleProgramChange(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm max-w-xs"
          >
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.degree_level})
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={saveRule} className="grid sm:grid-cols-3 gap-3 pt-2">
          <select
            value={form.doc_type}
            onChange={(e) => setForm({ ...form, doc_type: e.target.value })}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          >
            <option value="transcript">transcript</option>
            <option value="test_score">test_score</option>
            <option value="passport">passport</option>
            <option value="sop">sop</option>
            <option value="cv">cv</option>
            <option value="recommendation_letter">recommendation_letter</option>
            <option value="other">other</option>
          </select>

          <input
            type="text"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Document Title"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />

          <input
            type="text"
            required
            value={form.allowed_format}
            onChange={(e) => setForm({ ...form, allowed_format: e.target.value })}
            placeholder="Allowed formats (e.g. pdf or pdf,jpg)"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />

          <input
            type="number"
            step="0.5"
            min="0.5"
            value={form.max_size_mb}
            onChange={(e) => setForm({ ...form, max_size_mb: e.target.value })}
            placeholder="Max Size (MB)"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />

          <input
            type="number"
            min="1"
            value={form.max_pages}
            onChange={(e) => setForm({ ...form, max_pages: e.target.value })}
            placeholder="Max Pages (optional)"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />

          <input
            type="text"
            required
            value={form.naming_pattern}
            onChange={(e) => setForm({ ...form, naming_pattern: e.target.value })}
            placeholder="Naming ({student}_{doc_type})"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.is_required}
              onChange={(e) => setForm({ ...form, is_required: e.target.checked })}
            />
            Required for checklist
          </label>

          <div className="sm:col-span-2 flex justify-end">
            <button className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium cursor-pointer">
              Save / Update Rule
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <h3 className="font-semibold text-slate-900 text-sm">
          Active Rules ({rules.length})
        </h3>
        {rules.length === 0 ? (
          <p className="text-xs text-slate-500">
            No custom rules saved yet for this program (default Vault rules apply automatically until customized).
          </p>
        ) : (
          <div className="space-y-2">
            {rules.map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-4 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {r.title} ({r.doc_type}) — {r.is_required ? 'Required' : 'Optional'}
                  </p>
                  <p className="text-slate-500">
                    {r.program_name} • Format: {r.allowed_format} • Max {r.max_size_mb} MB
                    {r.max_pages ? ` • Max ${r.max_pages} pages` : ''} • Naming: {r.naming_pattern}
                  </p>
                </div>
                <button
                  onClick={() => deleteRule(r.id)}
                  className="text-rose-600 hover:underline font-medium cursor-pointer"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
