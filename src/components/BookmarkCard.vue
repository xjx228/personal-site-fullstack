<script setup>
import { computed } from 'vue'

const props = defineProps({
  bm: { type: Object, required: true },
  readonly: { type: Boolean, default: false },
})
const emit = defineEmits(['edit', 'delete'])

function hostOf(url) {
  try { return new URL(url).hostname } catch (e) { return url }
}
function letterOf(url) {
  const h = hostOf(url).replace(/^www\./, '')
  return (h[0] || '?').toUpperCase()
}
function hash(str) {
  let h = 0
  for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}
const bg = computed(() => `hsl(${hash(hostOf(props.bm.url))}, 36%, 17%)`)
const color = computed(() => `hsl(${hash(hostOf(props.bm.url))}, 52%, 74%)`)
const host = computed(() => hostOf(props.bm.url))
const date = computed(() => (props.bm.createdAt ? String(props.bm.createdAt).slice(0, 10) : ''))
</script>

<template>
  <article class="bm-card">
    <div class="bm-top">
      <div class="bm-fav" :style="{ background: bg, color }">{{ letterOf(bm.url) }}</div>
      <div style="min-width:0">
        <a class="bm-title" :href="bm.url" target="_blank" rel="noopener noreferrer">{{ bm.title }}</a>
        <div class="bm-domain">{{ host }}</div>
      </div>
    </div>
    <p v-if="bm.description" class="bm-desc">{{ bm.description }}</p>
    <div class="bm-tags">
      <span class="chip chip-cat">{{ bm.category || '未分类' }}</span>
      <span v-for="t in (bm.tags || [])" :key="t" class="chip">{{ t }}</span>
    </div>
    <div class="bm-foot">
      <span class="bm-time">{{ date }}</span>
      <div v-if="!readonly" class="bm-actions">
        <button class="btn-icon" title="编辑" @click="emit('edit', bm)">✏️</button>
        <button class="btn-icon danger" title="删除" @click="emit('delete', bm)">🗑️</button>
      </div>
    </div>
  </article>
</template>
