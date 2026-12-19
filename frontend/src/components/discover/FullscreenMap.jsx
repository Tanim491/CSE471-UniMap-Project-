import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { MapContainer, Marker, ScaleControl, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import api from '../../api/client'
import { useCompare } from '../../context/CompareContext'
import { groupByUniversity } from './filters'
import { BoundsWatcher, FitToGroups, locateMe, MapHandle, meIcon, TILES } from './mapUtils'
import {
  BookmarkIcon,
  CapIcon,
  ChevronLeft,
  CloseIcon,
  CompareIcon,
  DirectionsIcon,
  eur,
  GlobeIcon,
  localMoney,
  MenuIcon,
  MinusIcon,
  niceDate,
  PinIcon,
  PlusIcon,
  programTitle,
  SearchIcon,
  ShareIcon,
  TargetIcon,
  WalletIcon,
  ClockIcon,
} from './ui'

// Map version 2: full screen, laid out like Google Maps.
// Opened by "Map only". Esc or the X closes it.
// Tiles: Esri street map, satellite and topo layers; no API key needed.

const G = {
  blue: '#1a73e8',
  text: '#202124',
  sub: '#70757a',
  line: '#e8eaed',
  green: '#188038',
  red: '#d93025',
}

const CHIPS = [
  { id: 'all', label: 'Universities', icon: '🎓', test: () => true },
  { id: 'cheap', label: 'Under €10k / yr', icon: '💶', test: (p) => p.netEur != null && p.netEur <= 10000 },
  { id: 'top100', label: 'Top 100', icon: '🏆', test: (p) => p.university.ranking && p.university.ranking <= 100 },
  { id: 'sch', label: 'Scholarships', icon: '🎁', test: (p) => p.scholarships.length > 0 },
  { id: 'open', label: 'Deadline open', icon: '⏰', test: (p) => p.deadline && p.deadline >= new Date().toISOString().slice(0, 10) },
]

export default function FullscreenMap({ programs, onClose, initialUniId }) {
  const [map, setMap] = useState(null)
  const [layer, setLayer] = useState('road') // road | satellite | terrain
  const [chip, setChip] = useState('all')
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const [places, setPlaces] = useState([]) // Nominatim results
  const [placePin, setPlacePin] = useState(null) // { lat, lng, name }
  const [panel, setPanel] = useState(initialUniId ? 'details' : null) // null | results | details
  const [collapsed, setCollapsed] = useState(false)
  const [uniId, setUniId] = useState(initialUniId || null)
  const [area, setArea] = useState(null)
  const [bounds, setBounds] = useState(null)
  const [moved, setMoved] = useState(false)
  const [zoom, setZoom] = useState(4)
  const [me, setMe] = useState(null)
  const [toast, setToast] = useState('')
  const markMoved = useCallback(() => setMoved(true), [])

  // programs after the chip + "search this area"
  const chipTest = CHIPS.find((c) => c.id === chip).test
  const visible = useMemo(
    () => programs.filter((p) => chipTest(p) && (!area || area.contains([p.university.lat ?? 0, p.university.lng ?? 0]))),
    [programs, chipTest, area],
  )
  const groups = useMemo(() => groupByUniversity(visible), [visible])
  const allGroups = useMemo(() => groupByUniversity(programs), [programs])
  const selected = allGroups.find((g) => g.uni.id === uniId)

  // Esc: close details first, then the whole map. Lock page scroll meanwhile.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (panel) setPanel(null)
      else onClose()
    }
    document.addEventListener('keydown', onKey)
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = old
    }
  }, [panel, onClose])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2600)
    return () => clearTimeout(t)
  }, [toast])

  // Place search (OpenStreetMap Nominatim), 450 ms after typing stops.
  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) {
      setPlaces([])
      return
    }
    const t = setTimeout(() => {
      fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=4&q=${encodeURIComponent(q)}`, {
        headers: { 'Accept-Language': 'en' },
      })
        .then((r) => r.json())
        .then((rows) => setPlaces(rows.map((r) => ({ name: r.display_name, lat: Number(r.lat), lng: Number(r.lon), type: r.type }))))
        .catch(() => setPlaces([]))
    }, 450)
    return () => clearTimeout(t)
  }, [query])

  const q = query.trim().toLowerCase()
  const uniMatches = q
    ? allGroups.filter((g) => g.uni.name.toLowerCase().includes(q) || g.uni.city.toLowerCase().includes(q) || g.uni.country.toLowerCase().includes(q)).slice(0, 5)
    : allGroups.slice(0, 5)
  const programMatches = q ? programs.filter((p) => p.name.toLowerCase().includes(q) || p.field.toLowerCase().includes(q)).slice(0, 3) : []

  const openUni = useCallback(
    (id, fly = true) => {
      setUniId(id)
      setPanel('details')
      setCollapsed(false)
      setFocused(false)
      const g = allGroups.find((x) => x.uni.id === id)
      if (g && map && fly) map.flyTo([g.uni.lat, g.uni.lng], Math.max(map.getZoom(), 14), { duration: 0.8 })
    },
    [allGroups, map],
  )

  const submitSearch = (e) => {
    e?.preventDefault()
    setFocused(false)
    if (uniMatches.length === 1) return openUni(uniMatches[0].uni.id)
    if (uniMatches.length > 1 || programMatches.length) {
      setPanel('results')
      setCollapsed(false)
      return
    }
    if (places[0]) goPlace(places[0])
  }

  const goPlace = (pl) => {
    setPlacePin(pl)
    setFocused(false)
    setQuery(pl.name.split(',')[0])
    map?.flyTo([pl.lat, pl.lng], 12, { duration: 0.8 })
  }

  const resultsList = q ? [...new Map([...uniMatches, ...programMatches.map((p) => allGroups.find((g) => g.uni.id === p.university.id))].filter(Boolean).map((g) => [g.uni.id, g])).values()] : groups
  const panelOpen = panel && !collapsed

  const content = (
    <div className="fixed inset-0 z-[3000] bg-[#e5e3df] font-[Roboto,Arial,sans-serif]" role="dialog" aria-label="Full screen map">
      <MapContainer center={[48, 10]} zoom={4} zoomControl={false} attributionControl worldCopyJump className="h-full w-full">
        {layer === 'road' && <TileLayer key="road" url={TILES.road.url} attribution={TILES.road.attribution} />}
        {layer === 'satellite' && (
          <>
            <TileLayer key="sat" url={TILES.satellite.url} attribution={TILES.satellite.attribution} maxZoom={19} />
            <TileLayer key="satl" url={TILES.satelliteLabels.url} />
          </>
        )}
        {layer === 'terrain' && <TileLayer key="ter" url={TILES.terrain.url} attribution={TILES.terrain.attribution} maxZoom={19} />}
        <MapHandle onReady={setMap} />
        {!initialUniId && <FitToGroups groups={allGroups} padding={[80, 80]} maxZoom={6} />}
        <InitialFocus group={initialUniId ? selected : null} />
        <BoundsWatcher onChange={setBounds} />
        <ZoomWatcher onZoom={setZoom} onUserMove={markMoved} />
        <ScaleControl position="bottomright" imperial={false} />
        {groups.map((g) => (
          <Marker
            key={g.uni.id}
            position={[g.uni.lat, g.uni.lng]}
            icon={redPin(g.uni.id === uniId)}
            zIndexOffset={g.uni.id === uniId ? 1000 : 0}
            eventHandlers={{ click: () => openUni(g.uni.id, false) }}
          >
            {zoom >= 5 && (
              <Tooltip permanent direction="right" offset={[10, -20]} className="gm-label">
                {g.uni.name}
              </Tooltip>
            )}
          </Marker>
        ))}
        {placePin && <Marker position={[placePin.lat, placePin.lng]} icon={placeIcon} />}
        {me && <Marker position={me} icon={meIcon} />}
      </MapContainer>

      {/* ---------- side panel ---------- */}
      {panelOpen && (
        <div className="absolute bottom-0 left-0 top-0 z-[1001] flex w-[408px] max-w-[100vw] flex-col bg-white shadow-[0_0_20px_rgba(0,0,0,0.3)]">
          <div className="h-[76px] shrink-0" />
          {panel === 'details' && selected ? (
            <DetailsPanel group={selected} onToast={setToast} />
          ) : (
            <ResultsPanel list={resultsList} onOpen={openUni} hoverId={uniId} title={q ? `Results for “${query.trim()}”` : 'Universities in view'} />
          )}
        </div>
      )}
      {panel && (
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="absolute top-1/2 z-[1002] flex h-12 w-[23px] -translate-y-1/2 items-center justify-center rounded-r-lg border border-l-0 border-[#dadce0] bg-white text-[#5f6368] shadow-[2px_0_4px_rgba(0,0,0,0.15)]"
          style={{ left: collapsed ? 0 : 408 }}
          aria-label={collapsed ? 'Expand side panel' : 'Collapse side panel'}
        >
          <span style={{ transform: collapsed ? 'rotate(180deg)' : 'none' }}>
            <ChevronLeft size={16} />
          </span>
        </button>
      )}

      {/* ---------- search box + suggestions ---------- */}
      <div className="absolute left-4 top-3 z-[1003] w-[376px] max-w-[calc(100vw-32px)]">
        <form
          onSubmit={submitSearch}
          className={`flex h-12 items-center bg-white pl-1 pr-2 shadow-[0_2px_4px_rgba(0,0,0,0.2),0_-1px_0_rgba(0,0,0,0.02)] ${
            focused && (uniMatches.length || places.length) ? 'rounded-t-[24px]' : 'rounded-[24px]'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setPanel(panel === 'results' ? null : 'results')
              setCollapsed(false)
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#5f6368] hover:bg-[#f1f3f4]"
            aria-label="Show list"
          >
            <MenuIcon size={20} />
          </button>
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setFocused(true)
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            placeholder="Search universities, cities, places"
            className="min-w-0 flex-1 bg-transparent px-2 text-[15px] text-[#202124] placeholder:text-[#70757a] focus:outline-none"
          />
          <button type="submit" className="flex h-10 w-10 items-center justify-center rounded-full text-[#5f6368] hover:bg-[#f1f3f4]" aria-label="Search">
            <SearchIcon size={20} />
          </button>
          {(query || panel) && (
            <>
              <span className="mx-1 h-6 w-px bg-[#dadce0]" />
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setPanel(null)
                  setPlacePin(null)
                  setUniId(null)
                }}
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#5f6368] hover:bg-[#f1f3f4]"
                aria-label="Clear search"
              >
                <CloseIcon size={20} />
              </button>
            </>
          )}
          {!query && !panel && (
            <>
              <span className="mx-1 h-6 w-px bg-[#dadce0]" />
              <a
                href={selected ? directionsUrl(selected.uni) : 'https://www.openstreetmap.org/directions'}
                target="_blank"
                rel="noreferrer"
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#1a73e8] hover:bg-[#f1f3f4]"
                aria-label="Directions"
                title="Directions"
              >
                <DirectionsIcon size={22} />
              </a>
            </>
          )}
        </form>

        {focused && (uniMatches.length > 0 || places.length > 0 || programMatches.length > 0) && (
          <div className="overflow-hidden rounded-b-[24px] border-t border-[#e8eaed] bg-white pb-2 shadow-[0_4px_6px_rgba(0,0,0,0.2)]">
            {uniMatches.map((g) => (
              <SuggestRow key={`u${g.uni.id}`} icon={<CapIcon size={18} />} title={g.uni.name} sub={`${g.uni.city}, ${g.uni.country}`} onPick={() => openUni(g.uni.id)} />
            ))}
            {programMatches.map((p) => (
              <SuggestRow key={`p${p.id}`} icon={<SearchIcon size={18} />} title={p.name} sub={p.university.name} onPick={() => openUni(p.university.id)} />
            ))}
            {places.map((pl, i) => (
              <SuggestRow key={`pl${i}`} icon={<PinIcon size={18} />} title={pl.name.split(',')[0]} sub={pl.name.split(',').slice(1, 4).join(',')} onPick={() => goPlace(pl)} />
            ))}
          </div>
        )}
      </div>

      {/* ---------- category chips ---------- */}
      <div
        className="absolute top-3 z-[1002] flex gap-2 overflow-x-auto pb-2 pr-24"
        style={{ left: panelOpen ? 424 : 408, right: 0 }}
      >
        {CHIPS.map((c) => {
          const on = chip === c.id
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setChip(on && c.id !== 'all' ? 'all' : c.id)}
              className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium shadow-[0_1px_2px_rgba(60,64,67,0.3),0_1px_3px_1px_rgba(60,64,67,0.15)] ${
                on ? 'bg-[#e8f0fe] text-[#1967d2]' : 'bg-white text-[#3c4043] hover:bg-[#f8f9fa]'
              }`}
            >
              <span>{c.icon}</span>
              {c.label}
            </button>
          )
        })}
      </div>

      {/* ---------- exit (top right) ---------- */}
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-3 z-[1003] flex h-10 items-center gap-2 rounded-full bg-white pl-3 pr-4 text-sm font-medium text-[#3c4043] shadow-[0_1px_2px_rgba(60,64,67,0.3),0_1px_3px_1px_rgba(60,64,67,0.15)] hover:bg-[#f8f9fa]"
        title="Exit map (Esc)"
      >
        <CloseIcon size={18} /> Exit map
      </button>

      {/* ---------- search this area ---------- */}
      {moved && (
        <button
          type="button"
          onClick={() => {
            setArea(bounds)
            setMoved(false)
            setPanel('results')
            setCollapsed(false)
          }}
          className="absolute top-[60px] z-[1002] flex h-9 -translate-x-1/2 items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-[#1a73e8] shadow-[0_1px_2px_rgba(60,64,67,0.3),0_2px_6px_2px_rgba(60,64,67,0.15)] hover:bg-[#f8f9fa]"
          style={{ left: panelOpen ? 'calc(50% + 204px)' : '50%' }}
        >
          <SearchIcon size={16} /> Search this area
        </button>
      )}
      {area && !moved && (
        <button
          type="button"
          onClick={() => setArea(null)}
          className="absolute top-[60px] z-[1002] flex h-9 -translate-x-1/2 items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-[#3c4043] shadow"
          style={{ left: panelOpen ? 'calc(50% + 204px)' : '50%' }}
        >
          Showing this area only · <span className="text-[#1a73e8]">Show all</span>
        </button>
      )}

      {/* ---------- layers (bottom left) ---------- */}
      <LayersSwitch layer={layer} setLayer={setLayer} left={panelOpen ? 424 : 16} />

      {/* ---------- bottom-right controls ---------- */}
      <div className="absolute bottom-[110px] right-[10px] z-[1001] flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={() => map && locateMe(map, (ll) => setMe(ll), setToast)}
          className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-[#666] shadow-[0_1px_4px_rgba(0,0,0,0.3)] hover:text-[#333]"
          aria-label="Show your location"
          title="Show your location"
        >
          <TargetIcon size={20} />
        </button>
        <div className="flex w-10 flex-col overflow-hidden rounded-lg bg-white shadow-[0_1px_4px_rgba(0,0,0,0.3)]">
          <button type="button" onClick={() => map?.zoomIn()} className="flex h-10 items-center justify-center text-[#666] hover:text-[#333]" aria-label="Zoom in">
            <PlusIcon size={20} />
          </button>
          <span className="mx-2 h-px bg-[#e6e6e6]" />
          <button type="button" onClick={() => map?.zoomOut()} className="flex h-10 items-center justify-center text-[#666] hover:text-[#333]" aria-label="Zoom out">
            <MinusIcon size={20} />
          </button>
        </div>
      </div>

      {toast && (
        <div className="absolute bottom-8 left-1/2 z-[1004] -translate-x-1/2 rounded bg-[#323232] px-6 py-3 text-sm text-white shadow-lg">{toast}</div>
      )}
    </div>
  )

  return createPortal(content, document.body)
}

// ---------------------------------------------------------------------------

function InitialFocus({ group }) {
  const map = useMap()
  useEffect(() => {
    if (group) map.setView([group.uni.lat, group.uni.lng], 14)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

function ZoomWatcher({ onZoom, onUserMove }) {
  const map = useMap()
  useMapEvents({ zoomend: () => onZoom(map.getZoom()), dragend: onUserMove })
  useEffect(() => {
    onZoom(map.getZoom())
    const el = map.getContainer()
    el.addEventListener('wheel', onUserMove, { passive: true })
    return () => el.removeEventListener('wheel', onUserMove)
  }, [map, onZoom, onUserMove])
  return null
}

// Red teardrop pin with a dark dot, like Google's.
const redPin = (big) => {
  const w = big ? 36 : 27
  const h = big ? 52 : 39
  return L.divIcon({
    className: 'gm-pin',
    html: `<svg width="${w}" height="${h}" viewBox="0 0 27 39" style="filter:drop-shadow(0 2px 2px rgba(0,0,0,.3))"><path d="M13.5 0C6 0 0 6 0 13.4 0 23.5 13.5 39 13.5 39S27 23.5 27 13.4C27 6 21 0 13.5 0z" fill="#ea4335" stroke="#b31412" stroke-width="1"/><circle cx="13.5" cy="13.5" r="5" fill="#b31412"/></svg>`,
    iconSize: [w, h],
    iconAnchor: [w / 2, h],
  })
}

const placeIcon = L.divIcon({
  className: 'gm-pin',
  html: '<svg width="27" height="39" viewBox="0 0 27 39" style="filter:drop-shadow(0 2px 2px rgba(0,0,0,.3))"><path d="M13.5 0C6 0 0 6 0 13.4 0 23.5 13.5 39 13.5 39S27 23.5 27 13.4C27 6 21 0 13.5 0z" fill="#1a73e8" stroke="#1557b0"/><circle cx="13.5" cy="13.5" r="5" fill="#fff"/></svg>',
  iconSize: [27, 39],
  iconAnchor: [13.5, 39],
})

function directionsUrl(uni) {
  return `https://www.google.com/maps/dir/?api=1&destination=${uni.lat},${uni.lng}`
}

function SuggestRow({ icon, title, sub, onPick }) {
  return (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onPick} className="flex w-full items-center gap-4 px-4 py-2 text-left hover:bg-[#f1f3f4]">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f1f3f4] text-[#5f6368]">{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-[14px] text-[#202124]">{title}</span>
        <span className="block truncate text-[12px] text-[#70757a]">{sub}</span>
      </span>
    </button>
  )
}

// Bottom-left "Layers" square: click swaps Map <-> Satellite, hover shows Terrain too.
function LayersSwitch({ layer, setLayer, left }) {
  const [open, setOpen] = useState(false)
  const preview = {
    road: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/5/10/17',
    satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/5/10/17',
    terrain: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/5/10/17',
  }
  const other = layer === 'road' ? 'satellite' : 'road'
  const names = { road: 'Map', satellite: 'Satellite', terrain: 'Terrain' }
  return (
    <div className="absolute bottom-6 z-[1002] flex items-end gap-2" style={{ left }} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        onClick={() => setLayer(other)}
        className="relative h-[76px] w-[76px] overflow-hidden rounded-lg border-2 border-white bg-cover shadow-[0_1px_4px_rgba(0,0,0,0.4)]"
        style={{ backgroundImage: `url(${preview[other]})` }}
        aria-label={`Switch to ${names[other]}`}
      >
        <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-black/70 to-transparent pb-1 pt-4 text-[11px] font-medium text-white">
          ◈ Layers
        </span>
      </button>
      {open && (
        <div className="flex gap-1 rounded-lg bg-white p-1.5 shadow-[0_1px_4px_rgba(0,0,0,0.3)]">
          {['road', 'satellite', 'terrain'].map((k) => (
            <button key={k} type="button" onClick={() => setLayer(k)} className="flex w-14 flex-col items-center gap-1 text-[11px] text-[#3c4043]">
              <span
                className={`h-10 w-10 rounded-md bg-cover ${layer === k ? 'ring-2 ring-[#1a73e8]' : 'ring-1 ring-[#dadce0]'}`}
                style={{ backgroundImage: `url(${preview[k]})` }}
              />
              <span className={layer === k ? 'font-semibold text-[#1a73e8]' : ''}>{names[k]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function ResultsPanel({ list, onOpen, hoverId, title }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-[#e8eaed] px-6 pb-3">
        <h2 className="text-[20px] text-[#202124]">{title}</h2>
        <p className="text-[13px] text-[#70757a]">{list.length} places</p>
      </div>
      <ul className="flex-1 overflow-y-auto">
        {list.map((g) => {
          const cheapest = [...g.programs].sort((a, b) => (a.netEur ?? 1e12) - (b.netEur ?? 1e12))[0]
          const next = nextDeadline(g.programs)
          return (
            <li key={g.uni.id} className={`border-b border-[#e8eaed] ${hoverId === g.uni.id ? 'bg-[#f1f3f4]' : ''}`}>
              <button type="button" onClick={() => onOpen(g.uni.id)} className="flex w-full gap-3 px-6 py-4 text-left hover:bg-[#f8f9fa]">
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-medium text-[#202124]">{g.uni.name}</span>
                  {g.uni.ranking && (
                    <span className="mt-0.5 block text-[14px] text-[#70757a]">
                      <span className="text-[#202124]">QS #{g.uni.ranking}</span> · World ranking
                    </span>
                  )}
                  <span className="block text-[14px] text-[#70757a]">
                    University · {g.uni.city}, {g.uni.country}
                  </span>
                  <span className="block text-[14px] text-[#70757a]">
                    {g.programs.length} program{g.programs.length > 1 ? 's' : ''} · from {eur(cheapest?.netEur)} / yr real cost
                  </span>
                  {next && (
                    <span className="block text-[14px]">
                      <span style={{ color: G.green }}>Applications open</span>
                      <span className="text-[#70757a]"> · Closes {niceDate(next)}</span>
                    </span>
                  )}
                </span>
                <span className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-lg text-2xl font-bold text-white" style={{ background: g.uni.color }}>
                  {g.uni.initials}
                </span>
              </button>
            </li>
          )
        })}
        {!list.length && <li className="px-6 py-10 text-center text-sm text-[#70757a]">No universities here. Try another chip or zoom out.</li>}
      </ul>
    </div>
  )
}

function nextDeadline(programs) {
  const today = new Date().toISOString().slice(0, 10)
  return programs.map((p) => p.deadline).filter((d) => d && d >= today).sort()[0] || null
}

// Wikipedia summary (photo + short text) for the details panel.
const wikiCache = {}
function useWiki(title) {
  const [data, setData] = useState(wikiCache[title] || null)
  useEffect(() => {
    if (!title) return
    if (wikiCache[title]) {
      setData(wikiCache[title])
      return
    }
    setData(null)
    let alive = true
    fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const v = d && d.type !== 'disambiguation' ? { image: d.originalimage?.source || d.thumbnail?.source, text: d.extract, url: d.content_urls?.desktop?.page } : {}
        wikiCache[title] = v
        if (alive) setData(v)
      })
      .catch(() => alive && setData({}))
    return () => {
      alive = false
    }
  }, [title])
  return data
}

function DetailsPanel({ group, onToast }) {
  const { uni, programs } = group
  const [tab, setTab] = useState('overview')
  const wiki = useWiki(uni.name)
  const { has, toggle, full } = useCompare()
  const sorted = useMemo(() => [...programs].sort((a, b) => (a.netEur ?? 1e12) - (b.netEur ?? 1e12)), [programs])
  const cheapest = sorted[0]
  const next = nextDeadline(programs)
  const scholarships = [...new Map(programs.flatMap((p) => p.scholarships).map((s) => [s.id, s])).values()]
  const scrollRef = useRef(null)

  useEffect(() => {
    setTab('overview')
    scrollRef.current?.scrollTo(0, 0)
  }, [uni.id])

  const save = async () => {
    try {
      await api.post('/api/student/shortlists', { program_id: cheapest.id })
      onToast(`Saved ${cheapest.name} to your shortlist`)
    } catch (err) {
      onToast(err?.response?.data?.detail || 'Could not save to shortlist')
    }
  }
  const share = async () => {
    const url = `${window.location.origin}/student/universities?view=map&full=1&uni=${uni.id}`
    try {
      await navigator.clipboard.writeText(url)
      onToast('Link copied')
    } catch {
      onToast(url)
    }
  }
  const compareCheapest = () => {
    if (!has(cheapest.id) && full) return onToast('Compare is full (4 programs)')
    toggle(cheapest.id)
    onToast(has(cheapest.id) ? 'Removed from compare' : `Added ${cheapest.name} to compare`)
  }

  return (
    <div ref={scrollRef} className="-mt-[76px] flex-1 overflow-y-auto">
      {/* hero photo */}
      <div className="relative h-[240px] w-full bg-cover bg-center" style={{ background: wiki?.image ? `center/cover url(${wiki.image})` : uni.color }}>
        {!wiki?.image && <span className="absolute inset-0 flex items-center justify-center text-6xl font-bold text-white/90">{uni.initials}</span>}
      </div>

      <div className="px-6 pb-2 pt-5">
        <h1 className="text-[22px] leading-7 text-[#202124]">{uni.name}</h1>
        {uni.ranking && (
          <p className="mt-1 text-[14px] text-[#70757a]">
            <span className="text-[#202124]">QS #{uni.ranking}</span> · QS World University Rankings
          </p>
        )}
        <p className="text-[14px] text-[#70757a]">University · {uni.city}</p>
      </div>

      {/* tabs */}
      <div className="flex border-b border-[#e8eaed] px-4">
        {[
          ['overview', 'Overview'],
          ['programs', `Programs (${programs.length})`],
          ['about', 'About'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`relative px-4 py-3 text-[14px] font-medium ${tab === id ? 'text-[#1a73e8]' : 'text-[#5f6368] hover:text-[#202124]'}`}
          >
            {label}
            {tab === id && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t bg-[#1a73e8]" />}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          {/* round action buttons */}
          <div className="flex justify-around border-b border-[#e8eaed] px-3 py-4">
            <RoundAction label="Directions" primary href={directionsUrl(uni)} icon={<DirectionsIcon size={20} />} />
            <RoundAction label="Save" onClick={save} icon={<BookmarkIcon size={18} />} />
            <RoundAction label={has(cheapest.id) ? 'Comparing' : 'Compare'} onClick={compareCheapest} icon={<CompareIcon size={18} />} />
            {uni.website && <RoundAction label="Website" href={uni.website} icon={<GlobeIcon size={18} />} />}
            <RoundAction label="Share" onClick={share} icon={<ShareIcon size={18} />} />
          </div>

          <ul className="py-2 text-[14px] text-[#202124]">
            <InfoRow icon={<PinIcon size={20} />}>
              {uni.city}, {uni.country}
              <span className="block text-[12px] text-[#70757a]">
                {uni.lat.toFixed(4)}, {uni.lng.toFixed(4)}
              </span>
            </InfoRow>
            {next && (
              <InfoRow icon={<ClockIcon size={20} />}>
                <span style={{ color: G.green }}>Applications open</span> · Next deadline {niceDate(next)}
              </InfoRow>
            )}
            <InfoRow icon={<WalletIcon size={20} />}>
              Real net cost from <b className="text-[#202124]">{eur(cheapest?.netEur)}</b> / year
              <span className="block text-[12px] text-[#70757a]">Shared flat, typical part-time work, no scholarship</span>
            </InfoRow>
            {uni.website && (
              <InfoRow icon={<GlobeIcon size={20} />}>
                <a href={uni.website} target="_blank" rel="noreferrer" className="text-[#1a73e8] hover:underline">
                  {uni.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                </a>
              </InfoRow>
            )}
            <InfoRow icon={<CapIcon size={20} />}>
              {programs.length} program{programs.length > 1 ? 's' : ''} · {[...new Set(programs.map((p) => p.degree))].join(', ')}
            </InfoRow>
            {scholarships.length > 0 && (
              <InfoRow icon={<span className="text-lg">🎁</span>}>
                {scholarships.length} scholarship{scholarships.length > 1 ? 's' : ''}: {scholarships.slice(0, 2).map((s) => s.name).join(', ')}
                {scholarships.length > 2 ? '…' : ''}
              </InfoRow>
            )}
          </ul>

          {wiki?.text && (
            <div className="border-t border-[#e8eaed] px-6 py-4">
              <p className="text-[14px] leading-6 text-[#3c4043]">{wiki.text.length > 260 ? wiki.text.slice(0, 260) + '…' : wiki.text}</p>
              <button type="button" onClick={() => setTab('about')} className="mt-1 text-[14px] font-medium text-[#1a73e8]">
                More
              </button>
            </div>
          )}
        </>
      )}

      {tab === 'programs' && (
        <ul>
          {sorted.map((p) => (
            <li key={p.id} className="border-b border-[#e8eaed] px-6 py-4">
              <p className="text-[15px] font-medium text-[#202124]">{programTitle(p)}</p>
              <p className="text-[13px] text-[#70757a]">
                {p.degree} · {p.field} · {p.language}
              </p>
              <p className="mt-1 text-[13px] text-[#3c4043]">
                Tuition {localMoney(p.tuition, p.currency)} / yr · <span className="font-medium text-[#1a73e8]">{eur(p.netEur)} real net / yr</span>
              </p>
              <p className="text-[13px] text-[#70757a]">Deadline {niceDate(p.deadline)}</p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  disabled={!has(p.id) && full}
                  onClick={() => toggle(p.id)}
                  className={`rounded-full border px-3 py-1.5 text-[13px] font-medium ${
                    has(p.id) ? 'border-[#1a73e8] bg-[#e8f0fe] text-[#1967d2]' : 'border-[#dadce0] text-[#1a73e8] hover:bg-[#f8f9fa]'
                  } disabled:opacity-50`}
                >
                  {has(p.id) ? '✓ Comparing' : '+ Compare'}
                </button>
                <Link to={`/student/cost-estimator?program=${p.id}`} className="rounded-full border border-[#dadce0] px-3 py-1.5 text-[13px] font-medium text-[#1a73e8] hover:bg-[#f8f9fa]">
                  Estimate cost
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      {tab === 'about' && (
        <div className="px-6 py-4 text-[14px] leading-6 text-[#3c4043]">
          {wiki === null && <p className="text-[#70757a]">Loading…</p>}
          {wiki && !wiki.text && <p className="text-[#70757a]">No description found.</p>}
          {wiki?.text && (
            <>
              <p>{wiki.text}</p>
              {wiki.url && (
                <a href={wiki.url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[#1a73e8] hover:underline">
                  Source: Wikipedia
                </a>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}

function RoundAction({ label, icon, onClick, href, primary }) {
  const circle = (
    <span
      className={`flex h-10 w-10 items-center justify-center rounded-full ${
        primary ? 'bg-[#1a73e8] text-white' : 'border border-[#dadce0] bg-white text-[#1a73e8]'
      }`}
    >
      {icon}
    </span>
  )
  const cls = 'flex w-[68px] flex-col items-center gap-1.5 text-[12px] font-medium text-[#1a73e8]'
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>
      {circle}
      {label}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {circle}
      {label}
    </button>
  )
}

function InfoRow({ icon, children }) {
  return (
    <li className="flex items-start gap-6 px-6 py-3 hover:bg-[#f8f9fa]">
      <span className="mt-0.5 shrink-0 text-[#1a73e8]">{icon}</span>
      <span className="min-w-0">{children}</span>
    </li>
  )
}
