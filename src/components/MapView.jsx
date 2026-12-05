import { useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  Marker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import outline from "../data/singapore.json";
import { SG_BOUNDS, SG_VIEW, USAGE } from "../lib/constants";

const colorOf = (id) => USAGE.find((u) => u.id === id)?.color ?? "#7a3cff";

const pinIcon = (color, selected) =>
  L.divIcon({
    className: "pin-wrap",
    html: `<span class="pin ${selected ? "pin-selected" : ""}" style="--c:${color}"></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 26],
  });

function MapEvents({ addMode, onPick, onBackgroundClick }) {
  useMapEvents({
    click(e) {
      if (addMode) onPick(e.latlng);
      else onBackgroundClick();
    },
  });
  return null;
}

function FlyToSelected({ venue }) {
  const map = useMap();
  useEffect(() => {
    if (!venue) return;
    const zoom = Math.max(map.getZoom(), 14);
    let target = L.latLng(venue.lat, venue.lng);
    // On phones the card is a bottom sheet, so shift the view to keep the pin visible above it.
    if (window.innerWidth <= 768) {
      const p = map.project(target, zoom);
      target = map.unproject(p.add([0, window.innerHeight * 0.2]), zoom);
    }
    map.flyTo(target, zoom, { duration: 0.6 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venue?.id]);
  return null;
}

export default function MapView({
  venues,
  selected,
  onSelect,
  addMode,
  onPick,
  draftPos,
}) {
  return (
    <MapContainer
      className={`map ${addMode ? "adding" : ""}`}
      bounds={SG_VIEW}
      boundsOptions={{ padding: [20, 20] }}
      zoomSnap={0.5}
      minZoom={10}
      maxZoom={18}
      maxBounds={SG_BOUNDS}
      maxBoundsViscosity={1}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      {/* <GeoJSON
        data={outline}
        interactive={false}
        style={{
          color: "#1c1633",
          weight: 2,
          fillColor: "#7a3cff",
          fillOpacity: 0.05,
        }}
      /> */}
      <MapEvents
        addMode={addMode}
        onPick={onPick}
        onBackgroundClick={() => onSelect(null)}
      />
      <FlyToSelected venue={selected} />

      {venues.map((v) => (
        <Marker
          key={v.id}
          position={[v.lat, v.lng]}
          icon={pinIcon(colorOf(v.usage_type), selected?.id === v.id)}
          eventHandlers={{ click: () => onSelect(v.id) }}
          keyboard
          title={v.name}
        />
      ))}
      {draftPos && (
        <Marker
          position={[draftPos.lat, draftPos.lng]}
          icon={pinIcon("#6b6580", true)}
        />
      )}
    </MapContainer>
  );
}
