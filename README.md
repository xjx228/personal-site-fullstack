# 个人网站 · 全栈版

Vue 3 前端 + Cloudflare Workers 后端的个人站点：首页、收藏夹、留言板、注册登录、找回密码，以及挂在 `/docs/` 下的 LangChain 学习笔记文档站。

- **线上**：https://ahxjx.dpdns.org
- **文档站**：https://ahxjx.dpdns.org/docs/
- **备用入口**：https://xjx-site.xjx228.workers.dev（`*.workers.dev` 国内 DNS 被污染，仅作应急）

## 技术栈

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 前端 | Vue 3 + Vite + vue-router | hash 路由，构建产物由 Workers Assets 托管 |
| 后端 | Cloudflare Workers + Hono | 单 Worker，API 与静态资源同域 |
| 数据库 | Cloudflare D1 | SQLite 语法，建表幂等，冷启动自动补齐 |
| 鉴权 | Web Crypto（HS256 JWT） | 无第三方依赖；改密后旧 token 立即失效 |
| 密码 | PBKDF2 + 随机 salt | Web Crypto 原生实现 |
| 发信 | QQ SMTP over `cloudflare:sockets` | Workers 只封 25 端口，465 可直连；SPF/DKIM 由 QQ 签发，DMARC 能过 |
| 文档站 | VitePress | 正文从 `langchain_demo/docs` 同步，不在本仓库留副本 |

## 目录结构

```
worker/            Workers 后端
  index.js         Hono 路由（25 个接口）+ 静态资源与 SPA 回退
  auth.js          JWT 签发校验、PBKDF2 密码哈希
  db.js            D1 数据层，建表语句幂等
  mail.js          发信封装（SMTP 优先，Resend 兜底）
src/               Vue 前端（views / components / composables）
  views/           HomeView / BookmarksView / GuestbookView / LoginView / AccountView / ForgotPasswordView
docs-site/         VitePress 配置与同步脚本
  .vitepress/      config.mjs（base=/docs/、侧边栏、cleanUrls）、theme/（GitHub 跳转）
  scripts/         sync-docs.mjs（同步正文）、fix-headings.mjs（一次性标题修正）
  pages.mjs        中文文件名 → 英文 slug 的映射表
wrangler.toml      Worker 名、D1 绑定、Assets 目录、非机密变量
```

## 本地开发

```bash
npm install

# 方式一：只调前端（不含后端，接口会 404）
npm run dev            # http://localhost:5173

# 方式二：完整模拟 Workers（推荐）
cp .dev.vars.example .dev.vars   # 填入 JWT_SECRET 等，首次需要
npm run cf:dev         # http://localhost:8787，使用本地 D1 副本

# 文档站单独调试（改 markdown 热更新）
npm run docs:dev
```

`npm run cf:dev` 用的是 `.wrangler/state/` 下的本地 D1，**与线上数据库完全隔离**，随便写入不影响线上。

## 构建与部署

```bash
npm run build          # 先构建主站，再同步并构建文档站，产物都在 dist/
npx wrangler deploy    # 部署
```

`npm run build` = `vite build` + `build:docs`，一次产出 `dist/`（主站）与 `dist/docs/`（文档站）。

首次部署还需要：

```bash
npx wrangler d1 create personal-site     # 把返回的 database_id 填进 wrangler.toml
npx wrangler secret put JWT_SECRET
npx wrangler secret put GITHUB_TOKEN
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put RESEND_API_KEY   # 可选，不配则邮箱找回通道置灰
```

> **注意**：Worker 首次 deploy 之前执行的 `wrangler secret put` 不会报错但不生效，必须在 Worker 存在后重新上传。
>
> **代理**：GitHub / Cloudflare 操作需要代理，但必须把 `localhost,127.0.0.1,::1` 放进 `NO_PROXY`，否则 `wrangler login` 的回调会被劫持。

## 环境变量

非机密项写在 `wrangler.toml` 的 `[vars]`：

| 变量 | 说明 | 当前值 |
| --- | --- | --- |
| `ADMIN_USERNAME` | 版主用户名 | `admin` |
| `SITE_NAME` | 站点名 | `个人空间` |
| `GITHUB_OWNER` / `GITHUB_REPO` | 收藏数据所在仓库 | `xjx228` / `-` |
| `GITHUB_PATH` / `GITHUB_BRANCH` | 数据文件与分支 | `bookmarks.json` / `main` |

机密项用 `wrangler secret put`（本地开发放 `.dev.vars`，该文件已 gitignore）：

| 变量 | 必需 | 说明 |
| --- | --- | --- |
| `JWT_SECRET` | 是 | JWT 签名密钥，缺失则登录报错 |
| `GITHUB_TOKEN` | 是 | 收藏夹读写，只需目标仓库 Contents 权限 |
| `ADMIN_PASSWORD` | 否 | 仅在库中没有管理员时用于首次建号，之后不再生效 |
| `RESEND_API_KEY` | 否 | 仅在没配 SMTP 时兜底；不配且无 SMTP 则 `mail:false`，邮箱找回通道置灰 |
| `SMTP_HOST` / `SMTP_PORT` | 否 | 如 `smtp.qq.com` / `465`（465 隐式 TLS，587 走 STARTTLS） |
| `SMTP_USER` / `SMTP_PASS` | 否 | 邮箱账号 + 授权码（不是登录密码）。配了就走 SMTP，优先于 Resend |
| `MAIL_FROM` | 否 | 发件人地址，默认等于 `SMTP_USER`；可填 QQ 邮箱的英文别名 |

## 数据库

三张表，建表语句在 `worker/db.js`，幂等（`CREATE TABLE IF NOT EXISTS`），冷启动自动执行。

`users` 表除基础字段外，为找回密码预留了：

