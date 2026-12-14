<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth'

const router = useRouter()
const { user, isLoggedIn, isAdmin, api, logout, fetchMe } = useAuth()

/* 邮箱 */
const email = ref(user.value?.email || '')
const emailMsg = ref('')
const emailErr = ref('')
const emailLoading = ref(false)

/* 恢复码 */
const recoveryCode = ref('')
const recoveryLoading = ref(false)
const recoveryMsg = ref('')

/* 改密码 */
const oldPassword = ref('')
const newPassword = ref('')
const newPassword2 = ref('')
const pwdMsg = ref('')
const pwdErr = ref('')
const pwdLoading = ref(false)

/* 版主工具 */
const targetUser = ref('')
const resetResult = ref(null)
const adminErr = ref('')
const adminLoading = ref(false)

const hasRecovery = computed(() => !!user.value?.hasRecovery)

async function saveEmail() {
  emailErr.value = ''
  emailMsg.value = ''
  emailLoading.value = true
  try {
    const data = await api('/api/auth/email', { method: 'POST', body: JSON.stringify({ email: email.value.trim() }) })
    await fetchMe()
    emailMsg.value = data.user?.email ? '邮箱已保存' : '已解绑邮箱'
  } catch (e) {
    emailErr.value = e.message || '保存失败'
  } finally {
    emailLoading.value = false
  }
}

async function regenerate() {
  if (!confirm('生成新恢复码后，旧恢复码立即失效。确定继续吗？')) return
  recoveryMsg.value = ''
  recoveryLoading.value = true
  try {
    const data = await api('/api/auth/recovery-code/regenerate', { method: 'POST' })
    recoveryCode.value = data.recoveryCode
    await fetchMe()
    recoveryMsg.value = '请立刻保存，此码只显示这一次'
  } catch (e) {
    recoveryMsg.value = e.message || '生成失败'
  } finally {
    recoveryLoading.value = false
  }
}

async function copyRecovery() {
  try {
    await navigator.clipboard.writeText(recoveryCode.value)
    recoveryMsg.value = '已复制到剪贴板'
  } catch (e) {
    recoveryMsg.value = '复制失败，请手动选中'
  }
}

async function changePassword() {
  pwdErr.value = ''
  pwdMsg.value = ''
  if (!newPassword.value || newPassword.value.length < 6) return (pwdErr.value = '新密码至少 6 位')
  if (newPassword.value !== newPassword2.value) return (pwdErr.value = '两次输入的新密码不一致')
  pwdLoading.value = true
  try {
    await api('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ oldPassword: oldPassword.value, newPassword: newPassword.value }),
    })
    logout()
    pwdMsg.value = '密码已修改，即将跳转登录'
    setTimeout(() => router.push('/login'), 1200)
  } catch (e) {
    pwdErr.value = e.message || '修改失败'
  } finally {
    pwdLoading.value = false
  }
}

async function adminReset() {
  adminErr.value = ''
  resetResult.value = null
  if (!targetUser.value.trim()) return (adminErr.value = '请输入用户名')
  adminLoading.value = true
  try {
    resetResult.value = await api('/api/admin/users/reset-password', {
      method: 'POST',
      body: JSON.stringify({ username: targetUser.value.trim() }),
    })
  } catch (e) {
    adminErr.value = e.message || '重置失败'
  } finally {
    adminLoading.value = false
  }
}

function copyTemp() {
  if (!resetResult.value) return
  navigator.clipboard?.writeText(resetResult.value.password)
}
</script>

