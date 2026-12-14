/**
 * JWT 鉴权（HMAC-SHA256，Node 内置 crypto 实现，零依赖）
 */
import crypto from 'node:crypto'
import { getTokenVersion } from './db.js'

const JWT_SECRET = process.env.JWT_SECRET || 'komichi-site-dev-secret-change-me'
const TOKEN_TTL = 7 * 24 * 60 * 60 * 1000 // 7 天

export function signToken(payload, ttl = TOKEN_TTL) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Date.now(), exp: Date.now() + ttl })).toString('base64url')
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url')
  return `${header}.${body}.${sig}`
}

export function verifyToken(token) {
  try {
    const [header, body, sig] = String(token).split('.')
    if (!header || !body || !sig) return null
    const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url')
    const a = Buffer.from(sig)
    const b = Buffer.from(expected)
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString())
    if (!payload.exp || payload.exp < Date.now()) return null
    return payload
  } catch (e) {
    return null
  }
}

/** 需要登录（校验 Bearer token，注入 req.user） */
export function requireAuth(req, res, next) {
  const auth = req.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  const payload = verifyToken(token)
  if (!payload) return res.status(401).json({ error: 'unauthorized', message: '请先登录' })
  // token_version 不一致 → 密码已改过，旧登录态作废
  const current = getTokenVersion(payload.id)
  if (current === null || current !== (Number(payload.ver) || 0)) {
    return res.status(401).json({ error: 'token_revoked', message: '登录已失效，请重新登录' })
  }
  req.user = { id: payload.id, username: payload.username, nickname: payload.nickname, role: payload.role }
  next()
}

/** 需要版主权限 */
export function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'forbidden', message: '需要版主权限' })
    next()
  })
}
