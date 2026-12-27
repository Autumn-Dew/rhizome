import { defineStore } from 'pinia'
import { ref, watch, nextTick } from 'vue'
import { K_PLAY_MODE, K_VOLUME, K_PLAYER_STATE, K_AUDIO_DEVICE, K_PLAY_HISTORY_VIEW, K_PLAY_HISTORY_FULL, K_PLAY_COUNT_REAL } from '@/constants/storage-keys'
import { PLAY_MODE_ICONS, PLAY_MODES } from '@/constants/defaults'
import { getPlayHistory } from '@/utils/report'
import { flushListeningTime, recordListeningTime } from '@/utils/listening-time'
import { pendingMusicOutput, routeMusicOutput } from '@/composables/useAudioDevice'

const canPlay = (song, failed) => !!song?.path && song.exists !== false && !failed?.has(song.path)

// 播放器核心：当前歌曲、播放状态、播放列表、播放模式、音量

export const usePlayerStore = defineStore('player', () => {
    const currentSong = ref(null)
    const isPlaying = ref(false)
    const currentTime = ref(0)
    const duration = ref(0)
    const playList = ref([])
    const nextQueue = ref([])
    const queueUndo = ref(null)
    let queueAnchorPath = ''
    let queueIndex = -1

    const savedMode = localStorage.getItem(K_PLAY_MODE)
    const playMode = ref(savedMode || 'list')

    const modeIcon = ref(PLAY_MODE_ICONS[playMode.value])

    // ========== 伪随机播放（Fisher-Yates shuffle） ==========
    const shuffleOrder = ref([])
    let shufflePos = -1

    function regenerateShuffle() {
        const n = playList.value.length
        if (n === 0) { shuffleOrder.value = []; shufflePos = -1; return }
        const arr = Array.from({ length: n }, (_, i) => i)
        for (let i = n - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1))
            ;[arr[i], arr[j]] = [arr[j], arr[i]]
        }
        const curIdx = getCurrentSongIndex()
        if (curIdx !== -1 && n > 1 && arr[0] === curIdx) {
            const swapIdx = 1 + Math.floor(Math.random() * (n - 1))
            ;[arr[0], arr[swapIdx]] = [arr[swapIdx], arr[0]]
        }
        shuffleOrder.value = arr
        shufflePos = 0
    }

    const audio = ref(null)
    let playRequest = 0
    const lastRecordPath = ref('')
    const lastCountedSong = ref('')
    const lastTickTime = ref(0)
    const accListenTime = ref(0)
    const songCounted = ref(false)
    const playHistoryRevision = ref(0)
    let lastListeningClock = performance.now()

    const savePlayHistory = (song) => {
        if (!song?.path) return
        if (lastRecordPath.value === song.path) return
        lastRecordPath.value = song.path
        const playAt = Date.now()
        try {
            const full = getPlayHistory()
            full.push({ path: song.path, playAt, duration: song.duration || 0 })
            if (full.length > 10000) full.splice(0, full.length - 10000)
            localStorage.setItem(K_PLAY_HISTORY_FULL, JSON.stringify(full))
            playHistoryRevision.value++
        } catch {}

        try {
            // 最近 30 条（现有逻辑）
            const history = JSON.parse(localStorage.getItem(K_PLAY_HISTORY_VIEW) || '[]')
            const filtered = history.filter(x => x.path !== song.path)
            filtered.unshift({ path: song.path, playAt })
            if (filtered.length > 30) filtered.splice(30)
            localStorage.setItem(K_PLAY_HISTORY_VIEW, JSON.stringify(filtered))

        } catch (e) {}
    }

    const saveLocalPlayCount = (song) => {
        if (!song?.path) return
        if (lastCountedSong.value === song.path) return
        lastCountedSong.value = song.path
        try {
            const map = JSON.parse(localStorage.getItem(K_PLAY_COUNT_REAL) || '{}')
            const newCount = (map[song.path] || 0) + 1
            map[song.path] = newCount
            localStorage.setItem(K_PLAY_COUNT_REAL, JSON.stringify(map))
        } catch (e) {}
    }

    const getSongKey = (song) => {
        if (!song) return null
        if (song.songKey) return song.songKey
        const format = (str) => (str || '').toLowerCase().trim()
        const title = format(song.name)
        const artist = format(song.singer)
        return `${title}|${artist}`
    }

    const trackListening = (song, position) => {
        const delta = position - lastTickTime.value
        lastTickTime.value = position
        const clock = performance.now()
        const elapsed = (clock - lastListeningClock) / 1000
        lastListeningClock = clock
        if (!isPlaying.value || audio.value?.seeking || delta <= 0) return
        const rate = audio.value?.playbackRate || 1
        recordListeningTime(song, Math.min(delta / rate, elapsed))
        if (songCounted.value) return
        accListenTime.value += Math.min(delta, 2)
        if (accListenTime.value >= 30) {
            songCounted.value = true
            savePlayHistory(song)
            saveLocalPlayCount(song)
        }
    }

    const syncMediaMetadata = () => {
        if (!currentSong.value || !('mediaSession' in navigator)) return
        navigator.mediaSession.metadata = new MediaMetadata({
            title: currentSong.value.name || '未知歌曲',
            artist: currentSong.value.singer || '未知歌手',
            album: currentSong.value.album || 'Rhizome',
            artwork: currentSong.value.coverUrl ? [{ src: currentSong.value.coverUrl, sizes: '512x512' }] : []
        })
    }

    const syncMediaState = () => {
        if (!audio.value || !('mediaSession' in navigator)) return
        navigator.mediaSession.playbackState = isPlaying.value ? 'playing' : 'paused'
        try {
            navigator.mediaSession.setPositionState({ duration: duration.value || 0, position: currentTime.value || 0 })
        } catch {}
    }

    const initMediaControls = () => {
        if (!('mediaSession' in navigator)) return
        navigator.mediaSession.setActionHandler('play', () => { if (!isPlaying.value) togglePlay() })
        navigator.mediaSession.setActionHandler('pause', () => { if (isPlaying.value) togglePlay() })
        navigator.mediaSession.setActionHandler('previoustrack', () => prevSong())
        navigator.mediaSession.setActionHandler('nexttrack', () => nextSong())
    }

    const volume = ref(1.0)
    const abLoop = ref(false)
    const loopA = ref(undefined)
    const loopB = ref(undefined)

    let stateSavingSuspended = false
    const suspendStateSaving = () => {
        stateSavingSuspended = true
        return () => { stateSavingSuspended = false }
    }
    const savePlayerState = () => {
        if (stateSavingSuspended) return
        flushListeningTime()
        if (!currentSong.value?.path && !playList.value.length && !nextQueue.value.length) return
        try {
            const state = {
                songPath: currentSong.value?.path || '',
                currentTime: currentTime.value,
                duration: duration.value,
                volume: volume.value,
                playMode: playMode.value,
                playlistPaths: playList.value.map(s => s.path).filter(Boolean),
                nextPaths: nextQueue.value.map(s => s.path),
                queueAnchorPath,
                queueIndex,
            }
            localStorage.setItem(K_PLAYER_STATE, JSON.stringify(state))
        } catch {}
    }

    if (typeof window !== 'undefined') {
        window.addEventListener('beforeunload', savePlayerState)
    }

    // ========== 自动保存：切歌时 + 播放中定期（解决 Electron 隐藏窗口不触发 beforeunload 的问题） ==========
    let autoSaveTimer = null

    // 切歌时立即保存，同时重置 AB 循环
    watch(currentSong, (song) => {
        if (song?.path) { savePlayerState() }
        abLoop.value = false
        loopA.value = undefined
        loopB.value = undefined
    })

    // 播放中每 15 秒自动保存；暂停时也保存一次（捕获最终进度）
    watch(isPlaying, (playing) => {
        if (autoSaveTimer) {
            clearInterval(autoSaveTimer)
            autoSaveTimer = null
        }
        if (playing) {
            autoSaveTimer = setInterval(() => savePlayerState(), 15000)
        } else {
            // 暂停时保存一次，确保进度不丢失
            savePlayerState()
        }
    })

    const setAudioVolume = (val) => {
        const v = Math.max(0, Math.min(1, Number(val) || 0))
        volume.value = v
        if (audio.value) audio.value.volume = v
        localStorage.setItem(K_VOLUME, v)
    }

    watch(volume, (val) => {
        if (audio.value) audio.value.volume = Math.max(0, Math.min(1, val || 0))
    })

    const playGlobalSong = (song, { autoplay = true, startAt = 0, keepQueueAnchor = false, index = -1, failed } = {}) => {
        if (!canPlay(song, failed)) return
        if (!keepQueueAnchor) queueAnchorPath = ''
        queueIndex = index
        flushListeningTime()
        // 切歌时重置 AB 循环
        abLoop.value = false
        loopA.value = undefined
        loopB.value = undefined
        if (audio.value) {
            audio.value.pause()
            audio.value.onloadedmetadata = null
            audio.value.ontimeupdate = null
            audio.value.onseeking = null
            audio.value.onended = null
            audio.value.onerror = null
            audio.value = null
        }
        duration.value = Math.max(0, Number(song.duration) || 0)
        const position = Number(startAt)
        currentTime.value = duration.value > 0 && Number.isFinite(position)
            ? Math.max(0, Math.min(position, duration.value)) : 0
        lastRecordPath.value = ''
        lastCountedSong.value = ''
        lastTickTime.value = currentTime.value
        lastListeningClock = performance.now()
        accListenTime.value = 0
        songCounted.value = false
        currentSong.value = song

        const source = song.playUrl && song.playUrl !== song.path ? song.playUrl
            : window.electron?.toMusicFileUrl?.(song.path) || song.path
        const element = new Audio(source)
        audio.value = element
        audio.value.volume = Math.max(0, Math.min(1, volume.value || 0))
        if (currentTime.value > 0) audio.value.currentTime = currentTime.value

        // 音频设备路由
        const devId = localStorage.getItem(K_AUDIO_DEVICE) || ''
        if (devId) void routeMusicOutput(element, devId)

        audio.value.onloadedmetadata = () => {
            duration.value = audio.value.duration || 0
            syncMediaMetadata()
            syncMediaState()
        }
        audio.value.ontimeupdate = () => {
            currentTime.value = audio.value.currentTime || 0
            trackListening(song, currentTime.value)
            // AB 循环检测
            if (abLoop.value && loopB.value != null && currentTime.value >= loopB.value) {
                audio.value.currentTime = loopA.value
                currentTime.value = loopA.value
                lastTickTime.value = loopA.value
            }
            syncMediaState()
        }
        audio.value.onseeking = () => {
            lastTickTime.value = audio.value.currentTime || 0
            lastListeningClock = performance.now()
        }
        audio.value.onended = () => {
            trackListening(song, audio.value.currentTime || 0)
            isPlaying.value = false
            currentTime.value = 0
            syncMediaState()
            autoNextSong()
        }
        element.onerror = () => {
            if (audio.value !== element || !isPlaying.value) return
            isPlaying.value = false
            const unavailable = failed ?? new Set()
            unavailable.add(song.path)
            console.warn('[player] 音频无法播放', song.path, element.error?.code)
            syncMediaState()
            autoNextSong(unavailable)
        }
        isPlaying.value = autoplay
        if (autoplay) resumeAudio(audio.value)
        syncMediaMetadata()
        syncMediaState()
        initMediaControls()
        // 切歌后异步确保 UI 层 AB 标记彻底清除
        nextTick(() => {
            abLoop.value = false
            loopA.value = undefined
            loopB.value = undefined
        })
    }

    const setPlayList = (list) => {
        playList.value = Array.isArray(list) ? [...list] : []
        queueIndex = -1
        queueUndo.value = null
        if (playMode.value === 'random') regenerateShuffle()
    }

    const replaceQueueTracks = (replacements) => {
        const replace = song => replacements.get(song.path) || song
        playList.value = playList.value.map(replace)
        nextQueue.value = nextQueue.value.map(replace)
        queueAnchorPath = replacements.get(queueAnchorPath)?.path || queueAnchorPath
        queueUndo.value = null
        const replacement = currentSong.value && replacements.get(currentSong.value.path)
        if (replacement) playGlobalSong(replacement, { autoplay: isPlaying.value, startAt: currentTime.value, keepQueueAnchor: true, index: queueIndex })
        savePlayerState()
    }

    const rememberQueue = () => {
        queueUndo.value = {
            list: [...playList.value],
            next: [...nextQueue.value],
            order: [...shuffleOrder.value],
            index: queueIndex,
            currentPath: currentSong.value?.path,
        }
    }

    const queueTrack = (song, next = false) => {
        if (!song?.path || song.exists === false) return false
        const position = playList.value.findIndex(item => item.path === song.path)
        if (!next && position >= 0 && currentSong.value?.path !== song.path) {
            if (position === playList.value.length - 1) return false
            editQueue(false, position, playList.value.length - 1 - position)
            return true
        }
        rememberQueue()
        if (next) {
            nextQueue.value = [song, ...nextQueue.value.filter(item => item.path !== song.path)]
        } else {
            playList.value = [...playList.value, song]
            if (playMode.value === 'random') shuffleOrder.value.push(playList.value.length - 1)
        }
        savePlayerState()
        return true
    }

    const editQueue = (priority, index, offset = 0) => {
        const queue = priority ? nextQueue : playList
        const nextIndex = index + offset
        if (!queue.value[index] || (offset && !queue.value[nextIndex])) return
        const currentIndex = getCurrentSongIndex()
        rememberQueue()
        const reordered = [...queue.value]
        const [song] = reordered.splice(index, 1)
        if (offset) reordered.splice(nextIndex, 0, song)
        queue.value = reordered
        if (!priority) {
            const previousPositions = Array.from({ length: reordered.length + (offset ? 0 : 1) }, (_, position) => position)
            previousPositions.splice(index, 1)
            if (offset) previousPositions.splice(nextIndex, 0, index)
            queueIndex = previousPositions.indexOf(currentIndex)
            if (playMode.value === 'random') {
                const cursor = previousPositions.indexOf(shuffleOrder.value[shufflePos])
                shuffleOrder.value = shuffleOrder.value.map(position => previousPositions.indexOf(position)).filter(position => position >= 0)
                shufflePos = shuffleOrder.value.indexOf(cursor)
            }
        }
        savePlayerState()
    }

    const clearQueue = () => {
        rememberQueue()
        const playing = currentSong.value
        playList.value = playing ? [playing] : []
        queueIndex = playing ? 0 : -1
        nextQueue.value = []
        if (playMode.value === 'random') regenerateShuffle()
        savePlayerState()
    }

    const undoQueueEdit = () => {
        const previous = queueUndo.value
        if (!previous) return
        playList.value = previous.list
        queueIndex = previous.currentPath === currentSong.value?.path ? previous.index : -1
        nextQueue.value = previous.next
        queueUndo.value = null
        if (playMode.value === 'random') {
            shuffleOrder.value = previous.order
            shufflePos = shuffleOrder.value.indexOf(getCurrentSongIndex())
            if (shufflePos < 0 || shuffleOrder.value.length !== playList.value.length) regenerateShuffle()
        }
        savePlayerState()
    }

    const restoreQueue = (priority, anchor) => {
        nextQueue.value = priority
        queueAnchorPath = typeof anchor === 'string' ? anchor : ''
    }

    const playQueuedTrack = (index, failed) => {
        const song = nextQueue.value[index]
        if (!canPlay(song, failed)) return false
        queueAnchorPath ||= currentSong.value?.path || ''
        nextQueue.value = nextQueue.value.filter((_, position) => position !== index)
        if (queueUndo.value) queueUndo.value.next = queueUndo.value.next.filter(item => item.path !== song.path)
        playGlobalSong(song, { keepQueueAnchor: true, failed })
        savePlayerState()
        return true
    }

    const playSongInList = (song, index = -1) => {
        if (!song || !playList.value.length) return
        const idx = playList.value[index]?.path === song.path ? index : playList.value.findIndex(s =>
            (s.id && song.id && s.id === song.id) || (s.path && song.path && s.path === song.path)
        )
        if (idx !== -1) playGlobalSong(song, { index: idx })
    }

    const togglePlay = () => {
        if (!audio.value || !currentSong.value) return
        if (isPlaying.value) {
            trackListening(currentSong.value, audio.value.currentTime || 0)
            audio.value.pause()
            isPlaying.value = false
        } else {
            lastListeningClock = performance.now()
            isPlaying.value = true
            resumeAudio(audio.value)
        }
        syncMediaState()
    }

    const resumeAudio = (element) => {
        const request = ++playRequest
        const isCurrent = () => request === playRequest && audio.value === element && isPlaying.value
        const play = () => {
            if (!isCurrent()) return
            const output = pendingMusicOutput(element)
            if (output) {
                void output.then(play)
                return
            }
            if (element.error) {
                element.onerror?.()
                return
            }
            lastListeningClock = performance.now()
            element.play().catch(() => {
                if (!isCurrent() || element.paused === false) return
                if (element.error) element.onerror?.()
                else {
                    isPlaying.value = false
                    syncMediaState()
                }
            })
        }
        play()
    }

    const getCurrentSongIndex = () => {
        if (!currentSong.value || !playList.value.length) return -1
        const currentPath = currentSong.value.path
        if (queueIndex >= 0 && playList.value[queueIndex]?.path === currentPath) return queueIndex
        const exactIndex = currentPath ? playList.value.findIndex(song => song.path === currentPath) : -1
        if (exactIndex !== -1) return exactIndex
        const key = getSongKey(currentSong.value)
        let idx = playList.value.findIndex(x => getSongKey(x) === key)
        if (idx === -1) idx = playList.value.findIndex(x => x.name === currentSong.value.name && x.singer === currentSong.value.singer)
        return idx
    }

    const playNextPriority = failed => {
        const index = nextQueue.value.findIndex(song => canPlay(song, failed))
        return index >= 0 && playQueuedTrack(index, failed)
    }

    const advanceNext = (wrap, failed) => {
        const anchorIndex = playList.value.findIndex(song => song.path === queueAnchorPath)
        const idx = anchorIndex >= 0 ? anchorIndex : getCurrentSongIndex()
        const size = playList.value.length
        if (!size) return
        if (playMode.value === 'random') {
            const currentPath = currentSong.value?.path
            const hasOtherTrack = playList.value.some(song => song.path !== currentPath && canPlay(song, failed))
            for (let step = 0; step < size * 2; step++) {
                if (!shuffleOrder.value.length || shufflePos < 0 || shufflePos + 1 >= shuffleOrder.value.length) {
                    regenerateShuffle()
                } else {
                    shufflePos++
                }
                const index = shuffleOrder.value[shufflePos]
                const song = playList.value[index]
                if (canPlay(song, failed) && (!hasOtherTrack || song.path !== currentPath)) {
                    playGlobalSong(song, { index, failed })
                    return
                }
            }
            return
        }
        const end = wrap ? idx + size : size - 1
        for (let offset = idx + 1; offset <= end; offset++) {
            const index = offset % size
            const song = playList.value[index]
            if (!canPlay(song, failed)) continue
            if (queueAnchorPath && song.path === currentSong.value?.path) {
                if (playMode.value === 'list' && index === size - 1) return
                continue
            }
            playGlobalSong(song, { index, failed })
            return
        }
    }

    const nextSong = () => {
        if (!playNextPriority()) advanceNext(true)
    }

    const prevSong = () => {
        const idx = getCurrentSongIndex()
        if (idx === -1) return
        if (playMode.value === 'random') {
            for (let pos = Math.max(0, shufflePos - 1); pos >= 0; pos--) {
                const index = shuffleOrder.value[pos]
                if (!canPlay(playList.value[index])) continue
                shufflePos = pos
                playGlobalSong(playList.value[index], { index })
                return
            }
            return
        }
        const size = playList.value.length
        for (let step = 1; step <= size; step++) {
            const index = (idx - step + size) % size
            const song = playList.value[index]
            if (!canPlay(song)) continue
            playGlobalSong(song, { index })
            return
        }
    }

    const autoNextSong = (failed) => {
        if (playNextPriority(failed)) return
        if (playMode.value === 'singleLoop') playGlobalSong(currentSong.value, { failed })
        else if (playMode.value !== 'single') advanceNext(playMode.value !== 'list', failed)
    }

    const toggleMode = () => {
        const i = PLAY_MODES.indexOf(playMode.value)
        playMode.value = PLAY_MODES[(i + 1) % PLAY_MODES.length]
        modeIcon.value = PLAY_MODE_ICONS[playMode.value]
        localStorage.setItem(K_PLAY_MODE, playMode.value)
        if (playMode.value === 'random') regenerateShuffle()
    }

    const setPlayMode = (mode) => {
        if (!PLAY_MODES.includes(mode)) return
        playMode.value = mode
        modeIcon.value = PLAY_MODE_ICONS[mode]
        localStorage.setItem(K_PLAY_MODE, mode)
        if (mode === 'random') regenerateShuffle()
    }

    const seekTo = (time) => {
        if (audio.value) {
            audio.value.currentTime = time
            currentTime.value = time
            lastTickTime.value = time
            lastListeningClock = performance.now()
            syncMediaState()
        }
    }

    // ── 系统托盘信息更新 ──
    if (typeof window !== 'undefined') {
        watch([currentSong, isPlaying], () => {
            const api = window.electron
            if (!api?.updateTrayInfo) return
            const song = currentSong.value
            api.updateTrayInfo({
                songName: song ? (song.name || song.title || '未知歌曲') : '',
                isPlaying: isPlaying.value,
            })
        }, { immediate: true })
    }

    function toggleABLoop(a, b) {
        if (abLoop.value) {
            abLoop.value = false; loopA.value = null; loopB.value = null
        } else if (a != null && b != null && b > a) {
            loopA.value = a; loopB.value = b; abLoop.value = true
            seekTo(a)
        }
    }

    return {
        currentSong, isPlaying, currentTime, duration,
        playList, nextQueue, queueUndo, playMode, modeIcon, audio, volume,
        abLoop, loopA, loopB, toggleABLoop,
        setAudioVolume,
        playHistoryRevision,
        setPlayList, playSongInList, playGlobalSong, replaceQueueTracks,
        queueTrack, editQueue, clearQueue, undoQueueEdit, restoreQueue, playQueuedTrack,
        togglePlay, nextSong, prevSong, toggleMode, setPlayMode, seekTo,
        savePlayerState, suspendStateSaving,
    }
})
