import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'
import StudentPageShell from '../../components/StudentPageShell'
import MentorMatching from '../../components/MentorMatching'

export default function StudentMentorsPage() {
  const [countries, setCountries] = useState([])

  useEffect(() => {
    api.get('/api/student/countries')
      .then((res) => setCountries(res.data))
      .catch(() => {})
  }, [])

  return (
    <StudentPageShell
      title="Student & Alumni Mentor Matching"
      subtitle="Connect for free 1-on-1 chats with verified students and alumni, manage calendar invites, and rate finished sessions."
      actions={
        <Link
          to="/student/dashboard"
          className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700"
        >
          ← Back to Overview
        </Link>
      }
    >
      <section className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm">
        <MentorMatching countries={countries} />
      </section>
    </StudentPageShell>
  )
}
