import { describe, it, expect } from 'vitest'
import { BUILTIN_THEME_PACKS } from '@/theme-packs'
import {
    THEMES, DEFAULT_THEME_ID, getTheme, themeIsDark, toggleThemeId,
    THEME_STYLES, DEFAULT_THEME_STYLE_ID, themeStyleId, themeIdForStyle,
} from '@/constants/themes'

describe('themes — 主题注册表', () => {
    it('默认主题为 light，且内置主题均在列', () => {
        expect(DEFAULT_THEME_ID).toBe('light')
        expect(THEMES.map(t => t.id)).toEqual(expect.arrayContaining(['light', 'dark', 'endfield-light', 'endfield-dark', 'ornate-light', 'ornate-dark']))
    })

    it('class 字段与既有 CSS 选择器一致（theme-white / theme-dark）', () => {
        expect(getTheme('light').class).toBe('theme-white')
        expect(getTheme('dark').class).toBe('theme-dark')
        expect(getTheme('endfield-light').class).toBe('theme-endfield-light')
        expect(getTheme('endfield-dark').class).toBe('theme-endfield-dark')
        expect(getTheme('ornate-light').class).toBe('theme-white')
        expect(getTheme('ornate-dark').class).toBe('theme-dark')
    })

    it('getTheme 按 id 取主题，未知 id 回退默认', () => {
        expect(getTheme('dark').id).toBe('dark')
        expect(getTheme('light').id).toBe('light')
        expect(getTheme('ocean').id).toBe(DEFAULT_THEME_ID)
        expect(getTheme(undefined).id).toBe(DEFAULT_THEME_ID)
    })

    it('themeIsDark 正确判定深色（未知 id 按默认主题）', () => {
        expect(themeIsDark('light')).toBe(false)
        expect(themeIsDark('dark')).toBe(true)
        expect(themeIsDark('endfield-light')).toBe(false)
        expect(themeIsDark('endfield-dark')).toBe(true)
        expect(themeIsDark('ornate-light')).toBe(false)
        expect(themeIsDark('ornate-dark')).toBe(true)
        expect(themeIsDark('ocean')).toBe(false)
    })

    it('主题按钮只在当前风格内切换浅色与深色', () => {
        expect(toggleThemeId('light')).toBe('dark')
        expect(toggleThemeId('dark')).toBe('light')
        expect(toggleThemeId('endfield-light')).toBe('endfield-dark')
        expect(toggleThemeId('endfield-dark')).toBe('endfield-light')
        expect(toggleThemeId('ornate-light')).toBe('ornate-dark')
        expect(toggleThemeId('ornate-dark')).toBe('ornate-light')
    })
})

describe('themes — 风格注册表（设置页外观只列风格）', () => {
    it('只提供经典与三个内置包，默认经典', () => {
        expect(THEME_STYLES.map(s => s.id)).toEqual(['classic', 'ornate', 'endfield', 'cockpit'])
        expect(THEME_STYLES.map(s => s.label)).toEqual(['经典', '白银', '终末地', '舱仪'])
        expect(DEFAULT_THEME_STYLE_ID).toBe('classic')
    })

    it('themeStyleId 由主题 id 反查风格', () => {
        expect(themeStyleId('light')).toBe('classic')
        expect(themeStyleId('dark')).toBe('classic')
        expect(themeStyleId('ornate-light')).toBe('ornate')
        expect(themeStyleId('ornate-dark')).toBe('ornate')
        expect(themeStyleId('endfield-light')).toBe('endfield')
        expect(themeStyleId('endfield-dark')).toBe('endfield')
    })

    it('themeStyleId 未知 id 按默认主题回退到经典', () => {
        expect(themeStyleId('ocean')).toBe(DEFAULT_THEME_STYLE_ID)
        expect(themeStyleId(undefined)).toBe(DEFAULT_THEME_STYLE_ID)
    })

    it('themeIdForStyle 切换风格时保留当前深浅', () => {
        expect(themeIdForStyle('classic', 'light')).toBe('light')
        expect(themeIdForStyle('classic', 'dark')).toBe('dark')
        expect(themeIdForStyle('ornate', 'light')).toBe('ornate-light')
        expect(themeIdForStyle('ornate', 'dark')).toBe('ornate-dark')
        expect(themeIdForStyle('endfield', 'light')).toBe('endfield-light')
        expect(themeIdForStyle('endfield', 'dark')).toBe('endfield-dark')
    })

    it('舱仪独立注册并只在自己的深浅配色间切换', () => {
        expect(themeIdForStyle('cockpit', 'endfield-dark')).toBe('cockpit-dark')
        expect(themeStyleId('cockpit-light')).toBe('cockpit')
        expect(themeStyleId('cockpit-dark')).toBe('cockpit')
        expect(toggleThemeId('cockpit-dark')).toBe('cockpit-light')
        expect(toggleThemeId('cockpit-light')).toBe('cockpit-dark')
        expect(getTheme('cockpit-dark')).toMatchObject({ class: 'theme-cockpit-dark', dark: true })
        expect(getTheme('cockpit-light')).toMatchObject({ class: 'theme-cockpit-light', dark: false })
    })

    it('内置包清单只含深浅成对的非经典主题，变体 ID 唯一', () => {
        expect(BUILTIN_THEME_PACKS.map(pack => pack.id)).toEqual(['ornate', 'endfield', 'cockpit'])
        for (const pack of BUILTIN_THEME_PACKS) {
            expect(pack.schemaVersion).toBe(1)
            expect(pack.variants.map(theme => theme.dark)).toEqual([false, true])
            expect(themeIdForStyle(pack.id, 'dark')).toBe(pack.variants[1].id)
        }
        expect(new Set(THEMES.map(theme => theme.id)).size).toBe(THEMES.length)
    })

    it('themeIdForStyle 未知风格回退经典，未知当前主题按默认深浅', () => {
        expect(themeIdForStyle('ocean', 'endfield-dark')).toBe('dark')
        expect(themeIdForStyle('endfield', 'ocean')).toBe('endfield-light')
    })
})
