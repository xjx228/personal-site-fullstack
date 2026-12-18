/**
 * 个人网站后端 — Cloudflare Workers 版
 *
 * 绑定与变量（见 wrangler.toml）：
 *   DB            D1 数据库
 *   ASSETS        静态资源（dist/）
 *   JWT_SECRET    密钥（wrangler secret）
 *   GITHUB_TOKEN  收藏夹读写令牌（wrangler secret）
 *   RESEND_API_KEY 邮件（可选，wrangler secret）
 *   ADMIN_USERNAME / ADMIN_PASSWORD / SITE_NAME / GITHUB_* （vars 或 secret）
 */
import { Hono } from 'hono'
import * as db from './db.js'
import { signToken, verifyToken } from './auth.js'
import { mailReady, mailProvider, sendMail } from './mail.js'

const app = new Hono()

/* ================= 工具 ================= */
const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/
const validUsername = (u) => typeof u === 'string' && USERNAME_RE.test(u)
const validPassword = (p) => typeof p === 'string' && p.length >= 6 && p.length <= 64
const validStr = (s, max) => typeof s === 'string' && s.length > 0 && s.length <= max

async function body(c) {
  return await c.req.json().catch(() => ({}))
}

/* 简易内存限流（isolate 级别，冷启动重置；对个人站足够） */
const buckets = new Map()
function rateLimit(key, limit, windowMs) {
  const now = Date.now()
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs)
  if (arr.length >= limit) {
    buckets.set(key, arr)
    return false
  }
  arr.push(now)
  buckets.set(key, arr)
  if (buckets.size > 5000) buckets.clear()
  return true
}

/* base64 <-> UTF-8（GitHub Contents API 用） */
function b64EncodeUtf8(str) {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK))
  }
  return btoa(bin)
}

