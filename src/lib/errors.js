export const isNetworkError = (err) =>
  (typeof navigator !== 'undefined' && navigator.onLine === false) ||
  /failed to fetch|networkerror|load failed|network request failed/i.test(err?.message ?? '')

// A message that is useful to show to a person
export const friendlyError = (err, fallback) =>
  isNetworkError(err) ? 'Can’t reach the server. Check your connection and try again.' : (fallback ?? err?.message ?? 'Something went wrong.')

// Login failures: explains a locked account (an admin invite that ran out)
export const explainLoginError = (err) => {
  if (/banned/i.test(err?.message ?? '')) {
    return 'This account is locked. If you were invited as an admin, your invite may have expired. Ask the owner to send a new one.'
  }
  return isNetworkError(err) ? friendlyError(err) : (err?.message ?? 'Couldn’t log in.')
}
