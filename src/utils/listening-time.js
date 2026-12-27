import { K_LISTENING_TIME } from '@/constants/storage-keys'

const BUCKET_LIMIT = 12000
const pending = new Map()
const keyOf = row => JSON.stringify([row.day, row.path])

export function discardPendingListeningTime() {
  pending.clear()
}

function readSaved() {
  try {
    const rows = JSON.parse(localStorage.getItem(K_LISTENING_TIME) || '[]')
    return Array.isArray(rows) ? rows.filter(row =>
      typeof row?.path === 'string' && Number.isFinite(row.day) && Number.isFinite(row.seconds) && row.seconds > 0) : []
  } catch {
    return []
  }
}

export function splitListeningDays(endedAt, seconds) {
  if (!Number.isFinite(endedAt) || !Number.isFinite(seconds) || seconds <= 0) return []
  const start = endedAt - seconds * 1000
  const buckets = []
  for (let at = start; at < endedAt;) {
    const day = new Date(at)
    day.setHours(0, 0, 0, 0)
    if (!Number.isFinite(day.getTime())) return []
    const tomorrow = new Date(day)
    tomorrow.setDate(day.getDate() + 1)
    const until = Math.min(endedAt, tomorrow.getTime())
    buckets.push({ day: day.getTime(), seconds: (until - at) / 1000 })
    at = until
  }
  return buckets
}

export function recordListeningTime(song, seconds, endedAt = Date.now()) {
  if (!song?.path) return
  for (const bucket of splitListeningDays(endedAt, seconds)) {
    const key = keyOf({ day: bucket.day, path: song.path })
    const old = pending.get(key)
    if (old) old.seconds += bucket.seconds
    else pending.set(key, { ...bucket, path: song.path, singer: song.singer || '', album: song.album || '' })
  }
}

export function getListeningHistory() {
  const saved = readSaved()
  if (!pending.size) return saved
  const rows = new Map(saved.map(row => [keyOf(row), row]))
  for (const [key, row] of pending) {
    const existing = rows.get(key)
    rows.set(key, existing ? { ...row, seconds: existing.seconds + row.seconds } : { ...row })
  }
  return [...rows.values()].sort((a, b) => a.day - b.day).slice(-BUCKET_LIMIT)
}

export function flushListeningTime() {
  if (!pending.size) return
  try {
    localStorage.setItem(K_LISTENING_TIME, JSON.stringify(getListeningHistory()))
    pending.clear()
  } catch (error) {
    console.warn('[report] 无法保存收听时长', error)
  }
}
