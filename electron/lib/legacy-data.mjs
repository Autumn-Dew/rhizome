/** Early releases stored only the latest play of each track. */
export function promoteRecentHistory(records) {
  if (!Array.isArray(records)) return []
  return records.filter(row => typeof row?.path === 'string' && row.path.trim() &&
    Number.isFinite(row.playAt) && row.playAt > 0).map(({ path, playAt }) => ({ path, playAt }))
    .sort((a, b) => a.playAt - b.playAt)
}

export function upgradeBackupHistory(values) {
  if (!values || Object.hasOwn(values, 'playHistoryFull') || typeof values.playHistoryView !== 'string') return values
  const history = promoteRecentHistory(JSON.parse(values.playHistoryView))
  return { ...values, playHistoryFull: JSON.stringify(history) }
}
