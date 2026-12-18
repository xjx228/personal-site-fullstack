/**
 * 数据存储层 — Cloudflare D1（SQLite 语法，全异步）
 * 用户、金币、留言和公告
 */
import { hashPassword, verifyPasswordHash, randomFromAlphabet, randomDigits, randomTempPassword } from './auth.js'

/* ---------- 建表（幂等，冷启动执行一次） ----------
 * D1 的 exec() 对多行 SQL 支持不稳定，这里拆成单条语句用 batch() 一次下发
 */
export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL DEFAULT '',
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
    created_at TEXT NOT NULL DEFAULT (datetime('now', '+8 hours'))
  )`,
  `CREATE TABLE IF NOT EXISTS coin_wallets (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
    sent INTEGER NOT NULL DEFAULT 0,
    full_at INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    username TEXT NOT NULL,
    content TEXT NOT NULL,
    is_pin INTEGER NOT NULL DEFAULT 0,
    is_feature INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', '+8 hours')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', '+8 hours'))
  )`,
  `CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', '+8 hours')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', '+8 hours'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_messages_order ON messages (is_pin DESC, id DESC)`,
]

let schemaReady = false
export async function ensureSchema(env) {
  if (schemaReady) return
  await env.DB.batch(SCHEMA_STATEMENTS.map((sql) => env.DB.prepare(sql)))
  schemaReady = true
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

export async function createUser(env, { username, password, nickname = '', email = '' }) {
  const hash = await hashPassword(password)
  const res = await env.DB
    .prepare('INSERT INTO users (username, password_hash, password_salt, nickname, email) VALUES (?, ?, \'\', ?, ?)')
    .bind(username, hash, nickname, email)
    .run()
  return getUserById(env, res.meta.last_row_id)
}

export async function findUserByUsername(env, username) {
  return env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first()
}

export async function getUserById(env, id) {
  return toPublicUser(await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first())
}

export async function verifyPassword(env, password, stored) {
  return verifyPasswordHash(password, stored)
}

/* ---------- 恢复码 / 邮箱验证码 / 改密 ---------- */
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 去掉易混的 0 O 1 I

/** 生成 XXXX-XXXX-XXXX 形式的恢复码（明文只返回一次） */
export function generateRecoveryCode() {
  const s = randomFromAlphabet(12, RECOVERY_ALPHABET)
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`
}

function normalizeCode(code) {
  return String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
}

export async function setRecoveryCode(env, userId, plainCode) {
  const hash = await hashPassword(normalizeCode(plainCode))
  await env.DB
    .prepare("UPDATE users SET recovery_code_hash = ?, recovery_code_salt = '', recovery_code_at = datetime('now','+8 hours') WHERE id = ?")
    .bind(hash, userId)
    .run()
}

export async function verifyRecoveryCode(env, userId, plainCode) {
  const row = await env.DB.prepare('SELECT recovery_code_hash FROM users WHERE id = ?').bind(userId).first()
  if (!row || !row.recovery_code_hash) return false
  return verifyPasswordHash(normalizeCode(plainCode), row.recovery_code_hash)
}

export async function setEmail(env, userId, email) {
  await env.DB.prepare('UPDATE users SET email = ? WHERE id = ?').bind(String(email || '').trim(), userId).run()
}

/** 邮箱验证码：6 位数字，入库只存哈希 */
export async function issueEmailCode(env, userId, ttlMs = 10 * 60 * 1000) {
  const code = randomDigits(6)
  const hash = await hashPassword(code)
  await env.DB
    .prepare("UPDATE users SET reset_code_hash = ?, reset_code_salt = '', reset_code_expires = ?, reset_code_tries = 0 WHERE id = ?")
    .bind(hash, Date.now() + ttlMs, userId)
    .run()
  return code
}

/** 校验邮箱验证码，失败累加尝试次数；返回 { ok, reason } */
export async function verifyEmailCode(env, userId, code, maxTries = 5) {
  const row = await env.DB
    .prepare('SELECT reset_code_hash, reset_code_expires, reset_code_tries FROM users WHERE id = ?')
    .bind(userId)
    .first()
  if (!row || !row.reset_code_hash) return { ok: false, reason: 'empty' }
  if (Date.now() > Number(row.reset_code_expires || 0)) return { ok: false, reason: 'expired' }
  if (Number(row.reset_code_tries) >= maxTries) return { ok: false, reason: 'too_many' }
  const norm = String(code || '').replace(/\D/g, '')
  const matched = await verifyPasswordHash(norm, row.reset_code_hash)
  if (!matched) {
    await env.DB.prepare('UPDATE users SET reset_code_tries = reset_code_tries + 1 WHERE id = ?').bind(userId).run()
    return { ok: false, reason: 'mismatch' }
  }
  return { ok: true }
}

export async function clearEmailCode(env, userId) {
  await env.DB
    .prepare("UPDATE users SET reset_code_hash = '', reset_code_salt = '', reset_code_expires = 0, reset_code_tries = 0 WHERE id = ?")
    .bind(userId)
    .run()
}

/** 改密码 + token_version 自增（旧 JWT 立即失效） */
export async function updatePassword(env, userId, newPassword) {
  const hash = await hashPassword(newPassword)
  await env.DB
    .prepare("UPDATE users SET password_hash = ?, password_salt = '', token_version = token_version + 1, reset_code_hash = '', reset_code_salt = '', reset_code_expires = 0, reset_code_tries = 0 WHERE id = ?")
    .bind(hash, userId)
    .run()
}

export async function getTokenVersion(env, userId) {
  const row = await env.DB.prepare('SELECT token_version FROM users WHERE id = ?').bind(userId).first()
  return row ? Number(row.token_version) || 0 : null
}

