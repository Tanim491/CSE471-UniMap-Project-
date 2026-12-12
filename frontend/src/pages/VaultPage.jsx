import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api/client'

const DOC_TYPES = [
  { value: 'transcript', label: 'Academic Transcript' },
  { value: 'test_score', label: 'Test Score (IELTS / TOEFL / GRE)' },
  { value: 'passport', label: 'Passport Copy' },
  { value: 'sop', label: 'Statement of Purpose (SOP)' },
  { value: 'cv', label: 'CV / Resume' },
  { value: 'recommendation_letter', label: 'Recommendation Letter (Self-Uploaded)' },
  { value: 'other', label: 'Other Document' },
]

function formatBytes(bytes) {
  if (!bytes) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export default function VaultPage() {
  const navigate = useNavigate()
  const [documents, setDocuments] = useState([])
  const [readinessList, setReadinessList] = useState([])
  const [selectedProgramId, setSelectedProgramId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [downloadingPkg, setDownloadingPkg] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const [docType, setDocType] = useState('transcript')
  const [title, setTitle] = useState('')
  const [testType, setTestType] = useState('IELTS')
  const [testDate, setTestDate] = useState('')
  const [file, setFile] = useState(null)

  const loadVault = async () => {
    setLoading(true)
    try {
      const [dRes, rRes] = await Promise.all([
        api.get('/api/student/vault/documents'),
        api.get('/api/student/vault/readiness'),
      ])
      setDocuments(dRes.data)
      setReadinessList(rRes.data)
      if (rRes.data.length && !selectedProgramId) {
        setSelectedProgramId(rRes.data[0].program_id)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadVault()
  }, [])

  const activeReadiness = useMemo(() => {
    if (!readinessList.length) return null
    return (
      readinessList.find((r) => r.program_id === selectedProgramId) ||
      readinessList[0]
    )
  }, [readinessList, selectedProgramId])

  const handleUpload = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    if (!file) {
      setError('Please choose a PDF, PNG, or JPG file first.')
      return
    }

    const formData = new FormData()
    formData.append('doc_type', docType)
    formData.append('title', title.trim())
    if (docType === 'test_score') {
      formData.append('test_type', testType)
      if (testDate) {
        formData.append('test_date', testDate)
      }
    }
    formData.append('file', file)

    setUploading(true)
    try {
      const res = await api.post('/api/student/vault/documents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setTitle('')
      setTestDate('')
      setFile(null)
      const fileInput = document.getElementById('vault-file-input')
      if (fileInput) fileInput.value = ''
      setNotice(
        `Uploaded "${res.data.original_filename}" — Legibility: ${res.data.legibility_status}.`
      )
      await loadVault()
    } catch (err) {
      setError(err.response?.data?.detail || 'Upload failed.')
    } finally {
      setUploading(false)
    }
  }

  const openSignedLink = async (docId) => {
    setError('')
    try {
      const res = await api.get(`/api/student/vault/documents/${docId}/signed-url`)
      window.open(res.data.signed_url, '_blank', 'noopener,noreferrer')
      setNotice(
        `Opened temporary signed link (expires in ${res.data.expires_in_seconds}s).`
      )
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not generate signed link.')
    }
  }

  const toggleSharing = async (doc) => {
    await api.patch(`/api/student/vault/documents/${doc.id}/sharing`, {
      is_shared: !doc.is_shared,
    })
    setNotice(
      !doc.is_shared
        ? `"${doc.title}" marked as shared.`
        : `"${doc.title}" set back to private.`
    )
    await loadVault()
  }

  const deleteDocument = async (docId) => {
    await api.delete(`/api/student/vault/documents/${docId}`)
    setNotice('Document removed from your private vault.')
    await loadVault()
  }

  const downloadPackage = async (program) => {
    setDownloadingPkg(true)
    setError('')
    try {
      const res = await api.get(`/api/student/vault/package/${program.program_id}.zip`, {
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(
        new Blob([res.data], { type: 'application/zip' })
      )
      const link = document.createElement('a')
      link.href = url
      const safeName = `${program.university_name}_${program.program_name}_Package.zip`.replace(
        /\s+/g,
        '_'
      )
      link.setAttribute('download', safeName)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      setNotice(`Downloaded ready-to-submit package for ${program.program_name}.`)
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to build application package.')
    } finally {
      setDownloadingPkg(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-neutral-950 text-white py-10 px-4">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Centralized Application Vault
            </h1>
            <p className="text-sm text-neutral-400 mt-1">
              Upload documents once to private storage with automated checks, track per-program readiness, and build formatted submission packages.
            </p>
          </div>
          <button
            onClick={() => navigate('/student/shortlist')}
            className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-medium text-neutral-200 cursor-pointer shrink-0"
          >
            Back to Shortlist
          </button>
        </div>

        {notice && (
          <div className="px-4 py-2.5 rounded-lg bg-emerald-950/70 border border-emerald-700 text-emerald-200 text-xs flex justify-between items-center">
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="font-bold cursor-pointer">
              ×
            </button>
          </div>
        )}

        {error && (
          <div className="px-4 py-2.5 rounded-lg bg-rose-950/70 border border-rose-700 text-rose-200 text-xs flex justify-between items-center">
            <span>{error}</span>
            <button onClick={() => setError('')} className="font-bold cursor-pointer">
              ×
            </button>
          </div>
        )}

        {/* Top Grid: Upload Form + Private Vault List */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Upload Document Form */}
          <form
            onSubmit={handleUpload}
            className="rounded-2xl border border-neutral-800 bg-neutral-900/90 p-5 space-y-4 h-fit"
          >
            <div>
              <h2 className="text-base font-semibold text-white">
                Upload Document
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Automated type, size, legibility, and test-validity checks run on upload.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1">
                Document Category
              </label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-700 text-xs text-white"
              >
                {DOC_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1">
                Label / Title (optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., BSc Official Transcript"
                className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-700 text-xs text-white"
              />
            </div>

            {docType === 'test_score' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">
                    Test Type
                  </label>
                  <select
                    value={testType}
                    onChange={(e) => setTestType(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-neutral-950 border border-neutral-700 text-xs text-white"
                  >
                    <option value="IELTS">IELTS</option>
                    <option value="TOEFL">TOEFL</option>
                    <option value="PTE">PTE</option>
                    <option value="DUOLINGO">Duolingo</option>
                    <option value="GRE">GRE</option>
                    <option value="GMAT">GMAT</option>
                    <option value="SAT">SAT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">
                    Test Date
                  </label>
                  <input
                    type="date"
                    value={testDate}
                    onChange={(e) => setTestDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-neutral-950 border border-neutral-700 text-xs text-white [color-scheme:dark]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1">
                File (PDF, PNG, JPG — max 10 MB)
              </label>
              <input
                id="vault-file-input"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-neutral-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-neutral-800 file:text-white hover:file:bg-neutral-700 cursor-pointer"
              />
            </div>

            <button
              type="submit"
              disabled={uploading}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {uploading ? 'Checking & Uploading...' : 'Upload to Private Vault'}
            </button>
          </form>

          {/* Private Vault Documents */}
          <div className="lg:col-span-2 rounded-2xl border border-neutral-800 bg-neutral-900/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                My Vault Documents ({documents.length})
              </h2>
              <span className="text-[11px] px-2.5 py-1 rounded-full bg-neutral-800 text-neutral-300">
                Private by default • Signed links only
              </span>
            </div>

            {loading ? (
              <p className="text-xs text-neutral-400 py-8 text-center">
                Loading vault...
              </p>
            ) : documents.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-neutral-700 text-center text-xs text-neutral-400">
                No documents uploaded yet. Upload your transcript, test score, passport, or SOP on the left to tick off your program checklists.
              </div>
            ) : (
              <div className="space-y-3">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 rounded-xl bg-neutral-950/90 border border-neutral-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-white truncate">
                          {doc.title}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800 uppercase">
                          {doc.doc_type.replace('_', ' ')}
                        </span>
                        <span className="text-[11px] text-neutral-400">
                          .{doc.file_extension} • {formatBytes(doc.file_size_bytes)}
                          {doc.page_count ? ` • ${doc.page_count}p` : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            doc.legibility_status === 'passed'
                              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-800'
                              : doc.legibility_status === 'warning'
                              ? 'bg-amber-950/80 text-amber-300 border-amber-800'
                              : 'bg-rose-950/80 text-rose-300 border-rose-800'
                          }`}
                        >
                          Legibility: {doc.legibility_status}
                        </span>

                        {doc.doc_type === 'test_score' && (
                          <span
                            className={`px-2 py-0.5 rounded border ${
                              doc.validity_status === 'valid'
                                ? 'bg-emerald-950/80 text-emerald-300 border-emerald-800'
                                : doc.validity_status === 'expiring_soon'
                                ? 'bg-amber-950/80 text-amber-300 border-amber-800'
                                : doc.validity_status === 'expired'
                                ? 'bg-rose-950/80 text-rose-300 border-rose-800'
                                : 'bg-neutral-800 text-neutral-300 border-neutral-700'
                            }`}
                          >
                            Score: {doc.validity_status}
                          </span>
                        )}

                        <button
                          onClick={() => toggleSharing(doc)}
                          className={`px-2 py-0.5 rounded border cursor-pointer ${
                            doc.is_shared
                              ? 'bg-sky-950/80 text-sky-300 border-sky-700'
                              : 'bg-neutral-900 text-neutral-400 border-neutral-700 hover:text-white'
                          }`}
                        >
                          {doc.is_shared ? 'Shared (Click to lock)' : 'Private (Only you)'}
                        </button>
                      </div>

                      {(doc.legibility_note || doc.validity_note) && (
                        <p className="text-[11px] text-neutral-400">
                          {doc.legibility_note}
                          {doc.validity_note ? ` • ${doc.validity_note}` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => openSignedLink(doc.id)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-white cursor-pointer"
                      >
                        Signed Link
                      </button>
                      <button
                        onClick={() => deleteDocument(doc.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800 text-xs text-rose-300 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Program Readiness & Package Builder */}
        <section className="rounded-2xl border border-neutral-800 bg-neutral-900/90 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Program Checklists, Readiness &amp; Ready-to-Submit Package
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Uploaded documents tick off each shortlisted program&apos;s checklist and build a formatted ZIP package.
              </p>
            </div>
          </div>

          {readinessList.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-neutral-700 text-center text-xs text-neutral-400">
              Shortlist at least one program to calculate your document readiness score and generate a submission package.
            </div>
          ) : (
            <>
              {/* Program Selector Pills */}
              <div className="flex flex-wrap gap-2">
                {readinessList.map((prog) => {
                  const isActive = activeReadiness?.program_id === prog.program_id
                  return (
                    <button
                      key={prog.program_id}
                      onClick={() => setSelectedProgramId(prog.program_id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer transition flex items-center gap-2 ${
                        isActive
                          ? 'bg-blue-600 text-white'
                          : 'bg-neutral-950 border border-neutral-800 text-neutral-300 hover:border-neutral-700'
                      }`}
                    >
                      <span>
                        {prog.university_name} — {prog.program_name}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                          isActive ? 'bg-blue-800 text-white' : 'bg-neutral-800 text-emerald-300'
                        }`}
                      >
                        {prog.readiness_score}%
                      </span>
                    </button>
                  )
                })}
              </div>

              {activeReadiness && (
                <div className="space-y-4">
                  {/* Readiness Bar + Package Download Button */}
                  <div className="p-4 rounded-xl bg-neutral-950/90 border border-neutral-800 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-white">
                          Readiness Score: {activeReadiness.readiness_score}% (
                          {activeReadiness.completed_required} of{' '}
                          {activeReadiness.total_required} required documents)
                        </span>
                        <span className="text-neutral-400">
                          Deadline: {activeReadiness.deadline || 'TBA'}
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-neutral-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${activeReadiness.readiness_score}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-3 text-[11px]">
                        <span className="text-sky-300">
                          Auto-fixes ready: {activeReadiness.auto_fix_count}
                        </span>
                        <span
                          className={
                            activeReadiness.warning_count > 0
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }
                        >
                          Unfixable warnings: {activeReadiness.warning_count}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => downloadPackage(activeReadiness)}
                      disabled={downloadingPkg}
                      className="px-5 py-3 rounded-xl bg-neutral-100 hover:bg-white text-neutral-950 text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {downloadingPkg
                        ? 'Building Package...'
                        : 'Download Ready-to-Submit Package (.zip)'}
                    </button>
                  </div>

                  {/* Checklist Items */}
                  <div className="space-y-2.5">
                    {activeReadiness.checklist.map((item) => (
                      <div
                        key={item.rule_id}
                        className={`p-4 rounded-xl border ${
                          item.warnings.length > 0
                            ? 'bg-amber-950/20 border-amber-800/60'
                            : item.is_uploaded
                            ? 'bg-emerald-950/20 border-emerald-800/50'
                            : 'bg-neutral-950/90 border-neutral-800'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                item.is_uploaded
                                  ? 'bg-emerald-500 text-neutral-950'
                                  : 'border border-neutral-600 text-neutral-500'
                              }`}
                            >
                              {item.is_uploaded ? '✓' : ''}
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-white">
                                {item.title}{' '}
                                <span className="text-[11px] font-normal text-neutral-400">
                                  ({item.is_required ? 'Required' : 'Optional'})
                                </span>
                              </p>
                              <p className="text-[11px] text-neutral-400">
                                Rule: {item.allowed_format.toUpperCase()} • Max {item.max_size_mb} MB
                                {item.max_pages ? ` • Max ${item.max_pages} pages` : ''} • Naming:{' '}
                                <code>{item.naming_pattern}</code>
                              </p>
                            </div>
                          </div>

                          {item.target_filename && (
                            <span className="text-[11px] px-2.5 py-1 rounded bg-neutral-900 border border-neutral-700 text-neutral-200 shrink-0">
                              Packaged as: {item.target_filename}
                            </span>
                          )}
                        </div>

                        {item.auto_fix_notes.length > 0 && (
                          <div className="mt-2 pl-8 space-y-0.5">
                            {item.auto_fix_notes.map((note, idx) => (
                              <p key={idx} className="text-[11px] text-sky-300">
                                • Auto-fix: {note}
                              </p>
                            ))}
                          </div>
                        )}

                        {item.warnings.length > 0 && (
                          <div className="mt-2 pl-8 space-y-0.5">
                            {item.warnings.map((w, idx) => (
                              <p key={idx} className="text-[11px] text-amber-300">
                                ⚠ Warning: {w}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
