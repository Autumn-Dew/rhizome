const { app, BrowserWindow, ipcMain, Tray, Menu, dialog, globalShortcut, shell, screen } = require('electron')
const path = require('path')
const os = require('os')
const fs = require('fs/promises')
const mm = require('music-metadata')
const { createLogger } = require('./lib/logger.cjs')
const { createActionChainShortcutRegistry } = require('./lib/action-chain-shortcuts.cjs')
const { attachLyricsGuides } = require('./lib/lyrics-guides.cjs')
const { DEFAULT_LYRICS_SNAP_DISTANCE, lyricsPosition, lyricsSnapDistance } = require('./lib/lyrics-position.mjs')
const { writeReportFile } = require('./lib/report-file.cjs')
const { isLibraryBackup, isLibraryPaths, isLibraryFolders, readLibraryList, readDataJson, replaceDataFiles } = require('./lib/data-files.cjs')
const { upgradeBackupHistory } = require('./lib/legacy-data.mjs')
const { MAX_THEME_PACK_BYTES, normalizeThemePack } = require('./lib/theme-pack.mjs')

const DATA_DIR = path.join(app.getPath('userData'), 'data')

const gotTheLock = app.requestSingleInstanceLock()
if (!gotTheLock) {
    app.quit()
} else {
    app.on('second-instance', () => {
        if (win) {
            if (win.isMinimized()) win.restore()
            win.show()
            win.focus()
        }
    })
}


let win = null
let tray = null
let lyricWindow = null
let lyricGuides = null
let lyricReady = false
let lastLyricData = null
let lastLockState = false

function createWindow() {
    win = new BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 1000,
        minHeight: 700,
        frame: false,
        roundedCorners: false,
        show: false,
        backgroundColor: '#121212',
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
            // 开发者内容一律移除（dev 与打包版相同，不做环境判断）
            devTools: false,
            preload: path.join(__dirname, 'preload.js'),
            webSecurity: false,
            // 光标音效由 mouseover 触发（非用户手势），需允许无手势播放音频
            autoplayPolicy: 'no-user-gesture-required',
        },
    })

    win.webContents.setWindowOpenHandler(({ url }) => {
        if (url === 'https://space.bilibili.com/354567248') {
            void shell.openExternal(url).catch(error => console.warn('[about] 无法打开 B 站主页', error))
        }
        return { action: 'deny' }
    })

    win.once('ready-to-show', () => {
        win.show()
        logger?.info('[timing] window ready-to-show')
    })

    if (app.isPackaged) {
        win.loadFile(path.join(__dirname, '../dist/index.html'))
    } else {
        win.loadURL('http://localhost:9000')
    }

    win.removeMenu()
    setupRendererLogging(win)
    // 开发者内容一律移除（dev 与打包版相同，不做环境判断）：
    // 不自动打开 DevTools、不响应 F12 / Ctrl+Shift+I、禁用右键菜单（含「检查元素」），
    // 并对任何残余入口做兜底关闭。
    win.webContents.on('devtools-opened', () => win.webContents.closeDevTools())
    win.webContents.on('context-menu', (e) => e.preventDefault())

    win.on('close', (e) => {
        if (!app.isQuitting) {
            e.preventDefault()
            win.webContents.send('global-player-stop')
            win.hide()
        }
    })

    win.on('maximize', () => win.webContents.send('window-maximized', true))
    win.on('unmaximize', () => win.webContents.send('window-maximized', false))

    createTray()
}

function createTray() {
    const trayIconPath = path.join(__dirname, './icons/img.png')
    tray = new Tray(trayIconPath)

    tray.setToolTip('Rhizome · 音乐播放器')

    tray.on('click', () => {
        win.isVisible() ? win.hide() : win.show()
    })

    buildTrayMenu()
}

// 托盘状态
let traySongName = ''
let trayIsPlaying = false
let trayLyricsVisible = false

function buildTrayMenu() {
    const songLabel = traySongName || '未在播放'
    const playLabel = trayIsPlaying ? '暂停' : '播放'
    const lyricsLabel = trayLyricsVisible ? '隐藏桌面歌词' : '显示桌面歌词'

    const menu = Menu.buildFromTemplate([
        { label: songLabel, enabled: false },
        { type: 'separator' },
        { label: '打开主界面', click: () => { if (win.isMinimized()) win.restore(); win.show(); win.focus() } },
        { type: 'separator' },
        { label: '上一首', click: () => win?.webContents.send('media-prev') },
        { label: playLabel, click: () => win?.webContents.send('media-play-pause') },
        { label: '下一首', click: () => win?.webContents.send('media-next') },
        { type: 'separator' },
        { label: '音量 +', click: () => win?.webContents.send('media-vol-up') },
        { label: '音量 -', click: () => win?.webContents.send('media-vol-down') },
        { type: 'separator' },
        { label: lyricsLabel, click: () => win?.webContents.send('toggle-desktop-lyrics') },
        { type: 'separator' },
        { label: '退出', click: () => quitApp() },
    ])

    tray.setContextMenu(menu)
}

