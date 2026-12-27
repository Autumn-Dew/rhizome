import { afterEach, expect, it } from 'vitest'
import { clearMusicData } from '../clear-music-data'
import {
  K_LOCAL_MUSIC_LIST, K_PLAY_HISTORY_FULL, K_LISTENING_TIME, K_LIBRARY_RELOCATION, K_PLAYLIST_SONGS,
  K_THEME, K_SHORTCUTS, K_SOUND_ENABLED, K_SCREENSAVER_ENABLED, K_LOG_ENABLED, K_REPORT_PATH,
} from '@/constants/storage-keys'

afterEach(() => localStorage.clear())

it('clears only library information and keeps system preferences', () => {
  const data = [K_LOCAL_MUSIC_LIST, K_PLAY_HISTORY_FULL, K_LISTENING_TIME, K_LIBRARY_RELOCATION, K_PLAYLIST_SONGS]
  const settings = [K_THEME, K_SHORTCUTS, K_SOUND_ENABLED, K_SCREENSAVER_ENABLED, K_LOG_ENABLED, K_REPORT_PATH]
  for (const key of [...data, ...settings]) localStorage.setItem(key, 'fixture')
  clearMusicData()
  for (const key of data) expect(localStorage.getItem(key)).toBeNull()
  for (const key of settings) expect(localStorage.getItem(key)).toBe('fixture')
})
