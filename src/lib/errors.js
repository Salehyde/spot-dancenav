export const isNetworkError = (err) =>
  (typeof navigator !== 'undefined' && navigator.onLine === false) ||
  /failed to fetch|networkerror|load failed|network request failed/i.test(err?.message ?? '')

// A message that is useful to show to a person
export const friendlyError = (err, fallback) =>
  isNetworkError(err) ? 'Can’t reach the server. Check your connection and try again.' : (fallback ?? err?.message ?? 'Something went wrong.')
