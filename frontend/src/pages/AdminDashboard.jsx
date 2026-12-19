import { useState } from 'react'
import MentorApprovalsTab from '../components/admin/MentorApprovalsTab'
import ReferenceDataTab from '../components/admin/ReferenceDataTab'
import ModerationTab from '../components/admin/ModerationTab'
import ChangeLogsTab from '../components/admin/ChangeLogsTab'
import VaultRulesTab from '../components/admin/VaultRulesTab'
import PartnerManagementTab from '../components/admin/PartnerManagementTab'

const TABS = [
  { id: 'mentors', label: 'Mentor Approvals' },
  { id: 'partners', label: 'Partner Marketplace' },
  { id: 'reference', label: 'Universities & Visa Data' },
  { id: 'vault_rules', label: 'Document Vault Rules' },
  { id: 'moderation', label: 'Moderation Queues' },
  { id: 'logs', label: 'Change Logs & Audit' },
]

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('mentors')

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Control Panel</h1>
        <p className="text-sm text-slate-500">
          Approve mentors, manage universities, programs, scholarships, costs &amp; visa rules, moderate community/policy queues, and audit student alerts.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium cursor-pointer ${
              activeTab === t.id
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'mentors' && <MentorApprovalsTab />}
      {activeTab === 'partners' && <PartnerManagementTab />}
      {activeTab === 'reference' && <ReferenceDataTab />}
      {activeTab === 'vault_rules' && <VaultRulesTab />}
      {activeTab === 'moderation' && <ModerationTab />}
      {activeTab === 'logs' && <ChangeLogsTab />}
    </div>
  )
}