// ── IPC：渲染进程通知托盘更新歌曲/状态 ──
ipcMain.on('update-tray-info', (_e, data) => {
    let changed = false
    if (data.songName !== undefined && data.songName !== traySongName) { traySongName = data.songName; changed = true }
    if (data.isPlaying !== undefined && data.isPlaying !== trayIsPlaying) { trayIsPlaying = data.isPlaying; changed = true }
    if (data.lyricsVisible !== undefined && data.lyricsVisible !== trayLyricsVisible) { trayLyricsVisible = data.lyricsVisible; changed = true }
    if (changed) buildTrayMenu()
})

// ============================================================
// 桌面歌词窗口
// ============================================================
const LYRICS_POS_FILE = path.join(DATA_DIR, 'desktop-lyrics-pos.json')
const LYRICS_LOCK_FILE = path.join(DATA_DIR, 'desktop-lyrics-lock.json')
const LYRICS_SIZE = { width: 800, height: 100 }
let lyricSnapDistance = DEFAULT_LYRICS_SNAP_DISTANCE
let lastLyricsPosition = null

function publishLyricsPosition({ offsetX, offsetY }) {
    if (lastLyricsPosition?.offsetX === offsetX && lastLyricsPosition?.offsetY === offsetY) return
    lastLyricsPosition = { offsetX, offsetY }
    if (win && !win.isDestroyed()) win.webContents.send('desktop-lyrics-position-changed', lastLyricsPosition)
}

function saveLyricsPosition({ x, y }) {
    try {
        const io = require('node:fs')
        io.mkdirSync(DATA_DIR, { recursive: true })
        io.writeFileSync(LYRICS_POS_FILE, JSON.stringify({ x, y }), 'utf8')
    } catch (error) {
        console.warn('[lyrics] 无法保存窗口位置', error)
    }
}

function readLyricsPosition() {
    try {
        const { x, y } = JSON.parse(require('node:fs').readFileSync(LYRICS_POS_FILE, 'utf8'))
        if (Number.isInteger(x) && Number.isInteger(y)) return { x, y }
    } catch {}
    return null
}

function createLyricWindow() {
    if (lyricWindow && !lyricWindow.isDestroyed()) return

    const primaryDisplay = screen.getPrimaryDisplay()
    const { width: sw, height: sh } = primaryDisplay.workAreaSize

    // 恢复保存的位置，或默认屏幕居中偏下
    const savedPos = readLyricsPosition()

    const x = savedPos?.x ?? Math.round((sw - LYRICS_SIZE.width) / 2)
    const y = savedPos?.y ?? 45

    lyricWindow = new BrowserWindow({
        ...LYRICS_SIZE,
        x,
        y,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        hasShadow: false,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
            preload: path.join(__dirname, 'preload-lyrics.js'),
        },
    })

    if (app.isPackaged) {
        lyricWindow.loadFile(path.join(__dirname, '../dist/desktop-lyrics.html'))
    } else {
        lyricWindow.loadURL('http://localhost:9000/desktop-lyrics.html')
    }

    // 禁用右键菜单
    lyricWindow.webContents.on('context-menu', (e) => e.preventDefault())

    // 确保始终置顶（部分系统上 hide/show 后可能丢失）
    lyricWindow.webContents.on('did-finish-load', () => {
        lyricWindow?.setAlwaysOnTop(true, 'screen-saver')
    })

    lyricWindow.on('closed', () => {
        lyricWindow = null
        lyricGuides = null
        lyricReady = false
        lastLyricData = null
        lastLockState = false
    })
    lyricGuides = attachLyricsGuides(lyricWindow, {
        isLocked: () => lastLockState,
        getSnapDistance: () => lyricSnapDistance,
        publishPosition: publishLyricsPosition,
        savePosition: saveLyricsPosition,
    })

    // 初始隐藏，等待主窗口发送显示指令
    lyricWindow.hide()
}

// ============================================================
// 桌面歌词 IPC handlers
// ============================================================
ipcMain.on('show-desktop-lyrics', () => {
    if (!lyricWindow || lyricWindow.isDestroyed()) createLyricWindow()
    lyricWindow?.setAlwaysOnTop(true, 'screen-saver')
    lyricWindow?.show()
})

