import { useEffect, useState } from 'react'
import { useMap } from 'react-leaflet'
import { MAX_ZOOM, makeScale } from '../lib/zoomScale'

// Shows the Zoom % next to the +/- buttons, and sets the map's zoom limits and click size to match.
export default function ZoomPercent() {
  const map = useMap()
  const [pct, setPct] = useState(100)

  useEffect(() => {
    const scale = makeScale(map.getZoom()) // the view the map opened on counts as 100%
    map.options.zoomDelta = scale.zoomDelta           // each +/- click changes the number by 10
    map.options.wheelPxPerZoomLevel = 120             // a mouse-wheel notch is roughly one click
    map.setMaxZoom(MAX_ZOOM)
    map.setMinZoom(scale.minZoom)

    const show = (zoom) => setPct(scale.toPct(zoom))
    const onZoom = () => show(map.getZoom())
    const onAnim = (e) => show(e.zoom)                // update as soon as a zoom starts
    map.on('zoom zoomend', onZoom)
    map.on('zoomanim', onAnim)
    show(map.getZoom())
    return () => { map.off('zoom zoomend', onZoom); map.off('zoomanim', onAnim) }
  }, [map])

  return (
    <div className="zoom-pct" aria-label={`Zoom ${pct} percent`}>
      <span>Zoom</span> <strong>{pct}%</strong>
    </div>
  )
}
