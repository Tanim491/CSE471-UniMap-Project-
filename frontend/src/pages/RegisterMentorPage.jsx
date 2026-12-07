import { useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/client'

export default function RegisterMentorPage() {
  const [form, setForm] = useState({
    name: '',
    university: '',
    program: '',
    graduation_year: 2026,
    institutional_email: '',
    password: '',
  })
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const res = await api.post('/api/auth/register/mentor', {
        ...form,
        graduation_year: Number(form.graduation_year),
      })
      setResult(res.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Mentor application failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-md mx-auto mt-12 bg-white p-8 rounded-2xl shadow-sm border border-slate-200">
      <h2 className="text-2xl font-bold text-slate-900 mb-1">Apply as a Mentor</h2>
      <p className="text-sm text-slate-500 mb-6">
        Current students and alumni can apply with an institutional email. Accounts activate after admin approval.
      </p>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {result ? (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 space-y-3">
          <p className="font-semibold">{result.message}</p>
          {result.dev_verification_link && (
            <div className="p-3 bg-white rounded-lg border border-emerald-200">
              <p className="text-xs text-slate-500 mb-1">Dev Mode Verification Link:</p>
              <a
                href={result.dev_verification_link}
                className="text-indigo-600 underline break-all font-medium"
              >
                Click here to verify institutional email
              </a>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {[
            { key: 'name', label: 'Full Name', type: 'text', placeholder: 'Prottoy Mondal' },
            { key: 'university', label: 'University', type: 'text', placeholder: 'Technical University of Munich' },
            { key: 'program', label: 'Program / Major', type: 'text', placeholder: 'MSc Informatics' },
            { key: 'graduation_year', label: 'Graduation Year', type: 'number', placeholder: '2026' },
            { key: 'institutional_email', label: 'Institutional Email', type: 'email', placeholder: 'you@university.edu' },
            { key: 'password', label: 'Password', type: 'password', placeholder: 'Min 6 characters' },
          ].map((field) => (
            <div key={field.key}>
              <label className="block text-sm font-medium text-slate-700 mb-1">{field.label}</label>
              <input
                type={field.type}
                required
                value={form[field.key]}
                onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                placeholder={field.placeholder}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
          ))}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Submit Mentor Application'}
          </button>
        </form>
      )}

      <p className="mt-5 text-sm text-center text-slate-600">
        Already approved?{' '}
        <Link to="/login" className="text-indigo-600 font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  )
}
