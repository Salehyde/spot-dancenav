const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Date and time parts in Singapore time, 24-hour clock
function sgParts(iso) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  return Object.fromEntries(parts.map((x) => [x.type, x.value]))
}

// "08-12-2026"
export function formatDMY(iso) {
  const p = sgParts(iso)
  return `${p.day}-${p.month}-${p.year}`
}

// "14:30"
export function formatHM(iso) {
  const p = sgParts(iso)
  return `${p.hour}:${p.minute}`
}

// Minutes since midnight in Singapore time, for the time-range filter
export function sgMinutes(iso) {
  const p = sgParts(iso)
  return Number(p.hour) * 60 + Number(p.minute)
}

// "08 Dec 2026, 14:30"
export function formatLogTime(iso) {
  const p = sgParts(iso)
  return `${p.day} ${MONTHS[Number(p.month) - 1]} ${p.year}, ${p.hour}:${p.minute}`
}

// "2026-12-08" -> "08 Dec 2026"
export function formatLogDate(ymd) {
  const [y, m, d] = String(ymd).split('-')
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`
}
