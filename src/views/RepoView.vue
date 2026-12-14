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
│  └─ mail.js        Resend 发信（Workers 无 TCP，不能用 SMTP）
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
.repo-hero { padding: 3.4rem 0 2rem; text-align: center; }
.repo-en {
  font-size: .7rem; letter-spacing: .5em; color: var(--cyan);
  text-transform: uppercase; text-indent: .5em; margin-bottom: 1.1rem;
}
.repo-hero h1 {
  font-family: var(--serif); font-weight: 700;
  font-size: clamp(1.5rem, 3.8vw, 2.1rem); letter-spacing: .08em; line-height: 1.35;
}
.repo-lead {
  color: var(--text-2); max-width: 680px; margin: 1rem auto 0;
  font-size: .96rem; letter-spacing: .03em; line-height: 1.85;
}
.repo-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; max-width: 560px; margin: 2rem auto 0; }

.repo-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1.1rem; }
.repo-card {
  background: var(--card); border: 1px solid var(--border); padding: 1.3rem;
  box-shadow: var(--shadow); display: flex; flex-direction: column; gap: .7rem;
  position: relative; overflow: hidden; transition: transform .2s, border-color .2s, box-shadow .2s;
}
.repo-card::before {
  content: ''; position: absolute; top: 0; left: 0; width: 3px; height: 100%;
  background: linear-gradient(var(--gold), var(--cyan), transparent); opacity: .8;
}
.repo-card:hover { transform: translateY(-3px); border-color: rgba(14,155,176,.4); box-shadow: var(--shadow-lg); }
.repo-card-head { display: flex; align-items: baseline; gap: .6rem; flex-wrap: wrap; }
.repo-label { font-size: .72rem; color: var(--gold); letter-spacing: .12em; border: 1px solid rgba(184,134,11,.35); padding: .1rem .5rem; }
.repo-name { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .92rem; color: var(--text); }
.repo-desc { color: var(--text-2); font-size: .89rem; line-height: 1.7; }
.repo-tags { display: flex; flex-wrap: wrap; gap: .35rem; }
.repo-meta { color: var(--text-3); font-size: .78rem; letter-spacing: .04em; }
.repo-actions { display: flex; gap: .5rem; flex-wrap: wrap; margin-top: auto; padding-top: .5rem; }
.repo-actions .btn { padding: .45rem .95rem; font-size: .85rem; }

.repo-note { color: var(--text-2); font-size: .84rem; line-height: 1.75; margin-top: .9rem; }
.repo-note code { font-family: ui-monospace, Menlo, Consolas, monospace; background: var(--bg-2); padding: .1rem .35rem; color: var(--cyan-2); }

.stack-chips { display: flex; flex-wrap: wrap; gap: .5rem; }

.code-item { margin-bottom: 1.1rem; }
.code-title {
  font-size: .82rem; color: var(--text-2); letter-spacing: .06em; margin-bottom: .35rem;
  padding-left: .6rem; border-left: 2px solid var(--gold);
}
.code-block {
  background: #1e2434; color: #d8dee9; border: 1px solid #2c3448;
  padding: 1rem 1.1rem; overflow-x: auto; font-size: .8rem; line-height: 1.7;
  font-family: ui-monospace, Menlo, Consolas, monospace; letter-spacing: 0;
  box-shadow: var(--shadow);
}
.code-block code { white-space: pre; }

.repo-cta { display: flex; gap: .6rem; flex-wrap: wrap; margin-top: 1.4rem; }

@media (max-width: 640px) {
  .repo-hero { padding: 2.2rem 0 1.4rem; }
  .repo-en { font-size: .56rem; letter-spacing: .3em; }
  .repo-lead { font-size: .9rem; }
  .repo-stats { grid-template-columns: 1fr; gap: .6rem; }
  .repo-grid { grid-template-columns: 1fr; }
  .code-block { font-size: .72rem; padding: .8rem; }
}
</style>