<template>
  <main class="container section">
    <div v-if="!isLoggedIn" class="auth-card">
      <p class="step-tip" style="text-align:center">请先登录</p>
      <button class="btn btn-primary auth-submit" @click="router.push('/login')">去登录</button>
    </div>

    <div v-else class="account-grid">
      <!-- 账号信息 -->
      <div class="auth-card" style="max-width:none">
        <div class="page-title" style="margin-bottom:1rem">账号设置</div>
        <div class="kv"><span>用户名</span><b>{{ user.username }}</b></div>
        <div class="kv"><span>昵称</span><b>{{ user.nickname || '—' }}</b></div>
        <div class="kv"><span>身份</span><b>{{ isAdmin ? '版主' : '普通用户' }}</b></div>
        <div class="kv"><span>恢复码</span><b :style="{ color: hasRecovery ? 'var(--teal)' : 'var(--danger)' }">{{ hasRecovery ? '已生成' : '未生成' }}</b></div>

        <hr class="hr">

        <!-- 邮箱 -->
        <div class="form-field">
          <label>绑定邮箱（用于接收找回验证码）</label>
          <div style="display:flex;gap:.5rem">
            <input v-model="email" type="email" placeholder="name@example.com" style="flex:1">
            <button class="btn" :disabled="emailLoading" @click="saveEmail">{{ emailLoading ? '保存中…' : '保存' }}</button>
          </div>
        </div>
        <p v-if="emailErr" class="auth-error">{{ emailErr }}</p>
        <p v-if="emailMsg" class="ok-msg">{{ emailMsg }}</p>

        <hr class="hr">

        <!-- 恢复码 -->
        <div class="form-field">
          <label>恢复码</label>
          <button class="btn" :disabled="recoveryLoading" @click="regenerate">
            {{ hasRecovery ? '重新生成恢复码' : '生成恢复码' }}
          </button>
        </div>
        <div v-if="recoveryCode" class="code-box">
          <code>{{ recoveryCode }}</code>
          <button class="btn btn-ghost" @click="copyRecovery">复制</button>
        </div>
        <p v-if="recoveryMsg" class="ok-msg">{{ recoveryMsg }}</p>
        <p class="auth-hint" style="text-align:left">忘记密码时用它重置；重新生成会让旧码失效。</p>
      </div>

      <!-- 修改密码 -->
      <div class="auth-card" style="max-width:none">
        <div class="page-title" style="margin-bottom:1rem">修改密码</div>
        <form class="auth-form" @submit.prevent="changePassword">
          <div class="form-field">
            <label>原密码</label>
            <input v-model="oldPassword" type="password" required autocomplete="current-password">
          </div>
          <div class="form-field">
            <label>新密码</label>
            <input v-model="newPassword" type="password" required minlength="6" placeholder="至少 6 位" autocomplete="new-password">
          </div>
          <div class="form-field">
            <label>确认新密码</label>
            <input v-model="newPassword2" type="password" required minlength="6" autocomplete="new-password">
          </div>
          <p v-if="pwdErr" class="auth-error">{{ pwdErr }}</p>
          <p v-if="pwdMsg" class="ok-msg">{{ pwdMsg }}</p>
          <button type="submit" class="btn btn-primary auth-submit" :disabled="pwdLoading">
            {{ pwdLoading ? '提交中…' : '修改密码' }}
          </button>
        </form>

        <!-- 版主工具 -->
        <template v-if="isAdmin">
          <hr class="hr">
          <div class="page-title" style="font-size:1rem;margin-bottom:.8rem">版主工具 · 重置用户密码</div>
          <div style="display:flex;gap:.5rem">
            <input v-model="targetUser" placeholder="对方用户名" style="flex:1" class="plain-input">
            <button class="btn" :disabled="adminLoading" @click="adminReset">{{ adminLoading ? '处理中…' : '重置' }}</button>
          </div>
          <p v-if="adminErr" class="auth-error" style="margin-top:.6rem">{{ adminErr }}</p>
          <div v-if="resetResult" class="code-box" style="margin-top:.8rem">
            <span style="font-size:.8rem;color:var(--text-2)">{{ resetResult.username }} 的临时密码</span>
            <code>{{ resetResult.password }}</code>
            <button class="btn btn-ghost" @click="copyTemp">复制</button>
          </div>
          <p class="auth-hint" style="text-align:left">重置后对方原密码失效、当前登录也会失效，请把临时密码交给本人。</p>
        </template>
      </div>
    </div>
  </main>
</template>