ipcMain.on('hide-desktop-lyrics', () => {
    lyricWindow?.hide()
})

ipcMain.on('set-desktop-lyrics-snap-distance', (event, distance) => {
    if (event.sender !== win?.webContents) return
    lyricSnapDistance = lyricsSnapDistance(distance)
    lyricGuides?.update()
})

ipcMain.handle('get-desktop-lyrics-position', event => {
    if (event.sender !== win?.webContents) return null
    const saved = lyricGuides ? null : readLyricsPosition()
    const bounds = saved ? { ...saved, ...LYRICS_SIZE } : null
    if (!lyricGuides && !bounds) return lastLyricsPosition
    const position = lyricGuides ? lyricGuides.currentPosition()
        : lyricsPosition(bounds, screen.getDisplayMatching(bounds).bounds)
    const { offsetX, offsetY } = position
    return { offsetX, offsetY }
})

function applyDesktopLyricsLock(locked) {
    lastLockState = locked
    if (locked && lyricGuides) {
        lyricGuides.hide()
        publishLyricsPosition(lyricGuides.currentPosition())
    }
    else if (lyricWindow?.isVisible()) lyricGuides?.prepare()
    if (lyricWindow && !lyricWindow.isDestroyed()) {
        lyricWindow.setIgnoreMouseEvents(lastLockState, { forward: true })
        lyricWindow.webContents.send('desktop-lyrics-lock-changed', lastLockState)
    }
}

ipcMain.on('set-desktop-lyrics-lock', (_e, locked) => {
    applyDesktopLyricsLock(!!locked)
    try { require('fs').writeFileSync(LYRICS_LOCK_FILE, JSON.stringify(lastLockState), 'utf8') } catch {}
})

ipcMain.handle('get-desktop-lyrics-lock', (event, legacy) => {
    // 优先内存，回退文件
    if (lastLockState) return true
    const io = require('node:fs')
    try {
        const raw = io.readFileSync(LYRICS_LOCK_FILE, 'utf8')
        lastLockState = JSON.parse(raw) === true
    } catch (error) {
        if (error.code !== 'ENOENT' || typeof legacy !== 'boolean' || event.sender !== win?.webContents) return lastLockState
        try {
            io.mkdirSync(DATA_DIR, { recursive: true })
            io.writeFileSync(LYRICS_LOCK_FILE, JSON.stringify(legacy), { encoding: 'utf8', flag: 'wx' })
            applyDesktopLyricsLock(legacy)
        } catch (writeError) {
            if (writeError.code === 'EEXIST') return JSON.parse(io.readFileSync(LYRICS_LOCK_FILE, 'utf8')) === true
            console.warn('[lyrics] 旧歌词锁定状态写入失败，将在下次启动重试', writeError)
            return legacy
        }
    }
    return lastLockState
})


ipcMain.on('update-desktop-lyrics', (_e, data) => {
    lastLyricData = data
    if (lyricWindow && !lyricWindow.isDestroyed() && lyricReady) {
        lyricWindow.webContents.send('desktop-lyrics-update', data)
    }
})

ipcMain.on('desktop-lyrics-ready', () => {
    lyricReady = true
    lyricWindow?.setAlwaysOnTop(true, 'screen-saver')
    // 从文件恢复锁定状态（兜底 IPC 时序问题）
    if (!lastLockState) {
        try {
            const raw = require('fs').readFileSync(LYRICS_LOCK_FILE, 'utf8')
            lastLockState = JSON.parse(raw) === true
        } catch {}
    }
    if (lyricWindow && !lyricWindow.isDestroyed()) {
        // 应用锁定状态
        if (lastLockState) {
            lyricWindow.setIgnoreMouseEvents(true, { forward: true })
        }
        // 补发最后一次歌词数据
        if (lastLyricData) {
            lyricWindow.webContents.send('desktop-lyrics-update', lastLyricData)
        }
        // 补发锁定状态
        lyricWindow.webContents.send('desktop-lyrics-lock-changed', lastLockState)
    }
})

ipcMain.on('window-minimize', () => win?.minimize())
ipcMain.on('window-hide', () => win?.hide())

ipcMain.on('window-maximize', () => {
    if (!win) return
    win.isMaximized() ? win.unmaximize() : win.maximize()
})


ipcMain.handle('get-user-music-dir', () =>
    path.join(os.homedir(), 'Music')
)

