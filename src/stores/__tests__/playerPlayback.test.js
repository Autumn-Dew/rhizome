import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { usePlayerStore } from '@/stores/playerStore'
import { K_AUDIO_DEVICE, K_PLAYER_STATE, K_PLAY_HISTORY_FULL } from '@/constants/storage-keys'

const songA = { path: '/music/a.wav', name: 'Same title', singer: 'Artist', duration: 60 }
const songB = { ...songA, path: '/music/b.wav' }
const songC = { ...songB, path: '/music/c.wav', name: 'Last song' }

class TestAudio extends EventTarget {
    constructor(src) {
        super()
        this.src = src
        this.currentTime = 0
    }
    play() { return Promise.resolve() }
    pause() {}
}

beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    vi.stubGlobal('Audio', TestAudio)
})

afterEach(() => {
    vi.unstubAllGlobals()
    delete window.electron
})

describe('playback queue', () => {
    it('can append the current track for later replay and stops at that occurrence', () => {
        const player = usePlayerStore()
        player.setPlayList([songA, songB])
        player.playGlobalSong(songA)
        player.queueTrack(songA)
        player.audio.onended()
        expect(player.currentSong.path).toBe(songB.path)
        player.audio.onended()
        expect(player.currentSong.path).toBe(songA.path)
        player.audio.onended()
        expect(player.isPlaying).toBe(false)
    })
    it('plays a priority track once before resuming the base queue', () => {
        const player = usePlayerStore()
        const third = { ...songA, path: '/music/c.wav' }
        player.setPlayList([songA, songB, third])
        player.playGlobalSong(songA)
        player.queueTrack(songB, true)
        player.audio.onended()
        expect(player.currentSong.path).toBe(songB.path)
        player.audio.onended()
        expect(player.currentSong.path).toBe(third.path)
        expect(player.nextQueue).toHaveLength(0)
    })

    it('prioritizes queued playback in random mode and can undo clear and removal', () => {
        const player = usePlayerStore()
        const extra = { ...songA, path: '/music/extra.wav' }
        player.setPlayList([songA, songB])
        player.playGlobalSong(songA)
        player.setPlayMode('random')
        player.queueTrack(extra, true)
        player.clearQueue()
        player.undoQueueEdit()
        expect(player.nextQueue.map(song => song.path)).toEqual([extra.path])
        player.nextSong()
        expect(player.currentSong.path).toBe(extra.path)
        player.editQueue(false, 0)
        player.undoQueueEdit()
        expect(player.playList.map(song => song.path)).toEqual([songA.path, songB.path])
        expect(player.nextQueue).toHaveLength(0)
    })
    it('resumes a restored track through the same queue callbacks', () => {
        const player = usePlayerStore()
        const other = { ...songB, name: 'Other title' }
        player.setPlayList([songA, other])
        player.playGlobalSong(songA, { autoplay: false, startAt: 21 })
        expect(player.audio.currentTime).toBe(21)
        expect(player.isPlaying).toBe(false)
        player.togglePlay()
        player.audio.onended()
        expect(player.currentSong.path).toBe(other.path)
    })

    it('does not overwrite restored storage while reloading', async () => {
        const player = usePlayerStore()
        player.playGlobalSong(songA)
        await nextTick()
        localStorage.setItem(K_PLAYER_STATE, 'restored')
        player.suspendStateSaving()
        player.savePlayerState()
        expect(localStorage.getItem(K_PLAYER_STATE)).toBe('restored')
    })

    it('does not record fake listening time from repeated forward seeks', async () => {
        const player = usePlayerStore()
        player.playGlobalSong(songA, { autoplay: false })
        await nextTick()
        for (let time = 1; time < 40; time += 2) {
            player.seekTo(time)
            await nextTick()
        }
        expect(localStorage.getItem(K_PLAY_HISTORY_FULL)).toBeNull()
    })

    it('records playback after 30 seconds of actual updates', () => {
        const player = usePlayerStore()
        player.playGlobalSong(songA)
        player.seekTo(10)
        for (let time = 11; time < 40; time++) {
            player.audio.currentTime = time
            player.audio.ontimeupdate()
        }
        expect(localStorage.getItem(K_PLAY_HISTORY_FULL)).toBeNull()
        player.audio.currentTime = 40
        player.audio.ontimeupdate()
        expect(JSON.parse(localStorage.getItem(K_PLAY_HISTORY_FULL))).toMatchObject([{ path: songA.path }])
    })
    it('stops at the end in list mode but wraps in list loop mode', () => {
        const player = usePlayerStore()
        const other = { ...songB, name: 'Other title' }
        player.setPlayList([songA, other])
        player.setPlayMode('list')
        player.playGlobalSong(other)
        player.audio.onended()
        expect(player.currentSong.path).toBe(other.path)
        expect(player.isPlaying).toBe(false)

        player.setPlayMode('listLoop')
        player.audio.onended()
        expect(player.currentSong.path).toBe(songA.path)
    })

    it('navigates from the exact file in a queue with duplicate titles', () => {
        const player = usePlayerStore()
        player.setPlayList([songA, songB])
        player.playGlobalSong(songB)
        player.nextSong()
        expect(player.currentSong.path).toBe(songA.path)
    })

    it('resolves a legacy raw playback URL without changing the track path', () => {
        const song = { ...songA, path: 'F:\\Music\\Song #1%23.wav', playUrl: 'F:\\Music\\Song #1%23.wav' }
        const fileUrl = 'file:///F:/Music/Song%20%231%2523.wav'
        window.electron = { toMusicFileUrl: vi.fn(() => fileUrl) }
        const player = usePlayerStore()
        player.playGlobalSong(song)
        expect(player.audio.src).toBe(fileUrl)
        expect(player.currentSong.path).toBe(song.path)
        expect(window.electron.toMusicFileUrl).toHaveBeenCalledWith(song.path)
    })

    it('skips offline tracks on completion and manual next or previous without wrapping list mode on completion', () => {
        const player = usePlayerStore()
        const offline = { ...songB, exists: false }
        player.setPlayList([songA, offline, songC, { ...offline, path: '/music/offline.wav' }])
        player.playGlobalSong(songA)
        player.audio.onended()
        expect(player.currentSong.path).toBe(songC.path)
        player.audio.onended()
        expect(player.isPlaying).toBe(false)
        expect(player.currentSong.path).toBe(songC.path)
        player.prevSong()
        expect(player.currentSong.path).toBe(songA.path)
        player.nextSong()
        expect(player.currentSong.path).toBe(songC.path)
    })

    it('skips unavailable priority tracks and does not retry a broken file on repeat', () => {
        const player = usePlayerStore()
        player.setPlayList([songA, songC])
        player.restoreQueue([{ ...songB, exists: false }], '')
        player.playGlobalSong(songA)
        player.audio.onended()
        expect(player.currentSong.path).toBe(songC.path)
        player.setPlayMode('singleLoop')
        const element = player.audio
        element.error = { code: 4 }
        element.onerror()
        expect(player.audio).toBe(element)
        expect(player.isPlaying).toBe(false)
    })

    it('advances after a media error and stops when every track in the loop fails', () => {
        const player = usePlayerStore()
        player.setPlayMode('listLoop')
        player.setPlayList([songA, songB])
        player.playGlobalSong(songA)
        player.audio.onerror()
        expect(player.currentSong.path).toBe(songB.path)
        player.audio.onerror()
        expect(player.currentSong.path).toBe(songB.path)
        expect(player.isPlaying).toBe(false)
    })
})

