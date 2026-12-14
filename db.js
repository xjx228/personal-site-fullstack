/**
 * 数据存储层 — SQLite（node:sqlite 内置，零原生依赖）
 * 三张表：users（用户）/ messages（留言）/ announcements（动态公告）
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data')
fs.mkdirSync(DATA_DIR, { recursive: true })
const db = new DatabaseSync(path.join(DATA_DIR, 'site.db'))

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  nickname TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user',
  email TEXT NOT NULL DEFAULT '',
  recovery_code_hash TEXT NOT NULL DEFAULT '',
  recovery_code_salt TEXT NOT NULL DEFAULT '',
  recovery_code_at TEXT NOT NULL DEFAULT '',
  reset_code_hash TEXT NOT NULL DEFAULT '',
  reset_code_salt TEXT NOT NULL DEFAULT '',
  reset_code_expires INTEGER NOT NULL DEFAULT 0,
  reset_code_tries INTEGER NOT NULL DEFAULT 0,
  token_version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  content TEXT NOT NULL,
  is_pin INTEGER NOT NULL DEFAULT 0,
  is_feature INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
`)

/* ---------- 增量迁移：给已有库补列（幂等，不动已有数据） ---------- */
const existingCols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name))
const MIGRATIONS = [
  ['email', "ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''"],
  ['recovery_code_hash', "ALTER TABLE users ADD COLUMN recovery_code_hash TEXT NOT NULL DEFAULT ''"],
  ['recovery_code_salt', "ALTER TABLE users ADD COLUMN recovery_code_salt TEXT NOT NULL DEFAULT ''"],
  ['recovery_code_at', "ALTER TABLE users ADD COLUMN recovery_code_at TEXT NOT NULL DEFAULT ''"],
  ['reset_code_hash', "ALTER TABLE users ADD COLUMN reset_code_hash TEXT NOT NULL DEFAULT ''"],
  ['reset_code_salt', "ALTER TABLE users ADD COLUMN reset_code_salt TEXT NOT NULL DEFAULT ''"],
  ['reset_code_expires', 'ALTER TABLE users ADD COLUMN reset_code_expires INTEGER NOT NULL DEFAULT 0'],
  ['reset_code_tries', 'ALTER TABLE users ADD COLUMN reset_code_tries INTEGER NOT NULL DEFAULT 0'],
  ['token_version', 'ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0'],
]
for (const [col, sql] of MIGRATIONS) {
  if (!existingCols.has(col)) db.exec(sql)
}

/* ---------- 密码哈希（scrypt，内置 crypto，零依赖） ---------- */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(password, salt, 64).toString('hex')
  return { salt, hash }
}
export function verifyPassword(password, salt, hash) {
  const test = crypto.scryptSync(password, salt, 64).toString('hex')
  const a = Buffer.from(test, 'hex')
  const b = Buffer.from(hash, 'hex')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/* ---------- 用户 ---------- */
const toPublicUser = (row) => (row ? {
  id: row.id,
  username: row.username,
  nickname: row.nickname,
  role: row.role,
  email: row.email || '',
  hasRecovery: !!row.recovery_code_hash,
  createdAt: row.created_at,
} : null)

export function createUser({ username, password, nickname = '', email = '' }) {
  const { salt, hash } = hashPassword(password)
  const info = db.prepare('INSERT INTO users (username, password_hash, password_salt, nickname, email) VALUES (?, ?, ?, ?, ?)')
    .run(username, hash, salt, nickname, email)
  return toPublicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid)))
}
export function findUserByUsername(username) {
  return db.prepare('SELECT * FROM users WHERE username = ?').get(username)
}
export function getUserById(id) {
  return toPublicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id))
}

/* ---------- 恢复码 / 邮箱验证码 / 改密 ---------- */
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 去掉易混的 0 O 1 I