// ============================================================
// 音频格式：覆盖 music-metadata 支持的所有主流格式
// ============================================================
const AUDIO_EXTENSIONS = [
    // 有损格式
    'mp3', 'm4a', 'aac', 'ogg', 'opus', 'wma', 'mpc', 'spx',
    // 无损格式
    'flac', 'wav', 'ape', 'wv', 'aiff', 'aif', 'tta',
    // DSD
    'dsf', 'dff',
    // 容器格式
    'mka', 'mp4', 'webm', 'mkv',
]

ipcMain.handle('select-audio-files', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        title: '选择音频文件',
        properties: ['openFile', 'multiSelections'],
        filters: [
            {
                name: '所有音频文件',
                extensions: AUDIO_EXTENSIONS
            },
            {
                name: '无损音频',
                extensions: ['flac', 'wav', 'ape', 'wv', 'aiff', 'aif', 'tta', 'dsf', 'dff']
            },
            {
                name: '有损音频',
                extensions: ['mp3', 'm4a', 'aac', 'ogg', 'opus', 'wma', 'mpc', 'spx']
            },
        ]
    })
    return canceled ? [] : filePaths
})

// ============================================================
// 文件夹导入：选择文件夹，扫描所有音频文件
// ============================================================
ipcMain.handle('select-audio-folder', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        title: '选择音乐文件夹',
        properties: ['openDirectory'],
    })
    if (canceled || !filePaths.length) return null

    const dirPath = filePaths[0]
    const dirName = path.basename(dirPath)

    // 递归扫描文件夹中的音频文件
    const audioFiles = []
    async function scanDir(dir) {
        try {
            const entries = await fs.readdir(dir, { withFileTypes: true })
            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name)
                if (entry.isDirectory()) {
                    await scanDir(fullPath)
                } else if (entry.isFile()) {
                    const ext = path.extname(entry.name).toLowerCase().replace('.', '')
                    if (AUDIO_EXTENSIONS.includes(ext)) {
                        audioFiles.push(fullPath)
                    }
                }
            }
        } catch (e) {
            // 跳过无权限的目录
        }
    }
    await scanDir(dirPath)

    return { dirPath, dirName, files: audioFiles }
})

// ============================================================
// 持久化：用 JSON 文件存储路径（比 localStorage 可靠）
// ============================================================
const PATHS_FILE = path.join(DATA_DIR, 'music-paths.json')
const FOLDERS_FILE = path.join(DATA_DIR, 'music-folders.json')
const INDEX_FILE = path.join(DATA_DIR, 'music-index-v2.json')
const ARTWORK_DIR = path.join(DATA_DIR, 'artwork')

async function ensureDataDir() {
    try { await fs.mkdir(DATA_DIR, { recursive: true }) } catch (e) {
        console.error('[rhizome] 创建数据目录失败:', DATA_DIR, e.message)
    }
}

async function loadJsonFile(filePath, fallback) {
    await ensureDataDir()
    try {
        const raw = await fs.readFile(filePath, 'utf8')
        return JSON.parse(raw)
    } catch {
        return fallback
    }
}

async function saveJsonFile(filePath, data) {
    await ensureDataDir()
    try {
        await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8')
    } catch (e) {
        console.error('[rhizome] 保存数据失败:', filePath, e.message)
        throw e
    }
}

ipcMain.handle('load-music-paths', async () => {
    return readLibraryList(PATHS_FILE, isLibraryPaths)
})

ipcMain.handle('load-music-index', async () => {
    const start = performance.now()
    const index = await loadJsonFile(INDEX_FILE, null)
    logger?.info(`[timing] music index disk read ${Math.round(performance.now() - start)}ms`)
    return index
})

ipcMain.handle('get-artwork-cache-dir', async () => {
    await fs.mkdir(ARTWORK_DIR, { recursive: true })
    return ARTWORK_DIR
})

ipcMain.on('library-visible', (event, timings) => {
    if (event.sender !== win?.webContents) return
    logger?.info(`[timing] app visible ${Number(timings?.shellMs)}ms, library painted ${Number(timings?.libraryMs)}ms`)
})

let libraryWrite = Promise.resolve()
function queueLibraryWrite(operation) {
    const write = libraryWrite.then(operation)
    libraryWrite = write.catch(() => {})
    return write
}

ipcMain.handle('save-music-index', (_event, index) =>
    queueLibraryWrite(async () => {
        await saveJsonFile(INDEX_FILE + '.tmp', index)
        await fs.rename(INDEX_FILE + '.tmp', INDEX_FILE)
    }))

