import { Link } from 'react-router-dom'
import { useCompare } from '../../context/CompareContext'
import { bdtShort, Checkbox, degreeLabel, eur, localMoney, programTitle, UniBadge } from './ui'

// One result card (Figma 01): badge, university, program · length, city,
// tags, real net cost (EUR + BDT), Compare checkbox, View details.
export default function ProgramCard({ program: p, onDetails }) {
  const { has, toggle, full } = useCompare()
  const picked = has(p.id)
  const nSch = p.scholarships.length
  const years = p.years ? `${p.years} year${p.years > 1 ? 's' : ''}` : degreeLabel(p.degree)

  return (
    <article
      className={`card flex flex-col gap-5 p-4 transition-shadow hover:shadow-md sm:flex-row sm:items-stretch ${
        picked ? '!border-brand-300 ring-1 ring-brand-300' : ''
      }`}
    >
      <span
        className="hidden h-32 w-32 shrink-0 items-center justify-center rounded-2xl text-[34px] font-bold text-white sm:flex"
        style={{ background: p.university.color }}
      >
        {p.university.initials}
      </span>

      <div className="min-w-0 flex-1 py-1">
        <div className="flex items-center gap-3 sm:block">
          <span className="sm:hidden">
            <UniBadge uni={p.university} size="sm" />
          </span>
          <h3 className="text-[19px] font-bold leading-snug text-ink">{p.university.name}</h3>
        </div>
        <p className="mt-0.5 text-[14px] text-slate-600">
          {programTitle(p)} · {years}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-slate-500">
          <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
          {p.university.city ? `${p.university.city}, ` : ''}
          {p.university.country}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {p.university.ranking && <span className="tag">QS #{p.university.ranking}</span>}
          <span className="tag">{localMoney(p.tuition, p.currency)} / yr tuition</span>
          <span className="tag">{p.language}</span>
          {nSch > 0 && (
            <span className="tag !border-emerald-100 !bg-emerald-50 !text-emerald-700">
              {nSch} scholarship{nSch > 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col justify-between gap-3 border-t border-[#ebe8f5] pt-4 sm:w-[264px] sm:border-l sm:border-t-0 sm:pl-5 sm:pt-1">
        <div>
          <p className="eyebrow">Real net cost (est.)</p>
          <p className="mt-1 flex items-baseline gap-1.5">
            <span className="text-[26px] font-bold text-brand-600">{eur(p.netEur)}</span>
            <span className="text-sm text-slate-500">/ year</span>
          </p>
          {p.netBdt != null && <p className="text-[12px] text-slate-500">≈ {bdtShort(p.netBdt)} / yr</p>}
        </div>
        <div className="flex items-center justify-between gap-3">
          <Checkbox
            checked={picked}
            onChange={() => toggle(p.id)}
            label={<span className={`text-sm font-medium ${!picked && full ? 'text-slate-400' : 'text-ink'}`}>Compare</span>}
          />
          {onDetails ? (
            <button type="button" onClick={() => onDetails(p)} className="rounded-xl border border-[#e3e0ee] px-6 py-2.5 text-sm font-semibold text-ink hover:bg-[#f7f6fb]">
              View details
            </button>
          ) : (
            <Link to={`/student/cost-estimator?program=${p.id}`} className="rounded-xl border border-[#e3e0ee] px-6 py-2.5 text-sm font-semibold text-ink hover:bg-[#f7f6fb]">
              View details
            </Link>
          )}
        </div>
      </div>
    </article>
  )
}