function b64DecodeUtf8(b64) {
  const bin = atob(String(b64 || '').replace(/\s/g, ''))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

function maskEmail(email) {
  const [name, domain] = String(email || '').split('@')
  if (!domain) return ''
  return `${name.slice(0, 1)}${'*'.repeat(Math.max(1, Math.min(name.length - 1, 4)))}@${domain}`
}

/* ================= 鉴权 ================= */
async function issueUserToken(env, user) {
  const ver = (await db.getTokenVersion(env, user.id)) || 0
  return signToken({ id: user.id, username: user.username, nickname: user.nickname, role: user.role, ver }, env.JWT_SECRET)
}

function issueResetToken(env, user) {
  return signToken({ id: user.id, username: user.username, scope: 'reset' }, env.JWT_SECRET, 10 * 60 * 1000)
}

/** 解析并校验登录态（含 token_version），失败返回 null */
async function currentUser(c) {
  const header = c.req.header('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const payload = await verifyToken(token, c.env.JWT_SECRET)
  if (!payload || payload.scope === 'reset') return null
  const ver = await db.getTokenVersion(c.env, payload.id)
  if (ver === null || ver !== (Number(payload.ver) || 0)) return null
  return { id: payload.id, username: payload.username, nickname: payload.nickname, role: payload.role }
}

const UNAUTHORIZED = { error: 'unauthorized', message: '请先登录' }
const FORBIDDEN = { error: 'forbidden', message: '需要版主权限' }

/* ================= 初始化中间件 ================= */
app.use('/api/*', async (c, next) => {
  await db.ensureSchema(c.env)
  await db.ensureAdmin(c.env)
  await next()
})

/* ================= 鉴权 API ================= */
app.post('/api/auth/register', async (c) => {
  const { username, password, nickname, email } = await body(c)
  if (!validUsername(username)) return c.json({ message: '用户名需 3-20 位字母/数字/下划线' }, 400)
  if (!validPassword(password)) return c.json({ message: '密码至少 6 位' }, 400)
  const mail = String(email || '').trim()
  if (mail && !EMAIL_RE.test(mail)) return c.json({ message: '邮箱格式不正确' }, 400)
  if (await db.findUserByUsername(c.env, username)) return c.json({ message: '用户名已被占用' }, 409)
  const user = await db.createUser(c.env, {
    username,
    password,
    nickname: validStr(nickname, 20) ? nickname : username,
    email: mail,
  })
  const recoveryCode = db.generateRecoveryCode()
  await db.setRecoveryCode(c.env, user.id, recoveryCode)
  return c.json({ user: await db.getUserById(c.env, user.id), token: await issueUserToken(c.env, user), recoveryCode }, 201)
})

app.post('/api/auth/login', async (c) => {
  const { username, password } = await body(c)
  if (!validUsername(username) || !validPassword(password)) return c.json({ message: '用户名或密码错误' }, 400)
  const row = await db.findUserByUsername(c.env, username)
  if (!row || !(await db.verifyPassword(c.env, password, row.password_hash))) {
    return c.json({ message: '用户名或密码错误' }, 401)
  }
  const user = await db.getUserById(c.env, row.id)
  return c.json({ user, token: await issueUserToken(c.env, user) })
})

app.get('/api/auth/me', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  return c.json({ user: await db.getUserById(c.env, me.id) })
})

/* ================= 首页金币 ================= */
app.on(['GET', 'POST'], '/api/coins', async (c) => {
  c.header('Cache-Control', 'no-store')
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  let action
  if (c.req.method === 'POST') {
    action = (await body(c))?.action
    if (action !== 'collect' && action !== 'give') return c.json({ message: '无效的金币操作' }, 400)
    if (!rateLimit('coins:' + me.id, 40, 60000)) return c.json({ message: '操作太频繁，请稍后再试' }, 429)
  }
  const wallet = await db.coinWallet(c.env, me.id, action)
  return c.json({ ...wallet, username: me.username })
})

/* ================= 找回密码 ================= */
app.get('/api/auth/recovery-options', async (c) => {
  const username = c.req.query('username') || ''
  if (!validUsername(username)) return c.json({ message: '用户名格式不正确' }, 400)
  const row = await db.findUserByUsername(c.env, username)
  if (!row) return c.json({ exists: false })
  return c.json({
    exists: true,
    hasRecovery: !!row.recovery_code_hash,
    hasEmail: !!row.email,
    emailMasked: row.email ? maskEmail(row.email) : '',
    emailEnabled: mailReady(c.env),
  })
})

app.post('/api/auth/recover/recovery-code', async (c) => {
  const { username, code } = await body(c)
  if (!validUsername(username) || !code) return c.json({ message: '参数不完整' }, 400)
  if (!rateLimit(`rc:${username}`, 10, 15 * 60 * 1000)) return c.json({ message: '尝试次数过多，请 15 分钟后再试' }, 429)
  const row = await db.findUserByUsername(c.env, username)
  if (!row) return c.json({ message: '账号不存在' }, 404)
  if (!row.recovery_code_hash) return c.json({ message: '该账号未生成恢复码' }, 400)
  if (!(await db.verifyRecoveryCode(c.env, row.id, code))) return c.json({ message: '恢复码不正确' }, 401)
  return c.json({ resetToken: await issueResetToken(c.env, row) })
})

app.post('/api/auth/recover/email/send', async (c) => {
  const { username } = await body(c)
  if (!validUsername(username)) return c.json({ message: '用户名格式不正确' }, 400)
  if (!mailReady(c.env)) return c.json({ message: '邮件服务未配置，暂不可用' }, 503)
  const row = await db.findUserByUsername(c.env, username)
  if (!row) return c.json({ message: '账号不存在' }, 404)
  if (!row.email) return c.json({ message: '该账号未绑定邮箱' }, 400)
  // 三层限流：单账号 1 次/分钟、5 次/小时；单 IP 5 次/小时；全站 40 封/天
  // 目的不是防刷页面，而是保护发信用的 QQ 账号不被风控（535/550）
  const ip = c.req.header('CF-Connecting-IP') || 'unknown'
  if (!rateLimit(`mailip:${ip}`, 5, 60 * 60 * 1000)) return c.json({ message: '发送太频繁，请稍后再试' }, 429)
  if (!rateLimit('mailall', 40, 24 * 60 * 60 * 1000)) return c.json({ message: '今日邮件额度已用完，请明天再试或使用恢复码' }, 429)
  if (!rateLimit(`mail:${username}`, 1, 60 * 1000)) return c.json({ message: '发送太频繁，请 1 分钟后再试' }, 429)
  if (!rateLimit(`mailh:${username}`, 5, 60 * 60 * 1000)) return c.json({ message: '今日发送次数过多' }, 429)
  const code = await db.issueEmailCode(c.env, row.id)
  try {
    await sendMail(c.env, {
      to: row.email,
      subject: '【密码找回】验证码',
      text: `你的验证码是 ${code}，10 分钟内有效。如果不是你本人操作，请忽略此邮件并尽快修改密码。`,
      html: `<p>你的验证码是 <b style="font-size:20px;letter-spacing:3px">${code}</b>，10 分钟内有效。</p><p style="color:#888;font-size:12px">如果不是你本人操作，请忽略此邮件并尽快修改密码。</p>`,
    })
  } catch (e) {
    await db.clearEmailCode(c.env, row.id)
    return c.json({ message: '邮件发送失败：' + e.message }, 502)
  }
  return c.json({ ok: true, message: `验证码已发送至 ${maskEmail(row.email)}` })
})

app.post('/api/auth/recover/email/verify', async (c) => {
  const { username, code } = await body(c)
  if (!validUsername(username) || !code) return c.json({ message: '参数不完整' }, 400)
  const row = await db.findUserByUsername(c.env, username)
  if (!row) return c.json({ message: '账号不存在' }, 404)
  const r = await db.verifyEmailCode(c.env, row.id, code)
  if (!r.ok) {
    const msg = {
      empty: '请先获取验证码',
      expired: '验证码已过期，请重新获取',
      too_many: '错误次数过多，请重新获取验证码',
      mismatch: '验证码不正确',
    }[r.reason] || '验证码不正确'
    return c.json({ message: msg }, 401)
  }
  return c.json({ resetToken: await issueResetToken(c.env, row) })
})

app.post('/api/auth/recover/reset', async (c) => {
  const { resetToken, password } = await body(c)
  const payload = await verifyToken(resetToken, c.env.JWT_SECRET)
  if (!payload || payload.scope !== 'reset') return c.json({ message: '重置链接已失效，请重新验证' }, 401)
  if (!validPassword(password)) return c.json({ message: '新密码需 6-64 位' }, 400)
  const row = await db.findUserByUsername(c.env, payload.username)
  if (!row || row.id !== payload.id) return c.json({ message: '账号不存在' }, 404)
  await db.updatePassword(c.env, row.id, password)
  return c.json({ ok: true, message: '密码已重置，请用新密码登录' })
})

/* ================= 账号设置 ================= */
app.post('/api/auth/recovery-code/regenerate', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  const code = db.generateRecoveryCode()
  await db.setRecoveryCode(c.env, me.id, code)
  return c.json({ recoveryCode: code })
})

