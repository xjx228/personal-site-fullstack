/**
 * 个人网站全栈后端 — Express
 * 提供注册/登录/留言/动态/管理 全套 API + 静态托管 Vue 前端 dist
 *
 * 环境变量：PORT / DATA_DIR / JWT_SECRET / ADMIN_USERNAME / ADMIN_PASSWORD
 */
import './env.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import nodemailer from 'nodemailer'
import {
  createUser, findUserByUsername, getUserById, verifyPassword,
  createMessage, getMessageById, getMessages, updateMessageContent, deleteMessage, setMessagePin, setMessageFeature,
  createAnnouncement, getAnnouncements, getAnnouncementById, updateAnnouncement, deleteAnnouncement,
  generateRecoveryCode, setRecoveryCode, verifyRecoveryCode, setEmail,
  issueEmailCode, verifyEmailCode, clearEmailCode,
  updatePassword, getTokenVersion, adminResetPasswordByUsername,
} from './db.js'
import { signToken, verifyToken, requireAuth, requireAdmin } from './auth.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = process.env.PORT || 3000

app.use(express.json({ limit: '256kb' }))

/* ---------- 工具：参数校验 ---------- */
const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/
function validUsername(u) { return USERNAME_RE.test(u) }
function validPassword(p) { return typeof p === 'string' && p.length >= 6 && p.length <= 64 }
function validStr(s, max) { return typeof s === 'string' && s.length > 0 && s.length <= max }

/* ---------- 工具：简易内存限流 ---------- */
const buckets = new Map()
function rateLimit(key, limit, windowMs) {
  const now = Date.now()
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs)
  if (arr.length >= limit) { buckets.set(key, arr); return false }
  arr.push(now)
  buckets.set(key, arr)
  if (buckets.size > 5000) buckets.clear()
  return true
}

/* ---------- 工具：签发登录态 / 重置态 ---------- */
function issueUserToken(user) {
  return signToken({
    id: user.id,
    username: user.username,
    nickname: user.nickname,
    role: user.role,
    ver: getTokenVersion(user.id) || 0,
  })
}
function issueResetToken(user) {
  return signToken({ id: user.id, username: user.username, scope: 'reset' }, 10 * 60 * 1000)
}
function maskEmail(email) {
  const [name, domain] = String(email).split('@')
  if (!domain) return ''
  const head = name.slice(0, 1)
  return `${head}${'*'.repeat(Math.max(1, Math.min(name.length - 1, 4)))}@${domain}`
}

/* ---------- 邮件发送（未配置时自动降级） ---------- */
const SMTP = {
  host: process.env.SMTP_HOST || 'smtp.qq.com',
  port: Number(process.env.SMTP_PORT) || 465,
  user: process.env.SMTP_USER || '',
  pass: process.env.SMTP_PASS || '',
}
const mailReady = () => !!(SMTP.host && SMTP.user && SMTP.pass)
let transporter = null
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP.host,
      port: SMTP.port,
      secure: SMTP.port === 465,
      auth: { user: SMTP.user, pass: SMTP.pass },
    })
  }
  return transporter
}

/* ---------- 鉴权 API ---------- */
app.post('/api/auth/register', (req, res) => {
  const { username, password, nickname, email } = req.body || {}
  if (!validUsername(username)) return res.status(400).json({ message: '用户名需 3-20 位字母/数字/下划线' })
  if (!validPassword(password)) return res.status(400).json({ message: '密码至少 6 位' })
  const mail = String(email || '').trim()
  if (mail && !EMAIL_RE.test(mail)) return res.status(400).json({ message: '邮箱格式不正确' })
  if (findUserByUsername(username)) return res.status(409).json({ message: '用户名已被占用' })
  const user = createUser({ username, password, nickname: validStr(nickname, 20) ? nickname : username, email: mail })
  // 注册即发放一次性恢复码（明文只在此处返回一次）
  const recoveryCode = generateRecoveryCode()
  setRecoveryCode(user.id, recoveryCode)
  res.status(201).json({ user: getUserById(user.id), token: issueUserToken(user), recoveryCode })
})

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {}
  if (!validUsername(username) || !validPassword(password)) return res.status(400).json({ message: '用户名或密码错误' })
  const row = findUserByUsername(username)
  if (!row || !verifyPassword(password, row.password_salt, row.password_hash)) {
    return res.status(401).json({ message: '用户名或密码错误' })
  }
  const user = getUserById(row.id)
  res.json({ user, token: issueUserToken(user) })
})

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: getUserById(req.user.id) })
})

