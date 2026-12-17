import template from '../pixel-preview/index.html?raw'
import '../pixel-preview/game.css'
import '../pixel-preview/game.js'

export function mountMap() {
  const page = new DOMParser().parseFromString(template, 'text/html')
  const world = page.querySelector('#world')
  document.getElementById('app').replaceWith(world)
  world.hidden = false
  window.startWorld()
}
