import { useState } from 'react'
import { Link } from 'react-router-dom'
import StudentPageShell from '../../components/StudentPageShell'
import ScholarshipFinder from '../../components/ScholarshipFinder'
import ScholarshipStacking from '../../components/ScholarshipStacking'

const TABS = [
  { id: 'finder', label: 'Eligibility Match Finder' },
  { id: 'stacking', label: 'Scholarship Stacking' },
]

export default function StudentScholarshipsPage() {
  const [activeTab, setActiveTab] = useState('finder')

  return (
    <StudentPageShell
      title="Scholarship Finder"
      subtitle="Check eligibility match scores by degree level, work experience, and academic record—or explore combinable funding stacks."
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
        {activeTab === 'finder' && <ScholarshipFinder />}
        {activeTab === 'stacking' && <ScholarshipStacking />}
      </section>
    </StudentPageShell>
  )
}
