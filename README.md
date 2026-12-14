# 个人网站 · 全栈版（含留言板 + 注册登录 + 动态公告）

在 Vue 前端基础上新增完整的**留言板系统**：注册/登录、留言 CRUD、版主管理（置顶/精华/编辑/删除）、最新动态公告。

## 技术栈
- **前端**：Vue 3 + Vite + vue-router（构建为静态 dist 由后端托管）
- **后端**：Node.js + Express（REST API + 静态托管 dist）
- **数据库**：SQLite（Node 22 内置 `node:sqlite`，零原生依赖）
- **鉴权**：JWT（HMAC-SHA256，Node 内置 crypto 实现，零依赖）
- **密码**：scrypt 哈希 + 随机 salt（零依赖，安全）

## 数据库表结构

```sql
-- 用户（含版主）
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,        -- 登录名
  password_hash TEXT NOT NULL,          -- scrypt 哈希
  password_salt TEXT NOT NULL,          -- 随机盐
  nickname TEXT NOT NULL DEFAULT '',    -- 显示昵称
  role TEXT NOT NULL DEFAULT 'user',    -- user | admin
  created_at TEXT NOT NULL
);

-- 留言
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,             -- 作者 id
  username TEXT NOT NULL,               -- 作者昵称（冗余便于显示）
  content TEXT NOT NULL,                -- 留言内容
  is_pin INTEGER NOT NULL DEFAULT 0,    -- 置顶
  is_feature INTEGER NOT NULL DEFAULT 0,-- 精华
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 动态公告（版主发布）
CREATE TABLE announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

## 版主账号
- **用户名**：`admin`（可用 `ADMIN_USERNAME` 覆盖）
- **密码**：由环境变量 `ADMIN_PASSWORD` 指定，首次启动时写入数据库；未设置时使用内置默认值
- **部署后请尽快登录并修改**

## 本地运行

要求 Node.js ≥ 22.5（内置 SQLite）

```bash
cd fullstack
npm install
npm run build          # 构建前端到 dist/
npm start              # 启动后端（默认 3000 端口）
# 浏览器打开 http://localhost:3000
```

环境变量：

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `PORT` | 服务端口 | `3000` |
| `DATA_DIR` | SQLite 目录 | `./data` |
| `JWT_SECRET` | JWT 签名密钥 | dev 默认值（生产必改） |
| `ADMIN_USERNAME` | 版主用户名 | `admin` |
| `ADMIN_PASSWORD` | 版主密码 | 内置默认值，生产必改 |
| `GITHUB_TOKEN` | GitHub PAT，用于收藏夹读写（服务端使用，不下发前端） | 无 |
| `GITHUB_OWNER` / `GITHUB_REPO` | 收藏数据所在仓库 | `xjx228` / `-` |
| `GITHUB_PATH` / `GITHUB_BRANCH` | 数据文件路径与分支 | `bookmarks.json` / `main` |
| `SMTP_HOST` / `SMTP_PORT` | 邮件服务器（找回密码用） | `smtp.qq.com` / `465` |
| `SMTP_USER` / `SMTP_PASS` | 发信邮箱与授权码 | 无（未配置则邮箱找回不可用） |

## REST API

### 鉴权
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 公开 | 注册 `{username, password, nickname}` → `{user, token}` |
| POST | `/api/auth/login` | 公开 | 登录 `{username, password}` → `{user, token}` |
| GET | `/api/auth/me` | 登录 | 获取当前用户信息 |

### 留言
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/messages?page=&size=` | 公开 | 留言列表（置顶在前、id 倒序、分页） |
| POST | `/api/messages` | 登录 | 发表留言 `{content}` |
| PUT | `/api/messages/:id` | 作者或版主 | 编辑留言 `{content}` |
| DELETE | `/api/messages/:id` | 作者或版主 | 删除留言 |
| PUT | `/api/messages/:id/pin` | 版主 | 置顶/取消 `{pin:bool}` |
| PUT | `/api/messages/:id/feature` | 版主 | 精华/取消 `{feature:bool}` |

### 动态公告
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/announcements` | 公开 | 动态列表（倒序） |
| POST | `/api/announcements` | 版主 | 发布动态 `{title, content}` |
| PUT | `/api/announcements/:id` | 版主 | 编辑动态 |
| DELETE | `/api/announcements/:id` | 版主 | 删除动态 |

> 所有需鉴权接口请带请求头 `Authorization: Bearer <token>`（登录/注册返回的 token）

## 权限与安全
- ✅ 密码 scrypt 哈希 + 随机 salt（不存明文）
- ✅ JWT token，7 天有效期，HMAC 签名防伪造
- ✅ 留言编辑/删除：作者本人 或 版主（双重校验）
- ✅ 置顶/精华/动态：仅版主
- ✅ SQL 参数化（防注入）
- ✅ 前端 Vue 默认转义（防 XSS）
- ⚠️ 生产环境务必修改 `JWT_SECRET` 和版主密码

## 部署到 Render（免费 PaaS，一键 Blueprint）

仓库根目录已内置 `render.yaml`（Render Blueprint），会自动完成以下配置：

- **免费层**（512MB RAM，15 分钟无访问休眠、冷启动 30-60s）
- **Node 24**（`node:sqlite` 免 flag 运行）
- **持久磁盘** 1GB 挂载到 `/var/data`（SQLite 数据不再随部署丢失，费用约 ¥1.8/月）
- **自动生成** `JWT_SECRET` 与版主密码（部署后到 Dashboard → Environment 查看）

操作步骤：

1. 把代码推到 GitHub（本仓库已关联 `xjx228/personal-site-fullstack`）
2. 打开 [render.com](https://render.com) → 注册/登录（可用 GitHub 账号）
3. 点击 **New +** → **Blueprint** → 选择 `personal-site-fullstack` 仓库
4. 确认服务名/计划（保持 Free）→ **Apply**，等待构建部署（约 3-5 分钟）
5. 部署完成后打开 `https://personal-site.onrender.com`，用版主账号登录
6. 版主账号：用户名 `admin`，密码在 **Dashboard → 服务 → Environment** 里查看（`ADMIN_PASSWORD`）

> 注意：免费实例冷启动需要 30-60 秒，第一次访问会稍慢；`JWT_SECRET` 和 `ADMIN_PASSWORD`
> 由 Render 自动生成强随机值，无需手动设置。如需手动指定，在 Environment 里覆盖即可。

### 数据备份
SQLite 数据位于持久磁盘 `/var/data/site.db`，可用 Render Dashboard 的 Shell 执行：
```bash
cp /var/data/site.db /var/data/backup-$(date +%F).db
```
