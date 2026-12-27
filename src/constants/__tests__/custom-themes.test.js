import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { isThemeColor, normalizeThemePack } from '../../../electron/lib/theme-pack.mjs'
import { K_CUSTOM_THEME_PACKS, K_HIDDEN_THEME_STYLES, K_THEME } from '@/constants/storage-keys'
import { PALETTE_CSS, renderCustomThemeStyles, SURFACE_CSS } from '@/theme-packs/external-css'
import { PALETTE_FIELDS, SURFACE_FIELDS } from '../../../electron/lib/theme-pack.mjs'

const pack = {
  schemaVersion: 1, kind: 'rhizome-theme', id: 'night-harbor', label: '夜港', base: 'cockpit',
  variants: {
    light: { palette: { page: '#F3F4F5', wash: '#10203070' }, motion: { pageMs: 401, interactionMs: 170 } },
    dark: { palette: { page: '#081519' }, surfaces: { titleBar: { background: '#223344' } } },
  },
}

afterEach(() => {
  localStorage.removeItem(K_THEME)
  localStorage.removeItem(K_CUSTOM_THEME_PACKS)
  localStorage.removeItem(K_HIDDEN_THEME_STYLES)
  document.querySelector('#rhizome-custom-theme-styles')?.remove()
  delete document.documentElement.dataset.themePack
})

