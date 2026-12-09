// Word-level comparison: returns [{ type: 'same' | 'del' | 'add', text }]
export function diffWords(before = '', after = '') {
  const x = String(before ?? '').split(/(\s+)/).filter(Boolean)
  const y = String(after ?? '').split(/(\s+)/).filter(Boolean)
  const n = x.length
  const m = y.length
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const out = []
  const push = (type, text) => {
    const last = out.at(-1)
    if (last && last.type === type) last.text += text
    else out.push({ type, text })
  }
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (x[i] === y[j]) { push('same', x[i]); i++; j++ }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { push('del', x[i]); i++ }
    else { push('add', y[j]); j++ }
  }
  while (i < n) push('del', x[i++])
  while (j < m) push('add', y[j++])
  return out
}
