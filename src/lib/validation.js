// Checks for what people type into sign-up and password-reset forms.
// (Database calls in this app are parameterised, so typed text is never run as SQL, and React shows
// text as plain text, so it is never run as a script. These checks add a second layer on top.)

export const EMAIL_MAX = 254
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/

export function checkEmail(raw) {
  const value = String(raw ?? '').trim().toLowerCase()
  if (!value) return { ok: false, value, message: 'Enter your email address.' }
  if (value.length > EMAIL_MAX || !EMAIL_RE.test(value)) {
    return { ok: false, value, message: 'Enter a valid email address, like name@example.com.' }
  }
  return { ok: true, value }
}

// Letters, numbers, spaces and . _ - ’ only, 2 to 40 characters
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._'’-]{1,39}$/u

export function checkDisplayName(raw) {
  const value = String(raw ?? '').trim().replace(/\s+/g, ' ')
  if (!NAME_RE.test(value)) {
    return { ok: false, value, message: 'Use 2 to 40 characters: letters, numbers, spaces and . _ - ’ only.' }
  }
  return { ok: true, value }
}

// Passwords are never run as code or shown on screen, so any character is allowed.
// What matters is length and not being easy to guess.
const COMMON = ['password', 'password1', 'password123', '1234567890', '12345678', '123456789', 'qwertyuiop',
  'iloveyou', 'letmein123', 'welcome123', 'admin12345', 'abc1234567', 'dancespots']

export function checkPassword(pw, ctx = {}) {
  const p = String(pw ?? '')
  const local = String(ctx.email ?? '').split('@')[0].toLowerCase()
  const lower = p.toLowerCase()
  const rules = [
    { id: 'len', label: 'At least 10 characters', pass: p.length >= 10 },
    { id: 'letter', label: 'Contains a letter', pass: /\p{L}/u.test(p) },
    { id: 'digit', label: 'Contains a number', pass: /\p{N}/u.test(p) },
    { id: 'common', label: 'Not a very common password', pass: !COMMON.some((c) => lower.includes(c)) },
    ...(local.length >= 4 ? [{ id: 'email', label: 'Doesn’t contain your email name', pass: !lower.includes(local) }] : []),
    { id: 'max', label: 'No more than 72 bytes (about 72 characters)', pass: new TextEncoder().encode(p).length <= 72 },
  ]
  return { ok: rules.every((r) => r.pass), rules }
}

// A studio's website. Only http and https links are accepted, so nothing like "javascript:" can be saved.
export const URL_MAX = 300

export function checkUrl(raw) {
  let value = String(raw ?? '').trim()
  if (!value) return { ok: false, value, message: 'Enter the studio’s website link.' }
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}` // "studio.com" becomes "https://studio.com"
  const bad = { ok: false, value, message: 'Enter a valid link, like https://studio.com.' }
  let u
  try { u = new URL(value) } catch { return bad }
  if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.') || /\s/.test(value)) return bad
  if (u.href.length > URL_MAX) return { ok: false, value, message: 'That link is too long.' }
  return { ok: true, value: u.href }
}
