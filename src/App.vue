<script setup>
import { ref, computed, provide, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { SITE_CONFIG } from './config'
import { useAuth } from './composables/useAuth'

const cfg = SITE_CONFIG
const home = computed(() => router.currentRoute.value.name === 'home')
const menuOpen = ref(false)
const light = ref(document.documentElement.classList.contains('light'))
const themeLabel = computed(() => light.value ? '切换到暗色模式' : '切换到明亮模式')
const preference = matchMedia('(prefers-color-scheme: dark)')
provide('light', light)

function syncTheme() {
  light.value = window.syncAppearance()
}
function toggleTheme() {
  light.value = window.syncAppearance(light.value ? 'dark' : 'light')
}
const router = useRouter()
const { user, isLoggedIn, isAdmin, logout } = useAuth()
const toastMsg = ref('')
let toastTimer = null

/* 滚动后给悬浮导航加一层阴影 */
const scrolled = ref(false)
function onScroll() { scrolled.value = window.scrollY > 100 }
onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('storage', syncTheme)
  window.addEventListener('pageshow', syncTheme)
  preference.addEventListener('change', syncTheme)
})
onUnmounted(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('storage', syncTheme)
  window.removeEventListener('pageshow', syncTheme)
  preference.removeEventListener('change', syncTheme)
})

function showToast(msg) {
  toastMsg.value = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toastMsg.value = ''), 2500)
}
provide('toast', showToast)

function goAdd() {
  router.push({ path: '/bookmarks', query: { add: '1' } })
}

function handleLogout() {
  logout()
  showToast('已登出')
  router.push('/')
}
</script>

<template>
  <nav :class="home ? 'home-nav' : ['navbar', { 'nav-scrolled': scrolled }]" @keydown.esc="menuOpen = false">
    <div :class="home ? 'home-bar' : 'nav-pill'">
      <router-link to="/" class="brand">
        <svg v-if="home" width="26" height="32" viewBox="0 0 26 32" aria-hidden="true"><path fill="currentColor" d="M3 2L23 1L23 30L13 23L3 31Z"/><path d="M12.8 5.8L14.3 10.1L19 11L14.8 13L13.2 18L11.4 13.4L7 12L11.3 10Z" fill="#202942"/></svg>
        <span v-else class="brand-mark">JX</span>
        <span class="brand-text">
          <span class="brand-cn">{{ cfg.siteName }}</span>
          <span v-if="!home" class="brand-en">BOOKMARKS</span>
        </span>
      </router-link>
      <span v-if="!home" class="nav-divider"></span>
      <button class="theme-toggle" :aria-label="themeLabel" :title="themeLabel" @click="toggleTheme">
        <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" aria-hidden="true">
          <path v-if="light" d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>
          <g v-else>
            <circle cx="12" cy="12" r="4"/>
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/>
          </g>
        </svg>
      </button>
      <router-link v-if="home && !isLoggedIn" class="mobile-login" to="/login" @click="menuOpen = false">登录</router-link>
      <button v-if="home" class="menu-toggle" aria-label="导航菜单" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">{{ menuOpen ? '×' : '☰' }}</button>
      <div class="nav-links" :class="{ open: menuOpen }" @click="menuOpen = false">
        <router-link to="/" class="nav-link">首页</router-link>
        <router-link to="/bookmarks" class="nav-link">收藏夹</router-link>
        <router-link to="/guestbook" class="nav-link">留言板</router-link>
        <!-- 文档站是独立的静态站，走整页跳转，不能交给 vue-router -->
        <a href="/docs/" class="nav-link">文档</a>
        <router-link to="/repo" class="nav-link nav-src">源码</router-link>
        <button v-if="isAdmin" class="nav-link nav-add" @click="goAdd">＋ 添加收藏</button>
        <span v-if="isLoggedIn" class="nav-user">
          <router-link to="/account" class="nav-link">
            <span class="nav-username">{{ user.nickname || user.username }}<span v-if="isAdmin" class="admin-mark">版主</span></span>
          </router-link>
          <button class="nav-link" @click="handleLogout">登出</button>
        </span>
        <router-link v-else to="/login" class="nav-link nav-login">登录</router-link>
      </div>
    </div>
  </nav>

  <router-view />

  <footer :class="{ 'home-footer': home }">
    <div class="container">
      © 2026 {{ cfg.name }} · 用 AI 搭建的个人网站 ·
      <router-link to="/repo" class="footer-link">源码与技术栈</router-link>
    </div>
  </footer>

  <transition name="toast">
    <div v-if="toastMsg" class="toast">{{ toastMsg }}</div>
  </transition>
</template>
