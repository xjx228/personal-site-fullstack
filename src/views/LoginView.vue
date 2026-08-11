<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth'

const router = useRouter()
const { login, register } = useAuth()

const mode = ref('login') // login | register
const username = ref('')
const password = ref('')
const nickname = ref('')
const loading = ref(false)
const error = ref('')

async function submit() {
  error.value = ''
  loading.value = true
  try {
    if (mode.value === 'login') {
      await login(username.value.trim(), password.value)
    } else {
      await register(username.value.trim(), password.value, nickname.value.trim())
    }
    router.push('/guestbook')
  } catch (e) {
    error.value = e.message || '操作失败'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="container section">
    <div class="auth-card">
      <div class="auth-tabs">
        <button :class="{ active: mode === 'login' }" @click="mode = 'login'; error = ''">登录</button>
        <button :class="{ active: mode === 'register' }" @click="mode = 'register'; error = ''">注册</button>
      </div>
      <form @submit.prevent="submit" class="auth-form">
        <div class="form-field">
          <label>用户名</label>
          <input v-model="username" required pattern="[a-zA-Z0-9_]{3,20}" placeholder="3-20 位字母/数字/下划线" autocomplete="username">
        </div>
        <div class="form-field" v-if="mode === 'register'">
          <label>昵称（可选）</label>
          <input v-model="nickname" maxlength="20" placeholder="留言时显示的名字">
        </div>
        <div class="form-field">
          <label>密码</label>
          <input v-model="password" type="password" required minlength="6" placeholder="至少 6 位" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'">
        </div>
        <p v-if="error" class="auth-error">{{ error }}</p>
        <button type="submit" class="btn btn-primary auth-submit" :disabled="loading">
          {{ loading ? '处理中…' : (mode === 'login' ? '登录' : '注册') }}
        </button>
      </form>
      <p v-if="mode === 'login'" class="auth-hint">版主账号 admin / admin123456（请尽快修改）</p>
    </div>
  </main>
</template>
