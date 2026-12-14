import { ref, computed } from 'vue'

const TOKEN_KEY = 'bm_auth_token'
const token = ref(localStorage.getItem(TOKEN_KEY) || '')
const user = ref(null)

/** 带 token 的请求封装 */
async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) }
  if (token.value) headers['Authorization'] = `Bearer ${token.value}`
  const res = await fetch(path, { ...options, headers })
  let data = {}
  try { data = await res.json() } catch (e) { /* ignore */ }
  if (!res.ok) throw new Error(data.message || `请求失败 (${res.status})`)
  return data
}

async function fetchMe() {
  if (!token.value) return
  try {
    const data = await api('/api/auth/me')
    user.value = data.user
  } catch (e) {
    logout()
  }
}

function logout() {
  token.value = ''
  user.value = null
  localStorage.removeItem(TOKEN_KEY)
}

async function login(username, password) {
  const data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) })
  token.value = data.token
  user.value = data.user
  localStorage.setItem(TOKEN_KEY, data.token)
  return data.user
}

async function register(username, password, nickname, email) {
  const data = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password, nickname, email }),
  })
  token.value = data.token
  user.value = data.user
  localStorage.setItem(TOKEN_KEY, data.token)
  // 返回完整响应，调用方可拿到一次性的 recoveryCode
  return data
}

const isLoggedIn = computed(() => !!user.value)
const isAdmin = computed(() => user.value?.role === 'admin')

export function useAuth() {
  return { token, user, isLoggedIn, isAdmin, login, register, logout, fetchMe, api }
}
