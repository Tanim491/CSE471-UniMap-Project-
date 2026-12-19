import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import StudentPageShell from '../../components/StudentPageShell'
import { useCompare } from '../../context/CompareContext'
import { useProgramCatalog } from '../../hooks/useProgramCatalog'
import { CloseIcon, eur, localMoney, niceDate, Switch, UniBadge } from '../../components/discover/ui'

// Compare programs (Figma 03): up to 4 columns, best value in green,
// worst in red, "Show differences only", drag a column to reorder,
// Share (copy link) and Save comparison (kept in this browser).

// better: 'low' = smaller is better, 'high' = bigger is better, null = no colours
const ROWS = [
  { label: 'Tuition / year', better: 'low', value: (p) => p.tuitionEur, show: (p) => localMoney(p.tuition, p.currency) },
  { label: 'Real net cost / year', better: 'low', value: (p) => p.netEur, show: (p) => eur(p.netEur) },
  { label: 'QS world ranking', better: 'low', value: (p) => p.university.ranking, show: (p) => (p.university.ranking ? `#${p.university.ranking}` : '—') },
  { label: 'Minimum GPA (4.0 scale)', better: 'low', value: (p) => p.minGpa, show: (p) => (p.minGpa != null ? p.minGpa.toFixed(1) : '—') },
  { label: 'IELTS minimum', better: 'low', value: (p) => p.ielts, show: (p) => (p.ielts != null ? p.ielts.toFixed(1) : '—') },
  { label: 'Application deadline', better: 'high', value: (p) => (p.deadline ? Date.parse(p.deadline) : null), show: (p) => niceDate(p.deadline) },
  { label: 'Scholarships available', better: 'high', value: (p) => p.scholarships.length, show: (p) => String(p.scholarships.length) },
  { label: 'Teaching language', better: null, value: (p) => p.language, show: (p) => p.language },
  { label: 'Program length', better: null, value: (p) => p.years, show: (p) => (p.years ? `${p.years} year${p.years > 1 ? 's' : ''}` : '—') },
]

