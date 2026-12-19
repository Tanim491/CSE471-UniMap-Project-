import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { useCompare } from '../../context/CompareContext'
import { groupByUniversity } from './filters'
import { BoundsWatcher, boundsOf, FitToGroups, locateMe, MapHandle, meIcon, TILES, useClusters } from './mapUtils'
import { eur, ExpandIcon, localMoney, MinusIcon, niceDate, PlusIcon, programTitle, SearchIcon, TargetIcon, UniBadge } from './ui'

// Map version 1: "easy to understand" (Figma 02).
// Left: programs in the map area, cheapest first. Right: map with a legend,
// numbered rings for groups of programs, one dot per campus, a popup card.
export default function SimpleMap({ programs, onMapOnly }) {
  const groups = useMemo(() => groupByUniversity(programs), [programs])
  const [map, setMap] = useState(null)
  const [bounds, setBounds] = useState(null) // what the map shows now
  const [area, setArea] = useState(null) // bounds chosen with "Search this area"
  const [moved, setMoved] = useState(false)
  const [selected, setSelected] = useState(null) // { uniId, programId }
  const [me, setMe] = useState(null)
  const [locError, setLocError] = useState('')
  const listRef = useRef(null)
  const markMoved = useCallback(() => setMoved(true), [])

  const inside = (b, p) => b && b.contains([p.university.lat, p.university.lng])
  const mapped = programs.filter((p) => p.university.lat != null)
  const listed = useMemo(
    () => [...(area ? mapped.filter((p) => inside(area, p)) : mapped)].sort((a, b) => (a.netEur ?? 1e12) - (b.netEur ?? 1e12)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [programs, area],
  )
  const inView = bounds ? mapped.filter((p) => inside(bounds, p)).length : mapped.length

  // "4 results in Canada · Show →": the country with most programs outside the view
  const outside = useMemo(() => {
    if (!bounds) return null
    const counts = {}
    mapped.forEach((p) => {
      if (!inside(bounds, p)) counts[p.university.country] = (counts[p.university.country] || 0) + 1
    })
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]
    return top ? { country: top[0], count: top[1] } : null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bounds, programs])

  // Center the map a little below the campus so the popup card above the pin fits.
  // (Leaflet's own popup autoPan is off: together with the list updating on every
  // move it could pan back and forth forever.)
  const centerOn = useCallback(
    (lat, lng, zoom) => {
      if (!map) return
      const z = zoom ?? map.getZoom()
      const pt = map.project([lat, lng], z).subtract([0, 140])
      map.flyTo(map.unproject(pt, z), z, { duration: 0.6 })
    },
    [map],
  )

  const select = useCallback(
    (sel) => {
      setSelected(sel)
      const g = groups.find((x) => x.uni.id === sel.uniId)
      if (g) centerOn(g.uni.lat, g.uni.lng)
    },
    [groups, centerOn],
  )

  const focusProgram = (p) => {
    setSelected({ uniId: p.university.id, programId: p.id })
    centerOn(p.university.lat, p.university.lng, Math.max(map?.getZoom() ?? 4, 9))
  }

  const showCountry = (country) => {
    const gs = groups.filter((g) => g.uni.country === country)
    if (gs.length && map) map.flyToBounds(boundsOf(gs), { padding: [60, 60], maxZoom: 9, duration: 0.8 })
  }

  const selectedGroup = selected && groups.find((g) => g.uni.id === selected.uniId)

  return (
    <div className="grid gap-4 lg:grid-cols-[392px_1fr]">
      {/* ---------- list ---------- */}
      <div className="card flex max-h-[calc(100vh-200px)] min-h-[560px] flex-col overflow-hidden">
        <div className="border-b border-[#ebe8f5] px-5 py-4">
          <h2 className="text-[17px] font-bold text-ink">{listed.length} programs</h2>
          <p className="text-xs text-slate-500">
            {inView} in this map area · sorted by real cost
          </p>
          {area && (
            <button type="button" onClick={() => setArea(null)} className="mt-1 text-xs font-medium text-brand-600 hover:underline">
              Show all areas again
            </button>
          )}
        </div>
        <ul ref={listRef} className="flex-1 overflow-y-auto px-2 py-2">
          {listed.map((p) => {
            const on = selected?.programId === p.id
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => focusProgram(p)}
                  className={`flex w-full gap-3 rounded-xl border px-3 py-3.5 text-left transition-colors ${
                    on ? 'border-brand-400 bg-brand-50/60' : 'border-transparent hover:bg-[#f7f6fb]'
                  }`}
                >
                  <UniBadge uni={p.university} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-ink">{p.university.name}</span>
                    <span className="block truncate text-[13px] text-slate-500">{programTitle(p)}</span>
                    <span className="mt-1.5 flex items-center justify-between text-[13px]">
                      <span className="text-slate-600">Tuition {localMoney(p.tuition, p.currency)}</span>
                      <span className="font-semibold text-brand-600">{eur(p.netEur)} net/yr</span>
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
          {!listed.length && <li className="px-4 py-10 text-center text-sm text-slate-500">No programs in this area. Zoom out or clear the filters.</li>}
        </ul>
      </div>

      {/* ---------- map ---------- */}
      <div className="card relative h-[calc(100vh-200px)] min-h-[560px] overflow-hidden !rounded-2xl">
        <MapContainer center={[48, 10]} zoom={4} maxZoom={16} zoomControl={false} worldCopyJump className="h-full w-full">
          <TileLayer url={TILES.light.url} attribution={TILES.light.attribution} maxZoom={16} />
          <TileLayer url={TILES.lightLabels.url} maxZoom={16} />
          <MapHandle onReady={setMap} />
          <FitToGroups groups={groups} />
          <BoundsWatcher onChange={setBounds} />
          <MoveDetector onMove={markMoved} />
          <ClusterLayer groups={groups} selected={selected} onSelect={select} />
          {me && <Marker position={me} icon={meIcon} />}
          {selectedGroup && (
            <ProgramPopup group={selectedGroup} programId={selected.programId} onPick={(id) => setSelected({ ...selected, programId: id })} onClose={() => setSelected(null)} />
          )}
        </MapContainer>

        {/* legend */}
        <div className="pointer-events-none absolute left-5 top-5 z-[500] rounded-xl border border-[#ebe8f5] bg-white px-4 py-3 text-[13px] shadow-sm">
          <p className="flex items-center gap-2.5 text-ink">
            <span className="h-3 w-3 rounded-full bg-brand-600" /> Program
          </p>
          <p className="mt-1.5 flex items-center gap-2.5 text-ink">
            <span className="h-3.5 w-3.5 rounded-full border-2 border-brand-600 bg-white" /> Group of programs
          </p>
        </div>

        {/* search this area */}
        {moved && (
          <button
            type="button"
            onClick={() => {
              setArea(bounds)
              setMoved(false)
            }}
            className="absolute left-1/2 top-5 z-[500] flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#ebe8f5] bg-white px-5 py-2.5 text-sm font-medium text-brand-600 shadow-md hover:bg-brand-50"
          >
            <SearchIcon size={16} /> Search this area
          </button>
        )}

        {/* zoom, locate, map only */}
        <div className="absolute right-5 top-5 z-[500] flex flex-col gap-3">
          <div className="overflow-hidden rounded-xl border border-[#ebe8f5] bg-white shadow-sm">
            <button type="button" onClick={() => map?.zoomIn()} className="flex h-10 w-10 items-center justify-center text-ink hover:bg-[#f7f6fb]" aria-label="Zoom in">
              <PlusIcon />
            </button>
            <div className="h-px bg-[#ebe8f5]" />
            <button type="button" onClick={() => map?.zoomOut()} className="flex h-10 w-10 items-center justify-center text-ink hover:bg-[#f7f6fb]" aria-label="Zoom out">
              <MinusIcon />
            </button>
          </div>
          <button
            type="button"
            onClick={() => map && locateMe(map, (ll) => { setMe(ll); setLocError('') }, setLocError)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#ebe8f5] bg-white text-ink shadow-sm hover:bg-[#f7f6fb]"
            aria-label="My location"
            title="My location"
          >
            <TargetIcon />
          </button>
          <button
            type="button"
            onClick={onMapOnly}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm hover:bg-brand-700"
            aria-label="Map only"
            title="Map only (full screen)"
          >
            <ExpandIcon />
          </button>
        </div>

        {locError && (
          <div className="absolute right-20 top-[124px] z-[500] rounded-lg bg-ink px-3 py-2 text-xs text-white shadow">{locError}</div>
        )}

        {/* results outside the view */}
        {outside && (
          <div className="absolute bottom-5 left-5 z-[500] flex items-center gap-5 rounded-xl border border-[#ebe8f5] bg-white px-5 py-3 text-sm shadow-md">
            <span className="flex items-center gap-2.5 text-ink">
              <span className="h-3 w-3 rounded-full bg-amber-600" />
              {outside.count} result{outside.count > 1 ? 's' : ''} in {outside.country}
            </span>
            <button type="button" onClick={() => showCountry(outside.country)} className="font-medium text-brand-600 hover:underline">
              Show →
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function MoveDetector({ onMove }) {
  // only count moves the user made (drag, mouse wheel, double click),
  // not our own fitBounds / flyTo
  const map = useMap()
  useMapEvents({ dragend: onMove, dblclick: onMove })
  useEffect(() => {
    const el = map.getContainer()
    el.addEventListener('wheel', onMove, { passive: true })
    return () => el.removeEventListener('wheel', onMove)
  }, [map, onMove])
  return null
}

const dotIcon = (selected) =>
  L.divIcon({
    className: 'um-pin',
    html: selected
      ? '<div style="width:46px;height:46px;border-radius:50%;background:rgba(108,76,241,.18);display:flex;align-items:center;justify-content:center"><div style="width:26px;height:26px;border-radius:50%;background:#3d2a8c;border:4px solid #fff;box-shadow:0 0 0 2px #6c4cf1,0 2px 6px rgba(0,0,0,.3)"></div></div>'
      : '<div style="width:24px;height:24px;border-radius:50%;background:#6c4cf1;border:4px solid #fff;box-shadow:0 0 0 1.5px #6c4cf1,0 2px 5px rgba(0,0,0,.25)"></div>',
    iconSize: selected ? [46, 46] : [24, 24],
    iconAnchor: selected ? [23, 23] : [12, 12],
  })

const ringIcon = (count) =>
  L.divIcon({
    className: 'um-cluster',
    html: `<div style="width:42px;height:42px;border-radius:50%;background:#fff;border:3px solid #6c4cf1;color:#6c4cf1;font:700 14px Inter,system-ui;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(108,76,241,.25)">${count}</div>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  })

function ClusterLayer({ groups, selected, onSelect }) {
  const map = useMap()
  const clusters = useClusters(groups)
  return clusters.map((c) => {
    if (c.members.length > 1) {
      return (
        <Marker
          key={c.key}
          position={[c.lat, c.lng]}
          icon={ringIcon(c.count)}
          eventHandlers={{ click: () => map.flyToBounds(boundsOf(c.members), { padding: [80, 80], maxZoom: 12, duration: 0.6 }) }}
        />
      )
    }
    const g = c.members[0]
    const isSel = selected?.uniId === g.uni.id
    // one campus with several programs still shows a ring with the count
    const icon = g.programs.length > 1 && !isSel ? ringIcon(g.programs.length) : dotIcon(isSel)
    return (
      <Marker
        key={c.key}
        position={[g.uni.lat, g.uni.lng]}
        icon={icon}
        zIndexOffset={isSel ? 1000 : 0}
        eventHandlers={{ click: () => onSelect({ uniId: g.uni.id, programId: [...g.programs].sort((a, b) => (a.netEur ?? 1e12) - (b.netEur ?? 1e12))[0].id }) }}
      />
    )
  })
}

// White card above the selected campus (Figma 02 popup)
function ProgramPopup({ group, programId, onPick, onClose }) {
  const { has, toggle, full } = useCompare()
  const p = group.programs.find((x) => x.id === programId) || group.programs[0]
  const picked = has(p.id)
  return (
    <Popup
      position={[group.uni.lat, group.uni.lng]}
      className="um-popup"
      offset={[0, -14]}
      autoPan={false}
      eventHandlers={{ remove: onClose }}
    >
      <div className="p-4 font-sans">
        <div className="flex gap-3">
          <UniBadge uni={group.uni} size="md" />
          <div className="min-w-0">
            <p className="text-[15px] font-bold leading-snug text-ink">{group.uni.name}</p>
            <p className="text-[13px] text-slate-500">
              {programTitle(p)} · {group.uni.city}
            </p>
          </div>
        </div>
        {group.programs.length > 1 && (
          <select
            value={p.id}
            onChange={(e) => onPick(Number(e.target.value))}
            className="mt-3 w-full rounded-lg border border-[#e3e0ee] px-2 py-1.5 text-[13px]"
          >
            {group.programs.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} ({x.degree})
              </option>
            ))}
          </select>
        )}
        <div className="my-3 h-px bg-[#ebe8f5]" />
        <dl className="space-y-1.5 text-[13px]">
          <div className="flex justify-between">
            <dt className="text-slate-500">Tuition</dt>
            <dd className="font-medium text-ink">{localMoney(p.tuition, p.currency)} / yr</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Real net cost</dt>
            <dd className="font-semibold text-brand-600">{eur(p.netEur)} / yr</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Deadline</dt>
            <dd className="font-medium text-ink">{niceDate(p.deadline)}</dd>
          </div>
        </dl>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link
            to={`/student/cost-estimator?program=${p.id}`}
            className="rounded-xl border border-[#e3e0ee] py-2.5 text-center text-[13px] font-semibold !text-ink hover:bg-[#f7f6fb]"
          >
            View details
          </Link>
          <button
            type="button"
            disabled={!picked && full}
            onClick={() => toggle(p.id)}
            className={`rounded-xl py-2.5 text-[13px] font-semibold ${
              picked ? 'bg-brand-50 text-brand-700' : 'bg-brand-600 text-white hover:bg-brand-700'
            } disabled:opacity-50`}
          >
            {picked ? '✓ In compare' : '+ Compare'}
          </button>
        </div>
      </div>
    </Popup>
  )
}
