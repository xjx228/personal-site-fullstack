import DefaultTheme from 'vitepress/theme'
import { h } from 'vue'
import { useData } from 'vitepress'
import './custom.css'

const REPO_BLOB = 'https://github.com/xjx228/langchain_demo/blob/main/'

/**
 * 每篇文档底部追加「在 GitHub 查看此文档」。
 * 原始中文文件名由同步脚本写进 frontmatter.githubPath —— 不能靠页面路由反推，
 * 因为路由是英文 slug，与仓库里的真实文件名对不上。
 */
const GitHubSourceLink = {
  setup() {
    const { frontmatter } = useData()
    return () => {
      const path = frontmatter.value.githubPath
      if (!path) return null
      return h('div', { class: 'gh-source' }, [
        h(
          'a',
          {
            href: REPO_BLOB + encodeURI(path),
            target: '_blank',
            rel: 'noreferrer noopener',
          },
          ['在 GitHub 查看此文档', h('span', { class: 'gh-source-arrow' }, ' ↗')]
        ),
      ])
    }
  },
}

export default {
  extends: DefaultTheme,
  Layout() {
    return h(DefaultTheme.Layout, null, {
      'doc-footer-before': () => h(GitHubSourceLink),
    })
  },
}