/* ---------- 找回密码：查询可用方式 ---------- */
app.get('/api/auth/recovery-options', (req, res) => {
  const username = String(req.query.username || '')
  if (!validUsername(username)) return res.status(400).json({ message: '用户名格式不正确' })
  const row = findUserByUsername(username)
  if (!row) return res.json({ exists: false })
  res.json({
    exists: true,
    hasRecovery: !!row.recovery_code_hash,
    hasEmail: !!row.email,
    emailMasked: row.email ? maskEmail(row.email) : '',
    emailEnabled: mailReady(),
  })
})

/* ---------- 找回密码：通道一 恢复码 ---------- */
app.post('/api/auth/recover/recovery-code', (req, res) => {
  const { username, code } = req.body || {}
  if (!validUsername(username) || !code) return res.status(400).json({ message: '参数不完整' })
  if (!rateLimit(`rc:${username}`, 10, 15 * 60 * 1000)) {
    return res.status(429).json({ message: '尝试次数过多，请 15 分钟后再试' })
  }
  const row = findUserByUsername(username)
  if (!row) return res.status(404).json({ message: '账号不存在' })
  if (!row.recovery_code_hash) return res.status(400).json({ message: '该账号未生成恢复码' })
  if (!verifyRecoveryCode(row.id, code)) return res.status(401).json({ message: '恢复码不正确' })
  res.json({ resetToken: issueResetToken(row) })
})

/* ---------- 找回密码：通道二 邮箱验证码 ---------- */
app.post('/api/auth/recover/email/send', async (req, res) => {
  const { username } = req.body || {}
  if (!validUsername(username)) return res.status(400).json({ message: '用户名格式不正确' })
  if (!mailReady()) return res.status(503).json({ message: '邮件服务未配置，暂不可用' })
  const row = findUserByUsername(username)
  if (!row) return res.status(404).json({ message: '账号不存在' })
  if (!row.email) return res.status(400).json({ message: '该账号未绑定邮箱' })
  if (!rateLimit(`mail:${username}`, 1, 60 * 1000)) return res.status(429).json({ message: '发送太频繁，请 1 分钟后再试' })
  if (!rateLimit(`mailh:${username}`, 5, 60 * 60 * 1000)) return res.status(429).json({ message: '今日发送次数过多' })
  const code = issueEmailCode(row.id)
  try {
    await getTransporter().sendMail({
      from: `"${process.env.SITE_NAME || '个人网站'}" <${SMTP.user}>`,
      to: row.email,
      subject: '【密码找回】验证码',
      text: `你的验证码是 ${code}，10 分钟内有效。如果不是你本人操作，请忽略此邮件并尽快修改密码。`,
      html: `<p>你的验证码是 <b style="font-size:20px;letter-spacing:3px">${code}</b>，10 分钟内有效。</p><p style="color:#888;font-size:12px">如果不是你本人操作，请忽略此邮件并尽快修改密码。</p>`,
    })
  } catch (e) {
    clearEmailCode(row.id)
    return res.status(502).json({ message: '邮件发送失败：' + e.message })
  }
  res.json({ ok: true, message: `验证码已发送至 ${maskEmail(row.email)}` })
})

app.post('/api/auth/recover/email/verify', (req, res) => {
  const { username, code } = req.body || {}
  if (!validUsername(username) || !code) return res.status(400).json({ message: '参数不完整' })
  const row = findUserByUsername(username)
  if (!row) return res.status(404).json({ message: '账号不存在' })
  const r = verifyEmailCode(row.id, code)
  if (!r.ok) {
    const msg = {
      empty: '请先获取验证码',
      expired: '验证码已过期，请重新获取',
      too_many: '错误次数过多，请重新获取验证码',
      mismatch: '验证码不正确',
    }[r.reason] || '验证码不正确'
    return res.status(401).json({ message: msg })
  }
  res.json({ resetToken: issueResetToken(row) })
})

