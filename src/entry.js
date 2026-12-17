// 首页只加载像素地图，其他地址沿用 Vue 的 hash 路由。
const onMap = () => !location.hash || /^#\/(?:[?#]|$)/.test(location.hash)
const progress = document.querySelector('#boot progress')
progress.value = 2

async function start() {
  if (onMap()) {
    window.addEventListener('hashchange', () => {
      if (!onMap()) location.reload()
    })
    const { mountMap } = await import('./map.js')
    mountMap()
  } else {
    const { router } = await import('./main.js')
    await router.isReady()
  }
  progress.value = 3
  requestAnimationFrame(window.finishBoot)
}

start().catch(error => {
  console.error(error)
  window.failBoot()
})
