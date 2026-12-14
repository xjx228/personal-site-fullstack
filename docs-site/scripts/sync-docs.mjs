/**
 * 同步 langchain_demo/docs 下的 markdown 到 docs-site/pages。
 *
 * 为什么不在本仓库提交一份副本：文档的真实来源是 langchain_demo 仓库，
 * 提交副本会让同一份内容存在两份、逐渐漂移。这里每次构建前从源目录拉取，
 * pages/ 目录已被 .gitignore 排除。
 *
 * 用法：node docs-site/scripts/sync-docs.mjs
 */
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import { PAGES, GROUPS, SOURCE_DOCS_DIR, REPO } from '../pages.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const PAGES_DIR = join(HERE, '..', 'pages')

async function main() {
  if (!existsSync(SOURCE_DOCS_DIR)) {
    console.error(`源文档目录不存在：${SOURCE_DOCS_DIR}`)
    console.error('请先确认 langchain_demo 已克隆到桌面，或在 docs-site/pages.mjs 里改 SOURCE_DOCS_DIR')
    process.exit(1)
  }

  await rm(PAGES_DIR, { recursive: true, force: true })
  await mkdir(PAGES_DIR, { recursive: true })

  let copied = 0
  const missing = []

  for (const p of PAGES) {
    const src = join(SOURCE_DOCS_DIR, p.file)
    if (!existsSync(src)) {
      missing.push(p.file)
      continue
    }

    let md = await readFile(src, 'utf8')

    // 注入 frontmatter：标题用于浏览器标签页，githubPath 供「在 GitHub 查看」使用
    const front = [
      '---',
      `title: ${JSON.stringify(p.title)}`,
      `githubPath: ${JSON.stringify(`docs/${p.file}`)}`,
      '---',
      '',
    ].join('\n')

    await writeFile(join(PAGES_DIR, `${p.slug}.md`), front + md, 'utf8')
    copied++
  }

  if (missing.length) {
    console.error('以下文件在源目录中不存在：')
    for (const m of missing) console.error('  - ' + m)
    process.exit(1)
  }

  // 生成首页
  await writeFile(join(PAGES_DIR, 'index.md'), renderIndex(), 'utf8')

  console.log(`同步完成：${copied} 篇正文 + 1 个首页`)
  console.log(`源目录：${SOURCE_DOCS_DIR}`)
  console.log(`目标目录：${PAGES_DIR}`)
}

function renderIndex() {
  const lines = [
    '---',
    'layout: home',
    '',
    'hero:',
    '  name: LangChain 学习笔记',
    '  text: 从 Model IO 到 Agent 与 RAG',
    '  tagline: 边学边记的实践笔记，配套可运行代码，源码托管在 GitHub',
    '  actions:',
    '    - theme: brand',
    '      text: 开始阅读',
    '      link: /01-terms',
    '    - theme: alt',
    '      text: 在 GitHub 查看仓库',
    `      link: ${REPO}`,
    '',
    'features:',
  ]

  for (const g of GROUPS) {
    const items = PAGES.filter((p) => p.group === g.key)
    lines.push(`  - title: ${JSON.stringify(g.label)}`)
    lines.push(`    details: ${JSON.stringify(items.map((i) => i.title).join(' · '))}`)
    lines.push('')
  }

  // 章节清单表
  lines.push('---', '')
  lines.push('## 全部章节', '')
  for (const g of GROUPS) {
    lines.push(`### ${g.label}`, '')
    for (const p of PAGES.filter((x) => x.group === g.key)) {
      lines.push(`- [${p.title}](/${p.slug})`)
    }
    lines.push('')
  }
  lines.push(`> 文档源文件位于 [langchain_demo](${REPO}/tree/main/docs)，每页底部可直接跳转对应源码。`, '')

  return lines.join('\n')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