export default function ComparePage() {
  const { programs, loading } = useProgramCatalog()
  const { ids, max, remove, toggle, setAll, move, saved, saveComparison, deleteSaved } = useCompare()
  const [params, setParams] = useSearchParams()
  const [diffOnly, setDiffOnly] = useState(false)
  const [dragFrom, setDragFrom] = useState(null)
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const [note, setNote] = useState('')

  // A shared link (?ids=3,7,12) replaces the current selection once.
  useEffect(() => {
    const fromLink = params.get('ids')
    if (fromLink) {
      setAll(fromLink.split(',').map(Number).filter(Boolean))
      params.delete('ids')
      setParams(params, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(''), 2500)
    return () => clearTimeout(t)
  }, [note])

  const cols = ids.map((id) => programs.find((p) => p.id === id)).filter(Boolean)
  const byId = useMemo(() => Object.fromEntries(programs.map((p) => [p.id, p])), [programs])

  // best / worst cell per row
  const marks = useMemo(() => {
    const out = {}
    ROWS.forEach((row) => {
      const vals = cols.map((p) => row.value(p))
      const nums = vals.filter((v) => typeof v === 'number')
      const allSame = new Set(vals.map(String)).size <= 1
      out[row.label] = { allSame, best: null, worst: null }
      if (!row.better || nums.length < 2 || new Set(nums).size < 2) return
      const best = row.better === 'low' ? Math.min(...nums) : Math.max(...nums)
      const worst = row.better === 'low' ? Math.max(...nums) : Math.min(...nums)
      out[row.label] = { allSame, best, worst }
    })
    return out
  }, [cols])

  const share = async () => {
    const url = `${window.location.origin}/student/compare?ids=${ids.join(',')}`
    try {
      await navigator.clipboard.writeText(url)
      setNote('Link copied to clipboard')
    } catch {
      setNote(url)
    }
  }

  const doSave = (e) => {
    e.preventDefault()
    if (!name.trim()) return
    saveComparison(name.trim())
    setNaming(false)
    setName('')
    setNote('Comparison saved')
  }

  const addable = programs.filter((p) => !ids.includes(p.id))
  const rows = ROWS.filter((r) => !diffOnly || !marks[r.label]?.allSame)

  return (
    <StudentPageShell
      breadcrumb={[{ label: 'Discover', to: '/student/universities' }, { label: 'Compare' }]}
      title="Compare programs"
      subtitle={`${cols.length} of ${max} selected · real net cost includes living, one-time costs, scholarships and part-time earnings`}
      actions={
        <>
          <button type="button" onClick={share} disabled={cols.length < 2} className="h-11 rounded-xl border border-[#e3e0ee] bg-white px-9 text-sm font-semibold text-ink hover:bg-[#f7f6fb] disabled:opacity-50">
            Share
          </button>
          <button type="button" onClick={() => setNaming(true)} disabled={cols.length < 2} className="h-11 rounded-xl bg-brand-600 px-9 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
            Save comparison
          </button>
        </>
      }
    >
      {note && <div className="fixed bottom-6 left-1/2 z-[1500] -translate-x-1/2 rounded-xl bg-ink px-5 py-3 text-sm text-white shadow-lg">{note}</div>}

      {naming && (
        <form onSubmit={doSave} className="card flex flex-wrap items-center gap-3 p-4">
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. CS Masters: Germany vs Canada" className="h-11 flex-1 rounded-xl border border-[#e3e0ee] px-4 text-sm focus:border-brand-400 focus:outline-none" />
          <button type="submit" className="h-11 rounded-xl bg-brand-600 px-6 text-sm font-semibold text-white">Save</button>
          <button type="button" onClick={() => setNaming(false)} className="h-11 px-3 text-sm text-slate-500">Cancel</button>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-8">
          <span className="flex items-center gap-2 text-ink">
            <span className="h-4 w-4 rounded border border-emerald-500 bg-emerald-50" /> Best value
          </span>
          <span className="flex items-center gap-2 text-ink">
            <span className="h-4 w-4 rounded border border-red-400 bg-red-50" /> Worst value
          </span>
        </div>
        <label className="flex items-center gap-3 text-ink">
          Show differences only <Switch checked={diffOnly} onChange={setDiffOnly} label="Show differences only" />
        </label>
      </div>

      {loading ? (
        <div className="card h-96 animate-pulse" />
      ) : cols.length === 0 ? (
        <div className="card px-6 py-16 text-center">
          <p className="text-lg font-semibold text-ink">Nothing to compare yet</p>
          <p className="mt-1 text-sm text-slate-500">Tick “Compare” on up to four programs in Discover, or add one below.</p>
          <div className="mt-5 flex justify-center gap-3">
            <Link to="/student/universities" className="rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white">Go to Discover</Link>
            <AddSelect programs={addable} onAdd={toggle} />
          </div>
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[860px] table-fixed border-collapse text-[15px]">
            <thead>
              <tr>
                <th className="w-[220px] border-b border-r border-[#ebe8f5] px-6 py-5 text-left align-top">
                  <p className="text-sm font-semibold text-slate-500">Programs</p>
                  <p className="mt-1 text-[13px] font-normal text-slate-400">Drag a column to reorder it</p>
                </th>
                {cols.map((p, i) => (
                  <th
                    key={p.id}
                    draggable
                    onDragStart={() => setDragFrom(i)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragFrom !== null && dragFrom !== i) move(dragFrom, i)
                      setDragFrom(null)
                    }}
                    className={`relative cursor-grab border-b border-r border-[#ebe8f5] px-5 py-5 text-left align-top font-normal last:border-r-0 ${dragFrom === i ? 'opacity-50' : ''}`}
                  >
                    <button type="button" onClick={() => remove(p.id)} className="absolute right-4 top-4 text-slate-400 hover:text-ink" aria-label="Remove">
                      <CloseIcon size={16} />
                    </button>
                    <UniBadge uni={p.university} size="md" />
                    <p className="mt-3 text-[15px] font-semibold leading-snug text-ink">{p.university.name}</p>
                    <p className="mt-1 text-[12px] text-slate-500">
                      {p.name} · {p.university.country}
                    </p>
                  </th>
                ))}
                {cols.length < max && (
                  <th className="border-b border-[#ebe8f5] px-5 py-5 align-middle font-normal">
                    <AddSelect programs={addable} onAdd={toggle} />
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const m = marks[row.label]
                return (
                  <tr key={row.label}>
                    <td className="border-b border-r border-[#ebe8f5] px-6 py-2 text-[15px] text-ink">{row.label}</td>
                    {cols.map((p) => {
                      const v = row.value(p)
                      const best = m.best !== null && v === m.best
                      const worst = m.worst !== null && v === m.worst
                      return (
                        <td key={p.id} className="border-b border-r border-[#ebe8f5] p-2 last:border-r-0">
                          <div
                            className={`flex h-11 items-center justify-between rounded-lg px-3 font-semibold ${
                              best ? 'bg-emerald-50 text-emerald-700' : worst ? 'bg-red-50 text-red-700' : 'text-ink'
                            }`}
                          >
                            <span>{row.show(p)}</span>
                            {best && <span className="text-[10px] font-bold uppercase tracking-wide">Best</span>}
                            {worst && <span className="text-[10px] font-bold uppercase tracking-wide">Worst</span>}
                          </div>
                        </td>
                      )
                    })}
                    {cols.length < max && <td className="border-b border-[#ebe8f5]" />}
                  </tr>
                )
              })}
              <tr>
                <td className="border-r border-[#ebe8f5] px-6 py-4 text-ink">Actions</td>
                {cols.map((p) => (
                  <td key={p.id} className="border-r border-[#ebe8f5] px-5 py-4 last:border-r-0">
                    <Link to={`/student/cost-estimator?program=${p.id}`} className="block rounded-lg bg-brand-50 py-2.5 text-center text-sm font-medium text-brand-700 hover:bg-brand-100">
                      View program
                    </Link>
                  </td>
                ))}
                {cols.length < max && <td />}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <section className="pt-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-bold text-ink">Saved comparisons</h2>
          {saved.length > 3 && <span className="text-sm text-slate-500">{saved.length} saved</span>}
        </div>
        {!saved.length ? (
          <p className="mt-3 text-sm text-slate-500">Nothing saved yet. Press “Save comparison” to keep this table.</p>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {saved.map((s) => {
              const items = s.programIds.map((id) => byId[id]).filter(Boolean)
              return (
                <div key={s.id} className="card group relative p-5">
                  <button type="button" onClick={() => deleteSaved(s.id)} className="absolute right-3 top-3 hidden text-slate-400 hover:text-red-600 group-hover:block" aria-label="Delete">
                    <CloseIcon size={14} />
                  </button>
                  <p className="font-semibold text-ink">{s.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {items.length} programs · saved {new Date(s.savedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex gap-1">
                      {items.map((p) => (
                        <UniBadge key={p.id} uni={p.university} size="xs" />
                      ))}
                    </div>
                    <button type="button" onClick={() => setAll(s.programIds)} className="text-sm font-medium text-brand-600 hover:underline">
                      Open →
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </StudentPageShell>
  )
}

function AddSelect({ programs, onAdd }) {
  return (
    <select
      value=""
      onChange={(e) => e.target.value && onAdd(Number(e.target.value))}
      className="h-11 w-full min-w-[180px] cursor-pointer rounded-xl border border-dashed border-brand-300 bg-brand-50/40 px-3 text-sm font-medium text-brand-700 focus:outline-none"
    >
      <option value="">+ Add a program</option>
      {programs.map((p) => (
        <option key={p.id} value={p.id}>
          {p.university.name} · {p.name}
        </option>
      ))}
    </select>
  )
}
