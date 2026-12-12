// Maps the map's zoom level to the "Zoom %" badge.
//   100%  = the view you land on (the whole island)
//   1%    = the closest the map can zoom in
//   110%  = the furthest it can zoom out
// Each + or - click moves the number by 10 (the last step up to 1% is a little shorter).
export const MAX_ZOOM = 18
export const MIN_PCT = 1
export const MAX_PCT = 110
export const PCT_PER_CLICK = 10

export function makeScale(startZoom) {
  const levels = MAX_ZOOM - startZoom        // zoom levels between the starting view and the closest view
  const perPct = levels / (100 - MIN_PCT)    // zoom levels per 1%
  return {
    zoomDelta: perPct * PCT_PER_CLICK,       // what one +/- click should change the zoom by
    minZoom: startZoom - perPct * (MAX_PCT - 100),
    toPct: (zoom) => Math.min(MAX_PCT, Math.max(MIN_PCT, Math.round(100 - (zoom - startZoom) / perPct))),
  }
}