function saveLibraryChanges({ paths, folders }) {
    return queueLibraryWrite(async () => {
        const changes = []
        if (paths !== undefined) {
            if (!isLibraryPaths(paths)) throw new Error('Invalid music paths')
            await readLibraryList(PATHS_FILE, isLibraryPaths)
            changes.push([PATHS_FILE, paths])
        }
        if (folders !== undefined) {
            if (!isLibraryFolders(folders)) throw new Error('Invalid music folders')
            await readLibraryList(FOLDERS_FILE, isLibraryFolders)
            changes.push([FOLDERS_FILE, folders])
        }
        if (!changes.length) return false
        await ensureDataDir()
        await replaceDataFiles(changes)
        return true
    })
}

ipcMain.handle('save-music-paths', (_event, paths) => saveLibraryChanges({ paths }))
ipcMain.handle('save-music-library', (event, paths, folders) => {
    if (event.sender !== win?.webContents) return false
    return saveLibraryChanges({ paths, folders })
})

ipcMain.handle('load-music-folders', async () => {
    return readLibraryList(FOLDERS_FILE, isLibraryFolders)
})

ipcMain.handle('save-music-folders', (_event, folders) => saveLibraryChanges({ folders }))

// ============================================================
// 备份 / 恢复
// ============================================================
ipcMain.handle('backup-data', async (_event, playlistData) => {
    const { canceled, filePath } = await dialog.showSaveDialog({
        title: '保存备份',
        defaultPath: 'rhizome-backup.json',
        filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (canceled || !filePath) return { ok: false, reason: 'cancelled' }
    const resolved = path.resolve(filePath).toLowerCase()
    if ([PATHS_FILE, FOLDERS_FILE, INDEX_FILE, LYRICS_LOCK_FILE, LYRICS_POS_FILE]
        .some(file => path.resolve(file).toLowerCase() === resolved)) return { ok: false, reason: 'invalid' }
    return queueLibraryWrite(async () => {
        const paths = await readLibraryList(PATHS_FILE, isLibraryPaths)
        const folders = await readLibraryList(FOLDERS_FILE, isLibraryFolders)
        const playlists = { ...playlistData }
        playlists.rhizome_desktop_lyrics_locked = String(await readDataJson(LYRICS_LOCK_FILE, lastLockState) === true)
        const snapshot = { paths, folders, playlists, time: Date.now() }
        if (!isLibraryBackup(snapshot)) return { ok: false, reason: 'invalid' }
        await replaceDataFiles([[filePath, snapshot]])
        return { ok: true }
    })
})

let selectedBackup = null
let restoreRequest = 0
ipcMain.handle('restore-data', async (event, token) => {
    if (event.sender !== win?.webContents) return { ok: false, reason: 'invalid' }
    if (token !== undefined) {
        const pending = selectedBackup
        selectedBackup = null
        if (!pending || pending.token !== token) return { ok: false, reason: 'invalid' }
        const { data } = pending
        return queueLibraryWrite(async () => {
            const changes = [[PATHS_FILE, data.paths], [FOLDERS_FILE, data.folders || []], [INDEX_FILE, []]]
            const restoreLock = data.playlists && Object.hasOwn(data.playlists, 'rhizome_desktop_lyrics_locked')
            const locked = data.playlists?.rhizome_desktop_lyrics_locked === 'true'
            if (restoreLock) changes.push([LYRICS_LOCK_FILE, locked])
            await ensureDataDir()
            await replaceDataFiles(changes)
            if (restoreLock) applyDesktopLyricsLock(locked)
            return { ok: true }
        })
    }

    selectedBackup = null
    const { canceled, filePaths } = await dialog.showOpenDialog({
        title: '选择备份文件',
        filters: [{ name: 'JSON', extensions: ['json'] }],
        properties: ['openFile']
    })
    if (canceled || !filePaths.length) return { ok: false, reason: 'cancelled' }
    const data = await loadJsonFile(filePaths[0], null)
    if (!isLibraryBackup(data)) return { ok: false, reason: 'invalid' }
    data.playlists = upgradeBackupHistory(data.playlists)
    selectedBackup = { token: ++restoreRequest, data }
    return { ok: true, token: selectedBackup.token, playlists: data.playlists || null }
})

// 主题文件通过用户选择的路径导入、导出。
ipcMain.handle('import-theme-pack', async (event) => {
    if (event.sender !== win?.webContents) return { ok: false, reason: 'unavailable' }
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
        title: '导入 Rhizome 主题', filters: [{ name: 'Rhizome 主题', extensions: ['json'] }], properties: ['openFile'],
    })
    if (canceled || !filePaths.length) return { ok: false, reason: 'cancelled' }
    try {
        const file = await fs.open(filePaths[0], 'r')
        let contents
        try {
            const size = await file.stat()
            if (!size.isFile() || size.size > MAX_THEME_PACK_BYTES) return { ok: false, reason: 'invalid', message: '请选用不超过 32 KiB 的主题 JSON 文件' }
            const bytes = Buffer.alloc(MAX_THEME_PACK_BYTES + 1)
            let length = 0
            while (length < bytes.length) {
                const { bytesRead } = await file.read(bytes, length, bytes.length - length, null)
                if (!bytesRead) break
                length += bytesRead
            }
            if (length > MAX_THEME_PACK_BYTES) return { ok: false, reason: 'invalid', message: '主题文件超过 32 KiB' }
            contents = bytes.toString('utf8', 0, length).replace(/^\uFEFF/, '')
        } finally {
            await file.close()
        }
        try {
            return { ok: true, pack: normalizeThemePack(JSON.parse(contents)) }
        } catch (error) {
            const message = error instanceof SyntaxError ? '主题文件不是有效的 JSON' : error.message
            return { ok: false, reason: 'invalid', message }
        }
    } catch {
        return { ok: false, reason: 'unavailable', message: '无法读取主题文件' }
    }
})

