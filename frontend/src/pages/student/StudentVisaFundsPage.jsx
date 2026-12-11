import { Link } from 'react-router-dom'
import StudentPageShell from '../../components/StudentPageShell'
import ProofOfFundsSimulator from '../../components/ProofOfFundsSimulator'

export default function StudentVisaFundsPage() {
  return (
    <StudentPageShell
      title="Visa Proof-of-Funds & Financial Risk Simulator"
      subtitle="Verify your funding sources against official destination visa rules with live exchange rates, depreciation buffers, and stress testing."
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
        <ProofOfFundsSimulator />
      </section>
    </StudentPageShell>
  )
}
