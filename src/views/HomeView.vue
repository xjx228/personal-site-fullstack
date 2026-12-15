<script setup>
import { ref, onMounted, inject } from 'vue'
import { SITE_CONFIG } from '../config'
import { useBookmarks } from '../composables/useBookmarks'
import BookmarkCard from '../components/BookmarkCard.vue'
import avatarUrl from '../assets/avatar.jpg'

const cfg = SITE_CONFIG
const toast = inject('toast')
const { stats, filtered, load, offline, bookmarks } = useBookmarks()
// 有缓存就直接渲染，不再等跨境的这次请求
const loaded = ref(bookmarks.value.length > 0)

onMounted(async () => {
  try {
    await load()
  } catch (e) {
    toast(e.message || '加载失败')
  } finally {
    loaded.value = true
  }
})

function hostOf(url) {
  try { return new URL(url).hostname } catch (e) { return url }
}
</script>

<template>
  <header class="hero">
    <div class="container">
      <div class="hero-en">RHODES ISLAND · PERSONAL SPACE</div>
      <img class="avatar" :src="avatarUrl" alt="avatar" width="96" height="96">
      <h1 v-html="cfg.headline"></h1>
      <p class="hero-bio">{{ cfg.bio }}</p>
      <div class="hero-meta">
        <span v-for="(m, i) in cfg.meta" :key="i">{{ m }}<span v-if="i < cfg.meta.length - 1"> · </span></span>
      </div>
      <div class="hero-actions">
        <router-link to="/bookmarks" class="btn btn-primary">浏览收藏夹</router-link>
        <a href="/docs/" class="btn btn-ghost">阅读笔记 ↗</a>
      </div>
      <div class="socials">
        <a v-for="s in cfg.socials" :key="s.name" :href="s.url" class="social-link" target="_blank" rel="noopener">{{ s.name }}</a>
      </div>
    </div>
  </header>

  <div v-if="offline" class="container"><div class="offline-banner">⚠️ GitHub 连接不稳定，当前显示本地缓存数据；联网后会自动同步</div></div>
  <section class="container">
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-num">{{ stats.totalBookmarks }}</div><div class="stat-label">收藏总数</div></div>
      <div class="stat-card"><div class="stat-num">{{ stats.totalCategories }}</div><div class="stat-label">分类数</div></div>
      <div class="stat-card"><div class="stat-num">{{ stats.totalTags }}</div><div class="stat-label">标签数</div></div>
    </div>
  </section>

  <section class="container section">
    <div class="section-head">
      <h2>最近收藏</h2>
      <router-link to="/bookmarks" class="link-more">查看全部 →</router-link>
    </div>
    <div v-if="!loaded" class="loading"><div class="spinner"></div></div>
    <div v-else-if="filtered().length" class="cards-grid">
      <transition-group name="card-in" appear>
        <BookmarkCard v-for="bm in filtered().slice(0, 6)" :key="bm.id" :bm="bm" :readonly="true" />
      </transition-group>
    </div>
    <div v-else class="empty">
      <div class="empty-icon">🔖</div>
      <p>还没有收藏任何网页，去 <router-link to="/bookmarks">收藏夹</router-link> 添加第一条吧！</p>
    </div>
  </section>
</template>