async function saveThemeResource(options, contents) {
    const { canceled, filePath } = await dialog.showSaveDialog(win, options)
    if (canceled || !filePath) return { ok: false, reason: 'cancelled' }
    const staging = await fs.mkdtemp(path.join(path.dirname(filePath), '.rhizome-theme-'))
    const stagedFile = path.join(staging, 'export')
    try {
        await fs.writeFile(stagedFile, contents, 'utf8')
        await fs.rename(stagedFile, filePath)
    } finally {
        await fs.unlink(stagedFile).catch(() => {})
        await fs.rmdir(staging).catch(() => {})
    }
    return { ok: true }
}

ipcMain.handle('export-theme-pack', async (event, value) => {
    if (event.sender !== win?.webContents) return { ok: false, reason: 'unavailable' }
    const pack = normalizeThemePack(value)
    return saveThemeResource({
        title: '保存 Rhizome 主题', defaultPath: pack.id + '.rhizome-theme.json',
        filters: [{ name: 'Rhizome 主题', extensions: ['json'] }],
    }, JSON.stringify(pack, null, 2) + '\n')
})

ipcMain.handle('export-theme-guide', async (event, markdown) => {
    if (event.sender !== win?.webContents || typeof markdown !== 'string' || Buffer.byteLength(markdown) > 262_144) {
        return { ok: false, reason: 'invalid' }
    }
    return saveThemeResource({
        title: '保存主题编写规范', defaultPath: 'Rhizome-theme-authoring.md',
        filters: [{ name: 'Markdown', extensions: ['md'] }],
    }, markdown)
})

// 手动与自动报告通过同一入口写入 PNG。
ipcMain.handle('save-report-file', (event, dirPath, filename, base64Data) =>
    event.sender === win?.webContents && writeReportFile(dirPath, filename, base64Data))

ipcMain.handle('select-report-dir', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        title: '选择报告保存目录',
        properties: ['openDirectory', 'createDirectory']
    })
    if (canceled || !filePaths.length) return ''
    return filePaths[0]
})

ipcMain.handle('open-path', async (e, p) => {
    return shell.openPath(p)
})

// ============================================================
// 开机自启
// ============================================================
function loginItemOptions() {
    return process.platform === 'win32' && !app.isPackaged ? { path: process.execPath, args: [app.getAppPath()] } : {}
}

ipcMain.handle('get-auto-launch', () => app.getLoginItemSettings(loginItemOptions()).openAtLogin)

ipcMain.handle('set-auto-launch', (_event, enabled) => {
    const options = loginItemOptions()
    app.setLoginItemSettings({ ...options, openAtLogin: !!enabled })
    return app.getLoginItemSettings(options).openAtLogin
})

ipcMain.handle('clear-all-data', () =>
    queueLibraryWrite(async () => {
        await ensureDataDir()
        await replaceDataFiles([[PATHS_FILE, []], [FOLDERS_FILE, []], [INDEX_FILE, []]])
        return true
    }))

const REPORT_QUIT_TIMEOUT_MS = 12_000
let quitTimer = null

function finishQuit() {
    clearTimeout(quitTimer)
    quitTimer = null
    if (win && !win.isDestroyed()) win.destroy()
    app.quit()
}

function quitApp() {
    if (app.isQuitting) return
    app.isQuitting = true
    lyricWindow?.destroy()
    tray?.destroy()
    tray = null
    if (win && !win.isDestroyed()) {
        // 请求渲染进程在退出前生成报告，完成回 quit-ready；超时兜底强制退出
        quitTimer = setTimeout(finishQuit, REPORT_QUIT_TIMEOUT_MS)
        win.webContents.send('prepare-quit')
    } else {
        app.quit()
    }
}

