<script setup>
import { SITE_CONFIG } from '../config'

const cfg = SITE_CONFIG

const repos = [
  {
    name: 'personal-site-fullstack',
    label: '本站源码',
    desc: '你现在看到的这个站。前端 Vue 3，后端跑在 Cloudflare Workers 上，数据存 D1，文档站用 VitePress 挂在 /docs/ 下，一次部署全部上线。',
    stats: ['34 个文件', '3,826 行', '7 次提交'],
    url: 'https://github.com/xjx228/personal-site-fullstack',
    tags: ['Vue 3', 'Hono', 'Workers', 'D1'],
  },
  {
    name: 'langchain_demo',
    label: '学习笔记',
    desc: '从 HelloWorld 到 Agent、RAG、MCP 的 LangChain 上手记录，13 篇笔记配 15 个可运行示例。也是这个站 /docs/ 的内容源。',
    stats: ['50 个文件', '5,768 行', '13 篇笔记'],
    url: 'https://github.com/xjx228/langchain_demo',
    tags: ['Python', 'LangChain', 'Markdown'],
    extra: { text: '在站内阅读', href: '/docs/' },
  },
]

const stack = [
  'Vue 3', 'Vite', 'Vue Router', 'Hono', 'Cloudflare Workers', 'D1 (SQLite)',
  'Web Crypto', 'PBKDF2', 'HS256 JWT', 'Resend', 'VitePress', 'GitHub API',
]

const tree = `personal-site-fullstack/
├─ src/              前端（Vue 3 + Vite，hash 路由）
│  ├─ views/         首页 / 收藏夹 / 留言板 / 登录 / 找回密码 / 账号
│  ├─ components/    收藏卡片、编辑弹窗
│  └─ composables/   鉴权状态、收藏夹数据
├─ worker/           后端（Hono，跑在 Cloudflare Workers）
│  ├─ index.js       25 个接口 + SPA 回退
│  ├─ auth.js        JWT 签发校验、PBKDF2 密码哈希
│  ├─ db.js          D1 建表与查询
│  └─ mail.js        发信封装（SMTP 直连优先，Resend 兜底）
├─ docs-site/        VitePress 文档站，构建产物输出到 /docs/
└─ wrangler.toml     D1 绑定、自定义域、静态资源托管`

const snippetPassword = `// worker/auth.js —— Workers 没有 node:crypto，全部走 Web Crypto
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 10000, hash: 'SHA-256' },
    await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']),
    256
  )
  return \`pbkdf2$\${10000}$\${toHex(salt)}$\${toHex(bits)}\`
}`

const snippetJwt = `// worker/auth.js —— 自己拼 JWT，不引第三方库
export async function signToken(payload, secret, ttl = TOKEN_TTL) {
  const header = b64urlEncode(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const body = b64urlEncode(enc.encode(JSON.stringify({ ...payload, iat: Date.now(), exp: Date.now() + ttl })))
  const data = \`\${header}.\${body}\`
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(data))
  return \`\${data}.\${b64urlEncode(sig)}\`
}`

const snippetFallback = `// worker/index.js —— 静态资源里没有对应文件时的兜底
app.notFound(async (c) => {
  const path = c.req.path
  if (path.startsWith('/api/')) return c.json({ message: '接口不存在' }, 404)

  // 文档站是独立静态站，不能套用 SPA 回退，否则会被渲染成个人站首页
  if (path.startsWith('/docs/')) {
    const u = new URL(c.req.url)
    u.pathname = '/docs/404.html'
    const res = await c.env.ASSETS.fetch(new Request(u.toString(), { headers: c.req.raw.headers }))
    return new Response(res.body, { status: 404, headers: res.headers })
  }

  // 其余路径回退 index.html，交给前端路由
  const url = new URL(c.req.url)
  url.pathname = '/index.html'
  return c.env.ASSETS.fetch(new Request(url.toString(), { headers: c.req.raw.headers }))
})`
</script>

