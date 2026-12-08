
import { useEffect, useState } from 'react'
import api from '../api/client'

export default function UniversitySearch() {
  const [universities, setUniversities] = useState([])
  const [countries, setCountries] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [filters, setFilters] = useState({
    keyword: '',
    country_id: '',
    degree_level: '',
    field: '',
    min_tuition: '',
    max_tuition: '',
    language: '',
  })

  useEffect(() => {
    const loadCountries = async () => {
      try {
        const response = await api.get('/api/student/countries')
        setCountries(response.data)
      } catch (err) {
        console.error('Could not load countries:', err)
      }
    }

    loadCountries()
  }, [])

  const handleChange = (e) => {
    setFilters({
      ...filters,
      [e.target.name]: e.target.value,
    })
  }

  const searchUniversities = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const params = {}

      Object.entries(filters).forEach(([key, value]) => {
        if (value.trim() !== '') {
          params[key] = value
        }
      })

     console.log('Search filters:', params)

    

   const response = await api.get('/api/student/universities', {
 params,
})


console.log('Search results:', response.data)

      setUniversities(response.data)
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Failed to search universities.'
      )
    } finally {
      setLoading(false)
    }
  }

  const resetFilters = async () => {
    const emptyFilters = {
      keyword: '',
      country_id: '',
      degree_level: '',
      field: '',
      min_tuition: '',
      max_tuition: '',
      language: '',
    }

    setFilters(emptyFilters)
    setLoading(true)
    setError('')

    try {
      const response = await api.get('/api/student/universities')
      setUniversities(response.data)
    } catch (err) {
      setError('Failed to load universities.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          Search Universities
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Find universities using different filters.
        </p>
      </div>

      <form onSubmit={searchUniversities} className="space-y-4">
        <input
          type="text"
          name="keyword"
          value={filters.keyword}
          onChange={handleChange}
          placeholder="Search university, program, or field..."
          className="w-full px-4 py-3 rounded-lg border border-slate-300 text-sm"
        />

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <select
            name="country_id"
            value={filters.country_id}
            onChange={handleChange}
            className="w-full px-3 py-3 rounded-lg border border-slate-300 text-sm"
          >
            <option value="">All Countries</option>
            {countries.map((country) => (
              <option key={country.id} value={country.id}>
                {country.name}
              </option>
            ))}
          </select>

          <select
            name="degree_level"
            value={filters.degree_level}
            onChange={handleChange}
            className="w-full px-3 py-3 rounded-lg border border-slate-300 text-sm"
          >
            <option value="">All Degree Levels</option>
            <option value="Bachelor">Bachelor</option>
            <option value="Masters">Master's</option>
            <option value="PhD">PhD</option>
          </select>

          <input
            type="text"
            name="field"
            value={filters.field}
            onChange={handleChange}
            placeholder="Field (e.g. Computer Science)"
            className="w-full px-3 py-3 rounded-lg border border-slate-300 text-sm"
          />

          <input
            type="number"
            name="min_tuition"
            value={filters.min_tuition}
            onChange={handleChange}
            placeholder="Minimum tuition"
            min="0"
            className="w-full px-3 py-3 rounded-lg border border-slate-300 text-sm"
          />

          <input
            type="number"
            name="max_tuition"
            value={filters.max_tuition}
            onChange={handleChange}
            placeholder="Maximum tuition"
            min="0"
            className="w-full px-3 py-3 rounded-lg border border-slate-300 text-sm"
          />

          <input
            type="text"
            name="language"
            value={filters.language}
            onChange={handleChange}
            placeholder="Language (e.g. English)"
            className="w-full px-3 py-3 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? 'Searching...' : 'Search Universities'}
          </button>

          <button
            type="button"
            onClick={resetFilters}
            className="px-5 py-2.5 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Reset Filters
          </button>
        </div>
      </form>

      {error && (
        <p className="text-sm text-red-600">{error}</p>
      )}

      <div>
        <p className="text-sm text-slate-500 mb-3">
          {universities.length} universities found
        </p>

        <div className="grid sm:grid-cols-2 gap-4">
          {universities.map((university) => (
            <div
              key={university.id}
              className="p-4 rounded-xl border border-slate-200"
            >
              <h3 className="font-semibold text-slate-900">
                {university.name}
              </h3>

              <p className="text-sm text-slate-500 mt-1">
                Ranking: {university.ranking ?? 'Not available'}
              </p>

              {university.website && (
                <a
                  href={university.website}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-indigo-600 hover:underline mt-2 inline-block"
                >
                  Visit website
                </a>
              )}
            </div>
          ))}

          {!loading && universities.length === 0 && (
            <p className="text-sm text-slate-500">
              No universities found. Try changing your filters.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
