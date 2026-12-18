<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth'

const router = useRouter()
const destination = useRoute().query.from === 'map' ? '/' : '/guestbook'
const { login, register } = useAuth()

const mode = ref('login') // login | register
const username = ref('')
const password = ref('')
const nickname = ref('')
const email = ref('')
const loading = ref(false)
const error = ref('')
const newCode = ref('')      // 注册后一次性展示的恢复码
const copied = ref(false)

async function submit() {
  error.value = ''
  loading.value = true
  try {
    if (mode.value === 'login') {
      await login(username.value.trim(), password.value)
      router.replace(destination)
    } else {
      const data = await register(username.value.trim(), password.value, nickname.value.trim(), email.value.trim())
      if (data.recoveryCode) {
        // 注册成功：先让用户保存恢复码，再进入站内
        newCode.value = data.recoveryCode
      } else {
        router.replace(destination)
      }
    }
  } catch (e) {
    error.value = e.message || '操作失败'
  } finally {
    loading.value = false
  }
}

async function copyCode() {
  try {
    await navigator.clipboard.writeText(newCode.value)
    copied.value = true
  } catch (e) {
    copied.value = false
  }
}

function goInside() {
  router.replace(destination)
}
</script>

<template>
  <main class="container section">
    <!-- 注册成功：展示一次性恢复码 -->
    <div v-if="newCode" class="auth-card">
      <div class="page-title" style="text-align:center;margin-bottom:.5rem">注册成功</div>
      <p class="auth-hint" style="margin-bottom:1rem">
        这是你的密码恢复码，<b>只显示这一次</b>，请保存好
      </p>
      <div class="code-box" style="justify-content:center">
        <code style="font-size:1.15rem">{{ newCode }}</code>
      </div>
      <div style="display:flex;gap:.6rem;margin-top:.8rem">
        <button class="btn" style="flex:1;white-space:nowrap" @click="copyCode">{{ copied ? '已复制' : '复制' }}</button>
        <button class="btn btn-primary" style="flex:1;white-space:nowrap" @click="goInside">进入站内</button>
      </div>
      <p class="auth-hint">忘记密码时用它找回；也可以在「账号设置」里重新生成。</p>
    </div>

    <div v-else class="auth-card">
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
        <div class="form-field" v-if="mode === 'register'">
          <label>邮箱（可选，用于找回密码）</label>
          <input v-model="email" type="email" placeholder="name@example.com" autocomplete="email">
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
      <p v-if="mode === 'login'" class="auth-hint">
        <router-link to="/forgot">忘记密码？</router-link>
      </p>
    </div>
  </main>
</template>
