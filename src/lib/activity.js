import { LEVELS, REGIONS, USAGE } from './constants'
import { formatLogDate } from './format'

export const TYPES = [
  { id: 'create', label: 'Create' },
  { id: 'update', label: 'Update' },
  { id: 'delete', label: 'Delete' },
  { id: 'admin', label: 'Admin Change' },
]
export const TYPE_LABEL = Object.fromEntries(TYPES.map((t) => [t.id, t.label]))

export const SHORT_MAX = 60 // longest "Activity Short Description" shown in the table

export const FIELD_LABELS = {
  name: 'Name', usage_type: 'Usage', region: 'Region', crowd_level: 'Crowd level',
  popularity: 'Popularity', price_note: 'Price', studio_url: 'Studio link', best_time: 'Best time',
  description: 'Description', last_verified: 'Last verified',
}
export const FIELD_ORDER = Object.keys(FIELD_LABELS)
// Left out of the "whole pin" views when empty (crowd level and best time don't apply to studios, and vice versa)
export const OPTIONAL_WHEN_EMPTY = ['crowd_level', 'best_time', 'price_note', 'studio_url']

const FIELD_WORDS = {
  name: 'name', usage_type: 'usage', region: 'region', crowd_level: 'crowd level', popularity: 'popularity',
  best_time: 'best time', description: 'description', last_verified: 'verified date', location: 'location',
  price_note: 'price', studio_url: 'studio link',
}

export const quote = (s) => `“${s}”`
export const clip = (s, max = SHORT_MAX) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s)

export function fmtValue(key, v) {
  if (v === null || v === undefined || v === '') return '—'
  switch (key) {
    case 'usage_type': return USAGE.find((u) => u.id === v)?.label ?? v
    case 'region': return REGIONS.find((r) => r.id === v)?.label ?? v
    case 'crowd_level':
    case 'popularity': return LEVELS[v - 1] ?? v
    case 'last_verified': return formatLogDate(v)
    default: return String(v)
  }
}

export function metres(a, b) {
  const rad = (d) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(h))
}
export const formatDistance = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`)

// Names of the things that changed in a pin update
export function changedFields(d = {}) {
  const words = Object.keys(d.changes ?? {}).map((k) => FIELD_WORDS[k] ?? k)
  if (d.labels_added?.length || d.labels_removed?.length) words.push('labels')
  return words
}

// One line summarising what happened and to what (pin or admin)
export function shortText(e) {
  const d = e.details ?? {}
  const pin = quote(e.venue_name ?? 'unknown pin')
  switch (e.action) {
    case 'pin_created': return `Created pin ${pin}`
    case 'photo_added': return `Added photo to ${pin}`
    case 'pin_updated': {
      const f = changedFields(d)
      return f.length ? `Updated ${pin}: ${f.join(', ')}` : `Updated ${pin}`
    }
    case 'pin_deleted': return `Deleted pin ${pin}`
    case 'photo_removed': return `Removed photo from ${pin}`
    case 'admin_promoted': return `Made ${d.target_name} an admin`
    case 'admin_demoted': return `${d.target_name} is no longer an admin`
    case 'admin_removed': return `Removed admin ${d.target_name} from the database`
    case 'admin_invited': return `Invited ${d.target_name} as an admin`
    case 'admin_invite_resent': return `Resent the admin invite to ${d.target_name}`
    case 'admin_invite_cancelled': return `Cancelled the admin invite for ${d.target_name}`
    case 'admin_invite_accepted': return `${d.target_name} accepted their admin invite`
    default: return e.action
  }
}

export const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
