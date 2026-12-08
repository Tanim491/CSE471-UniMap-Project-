
import { useEffect, useState } from 'react'
import api from '../api/client'

export default function UniversityComparison() {
  const [universities, setUniversities] = useState([])
  const [selectedIds, setSelectedIds] = useState([])
  const [comparison, setComparison] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const loadUniversities = async () => {
      try {
        const response = await api.get('/api/student/universities')
        setUniversities(response.data)
      } catch (err) {
        setError('Could not load universities.')
      }
    }

    loadUniversities()
  }, [])

  const handleSelection = (id) => {
    setError('')
    setComparison([])

    setSelectedIds((previous) => {
      if (previous.includes(id)) {
        return previous.filter((item) => item !== id)
      }

      if (previous.length >= 4) {
        setError('You can compare a maximum of 4 universities.')
        return previous
      }

      return [...previous, id]
    })
  }

  const compareUniversities = async () => {
    if (selectedIds.length < 2) {
      setError('Please select at least 2 universities.')
      return
    }

    setLoading(true)
    setError('')
    setComparison([])

    try {
      const response = await api.get('/api/student/universities/compare', {
        params: {
          university_ids: selectedIds
        },
        paramsSerializer: {
          indexes: null
        }
      })

      setComparison(response.data)
    } catch (error) {
      console.error('Comparison error:', error)

      const detail = error.response?.data?.detail

      if (Array.isArray(detail)) {
        setError(detail.map(item => item.msg).join(', '))
      } else {
        setError(
          typeof detail === 'string'
            ? detail
            : 'Failed to compare universities.'
        )
      }
    } finally {
      setLoading(false)
    }
  }

  const clearSelection = () => {
    setSelectedIds([])
    setComparison([])
    setError('')
  }

  const formatValue = (value) => {
    return value ?? 'Not available'
  }

  const formatMoney = (value, currency) => {
    if (value === null || value === undefined) {
      return 'Not available'
    }

    return `${value} ${currency || ''}`.trim()
  }

  return (
    <div className="space-y-5">

      {/* Heading */}
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          Compare Universities
        </h2>

        <p className="text-sm text-slate-500 mt-1">
          Select 2 to 4 universities to compare their details,
          programs, costs and scholarships.
        </p>
      </div>

      {/* University Selection */}
      <div className="grid sm:grid-cols-2 gap-3">
        {universities.map((university) => (
          <label
            key={university.id}
            className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${
              selectedIds.includes(university.id)
                ? 'border-indigo-500 bg-indigo-50'
                : 'border-slate-200'
            }`}
          >
            <input
              type="checkbox"
              checked={selectedIds.includes(university.id)}
              onChange={() => handleSelection(university.id)}
              className="mt-1 accent-indigo-600"
            />

            <div>
              <p className="font-medium text-slate-900">
                {university.name}
              </p>

              <p className="text-sm text-slate-500">
                Ranking: {formatValue(university.ranking)}
              </p>
            </div>
          </label>
        ))}
      </div>

      <p className="text-sm text-slate-500">
        {selectedIds.length} of 4 universities selected
      </p>

      {/* Buttons */}
      <div className="flex flex-wrap gap-3">
        <button
          onClick={compareUniversities}
          disabled={loading || selectedIds.length < 2}
          className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? 'Comparing...' : 'Compare Selected'}
        </button>

        <button
          onClick={clearSelection}
          className="px-5 py-2.5 border border-slate-300 rounded-lg hover:bg-slate-50"
        >
          Clear Selection
        </button>
      </div>

      {error && (
        <p className="text-sm text-red-600">{error}</p>
      )}

      {/* Comparison Results */}
      {comparison.length > 0 && (
        <div className="space-y-4">

          <h3 className="font-semibold text-slate-900">
            Comparison Results
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">

              <thead>
                <tr className="bg-slate-100">
                  <th className="p-3 text-left border">Details</th>

                  {comparison.map((university) => (
                    <th
                      key={university.id}
                      className="p-3 text-left border min-w-56"
                    >
                      {university.name}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>

                {/* Country */}
                <tr>
                  <td className="p-3 border font-medium">Country</td>

                  {comparison.map((university) => (
                    <td key={university.id} className="p-3 border">
                      {formatValue(university.country?.name)}
                    </td>
                  ))}
                </tr>

                {/* City */}
                <tr>
                  <td className="p-3 border font-medium">City</td>

                  {comparison.map((university) => (
                    <td key={university.id} className="p-3 border">
                      {formatValue(university.city?.name)}
                    </td>
                  ))}
                </tr>

                {/* Currency */}
                <tr>
                  <td className="p-3 border font-medium">Currency</td>

                  {comparison.map((university) => (
                    <td key={university.id} className="p-3 border">
                      {formatValue(university.country?.currency)}
                    </td>
                  ))}
                </tr>

                {/* Ranking */}
                <tr>
                  <td className="p-3 border font-medium">Ranking</td>

                  {comparison.map((university) => (
                    <td key={university.id} className="p-3 border">
                      {formatValue(university.ranking)}
                    </td>
                  ))}
                </tr>

                {/* Website */}
                <tr>
                  <td className="p-3 border font-medium">Website</td>

                  {comparison.map((university) => (
                    <td key={university.id} className="p-3 border">
                      {university.website ? (
                        <a
                          href={university.website}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 hover:underline"
                        >
                          Visit website
                        </a>
                      ) : (
                        'Not available'
                      )}
                    </td>
                  ))}
                </tr>

                {/* Monthly Living Cost */}
                <tr>
                  <td className="p-3 border font-medium">
                    Estimated Monthly Living Cost
                  </td>

                  {comparison.map((university) => (
                    <td key={university.id} className="p-3 border">
                      {university.city ? (
                        formatMoney(
                          university.city.estimated_monthly_cost,
                          university.country?.currency
                        )
                      ) : (
                        'Not available'
                      )}
                    </td>
                  ))}
                </tr>

                {/* Living Cost Breakdown */}
                <tr>
                  <td className="p-3 border font-medium">
                    Living Cost Breakdown
                  </td>

                  {comparison.map((university) => (
                    <td key={university.id} className="p-3 border">
                      {university.city ? (
                        <div className="space-y-1">
                          <p>
                            Rent: {formatMoney(
                              university.city.monthly_rent,
                              university.country?.currency
                            )}
                          </p>

                          <p>
                            Food: {formatMoney(
                              university.city.monthly_food,
                              university.country?.currency
                            )}
                          </p>

                          <p>
                            Transport: {formatMoney(
                              university.city.monthly_transport,
                              university.country?.currency
                            )}
                          </p>

                          <p>
                            Insurance: {formatMoney(
                              university.city.health_insurance,
                              university.country?.currency
                            )}
                          </p>

                          <p>
                            Other: {formatMoney(
                              university.city.misc_cost,
                              university.country?.currency
                            )}
                          </p>
                        </div>
                      ) : (
                        'Not available'
                      )}
                    </td>
                  ))}
                </tr>

                {/* Programs */}
                <tr>
                  <td className="p-3 border font-medium">Programs</td>

                  {comparison.map((university) => (
                    <td key={university.id} className="p-3 border">
                      {university.programs?.length > 0 ? (
                        <div className="space-y-4">
                          {university.programs.map((program) => (
                            <div key={program.id}>
                              <p className="font-medium">
                                {program.name}
                              </p>

                              <p className="text-slate-500">
                                {program.degree_level} · {program.field}
                              </p>

                              <p>
                                Tuition: {formatMoney(
                                  program.tuition_fee,
                                  university.country?.currency
                                )}
                              </p>

                              <p>
                                Application fee: {formatMoney(
                                  program.application_fee,
                                  university.country?.currency
                                )}
                              </p>

                              <p>
                                Language: {formatValue(program.language)}
                              </p>

                              <p>
                                Deadline: {formatValue(program.deadline)}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        'No programs available'
                      )}
                    </td>
                  ))}
                </tr>

                {/* Scholarships */}
                <tr>
                  <td className="p-3 border font-medium">
                    Country-Level Scholarships
                  </td>

                  {comparison.map((university) => (
                    <td key={university.id} className="p-3 border">
                      {university.scholarships?.length > 0 ? (
                        <div className="space-y-4">
                          {university.scholarships.map((scholarship) => (
                            <div key={scholarship.id}>
                              <p className="font-medium">
                                {scholarship.name}
                              </p>

                              <p>
                                Degree: {formatValue(scholarship.degree_level)}
                              </p>

                              <p>
                                Amount: {formatMoney(
                                  scholarship.amount,
                                  university.country?.currency
                                )}
                              </p>

                              <p>
                                Deadline: {formatValue(scholarship.deadline)}
                              </p>

                              <p>
                                Combinable: {scholarship.is_combinable ? 'Yes' : 'No'}
                              </p>

                              <p className="text-slate-500">
                                {formatValue(scholarship.eligibility_criteria)}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        'No scholarships available'
                      )}
                    </td>
                  ))}
                </tr>

              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
