import { computed, ref, watch } from 'vue'
import { K_THEME } from '@/constants/storage-keys'
import { availableThemes, availableThemeStyles, getTheme, isThemeAvailable, removeThemeStyle,
    themeAppearanceId, themeIdForStyle, themeStyleId, toggleThemeId } from '@/constants/themes'
import { customThemePacks } from '@/theme-packs/external'
import { renderCustomThemeStyles } from '@/theme-packs/external-css'

// 从 localStorage 读主题 id；未知 id（含未来新增后回退的旧值）回退到默认
function loadThemeId() {
    let saved = localStorage.getItem(K_THEME)
    if (saved === 'endfield') {
        saved = 'endfield-dark'
        localStorage.setItem(K_THEME, saved)
    }
    if (saved === 'plot-light' || saved === 'plot-dark') {
        saved = saved === 'plot-dark' ? 'dark' : 'light'
        localStorage.setItem(K_THEME, saved)
    }
    return isThemeAvailable(saved) ? saved : fallbackThemeId(saved === 'dark' || !!saved?.endsWith('-dark'))
}

function fallbackThemeId(dark) {
    return themeIdForStyle(availableThemeStyles()[0].id, dark ? 'dark' : 'light')
}

const themeId = ref(loadThemeId())
const theme = computed(() => getTheme(themeId.value))
const appearanceId = computed(() => themeAppearanceId(themeId.value))

watch(customThemePacks, packs => {
    const css = renderCustomThemeStyles(packs)
    let sheet = document.querySelector('#rhizome-custom-theme-styles')
    if (!css) {
        sheet?.remove()
        return
    }
    if (!sheet) {
        sheet = document.createElement('style')
        sheet.id = 'rhizome-custom-theme-styles'
        document.head.append(sheet)
    }
    sheet.textContent = css
}, { immediate: true, flush: 'sync' })

// 同步到 document 根元素：data-theme 属性（供 [data-theme="..."] 选择器）+ theme-* class（兼容现有选择器）
function syncTheme() {
    const t = theme.value
    const root = document.documentElement
    root.dataset.theme = appearanceId.value
    if (t.appearanceId) root.dataset.themePack = t.id
    else delete root.dataset.themePack
    root.classList.forEach(c => { if (c.startsWith('theme-')) root.classList.remove(c) })
    if (t.class) root.classList.add(t.class)
}
watch(theme, syncTheme, { immediate: true, flush: 'sync' })

watch(themeId, (id) => {
    localStorage.setItem(K_THEME, id)
})

const isDark = computed(() => theme.value.dark)
const themeClass = computed(() => theme.value.class)

export function useGlobalTheme() {
    const setTheme = (id) => {
        if (!isThemeAvailable(id) || id === themeId.value) return
        themeId.value = id
    }
    const removeStyle = (id) => {
        const active = themeStyleId(themeId.value) === id
        const dark = theme.value.dark
        if (!removeThemeStyle(id)) return false
        if (active) setTheme(fallbackThemeId(dark))
        return true
    }
    const toggleTheme = () => {
        themeId.value = toggleThemeId(themeId.value)
    }

    return {
        themes: computed(availableThemes),
        themeId,
        theme,
        appearanceId,
        isDark,
        themeClass,
        setTheme,
        removeStyle,
        toggleTheme,
    }
}
