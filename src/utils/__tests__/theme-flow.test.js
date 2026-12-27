import { describe, expect, it } from 'vitest'
import { createThemeFlow, flowPath, flowPoint } from '../theme-flow'

describe('theme flow geometry', () => {
  it.each([
    ['classic', 16, 'dot'],
    ['ornate', 32, 'pearl'],
    ['endfield', 30, 'packet'],
    ['cockpit', 16, 'tick'],
    ['archive', 20, 'tick'],
  ])('%s bundles separate branches at its inner ports', (theme, count, marker) => {
    const streams = createThemeFlow(theme, 1000, 600, 137, 116)
    expect(streams).toHaveLength(count)
    expect(new Set(streams.map(stream => stream.direction))).toEqual(new Set([-1, 1]))
    expect(new Set(streams.map(stream => flowPath(stream))).size).toBe(count)
    for (const stream of streams) {
      expect(stream.marker).toBe(marker)
      const [inner, , , outer] = stream.points
      expect(Math.max(Math.abs(inner[0] - 500) / 137, Math.abs(inner[1] - 300) / 116)).toBeCloseTo(1)
      expect(Math.max(Math.abs(outer[0] - 500) / 497, Math.abs(outer[1] - 300) / 297)).toBeCloseTo(1)
      expect(flowPoint(stream, 0)).toEqual(inner)
      expect(flowPoint(stream, 1)[0]).toBeCloseTo(outer[0])
      expect(flowPoint(stream, 1)[1]).toBeCloseTo(outer[1])
      expect(flowPath(stream)).toContain(marker === 'tick' ? 'L' : 'C')
    }
  })

  it('omits streams when the artwork leaves no drawing space', () => {
    expect(createThemeFlow('endfield', 40, 40, 18, 18)).toEqual([])
  })

  it('uses the classic profile for an unknown theme', () => {
    expect(createThemeFlow('unknown', 500, 400, 100, 80)).toEqual(createThemeFlow('classic', 500, 400, 100, 80))
  })
})
