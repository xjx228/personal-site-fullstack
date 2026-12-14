<script setup>
import { ref, computed, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth'

const router = useRouter()
const { api } = useAuth()

/* 1 输入用户名 → 2 选择通道 → 3 设置新密码 → 4 完成 */
const step = ref(1)
const username = ref('')
const loading = ref(false)
const error = ref('')
const info = ref('')
const options = ref(null)

const channel = ref('recovery') // recovery | email | none
const code = ref('')
const resetToken = ref('')
const password = ref('')
const password2 = ref('')

const countdown = ref(0)
let timer = null
function startCountdown(s = 60) {
  countdown.value = s
  clearInterval(timer)
  timer = setInterval(() => {
    countdown.value -= 1
    if (countdown.value <= 0) clearInterval(timer)
  }, 1000)
}
onUnmounted(() => clearInterval(timer))

const canRecovery = computed(() => !!options.value?.hasRecovery)
const canEmail = computed(() => !!options.value?.hasEmail && !!options.value?.emailEnabled)
const noChannel = computed(() => !canRecovery.value && !canEmail.value)
const emailBoundButDisabled = computed(() => !!options.value?.hasEmail && !options.value?.emailEnabled)
const emailBadge = computed(() => {
  if (canEmail.value) return '可用'
  if (options.value?.hasEmail) return '服务未配置'
  return '未绑定'
})

async function submitUsername() {
  error.value = ''
  info.value = ''
  if (!username.value.trim()) return (error.value = '请输入用户名')
  loading.value = true
  try {
    const data = await api(`/api/auth/recovery-options?username=${encodeURIComponent(username.value.trim())}`)
    if (!data.exists) {
      error.value = '账号不存在'
      return
    }
    options.value = data
    if (data.hasRecovery) channel.value = 'recovery'
    else if (data.hasEmail && data.emailEnabled) channel.value = 'email'
    else channel.value = 'none'
    step.value = 2
  } catch (e) {
    error.value = e.message || '查询失败'
  } finally {
    loading.value = false
  }
}

async function sendEmailCode() {
  error.value = ''
  info.value = ''
  loading.value = true
  try {
    const data = await api('/api/auth/recover/email/send', {
      method: 'POST',
      body: JSON.stringify({ username: username.value.trim() }),
    })
    info.value = data.message || '验证码已发送'
    startCountdown(60)
  } catch (e) {
    error.value = e.message || '发送失败'
  } finally {
    loading.value = false
  }
}

async function verifyCode() {
  error.value = ''
  info.value = ''
  if (!code.value.trim()) return (error.value = '请输入验证码')
  loading.value = true
  try {
    const url = channel.value === 'recovery' ? '/api/auth/recover/recovery-code' : '/api/auth/recover/email/verify'
    const data = await api(url, {
      method: 'POST',
      body: JSON.stringify({ username: username.value.trim(), code: code.value.trim() }),
    })
    resetToken.value = data.resetToken
    code.value = ''
    step.value = 3
  } catch (e) {
    error.value = e.message || '验证失败'
  } finally {
    loading.value = false
  }
}

async function submitNewPassword() {
  error.value = ''
  if (!password.value || password.value.length < 6) return (error.value = '新密码至少 6 位')
  if (password.value !== password2.value) return (error.value = '两次输入的密码不一致')
  loading.value = true
  try {
    await api('/api/auth/recover/reset', {
      method: 'POST',
      body: JSON.stringify({ resetToken: resetToken.value, password: password.value }),
    })
    step.value = 4
  } catch (e) {
    error.value = e.message || '重置失败'
  } finally {
    loading.value = false
  }
}

function switchChannel(c) {
  if (c === 'recovery' && !canRecovery.value) return
  if (c === 'email' && !canEmail.value) return
  channel.value = c
  code.value = ''
  error.value = ''
  info.value = ''
}
</script>

<template>
  <main class="container section">
    <div class="auth-card">
      <div class="page-title" style="text-align:center;margin-bottom:.4rem">找回密码</div>
      <p class="auth-hint" style="margin-bottom:1.2rem">第 {{ step }} / 4 步</p>

      <!-- 第一步：用户名 -->
      <form v-if="step === 1" class="auth-form" @submit.prevent="submitUsername">
        <div class="form-field">
          <label>用户名</label>
          <input v-model="username" required placeholder="你的用户名" autocomplete="username">
        </div>
        <p v-if="error" class="auth-error">{{ error }}</p>
        <button type="submit" class="btn btn-primary auth-submit" :disabled="loading">
          {{ loading ? '查询中…' : '下一步' }}
        </button>
        <p class="auth-hint"><router-link to="/login">← 返回登录</router-link></p>
      </form>

      <!-- 第二步：选择找回通道（任选一种） -->
      <div v-else-if="step === 2">
        <p class="step-tip">
          账号 <b>{{ username }}</b>
          <span v-if="options?.hasEmail"> · 邮箱 {{ options.emailMasked }}</span>
        </p>
        <p class="step-tip" style="margin-top:-.7rem">
          下面几种方式 <b>任选一种</b> 就能找回密码，不用全部满足
        </p>

        <div class="channel-list">
          <button type="button" class="channel-item"
                  :class="{ active: channel === 'recovery', off: !canRecovery }"
                  :disabled="!canRecovery"
                  @click="switchChannel('recovery')">
            <span class="channel-head">
              <span class="channel-name">恢复码</span>
              <span class="channel-badge" :class="canRecovery ? 'ok' : 'gray'">{{ canRecovery ? '可用' : '未生成' }}</span>
            </span>
            <span class="channel-desc">注册时发给你的一次性恢复码</span>
          </button>

          <button type="button" class="channel-item"
                  :class="{ active: channel === 'email', off: !canEmail }"
                  :disabled="!canEmail"
                  @click="switchChannel('email')">
            <span class="channel-head">
              <span class="channel-name">邮箱验证码</span>
              <span class="channel-badge" :class="canEmail ? 'ok' : 'gray'">{{ emailBadge }}</span>
            </span>
            <span class="channel-desc">发送 6 位验证码到绑定的邮箱</span>
          </button>
        </div>

        <form v-if="channel === 'recovery' && canRecovery" class="auth-form" @submit.prevent="verifyCode">
          <div class="form-field">
            <label>恢复码</label>
            <input v-model="code" placeholder="XXXX-XXXX-XXXX" autocomplete="off" style="text-transform:uppercase;letter-spacing:2px">
          </div>
          <p class="auth-hint" style="text-align:left;margin:-.3rem 0 .8rem">横杠可省略，不区分大小写</p>
          <p v-if="error" class="auth-error">{{ error }}</p>
          <button type="submit" class="btn btn-primary auth-submit" :disabled="loading">
            {{ loading ? '验证中…' : '验证并继续' }}
          </button>
        </form>

        <form v-else-if="channel === 'email' && canEmail" class="auth-form" @submit.prevent="verifyCode">
          <div class="form-field">
            <label>邮箱验证码</label>
            <div style="display:flex;gap:.5rem">
              <input v-model="code" placeholder="6 位数字" inputmode="numeric" maxlength="6" autocomplete="off" style="flex:1">
              <button type="button" class="btn" :disabled="loading || countdown > 0" @click="sendEmailCode" style="white-space:nowrap">
                {{ countdown > 0 ? countdown + 's' : '发送验证码' }}
              </button>
            </div>
          </div>
          <p v-if="info" class="auth-hint" style="text-align:left;margin:-.3rem 0 .8rem">{{ info }}</p>
          <p v-if="error" class="auth-error">{{ error }}</p>
          <button type="submit" class="btn btn-primary auth-submit" :disabled="loading">
            {{ loading ? '验证中…' : '验证并继续' }}
          </button>
        </form>

        <div class="channel-item static">
          <span class="channel-head">
            <span class="channel-name">找版主重置</span>
            <span class="channel-badge gray">始终可用</span>
          </span>
          <span class="channel-desc">
            <template v-if="noChannel">
              该账号还没有恢复码也没有绑定邮箱。登录后在「账号设置」生成恢复码，或让版主在后台把密码重置成临时密码给你。
            </template>
            <template v-else>
              上面两种都用不了时，让版主在「账号设置 → 版主工具」把密码重置成临时密码给你。
            </template>
          </span>
        </div>

        <p v-if="emailBoundButDisabled" class="auth-hint">
          邮箱已绑定，但服务器还没配置发信，暂时用恢复码或找版主
        </p>

        <p class="auth-hint"><a href="#" @click.prevent="step = 1; error = ''">← 换个用户名</a></p>
      </div>

      <!-- 第三步：设置新密码 -->
      <form v-else-if="step === 3" class="auth-form" @submit.prevent="submitNewPassword">
        <div class="form-field">
          <label>新密码</label>
          <input v-model="password" type="password" required minlength="6" placeholder="至少 6 位" autocomplete="new-password">
        </div>
        <div class="form-field">
          <label>确认新密码</label>
          <input v-model="password2" type="password" required minlength="6" placeholder="再输一次" autocomplete="new-password">
        </div>
        <p v-if="error" class="auth-error">{{ error }}</p>
        <button type="submit" class="btn btn-primary auth-submit" :disabled="loading">
          {{ loading ? '提交中…' : '重置密码' }}
        </button>
        <p class="auth-hint">重置后，其它设备上的登录会立即失效</p>
      </form>

      <!-- 第四步：完成 -->
      <div v-else>
        <p class="step-tip" style="text-align:center;color:var(--cyan);font-weight:600">密码已重置</p>
        <p class="auth-hint" style="margin-bottom:1.2rem">请用新密码重新登录</p>
        <button class="btn btn-primary auth-submit" @click="router.push('/login')">去登录</button>
      </div>
    </div>
  </main>
</template>
