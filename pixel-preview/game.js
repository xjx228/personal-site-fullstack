window.startWorld = function startWorld() {
  const $ = selector => document.querySelector(selector)
  const field = $('#field'), rover = $('#rover'), dialog = $('dialog')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const site = location.protocol === 'file:' ? 'https://ahxjx.dpdns.org' : location.origin
  const docs = site + '/docs/'
  const rooms = [
    { name:'技术笔记', tone:'#62aeff', shade:'#3477cf', label:'#215faa', cards:[
      ['LangChain 学习笔记','从基础概念到 Agent，按章节浏览全部笔记。',docs],
      ['提示词模板与输出解析器','把输入组织成模板，再把模型回答转换成结构化数据。',docs+'02-3-prompt'],
      ['Tools 和 MCP','工具和协议各自解决什么问题？',docs+'02-8-tools-mcp'],
      ['RAG','先检索相关资料，再让模型根据资料生成回答。',docs+'02-9-rag']
    ]},
    { name:'收藏夹', tone:'#ff964c', shade:'#ea602c', label:'#b74413', cards:[
      ['我的收藏夹','按分类和标签查找收藏的网站。',site+'/#/bookmarks'],
      ['哔哩哔哩','视频与创作社区。','https://www.bilibili.com/'],
      ['LangChain','我的学习笔记和代码示例。',docs]
    ]},
    { name:'留言板', tone:'#ffcd55', shade:'#e7a234', label:'#906000', cards:[
      ['路过，留个言吧','去留言板看看大家写了什么，登录后也可以写下你的想法。',site+'/#/guestbook'],
      ['登录或注册','使用本站账号参与留言。',site+'/#/login'],
      ['账号设置','管理账号、绑定邮箱或修改密码。',site+'/#/account']
    ]},
    { name:'源码', tone:'#55cfbb', shade:'#23a293', label:'#13776e', cards:[
      ['网站是怎么搭的？','查看技术栈、目录结构和核心代码。',site+'/#/repo'],
      ['GitHub','personal-site-fullstack · Vue 3 / Hono / Cloudflare Workers','https://github.com/xjx228/personal-site-fullstack']
    ]}
  ]
  const ink = '#102443', white = '#fffefa'
  function painter(canvas) {
    const c = canvas.getContext('2d')
    c.clearRect(0,0,canvas.width,canvas.height)
    return (x,y,w,h,col) => { c.fillStyle=col; c.fillRect(x,y,w,h) }
  }
  function sprite(box, rows, x, y, palette) {
    rows.forEach((row,j) => [...row].forEach((k,i) => {
      if (palette[k]) box(x+i,y+j,1,1,palette[k])
    }))
  }
  const stamps = [
    ['##########','#........#','#.######.#','#........#','#.####...#','#........#','##########'],
    ['.##....##.','####..####','##########','##########','.########.','..######..','...####...','....##....'],
    ['###########','##.......##','#.##...##.#','#...###...#','#.........#','#.........#','###########'],
    ['..#..#..#..','.##..#..##.','##...#...##','#...#.....#','##..#....##','.##.#...##.','..#..#..#..']
  ]
  function folder(canvas,i) {
    const f=painter(canvas), {tone,shade}=rooms[i]
    f(5,30,31,2,'#526c9b40')
    f(2,5,35,24,ink); f(4,3,13,5,ink); f(17,4,2,2,ink)
    f(4,6,31,20,shade); f(5,5,11,2,tone)
    f(9,7,27,17,ink); f(11,8,23,14,white); f(11,10,23,1,'#b3cde3')
    f(1,10,35,19,ink); f(3,9,14,2,ink); f(18,11,20,18,ink)
    f(3,28,33,3,ink); f(3,11,13,2,tone); f(3,12,33,16,tone)
    f(3,12,13,1,'#ffffff9c'); f(17,13,18,1,'#ffffff8c')
    f(3,27,33,2,shade); f(34,14,2,13,shade); f(4,14,1,12,'#ffffff6e')
    sprite(f,stamps[i],14,16,{'#':ink})
  }
  const buttons=rooms.map((room,i)=>{
    const b=document.createElement('button')
    b.className='folder'
    b.style.setProperty('--tone',room.tone)
    b.style.setProperty('--label',room.label)
    b.innerHTML='<canvas width="40" height="34"></canvas><span></span>'
    b.lastChild.textContent=room.name
    folder(b.firstChild,i)
    b.onclick=()=>moveTo(points[i],i)
    field.append(b)
    return b
  })

  // The head and treads animate independently on the same pixel grid.
  const head=[
    '...........kkk..........',
    '..........koook.........',
    '..........kyook.........',
    '...........kkk..........',
    '............k...........',
    '....kkkkkkkkkkkkkkkk....',
    '...kwwwwwwwwwwwwwwwbk...',
    '..kwwbbbbbbbbbbbbbbbsk..',
    '..kwbkkkkkkkkkkkkkkbsk..',
    '.kkwbkddddddddddddkbskk.',
    'kokwbkddddddddddddkbskok',
    'kokwbkddddddddddddkbskok',
    'kokwbkddddddddddddkbskok',
    '.kkwbkddddddddddddkbskk.',
    '..ksbkkkkkkkkkkkkkkbsk..',
    '...kssssssssssssssssk...',
    '....kkkkkkkkkkkkkkkk....'
  ]
  const palette={k:ink,w:white,b:'#bddaf7',s:'#7393bc',o:'#ff7731',y:'#ffda83',d:'#09182f'}
  let lastPose=''
  function robot(t,dx,dy) {
    const moving=dx||dy
    const blink=!reduced && t%4.3>4.13
    const bob=!reduced && Math.sin(t*(moving?17:3))>0?1:0
    const tread=moving?Math.floor(t*18)%4:0
    const gaze=Math.round(dx*1.5)
    const pose=[blink,bob,tread,gaze,Math.sign(dy)].join()
    if(pose===lastPose)return
    lastPose=pose
    const f=painter($('#rover canvas'))
    f(3,30,30,2,'#34548f48')
    f(9,18,18,11,ink); f(11,19,14,7,white); f(13,21,10,4,palette.o)
    for(const x of [2,22]){
      f(x,23,12,6,ink); f(x+2,21,8,10,ink); f(x+1,22,10,8,ink)
      f(x+2,23,8,5,'#425e82')
      for(let j=tread;j<8;j+=4)f(x+2+j,23,1,5,'#99b6d7')
      f(x+2,28,8,1,'#223559')
    }
    const y=2+bob
    sprite(f,head,6+Math.sign(gaze),y,palette)
    for(const x of [13,20]) f(x+gaze,y+10+Math.sign(dy)+(blink?2:0),3,blink?1:4,'#8ff4ff')
  }

  const title=$('#title'), pen=title.getContext('2d')
  title.width=500; title.height=100
  const dots=[]
  pen.font='bold 88px "Microsoft YaHei","PingFang SC",sans-serif'
  pen.textBaseline='middle'
  Array.from('暗黑弦卷心').forEach((ch,i)=>pen.fillText(ch,5+i*100,52))
  const pixels=pen.getImageData(0,0,500,100).data
  for(let y=2;y<100;y+=5)for(let x=2;x<500;x+=5){
    if(pixels[4*(y*500+x)+3]>110)dots.push({x,y,u:x,v:y})
  }
  let pointer=null, dirty=true, color
  title.onpointermove=e=>{
    const r=title.getBoundingClientRect()
    pointer={x:500*(e.clientX-r.left)/r.width,y:100*(e.clientY-r.top)/r.height}
    dirty=true
  }
  title.onpointerleave=()=>{pointer=null;dirty=true}
  function lettering(){
    if(!dirty)return
    dirty=false
    pen.clearRect(0,0,500,100)
    for(const p of dots){
      const dx=pointer?p.x-pointer.x:0,dy=pointer?p.y-pointer.y:0
      const dist=pointer?Math.hypot(dx,dy):100
      const force=dist<60&&!reduced?(60-dist)*.55/(dist||1):0
      const x=p.x+(force?dx*force:0), y=p.y+(force?dy*force:0)
      p.u+=(x-p.u)*.22;p.v+=(y-p.v)*.22
      if(Math.abs(x-p.u)+Math.abs(y-p.v)>.1)dirty=true
      pen.fillStyle=dist<38?'#fd7936':color
      pen.fillRect(Math.round(p.u)-2,Math.round(p.v)-2,4.5,4.5)
    }
  }
  let audio, audible=false
  function tone(freq){
    if(!audible)return
    const osc=audio.createOscillator(), gain=audio.createGain(), now=audio.currentTime
    osc.type='square';osc.frequency.value=freq
    gain.gain.setValueAtTime(.035,now);gain.gain.exponentialRampToValueAtTime(.0001,now+.14)
    osc.connect(gain).connect(audio.destination);osc.start();osc.stop(now+.15)
  }
  function tools(){
    const dark=document.documentElement.classList.contains('dark')
    color=getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()
    dirty=true
    const icons=[
      dark?['.....##.....','..#..##..#..','...#....#...','....####....','...######...','##.######.##','##.######.##','...######...','....####....','...#....#...','..#..##..#..','.....##.....']:
      ['....###.....','..####......','.####....#..','.####...###.','####.....#..','####........','#####.......','######.....#','.#######..##','.##########.','..########..','....####....'],
      ['.....#......','....##......','...###..#...','..####...#..','######.#..#.','######..#.#.','######..#.#.','######.#..#.','..####...#..','...###..#...','....##......','.....#......']
    ]
    if(!audible)icons[1]=icons[1].map((s,i)=>s.slice(0,7)+(['','','','#...#','.#.#.','..#..','.#.#.','#...#'][i]||''))
    document.querySelectorAll('.tools button').forEach((b,i)=>{
      b.innerHTML='<canvas width="12" height="12"></canvas>'
      sprite(painter(b.firstChild),icons[i],0,0,{'#':color})
    })
    $('#mode').setAttribute('aria-label',dark?'切换到明亮模式':'切换到暗色模式')
    $('#sound').setAttribute('aria-label',audible?'关闭音效':'开启音效')
    $('#sound').setAttribute('aria-pressed',audible)
  }
  $('#mode').onclick=()=>{
    const mode=document.documentElement.classList.contains('dark')?'light':'dark'
    if(window.syncAppearance)window.syncAppearance(mode)
    else {
      document.documentElement.classList.toggle('dark',mode==='dark')
      try { localStorage.setItem('vitepress-theme-appearance',mode) } catch {}
    }
    tools();tone(520)
  }
  $('#sound').onclick=()=>{
    audio ||= new AudioContext()
    audio.resume();audible=!audible;tools();tone(660)
  }
  function refreshTheme(){
    if(window.syncAppearance)window.syncAppearance()
    else window.syncMode()
    tools()
  }
  window.addEventListener('storage',e=>{
    if(e.key==='vitepress-theme-appearance')refreshTheme()
  })
  window.addEventListener('pageshow',refreshTheme)
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',refreshTheme)
  tools()

  const coinIcon=$('#wallet canvas'), give=$('#give'), receipt=$('#receipt')
  sprite(painter(coinIcon),[
    '....kkkkkk....','..kkwwwwyykk..','.kwwyyyyyyyok.','.kwyoooooyyok.',
    'kwyoyyyyyoyyok','kwyoyywwyoyyok','kyyoyywwyoyyok','kyyoyywwyoyyok',
    'kyyoyywwyoyyok','kyyoyywwyoyyok','kyyoyyyyyoyook','koyyoooooyyook',
    '.koyyyyyyyook.','.kooyyyyooook.','..kkooooookk..','....kkkkkk....'
  ],0,0,{k:'#683b14',o:'#f18b16',y:'#ffcd29',w:'#fff7aa'})
  const account=$('#account')
  account.href=site+'/#/login?from=map'
  function readToken(){
    try { return location.protocol==='file:' ? '' : localStorage.getItem('bm_auth_token') || '' }
    catch { return '' }
  }
  const token=readToken()
  if(token){
    account.textContent='账号'
    account.href=site+'/#/account'
    account.title='账号设置'
  }
  const refillMs=10000
  let ready=!token, pending=0
  let balance=0, sent=0, noticeTimer
  function notice(message){
    clearTimeout(noticeTimer)
    receipt.textContent=message
    noticeTimer=setTimeout(()=>receipt.textContent='',2400)
  }
  function updateWallet(){
    $('#balance').textContent=ready ? balance : '–'
    give.disabled=!ready || pending>0
    give.title='投一枚金币给暗黑弦卷心 · 累计已投 '+sent+' 枚'
  }
  async function syncWallet(action){
    if(!token){
      if(action==='collect')balance++
      if(action==='give'){balance--;sent++}
      updateWallet()
      return true
    }
    pending++
    updateWallet()
    try {
      const res=await fetch('/api/coins',{
        method:action?'POST':'GET',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:action?JSON.stringify({action}):undefined,
        keepalive:true,signal:AbortSignal.timeout?.(15000)
      })
      if(res.status===401){
        if(readToken()===token)localStorage.removeItem('bm_auth_token')
        location.reload()
        return false
      }
      if(!res.ok)throw new Error()
      const data=await res.json()
      // 每次拾取或投币，此值都加一，防止并发请求乱序覆盖新余额。
      if(data.balance+2*data.sent>=balance+2*sent){
        balance=data.balance
        sent=data.sent
        ready=true
        account.textContent='账号'
        account.title=data.username+' · 账号设置'
        account.href=site+'/#/account'
        account.onclick=null
        if(!action||!data.accepted){
          const limit=Math.max(0,capacity-data.missing)
          while(coins.length>limit)coins.pop().el.remove()
          scatter(limit)
          nextCoin=coins.length<capacity?performance.now()+data.refillIn:0
        }
      }
      if(!data.accepted)notice(action==='give'?'金币不足':'金币还在刷新中')
      return data.accepted
    } catch {
      ready=false
      account.textContent='重试'
      account.title='重新读取账号金币'
      account.onclick=e=>{
        e.preventDefault()
        if(!pending)syncWallet()
      }
      notice('金币同步失败，请点左上角重试')
      return false
    } finally {
      pending--
      updateWallet()
    }
  }
  window.addEventListener('storage',e=>{
    if(e.key==='bm_auth_token'&&readToken()!==token)location.reload()
  })
  window.addEventListener('pageshow',e=>{
    if(e.persisted&&readToken()!==token)location.reload()
    else if(e.persisted&&token)syncWallet()
  })
  function coinAt(parent,x,y){
    const el=coinIcon.cloneNode()
    el.getContext('2d').drawImage(coinIcon,0,0)
    el.className='coin'
    el.setAttribute('aria-hidden','true')
    el.style.left=x+'px';el.style.top=y+'px'
    parent.append(el)
    return el
  }
  function fly(from,to){
    if(reduced)return
    const a=from.getBoundingClientRect(), b=to.getBoundingClientRect()
    const cx=a.left+a.width/2,cy=a.top+a.height/2
    const dx=b.left+b.width/2-cx,dy=b.top+b.height/2-cy
    const el=coinAt(document.body,cx,cy)
    el.classList.add('flying')
    el.animate([
      {transform:'scale(1)'},
      {transform:'translate('+dx*.5+'px,'+(dy*.5-32)+'px) scale(1.25)'},
      {transform:'translate('+dx+'px,'+dy+'px) scale(.65)'}
    ],{duration:430,easing:'ease-in-out'}).onfinish=()=>el.remove()
  }
  give.onclick=async()=>{
    if(!balance)return notice('开小车碰到金币就能捡起')
    if(!await syncWallet('give'))return
    fly(give,title)
    tone(880)
    notice('已投给暗黑弦卷心 · 累计 '+sent+' 枚')
  }

  const coins=[]
  let obstacles=[],nextCoin=0,capacity=0
  function scatter(limit){
    for(let tries=0;tries<100 && coins.length<limit;tries++){
      const u=36+Math.random()*(width-72),v=55+Math.random()*(height-110)
      if(Math.hypot(u-x,v-y)<size*.9)continue
      if(obstacles.some(r=>u>r.left-26&&u<r.right+26&&v>r.top-28&&v<r.bottom+26))continue
      if(coins.some(c=>Math.hypot(c.x-u,c.y-v)<size*1.25))continue
      const el=coinAt(field,u,v)
      el.style.animationDelay=-Math.random()*2+'s'
      coins.push({x:u,y:v,el})
    }
  }
  function collect(now){
    for(let i=coins.length-1;i>=0;i--){
      const c=coins[i]
      if(Math.hypot(x-c.x,y-c.y)>size*.36+8)continue
      coins.splice(i,1)
      fly(c.el,coinIcon)
      c.el.remove()
      syncWallet('collect')
      receipt.textContent=''
      tone(1046)
      if(nextCoin<=now)nextCoin=now+refillMs
    }
  }

  let roomIndex=0, card=0, blocked=-1
  const pad=n=>String(n).padStart(2,'0')
  function flip(step){
    const list=rooms[roomIndex].cards
    card=(card+step+list.length)%list.length
    const [name,desc,url]=list[card]
    $('article h2').textContent=name
    $('article p').textContent=desc
    $('article a').href=url
    $('.pager span').textContent=pad(card+1)+' / '+pad(list.length)
    if(!reduced)$('article').animate([
      {transform:'translateX('+(step*34)+'px) rotateY('+(-step*32)+'deg) scale(.92)',opacity:.5},
      {transform:'none',opacity:1}
    ],{duration:280,easing:'ease-out'})
    tone(step?580:760)
  }
  const keys=new Set()
  const stick=$('#stick')
  let pointerId=null, steerX=0, steerY=0
  function releaseStick(){
    pointerId=null
    steerX=steerY=0
    stick.firstChild.style.transform=''
  }
  function steer(e){
    if(e.pointerId!==pointerId)return
    const rect=stick.getBoundingClientRect()
    const u=e.clientX-rect.left-rect.width/2, v=e.clientY-rect.top-rect.height/2
    const length=Math.hypot(u,v), limit=rect.width*.29
    const power=Math.min(1,Math.max(0,(length-4)/(limit-4)))
    steerX=u/(length||1)*power
    steerY=v/(length||1)*power
    stick.firstChild.style.transform='translate('+steerX*limit+'px,'+steerY*limit+'px)'
  }
  stick.onpointerdown=e=>{
    if(pointerId!==null||e.button!==0)return
    pointerId=e.pointerId
    stick.setPointerCapture(pointerId)
    target=null;keys.clear()
    buttons.forEach(b=>b.classList.remove('target'))
    steer(e)
  }
  stick.onpointermove=steer
  stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{
    if(e.pointerId===pointerId)releaseStick()
  }
  function enter(i){
    blocked=roomIndex=i
    releaseStick()
    card=0;target=null;keys.clear()
    buttons.forEach(b=>b.classList.remove('target'))
    $('#room').textContent=rooms[i].name
    dialog.style.setProperty('--tone',rooms[i].tone)
    folder($('article canvas'),i)
    dialog.showModal()
    flip(0)
  }
  $('#prev').onclick=()=>flip(-1)
  $('#next').onclick=()=>flip(1)
  $('#close').onclick=()=>dialog.close()
  dialog.onclose=()=>tone(330)
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
  let startX
  $('.deck').onpointerdown=e=>startX=e.clientX
  $('.deck').onpointerup=e=>{
    if(Math.abs(startX-e.clientX)>40)flip(Math.sign(startX-e.clientX))
  }
  const directions={w:[0,-1],arrowup:[0,-1],a:[-1,0],arrowleft:[-1,0],s:[0,1],arrowdown:[0,1],d:[1,0],arrowright:[1,0]}
  window.addEventListener('keydown',e=>{
    const k=e.key.toLowerCase()
    if(e.ctrlKey||e.altKey||e.metaKey||!Object.hasOwn(directions,k))return
    e.preventDefault()
    if(dialog.open){
      if(!e.repeat&&directions[k][0])flip(directions[k][0])
      return
    }
    keys.add(k);target=null
    buttons.forEach(b=>b.classList.remove('target'))
  })
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
  window.addEventListener('blur',()=>{keys.clear();releaseStick()})

  let width,height,points,x,y,radius,target=null
  const track=$('#track'), ctx=track.getContext('2d')
  const prints=[]
  let gap=0, size=0
  function drawTracks(now,oldX,oldY){
    const dx=x-oldX,dy=y-oldY, length=Math.hypot(dx,dy)
    if(length&&!reduced){
      const angle=Math.atan2(dy,dx)
      // 每隔固定路程盖一次双履带印，保持不同车速下的间距一致。
      for(;gap<length;gap+=size*.14){
        prints.push({x:oldX+dx*gap/length,y:oldY+dy*gap/length,angle,time:now})
      }
      gap-=length
    }
    while(prints.length && now-prints[0].time>520)prints.shift()
    ctx.fillStyle=color
    for(const mark of prints){
      ctx.save()
      ctx.globalAlpha=.38*(1-(now-mark.time)/520)
      ctx.translate(mark.x,mark.y)
      ctx.rotate(mark.angle)
      for(const offset of [-.16,.16])ctx.fillRect(-size*.024,size*(offset-.05),size*.048,size*.1)
      ctx.restore()
    }
  }
  function layout(){
    width=field.clientWidth;height=field.clientHeight
    const mobile=width<=660 && height>width
    releaseStick()
    prints.length=0;gap=0;size=rover.offsetWidth
    radius=buttons[0].offsetWidth*.43
    track.width=width;track.height=height
    const lower=Math.min(.705,1-(stick.offsetHeight+buttons[0].offsetHeight/2+54)/height)
    const coords=mobile?[[.23,.385],[.23,lower],[.77,lower],[.77,.385]]:
      [[.165,.445],[.36,.67],[.64,.67],[.835,.445]]
    points=coords.map(([u,v],i)=>{
      const b=buttons[i]
      b.style.left=u*100+'%';b.style.top=v*100+'%'
      return {x:u*width,y:v*height}
    })
    x=width*.5;y=height*(mobile ? .55 : .45);target=null;blocked=-1
    buttons.forEach(b=>b.classList.remove('target'))
    const count=capacity?coins.length:(token?0:Infinity)
    coins.splice(0).forEach(c=>c.el.remove())
    capacity=mobile?5:8
    const bounds=field.getBoundingClientRect()
    obstacles=Array.from(document.querySelectorAll('.tools,header,#wallet,.folder,.folder span,#stick,footer'),el=>{
      const r=el.getBoundingClientRect()
      return {left:r.left-bounds.left,right:r.right-bounds.left,top:r.top-bounds.top,bottom:r.bottom-bounds.top}
    })
    scatter(Math.min(count,capacity))
  }
  layout()
  syncWallet()
  window.addEventListener('resize',layout)
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
  function moveTo(p,i=-1){
    releaseStick()
    target={x:clamp(p.x,32,width-32),y:clamp(p.y,44,height-42),i}
    buttons.forEach((b,j)=>b.classList.toggle('target',j===i))
    tone(420)
  }
  field.onclick=e=>{
    if(e.target!==field)return
    moveTo({x:e.offsetX,y:e.offsetY})
  }
  let last=0,hadTrail=false
  const output=$('output')
  function frame(now){
    const dt=Math.min(.04,(now-last)/1000)
    last=now
    let dx=0,dy=0
    let speed=Math.max(245,Math.min(680,width*.48))
    if(hadTrail||prints.length)ctx.clearRect(0,0,width,height)
    hadTrail=!!target
    if(!dialog.open){
      const oldX=x,oldY=y
      for(const k of keys){dx+=directions[k][0];dy+=directions[k][1]}
      if(pointerId!==null){
        dx=steerX;dy=steerY
        speed*=Math.hypot(dx,dy)
      }
      if(target){dx=target.x-x;dy=target.y-y}
      const distance=Math.hypot(dx,dy)
      if(distance){
        dx/=distance;dy/=distance
        const d=Math.min(target?distance:Infinity,speed*dt)
        x+=dx*d;y+=dy*d
      }
      x=clamp(x,32,width-32);y=clamp(y,44,height-42)
      if(ready&&distance)collect(now)
      if(ready&&coins.length<capacity&&now>=nextCoin){
        scatter(coins.length+1)
        nextCoin=coins.length<capacity?now+refillMs:0
      }
      if(prints.length||distance)drawTracks(now,oldX,oldY)
      if(target){
        ctx.beginPath();ctx.setLineDash([4,7]);ctx.lineWidth=3;ctx.strokeStyle='#f48140'
        ctx.moveTo(x,y);ctx.lineTo(target.x,target.y);ctx.stroke()
        if(distance<=speed*dt+1){
          const i=target.i;target=null
          if(i>=0)enter(i)
        }
      }
      for(let i=0;i<points.length&&!dialog.open;i++){
        const d=Math.hypot(points[i].x-x,points[i].y-y)
        if(i===blocked&&d>radius+6)blocked=-1
        if(!target&&i!==blocked&&d<radius)enter(i)
      }
      if(distance || !output.textContent || rover.style.left!==Math.round(x)+'px' || rover.style.top!==Math.round(y)+'px'){
        rover.style.left=Math.round(x)+'px';rover.style.top=Math.round(y)+'px'
        output.textContent='X '+String(Math.round(x)).padStart(4,'0')+'   Y '+String(Math.round(y)).padStart(4,'0')
      }
      robot(now/1000,dx,dy)
    }else prints.length=0
    lettering()
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
