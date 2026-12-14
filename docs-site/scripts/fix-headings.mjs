/**
 * 一次性修正 langchain_demo/docs 下 13 篇笔记的一级标题编号。
 *
 * 背景：这批文档经历过一次重新编号——文件名改成了连续的 1 / 2 / 2.1~2.10 / 3.1，
 * 但正文里的一级标题还停留在旧编号（2.2.1、2.3、2.4…），其中 2.8 和 2.9 标题都写成
 * "# 2.6"，编号重复。这里以文件名为准统一标题，保证侧边栏与正文一致。
 *
 * 用法：node docs-site/scripts/fix-headings.mjs
 * 幂等：重复运行不会产生副作用。
 */
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const DOCS_DIR = 'C:/Users/17869/Desktop/langchain_demo/docs'

/** 文件名 -> 期望的一级标题 */
const TITLES = {
  '1 专有名词介绍.md': '1 专有名词介绍',
  '2  langchain的基本介绍.md': '2 LangChain 基本介绍',
  '2.1 Model IO-HelloWorld.md': '2.1 HelloWorld',
  '2.2 Model IO-Message消息.md': '2.2 Message 消息',
  '2.3 Model IO-提示词模板和输出解析器.md': '2.3 提示词模板和输出解析器',
  '2.4 Model IO-调用本地大模型.md': '2.4 调用本地大模型',
  '2.5 chain-基本介绍.md': '2.5 Chain 链',
  '2.6Memory-基本介绍.md': '2.6 Memory 记忆',
  '2.7 Agent-基本介绍.md': '2.7 Agent',
  '2.8 Tools和MCP的区别.md': '2.8 Tools 和 MCP 的区别',
  '2.9 RAG-基本介绍.md': '2.9 RAG',
  '2.10 测试知识问答助手.md': '2.10 软件测试 AI 问答助手',
  '3.1 SKILL总体介绍.md': '3.1 SKILL 总体介绍',
}

let changed = 0
let skipped = 0

for (const [file, title] of Object.entries(TITLES)) {
  const full = join(DOCS_DIR, file)
  const raw = await readFile(full, 'utf8')
  const lines = raw.split(/\r?\n/)

  const idx = lines.findIndex((l) => l.trimStart().startsWith('# '))
  if (idx === -1) {
    console.log(`跳过（无一级标题）：${file}`)
    skipped++
    continue
  }

  const want = `# ${title}`
  const have = lines[idx].trimEnd()
  if (have === want) {
    skipped++
    continue
  }

  console.log(`${file}`)
  console.log(`  旧: ${JSON.stringify(have)}`)
  console.log(`  新: ${JSON.stringify(want)}`)

  lines[idx] = want
  await writeFile(full, lines.join('\n'), 'utf8')
  changed++
}

console.log(`\n完成：改写 ${changed} 篇，无需改动 ${skipped} 篇`)