/* ---------- 找回密码：重置密码（两条通道共用） ---------- */
app.post('/api/auth/recover/reset', (req, res) => {
  const { resetToken, password } = req.body || {}
  const payload = verifyToken(resetToken)
  if (!payload || payload.scope !== 'reset') return res.status(401).json({ message: '重置链接已失效，请重新验证' })
  if (!validPassword(password)) return res.status(400).json({ message: '新密码需 6-64 位' })
  const row = findUserByUsername(payload.username)
  if (!row || row.id !== payload.id) return res.status(404).json({ message: '账号不存在' })
  updatePassword(row.id, password) // 内部会让 token_version +1，旧登录态全部失效
  res.json({ ok: true, message: '密码已重置，请用新密码登录' })
})

/* ---------- 账号设置（需登录） ---------- */
app.post('/api/auth/recovery-code/regenerate', requireAuth, (req, res) => {
  const code = generateRecoveryCode()
  setRecoveryCode(req.user.id, code)
  res.json({ recoveryCode: code })
})

app.post('/api/auth/email', requireAuth, (req, res) => {
  const mail = String((req.body || {}).email || '').trim()
  if (mail && !EMAIL_RE.test(mail)) return res.status(400).json({ message: '邮箱格式不正确' })
  setEmail(req.user.id, mail)
  res.json({ ok: true, user: getUserById(req.user.id) })
})

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const { oldPassword, newPassword } = req.body || {}
  const row = findUserByUsername(req.user.username)
  if (!row || !verifyPassword(String(oldPassword || ''), row.password_salt, row.password_hash)) {
    return res.status(401).json({ message: '原密码不正确' })
  }
  if (!validPassword(newPassword)) return res.status(400).json({ message: '新密码需 6-64 位' })
  updatePassword(row.id, newPassword)
  res.json({ ok: true, message: '密码已修改，请重新登录' })
})

/* ---------- 版主工具：重置他人密码 ---------- */
app.post('/api/admin/users/reset-password', requireAdmin, (req, res) => {
  const username = String((req.body || {}).username || '')
  if (!validUsername(username)) return res.status(400).json({ message: '用户名格式不正确' })
  const result = adminResetPasswordByUsername(username)
  if (!result) return res.status(404).json({ message: '账号不存在' })
  res.json(result)
})

/* ---------- 留言 API ---------- */
app.get('/api/messages', (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1)
  const size = Math.min(50, Math.max(1, parseInt(req.query.size, 10) || 10))
  res.json(getMessages({ page, size }))
})

app.post('/api/messages', requireAuth, (req, res) => {
  const { content } = req.body || {}
  if (!validStr(content, 500)) return res.status(400).json({ message: '留言内容 1-500 字' })
  const msg = createMessage(req.user, content.trim())
  res.status(201).json(msg)
})

app.put('/api/messages/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id)
  const msg = getMessageById(id)
  if (!msg) return res.status(404).json({ message: '留言不存在' })
  // 权限：作者本人 或 版主
  if (msg.userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ message: '只能编辑自己的留言' })
  }
  const { content } = req.body || {}
  if (!validStr(content, 500)) return res.status(400).json({ message: '留言内容 1-500 字' })
  res.json(updateMessageContent(id, content.trim()))
})

app.delete('/api/messages/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id)
  const msg = getMessageById(id)
  if (!msg) return res.status(404).json({ message: '留言不存在' })
  if (msg.userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ message: '只能删除自己的留言' })
  }
  deleteMessage(id)
  res.json({ ok: true })
})

app.put('/api/messages/:id/pin', requireAdmin, (req, res) => {
  res.json(setMessagePin(Number(req.params.id), !!(req.body && req.body.pin)))
})
app.put('/api/messages/:id/feature', requireAdmin, (req, res) => {
  res.json(setMessageFeature(Number(req.params.id), !!(req.body && req.body.feature)))
})

/* ---------- 动态公告 API ---------- */
app.get('/api/announcements', (req, res) => {
  res.json(getAnnouncements())
})

app.post('/api/announcements', requireAdmin, (req, res) => {
  const { title, content } = req.body || {}
  if (!validStr(title, 100)) return res.status(400).json({ message: '标题 1-100 字' })
  if (!validStr(content, 2000)) return res.status(400).json({ message: '内容 1-2000 字' })
  res.status(201).json(createAnnouncement({ title: title.trim(), content: content.trim() }))
})

