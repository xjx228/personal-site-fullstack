import { ref, computed } from 'vue'
import { useAuth } from './useAuth'

/* ---------- 收藏夹后端代理读写（token 只在服务端） ---------- */
async function ghGet() {
  const res = await fetch('/api/bookmarks')
  if (res.status === 503) throw new Error('收藏服务未配置')
  if (!res.ok) throw new Error('读取收藏失败')
  const data = await res.json()
  return { list: Array.isArray(data.list) ? data.list : [], sha: data.sha || null }
}

async function ghPut(list, sha) {
  const { token } = useAuth()
  const res = await fetch('/api/bookmarks', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token.value ? { Authorization: `Bearer ${token.value}` } : {}),
    },
    body: JSON.stringify({ list, sha }),
  })
  let data = {}
  try { data = await res.json() } catch (e) { /* ignore */ }
  const fail = (msg) => { const err = new Error(msg); err.status = res.status; return err }
  if (res.status === 401) throw fail('登录已过期，请重新登录')
  if (res.status === 403) throw fail('只有版主可以修改收藏')
  if (!res.ok) throw fail(data.message || '保存失败')
  return data.sha || null
}

/* ---------- 本地缓存（网络兜底，数据永不丢失） ---------- */
const CACHE_KEY = 'bm_github_cache'
const PENDING_KEY = 'bm_github_pending'

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY)) } catch (e) { return null }
}
function writeCache(list) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(list)) } catch (e) { /* ignore */ }
}
function readPending() {
  try { return JSON.parse(localStorage.getItem(PENDING_KEY)) } catch (e) { return null }
}
function writePending(list) {
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(list)) } catch (e) { /* ignore */ }
}
function clearPending() {
  try { localStorage.removeItem(PENDING_KEY) } catch (e) { /* ignore */ }
}

/* ---------- Composable ---------- */
const bookmarks = ref([])
const loading = ref(false)
const error = ref('')
const offline = ref(false)      // true = GitHub 网络不通，显示本地缓存
let sha = null

function matchFilters(bm, { q = '', category = '', tag = '' } = {}) {
  if (category && bm.category !== category) return false
  if (tag && !(bm.tags || []).includes(tag)) return false
  if (q) {
    const s = `${bm.title} ${bm.description} ${bm.url} ${(bm.tags || []).join(' ')}`.toLowerCase()
    if (!s.includes(q.toLowerCase())) return false
  }
  return true
}

export function useBookmarks() {
  async function load() {
    error.value = ''
    // 先把本地缓存铺上去：跨境链路偶尔要等好几秒，不能让首页一直转圈
    // 网络回来后用最新数据覆盖，失败时这份缓存就是兜底
    if (!bookmarks.value.length) {
      const cached = readCache()
      if (Array.isArray(cached) && cached.length) bookmarks.value = cached
    }
    loading.value = bookmarks.value.length === 0
    try {
      const { list, sha: s } = await ghGet()
      sha = s
      // 有未同步成功的本地修改（之前网络不通时存的）→ 以本地为准补推到 GitHub
      const pending = readPending()
      if (pending && Array.isArray(pending) && pending.length) {
        try {
          const newSha = await ghPut(pending, sha)
          sha = newSha
          bookmarks.value = pending
          writeCache(pending)
          clearPending()
          offline.value = false
        } catch (e) {
          bookmarks.value = pending
          offline.value = true
        }
      } else {
        bookmarks.value = list
        writeCache(list)
        offline.value = false
      }
    } catch (e) {
      // GitHub 读取失败 → 用本地缓存兜底，数据不丢
      const cache = readCache()
      if (cache) {
        bookmarks.value = cache
        offline.value = true
      } else {
        error.value = e.message
        offline.value = true
      }
    } finally {
      loading.value = false
    }
  }

  /* 写操作统一入口：先更新本地+缓存，再同步 GitHub；失败自动进待同步队列 */
  async function syncToGithub() {
    const next = [...bookmarks.value]
    writeCache(next)
    try {
      const newSha = await ghPut(next, sha)
      sha = newSha
      clearPending()
      offline.value = false
    } catch (e) {
      // 权限问题（没登录 / 不是版主）不能当成网络波动，否则会误导并留下脏缓存
      if (e.status === 401 || e.status === 403) throw e
      writePending(next)
      offline.value = true
      throw new Error('网络波动，数据已保存到本地，联网后会自动同步')
    }
  }

  async function create(data) {
    const bm = { id: bookmarks.value.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1, ...data, createdAt: nowStr() }
    bookmarks.value = [bm, ...bookmarks.value]
    await syncToGithub()
    return bm
  }

  async function update(id, data) {
    bookmarks.value = bookmarks.value.map((b) => (String(b.id) === String(id) ? { ...b, ...data } : b))
    await syncToGithub()
  }

  async function remove(id) {
    bookmarks.value = bookmarks.value.filter((b) => String(b.id) !== String(id))
    await syncToGithub()
  }

  const categories = computed(() => {
    const map = new Map()
    bookmarks.value.forEach((b) => {
      const c = b.category || '未分类'
      map.set(c, (map.get(c) || 0) + 1)
    })
    return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)
  })

  const tags = computed(() => {
    const map = new Map()
    bookmarks.value.forEach((b) => (b.tags || []).forEach((t) => map.set(t, (map.get(t) || 0) + 1)))
    return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)
  })

  const stats = computed(() => ({
    totalBookmarks: bookmarks.value.length,
    totalCategories: new Set(bookmarks.value.map((b) => b.category || '未分类')).size,
    totalTags: tags.value.length,
  }))

  function filtered({ q = '', category = '', tag = '' } = {}) {
    return bookmarks.value.filter((b) => matchFilters(b, { q, category, tag }))
  }

  return { bookmarks, loading, error, offline, categories, tags, stats, filtered, load, create, update, remove }
}

function nowStr() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}
