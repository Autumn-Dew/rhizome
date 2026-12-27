/**
 * useLyricOffset — 歌词延迟调节（全局共享，ms 精度）
 *
 * 正值使歌词提前显示，负值使歌词延后显示。
 */
import { ref, watch } from 'vue'
import { K_LYRIC_OFFSET, K_TRACK_LYRICS } from '@/constants/storage-keys'
import { LYRIC_OFFSET_DEFAULT } from '@/constants/defaults'
import { resolveLyrics, retimeLyricLines } from '@/utils/lyrics'

function readTrackLyrics() {
  try {
    const saved = JSON.parse(localStorage.getItem(K_TRACK_LYRICS) || '{}')
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) return saved
  } catch {}
  return {}
}

const trackLyrics = ref(readTrackLyrics())
window.addEventListener('library-relocated', () => { trackLyrics.value = readTrackLyrics() })

function updateTrack(path, edit) {
  if (!path) return
  const updated = { ...trackLyrics.value }
  const calibration = { ...(Object.hasOwn(updated, path) ? updated[path] : {}) }
  edit(calibration)
  if (calibration.offset || Object.keys(calibration.timings || {}).length) updated[path] = calibration
  else delete updated[path]
  localStorage.setItem(K_TRACK_LYRICS, JSON.stringify(updated))
  trackLyrics.value = updated
}

// 模块级单例：SongDetail 和 MainLayout 共享
const offsetMs = ref(
  (() => {
    const v = parseInt(localStorage.getItem(K_LYRIC_OFFSET), 10)
    return isNaN(v) ? LYRIC_OFFSET_DEFAULT : v
  })()
)

// 自动持久化
watch(offsetMs, (val) => {
  localStorage.setItem(K_LYRIC_OFFSET, String(val))
})

export function useLyricOffset() {
  /** 偏移量（秒），用于歌词高亮计算：list[i].time <= currentTime + offset */
  function trackOffset(path) {
    return Number(trackLyrics.value[path]?.offset) || 0
  }

  function offsetSeconds(path) {
    return (offsetMs.value + trackOffset(path)) / 1000
  }

  function lyricsFor(song) {
    return retimeLyricLines(resolveLyrics(song), trackLyrics.value[song?.path]?.timings)
  }

  function adjustTrackOffset(path, delta) {
    updateTrack(path, calibration => { calibration.offset = Math.max(-10000, Math.min(10000, trackOffset(path) + delta)) })
  }

  function calibrateLine(path, line, seconds) {
    const original = line.sourceTime ?? line.time
    if (!Number.isFinite(original) || original >= 999999 || !Number.isFinite(seconds)) return
    const time = Math.max(0, Math.round(seconds * 1000) / 1000)
    updateTrack(path, calibration => { calibration.timings = { ...calibration.timings, [original]: time } })
  }

  function resetTrackCalibration(path) {
    updateTrack(path, calibration => {
      delete calibration.offset
      delete calibration.timings
    })
  }

  return {
    offsetMs,
    offsetSeconds,
    trackOffset, lyricsFor, adjustTrackOffset, calibrateLine, resetTrackCalibration,
  }
}
