<template>
  <svg class="theme-flow" :class="'theme-flow--' + flowTheme" viewBox="0 0 1000 600"
       preserveAspectRatio="none" aria-hidden="true">
    <g v-for="(stream, index) in streams" :key="index"
       :style="{ '--flow-lag': stream.lag, '--flow-direction': stream.direction * (reverse ? -1 : 1) }">
      <path :d="stream.path" pathLength="1" class="theme-flow__branch"/>
      <path v-if="stream.lead" :d="stream.path" pathLength="1" class="theme-flow__pulse"
            :class="{ 'theme-flow__pulse--accent': stream.direction > 0 }"/>
    </g>
  </svg>
</template>

<script setup>
import { computed } from 'vue'
import { createThemeFlow, flowPath } from '@/utils/theme-flow'
import { useGlobalTheme } from '@/composables/useGlobalTheme'
import { themeArtworkStyle } from '@/constants/themes'

const props = defineProps({
  theme: { type: String, default: '' },
  reverse: { type: Boolean, default: false },
})
const { themeId } = useGlobalTheme()
const flowTheme = computed(() => props.theme || themeArtworkStyle(themeId.value))
const streams = computed(() => createThemeFlow(flowTheme.value, 1000, 600, 137, 135).map(stream => ({
  ...stream,
  path: flowPath(stream),
})))
</script>

<style scoped>
.theme-flow {
  --branch-ink: var(--text-primary);
  --pulse-ink: var(--branch-ink);
  --flow-head: 0.018;
  --flow-width: 1.75px;
  --flow-opacity: 0.43;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  fill: none;
  pointer-events: none;
}
.theme-flow--ornate {
  --branch-ink: var(--ornate-gilt);
  --pulse-ink: var(--text-primary);
  --flow-head: 0.009;
  --flow-width: 2.4px;
}
.theme-flow--endfield {
  --branch-ink: var(--ef-trace);
  --pulse-ink: var(--text-primary);
  --flow-head: 0.048;
  --flow-width: 1.8px;
  --flow-opacity: 0.52;
}
.theme-flow--cockpit {
  --branch-ink: var(--hud-trace);
  --pulse-ink: var(--hud-hot);
  --flow-head: 0.030;
  --flow-width: 2px;
}
.theme-flow--archive {
  --branch-ink: var(--skin-accent, var(--text-primary));
  --pulse-ink: var(--text-primary);
  --flow-head: 0.024;
  --flow-width: 2.5px;
  --flow-opacity: 0.68;
}
.theme-flow path { vector-effect: non-scaling-stroke; }
.theme-flow__branch {
  stroke: var(--branch-ink);
  stroke-width: 0.85px;
  animation: branch-in var(--flow-time, 420ms) ease-out both;
}
.theme-flow__pulse {
  stroke: var(--branch-ink);
  stroke-linecap: round;
  stroke-width: var(--flow-width);
  stroke-dasharray: var(--flow-head) 1;
  animation: pulse-travel calc(var(--flow-time, 420ms) * 0.50) linear
    calc(var(--flow-time, 420ms) * var(--flow-lag)) both;
}
.theme-flow__pulse--accent { stroke: var(--pulse-ink); }
:is(.theme-flow--cockpit, .theme-flow--archive) .theme-flow__pulse { stroke-linecap: butt; }
@keyframes branch-in {
  0%, 100% { opacity: 0; }
  38% { opacity: calc(var(--flow-opacity) * 0.6); }
  72% { opacity: calc(var(--flow-opacity) * 0.32); }
}
@keyframes pulse-travel {
  0% { opacity: 0; stroke-dashoffset: calc((1 - var(--flow-direction)) / 2); }
  25%, 70% { opacity: var(--flow-opacity); }
  100% { opacity: 0; stroke-dashoffset: calc((-1 - var(--flow-direction)) / 2); }
}
@media (prefers-reduced-motion: reduce) {
  .theme-flow { display: none; }
}
</style>
