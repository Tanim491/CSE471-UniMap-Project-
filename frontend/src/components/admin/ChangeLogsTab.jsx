import { useEffect, useState } from 'react'
import api from '../../api/client'

export default function ChangeLogsTab() {
  const [logs, setLogs] = useState([])

  useEffect(() => {
    api.get('/api/admin/change-logs').then((res) => setLogs(res.data))
  }, [])

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
          <tr>
            <th className="p-3">Time</th>
            <th className="p-3">Entity</th>
            <th className="p-3">Field Changed</th>
            <th className="p-3">Old Value</th>
            <th className="p-3">New Value</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {logs.length === 0 ? (
            <tr>
              <td colSpan={5} className="p-6 text-center text-slate-500">
                No logged changes yet. Edit a program deadline/fee or publish a policy change to generate audit entries.
              </td>
            </tr>
          ) : (
            logs.map((log) => (
              <tr key={log.id}>
                <td className="p-3 text-slate-500 whitespace-nowrap">{new Date(log.created_at).toLocaleString()}</td>
                <td className="p-3 font-medium">{log.entity_type} #{log.entity_id}</td>
                <td className="p-3 font-mono text-indigo-700">{log.field_changed}</td>
                <td className="p-3 text-red-600">{log.old_value ?? '—'}</td>
                <td className="p-3 text-emerald-700">{log.new_value ?? '—'}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
