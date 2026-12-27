import { afterEach, describe, expect, it, vi } from 'vitest'
import { K_THEME } from '@/constants/storage-keys'

afterEach(() => {
    localStorage.removeItem(K_THEME)
    document.documentElement.removeAttribute('data-theme')
    for (const cls of [...document.documentElement.classList]) {
        if (cls.startsWith('theme-')) document.documentElement.classList.remove(cls)
    }
})

describe('retired theme migration', () => {
    it.each([
        ['plot-light', 'light'],
        ['plot-dark', 'dark'],
    ])('migrates %s to %s', async (previous, current) => {
        vi.resetModules()
        localStorage.setItem(K_THEME, previous)
        const { useGlobalTheme } = await import('../useGlobalTheme')
        expect(useGlobalTheme().themeId.value).toBe(current)
        expect(localStorage.getItem(K_THEME)).toBe(current)
        expect(document.documentElement.dataset.theme).toBe(current)
    })
})