ipcMain.on('quit-ready', (event) => {
    if (!app.isQuitting || quitTimer === null || event.sender !== win?.webContents) return
    finishQuit()
})

ipcMain.on('app-quit', () => {
    quitApp()
})

// ============================================================
// 封面提取：优先内嵌 → 回退侧车文件
// ============================================================
const COVER_NAMES = [
    'cover.jpg', 'cover.png', 'cover.webp', 'cover.jpeg',
    'folder.jpg', 'folder.png',
    'album.jpg', 'album.png',
    'AlbumArt.jpg', 'AlbumArt.png',
    'front.jpg', 'front.png',
]

async function findSidecarCover(audioPath) {
    const dir = path.dirname(audioPath)
    for (const name of COVER_NAMES) {
        try {
            const full = path.join(dir, name)
            await fs.access(full)
            const buf = await fs.readFile(full)
            const ext = path.extname(name).toLowerCase()
            const mimeMap = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }
            const mime = mimeMap[ext] || 'image/jpeg'
            return { data: buf, mime }
        } catch {}
    }
    return null
}

ipcMain.handle('getAudioCover', async (e, filePath) => {
    try {
        // 先尝试内嵌封面
        const data = await mm.parseFile(filePath)
        const pic = data.common.picture?.[0]
        if (pic) {
            return {
                data: Buffer.from(pic.data),
                mime: pic.format || 'image/jpeg',
                source: 'embedded'
            }
        }
        // 回退到侧车封面
        const sidecar = await findSidecarCover(filePath)
        if (sidecar) {
            return { data: sidecar.data, mime: sidecar.mime, source: 'sidecar' }
        }
        return null
    } catch (e) {
        // 最后尝试侧车封面
        try {
            const sidecar = await findSidecarCover(filePath)
            if (sidecar) {
                return { data: sidecar.data, mime: sidecar.mime, source: 'sidecar' }
            }
        } catch {}
        return null
    }
})

// ============================================================
// 侧车封面查询（preload 调用）
// ============================================================
ipcMain.handle('find-sidecar-cover', async (e, audioPath) => {
    try {
        return await findSidecarCover(audioPath)
    } catch {
        return null
    }
})

ipcMain.handle('media-update', (e, info) => {
    if (!win) return
    try {
        win.setMediaPositionState({
            duration: info.duration || 0,
            position: info.currentTime || 0,
        })
        win.setMediaMetadata({
            title: info.title || '未知歌曲',
            artist: info.artist || '未知歌手',
            album: info.album || 'Rhizome',
            artwork: info.coverUrl ? [{ src: info.coverUrl }] : [],
        })
    } catch (err) {}
})

ipcMain.handle('media-play', () => {
    win?.webContents.send('media-play')
})
ipcMain.handle('media-pause', () => {
    win?.webContents.send('media-pause')
})
ipcMain.handle('media-prev', () => {
    win?.webContents.send('media-prev')
})
ipcMain.handle('media-next', () => {
    win?.webContents.send('media-next')
})


// ============================================================
// 全局快捷键系统
// ============================================================
function buildAccelerator(combo) {
    const parts = []
    if (combo.ctrl) parts.push('CommandOrControl')
    if (combo.shift) parts.push('Shift')
    if (combo.alt) parts.push('Alt')
    const key = combo.code
        .replace('Key', '').replace('Digit', '')
        .replace('ArrowLeft', 'Left').replace('ArrowRight', 'Right')
        .replace('ArrowUp', 'Up').replace('ArrowDown', 'Down')
        .replace('Backslash', '\\').replace('Slash', '/')
        .replace('BracketLeft', '[').replace('BracketRight', ']')
        .replace('Semicolon', ';').replace('Quote', "'")
        .replace('Comma', ',').replace('Period', '.')
        .replace('Minus', '-').replace('Equal', '=')
    parts.push(key)
    return parts.join('+')
}

const actionChainShortcuts = createActionChainShortcutRegistry(globalShortcut, buildAccelerator, id => {
    win?.webContents.send('action-chain-execute', id)
})
const playbackAccelerators = new Set()

function registerPlaybackShortcuts(list) {
    for (const accelerator of playbackAccelerators) globalShortcut.unregister(accelerator)
    playbackAccelerators.clear()
    for (const s of list || []) {
        if (!s.combo?.code) continue
        try {
            const accelerator = buildAccelerator(s.combo)
            const registered = globalShortcut.register(accelerator, () => {
                if (s.event === 'toggle-window') {
                    if (!win) return
                    if (win.isVisible()) { win.hide() } else { win.show(); win.focus() }
                    win.webContents.send('toggle-window')
                } else if (s.event) {
                    win?.webContents.send(s.event)
                }
            })
            if (registered) playbackAccelerators.add(accelerator)
        } catch {}
    }
    return true
}