app.put('/api/announcements/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id)
  if (!getAnnouncementById(id)) return res.status(404).json({ message: '动态不存在' })
  const { title, content } = req.body || {}
  if (!validStr(title, 100)) return res.status(400).json({ message: '标题 1-100 字' })
  if (!validStr(content, 2000)) return res.status(400).json({ message: '内容 1-2000 字' })
  res.json(updateAnnouncement(id, { title: title.trim(), content: content.trim() }))
})

app.delete('/api/announcements/:id', requireAdmin, (req, res) => {
  deleteAnnouncement(Number(req.params.id))
  res.json({ ok: true })
})

/* ---------- 健康检查 ---------- */
app.get('/api/health', (req, res) => res.json({ ok: true, mode: 'server' }))

/* ---------- 收藏夹：GitHub Contents API 代理 ----------
 * token 只存在服务端环境变量里，前端拿不到；
 * 读接口公开，写接口要求版主登录。
 */
const GH = {
  token: process.env.GITHUB_TOKEN || '',
  owner: process.env.GITHUB_OWNER || 'xjx228',
  repo: process.env.GITHUB_REPO || '-',
  path: process.env.GITHUB_PATH || 'bookmarks.json',
  branch: process.env.GITHUB_BRANCH || 'main',
}

function ghUrl(withRef = false) {
  const base = `https://api.github.com/repos/${GH.owner}/${GH.repo}/contents/${encodeURIComponent(GH.path)}`
  return withRef ? `${base}?ref=${encodeURIComponent(GH.branch)}` : base
}

function ghHeaders(extra = {}) {
  return {
    Authorization: `Bearer ${GH.token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'personal-site',
    ...extra,
  }
}

app.get('/api/bookmarks', async (req, res) => {
  if (!GH.token) return res.status(503).json({ error: 'not_configured', message: '服务端未配置 GITHUB_TOKEN' })
  try {
    const r = await fetch(ghUrl(true), { headers: ghHeaders() })
    if (r.status === 404) return res.json({ list: [], sha: null })
    if (!r.ok) {
      const t = await r.text()
      return res.status(502).json({ message: `读取收藏失败 (${r.status})`, detail: t.slice(0, 200) })
    }
    const data = await r.json()
    let list = []
    try { list = JSON.parse(Buffer.from(data.content, 'base64').toString('utf8')) } catch (e) { list = [] }
    if (!Array.isArray(list)) list = []
    res.json({ list, sha: data.sha })
  } catch (e) {
    res.status(502).json({ message: '读取收藏失败：' + e.message })
  }
})

app.put('/api/bookmarks', requireAdmin, async (req, res) => {
  if (!GH.token) return res.status(503).json({ error: 'not_configured', message: '服务端未配置 GITHUB_TOKEN' })
  const { list, sha } = req.body || {}
  if (!Array.isArray(list)) return res.status(400).json({ message: 'list 必须是数组' })
  try {
    const r = await fetch(ghUrl(false), {
      method: 'PUT',
      headers: ghHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        message: `update bookmarks (${new Date().toISOString()})`,
        content: Buffer.from(JSON.stringify(list), 'utf8').toString('base64'),
        sha: sha || undefined,
        branch: GH.branch,
      }),
    })
    if (!r.ok) {
      const t = await r.text()
      return res.status(502).json({ message: `保存失败 (${r.status})`, detail: t.slice(0, 200) })
    }
    const data = await r.json()
    res.json({ ok: true, sha: data.content?.sha || null })
  } catch (e) {
    res.status(502).json({ message: '保存失败：' + e.message })
  }
})

/* ---------- 静态前端（Vue 构建产物 dist/） ---------- */
const distDir = path.join(__dirname, 'dist')
app.use(express.static(distDir))
// SPA fallback：非 /api 路径都返回 index.html
app.use((req, res, next) => {
  if (req.path.startsWith('/api/') || req.method !== 'GET') return next()
  res.sendFile(path.join(distDir, 'index.html'), (err) => {
    if (err) res.status(404).send('前端未构建，请先运行 npm run build')
  })
})

app.listen(PORT, () => {
  console.log(`✅ 服务已启动: http://localhost:${PORT}`)
  console.log(`   数据目录: ${process.env.DATA_DIR || path.join(process.cwd(), 'data')}`)
})
