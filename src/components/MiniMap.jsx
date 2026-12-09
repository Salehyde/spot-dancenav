import { MapContainer, TileLayer, CircleMarker } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

// A small, non-interactive map preview
export default function MiniMap({ lat, lng, label }) {
  return (
    <figure className="minimap">
      <MapContainer
        className="minimap-map"
        center={[lat, lng]}
        zoom={16}
        zoomControl={false}
        dragging={false}
        scrollWheelZoom={false}
        doubleClickZoom={false}
        touchZoom={false}
        boxZoom={false}
        keyboard={false}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          attribution="&copy; OpenStreetMap"
        />
        <CircleMarker center={[lat, lng]} radius={9}
          pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#7a3cff', fillOpacity: 1 }} />
      </MapContainer>
      <figcaption><strong>{label}</strong><br />{lat.toFixed(5)}, {lng.toFixed(5)}</figcaption>
    </figure>
  )
}
