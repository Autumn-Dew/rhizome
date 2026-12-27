// 周、月、年各保留当前一期。永久保存的普通歌单不参与更新。
import { ref } from 'vue'
import { K_WEEKLY_PLAYLISTS, K_WEEKLY_ENABLED, K_LOCAL_PLAYLISTS, K_PLAYLIST_SONGS, K_PLAY_COUNT_REAL } from '@/constants/storage-keys'
import { PERIODS, getPeriodKey, PERIOD_META, buildDiscoveryLists } from '@/utils/auto-playlists'
import { countPlaysSince, getPlayHistory, getReportRangeStart } from '@/utils/report'

const AUTO_LIMIT = 30
export const autoPlaylistRevision = ref(0)

export function isWeeklyEnabled() {
  return localStorage.getItem(K_WEEKLY_ENABLED) === 'true'
}

export function setWeeklyEnabled(val) {
  localStorage.setItem(K_WEEKLY_ENABLED, String(!!val))
}

function readOptionalMap(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    if (value && typeof value === 'object' && !Array.isArray(value)) return value
  } catch {}
  return {}
}

function samePaths(existing, expected) {
  return Array.isArray(existing) && existing.length === expected.length &&
    expected.every((path, index) => path === existing[index])
}

function reconcilePeriod(playlists, songsMap, genMeta, period, key, top, discovery, now, force) {
  const meta = PERIOD_META[period]
  const belongsToPeriod = id => {
    const value = String(id ?? '')
    return value.startsWith(meta.topPrefix) || value.startsWith(meta.discPrefix)
  }
  const previous = playlists.filter(item => belongsToPeriod(item?.localId))
  const expected = [
    { localId: meta.topPrefix + key, title: meta.topTitle, intro: meta.topIntro, paths: top },
    { localId: meta.discPrefix + key, title: meta.discTitle, intro: meta.discIntro, paths: discovery },
  ].filter(item => item.paths.length)
  const periodIds = Object.keys(songsMap).filter(belongsToPeriod)
  const unchanged = (expected.length ? genMeta[period] === key : !Object.hasOwn(genMeta, period)) &&
    previous.length === expected.length && periodIds.length === expected.length &&
    expected.every(item => previous.some(old => old.localId === item.localId &&
      old.title === `${item.title} · ${key}` && old.intro === item.intro) &&
      samePaths(songsMap[item.localId], item.paths))
  if (unchanged && (!force || !expected.length)) return playlists

  for (const id of periodIds) delete songsMap[id]
  if (expected.length) genMeta[period] = key
  else delete genMeta[period]

  return [
    ...playlists.filter(item => !belongsToPeriod(item?.localId)),
    ...expected.map(({ localId, title, intro, paths }) => {
      songsMap[localId] = paths
      const old = previous.find(item => item.localId === localId)
      return { ...old, localId, title: `${title} · ${key}`, intro, isAuto: true, createdAt: old?.createdAt ?? now }
    }),
  ]
}

// 本期歌单由当前可用曲目和历史计算；内容未变时不写盘。
export function checkAndGenerateAuto(songList, force = false) {
  if (!isWeeklyEnabled() || !Array.isArray(songList)) return null
  try {
    const previous = JSON.parse(localStorage.getItem(K_LOCAL_PLAYLISTS) || '[]')
    const rawSongs = JSON.parse(localStorage.getItem(K_PLAYLIST_SONGS) || '{}')
    const songsMap = Array.isArray(rawSongs) && !rawSongs.length ? {} : rawSongs
    if (!Array.isArray(previous) || !songsMap || typeof songsMap !== 'object' || Array.isArray(songsMap)) {
      throw new Error('歌单数据格式无效')
    }

    const now = new Date()
    const until = now.getTime() + 1
    const history = getPlayHistory()
    const lifetime = readOptionalMap(K_PLAY_COUNT_REAL)
    const genMeta = readOptionalMap(K_WEEKLY_PLAYLISTS)
    const paths = [...new Set(songList.filter(song => typeof song?.path === 'string' && song.path.trim() && song.exists !== false)
      .map(song => song.path))]
    const candidates = buildDiscoveryLists(songList, history, lifetime, now, AUTO_LIMIT)
    const available = new Set(paths)

    let playlists = previous
    for (const period of PERIODS) {
      const key = getPeriodKey(period, now)
      const plays = countPlaysSince(history, getReportRangeStart(period, now), until)
      const top = paths.filter(path => plays[path] > 0)
        .sort((a, b) => plays[b] - plays[a]).slice(0, AUTO_LIMIT)
      const meta = PERIOD_META[period]
      const id = meta.discPrefix + key
      const stored = songsMap[id]
      const approved = Array.isArray(stored) && previous.some(item => item.localId === id && item.intro === meta.discIntro)
      const retained = approved ? stored.filter(path => available.has(path)) : []
      const discovery = [...new Set([...retained, ...candidates[period]])].slice(0, AUTO_LIMIT)
      playlists = reconcilePeriod(playlists, songsMap, genMeta, period, key, top, discovery, now.getTime(), force)
    }
    if (playlists === previous) return false

    localStorage.setItem(K_PLAYLIST_SONGS, JSON.stringify(songsMap))
    localStorage.setItem(K_LOCAL_PLAYLISTS, JSON.stringify(playlists))
    localStorage.setItem(K_WEEKLY_PLAYLISTS, JSON.stringify(genMeta))
    autoPlaylistRevision.value++
    return true
  } catch (error) {
    console.error('[auto-playlist] 更新失败', error)
    return false
  }
}

export const checkAndGenerateWeekly = checkAndGenerateAuto

export function isAutoPlaylistId(localId) {
  if (!localId) return false
  const id = String(localId)
  return PERIODS.some(period => id.startsWith(PERIOD_META[period].topPrefix) || id.startsWith(PERIOD_META[period].discPrefix))
}