/* 金币只允许逐枚增减。full_at 表示 8 个拾取名额全部恢复的时间，刷新页面不会重置。 */
export async function coinWallet(env, userId, action) {
  const now = Date.now()
  const interval = 10000
  const limit = 8
  let row
  if (action === 'collect') {
    row = await env.DB.prepare(`
      INSERT INTO coin_wallets (user_id, balance, full_at) VALUES (?, 1, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        balance = balance + 1, full_at = MAX(full_at, ?) + ?
      WHERE full_at <= ?
      RETURNING balance, sent, full_at
    `).bind(userId, now + interval, now, interval, now + (limit - 1) * interval).first()
  } else if (action === 'give') {
    row = await env.DB.prepare(`
      UPDATE coin_wallets SET balance = balance - 1, sent = sent + 1
      WHERE user_id = ? AND balance > 0 RETURNING balance, sent, full_at
    `).bind(userId).first()
  }
  const accepted = !action || !!row
  if (!row) {
    row = await env.DB.prepare('SELECT balance, sent, full_at FROM coin_wallets WHERE user_id = ?')
      .bind(userId).first()
  }
  const remaining = Math.max(0, (row?.full_at || 0) - now)
  return {
    balance: row?.balance || 0, sent: row?.sent || 0, accepted,
    missing: Math.ceil(remaining / interval),
    refillIn: (remaining % interval) || interval,
  }
}

/** 版主重置他人密码：生成随机临时密码并返回明文（仅本次展示） */
export async function adminResetPasswordByUsername(env, username) {
  const row = await findUserByUsername(env, username)
  if (!row) return null
  const password = randomTempPassword(12)
  await updatePassword(env, row.id, password)
  return { username: row.username, password }
}

/* ---------- 留言 ---------- */
function toMessage(row) {
  if (!row) return null
  return { id: row.id, userId: row.user_id, username: row.username, content: row.content, isPin: !!row.is_pin, isFeature: !!row.is_feature, createdAt: row.created_at, updatedAt: row.updated_at }
}

export async function createMessage(env, user, content) {
  const res = await env.DB
    .prepare('INSERT INTO messages (user_id, username, content) VALUES (?, ?, ?)')
    .bind(user.id, user.nickname || user.username, content)
    .run()
  return getMessageById(env, res.meta.last_row_id)
}

export async function getMessageById(env, id) {
  return toMessage(await env.DB.prepare('SELECT * FROM messages WHERE id = ?').bind(id).first())
}

export async function getMessages(env, { page = 1, size = 10 } = {}) {
  const countRow = await env.DB.prepare('SELECT COUNT(*) AS c FROM messages').first()
  const total = Number(countRow ? countRow.c : 0)
  const { results } = await env.DB
    .prepare('SELECT * FROM messages ORDER BY is_pin DESC, id DESC LIMIT ? OFFSET ?')
    .bind(size, (page - 1) * size)
    .all()
  return { total, page, size, list: (results || []).map(toMessage) }
}

export async function updateMessageContent(env, id, content) {
  await env.DB.prepare("UPDATE messages SET content = ?, updated_at = datetime('now','+8 hours') WHERE id = ?").bind(content, id).run()
  return getMessageById(env, id)
}

export async function deleteMessage(env, id) {
  const res = await env.DB.prepare('DELETE FROM messages WHERE id = ?').bind(id).run()
  return (res.meta.changes || 0) > 0
}

export async function setMessagePin(env, id, val) {
  await env.DB.prepare('UPDATE messages SET is_pin = ? WHERE id = ?').bind(val ? 1 : 0, id).run()
  return getMessageById(env, id)
}

export async function setMessageFeature(env, id, val) {
  await env.DB.prepare('UPDATE messages SET is_feature = ? WHERE id = ?').bind(val ? 1 : 0, id).run()
  return getMessageById(env, id)
}

/* ---------- 动态公告 ---------- */
function toAnn(row) {
  if (!row) return null
  return { id: row.id, title: row.title, content: row.content, createdAt: row.created_at, updatedAt: row.updated_at }
}

export async function createAnnouncement(env, { title, content }) {
  const res = await env.DB.prepare('INSERT INTO announcements (title, content) VALUES (?, ?)').bind(title, content).run()
  return getAnnouncementById(env, res.meta.last_row_id)
}

export async function getAnnouncements(env) {
  const { results } = await env.DB.prepare('SELECT * FROM announcements ORDER BY id DESC').all()
  return (results || []).map(toAnn)
}

export async function getAnnouncementById(env, id) {
  return toAnn(await env.DB.prepare('SELECT * FROM announcements WHERE id = ?').bind(id).first())
}

export async function updateAnnouncement(env, id, { title, content }) {
  await env.DB
    .prepare("UPDATE announcements SET title = ?, content = ?, updated_at = datetime('now','+8 hours') WHERE id = ?")
    .bind(title, content, id)
    .run()
  return getAnnouncementById(env, id)
}

export async function deleteAnnouncement(env, id) {
  const res = await env.DB.prepare('DELETE FROM announcements WHERE id = ?').bind(id).run()
  return (res.meta.changes || 0) > 0
}

/* ---------- 初始化版主账号（幂等，冷启动检查一次） ---------- */
let adminChecked = false
export async function ensureAdmin(env) {
  if (adminChecked) return
  const row = await env.DB.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").first()
  if (!row) {
    const username = env.ADMIN_USERNAME || 'admin'
    const password = env.ADMIN_PASSWORD || 'admin123456'
    const hash = await hashPassword(password)
    await env.DB
      .prepare("INSERT OR IGNORE INTO users (username, password_hash, password_salt, nickname, role) VALUES (?, ?, '', '版主', 'admin')")
      .bind(username, hash)
      .run()
  }
  adminChecked = true
}
