export const REGIONS = [
  { id: 'north', label: 'North' },
  { id: 'east', label: 'East' },
  { id: 'south', label: 'South' },
  { id: 'west', label: 'West' },
  { id: 'central', label: 'Central' },
]

export const USAGE = [
  { id: 'practice', label: 'Practice', color: '#2f6bff' },
  { id: 'filming', label: 'Filming', color: '#e0287d' },
  { id: 'both', label: 'Practice + Filming', color: '#7a3cff' },
  { id: 'studio', label: 'Studio - Rental', color: '#f2b705' },
]

export const LEVELS = ['Low', 'Medium', 'High']

export const SG_CENTER = [1.3521, 103.8198]
export const SG_BOUNDS = [[1.15, 103.55], [1.5, 104.12]]
// Area shown on first load: main island plus Sentosa, Ubin and the southern islands
export const SG_VIEW = [[1.20, 103.60], [1.47, 104.06]]

// Rough guess so the form can pre-select a region. The admin can always change it.
export function guessRegion(lat, lng) {
  if (lng < 103.76) return 'west'
  if (lat > 1.385) return 'north'
  if (lng >= 103.9) return 'east'
  if (lat < 1.295) return 'south'
  return 'central'
}

export function formatSG(iso) {
  return new Date(iso).toLocaleString('en-SG', {
    timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short',
  })
}
