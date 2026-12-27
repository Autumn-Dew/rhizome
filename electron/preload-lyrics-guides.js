const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('lyricsGuides', {
    onPosition(callback) {
        ipcRenderer.on('desktop-lyrics-guide-position', (_event, position) => callback(position))
    },
})
