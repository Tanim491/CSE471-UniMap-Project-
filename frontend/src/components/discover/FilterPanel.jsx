import { useMemo, useState } from 'react'
import { Checkbox, Switch } from './ui'
import { EMPTY_FILTERS, TUITION_CAP } from './filters'

// Left "Filters" card (Figma 01). Edits a draft; "Apply filters" commits it.
export default function FilterPanel({ programs, draft, setDraft, onApply, onReset }) {
  const [showAllCountries, setShowAllCountries] = useState(false)
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }))

  // Country list with how many programs each one has.
  const countryCounts = useMemo(() => {
    const counts = {}
    programs.forEach((p) => {
      counts[p.university.country] = (counts[p.university.country] || 0) + 1
    })
    return Object.entries(counts).sort((a, b) => b[1] - a[1])
  }, [programs])

  const cities = useMemo(() => {
    const list = programs
      .filter((p) => !draft.countries.length || draft.countries.includes(p.university.country))
      .map((p) => p.university.city)
      .filter(Boolean)
    return [...new Set(list)].sort()
  }, [programs, draft.countries])

  const fields = useMemo(() => [...new Set(programs.map((p) => p.field).filter(Boolean))].sort(), [programs])

  const shownCountries = showAllCountries ? countryCounts : countryCounts.slice(0, 4)
  const toggleCountry = (name, on) =>
    set({ countries: on ? [...draft.countries, name] : draft.countries.filter((c) => c !== name), city: '' })

  return (
    <aside className="card h-fit overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#ebe8f5] px-5 py-4">
        <h2 className="text-[17px] font-bold text-ink">Filters</h2>
        <button
          type="button"
          onClick={() => {
            setDraft({ ...EMPTY_FILTERS, q: draft.q, searchIn: draft.searchIn })
            onReset?.()
          }}
          className="text-sm font-medium text-brand-600 hover:underline"
        >
          Reset all
        </button>
      </div>

      <div className="divide-y divide-[#ebe8f5] px-5">
        <Section title="Country">
          <div className="space-y-2.5">
            {shownCountries.map(([name, n]) => (
              <div key={name} className="flex items-center justify-between">
                <Checkbox
                  checked={draft.countries.includes(name)}
                  onChange={(on) => toggleCountry(name, on)}
                  label={<span className="text-[15px] text-ink">{name}</span>}
                />
                <span className="text-xs text-slate-400">{n}</span>
              </div>
            ))}
          </div>
          {countryCounts.length > 4 && (
            <button type="button" onClick={() => setShowAllCountries((v) => !v)} className="mt-3 text-sm font-medium text-brand-600">
              {showAllCountries ? '− Show fewer' : `+ Show ${countryCounts.length - 4} more countries`}
            </button>
          )}
        </Section>

        <Section title="City">
          <Select value={draft.city} onChange={(v) => set({ city: v })} placeholder="Any city" options={cities} />
        </Section>

        <Section title="Degree level">
          <Pills
            value={draft.degree}
            onChange={(v) => set({ degree: v })}
            options={[
              ['Bachelor', "Bachelor's"],
              ['Masters', "Master's"],
              ['PhD', 'PhD'],
            ]}
          />
        </Section>

        <Section title="Field of study">
          <Select value={draft.field} onChange={(v) => set({ field: v })} placeholder="Any field" options={fields} />
        </Section>

        <Section title="Tuition / year (EUR)">
          <RangeSlider
            min={0}
            max={TUITION_CAP}
            step={1000}
            low={draft.tuitionMin}
            high={draft.tuitionMax}
            onChange={(lo, hi) => set({ tuitionMin: lo, tuitionMax: hi })}
          />
          <div className="mt-2 flex justify-between text-[13px]">
            <span className="font-medium text-ink">
              €{draft.tuitionMin.toLocaleString()} – {draft.tuitionMax >= TUITION_CAP ? 'any' : `€${draft.tuitionMax.toLocaleString()}`}
            </span>
            <span className="text-slate-400">max €50,000+</span>
          </div>
        </Section>

        <Section title="Teaching language">
          <Pills
            value={draft.language}
            onChange={(v) => set({ language: v })}
            options={[
              ['English', 'English'],
              ['German', 'German'],
              ['French', 'French'],
            ]}
          />
        </Section>

        <Section title="QS ranking">
          <Pills
            value={draft.ranking}
            onChange={(v) => set({ ranking: v || 'any' })}
            options={[
              ['any', 'Any'],
              ['100', 'Top 100'],
              ['500', 'Top 500'],
            ]}
          />
        </Section>

        <div className="flex items-center justify-between gap-3 py-4">
          <div>
            <p className="text-[15px] font-medium text-ink">Scholarship available</p>
            <p className="text-xs text-slate-400">Only show programs with funding</p>
          </div>
          <Switch checked={draft.scholarship} onChange={(v) => set({ scholarship: v })} label="Scholarship available" />
        </div>
      </div>

      <div className="px-5 pb-5">
        <button type="button" onClick={onApply} className="h-12 w-full rounded-xl bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700">
          Apply filters
        </button>
      </div>
    </aside>
  )
}

function Section({ title, children }) {
  return (
    <div className="py-4">
      <p className="eyebrow mb-3">{title}</p>
      {children}
    </div>
  )
}

function Select({ value, onChange, placeholder, options }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-11 w-full cursor-pointer appearance-none rounded-xl border border-[#e3e0ee] bg-white bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2214%22 height=%2214%22 viewBox=%220 0 24 24%22><path d=%22M6 9l6 6 6-6%22 fill=%22none%22 stroke=%22%2316162a%22 stroke-width=%222%22/></svg>')] bg-[right_14px_center] bg-no-repeat px-3.5 text-sm text-ink focus:border-brand-400 focus:outline-none"
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  )
}

// Pill buttons; clicking the active pill clears it.
function Pills({ value, onChange, options }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([v, label]) => {
        const on = value === v
        return (
          <button
            key={v}
            type="button"
            onClick={() => onChange(on ? '' : v)}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              on ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#e3e0ee] bg-white text-slate-700 hover:border-brand-300'
            }`}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

// Two-handle slider (Figma tuition range): two range inputs on one track.
function RangeSlider({ min, max, step, low, high, onChange }) {
  const pct = (v) => ((v - min) / (max - min)) * 100
  return (
    <div className="relative h-6">
      <div className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-[#ebe8f5]" />
      <div
        className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-brand-600"
        style={{ left: `${pct(low)}%`, width: `${pct(high) - pct(low)}%` }}
      />
      {[
        [low, (v) => onChange(Math.min(v, high - step), high)],
        [high, (v) => onChange(low, Math.max(v, low + step))],
      ].map(([val, handle], i) => (
        <input
          key={i}
          type="range"
          min={min}
          max={max}
          step={step}
          value={val}
          onChange={(e) => handle(Number(e.target.value))}
          className="pointer-events-none absolute inset-0 w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-brand-600 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-brand-600 [&::-webkit-slider-thumb]:bg-white"
          aria-label={i ? 'Maximum tuition' : 'Minimum tuition'}
        />
      ))}
    </div>
  )
}
