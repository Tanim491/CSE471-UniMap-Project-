
import { useEffect, useState } from 'react'
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet'
import api from '../api/client'

export default function UniversityMap() {
  const [universities, setUniversities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const loadUniversities = async () => {
      try {
        const response = await api.get('/api/student/universities')
        setUniversities(response.data)
      } catch (err) {
        setError(
          err.response?.data?.detail || 'Could not load universities.'
        )
      } finally {
        setLoading(false)
      }
    }

    loadUniversities()
  }, [])

  const mappedUniversities = universities.filter(
    (university) =>
      university.latitude !== null &&
      university.latitude !== undefined &&
      university.longitude !== null &&
      university.longitude !== undefined
  )

  if (loading) {
    return <p className="text-sm text-slate-500">Loading university map...</p>
  }

  if (error) {
    return <p className="text-sm text-red-600">{error}</p>
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        {universities.length} universities found; {mappedUniversities.length} displayed on the map.
      </p>

      <MapContainer
        center={[20, 0]}  
        zoom={2}
        scrollWheelZoom={true}
        style={{ height: '450px', width: '100%', borderRadius: '12px' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {mappedUniversities.map((university) => (
          <CircleMarker
            key={university.id}
            center={[university.latitude, university.longitude]}
            radius={8}
            pathOptions={{
              color: '#4f46e5',
              fillColor: '#6366f1',
              fillOpacity: 0.8,
            }}
          >
            <Popup>
              <strong>{university.name}</strong>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}