ipcMain.handle('update-global-shortcuts', (_event, list) => registerPlaybackShortcuts(list))
ipcMain.handle('update-action-chain-shortcuts', (event, bindings, requiredId) => {
    if (event.sender !== win?.webContents) return { ok: false, reason: 'invalid' }
    return actionChainShortcuts.replace(bindings, requiredId)
})

let logger = null

// 把 renderer 的 console / 崩溃事件落盘（打包环境无 DevTools 时定位问题）
function setupRendererLogging(w) {
    const wc = w.webContents
    wc.on('console-message', (_e, ...rest) => {
        if (!logger) return
        // Electron 41 新签名 (event, details)；旧签名为 (event, level, message, line, sourceId)，两者都兼容
        let level, message, line, source
        if (rest.length >= 3 && typeof rest[1] === 'string') {
            [level, message, line, source] = rest
        } else {
            const d = rest[0] || {}
            level = d.level; message = d.message; line = d.lineNumber; source = d.sourceId
        }
        logger.write(`RENDERER/${level ?? 'log'}`, [`${message} (${source || '?'}:${line ?? '?'})`])
    })
    wc.on('render-process-gone', (_e, details) => logger?.error('[crash] render-process-gone', details))
    wc.on('preload-error', (_e, preloadPath, error) => logger?.error('[crash] preload-error', preloadPath, error))
    wc.on('unresponsive', () => logger?.warn('[perf] renderer unresponsive'))
    wc.on('responsive', () => logger?.info('[perf] renderer responsive'))
    wc.on('did-finish-load', () => logger?.info('[timing] did-finish-load'))
    wc.on('did-fail-load', (_e, code, desc, url) => logger?.error('[crash] did-fail-load', code, desc, url))
}

// 「调试日志」开关（设置页 → 系统选项，默认关闭）：
// 关闭时 main 侧日志不落盘；开启后由渲染进程在启动与切换时同步过来
ipcMain.on('set-log-enabled', (_e, enabled) => {
    logger?.setEnabled(!!enabled)
})

app.whenReady().then(() => {
    // 文件日志（打包环境无 DevTools，供用户回传定位渲染/性能问题）
    // 默认关闭：渲染进程启动后按 localStorage 的「调试日志」开关同步（见 set-log-enabled）
    logger = createLogger(path.join(app.getPath('userData'), 'logs'))
    logger.hookConsole()
    logger.info('=== app ready ===', {
        version: app.getVersion(),
        packaged: app.isPackaged,
        electron: process.versions.electron,
        userData: app.getPath('userData'),
        logFile: logger.filePath,
    })
    // 设置 AppUserModelID，使 Windows 媒体控件（SMTC）显示应用名「Rhizome」而非「未知应用」
    app.setAppUserModelId('com.rhizome.music.player')
    createWindow()

    // 初始全局快捷键
    const initialShortcuts = [
        { combo: { code: 'Slash', ctrl: true, shift: true, alt: false }, event: 'media-play-pause' },
        { combo: { code: 'ArrowRight', ctrl: true, shift: false, alt: false }, event: 'media-next' },
        { combo: { code: 'ArrowLeft', ctrl: true, shift: false, alt: false }, event: 'media-prev' },
        { combo: { code: 'ArrowUp', ctrl: true, shift: false, alt: false }, event: 'media-vol-up' },
        { combo: { code: 'ArrowDown', ctrl: true, shift: false, alt: false }, event: 'media-vol-down' },
        { combo: { code: 'Backslash', ctrl: true, shift: false, alt: false }, event: 'toggle-window' },
        { combo: { code: 'Quote', ctrl: true, shift: false, alt: false }, event: 'toggle-desktop-lyrics' },
    ]
    registerPlaybackShortcuts(initialShortcuts)

    if (process.platform === 'win32') {
        app.on('media-play-pause', () => {
            win?.webContents.send('media-play-pause')
        })
        app.on('media-next-track', () => {
            win?.webContents.send('media-next')
        })
        app.on('media-previous-track', () => {
            win?.webContents.send('media-prev')
        })
    }
})

app.on('window-all-closed', () => {
    if (app.isQuitting) app.quit()
})

app.on('will-quit', () => {
    globalShortcut.unregisterAll()
    logger?.info('=== will-quit ===')
    logger?.close()
})

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
