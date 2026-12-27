/**
 * resolveLyrics — 统一歌词解析（SongDetail + MainLayout 桌面歌词共用）
 *
 * 优先级: syncedLyrics（含有效时间戳） > raw lyrics 字符串数组解析
 * 返回 [{time, text}, ...] 已排序、已合并相同时间戳的行
 */
export function resolveLyrics(song) {
  if (!song) return []

  const synced = Array.isArray(song.syncedLyrics)
    ? song.syncedLyrics.filter(line => Number.isFinite(line?.time) && line.time >= 0 && typeof line.text === 'string')
    : []
  const raw = Array.isArray(song.lyrics) ? song.lyrics : []
  let list = []

  // 优先使用预解析的同步歌词（需包含有效时间戳）
  if (synced.length && (!raw.length || synced.some(l => l.time > 0) || song.lyricsSource)) {
    list = synced.map(l => ({ ...l }))
  } else {
    // 回退：原始 LRC 字符串数组
    raw.forEach(line => {
      if (typeof line !== 'string') return
      const match = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/)
      if (match) {
        list.push({
          time: Number(match[1]) * 60 + Number(match[2]),
          text: match[3].trim(),
        })
      } else {
        list.push({ time: 999999, text: line })
      }
    })
  }
  list.sort((a, b) => a.time - b.time)

  // 合并相同时间戳的行（原词+翻译合并为一行）
  const merged = []
  for (let i = 0; i < list.length; i++) {
    if (i > 0 && list[i].time === list[i - 1].time) {
      merged[merged.length - 1].text += '\n' + list[i].text
    } else {
      merged.push({ ...list[i] })
    }
  }
  return merged
}

// Returns the last line at or before the playback position in a sorted, timed list.
export function findTimedLyricIndex(lines, seconds) {
  let low = 0
  let high = lines.length
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (lines[middle].time <= seconds) low = middle + 1
    else high = middle
  }
  return low - 1
}

export function retimeLyricLines(lines, timings) {
  if (!timings) return lines
  return lines.map(line => {
    if (line.time >= 999999) return line
    const time = Object.hasOwn(timings, line.time) ? timings[line.time] : undefined
    return Number.isFinite(time) && time >= 0 && time < 999999 ? { ...line, time, sourceTime: line.time } : line
  }).sort((a, b) => a.time - b.time)
}
