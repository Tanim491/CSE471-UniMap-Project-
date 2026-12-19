import { useEffect, useState } from 'react'
import { useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'

// Tile layers (free, no API key). Attribution must stay visible.
export const TILES = {
  // clean light-grey map for the simple map (Figma 02 look) + place labels
  light: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
    maxZoom: 16,
  },
  lightLabels: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 16,
  },
  // street map for the full-screen map (Google-like colours)
  road: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, USGS, &copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
  // satellite photos + place labels on top
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
  },
  satelliteLabels: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  },
  // terrain (shaded relief + labels)
  terrain: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, FAO, NOAA, USGS, &copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
}


// Group campuses that sit closer than `radius` pixels at the current zoom.
// groups = [{ uni, programs }] -> clusters = [{ key, lat, lng, members: [group], count }]
export function useClusters(groups, radius = 52) {
  const map = useMap()
  const [zoom, setZoom] = useState(map.getZoom())
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })

  const clusters = []
  groups.forEach((g) => {
    const pt = map.project([g.uni.lat, g.uni.lng], zoom)
    const near = clusters.find((c) => c.pt.distanceTo(pt) < radius)
    if (near) {
      near.members.push(g)
    } else {
      clusters.push({ pt, members: [g] })
    }
  })
  return clusters.map((c) => {
    const lat = c.members.reduce((s, g) => s + g.uni.lat, 0) / c.members.length
    const lng = c.members.reduce((s, g) => s + g.uni.lng, 0) / c.members.length
    return {
      key: c.members.map((g) => g.uni.id).join('-'),
      lat,
      lng,
      members: c.members,
      count: c.members.reduce((s, g) => s + g.programs.length, 0),
    }
  })
}

export function boundsOf(groups) {
  return L.latLngBounds(groups.map((g) => [g.uni.lat, g.uni.lng]))
}

// Fit the map to the given campuses whenever the set changes.
export function FitToGroups({ groups, padding = [60, 60], maxZoom = 7 }) {
  const map = useMap()
  const key = groups.map((g) => g.uni.id).join(',')
  useEffect(() => {
    if (!groups.length) return
    if (groups.length === 1) map.setView([groups[0].uni.lat, groups[0].uni.lng], 12)
    else map.fitBounds(boundsOf(groups), { padding, maxZoom })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return null
}

// Report the visible bounds after every pan/zoom.
export function BoundsWatcher({ onChange }) {
  const map = useMap()
  useMapEvents({ moveend: () => onChange(map.getBounds()) })
  useEffect(() => {
    onChange(map.getBounds())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

// Gives the parent the Leaflet map object (for zoom buttons etc.).
export function MapHandle({ onReady }) {
  const map = useMap()
  useEffect(() => {
    onReady(map)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map])
  return null
}

export function locateMe(map, onFound, onError) {
  if (!navigator.geolocation) {
    onError?.('Your browser cannot share its location.')
    return
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const ll = [pos.coords.latitude, pos.coords.longitude]
      map.flyTo(ll, 13)
      onFound?.(ll, pos.coords.accuracy)
    },
    () => onError?.('Location permission was denied.'),
    { enableHighAccuracy: true, timeout: 10000 },
  )
}

// Blue "you are here" dot (both maps)
export const meIcon = L.divIcon({
  className: 'um-pin',
  html: '<div style="width:22px;height:22px;border-radius:50%;background:rgba(26,115,232,.18);display:flex;align-items:center;justify-content:center"><div style="width:14px;height:14px;border-radius:50%;background:#1a73e8;border:2.5px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)"></div></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
})
