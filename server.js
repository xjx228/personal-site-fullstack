/**
 * 个人网站全栈后端 — Express
 * 提供注册/登录/留言/动态/管理 全套 API + 静态托管 Vue 前端 dist
 *
 * 环境变量：PORT / DATA_DIR / JWT_SECRET / ADMIN_USERNAME / ADMIN_PASSWORD
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import {
  createUser, findUserByUsername, getUserById, verifyPassword,
  createMessage, getMessageById, getMessages, updateMessageContent, deleteMessage, setMessagePin, setMessageFeature,
  createAnnouncement, getAnnouncements, getAnnouncementById, updateAnnouncement, deleteAnnouncement,
} from './db.js'
import { signToken, requireAuth, requireAdmin } from './auth.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = process.env.PORT || 3000

app.use(express.json({ limit: '256kb' }))

/* ---------- 工具：参数校验 ---------- */
const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/
function validUsername(u) { return USERNAME_RE.test(u) }
function validPassword(p) { return typeof p === 'string' && p.length >= 6 && p.length <= 64 }
function validStr(s, max) { return typeof s === 'string' && s.length > 0 && s.length <= max }

/* ---------- 鉴权 API ---------- */
app.post('/api/auth/register', (req, res) => {
  const { username, password, nickname } = req.body || {}
  if (!validUsername(username)) return res.status(400).json({ message: '用户名需 3-20 位字母/数字/下划线' })
  if (!validPassword(password)) return res.status(400).json({ message: '密码至少 6 位' })
  if (findUserByUsername(username)) return res.status(409).json({ message: '用户名已被占用' })
  const user = createUser({ username, password, nickname: validStr(nickname, 20) ? nickname : username })
  const token = signToken({ id: user.id, username: user.username, nickname: user.nickname, role: user.role })
  res.status(201).json({ user, token })
})

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {}
  if (!validUsername(username) || !validPassword(password)) return res.status(400).json({ message: '用户名或密码错误' })
  const row = findUserByUsername(username)
  if (!row || !verifyPassword(password, row.password_salt, row.password_hash)) {
    return res.status(401).json({ message: '用户名或密码错误' })
  }
  const user = getUserById(row.id)
  const token = signToken({ id: user.id, username: user.username, nickname: user.nickname, role: user.role })
  res.json({ user, token })
})

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user })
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
