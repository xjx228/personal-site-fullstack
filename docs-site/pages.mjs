/**
 * 文档页面映射表 —— 同步脚本与 VitePress 配置共用，避免两处各写一份导致漂移。
 *
 * file  : langchain_demo/docs 下的原始文件名（含中文与空格，必须精确匹配）
 * slug  : 构建后的 URL 片段，用英文避免地址栏出现百分号编码
 * title : 侧边栏与页面标题
 * group : 侧边栏分组归属
 *
 * 顺序即侧边栏顺序。之所以显式列举而不用自动扫描，是因为 2.10 按字符串排序会
 * 排到 2.1 和 2.2 之间（"2.1" < "2.10" < "2.2"），必须手工固定。
 */

export const REPO = 'https://github.com/xjx228/langchain_demo'
export const SOURCE_DOCS_DIR = 'C:/Users/17869/Desktop/langchain_demo/docs'

export const GROUPS = [
  { key: 'basic', label: '基础概念' },
  { key: 'modelio', label: 'Model IO 与核心组件' },
  { key: 'advanced', label: '进阶' },
]

export const PAGES = [
  { file: '1 专有名词介绍.md',                      slug: '01-terms',           title: '1 专有名词介绍',                 group: 'basic' },
  { file: '2  langchain的基本介绍.md',              slug: '02-langchain',       title: '2 LangChain 基本介绍',           group: 'basic' },

  { file: '2.1 Model IO-HelloWorld.md',             slug: '02-1-helloworld',    title: '2.1 HelloWorld',                 group: 'modelio' },
  { file: '2.2 Model IO-Message消息.md',             slug: '02-2-message',       title: '2.2 Message 消息',               group: 'modelio' },
  { file: '2.3 Model IO-提示词模板和输出解析器.md',  slug: '02-3-prompt',        title: '2.3 提示词模板和输出解析器',     group: 'modelio' },
  { file: '2.4 Model IO-调用本地大模型.md',          slug: '02-4-local-llm',     title: '2.4 调用本地大模型',             group: 'modelio' },
  { file: '2.5 chain-基本介绍.md',                   slug: '02-5-chain',         title: '2.5 Chain 链',                   group: 'modelio' },
  { file: '2.6Memory-基本介绍.md',                   slug: '02-6-memory',        title: '2.6 Memory 记忆',                group: 'modelio' },
  { file: '2.7 Agent-基本介绍.md',                   slug: '02-7-agent',         title: '2.7 Agent',                      group: 'modelio' },
  { file: '2.8 Tools和MCP的区别.md',                 slug: '02-8-tools-mcp',     title: '2.8 Tools 和 MCP 的区别',        group: 'modelio' },
  { file: '2.9 RAG-基本介绍.md',                     slug: '02-9-rag',           title: '2.9 RAG',                        group: 'modelio' },
  { file: '2.10 测试知识问答助手.md',                slug: '02-10-qa',           title: '2.10 软件测试 AI 问答助手',      group: 'modelio' },

  { file: '3.1 SKILL总体介绍.md',                    slug: '03-1-skill',         title: '3.1 SKILL 总体介绍',             group: 'advanced' },
]

/** 生成 VitePress 的 rewrites：原始中文文件名 -> 英文 slug */
export function buildRewrites() {
  /** @type {Record<string, string>} */
  const map = {}
  for (const p of PAGES) map[p.file] = `${p.slug}.md`
  return map
}

/** 生成侧边栏数组，按 GROUPS 分组、组内按 PAGES 顺序 */
export function buildSidebar() {
  return GROUPS.map((g) => ({
    text: g.label,
    collapsed: false,
    items: PAGES.filter((p) => p.group === g.key).map((p) => ({
      text: p.title,
      link: `/${p.slug}`,
    })),
  }))
}
