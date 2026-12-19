import { useNavigate } from 'react-router-dom'
import { useCompare } from '../../context/CompareContext'
import { shortUniName } from '../../hooks/useProgramCatalog'
import { CloseIcon, UniBadge } from './ui'

// Dark bar at the bottom of Discover (Figma 01): the picked programs,
// "+ Add one more", Clear and "Compare now →".
export default function CompareTray({ programs }) {
  const { ids, max, remove, clear } = useCompare()
  const navigate = useNavigate()
  if (!ids.length) return null

  const picked = ids.map((id) => programs.find((p) => p.id === id)).filter(Boolean)
  const empty = max - picked.length

  return (
    <div className="fixed inset-x-0 bottom-0 z-[1000] bg-ink text-white shadow-[0_-8px_30px_rgba(22,22,42,0.25)]">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-3 px-4 py-4 sm:px-6">
        <div className="mr-3">
          <p className="text-[15px] font-bold">Compare programs</p>
          <p className="text-[13px] text-white/60">
            {picked.length} of {max} slots used
          </p>
        </div>

        {picked.map((p) => (
          <div key={p.id} className="flex h-12 min-w-[150px] items-center gap-2.5 rounded-xl border border-white/15 bg-white/5 px-2.5" title={`${p.university.name} · ${p.name}`}>
            <UniBadge uni={p.university} size="xs" />
            <span className="min-w-0 leading-tight">
              <span className="block max-w-[130px] truncate text-sm font-semibold">{shortUniName(p.university.name, p.university.city)}</span>
              <span className="block max-w-[130px] truncate text-[11px] text-white/55">{p.name}</span>
            </span>
            <button type="button" onClick={() => remove(p.id)} className="ml-auto text-white/50 hover:text-white" aria-label="Remove">
              <CloseIcon size={14} />
            </button>
          </div>
        ))}

        {empty > 0 && (
          <div className="flex h-12 min-w-[150px] items-center justify-center rounded-xl border border-dashed border-white/30 px-4 text-sm text-white/70">
            + Add {picked.length ? 'one more' : 'a program'}
          </div>
        )}

        <div className="ml-auto flex items-center gap-3">
          <button type="button" onClick={clear} className="px-3 text-sm font-medium text-white/70 hover:text-white">
            Clear
          </button>
          <button
            type="button"
            disabled={picked.length < 2}
            onClick={() => navigate('/student/compare')}
            className="h-12 rounded-xl bg-brand-600 px-8 text-sm font-semibold hover:bg-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
            title={picked.length < 2 ? 'Pick at least 2 programs' : ''}
          >
            Compare now →
          </button>
        </div>
      </div>
    </div>
  )
}
