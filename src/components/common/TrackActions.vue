<template>
  <section class="rc-action-panel track-actions" role="group" aria-label="歌曲操作" @keydown.esc.stop.prevent="$emit('close')">
    <div class="track-actions-header">
      <div class="track-actions-info">
        <strong :title="song.name">{{ song.name || '未知歌曲' }}</strong>
        <span v-if="song.singer" :title="song.singer">{{ song.singer }}</span>
      </div>
      <button class="rc-action-btn rc-action-icon rc-global-btn" type="button" aria-label="关闭歌曲操作"
              @click="$emit('close')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
      </button>
    </div>
    <div class="track-actions-list">
      <button v-if="queueable" ref="firstAction" class="rc-action-btn rc-global-btn" type="button" @click="$emit('queue', true)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 11h11M4 16h7m3 3 3-3-3-3m3 3h4"/></svg>
        {{ current ? '下一首重播' : '下一首播放' }}
      </button>
      <button v-if="queueable" class="rc-action-btn rc-global-btn" type="button" @click="$emit('queue', false)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 11h16M4 16h8m3 1h6m-3-3v6"/></svg>
        追加到队尾
      </button>
      <button v-if="playlist" ref="playlistAction" class="rc-action-btn rc-global-btn"
              type="button" @click="$emit('playlist')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
        加入歌单
      </button>
    </div>
  </section>
</template>

<script setup>
import { onMounted, ref } from 'vue'

defineProps({
  song: { type: Object, required: true },
  current: Boolean,
  playlist: Boolean,
  queueable: { type: Boolean, default: true },
})
defineEmits(['queue', 'playlist', 'close'])
const firstAction = ref(null)
const playlistAction = ref(null)
onMounted(() => (firstAction.value || playlistAction.value)?.focus({ preventScroll: true }))
</script>

<style scoped>
.track-actions {
  box-sizing: border-box;
  inline-size: min(260px, calc(100vw - 32px));
  padding: 10px;
}
.track-actions-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  padding: 0 0 8px;
  border-bottom: 1px solid var(--skin-line);
}
.track-actions-info { display: grid; gap: 3px; min-inline-size: 0; }
.track-actions-info :is(strong, span) { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.track-actions-info strong { font-size: 13px; line-height: 1.4; }
.track-actions-info span { font-size: 11px; color: var(--text-secondary, var(--text-primary)); }
.track-actions-list { display: grid; gap: 4px; margin-top: 8px; }
.track-actions-list .rc-action-btn { justify-content: flex-start; text-align: start; inline-size: 100%; }
</style>
