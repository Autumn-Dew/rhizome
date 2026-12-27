const { BrowserWindow, screen } = require('electron')
const path = require('node:path')
const { lyricsPosition } = require('./lyrics-position.mjs')

function attachLyricsGuides(lyricsWindow, { isLocked, getSnapDistance, publishPosition, savePosition }) {
    let overlay = null
    let ready = false
    let proposedBounds = null
    let displayKey = null
    let lastGuideState = ''
    let finishing = false

    function currentPosition() {
        const bounds = proposedBounds ?? lyricsWindow.getBounds()
        return lyricsPosition(bounds, screen.getDisplayMatching(bounds).bounds)
    }

    function update() {
        if (finishing || !proposedBounds || isLocked() || !lyricsWindow.isVisible()) return
        const display = screen.getDisplayMatching(proposedBounds)
        const position = lyricsPosition(proposedBounds, display.bounds, getSnapDistance())
        publishPosition(position)
        if (!ready) return
        const { x, y, width, height } = display.bounds
        const key = `${display.id}:${x}:${y}:${width}:${height}`
        if (displayKey !== key) {
            overlay.setBounds(display.bounds)
            displayKey = key
        }
        const guideState = `${position.offsetX}:${position.offsetY}:${position.snapX}:${position.snapY}`
        if (lastGuideState !== guideState) {
            lastGuideState = guideState
            overlay.webContents.send('desktop-lyrics-guide-position', position)
        }
        if (!overlay.isVisible()) {
            overlay.showInactive()
            lyricsWindow.moveTop()
        }
    }

    function prepare() {
        if (overlay) return
        const bounds = screen.getDisplayMatching(lyricsWindow.getBounds()).bounds
        const guide = new BrowserWindow({
            ...bounds,
            frame: false,
            transparent: true,
            backgroundColor: '#00000000',
            show: false,
            focusable: false,
            skipTaskbar: true,
            resizable: false,
            movable: false,
            hasShadow: false,
            enableLargerThanScreen: true,
            webPreferences: {
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
                preload: path.join(__dirname, '../preload-lyrics-guides.js'),
            },
        })
        overlay = guide
        guide.setIgnoreMouseEvents(true)
        // Keep the lyrics above the guides, using the same native Z-order level.
        guide.setAlwaysOnTop(true, 'screen-saver')
        guide.once('ready-to-show', () => {
            ready = true
            update()
        })
        guide.on('closed', () => {
            overlay = null
            ready = false
            displayKey = null
            lastGuideState = ''
        })
        guide.loadFile(path.join(__dirname, '../lyrics-guides.html')).catch(error => {
            console.warn('[lyrics] 无法加载定位辅助线', error)
            if (!guide.isDestroyed()) guide.destroy()
        })
    }

    function hide() {
        proposedBounds = null
        if (overlay?.isVisible()) overlay.hide()
    }

    function finishMove() {
        if (finishing) return
        const shouldSnap = proposedBounds && lyricsWindow.isVisible() && !isLocked()
        finishing = true
        try {
            hide()
            const bounds = lyricsWindow.getBounds()
            const display = screen.getDisplayMatching(bounds)
            const { x, y } = lyricsPosition(bounds, display.bounds, shouldSnap ? getSnapDistance() : 0)
            if (x !== bounds.x || y !== bounds.y) lyricsWindow.setPosition(x, y)
            const finalBounds = lyricsWindow.getBounds()
            savePosition(finalBounds)
            publishPosition(lyricsPosition(finalBounds, screen.getDisplayMatching(finalBounds).bounds))
        } finally {
            finishing = false
        }
    }

    lyricsWindow.on('show', () => {
        if (!isLocked()) prepare()
        publishPosition(currentPosition())
    })
    lyricsWindow.on('will-move', (_event, bounds) => {
        if (finishing || isLocked() || !lyricsWindow.isVisible()) return
        proposedBounds = bounds
        prepare()
        update()
    })
    lyricsWindow.on('moved', finishMove)
    lyricsWindow.on('move', () => {
        if (!proposedBounds && !finishing && lyricsWindow.isVisible()) publishPosition(currentPosition())
    })
    lyricsWindow.on('hide', hide)
    lyricsWindow.on('minimize', hide)
    lyricsWindow.on('closed', () => {
        hide()
        overlay?.destroy()
    })
    return { hide, prepare, update, currentPosition }
}

module.exports = { attachLyricsGuides }