app.post('/api/auth/email', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  const mail = String((await body(c)).email || '').trim()
  if (mail && !EMAIL_RE.test(mail)) return c.json({ message: '邮箱格式不正确' }, 400)
  await db.setEmail(c.env, me.id, mail)
  return c.json({ ok: true, user: await db.getUserById(c.env, me.id) })
})

app.post('/api/auth/change-password', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  const { oldPassword, newPassword } = await body(c)
  const row = await db.findUserByUsername(c.env, me.username)
  if (!row || !(await db.verifyPassword(c.env, String(oldPassword || ''), row.password_hash))) {
    return c.json({ message: '原密码不正确' }, 401)
  }
  if (!validPassword(newPassword)) return c.json({ message: '新密码需 6-64 位' }, 400)
  await db.updatePassword(c.env, row.id, newPassword)
  return c.json({ ok: true, message: '密码已修改，请重新登录' })
})

/* ================= 版主工具 ================= */
app.post('/api/admin/users/reset-password', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  if (me.role !== 'admin') return c.json(FORBIDDEN, 403)
  const username = String((await body(c)).username || '')
  if (!validUsername(username)) return c.json({ message: '用户名格式不正确' }, 400)
  const result = await db.adminResetPasswordByUsername(c.env, username)
  if (!result) return c.json({ message: '账号不存在' }, 404)
  return c.json(result)
})

/* ================= 留言 ================= */
app.get('/api/messages', async (c) => {
  const page = Math.max(1, parseInt(c.req.query('page'), 10) || 1)
  const size = Math.min(50, Math.max(1, parseInt(c.req.query('size'), 10) || 10))
  return c.json(await db.getMessages(c.env, { page, size }))
})

app.post('/api/messages', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  const { content } = await body(c)
  if (!validStr(content, 500)) return c.json({ message: '留言内容 1-500 字' }, 400)
  return c.json(await db.createMessage(c.env, me, content.trim()), 201)
})

