/**
 * 邮件发送 — 两条通道
 *   1) SMTP（优先）：Workers 支持出站 TCP（cloudflare:sockets），465/587 可用，只有 25 被封。
 *      走 smtp.qq.com 发信时 SPF 天然对齐、DKIM 由 QQ 自己签，DMARC 能过，进箱率和手动发信一致。
 *   2) Resend（兜底）：未配置 SMTP 时走 HTTP API；但免费域名会被拒（422），
 *      默认发件人 onboarding@resend.dev 只能发给账号本人。
 * 两者都没配时 mailReady() 返回 false，前端会把邮箱通道置灰。
 */
import { WorkerMailer, LogLevel } from 'worker-mailer'

function smtpConfig(env) {
  const host = env.SMTP_HOST
  const username = env.SMTP_USER
  const password = env.SMTP_PASS
  if (!host || !username || !password) return null
  const port = Number(env.SMTP_PORT || 465)
  return {
    host,
    port,
    secure: port === 465,          // 465 = 隐式 TLS；587 = 明文连接后 STARTTLS
    startTls: port !== 465,
    credentials: { username, password },
    authType: ['login', 'plain'],
    name: env.SMTP_EHLO || 'ahxjx.dpdns.org',
    socketTimeoutMs: 15000,
    responseTimeoutMs: 15000,
    logLevel: LogLevel.NONE,
  }
}

export function mailReady(env) {
  return !!smtpConfig(env) || !!env.RESEND_API_KEY
}

export function mailProvider(env) {
  if (smtpConfig(env)) return 'smtp'
  if (env.RESEND_API_KEY) return 'resend'
  return 'none'
}

async function sendViaSmtp(env, { to, subject, text, html }) {
  const from = env.MAIL_FROM || env.SMTP_USER
  const fromName = env.MAIL_FROM_NAME || env.SITE_NAME || '个人空间'
  let mailer
  try {
    mailer = await WorkerMailer.connect(smtpConfig(env))
    await mailer.send({
      from: { name: fromName, email: from },
      to: [{ email: to }],
      subject,
      text,
      html,
    })
    return { provider: 'smtp' }
  } catch (e) {
    const msg = String((e && e.message) || e)
    // 把 SMTP 原文翻译成人话，避免把服务器回执直接抛给访客
    if (/535|auth/i.test(msg)) throw new Error('发信账号认证失败，请检查 SMTP 授权码')
    if (/timeout|timed out/i.test(msg)) throw new Error('SMTP 连接超时，请稍后重试')
    throw new Error('SMTP 发信失败：' + msg.slice(0, 120))
  } finally {
    if (mailer) { try { await mailer.close() } catch (e) { /* ignore */ } }
  }
}

async function sendViaResend(env, { to, subject, text, html }) {
  const from = env.MAIL_FROM || 'onboarding@resend.dev'
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, text, html }),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Resend ${res.status}: ${detail.slice(0, 200)}`)
  }
  return { provider: 'resend' }
}

export async function sendMail(env, mail) {
  if (!mailReady(env)) throw new Error('邮件服务未配置')
  if (smtpConfig(env)) return sendViaSmtp(env, mail)
  return sendViaResend(env, mail)
}
