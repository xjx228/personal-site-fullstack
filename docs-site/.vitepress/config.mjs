import { defineConfig } from 'vitepress'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { buildSidebar, REPO } from '../pages.mjs'

// VitePress 的 cacheDir 默认按进程 cwd 解析，而构建是从仓库根目录发起的，
// 结果缓存会落在 <仓库根>/.vitepress/cache 而不是 docs-site 下面。
// 这里用绝对路径钉死，避免根目录凭空多出一个目录。
const HERE = dirname(fileURLToPath(import.meta.url))

// 主站地址。文档站在 base `/docs/` 下，nav 里指向主站首页的链接不能用相对路径
// （会被 base 前缀拼成 /docs/xxx），必须是绝对地址。
// 换域名时构建前设 SITE_ORIGIN 覆盖即可，不用改代码。
const SITE_ORIGIN = (process.env.SITE_ORIGIN || 'https://ahxjx.dpdns.org').replace(/\/+$/, '')

export default defineConfig({
  lang: 'zh-CN',
  title: 'LangChain 学习笔记',
  description: 'LangChain 实践笔记：Model IO、Chain、Memory、Agent、Tools/MCP、RAG 与 SKILL',

  // 挂在个人站的 /docs/ 子路径下，所有资源引用都会自动带上这个前缀
  base: '/docs/',

  // 首次从文档进入也默认亮色，保留已选的深色和跟随系统设置。
  appearance: true,
  head: [['script', {}, `try {
    const key = 'vitepress-theme-appearance'
    if (!localStorage.getItem(key)) localStorage.setItem(key, 'light')
  } catch {}`]],

  // markdown 源在 pages/（由 sync-docs.mjs 从 langchain_demo 同步，已被 gitignore）
  srcDir: './pages',

  // 依赖预构建缓存，钉到 docs-site 内部
  cacheDir: resolve(HERE, 'cache'),

  // 构建产物直接落到个人站的 dist/docs，随主站一起部署
  outDir: '../dist/docs',

  // Cloudflare Workers Assets 的 html_handling 默认会把 /xx.html 重定向到 /xx，
  // 也就是平台本身就按 clean URL 提供服务。这里跟着开 cleanUrls，站内链接直接
  // 输出无扩展名地址，省掉每次跳转的一次 307。
  cleanUrls: true,

  // 原始文件名带中文，同步脚本已直接落成英文 slug 文件名，因此不需要 rewrites。
  // 每页「在 GitHub 查看」的原始路径通过 frontmatter 的 githubPath 传给主题组件。

  markdown: {
    lineNumbers: true,
  },

  // 笔记里 http://localhost:11434 是 Ollama 的服务地址，属于正文示例而非站内链接，
  // 用 'localhostLinks' 只放行这类地址，站内真正的死链仍然会被检查出来
  ignoreDeadLinks: 'localhostLinks',

  themeConfig: {
    nav: [
      { text: '笔记首页', link: '/' },
      { text: 'GitHub 仓库', link: REPO },
      { text: '返回个人主页', link: `${SITE_ORIGIN}/` },
    ],

    sidebar: buildSidebar(),

    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: '搜索文档', buttonAriaLabel: '搜索文档' },
          modal: {
            noResultsText: '没有找到结果',
            resetButtonTitle: '清除条件',
            footer: { selectText: '选择', navigateText: '切换', closeText: '关闭' },
          },
        },
      },
    },

    outline: { label: '本页目录', level: [2, 3] },

    socialLinks: [{ icon: 'github', link: REPO }],

    docFooter: { prev: '上一篇', next: '下一篇' },
    darkModeSwitchLabel: '主题',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    sidebarMenuLabel: '目录',
    returnToTopLabel: '回到顶部',
    externalLinkIcon: true,

    footer: {
      message: '基于 VitePress 构建 · 部署于 Cloudflare',
      copyright: `文档内容 © xjx228 · <a href="${REPO}" target="_blank" rel="noreferrer">源码仓库</a>`,
    },
  },
})
