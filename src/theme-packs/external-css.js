// Selectors and CSS properties below are app-owned. Package values are validated before assembly.
export const PALETTE_CSS = Object.freeze({
  page: ['--bg-primary', '--bg', '--ef-paper'],
  panel: ['--bg-secondary', '--skin-control', '--light', '--btn', '--ef-panel', '--ef-chip'],
  sidebar: ['--bg-sidebar'],
  text: ['--text-primary', '--skin-ink', '--text'],
  border: ['--border-color', '--skin-edge', '--skin-detail-rule', '--border', '--ef-rule', '--ef-rule-soft'],
  highlight: ['--btn-hover-bg', '--skin-highlight', '--btn-hover', '--ef-signal', '--ef-light-hover', '--ef-tri-a', '--ef-player-tri-a'],
  highlightText: ['--btn-hover-text', '--skin-highlight-ink', '--btn-text', '--ef-on-signal', '--ef-light-hover-text'],
  tooltip: ['--tooltip-bg', '--ef-tooltip-surface'],
  tooltipText: ['--tooltip-text'],
  track: ['--progress-bg'],
  progress: ['--progress-fill'],
  accent: ['--skin-accent', '--ef-trace', '--ornate-gilt', '--hud-trace', '--ef-tri-b', '--ef-player-tri-b'],
  focus: ['--skin-focus', '--ef-focus', '--ef-tri-c', '--ef-player-tri-c'],
  disabled: ['--disabled-bg'],
  disabledText: ['--disabled-text'],
  disabledBorder: ['--disabled-border'],
  wash: ['--immersive-wash'],
})

const idle = ':not(:hover, :focus-visible, .active, .playing, .selected, [aria-selected="true"])'
const targets = (background, foreground = background, border = background, borderProperty = 'border-color') => ({
  background: [background, 'background-color'],
  foreground: [foreground, 'color'],
  border: [border, borderProperty],
})

export const SURFACE_CSS = Object.freeze({
  titleBar: targets('.rc-title-bar'),
  sidebar: targets('.rc-sub-sidebar'),
  player: targets('.rc-global-player'),
  list: targets(`:is(.song-item, .playlist-item, .rc-select-item)${idle}`),
  cards: targets(':is(.view-card, .stat-card, .diary-card, .sp-panel-card)'),
  detail: targets('.song-detail', '.song-detail :is(.song-title, .song-artist)', '.song-detail .album-cover'),
  lyrics: targets('.song-detail .lyrics-frame', '.song-detail .lyrics-container p:not(.active)', '.song-detail .lyrics-frame', '--border'),
  activeLyric: targets('.lyrics-container p.active::before', '.lyrics-container p.active', '.lyrics-container p.active', '--border'),
  dialog: targets(':is(.rc-select-drawer, .about-modal, .modal-content, .playlist-select-popup, .rc-action-panel)'),
  immersive: targets('.spectrum-overlay', '.spectrum-overlay :is(.song-info, .lyrics)', '.spectrum-overlay', '--skin-accent'),
  songPicker: targets('.song-picker::before', '.song-picker', '.song-picker', '--picker-edge'),
  screensaver: targets('.ss-root', '.ss-root :is(.ss-logo, .ss-sub)', '.ss-root', '--border-color'),
  report: targets('.report-card'),
})

export function themePaletteStyle(variant) {
  const palette = variant?.palette || {}
  const entries = Object.entries(palette).flatMap(([key, color]) =>
    (PALETTE_CSS[key] || []).map(property => [property, color]))
  if (variant?.motion?.interactionMs !== undefined) {
    const timing = `${variant.motion.interactionMs}ms`
    entries.push(['--motion-duration-normal', timing], ['--motion-time-interaction', timing])
  }
  return Object.fromEntries(entries)
}

function declarations(style) {
  return Object.entries(style).map(([name, value]) => `${name}: ${value};`).join(' ')
}

export function renderCustomThemeStyles(packs) {
  return packs.flatMap(pack => ['light', 'dark'].flatMap(mode => {
    const variant = pack.variants[mode]
    const scope = `:root[data-theme-pack="custom-${pack.id}-${mode}"]`
    const inherited = `:is(.theme-white, .theme-dark, .theme-endfield-light, .theme-endfield-dark, .theme-cockpit-light, .theme-cockpit-dark)`
    const rules = [`${scope}, ${scope} ${inherited} { ${declarations(themePaletteStyle(variant))} }`]

    for (const [area, colors] of Object.entries(variant.surfaces || {})) {
      const surface = SURFACE_CSS[area]
      if (!surface) continue
      for (const [key, color] of Object.entries(colors)) {
        const [selector, property] = surface[key]
        // Lazy Vue components can append their baseline styles after a restored pack.
        rules.push(`${scope} ${selector} { ${property}: ${color} !important; }`)
      }
      if (area === 'sidebar' && colors.foreground) {
        rules.push(`${scope} .rc-sub-sidebar { --ef-nav-ink: ${colors.foreground}; }`)
      }
    }
    return rules
  })).join('\n')
}
