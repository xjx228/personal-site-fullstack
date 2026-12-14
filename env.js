/**
 * 加载 .env（必须在其它模块之前 import）
 * 用 Node 内置 process.loadEnvFile，避免引入 dotenv 依赖
 */
import fs from 'node:fs'
import path from 'node:path'

const envFile = path.join(process.cwd(), '.env')
if (fs.existsSync(envFile)) {
  try {
    if (typeof process.loadEnvFile === 'function') {
      process.loadEnvFile(envFile)
    } else {
      // 兜底：老版本 Node 手动解析 KEY=VALUE
      for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
        if (!m) continue
        const val = m[2].replace(/^['"]|['"]$/g, '')
        if (process.env[m[1]] === undefined) process.env[m[1]] = val
      }
    }
  } catch (e) {
    console.warn('[env] 加载 .env 失败:', e.message)
  }
}
