import {
  K_LIBRARY_RELOCATION, K_LOCAL_MUSIC_LIST, K_LISTENING_TIME, K_PLAYER_STATE, K_PLAY_COUNT_REAL,
  K_PLAY_HISTORY_FULL, K_PLAY_HISTORY_VIEW, K_PLAYLIST_SONGS, K_SONG_CACHE, K_SORT_ORDERS, K_TRACK_LYRICS,
} from '@/constants/storage-keys'

const normalize = path => path.replace(/\\/g, '/').toLowerCase()

export function previewRelocation(songs, files) {
  const available = new Map()
  const occupied = new Set(songs.filter(song => song.exists !== false).map(song => normalize(song.path)))
  const missing = songs.filter(song => song.exists === false)
  const filename = path => normalize(path).split('/').at(-1)
  for (const file of new Set(files)) {
    if (occupied.has(normalize(file))) continue
    const key = filename(file)
    const candidates = available.get(key) || []
    candidates.push(file)
    available.set(key, candidates)
  }
  const counts = new Map()
  for (const song of missing) {
    const key = filename(song.path)
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  return missing.map(song => {
    const key = filename(song.path)
    const candidates = available.get(key) || []
    return {
      from: song.path,
      name: song.name,
      to: candidates.length === 1 && counts.get(key) === 1 ? candidates[0] : '',
      ambiguous: candidates.length > 1 || (candidates.length > 0 && counts.get(key) > 1),
    }
  })
}

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}

export function moveSongReferences(pairs) {
  const replacements = new Map(pairs.map(({ from, to }) => [from, to]))
  const path = value => replacements.get(value) || value
  const paths = values => [...new Set(values.map(path))]
  const update = (key, transform) => {
    const value = read(key)
    if (value == null) return
    const before = JSON.stringify(value)
    const next = transform(value)
    if (JSON.stringify(next) !== before) write(key, next)
  }
  const moveRows = rows => Array.isArray(rows)
    ? rows.map(row => row?.path ? { ...row, path: path(row.path) } : row) : rows
  const moveKeys = (map, combine = (old, target) => target ?? old) => {
    if (!map || typeof map !== 'object' || Array.isArray(map)) return map
    for (const [from, to] of replacements) {
      if (!Object.hasOwn(map, from)) continue
      map[to] = combine(map[from], Object.hasOwn(map, to) ? map[to] : undefined)
      delete map[from]
    }
    return map
  }
  update(K_PLAYLIST_SONGS, lists => Object.fromEntries(Object.entries(lists)
    .map(([id, value]) => [id, Array.isArray(value) ? paths(value) : value])))
  update(K_PLAY_HISTORY_FULL, moveRows)
  update(K_PLAY_HISTORY_VIEW, rows => {
    const moved = moveRows(rows)
    const seen = new Set()
    return Array.isArray(moved) ? moved.filter(row => {
      if (!row?.path || seen.has(row.path)) return false
      seen.add(row.path)
      return true
    }) : moved
  })
  update(K_SONG_CACHE, moveRows)
  update(K_LISTENING_TIME, moveRows)
  update(K_PLAY_COUNT_REAL, map => moveKeys(map, (old, target) => (Number(old) || 0) + (Number(target) || 0)))
  update(K_TRACK_LYRICS, map => moveKeys(map))
  update(K_LOCAL_MUSIC_LIST, list => Array.isArray(list) ? paths(list) : list)
  update(K_PLAYER_STATE, state => ({
    ...state,
    songPath: path(state.songPath),
    queueAnchorPath: path(state.queueAnchorPath),
    playlistPaths: Array.isArray(state.playlistPaths) ? state.playlistPaths.map(path) : state.playlistPaths,
    nextPaths: Array.isArray(state.nextPaths) ? paths(state.nextPaths) : state.nextPaths,
  }))
  update(K_SORT_ORDERS, map => Object.fromEntries(Object.entries(map)
    .map(([scope, order]) => [scope, Array.isArray(order) ? paths(order) : moveKeys(order)])))
}

export async function finishLibraryRelocation(bridge) {
  const pending = read(K_LIBRARY_RELOCATION)
  if (!pending) return
  if (await bridge?.saveMusicPaths?.(pending.paths) !== true) throw new Error('曲库路径保存失败')
  moveSongReferences(pending.pairs)
  localStorage.removeItem(K_LIBRARY_RELOCATION)
  return pending.paths
}

export async function relocateLibrary(songs, pairs, bridge) {
  await finishLibraryRelocation(bridge)
  const sources = new Set(pairs.map(pair => pair.from))
  const destinations = new Set(pairs.map(pair => normalize(pair.to)))
  const occupied = new Set(songs.filter(song => !sources.has(song.path)).map(song => normalize(song.path)))
  const missing = new Set(songs.filter(song => song.exists === false).map(song => song.path))
  if (sources.size !== pairs.length || destinations.size !== pairs.length ||
      pairs.some(({ from, to }) => !missing.has(from) || occupied.has(normalize(to)) || normalize(from) === normalize(to))) {
    throw new Error('曲库已变化或目标文件重复，请重新匹配')
  }
  const located = new Map()
  for (const { from, to } of pairs) {
    if (!await bridge?.getMusicFileStamp?.(to)) throw new Error('目标音频已不可用')
    const metadata = await bridge.parseAudio(to, true)
    if (!metadata?.mtime) throw new Error('无法读取目标音频')
    located.set(from, metadata)
  }
  const paths = songs.map(song => located.get(song.path)?.path || song.path)
  write(K_LIBRARY_RELOCATION, { paths, pairs })
  await finishLibraryRelocation(bridge)
  return located
}
