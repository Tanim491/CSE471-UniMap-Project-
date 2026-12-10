import { useState } from 'react'
import { Link } from 'react-router-dom'
import StudentPageShell from '../../components/StudentPageShell'
import UniversitySearch from '../../components/UniversitySearch'
import UniversityMap from '../../components/UniversityMap'
import UniversityComparison from '../../components/UniversityComparison'

const TABS = [
  { id: 'search', label: 'University Search' },
  { id: 'map', label: 'Interactive Map' },
  { id: 'compare', label: 'Compare Universities' },
]

export default function StudentUniversitiesPage() {
  const [activeTab, setActiveTab] = useState('search')

  return (
    <StudentPageShell
      title="University Search & Exploration"
      subtitle="Filter institutions by country, degree, field, or tuition—then explore locations on the map or compare up to 4 universities."
      actions={
        <Link
          to="/student/dashboard"
          className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700"
        >
          ← Back to Overview
        </Link>
      }
    >
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm">
        {activeTab === 'search' && <UniversitySearch />}
        {activeTab === 'map' && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Explore Universities Map</h2>
            <UniversityMap />
          </div>
        )}
        {activeTab === 'compare' && <UniversityComparison />}
      </section>
    </StudentPageShell>
  )
}