<template>
  <header class="repo-hero">
    <div class="container">
      <div class="repo-en">SOURCE · 这个站是怎么搭的</div>
      <h1>从第一行代码到上线，<span class="accent">都在这儿</span></h1>
      <p class="repo-lead">
        一个 Vue 3 + Cloudflare Workers 的个人站，前端、后端、数据库、文档站都在同一个仓库里。
        下面是它的结构、技术选型和几段核心代码 —— 不用打开 GitHub 也能把它读完。
      </p>
      <div class="repo-stats">
        <div class="stat-card"><div class="stat-num">25</div><div class="stat-label">接口</div></div>
        <div class="stat-card"><div class="stat-num">13</div><div class="stat-label">篇笔记</div></div>
        <div class="stat-card"><div class="stat-num">2</div><div class="stat-label">个仓库</div></div>
      </div>
    </div>
  </header>

  <section class="container section">
    <div class="section-head"><h2>仓库</h2></div>
    <div class="repo-grid">
      <article v-for="r in repos" :key="r.name" class="repo-card">
        <div class="repo-card-head">
          <span class="repo-label">{{ r.label }}</span>
          <span class="repo-name">{{ r.name }}</span>
        </div>
        <p class="repo-desc">{{ r.desc }}</p>
        <div class="repo-tags">
          <span v-for="t in r.tags" :key="t" class="chip">{{ t }}</span>
        </div>
        <div class="repo-meta">
          <span v-for="(s, i) in r.stats" :key="i">{{ s }}<span v-if="i < r.stats.length - 1"> · </span></span>
        </div>
        <div class="repo-actions">
          <a :href="r.url" target="_blank" rel="noopener" class="btn btn-primary">在 GitHub 查看 ↗</a>
          <!-- 文档站是独立静态站，必须整页跳转；用 router-link 会变成 #/docs/ 导致空白页 -->
          <a v-if="r.extra" :href="r.extra.href" class="btn btn-ghost">{{ r.extra.text }} →</a>
        </div>
      </article>
    </div>
    <p class="repo-note">
      提示：<code>github.com</code> 在国内经常连不上，这也是我把内容搬到这个页面上的原因。打不开不影响阅读，这里的信息足够了。
    </p>
  </section>

  <section class="container section">
    <div class="section-head"><h2>技术栈</h2></div>
    <div class="stack-chips">
      <span v-for="s in stack" :key="s" class="chip chip-cat">{{ s }}</span>
    </div>
  </section>

  <section class="container section">
    <div class="section-head"><h2>目录结构</h2></div>
    <pre class="code-block"><code>{{ tree }}</code></pre>
  </section>

  <section class="container section">
    <div class="section-head"><h2>几段核心代码</h2></div>

    <div class="code-item">
      <div class="code-title">密码哈希 · Web Crypto 替代 node:crypto</div>
      <pre class="code-block"><code>{{ snippetPassword }}</code></pre>
    </div>

    <div class="code-item">
      <div class="code-title">JWT 签发 · 不引第三方库，手写 HS256</div>
      <pre class="code-block"><code>{{ snippetJwt }}</code></pre>
    </div>

    <div class="code-item">
      <div class="code-title">SPA 回退 · 深链刷新不 404</div>
      <pre class="code-block"><code>{{ snippetFallback }}</code></pre>
    </div>
  </section>

  <section class="container section">
    <div class="section-head"><h2>怎么部署</h2></div>
    <pre class="code-block"><code>npm run build        # 主站 + 文档站一起构建
npx wrangler deploy  # 推到 Cloudflare，全球边缘节点生效</code></pre>
    <p class="repo-note">
      没有服务器、没有容器、没有 SSL 证书要续期。改完代码跑上面两行，几十秒后全网生效。
    </p>
    <div class="repo-cta">
      <a href="https://github.com/xjx228/personal-site-fullstack" target="_blank" rel="noopener" class="btn btn-primary">去 GitHub 看源码 ↗</a>
      <router-link to="/" class="btn btn-ghost">返回首页</router-link>
      <router-link to="/guestbook" class="btn btn-ghost">留言聊聊</router-link>
    </div>
  </section>
