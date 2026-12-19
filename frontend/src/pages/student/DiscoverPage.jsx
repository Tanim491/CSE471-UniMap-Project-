import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useProgramCatalog } from '../../hooks/useProgramCatalog'
import CompareTray from '../../components/discover/CompareTray'
import FilterPanel from '../../components/discover/FilterPanel'
import FullscreenMap from '../../components/discover/FullscreenMap'
import ProgramCard from '../../components/discover/ProgramCard'
import SimpleMap from '../../components/discover/SimpleMap'
import { activeChips, applyFilters, EMPTY_FILTERS, sortPrograms, SORTS } from '../../components/discover/filters'
import { CloseIcon, ExpandIcon, SearchIcon } from '../../components/discover/ui'

// Discover (Figma 01 + 02): search, filters, results list or map, compare tray.
// URL: ?view=map shows the map, &full=1 opens "Map only", &uni=ID focuses a campus.
export default function DiscoverPage() {
  const { loading, error, programs } = useProgramCatalog()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'map' ? 'map' : 'list'
  const fullscreen = params.get('full') === '1'
  const focusUni = Number(params.get('uni')) || null

  const [draft, setDraft] = useState(EMPTY_FILTERS) // what the filter panel shows
  const [filters, setFilters] = useState(EMPTY_FILTERS) // what is applied
  const [sort, setSort] = useState('cost')
  const [drawer, setDrawer] = useState(false) // "All filters" in map view

  const results = useMemo(() => sortPrograms(applyFilters(programs, filters), sort, filters.q), [programs, filters, sort])
  const chips = activeChips(filters)

  const setParam = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v == null ? next.delete(k) : next.set(k, v)))
    setParams(next, { replace: true })
  }
  const apply = (f = draft) => {
    setFilters(f)
    setDraft(f)
    setDrawer(false)
  }
  const removeChip = (chip) => apply(chip.clear(filters))

  const searchBar = (compact) => (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        apply({ ...draft })
      }}
      className={
        compact
          ? 'flex h-12 flex-1 items-center gap-2.5 rounded-xl border border-[#e3e0ee] bg-white px-3.5 lg:max-w-[400px]'
          : 'card flex flex-col gap-3 p-2.5 sm:h-[60px] sm:flex-row sm:items-center sm:gap-0 sm:p-0 sm:pl-5'
      }
    >
      <SearchIcon size={20} className="shrink-0 text-slate-500" />
      <input
        value={draft.q}
        onChange={(e) => setDraft({ ...draft, q: e.target.value })}
        placeholder="Search programs, universities or cities"
        className={`min-w-0 flex-1 bg-transparent text-ink placeholder:text-slate-400 focus:outline-none ${compact ? 'text-[15px]' : 'px-3 text-base font-medium'}`}
      />
      {!compact && (
        <>
          <label className="flex flex-col border-[#ebe8f5] px-4 sm:border-l">
            <span className="eyebrow !text-[10px]">Search in</span>
            <select
              value={draft.searchIn}
              onChange={(e) => setDraft({ ...draft, searchIn: e.target.value })}
              className="cursor-pointer bg-transparent pr-6 text-sm font-medium text-ink focus:outline-none"
            >
              <option value="programs">Programs &amp; faculties</option>
              <option value="universities">Universities</option>
              <option value="cities">Cities &amp; countries</option>
            </select>
          </label>
          <button type="submit" className="m-1.5 h-11 rounded-xl bg-brand-600 px-12 text-sm font-semibold text-white hover:bg-brand-700">
            Search
          </button>
        </>
      )}
    </form>
  )

  const viewToggle = (
    <div className="flex items-center gap-2">
      <div className="flex rounded-xl border border-[#e3e0ee] bg-[#f7f6fb] p-1">
        {['list', 'map'].map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setParam({ view: v === 'map' ? 'map' : null })}
            className={`h-9 w-[86px] rounded-lg text-sm font-medium capitalize ${view === v ? 'bg-white text-ink shadow-sm' : 'text-slate-500 hover:text-ink'}`}
          >
            {v}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setParam({ full: '1' })}
        className="flex h-11 items-center gap-2 rounded-xl border border-[#e3e0ee] bg-white px-3.5 text-sm font-medium text-ink hover:border-brand-300 hover:text-brand-700"
        title="Open a full-screen map"
      >
        <ExpandIcon size={16} /> Map only
      </button>
    </div>
  )

  if (error) {
    return (
      <div className="mx-auto max-w-[1200px] px-6 py-10">
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      </div>
    )
  }

  return (
    <>
      {view === 'list' ? (
        <div className="mx-auto max-w-[1200px] px-4 pb-32 pt-8 sm:px-6">
          <h1 className="text-[32px] font-bold tracking-tight text-ink">Find your university</h1>
          <p className="mt-1.5 text-[15px] text-slate-500">
            Search {programs.length ? `${programs.length} verified programs` : 'verified programs'}. Filter, see them on a map, and compare up to four side by side.
          </p>
          <div className="mt-6">{searchBar(false)}</div>

          <div className="mt-8 grid gap-6 lg:grid-cols-[288px_1fr]">
            <FilterPanel programs={programs} draft={draft} setDraft={setDraft} onApply={() => apply()} onReset={() => apply({ ...EMPTY_FILTERS, q: draft.q, searchIn: draft.searchIn })} />

            <section>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[22px] font-bold text-ink">{loading ? 'Loading programs…' : `${results.length} programs found`}</h2>
                  <p className="text-[13px] text-slate-500">Sorted by {SORTS.find((s) => s.id === sort).label.toLowerCase()} for your filters</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex h-11 items-center gap-2 rounded-xl border border-[#e3e0ee] bg-white px-4 text-sm">
                    <span className="text-slate-500">Sort:</span>
                    <select value={sort} onChange={(e) => setSort(e.target.value)} className="cursor-pointer bg-transparent font-medium text-ink focus:outline-none">
                      {SORTS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {viewToggle}
                </div>
              </div>

              {chips.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {chips.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => removeChip(c)}
                      className="flex items-center gap-1.5 rounded-full bg-brand-50 px-3.5 py-1.5 text-[13px] font-medium text-brand-700 hover:bg-brand-100"
                    >
                      {c.label} <CloseIcon size={12} />
                    </button>
                  ))}
                  <button type="button" onClick={() => apply({ ...EMPTY_FILTERS, q: filters.q, searchIn: filters.searchIn })} className="px-2 text-[13px] font-medium text-slate-600 hover:text-ink">
                    Clear all
                  </button>
                </div>
              )}

              <div className="mt-4 space-y-4">
                {loading &&
                  [0, 1, 2].map((i) => <div key={i} className="card h-[164px] animate-pulse bg-white/60" />)}
                {!loading && results.map((p) => <ProgramCard key={p.id} program={p} />)}
                {!loading && !results.length && (
                  <div className="card px-6 py-14 text-center">
                    <p className="text-lg font-semibold text-ink">No programs match these filters</p>
                    <p className="mt-1 text-sm text-slate-500">Remove a filter chip or press “Reset all”.</p>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      ) : (
        <>
          {/* Figma 02 top bar: search, applied filters, All filters, List/Map */}
          <div className="border-b border-[#ebe8f5] bg-white">
            <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-3 px-4 py-4 sm:px-6">
              {searchBar(true)}
              <div className="flex flex-1 flex-wrap items-center gap-2">
                {chips.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => removeChip(c)}
                    className="flex h-9 items-center gap-1.5 rounded-full bg-brand-50 px-4 text-[13px] font-medium text-brand-700 hover:bg-brand-100"
                    title="Remove filter"
                  >
                    {c.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setDrawer(true)}
                  className="flex h-9 items-center rounded-full border border-[#e3e0ee] px-4 text-[13px] font-medium text-ink hover:border-brand-300"
                >
                  All filters{chips.length ? ` (${chips.length})` : ''}
                </button>
              </div>
              {viewToggle}
            </div>
          </div>
          <div className="mx-auto max-w-[1200px] px-4 pb-28 pt-6 sm:px-6">
            {loading ? <div className="card h-[560px] animate-pulse" /> : <SimpleMap programs={results} onMapOnly={() => setParam({ full: '1' })} />}
          </div>

          {drawer && (
            <div className="fixed inset-0 z-[1200] flex justify-start bg-ink/30" onClick={() => setDrawer(false)}>
              <div className="h-full w-[340px] max-w-full overflow-y-auto bg-page p-4" onClick={(e) => e.stopPropagation()}>
                <FilterPanel programs={programs} draft={draft} setDraft={setDraft} onApply={() => apply()} />
              </div>
            </div>
          )}
        </>
      )}

      {!loading && <CompareTray programs={programs} />}

      {fullscreen && !loading && (
        <FullscreenMap programs={results.length ? results : programs} initialUniId={focusUni} onClose={() => setParam({ full: null, uni: null })} />
      )}
    </>
  )
}
