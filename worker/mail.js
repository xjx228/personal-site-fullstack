/**
 * 邮件发送 — HTTP API 版
 * Workers 里没有 TCP/TLS，nodemailer + SMTP 走不通，改用 Resend 的 HTTPS 接口。
 * 未配置 RESEND_API_KEY 时 mailReady() 返回 false，前端会自动把邮箱通道置灰。
 */

export function mailReady(env) {
  return !!env.RESEND_API_KEY
}

export async function sendMail(env, { to, subject, text, html }) {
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
  return res.json().catch(() => ({}))
}
