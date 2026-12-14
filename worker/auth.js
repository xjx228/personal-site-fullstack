/**
 * 鉴权 — Cloudflare Workers 版
 * 用 Web Crypto 替代 node:crypto：
 *   - JWT 签名：HMAC-SHA256（crypto.subtle.sign）
 *   - 密码哈希：PBKDF2-SHA256（Workers 免费版单请求 CPU 上限 10ms，迭代次数取 10000）
 * 哈希串格式：pbkdf2$<迭代>$<盐 hex>$<结果 hex>，自带算法与参数，便于日后升级
 */

const enc = new TextEncoder()
const PBKDF2_ITERATIONS = 10000
const PBKDF2_BYTES = 32
const TOKEN_TTL = 7 * 24 * 60 * 60 * 1000 // 7 天

/* ---------- 十六进制工具 ---------- */
export function toHex(buf) {
  const arr = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < arr.length; i++) s += arr[i].toString(16).padStart(2, '0')
  return s
}

export function fromHex(hex) {
  const s = String(hex || '')
  const arr = new Uint8Array(s.length / 2)
  for (let i = 0; i < arr.length; i++) arr[i] = parseInt(s.substr(i * 2, 2), 16)
  return arr
}

/** 常量时间比较，避免逐字符短路泄漏信息 */
function safeEqualHex(a, b) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/* ---------- 密码哈希 ---------- */
async function pbkdf2Bits(password, salt, iterations, byteLen) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  return crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, byteLen * 8)
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const bits = await pbkdf2Bits(password, salt, PBKDF2_ITERATIONS, PBKDF2_BYTES)
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(bits)}`
}

export async function verifyPasswordHash(password, stored) {
  const parts = String(stored || '').split('$')
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false
  const iterations = Number(parts[1])
  if (!Number.isFinite(iterations) || iterations < 1) return false
  const byteLen = Math.floor(parts[3].length / 2)
  if (byteLen < 16) return false
  const bits = await pbkdf2Bits(password, fromHex(parts[2]), iterations, byteLen)
  return safeEqualHex(toHex(bits), parts[3])
}

/* ---------- 随机串 ---------- */
export function randomBytes(n) {
  return crypto.getRandomValues(new Uint8Array(n))
}

export function randomFromAlphabet(length, alphabet) {
  const bytes = randomBytes(length)
  let s = ''
  for (let i = 0; i < length; i++) s += alphabet[bytes[i] % alphabet.length]
  return s
}

/** 6 位数字验证码（不用 Math.random） */
export function randomDigits(len = 6) {
  const bytes = randomBytes(len)
  let s = ''
  for (let i = 0; i < len; i++) s += String(bytes[i] % 10)
  return s
}

/** 临时密码：12 位，去掉易混字符 */
export function randomTempPassword(len = 12) {
  return randomFromAlphabet(len, 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789')
}

/* ---------- base64url ---------- */
function b64urlEncode(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let bin = ''
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function b64urlDecode(str) {
  const s = String(str).replace(/-/g, '+').replace(/_/g, '/')
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : ''
  const bin = atob(s + pad)
  const arr = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
  return arr
}

/* ---------- JWT ---------- */
async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function signToken(payload, secret, ttl = TOKEN_TTL) {
  if (!secret) throw new Error('JWT_SECRET 未配置')
  const header = b64urlEncode(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const body = b64urlEncode(enc.encode(JSON.stringify({ ...payload, iat: Date.now(), exp: Date.now() + ttl })))
  const data = `${header}.${body}`
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(data))
  return `${data}.${b64urlEncode(sig)}`
}

export async function verifyToken(token, secret) {
  if (!secret) return null
  try {
    const parts = String(token || '').split('.')
    if (parts.length !== 3) return null
    const [header, body, sig] = parts
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), b64urlDecode(sig), enc.encode(`${header}.${body}`))
    if (!ok) return null
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(body)))
    if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now()) return null
    return payload
  } catch (e) {
    return null
  }
}