</template>

<style scoped>
.repo-hero { padding: 4rem 0 2.2rem; text-align: center; }
.repo-en {
  font-size: .66rem; letter-spacing: .44em; color: var(--accent-1);
  text-transform: uppercase; text-indent: .44em; margin-bottom: 1.2rem;
}
.repo-hero h1 {
  font-family: var(--font-display); font-weight: 400;
  font-size: clamp(1.8rem, 4.4vw, 2.6rem); letter-spacing: .01em; line-height: 1.2;
}
.repo-lead {
  color: var(--text-2); max-width: 640px; margin: 1rem auto 0;
  font-size: .92rem; letter-spacing: .01em; line-height: 1.9;
}
.repo-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; max-width: 560px; margin: 2.2rem auto 0; }

.repo-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1.1rem; }
.repo-card {
  background: var(--card); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 1.4rem;
  box-shadow: var(--shadow); display: flex; flex-direction: column; gap: .75rem;
  position: relative; overflow: hidden;
  transition: transform .3s cubic-bezier(.22,1,.36,1), border-color .3s, box-shadow .3s;
}
.repo-card:hover {
  transform: translateY(-4px); border-color: rgba(137,170,204,.4);
  box-shadow: var(--shadow-lg), 0 0 40px -20px rgba(137,170,204,.25);
}
.repo-card-head { display: flex; align-items: baseline; gap: .6rem; flex-wrap: wrap; }
.repo-label {
  font-size: .68rem; color: var(--accent-1); letter-spacing: .08em;
  border: 1px solid rgba(137,170,204,.35); border-radius: 999px; padding: .1rem .6rem;
}
.repo-name { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .9rem; color: var(--text); }
.repo-desc { color: var(--text-2); font-size: .86rem; line-height: 1.8; }
.repo-tags { display: flex; flex-wrap: wrap; gap: .35rem; }
.repo-meta { color: var(--text-3); font-size: .76rem; letter-spacing: .02em; }
.repo-actions { display: flex; gap: .5rem; flex-wrap: wrap; margin-top: auto; padding-top: .5rem; }
.repo-actions .btn { padding: .45rem .95rem; font-size: .82rem; }

.repo-note { color: var(--text-2); font-size: .82rem; line-height: 1.8; margin-top: .9rem; }
.repo-note code {
  font-family: ui-monospace, Menlo, Consolas, monospace;
  background: var(--bg-2); border-radius: 6px; padding: .1rem .4rem; color: var(--accent-1);
}

.stack-chips { display: flex; flex-wrap: wrap; gap: .5rem; }

.code-item { margin-bottom: 1.2rem; }
.code-title {
  font-size: .8rem; color: var(--text-2); letter-spacing: .04em; margin-bottom: .4rem;
  padding-left: .65rem; border-left: 2px solid var(--accent-1);
}
.code-block {
  background: #0b0b0e; color: #c7d2e0; border: 1px solid var(--border);
  border-radius: 16px; padding: 1.05rem 1.15rem; overflow-x: auto;
  font-size: .8rem; line-height: 1.75;
  font-family: ui-monospace, Menlo, Consolas, monospace; letter-spacing: 0;
  box-shadow: var(--shadow);
}
.code-block code { white-space: pre; }

.repo-cta { display: flex; gap: .6rem; flex-wrap: wrap; margin-top: 1.4rem; }

@media (max-width: 640px) {
  .repo-hero { padding: 2.6rem 0 1.6rem; }
  .repo-en { font-size: .54rem; letter-spacing: .3em; }
  .repo-lead { font-size: .86rem; }
  .repo-stats { grid-template-columns: 1fr; gap: .6rem; }
  .repo-grid { grid-template-columns: 1fr; }
  .code-block { font-size: .72rem; padding: .85rem; border-radius: 14px; }
}
</style>