/** 生成 XXXX-XXXX-XXXX 形式的恢复码（明文只返回一次） */
export function generateRecoveryCode() {
  const bytes = crypto.randomBytes(12)
  let s = ''
  for (let i = 0; i < 12; i++) s += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length]
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`
}

function normalizeCode(code) {
  return String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
}

export function setRecoveryCode(userId, plainCode) {
  const norm = normalizeCode(plainCode)
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(norm, salt, 64).toString('hex')
  db.prepare("UPDATE users SET recovery_code_hash = ?, recovery_code_salt = ?, recovery_code_at = datetime('now','localtime') WHERE id = ?")
    .run(hash, salt, userId)
}

export function verifyRecoveryCode(userId, plainCode) {
  const row = db.prepare('SELECT recovery_code_hash, recovery_code_salt FROM users WHERE id = ?').get(userId)
  if (!row || !row.recovery_code_hash) return false
  return verifyPassword(normalizeCode(plainCode), row.recovery_code_salt, row.recovery_code_hash)
}

export function setEmail(userId, email) {
  db.prepare('UPDATE users SET email = ? WHERE id = ?').run(String(email || '').trim(), userId)
}

/** 邮箱验证码：6 位数字，入库只存哈希 */
export function issueEmailCode(userId, ttlMs = 10 * 60 * 1000) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0')
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(code, salt, 64).toString('hex')
  db.prepare('UPDATE users SET reset_code_hash = ?, reset_code_salt = ?, reset_code_expires = ?, reset_code_tries = 0 WHERE id = ?')
    .run(hash, salt, Date.now() + ttlMs, userId)
  return code
}

/** 校验邮箱验证码，失败累加尝试次数；返回 { ok, reason } */
export function verifyEmailCode(userId, code, maxTries = 5) {
  const row = db.prepare('SELECT reset_code_hash, reset_code_salt, reset_code_expires, reset_code_tries FROM users WHERE id = ?').get(userId)
  if (!row || !row.reset_code_hash) return { ok: false, reason: 'empty' }
  if (Date.now() > row.reset_code_expires) return { ok: false, reason: 'expired' }
  if (row.reset_code_tries >= maxTries) return { ok: false, reason: 'too_many' }
  const norm = String(code || '').replace(/\D/g, '')
  const test = crypto.scryptSync(norm, row.reset_code_salt, 64).toString('hex')
  const a = Buffer.from(test, 'hex')
  const b = Buffer.from(row.reset_code_hash, 'hex')
  const matched = a.length === b.length && crypto.timingSafeEqual(a, b)
  if (!matched) {
    db.prepare('UPDATE users SET reset_code_tries = reset_code_tries + 1 WHERE id = ?').run(userId)
    return { ok: false, reason: 'mismatch' }
  }
  return { ok: true }
}

export function clearEmailCode(userId) {
  db.prepare("UPDATE users SET reset_code_hash = '', reset_code_salt = '', reset_code_expires = 0, reset_code_tries = 0 WHERE id = ?")
    .run(userId)
}

/** 改密码 + token_version 自增（旧 JWT 立即失效） */
export function updatePassword(userId, newPassword) {
  const { salt, hash } = hashPassword(newPassword)
  db.prepare('UPDATE users SET password_hash = ?, password_salt = ?, token_version = token_version + 1, reset_code_hash = \'\', reset_code_salt = \'\', reset_code_expires = 0, reset_code_tries = 0 WHERE id = ?')
    .run(hash, salt, userId)
}

export function getTokenVersion(userId) {
  const row = db.prepare('SELECT token_version FROM users WHERE id = ?').get(userId)
  return row ? Number(row.token_version) || 0 : null
}

/** 版主重置他人密码：生成随机临时密码并返回明文（仅本次展示） */
export function adminResetPasswordByUsername(username) {
  const row = findUserByUsername(username)
  if (!row) return null
  const password = crypto.randomBytes(9).toString('base64url').slice(0, 12)
  updatePassword(row.id, password)
  return { username: row.username, password }
}

/* ---------- 留言 ---------- */
function toMessage(row) {
  if (!row) return null
  return { id: row.id, userId: row.user_id, username: row.username, content: row.content, isPin: !!row.is_pin, isFeature: !!row.is_feature, createdAt: row.created_at, updatedAt: row.updated_at }
}
export function createMessage(user, content) {
  const info = db.prepare('INSERT INTO messages (user_id, username, content) VALUES (?, ?, ?)')
    .run(user.id, user.nickname || user.username, content)
  return toMessage(db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(info.lastInsertRowid)))
}
export function getMessageById(id) {
  return toMessage(db.prepare('SELECT * FROM messages WHERE id = ?').get(id))
}
export function getMessages({ page = 1, size = 10 } = {}) {
  const total = db.prepare('SELECT COUNT(*) AS c FROM messages').get().c
  const rows = db.prepare('SELECT * FROM messages ORDER BY is_pin DESC, id DESC LIMIT ? OFFSET ?').all(size, (page - 1) * size)
  return { total, page, size, list: rows.map(toMessage) }
}
export function updateMessageContent(id, content) {
  db.prepare("UPDATE messages SET content = ?, updated_at = datetime('now','localtime') WHERE id = ?").run(content, id)
  return getMessageById(id)
}
export function deleteMessage(id) {
  return db.prepare('DELETE FROM messages WHERE id = ?').run(id).changes > 0
}
export function setMessagePin(id, val) {
  db.prepare('UPDATE messages SET is_pin = ? WHERE id = ?').run(val ? 1 : 0, id)
  return getMessageById(id)
}
export function setMessageFeature(id, val) {
  db.prepare('UPDATE messages SET is_feature = ? WHERE id = ?').run(val ? 1 : 0, id)
  return getMessageById(id)
}

/* ---------- 动态公告 ---------- */
function toAnn(row) {
  if (!row) return null
  return { id: row.id, title: row.title, content: row.content, createdAt: row.created_at, updatedAt: row.updated_at }
}
export function createAnnouncement({ title, content }) {
  const info = db.prepare('INSERT INTO announcements (title, content) VALUES (?, ?)').run(title, content)
  return toAnn(db.prepare('SELECT * FROM announcements WHERE id = ?').get(Number(info.lastInsertRowid)))
}
export function getAnnouncements() {
  return db.prepare('SELECT * FROM announcements ORDER BY id DESC').all().map(toAnn)
}
export function getAnnouncementById(id) {
  return toAnn(db.prepare('SELECT * FROM announcements WHERE id = ?').get(id))
}
export function updateAnnouncement(id, { title, content }) {
  db.prepare("UPDATE announcements SET title = ?, content = ?, updated_at = datetime('now','localtime') WHERE id = ?").run(title, content, id)
  return getAnnouncementById(id)
}
export function deleteAnnouncement(id) {
  return db.prepare('DELETE FROM announcements WHERE id = ?').run(id).changes > 0
}

/* ---------- 初始化版主账号 ---------- */
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin'
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123456'

export function seedAdmin() {
  if (findUserByUsername(ADMIN_USERNAME)) return
  const { salt, hash } = hashPassword(ADMIN_PASSWORD)
  db.prepare("INSERT INTO users (username, password_hash, password_salt, nickname, role) VALUES (?, ?, ?, '版主', 'admin')")
    .run(ADMIN_USERNAME, hash, salt)
  console.log(`🌱 已创建版主账号: ${ADMIN_USERNAME}（密码取自 ADMIN_PASSWORD 环境变量）`)
}
seedAdmin()
