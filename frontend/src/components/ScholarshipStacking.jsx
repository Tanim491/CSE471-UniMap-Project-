
import { useEffect, useState } from 'react'
import api from '../api/client'

export default function ScholarshipStacking() {
  const [data, setData] = useState({
    total_combinations: 0,
    combinations: [],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const loadStackingOptions = async () => {
      try {
        const response = await api.get(
          '/api/student/scholarships/stacking'
        )
        setData(response.data)
      } catch (err) {
        setError('Could not load scholarship combinations.')
      } finally {
        setLoading(false)
      }
    }

    loadStackingOptions()
  }, [])

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          Scholarship Stacking
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Find combinable scholarships and estimate your total funding.
        </p>
      </div>

      {loading && (
        <p className="text-slate-500">Checking combinations...</p>
      )}

      {error && (
        <p className="text-red-600">{error}</p>
      )}

      {!loading && !error && data.combinations.length === 0 && (
        <div className="border border-dashed border-slate-300 rounded-xl p-6 text-center">
          <p className="font-medium text-slate-700">
            No scholarship combinations available yet.
          </p>
          <p className="text-sm text-slate-500 mt-2">
            Add at least two combinable scholarships from the same country
            to see potential funding combinations here.
          </p>
        </div>
      )}

      {!loading && !error && data.combinations.length > 0 && (
        <>
          <p className="text-sm text-slate-600">
            {data.total_combinations} possible combination(s) found.
          </p>

          <div className="grid md:grid-cols-2 gap-4">
            {data.combinations.map((combination, index) => (
              <div
                key={index}
                className="border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <p className="text-sm text-slate-500">
                  {combination.country}
                </p>

                <div className="space-y-2">
                  {combination.scholarships.map((scholarship) => (
                    <div
                      key={scholarship.id}
                      className="flex justify-between gap-3 text-sm"
                    >
                      <span className="text-slate-700">
                        {scholarship.name}
                      </span>
                      <span className="font-medium whitespace-nowrap">
                        {Number(scholarship.amount).toLocaleString()} {scholarship.currency}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="border-t pt-3">
                  <p className="text-sm text-slate-500">
                    Combined potential funding
                  </p>
                  <p className="text-xl font-bold text-indigo-600">
                    {Number(combination.total_amount).toLocaleString()} {combination.currency}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <p className="text-xs text-slate-500">
        These are potential combinations based on stored combinability
        information. Always verify official scholarship conditions.
      </p>
    </div>
  )
}
