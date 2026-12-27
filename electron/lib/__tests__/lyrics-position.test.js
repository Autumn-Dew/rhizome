import { expect, it } from 'vitest'
import { lyricsPosition, lyricsSnapDistance } from '../lyrics-position.mjs'

const display = { x: -1600, y: 80, width: 1601, height: 1001 }
const windowSize = { width: 800, height: 100 }

it('reports signed distance relative to the current display, including an odd-sized secondary display', () => {
    const position = lyricsPosition({ ...windowSize, x: -1214, y: 548 }, display)
    expect(position).toMatchObject({ offsetX: -15, offsetY: 17, snapX: false, snapY: false })
    expect(lyricsPosition({ ...windowSize, x: -1199, y: 531 }, display)).toMatchObject({ offsetX: 0, offsetY: 0 })
})

it('snaps each axis independently and includes the configured distance', () => {
    const position = lyricsPosition({ ...windowSize, x: -1211, y: 544 }, display, 12)
    expect(position).toEqual({ offsetX: -12, offsetY: 13, snapX: true, snapY: false, x: -1199, y: 544 })
    expect(lyricsPosition({ ...windowSize, x: -1195, y: 520 }, display, 12))
        .toMatchObject({ x: -1199, y: 531, snapX: true, snapY: true })
    expect(lyricsPosition({ ...windowSize, x: -1196, y: 535 }, display, 0))
        .toMatchObject({ x: -1196, y: 535, snapX: false, snapY: false })
})

it('normalizes stored distances and uses a default for missing or invalid values', () => {
    expect(lyricsSnapDistance(null)).toBe(12)
    expect(lyricsSnapDistance('')).toBe(12)
    expect(lyricsSnapDistance('0')).toBe(0)
    expect(lyricsSnapDistance(-8)).toBe(0)
    expect(lyricsSnapDistance(1000)).toBe(64)
    expect(lyricsSnapDistance('5.6')).toBe(6)
})
