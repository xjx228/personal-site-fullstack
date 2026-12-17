<script setup>
import { onMounted, inject } from 'vue'
import { SITE_CONFIG } from '../config'
import { useBookmarks } from '../composables/useBookmarks'
import RooftopSky from '../components/RooftopSky.vue'

const cfg = SITE_CONFIG
const toast = inject('toast')
const { stats, loading, load, offline, bookmarks } = useBookmarks()
onMounted(async () => {
  try {
    await load()
  } catch (e) {
    toast(e.message || '加载失败')
  }
})

function hostOf(url) {
  try { return new URL(url).hostname } catch (e) { return url }
}
</script>

<template>
  <main class="evening">
    <header class="rooftop">
      <RooftopSky />
      <div class="hello">
        <p>你好，我是</p>
        <h1>{{ cfg.name }}<svg viewBox="0 0 48 48" fill="none" stroke="var(--apricot)" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 24Q8 14 14 5M17 30L34 17M23 40L41 37"/></svg></h1>
        <p class="bio">{{ cfg.bio }}</p>
        <div class="actions">
          <router-link to="/bookmarks" class="collect"><svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" fill="none" stroke-width="1.8"><path d="M5 3h14v18l-7-5-7 5Z"/></svg>浏览收藏夹</router-link>
          <a class="notes" href="/docs/">阅读笔记 <span>↗</span><svg viewBox="0 0 102 9" preserveAspectRatio="none"><path d="M1 7Q51 0 101 4" fill="none" stroke="currentColor" stroke-width="2"/></svg></a>
        </div>
      </div>
    </header>
    <section class="shelf">
      <div class="shelf-top">
        <h2>最近收藏</h2>
        <router-link to="/bookmarks" class="more">查看全部 <span>→</span></router-link>
      </div>
      <div v-if="offline" class="offline-banner">收藏同步失败，请检查网络。已有缓存时会显示本地数据。</div>
      <div v-if="loading" class="loading"><div class="spinner"></div></div>
      <div v-else-if="bookmarks.length" class="links">
        <a v-for="bm in bookmarks.slice(0, 6)" :key="bm.id" :href="bm.url" target="_blank" rel="noopener noreferrer">
          <svg v-if="hostOf(bm.url).endsWith('bilibili.com')" class="mark" viewBox="0 0 32 32" fill="none" stroke="#f2a6b8" stroke-linecap="round" stroke-width="2.7"><rect x="2.5" y="8" width="27" height="20" rx="5"/><path d="M8 2l5 6m11-6-5 6M10 16v4m12-4v4"/></svg>
          <svg v-else-if="bm.url.includes('/docs/')" class="mark" viewBox="0 0 32 32" stroke="#9cd1bc" stroke-width="2.1" fill="none" stroke-linejoin="round"><path d="M2.5 5.5q7-2 13.5 2 7-4 13.5-2v21q-7-2-13.5 1.5-7-3.5-13.5-1.5zM16 7.5V28M6 11l6 1.2M6 16l6 1.2"/></svg>
          <strong v-else class="mark">{{ hostOf(bm.url).replace(/^www\./, '').charAt(0).toUpperCase() }}</strong>
          <span>{{ bm.title }}<small>{{ hostOf(bm.url) }}</small></span><i>↗</i>
        </a>
      </div>
      <div v-else-if="!offline" class="empty">还没有收藏任何网页</div>
      <div class="summary">
        <span>{{ stats.totalBookmarks }} 个收藏 · {{ stats.totalCategories }} 个分类 · {{ stats.totalTags }} 个标签</span>
        <a v-for="s in cfg.socials" :key="s.name" :href="s.url" target="_blank" rel="noopener">{{ s.name }}</a>
      </div>
    </section>
  </main>
</template>
