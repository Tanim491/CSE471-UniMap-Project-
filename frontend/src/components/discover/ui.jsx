// Small shared pieces for Discover, Map and Compare (Figma style).

export function UniBadge({ uni, size = 'md' }) {
  const sizes = {
    xs: 'h-6 w-6 rounded-md text-[10px]',
    sm: 'h-11 w-11 rounded-xl text-sm',
    md: 'h-[52px] w-[52px] rounded-xl text-lg',
    lg: 'h-32 w-32 rounded-2xl text-[34px]',
  }
  return (
    <span
      className={`flex shrink-0 items-center justify-center font-bold text-white ${sizes[size]}`}
      style={{ background: uni.color }}
    >
      {uni.initials}
    </span>
  )
}

// "€16,786"
export function eur(value) {
  if (value === null || value === undefined) return '—'
  return '€' + Math.round(value).toLocaleString('en-US')
}

// "BDT 2.20M" / "BDT 845K"
export function bdtShort(value) {
  if (value === null || value === undefined) return ''
  if (value >= 1e6) return `BDT ${(value / 1e6).toFixed(2)}M`
  if (value >= 1e3) return `BDT ${Math.round(value / 1e3)}K`
  return `BDT ${Math.round(value)}`
}

// Money in the program's own currency, e.g. "£38,000" or "€640"
export function localMoney(value, currency = 'EUR') {
  if (value === null || value === undefined) return '—'
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value)
  } catch {
    return `${Math.round(value).toLocaleString('en-US')} ${currency}`
  }
}

// "2027-05-31" -> "31 May 2027"
export function niceDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function degreeLabel(level) {
  const l = (level || '').toLowerCase()
  if (l.startsWith('bach')) return "Bachelor's"
  if (l.startsWith('mast')) return "Master's"
  if (l === 'phd') return 'PhD'
  return level
}

// Short program title as on the Figma cards: "M.Sc. Informatics"
export function programTitle(p) {
  return p.name.replace(/^MSc\b/, 'M.Sc.').replace(/^BSc\b/, 'B.Sc.')
}

export function Checkbox({ checked, onChange, label, className = '' }) {
  return (
    <label className={`flex cursor-pointer select-none items-center gap-2.5 ${className}`}>
      <span
        className={`flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border-[1.5px] transition-colors ${
          checked ? 'border-brand-600 bg-brand-600' : 'border-[#cfcbe0] bg-white'
        }`}
      >
        {checked && (
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
            <path d="M2.5 6.2l2.3 2.3 4.7-5" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

export function Switch({ checked, onChange, label }) {
  return (
    <label className="switch" aria-label={label}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span />
    </label>
  )
}

// ---------- icons (24px line icons) ----------
const icon = (d, extra = {}) =>
  function Icon({ size = 18, className = '' }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...extra}>
        {d}
      </svg>
    )
  }
const stroke = { stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }

export const SearchIcon = icon(<><circle cx="11" cy="11" r="7" {...stroke} /><path d="M20 20l-3.5-3.5" {...stroke} /></>)
export const PlusIcon = icon(<path d="M12 5v14M5 12h14" {...stroke} />)
export const MinusIcon = icon(<path d="M5 12h14" {...stroke} />)
export const CloseIcon = icon(<path d="M6 6l12 12M18 6L6 18" {...stroke} />)
export const TargetIcon = icon(<><circle cx="12" cy="12" r="7" {...stroke} /><circle cx="12" cy="12" r="2.5" fill="currentColor" /></>)
export const ExpandIcon = icon(<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" {...stroke} />)
export const ListIcon = icon(<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" {...stroke} />)
export const MenuIcon = icon(<path d="M4 6h16M4 12h16M4 18h16" {...stroke} />)
export const DirectionsIcon = icon(<path d="M12 2l10 10-10 10L2 12 12 2zm-2 12v-3h4V9l3 3-3 3v-2h-2v1" fill="currentColor" />)
export const GlobeIcon = icon(<><circle cx="12" cy="12" r="9" {...stroke} /><path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18" {...stroke} /></>)
export const ShareIcon = icon(<><circle cx="18" cy="5" r="3" {...stroke} /><circle cx="6" cy="12" r="3" {...stroke} /><circle cx="18" cy="19" r="3" {...stroke} /><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" {...stroke} /></>)
export const BookmarkIcon = icon(<path d="M6 3h12v18l-6-4-6 4V3z" {...stroke} />)
export const PinIcon = icon(<><path d="M12 21s-7-6.2-7-11.5A7 7 0 0119 9.5C19 14.8 12 21 12 21z" {...stroke} /><circle cx="12" cy="9.5" r="2.5" {...stroke} /></>)
export const ClockIcon = icon(<><circle cx="12" cy="12" r="9" {...stroke} /><path d="M12 7v5l3 2" {...stroke} /></>)
export const WalletIcon = icon(<><rect x="3" y="6" width="18" height="13" rx="2" {...stroke} /><path d="M16 12.5h2M3 9h15" {...stroke} /></>)
export const CapIcon = icon(<><path d="M2 9l10-5 10 5-10 5L2 9z" {...stroke} /><path d="M6 11v5c3 2 9 2 12 0v-5" {...stroke} /></>)
export const ChevronLeft = icon(<path d="M15 6l-6 6 6 6" {...stroke} />)
export const ChevronDown = icon(<path d="M6 9l6 6 6-6" {...stroke} />)
export const CompareIcon = icon(<path d="M9 4v16M15 4v16M4 8h5M15 16h5M4 16h5M15 8h5" {...stroke} />)
