<template>
  <button
    class="fav-btn"
    :class="playerControl ? 'control-btn' : 'song-btn'"
    type="button"
    :aria-pressed="liked"
    @click.stop="toggle"
    title="我喜欢"
  >
    <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path :fill="liked ? 'currentColor' : 'none'" d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
    </svg>
  </button>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useFavorites } from '@/composables/useFavorites'

const props = defineProps({
  song: { type: Object, default: null },
  playerControl: Boolean,
})

const { isFavorited, toggleFavorite } = useFavorites()
const liked = ref(false)

watch(() => props.song, (s) => {
  liked.value = s?.path ? isFavorited(s.path) : false
}, { immediate: true })

const toggle = () => {
  if (!props.song?.path) return
  liked.value = toggleFavorite(props.song.path)
}
</script>

<style scoped>
.fav-btn svg {
  width: 14px;
  height: 14px;
}
.fav-btn.control-btn svg {
  width: 18px;
  height: 18px;
}
.fav-btn[aria-pressed="true"]:not(:hover) svg {
  color: #e74c3c;
}
</style>