describe('custom theme format', () => {
  it('gives explicit surface colors priority over component styles loaded later', () => {
    const surfaces = Object.fromEntries(Object.keys(SURFACE_CSS).map(name => [
      name, { background: '#223344', foreground: '#eeddcc', border: '#aabbcc' },
    ]))
    const variant = { palette: { page: '#081519' }, surfaces }
    const css = renderCustomThemeStyles([{
      ...pack, variants: { light: variant, dark: variant },
    }])

    for (const shade of ['light', 'dark']) {
      const scope = `:root[data-theme-pack="custom-night-harbor-${shade}"]`
      for (const surface of Object.values(SURFACE_CSS)) {
        for (const [field, [selector, property]] of Object.entries(surface)) {
          const color = { background: '#223344', foreground: '#eeddcc', border: '#aabbcc' }[field]
          expect(css).toContain(`${scope} ${selector} { ${property}: ${color} !important; }`)
        }
      }
    }
    expect(css).toContain('--bg-primary: #081519;')
  })

  it('normalizes data without accepting CSS, files, links or markup', () => {
    expect(normalizeThemePack(pack).variants.light.palette.page).toBe('#f3f4f5')
    expect(isThemeColor('#aabbcc45', true)).toBe(true)
    expect(isThemeColor('#aabbcc45')).toBe(false)
    expect(isThemeColor('#aabbcc\n')).toBe(false)
    expect(() => normalizeThemePack({ ...pack, id: 'harbor\n' })).toThrow()
    expect(() => normalizeThemePack({ ...pack, css: 'body { display: none }' })).toThrow()
    expect(() => normalizeThemePack({ ...pack, variants: { ...pack.variants,
      light: { palette: { page: 'url(https://example.invalid/file)' } },
    } })).toThrow()
    expect(() => normalizeThemePack({ ...pack, variants: { ...pack.variants,
      light: { surfaces: { titleBar: { display: 'none' } } },
    } })).toThrow()
    expect(() => normalizeThemePack({ ...pack, variants: { ...pack.variants,
      light: { motion: { pageMs: 501 } },
    } })).toThrow()
    expect(() => normalizeThemePack({ ...pack, artwork: { page: 'url(bad.svg)' } })).toThrow()
    expect(() => normalizeThemePack({ ...pack, artwork: { unknown: 'archive' } })).toThrow()
    expect(new Set(Object.keys(PALETTE_CSS))).toEqual(new Set(PALETTE_FIELDS))
    expect(new Set([...Object.keys(SURFACE_CSS), 'desktopLyrics'])).toEqual(new Set(SURFACE_FIELDS))
  })

  it('preserves the artwork selection per surface and inherits unspecified artwork from the base', async () => {
    vi.resetModules()
    const artwork = { page: 'archive', coverEdge: 'ornate' }
    const { installThemePack } = await import('@/theme-packs/external')
    const { exportableThemePack, themeArtworkStyle, themePageDuration } = await import('@/constants/themes')
    installThemePack({ ...pack, artwork })

    for (const shade of ['light', 'dark']) {
      const id = `custom-night-harbor-${shade}`
      expect(themeArtworkStyle(id, 'page')).toBe('archive')
      expect(themeArtworkStyle(id, 'coverEdge')).toBe('ornate')
      expect(themeArtworkStyle(id, 'immersiveTransition')).toBe('cockpit')
    }
    expect(themePageDuration('custom-night-harbor-dark')).toBe(420)
    expect(exportableThemePack('custom-night-harbor').artwork).toEqual(artwork)
  })

  it('hides and restores built-ins, removes custom packs, and preserves the active shade on fallback', async () => {
    vi.resetModules()
    const { installThemePack } = await import('@/theme-packs/external')
    const { useGlobalTheme } = await import('@/composables/useGlobalTheme')
    const { availableThemeStyles, canRemoveThemeStyle, hiddenThemeStyles, restoreThemeStyle } = await import('@/constants/themes')
    const ui = useGlobalTheme()
    ui.setTheme('dark')
    expect(ui.removeStyle('classic')).toBe(true)
    expect(ui.themeId.value).toBe('ornate-dark')
    expect(hiddenThemeStyles().map(({ id }) => id)).toEqual(['classic'])
    expect(availableThemeStyles().some(({ id }) => id === 'classic')).toBe(false)
    expect(JSON.parse(localStorage.getItem(K_HIDDEN_THEME_STYLES))).toEqual(['classic'])

    installThemePack(pack)
    ui.setTheme('custom-night-harbor-dark')
    expect(ui.removeStyle('custom-night-harbor')).toBe(true)
    expect(ui.themeId.value).toBe('ornate-dark')
    expect(JSON.parse(localStorage.getItem(K_CUSTOM_THEME_PACKS))).toEqual([])
    expect(document.querySelector('#rhizome-custom-theme-styles')).toBeNull()
    ui.removeStyle('endfield')
    ui.removeStyle('cockpit')
    expect(canRemoveThemeStyle('ornate')).toBe(false)
    expect(restoreThemeStyle('classic')).toBe(true)
    await nextTick()
    expect(localStorage.getItem(K_THEME)).toBe('ornate-dark')
    vi.resetModules()
    const { hiddenThemeStyles: restoredHidden } = await import('@/constants/themes')
    expect(restoredHidden().map(({ id }) => id)).toEqual(['endfield', 'cockpit'])
  })

  it('installs both variants, persists them, switches palettes and removes the active scope when switching back', async () => {
    vi.resetModules()
    const { installThemePack } = await import('@/theme-packs/external')
    const { useGlobalTheme } = await import('@/composables/useGlobalTheme')
    const { exportableThemePack, themePageDuration, themeIdForStyle } = await import('@/constants/themes')
    const globalTheme = useGlobalTheme()
    expect(installThemePack(pack)).toEqual({ ok: true, styleId: 'custom-night-harbor' })
    expect(installThemePack(pack)).toEqual({ ok: false, reason: 'duplicate' })
    globalTheme.setTheme(themeIdForStyle('custom-night-harbor', 'light'))
    expect(document.documentElement.dataset.theme).toBe('cockpit-light')
    expect(document.documentElement.dataset.themePack).toBe('custom-night-harbor-light')
    expect(themePageDuration(globalTheme.themeId.value)).toBe(401)
    expect(document.querySelector('#rhizome-custom-theme-styles').textContent).toContain('--bg-primary: #f3f4f5')
    globalTheme.toggleTheme()
    expect(globalTheme.theme.value.dark).toBe(true)
    expect(document.documentElement.dataset.theme).toBe('cockpit-dark')
    expect(document.documentElement.dataset.themePack).toBe('custom-night-harbor-dark')
    expect(structuredClone(exportableThemePack('custom-night-harbor'))).toEqual(normalizeThemePack(pack))
    for (const preset of ['ornate', 'endfield', 'cockpit']) {
      expect(normalizeThemePack(exportableThemePack(preset)).base).toBe(preset)
    }
    expect(exportableThemePack('classic')).toBeNull()
    expect(JSON.parse(localStorage.getItem(K_CUSTOM_THEME_PACKS))).toEqual([normalizeThemePack(pack)])
    globalTheme.setTheme('light')
    expect(document.documentElement.dataset.themePack).toBeUndefined()
  })
})
