import { describe, expect, it } from 'vitest'
import { buildPickerLayout } from '../picker-lanes'

const tracks = Array.from({ length: 40 }, (_, index) => `track-${index}`)

describe('responsive song picker lanes', () => {
  it.each([[440, 1], [700, 3], [900, 5], [1200, 7], [2000, 7]])(
    'shows %i pixels of wall height in %i rows',
    (height, rows) => {
      const { lanes, tileSize } = buildPickerLayout(tracks, 11, 1100, height)
      const center = lanes[(lanes.length - 1) / 2]
      expect(lanes).toHaveLength(rows)
      expect(center.offset).toBe(0)
      expect(center.tracks[(center.tracks.length - 1) / 2]).toBe(tracks[11])
      expect(lanes.every((lane, index) => !index || lane.direction !== lanes[index - 1].direction)).toBe(true)
      expect(lanes.every(lane => lane.tracks.length * (tileSize + 4) + 4 <= 1100)).toBe(true)
      expect(rows * (tileSize + 4) + 4).toBeLessThanOrEqual(height)
    },
  )

  it('keeps the three-row order and wraps in both directions without duplicating tracks', () => {
    const { lanes } = buildPickerLayout(tracks, 0, 1100, 700)
    expect(lanes.map(lane => lane.tracks)).toEqual([
      ['track-37', 'track-36', 'track-35', 'track-34', 'track-33'],
      ['track-38', 'track-39', 'track-0', 'track-1', 'track-2'],
      ['track-7', 'track-6', 'track-5', 'track-4', 'track-3'],
    ])
    const { lanes: wider } = buildPickerLayout(tracks, tracks.length - 1, 850, 1200)
    expect(new Set(wider.flatMap(lane => lane.tracks)).size).toBe(35)
  })

  it('avoids empty and duplicate rows in a small library or a narrow viewport', () => {
    expect(buildPickerLayout([], 0, 1100, 900).lanes).toEqual([])
    expect(buildPickerLayout(tracks.slice(0, 2), 0, 1100, 400).lanes.map(lane => lane.tracks))
      .toEqual([['track-0', 'track-1']])
    const { lanes } = buildPickerLayout(tracks.slice(0, 4), 1, 100, 1200)
    expect(lanes.map(lane => lane.tracks)).toEqual([['track-0'], ['track-1'], ['track-2']])
  })
})