app.put('/api/messages/:id', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  const id = Number(c.req.param('id'))
  const msg = await db.getMessageById(c.env, id)
  if (!msg) return c.json({ message: '留言不存在' }, 404)
  if (msg.userId !== me.id && me.role !== 'admin') return c.json({ message: '只能编辑自己的留言' }, 403)
  const { content } = await body(c)
  if (!validStr(content, 500)) return c.json({ message: '留言内容 1-500 字' }, 400)
  return c.json(await db.updateMessageContent(c.env, id, content.trim()))
})

app.delete('/api/messages/:id', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  const id = Number(c.req.param('id'))
  const msg = await db.getMessageById(c.env, id)
  if (!msg) return c.json({ message: '留言不存在' }, 404)
  if (msg.userId !== me.id && me.role !== 'admin') return c.json({ message: '只能删除自己的留言' }, 403)
  await db.deleteMessage(c.env, id)
  return c.json({ ok: true })
})

app.put('/api/messages/:id/pin', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  if (me.role !== 'admin') return c.json(FORBIDDEN, 403)
  const b = await body(c)
  return c.json(await db.setMessagePin(c.env, Number(c.req.param('id')), !!b.pin))
})

app.put('/api/messages/:id/feature', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  if (me.role !== 'admin') return c.json(FORBIDDEN, 403)
  const b = await body(c)
  return c.json(await db.setMessageFeature(c.env, Number(c.req.param('id')), !!b.feature))
})

/* ================= 动态公告 ================= */
app.get('/api/announcements', async (c) => c.json(await db.getAnnouncements(c.env)))

app.post('/api/announcements', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  if (me.role !== 'admin') return c.json(FORBIDDEN, 403)
  const { title, content } = await body(c)
  if (!validStr(title, 100)) return c.json({ message: '标题 1-100 字' }, 400)
  if (!validStr(content, 2000)) return c.json({ message: '内容 1-2000 字' }, 400)
  return c.json(await db.createAnnouncement(c.env, { title: title.trim(), content: content.trim() }), 201)
})

app.put('/api/announcements/:id', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  if (me.role !== 'admin') return c.json(FORBIDDEN, 403)
  const id = Number(c.req.param('id'))
  if (!(await db.getAnnouncementById(c.env, id))) return c.json({ message: '动态不存在' }, 404)
  const { title, content } = await body(c)
  if (!validStr(title, 100)) return c.json({ message: '标题 1-100 字' }, 400)
  if (!validStr(content, 2000)) return c.json({ message: '内容 1-2000 字' }, 400)
  return c.json(await db.updateAnnouncement(c.env, id, { title: title.trim(), content: content.trim() }))
})

app.delete('/api/announcements/:id', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  if (me.role !== 'admin') return c.json(FORBIDDEN, 403)
  await db.deleteAnnouncement(c.env, Number(c.req.param('id')))
  return c.json({ ok: true })
})

/* ================= 健康检查 ================= */
app.get('/api/health', (c) => c.json({ ok: true, mode: 'worker', mail: mailReady(c.env), provider: mailProvider(c.env) }))

/* ================= 收藏夹：GitHub Contents API 代理 ================= */
function ghConfig(env) {
  return {
    token: env.GITHUB_TOKEN || '',
    owner: env.GITHUB_OWNER || 'xjx228',
    repo: env.GITHUB_REPO || '-',
    path: env.GITHUB_PATH || 'bookmarks.json',
    branch: env.GITHUB_BRANCH || 'main',
  }
}

function ghUrl(gh, withRef) {
  const base = `https://api.github.com/repos/${gh.owner}/${gh.repo}/contents/${encodeURIComponent(gh.path)}`
  return withRef ? `${base}?ref=${encodeURIComponent(gh.branch)}` : base
}

