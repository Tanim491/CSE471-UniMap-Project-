
import { useEffect, useState } from 'react'
import api from '../api/client'

export default function ScholarshipFinder() {
  const [scholarships, setScholarships] = useState([])
  const [degreeLevel, setDegreeLevel] = useState('Masters')
  const [workExperience, setWorkExperience] = useState(0)
  const [strongAcademicRecord, setStrongAcademicRecord] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loadScholarships = async () => {
    setLoading(true)
    setError('')

    try {
      const response = await api.get('/api/student/scholarships', {
        params: {
          degree_level: degreeLevel || undefined,
          work_experience_years: workExperience,
          strong_academic_record: strongAcademicRecord,
        },
      })

      setScholarships(response.data)
    } catch (err) {
      setError('Could not load scholarships. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadScholarships()
  }, [degreeLevel, workExperience, strongAcademicRecord])

  const formatAmount = (amount, currency) =>
    `${Number(amount).toLocaleString()} ${currency || ''}`.trim()

  const isExpired = (deadline) => {
    if (!deadline) return false

    const date = new Date(deadline)
    if (Number.isNaN(date.getTime())) return false

    const today = new Date()
    today.setHours(0, 0, 0, 0)

    return date < today
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          Scholarship Finder
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Discover scholarships and check your eligibility match.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium mb-2">
            Degree Level
          </label>
          <select
            value={degreeLevel}
            onChange={(e) => setDegreeLevel(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-3"
          >
            <option value="">All Degree Levels</option>
            <option value="Bachelor">Bachelor</option>
            <option value="Masters">Master's</option>
            <option value="PhD">PhD</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">
            Work Experience (Years)
          </label>
          <input
            type="number"
            min="0"
            value={workExperience}
            onChange={(e) =>
              setWorkExperience(Math.max(0, Number(e.target.value)))
            }
            className="w-full border border-slate-300 rounded-lg p-3"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">
            Academic Record
          </label>
          <select
            value={strongAcademicRecord ? 'yes' : 'no'}
            onChange={(e) =>
              setStrongAcademicRecord(e.target.value === 'yes')
            }
            className="w-full border border-slate-300 rounded-lg p-3"
          >
            <option value="no">Not confirmed</option>
            <option value="yes">Strong academic record</option>
          </select>
        </div>
      </div>

      {loading && <p className="text-slate-500">Loading scholarships...</p>}
      {error && <p className="text-red-600">{error}</p>}

      {!loading && !error && scholarships.length === 0 && (
        <p className="text-slate-500">No scholarships found.</p>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {scholarships.map((scholarship) => (
          <div
            key={scholarship.id}
            className="border border-slate-200 rounded-xl p-5 space-y-3 bg-white shadow-sm"
          >
            <div className="flex justify-between items-start gap-3">
              <h3 className="font-semibold text-slate-900">
                {scholarship.name}
              </h3>
              <span className={`text-xs px-2 py-1 rounded-full ${
                scholarship.is_combinable
                  ? 'bg-green-100 text-green-700'
                  : 'bg-slate-100 text-slate-600'
              }`}>
                {scholarship.is_combinable ? 'Stackable' : 'Not stackable'}
              </span>
            </div>

            <p className="text-sm text-slate-500">
              {scholarship.country}
            </p>

            <p className="text-xl font-bold text-indigo-600">
              {formatAmount(scholarship.amount, scholarship.currency)}
            </p>

            <div className="text-sm space-y-1">
              <p><strong>Degree:</strong> {scholarship.degree_level}</p>
              <p><strong>Deadline:</strong> {scholarship.deadline || 'Not available'}</p>
              {isExpired(scholarship.deadline) && (
                <p className="text-red-600 font-medium">Deadline passed</p>
              )}
            </div>

            <div className="border-t pt-3">
              <p className="text-sm font-medium">Eligibility criteria</p>
              <p className="text-sm text-slate-600 mt-1">
                {scholarship.eligibility_criteria || 'Not specified'}
              </p>
            </div>

            <div className="bg-indigo-50 rounded-lg p-3">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium">
                  Eligibility Match Score
                </span>
                <span className="font-bold text-indigo-700">
                  {scholarship.match_score}%
                </span>
              </div>

              <div className="w-full bg-indigo-200 rounded-full h-2 mt-2">
                <div
                  className="bg-indigo-600 h-2 rounded-full"
                  style={{ width: `${scholarship.match_score}%` }}
                />
              </div>

              <p className="text-xs text-slate-600 mt-2">
                {scholarship.match_reason}
              </p>
            </div>
          </div>
        ))}
      </div>

      <p className="text-xs text-slate-500">
        Scores are preliminary estimates based on the information provided,
        not official scholarship eligibility decisions.
      </p>
    </div>
  )
}
