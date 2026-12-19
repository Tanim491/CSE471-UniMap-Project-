// Filter + sort logic shared by the Discover list, the simple map and the
// full-screen map, so all three always show the same programs.

export const TUITION_CAP = 50000 // slider max (EUR / year); "max €50,000+"

export const EMPTY_FILTERS = {
  q: '',
  searchIn: 'programs', // programs | universities | cities
  countries: [],
  city: '',
  degree: '',
  field: '',
  tuitionMin: 0,
  tuitionMax: TUITION_CAP,
  language: '',
  ranking: 'any', // any | 100 | 500
  scholarship: false,
}

export const SORTS = [
  { id: 'match', label: 'Best match' },
  { id: 'cost', label: 'Lowest real cost' },
  { id: 'tuition', label: 'Lowest tuition' },
  { id: 'rank', label: 'Best ranking' },
  { id: 'deadline', label: 'Earliest deadline' },
]

function textMatch(p, q, searchIn) {
  if (!q) return true
  const s = q.toLowerCase()
  const has = (v) => (v || '').toLowerCase().includes(s)
  if (searchIn === 'universities') return has(p.university.name)
  if (searchIn === 'cities') return has(p.university.city) || has(p.university.country)
  return has(p.name) || has(p.field) || has(p.university.name)
}

export function applyFilters(programs, f) {
  return programs.filter((p) => {
    if (!textMatch(p, f.q.trim(), f.searchIn)) return false
    if (f.countries.length && !f.countries.includes(p.university.country)) return false
    if (f.city && p.university.city !== f.city) return false
    if (f.degree && (p.degree || '').toLowerCase() !== f.degree.toLowerCase()) return false
    if (f.field && p.field !== f.field) return false
    const t = p.tuitionEur ?? p.tuition ?? 0
    if (t < f.tuitionMin) return false
    if (f.tuitionMax < TUITION_CAP && t > f.tuitionMax) return false
    if (f.language && !(p.language || '').toLowerCase().includes(f.language.toLowerCase())) return false
    if (f.ranking !== 'any') {
      const r = p.university.ranking
      if (!r || r > Number(f.ranking)) return false
    }
    if (f.scholarship && !p.scholarships.length) return false
    return true
  })
}

// "Best match": text hits in the program name first, then lowest real cost.
export function sortPrograms(list, sortId, q = '') {
  const big = Number.MAX_SAFE_INTEGER
  const by = {
    cost: (a, b) => (a.netEur ?? big) - (b.netEur ?? big),
    tuition: (a, b) => (a.tuitionEur ?? big) - (b.tuitionEur ?? big),
    rank: (a, b) => (a.university.ranking ?? big) - (b.university.ranking ?? big),
    deadline: (a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'),
    match: (a, b) => {
      const s = q.toLowerCase()
      const hit = (p) => (s && p.name.toLowerCase().includes(s) ? 0 : 1)
      return hit(a) - hit(b) || (a.netEur ?? big) - (b.netEur ?? big)
    },
  }
  return [...list].sort(by[sortId] || by.match)
}

// The removable chips above the results ("Germany ×", "Master's ×", ...)
export function activeChips(f) {
  const chips = []
  f.countries.forEach((c) => chips.push({ key: `c-${c}`, label: c, clear: (x) => ({ ...x, countries: x.countries.filter((y) => y !== c) }) }))
  if (f.city) chips.push({ key: 'city', label: f.city, clear: (x) => ({ ...x, city: '' }) })
  if (f.degree) chips.push({ key: 'degree', label: f.degree === 'Masters' ? "Master's" : f.degree === 'Bachelor' ? "Bachelor's" : f.degree, clear: (x) => ({ ...x, degree: '' }) })
  if (f.field) chips.push({ key: 'field', label: f.field, clear: (x) => ({ ...x, field: '' }) })
  if (f.tuitionMin > 0 || f.tuitionMax < TUITION_CAP)
    chips.push({
      key: 'tuition',
      label: `€${Math.round(f.tuitionMin / 1000)}–${f.tuitionMax >= TUITION_CAP ? '50k+' : Math.round(f.tuitionMax / 1000) + 'k'}`,
      clear: (x) => ({ ...x, tuitionMin: 0, tuitionMax: TUITION_CAP }),
    })
  if (f.language) chips.push({ key: 'lang', label: f.language, clear: (x) => ({ ...x, language: '' }) })
  if (f.ranking !== 'any') chips.push({ key: 'rank', label: `Top ${f.ranking}`, clear: (x) => ({ ...x, ranking: 'any' }) })
  if (f.scholarship) chips.push({ key: 'sch', label: 'Scholarship', clear: (x) => ({ ...x, scholarship: false }) })
  return chips
}

// Group programs by university (one map marker per campus).
export function groupByUniversity(programs) {
  const map = new Map()
  programs.forEach((p) => {
    if (p.university.lat == null || p.university.lng == null) return
    if (!map.has(p.university.id)) map.set(p.university.id, { uni: p.university, programs: [] })
    map.get(p.university.id).programs.push(p)
  })
  return [...map.values()]
}
