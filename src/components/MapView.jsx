import { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { SG_BOUNDS, SG_VIEW, USAGE } from '../lib/constants'
import { MAX_ZOOM } from '../lib/zoomScale'
import ZoomPercent from './ZoomPercent'

const colorOf = (id) => USAGE.find((u) => u.id === id)?.color ?? '#7a3cff'

const pinIcon = (color, selected) =>
  L.divIcon({
    className: 'pin-wrap',
    html: `<span class="pin ${selected ? 'pin-selected' : ''}" style="--c:${color}"></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 26],
  })

function MapEvents({ mode, onPick, onEditMove, onBackgroundClick }) {
  useMapEvents({
    click(e) {
      if (mode === 'add') onPick(e.latlng)
      else if (mode === 'edit') onEditMove({ lat: e.latlng.lat, lng: e.latlng.lng })
      else onBackgroundClick()
    },
  })
  return null
}

function FlyToSelected({ venue }) {
  const map = useMap()
  useEffect(() => {
    if (!venue) return
    const zoom = Math.max(map.getZoom(), 14)
    let target = L.latLng(venue.lat, venue.lng)
    // On phones the card is a bottom sheet, so shift the view to keep the pin visible above it.
    if (window.innerWidth <= 768) {
      const p = map.project(target, zoom)
      target = map.unproject(p.add([0, window.innerHeight * 0.2]), zoom)
    }
    map.flyTo(target, zoom, { duration: 0.6 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venue?.id])
  return null
}

// edit = { venue, pos: {lat, lng} } while a pin is being moved, otherwise null
export default function MapView({ venues, selected, onSelect, addMode, onPick, draftPos, edit, onEditMove }) {
  const mode = edit ? 'edit' : addMode ? 'add' : 'view'

  return (
    <MapContainer
      className={`map ${mode !== 'view' ? 'adding' : ''}`}
      bounds={SG_VIEW}
      boundsOptions={{ padding: [20, 20] }}
      zoomSnap={0}
      maxZoom={MAX_ZOOM}
      maxBounds={SG_BOUNDS}
      maxBoundsViscosity={1}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      <MapEvents mode={mode} onPick={onPick} onEditMove={onEditMove} onBackgroundClick={() => onSelect(null)} />
      <FlyToSelected venue={selected} />
      <ZoomPercent />

      {venues.filter((v) => v.id !== edit?.venue.id).map((v) => (
        <Marker
          key={v.id}
          position={[v.lat, v.lng]}
          icon={pinIcon(colorOf(v.usage_type), selected?.id === v.id)}
          eventHandlers={{ click: () => onSelect(v.id) }}
          keyboard
          title={v.name}
        />
      ))}

      {edit && (
        <Marker
          position={[edit.pos.lat, edit.pos.lng]}
          icon={pinIcon(colorOf(edit.venue.usage_type), true)}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const { lat, lng } = e.target.getLatLng()
              onEditMove({ lat, lng })
            },
          }}
        />
      )}

      {draftPos && <Marker position={[draftPos.lat, draftPos.lng]} icon={pinIcon('#6b6580', true)} />}
    </MapContainer>
  )
}
