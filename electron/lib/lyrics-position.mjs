export const DEFAULT_LYRICS_SNAP_DISTANCE = 12
export const MAX_LYRICS_SNAP_DISTANCE = 64

export function lyricsSnapDistance(value) {
    const number = typeof value === 'string' && value.trim() ? Number(value) : value
    return Number.isFinite(number)
        ? Math.max(0, Math.min(MAX_LYRICS_SNAP_DISTANCE, Math.round(number)))
        : DEFAULT_LYRICS_SNAP_DISTANCE
}

// Electron window coordinates use device-independent pixels. For an odd-sized
// display, the nearest integer window position counts as aligned.
export function lyricsPosition(bounds, display, distance = 0) {
    const centerX = Math.round(display.x + (display.width - bounds.width) / 2)
    const centerY = Math.round(display.y + (display.height - bounds.height) / 2)
    const offsetX = bounds.x - centerX
    const offsetY = bounds.y - centerY
    const snapX = distance > 0 && Math.abs(offsetX) <= distance
    const snapY = distance > 0 && Math.abs(offsetY) <= distance
    return { offsetX, offsetY, snapX, snapY, x: snapX ? centerX : bounds.x, y: snapY ? centerY : bounds.y }
}