describe('audio output routing', () => {
    it('starts playback after the selected output is ready and ignores an old track when switching quickly', async () => {
        localStorage.setItem(K_AUDIO_DEVICE, 'external-output')
        const route = []
        class RoutedAudio extends TestAudio {
            sinkId = ''
            play = vi.fn(() => Promise.resolve())
            setSinkId(id) {
                return new Promise(resolve => route.push(() => { this.sinkId = id; resolve() }))
            }
        }
        vi.stubGlobal('Audio', RoutedAudio)
        const player = usePlayerStore()
        player.playGlobalSong(songA)
        const first = player.audio
        player.playGlobalSong(songB)
        const second = player.audio
        await vi.waitFor(() => expect(route).toHaveLength(2))
        expect(first.play).not.toHaveBeenCalled()
        expect(second.play).not.toHaveBeenCalled()
        route[0]()
        route[1]()
        await vi.waitFor(() => expect(second.play).toHaveBeenCalledOnce())
        expect(first.play).not.toHaveBeenCalled()
        expect(second.sinkId).toBe('external-output')
    })

    it('plays through the default output when the saved device cannot be opened', async () => {
        localStorage.setItem(K_AUDIO_DEVICE, 'unavailable')
        class RoutedAudio extends TestAudio {
            sinkId = ''
            play = vi.fn(() => Promise.resolve())
            setSinkId = vi.fn(() => Promise.reject(new Error('Device unavailable')))
        }
        vi.stubGlobal('Audio', RoutedAudio)
        const player = usePlayerStore()
        player.playGlobalSong(songA)
        const audio = player.audio
        await vi.waitFor(() => expect(audio.play).toHaveBeenCalledOnce())
        expect(audio.setSinkId).toHaveBeenCalledWith('unavailable')
        expect(audio.sinkId).toBe('')
        expect(localStorage.getItem(K_AUDIO_DEVICE)).toBe('unavailable')
    })
})
