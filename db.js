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
const toPublicUser = (row) => (row ? { id: row.id, username: row.username, nickname: row.nickname, role: row.role, createdAt: row.created_at } : null)

export function createUser({ username, password, nickname = '' }) {
  const { salt, hash } = hashPassword(password)
  const info = db.prepare('INSERT INTO users (username, password_hash, password_salt, nickname) VALUES (?, ?, ?, ?)')
    .run(username, hash, salt, nickname)
  return toPublicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid)))
}
export function findUserByUsername(username) {
  return db.prepare('SELECT * FROM users WHERE username = ?').get(username)
}
export function getUserById(id) {
  return toPublicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id))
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
  console.log(`🌱 已创建版主账号: ${ADMIN_USERNAME} / ${ADMIN_PASSWORD}（部署后请修改环境变量）`)
}
seedAdmin()