function ghHeaders(gh, extra = {}) {
  return {
    Authorization: `Bearer ${gh.token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'personal-site-worker',
    ...extra,
  }
}

/* 收藏夹读取走边缘缓存：GitHub API 往返 200-600ms，而内容一天也改不了一次。
   60 秒 TTL + 后台刷新，写入时主动失效，保证版主改完立刻能看到。 */
function bookmarksCacheKey(c) {
  return new Request(new URL('/api/bookmarks', c.req.url).toString(), { method: 'GET' })
}

app.get('/api/bookmarks', async (c) => {
  const cache = caches.default
  const key = bookmarksCacheKey(c)
  const hit = await cache.match(key)
  if (hit) {
    const res = new Response(hit.body, hit)
    res.headers.set('X-Cache', 'HIT')
    return res
  }
  const gh = ghConfig(c.env)
  if (!gh.token) return c.json({ error: 'not_configured', message: '服务端未配置 GITHUB_TOKEN' }, 503)
  try {
    const r = await fetch(ghUrl(gh, true), { headers: ghHeaders(gh) })
    if (r.status === 404) return c.json({ list: [], sha: null })
    if (!r.ok) {
      const t = await r.text()
      return c.json({ message: `读取收藏失败 (${r.status})`, detail: t.slice(0, 200) }, 502)
    }
    const data = await r.json()
    let list = []
    try { list = JSON.parse(b64DecodeUtf8(data.content)) } catch (e) { list = [] }
    if (!Array.isArray(list)) list = []
    const body = JSON.stringify({ list, sha: data.sha })
    const res = new Response(body, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
        'X-Cache': 'MISS',
      },
    })
    c.executionCtx.waitUntil(cache.put(key, res.clone()))
    return res
  } catch (e) {
    return c.json({ message: '读取收藏失败：' + e.message }, 502)
  }
})

app.put('/api/bookmarks', async (c) => {
  const me = await currentUser(c)
  if (!me) return c.json(UNAUTHORIZED, 401)
  if (me.role !== 'admin') return c.json(FORBIDDEN, 403)
  const gh = ghConfig(c.env)
  if (!gh.token) return c.json({ error: 'not_configured', message: '服务端未配置 GITHUB_TOKEN' }, 503)
  const { list, sha } = await body(c)
  if (!Array.isArray(list)) return c.json({ message: 'list 必须是数组' }, 400)
  try {
    const r = await fetch(ghUrl(gh, false), {
      method: 'PUT',
      headers: ghHeaders(gh, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        message: `update bookmarks (${new Date().toISOString()})`,
        content: b64EncodeUtf8(JSON.stringify(list)),
        sha: sha || undefined,
        branch: gh.branch,
      }),
    })
    if (!r.ok) {
      const t = await r.text()
      return c.json({ message: `保存失败 (${r.status})`, detail: t.slice(0, 200) }, 502)
    }
    const data = await r.json()
    // 写成功后立刻失效边缘缓存，否则版主要等 60 秒才能看到自己的修改
    await caches.default.delete(bookmarksCacheKey(c))
    return c.json({ ok: true, sha: (data.content && data.content.sha) || null })
  } catch (e) {
    return c.json({ message: '保存失败：' + e.message }, 502)
  }
})

/* ================= 兜底：静态资源 / SPA / 文档站 ================= */
app.notFound(async (c) => {
  const path = c.req.path

  if (path.startsWith('/api/')) return c.json({ message: '接口不存在' }, 404)

  // 文档站挂在 /docs/ 下，是独立的静态站（VitePress 构建产物）。
  // 它走整页跳转、不走 Vue Router，所以不能套用下面的 SPA 回退，
  // 否则访问 /docs/一串不存在的路径 会被渲染成个人站首页，容易误导。
  if (path === '/docs') return c.redirect('/docs/', 301)
  if (path.startsWith('/docs/')) {
    if (!c.env.ASSETS) return c.text('文档站未构建，请先 npm run build:docs', 404)
    const u = new URL(c.req.url)
    u.pathname = '/docs/404.html'
    const res = await c.env.ASSETS.fetch(new Request(u.toString(), { headers: c.req.raw.headers }))
    // ASSETS 返回的是 200，这里显式改成 404，避免搜索引擎把空页面当正常内容收录
    return new Response(res.body, { status: 404, headers: res.headers })
  }

  // SPA 深链：静态资源里没有对应文件时，回退到 index.html 交给前端路由处理
  if (c.env.ASSETS) {
    const url = new URL(c.req.url)
    url.pathname = '/index.html'
    return c.env.ASSETS.fetch(new Request(url.toString(), { headers: c.req.raw.headers }))
  }
  return c.text('前端未构建，请先 npm run build', 404)
})

app.onError((err, c) => {
  console.error('worker error:', err && err.stack ? err.stack : err)
  return c.json({ message: '服务器内部错误：' + (err && err.message ? err.message : String(err)) }, 500)
})

export default app
