<script setup>
import { inject, ref, onMounted, onUnmounted } from 'vue'
import day from '../assets/rooftop-day.webp'
import night from '../assets/rooftop.webp'

const light = inject('light')

const sky = ref(null)
const playing = ref(!matchMedia('(prefers-reduced-motion: reduce)').matches)
let canvas, ctx, observer
// 动画坐标沿用原画尺寸，杯口和星空随图片一起缩放。
let t=0, last=0, frame=0, next=.65, meteor=null
const stars=[[840,310,6], [988,187,5], [1086,345,7], [1180,241,4], [1290,281,6], [893,220,3], [1594,154,5], [1789,206,7], [1730,315,4], [700,154,5], [1154,117,3]]
function draw(){
  ctx.clearRect(0,0,1921,819)
  ctx.lineCap='round'
  ctx.fillStyle='#ffefcb'
  stars.forEach(([x, y, r], i)=>{
    const pulse=(.5+.5*Math.sin(t*(1.4+i%3*.57)+i*8))**3
    ctx.globalAlpha=.25+.7*pulse
    ctx.beginPath()
    ctx.arc(x, y,1.6+pulse,0, Math.PI*2)
    ctx.fill()
    if(pulse>.35){
      ctx.save(); ctx.translate(x, y); ctx.rotate(.14); ctx.scale(r*pulse, r*pulse)
      ctx.beginPath(); ctx.moveTo(0, -1.6); ctx.quadraticCurveTo(.1, -.1,1,0); ctx.quadraticCurveTo(.1, .1,0,1.6); ctx.quadraticCurveTo(-.1, .1, -1,0); ctx.quadraticCurveTo(-.1, -.1,0, -1.6); ctx.fill(); ctx.restore()
    }
  })
  for(let k=0; k<3; k++){
    const a=(t*.32+k/3)%1
    ctx.globalAlpha=.56*Math.sin(a*Math.PI)
    ctx.lineWidth=3+4*a
    ctx.strokeStyle='#fff3de'
    ctx.beginPath()
    for(let j=0; j<=20; j++){
      const h=a*86+j*(1.2+a)
      ctx.lineTo(1646+(5+h*.1)*Math.sin(h/13-t*2+k)-.12*h,575-h)
    }
    ctx.stroke()
  }
  if(t>=next){meteor={start:t, x:1280, y:154}; next=t+7}
  if(meteor){
    const f=(t-meteor.start)/1.15
    if(f<1){
      const x=meteor.x-445*f, y=meteor.y+177*f+10*f*f, d=190*Math.sin(Math.PI*f)
      const tail=ctx.createLinearGradient(x, y, x+d, y-.42*d)
      tail.addColorStop(0, '#ffeed3'); tail.addColorStop(1, '#ffe8c300')
      ctx.globalAlpha=Math.min(1,6*f,3*(1-f))
      ctx.fillStyle=tail; ctx.beginPath(); ctx.moveTo(x-1, y-2); ctx.lineTo(x+d, y-.42*d); ctx.lineTo(x+1, y+2); ctx.fill()
      ctx.fillStyle='#fff7e4'; ctx.beginPath(); ctx.arc(x, y,4,0, Math.PI*2); ctx.fill()
    }else meteor=null
  }
  ctx.globalAlpha=1
}
function tick(now){
  if(last)t+=Math.min(60, now-last)/1000
  last=now; draw(); frame=requestAnimationFrame(tick)
}

onMounted(() => {
  canvas = sky.value.querySelector('canvas')
  ctx = canvas.getContext('2d')
  observer = new ResizeObserver(() => {
    canvas.width = Math.round(sky.value.clientWidth * devicePixelRatio)
    canvas.height = Math.round(sky.value.clientHeight * devicePixelRatio)
    ctx.setTransform(canvas.width/1921, 0, 0, canvas.height/819, 0, 0)
    draw()
  })
  observer.observe(sky.value)
  if (playing.value) frame = requestAnimationFrame(tick)
})

onUnmounted(() => {
  observer.disconnect()
  cancelAnimationFrame(frame)
})

function toggle() {
  playing.value = !playing.value
  last = 0
  if (playing.value) frame = requestAnimationFrame(tick)
  else cancelAnimationFrame(frame)
}

function shoot(e) {
  const box = sky.value.getBoundingClientRect()
  const x = e.detail ? Math.min(1360, Math.max(1000, (e.clientX-box.left)*1921/box.width+200)) : 1290
  meteor = { x, y: 145 + Math.random()*38, start: t }
  next = t + 7
  if (!playing.value) toggle()
}
</script>

<template>
  <button ref="sky" class="sky" aria-label="让一颗流星划过天台" @click="shoot">
    <img :src="light ? day : night" alt="小心坐在天台上仰望天空" width="1921" height="819" fetchpriority="high">
    <canvas aria-hidden="true"></canvas>
  </button>
  <button class="motion" :aria-label="playing ? '暂停动画' : '播放动画'" @click="toggle">
    <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor">
      <path :d="playing ? 'M4 3h2.5v10H4zm5.5 0H12v10H9.5z' : 'M4 2L14 8L4 14Z'" />
    </svg>
  </button>
</template>
