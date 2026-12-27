<template>
  <div class="theme-option-card" :class="{ 'theme-option-card--saveable': fileAction }">
    <button type="button" class="theme-option" :aria-pressed="selected" :title="label"
            @mouseenter="replay" @focus="replay" @click="select">
      <span ref="preview" class="theme-preview" :class="variant.class" :data-preview-theme="variant.appearanceId || variant.id"
            :style="{ ...themePaletteStyle(variant), '--entrance-time': duration + 'ms' }" aria-hidden="true">
        <PageEntranceArtwork :key="previewRun" :theme="artworkStyle" :regions="previewRegions" />
      </span>
      <span class="theme-option__name">{{ label }}</span>
    </button>
    <div class="theme-option__actions">
      <button v-if="fileAction" class="rc-action-btn rc-action-icon rc-global-btn theme-option__file" type="button"
              :title="fileAction" :aria-label="fileAction" :disabled="fileBusy" @click="emit('save')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15v4h14v-4M12 4v11m-4-4 4 4 4-4"/></svg>
      </button>
      <button class="rc-action-btn rc-action-icon rc-global-btn theme-option__remove" type="button"
              :class="{ 'theme-option__remove--pending': removeRemaining }"
              :title="canRemove ? removeLabel : '至少保留一个内置主题'" :aria-label="removeLabel"
              :disabled="fileBusy || !canRemove" @click="emit('remove')"
              @keydown.enter="$event.repeat && $event.preventDefault()">
        <span v-if="removeRemaining" aria-hidden="true">{{ removeRemaining }}</span>
        <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/></svg>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { themeArtworkStyle, themePageDuration } from '@/constants/themes'
import { themePaletteStyle } from '@/theme-packs/external-css'
import PageEntranceArtwork from './PageEntranceArtwork.vue'

const props = defineProps({
  label: { type: String, required: true },
  variant: { type: Object, required: true },
  selected: { type: Boolean, default: false },
  fileAction: { type: String, default: '' },
  removeAction: { type: String, required: true },
  removeRemaining: { type: Number, default: 0 },
  canRemove: Boolean,
  fileBusy: Boolean,
})
const emit = defineEmits(['select', 'save', 'remove'])
const removeLabel = computed(() => props.removeRemaining
  ? `${props.removeAction} · 再点 ${props.removeRemaining} 次`
  : props.removeAction)
const preview = ref(null)
const previewRun = ref(0)
const duration = computed(() => themePageDuration(props.variant.id))
const artworkStyle = computed(() => themeArtworkStyle(props.variant.id, 'page'))
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
let settleTimer

// A representative pair of layout regions for the same outlines used during navigation.
const previewRegions = [
  { x: 65, y: 109, frame: 'M65 74V68H935V150H65V144', link: 'M65 109H283L500 300' },
  { x: 65, y: 362, frame: 'M65 200V194H935V530H65V524', link: 'M65 362H283L500 300' },
]

function holdPreview() {
  clearTimeout(settleTimer)
  for (const animation of preview.value?.getAnimations({ subtree: true }) || []) {
    animation.pause()
    animation.currentTime = duration.value * 0.64
  }
}

function replay() {
  if (reducedMotion.matches || !preview.value) return
  clearTimeout(settleTimer)
  previewRun.value++
  settleTimer = setTimeout(holdPreview, duration.value + 24)
}

function select() {
  replay()
  emit('select', props.variant.id)
}

onMounted(() => {
  reducedMotion.addEventListener('change', holdPreview)
  holdPreview()
})
onBeforeUnmount(() => {
  clearTimeout(settleTimer)
  reducedMotion.removeEventListener('change', holdPreview)
})
</script>

<style scoped>
.theme-option-card {
  position: relative;
  min-width: 0;
}
.theme-option {
  position: relative;
  display: grid;
  gap: 7px;
  width: 100%;
  height: 100%;
  min-width: 0;
  padding: 5px 5px 7px;
  background: var(--bg-secondary);
  color: var(--text-primary);
  border: 1px solid var(--skin-edge, var(--border-color));
  border-radius: 0;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--motion-duration-fast), background-color var(--motion-duration-fast);
}
.theme-option:hover { background: var(--skin-tint, var(--bg-primary)); }
.theme-option[aria-pressed="true"] {
  border-color: var(--skin-focus, var(--border-color));
  box-shadow: inset 0 0 0 1px var(--skin-focus, var(--border-color));
}
.theme-option__name {
  min-width: 0;
  padding-inline: 4px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 12px;
  font-weight: 600;
}
.theme-option__name { padding-inline-end: 26px; }
.theme-option-card--saveable .theme-option__name { padding-inline-end: 51px; }
.theme-option__actions {
  position: absolute;
  inset: auto 6px 4px auto;
  display: flex;
  gap: 4px;
}
.theme-option__actions .rc-action-icon {
  width: 21px;
  height: 21px;
  min-block-size: 21px;
}
.theme-option__actions svg { width: 13px; height: 13px; }
.theme-option__remove--pending:not(:disabled) {
  outline: 1px solid var(--skin-focus, var(--border-color));
  outline-offset: -1px;
  font-weight: 700;
}
.theme-preview {
  --entrance-jewel-size: 19%;
  position: relative;
  display: block;
  min-width: 0;
  aspect-ratio: 1.9;
  max-height: 10rem;
  overflow: hidden;
  border: 1px solid var(--border-color);
  background: var(--bg-primary);
  pointer-events: none;
}
</style>
