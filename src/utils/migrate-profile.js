import { promoteRecentHistory } from '../../electron/lib/legacy-data.mjs'
import {
  K_PLAY_HISTORY_FULL, K_PLAY_HISTORY_VIEW, K_PLAYER_STATE, K_PLAYLIST_SONGS,
} from '@/constants/storage-keys'
import { libraryPathKey } from '@/utils/library-paths'
import { getReportSavePath, migrateReportMarkers } from '@/utils/report'

function readJson(key) {
  try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
}

export function migrateProfileData() {
  if (localStorage.getItem(K_PLAY_HISTORY_FULL) === null) {
    const recent = promoteRecentHistory(readJson(K_PLAY_HISTORY_VIEW))
    if (recent.length) localStorage.setItem(K_PLAY_HISTORY_FULL, JSON.stringify(recent))
  }
  const playlists = readJson(K_PLAYLIST_SONGS)
  if (Array.isArray(playlists) && !playlists.length) localStorage.setItem(K_PLAYLIST_SONGS, '{}')

  const state = readJson(K_PLAYER_STATE)
  if (typeof state?.songPath === 'string' && !Object.hasOwn(state, 'nextPaths')) {
    localStorage.setItem(K_PLAYER_STATE, JSON.stringify({ nextPaths: [], queueAnchorPath: '', ...state }))
  }
  const reports = getReportSavePath()
  if (reports) migrateReportMarkers(reports)
}

export function createPlaylistReferenceResolver(songs) {
  const exact = new Map()
  const byPath = new Map()
  const bySongKey = new Map()
  const remember = (map, key, song) => {
    if (!map.has(key)) map.set(key, song)
    else if (map.get(key)?.path !== song.path) map.set(key, null)
  }

  for (const song of songs) {
    if (!song?.path) continue
    if (!exact.has(song.path)) exact.set(song.path, song)
    remember(byPath, libraryPathKey(song.path), song)
    if (song.songKey) remember(bySongKey, song.songKey, song)
  }
  return value => {
    if (typeof value !== 'string') return
    return exact.get(value) ?? byPath.get(libraryPathKey(value)) ?? bySongKey.get(value)
  }
}

export function migratePlaylistReferences(songs) {
  const playlists = readJson(K_PLAYLIST_SONGS)
  if (!playlists || typeof playlists !== 'object' || Array.isArray(playlists)) return
  const resolve = createPlaylistReferenceResolver(songs)

  let changed = false
  for (const [id, values] of Object.entries(playlists)) {
    if (!Array.isArray(values)) continue
    const mapped = values.map(value => resolve(value)?.path ?? value)
    if (mapped.every((value, index) => value === values[index])) continue
    playlists[id] = [...new Set(mapped)]
    changed = true
  }
  if (changed) localStorage.setItem(K_PLAYLIST_SONGS, JSON.stringify(playlists))
}
