<script setup>
import { ref, provide, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { SITE_CONFIG } from './config'
import { useAuth } from './composables/useAuth'

const cfg = SITE_CONFIG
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
})
onUnmounted(() => window.removeEventListener('scroll', onScroll))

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
  <nav class="navbar" :class="{ 'nav-scrolled': scrolled }">
    <div class="nav-pill">
      <router-link to="/" class="brand">
        <span class="brand-mark">JX</span>
        <span class="brand-text">
          <span class="brand-cn">{{ cfg.siteName }}</span>
          <span class="brand-en">BOOKMARKS</span>
        </span>
      </router-link>
      <span class="nav-divider"></span>
      <div class="nav-links">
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

  <footer>
    <div class="container">
      © 2026 {{ cfg.name }} · 用 AI 搭建的个人网站 ·
      <router-link to="/repo" class="footer-link">源码与技术栈</router-link>
    </div>
  </footer>

  <transition name="toast">
    <div v-if="toastMsg" class="toast">{{ toastMsg }}</div>
  </transition>
</template>