```
email                绑定邮箱（可为空）
recovery_code_hash   恢复码哈希 + salt + 生成时间
reset_code_hash      邮箱验证码哈希 + salt + 过期时间 + 尝试次数
token_version        改密后自增，使旧 JWT 立即失效
```

## API

共 25 个接口。除标注「公开」外均需 `Authorization: Bearer <token>`。

**鉴权**

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 公开 | 注册，返回 `{user, token, recoveryCode}` |
| POST | `/api/auth/login` | 公开 | 登录 |
| GET | `/api/auth/me` | 登录 | 当前用户信息 |
| POST | `/api/auth/change-password` | 登录 | 改密，旧 token 随即失效 |
| POST | `/api/auth/email` | 登录 | 绑定/修改本人邮箱 |

**找回密码**（三条通道任选其一，不必全部具备）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/auth/recovery-options?username=` | 公开，返回各通道可用状态与邮箱掩码 |
| POST | `/api/auth/recover/recovery-code` | 用恢复码换 resetToken |
| POST | `/api/auth/recover/email/send` | 发送邮箱验证码（1 分钟 1 次 / 1 小时 5 次） |
| POST | `/api/auth/recover/email/verify` | 验证码换 resetToken |
| POST | `/api/auth/recover/reset` | 用 resetToken 设置新密码 |
| POST | `/api/auth/recovery-code/regenerate` | 登录态重新生成恢复码 |
| POST | `/api/admin/users/reset-password` | 版主重置他人密码 |

**留言**

| 方法 | 路径 | 权限 |
| --- | --- | --- |
| GET | `/api/messages?page=&size=` | 公开 |
| POST | `/api/messages` | 登录 |
| PUT / DELETE | `/api/messages/:id` | 作者或版主 |
| PUT | `/api/messages/:id/pin` | 版主 |
| PUT | `/api/messages/:id/feature` | 版主 |

**动态公告**

| 方法 | 路径 | 权限 |
| --- | --- | --- |
| GET | `/api/announcements` | 公开 |
| POST / PUT / DELETE | `/api/announcements/:id` | 版主 |

**收藏夹 / 健康检查**

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/bookmarks` | 公开 | 代理读取 GitHub 上的 `bookmarks.json` |
| PUT | `/api/bookmarks` | 版主 | 写回 GitHub，**必须带 sha**，否则 422 |
| GET | `/api/health` | 公开 | 返回 `{ok, mode, mail}` |

## 文档站

正文源在另一个仓库：`C:\Users\17869\Desktop\langchain_demo\docs`（13 篇 markdown）。构建时由 `docs-site/scripts/sync-docs.mjs` 同步到 `docs-site/pages/`，该目录已 gitignore，**本仓库不留副本**，避免两份内容漂移。

改文档的流程：在 `langchain_demo` 里改 → 本项目 `npm run build` → `npx wrangler deploy`。

几个容易踩的点：

- **侧边栏必须显式列举顺序**。字符串排序会把 `2.10` 排到 `2.1` 和 `2.2` 之间。
- **`cleanUrls: true`**。Workers Assets 默认把 `/xx.html` 307 重定向到 `/xx`，不开启会导致每次站内点击多一跳。
- **「在 GitHub 查看此文档」不能靠路由反推文件名**。路由是英文 slug，仓库里是中文文件名，所以同步脚本会往每篇注入 frontmatter `githubPath`。
- **`cacheDir` 用绝对路径钉死**。默认按进程 cwd 解析，从仓库根构建会在根目录生成 `.vitepress/cache`。

## 邮件通道

发信走 **SMTP 直连**，不是邮件服务商的 HTTP API。原因很实际：

- Resend 等 ESP 一律拒绝免费域名（`dpdns.org` 这类），`POST /domains` 直接 422 `We don't allow free public domains`；子域同样被拒。
- 就算换个服务商，只要发件人写成 `xxx@qq.com`，SPF 对不上（QQ 的 SPF 里没有对方 IP）、DKIM 也只有 QQ 能签，DMARC 必然 fail。qq.com 的策略是 `p=quarantine`，等于直接进垃圾箱。**任何第三方 ESP 都救不了免费邮箱发件人。**
- 只有让信从邮箱自己的服务器发出才能通过验证：QQ 的 SMTP 服务器发信，SPF 天然对齐、DKIM 由 QQ 签名。

Workers 以前确实发不了 SMTP，但 `cloudflare:sockets` 现在支持出站 TCP，只封 25 端口，465/587 都能连。`worker-mailer` 就是基于它写的 SMTP 客户端，需要在 `wrangler.toml` 打开 `nodejs_compat`。

配置四项即可：`SMTP_HOST=smtp.qq.com`、`SMTP_PORT=465`、`SMTP_USER`、`SMTP_PASS`（QQ 邮箱设置里生成的授权码）。

注意：

- 发件人显示的就是你的邮箱地址（可在 QQ 邮箱设置英文别名后填进 `MAIL_FROM` 遮掉 QQ 号）
- QQ 个人邮箱 SMTP 有每日发信量上限，个人站足够；触发风控时会在返回里看到 535/550
- Resend 仍保留为兜底：删掉 `SMTP_*` 就自动切回 HTTP API

## 安全说明

- 密码 PBKDF2 哈希 + 随机 salt，不存明文
- 改密后 `token_version` 自增，旧 JWT 立即 401
- GitHub token 只存在服务端（secret），前端不接触
- SQL 全部参数化，前端 Vue 默认转义
- 收藏夹写入必须带 sha，避免并发覆盖
- ⚠️ 版主初始密码为弱默认值，站点公开后应在「账号设置」改掉
- ⚠️ `POST /api/messages` 目前无频率限制，公开运营前建议补 IP 限流
